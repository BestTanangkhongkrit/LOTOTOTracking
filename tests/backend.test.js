const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../backend/app');
const AzureBlobStorageService = require('../backend/azure_storage');
const { LocalDatabaseService } = require('../backend/local_db');
const { LocalPhotoStorageService } = require('../backend/local_storage');
const LototoCalculationEngine = require('../backend/calculation_engine');

function createTestConfig(overrides = {}) {
  return {
    port: 0,
    nodeEnv: 'production',
    auth: {
      jwtSecret: 'test-production-jwt-secret-key-at-least-32-chars',
      jwtExpiresIn: '1h',
      allowSelfRegister: true,
      ...(overrides.auth || {})
    },
    corsOrigins: [],
    sql: {},
    storage: {
      containerName: 'lototo-isolation-photos',
      sasExpiryHours: 24
    },
    get isAuthConfigured() {
      return Boolean(this.auth.jwtSecret && this.auth.jwtSecret.length >= 16);
    },
    getMissingConfigKeys() {
      return [];
    },
    ...overrides
  };
}

class InMemorySqlDbDouble {
  constructor() {
    this.isConfigured = true;
    this.users = [];
    this.equipment = [];
    this.workAreas = [];
    this.positions = [
      { id: 'POS-DEFAULT-1', name: 'ช่างซ่อมบำรุง', created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'POS-DEFAULT-2', name: 'พนักงานคุมเครื่อง', created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
    ];
    this.responsibleAreas = [
      { id: 'RA-DEFAULT-1', name: 'PD1 Mix', main_area: 'PD1', sub_group: 'PD1 Mix', created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'RA-DEFAULT-2', name: 'PD1 Pack', main_area: 'PD1', sub_group: 'PD1 Pack', created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
    ];
    this.checklistItems = [
      { id: 'verify_work_completed_and_tools_cleared', label: 'งานซ่อมบำรุงเสร็จสมบูรณ์ เก็บเครื่องมือและวัสดุออกจากพื้นที่เครื่องจักรครบถ้วน', sort_order: 1, created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'verify_personnel_safe_and_guards_restored', label: 'ตรวจสอบความปลอดภัยพื้นที่ ไม่มีผู้ปฏิบัติงานในจุดอันตราย และติดตั้งฝาครอบ/การ์ดกลับครบแล้ว', sort_order: 2, created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'verify_affected_notified_before_unlock', label: 'แจ้งหัวหน้างาน/เจ้าของพื้นที่และผู้เกี่ยวข้องทุกคนก่อนปลดล็อกและจ่ายพลังงานกลับ', sort_order: 3, created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'verify_lock_tag_removed_and_key_returned', label: 'ปลดแม่กุญแจและป้ายเตือนออกจากจุดล็อกแล้ว พร้อมส่งคืนแม่กุญแจและลูกกุญแจครบถ้วนตรงรหัส', sort_order: 4, created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'verify_equipment_stored_ready', label: 'ตรวจสภาพอุปกรณ์ LOTOTO ไม่ชำรุด และจัดเก็บกลับเข้าตู้สถานีในสถานะพร้อมใช้งาน', sort_order: 5, created_by: null, created_by_name: 'System', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
    ];
    this.machines = [];
    this.requests = [];
    this.history = [];
  }

  async checkHealth() {
    return this.isConfigured;
  }

  async getUserCount() {
    return this.users.length;
  }

  async findUserByUsername(username) {
    const u = this.users.find(x => x.username.toLowerCase() === String(username).toLowerCase());
    return u ? { ...u } : null;
  }

  async findUserById(id, includePasswordHash = false) {
    const u = this.users.find(x => x.id === id);
    if (!u) return null;
    if (includePasswordHash) return { ...u };
    const { password_hash, ...safe } = u;
    return safe;
  }

  async listUsers() {
    return this.users.map(({ password_hash, ...safe }) => safe);
  }

  async listApprovers() {
    return this.users
      .filter(u => u.role === 'ADMIN' && u.status === 'ACTIVE')
      .map(u => ({
        id: u.id,
        name: u.name,
        position: u.position,
        responsible_area: u.responsible_area
      }));
  }

  async createUser(userObj) {
    const now = new Date().toISOString();
    const record = { ...userObj, created_at: now, updated_at: now };
    this.users.push(record);
    return this.findUserById(record.id, false);
  }

  async updateUser(id, fields) {
    const idx = this.users.findIndex(u => u.id === id);
    if (idx === -1) return null;
    this.users[idx] = {
      ...this.users[idx],
      ...fields,
      updated_at: new Date().toISOString()
    };
    return this.findUserById(id, false);
  }

  async deleteUserWithTransaction(id) {
    const idx = this.users.findIndex(u => u.id === id);
    if (idx === -1) return null;
    const target = this.users[idx];

    if (target.role === 'ADMIN') {
      const otherActiveAdmins = this.users.filter(
        u => u.role === 'ADMIN' && u.status === 'ACTIVE' && u.id !== id
      );
      if (otherActiveAdmins.length === 0) {
        const err = new Error('ไม่สามารถลบผู้ดูแลระบบ (Admin) คนสุดท้ายในระบบได้');
        err.statusCode = 400;
        throw err;
      }
    }

    const activeEq = this.equipment.find(
      eq => eq.current_borrower_id === id && (eq.equipment_status === 'BORROWED' || eq.equipment_status === 'LOCKED')
    );
    if (activeEq) {
      const err = new Error(`ไม่สามารถลบบัญชีนี้ได้ เนื่องจากยังมีอุปกรณ์ LOTOTO (${activeEq.lototo_code}) ที่ยืมค้างอยู่ กรุณารับคืนอุปกรณ์ก่อนลบบัญชี`);
      err.statusCode = 409;
      throw err;
    }

    for (const eq of this.equipment) {
      if (eq.current_borrower_id === id) eq.current_borrower_id = null;
    }
    for (const req of this.requests) {
      if (req.requester_id === id) req.requester_id = null;
      if (req.approver_id === id) req.approver_id = null;
      if (req.return_receiver_id === id) req.return_receiver_id = null;
    }

    const [removed] = this.users.splice(idx, 1);
    const { password_hash, ...safe } = removed;
    return safe;
  }

  async listEquipment() {
    return this.equipment.map(eq => {
      const borrower = eq.current_borrower_id
        ? this.users.find(u => u.id === eq.current_borrower_id)
        : null;
      return {
        ...eq,
        current_borrower_name: borrower ? borrower.name : null
      };
    });
  }

  async findEquipmentById(id) {
    const eq = this.equipment.find(e => e.id === id);
    if (!eq) return null;
    const borrower = eq.current_borrower_id
      ? this.users.find(u => u.id === eq.current_borrower_id)
      : null;
    return {
      ...eq,
      current_borrower_name: borrower ? borrower.name : null
    };
  }

  async findEquipmentByCode(lototoCode) {
    const eq = this.equipment.find(e => e.lototo_code === lototoCode);
    if (!eq) return null;
    const borrower = eq.current_borrower_id
      ? this.users.find(u => u.id === eq.current_borrower_id)
      : null;
    return {
      ...eq,
      current_borrower_name: borrower ? borrower.name : null
    };
  }

  async createEquipment(eqObj) {
    const record = {
      ...eqObj,
      current_borrower_id: null,
      current_request_id: null,
      updated_at: new Date().toISOString()
    };
    this.equipment.push(record);
    return this.findEquipmentByCode(record.lototo_code);
  }

  async updateEquipment(id, fields) {
    const idx = this.equipment.findIndex(e => e.id === id);
    if (idx === -1) return null;
    this.equipment[idx] = {
      ...this.equipment[idx],
      lototo_code: fields.lototo_code,
      name: fields.name,
      category: fields.category,
      color: fields.color || null,
      storage_location: fields.storage_location,
      notes: fields.notes || null,
      updated_at: new Date().toISOString()
    };
    return this.findEquipmentById(id);
  }

  async deleteEquipment(id) {
    const idx = this.equipment.findIndex(e => e.id === id);
    if (idx === -1) return null;
    const [removed] = this.equipment.splice(idx, 1);
    return { ...removed, current_borrower_name: null };
  }

  async listWorkAreas() {
    return [...this.workAreas].sort((a, b) =>
      `${a.main_area}|${a.sub_group}|${a.name}`.localeCompare(`${b.main_area}|${b.sub_group}|${b.name}`)
    );
  }

  async findWorkAreaById(id) {
    const found = this.workAreas.find(w => w.id === id);
    return found ? { ...found } : null;
  }

  async findWorkAreaByGroupAndName(subGroup, name) {
    const found = this.workAreas.find(
      w => w.sub_group === subGroup && w.name.toLowerCase() === String(name).toLowerCase()
    );
    return found ? { ...found } : null;
  }

  async createWorkArea(areaObj) {
    const now = new Date().toISOString();
    const record = { ...areaObj, created_at: now, updated_at: now };
    this.workAreas.push(record);
    return { ...record };
  }

  async deleteWorkArea(id) {
    const idx = this.workAreas.findIndex(w => w.id === id);
    if (idx === -1) return null;
    const [removed] = this.workAreas.splice(idx, 1);
    return { ...removed };
  }

  async listPositions() {
    return this.positions.map(p => ({ ...p }));
  }

  async findPositionById(id) {
    const found = this.positions.find(p => p.id === id);
    return found ? { ...found } : null;
  }

  async findPositionByName(name) {
    const found = this.positions.find(p => p.name.toLowerCase() === String(name).toLowerCase());
    return found ? { ...found } : null;
  }

  async createPosition(posObj) {
    const now = new Date().toISOString();
    const record = { ...posObj, created_at: now, updated_at: now };
    this.positions.push(record);
    return { ...record };
  }

  async updatePosition(id, name) {
    const idx = this.positions.findIndex(p => p.id === id);
    if (idx === -1) return null;
    this.positions[idx] = { ...this.positions[idx], name, updated_at: new Date().toISOString() };
    return { ...this.positions[idx] };
  }

  async deletePosition(id) {
    const idx = this.positions.findIndex(p => p.id === id);
    if (idx === -1) return null;
    const [removed] = this.positions.splice(idx, 1);
    return { ...removed };
  }

  async listResponsibleAreas() {
    return this.responsibleAreas.map(a => ({ ...a }));
  }

  async findResponsibleAreaById(id) {
    const found = this.responsibleAreas.find(a => a.id === id);
    return found ? { ...found } : null;
  }

  async findResponsibleAreaByName(name) {
    const found = this.responsibleAreas.find(a => a.name.toLowerCase() === String(name).toLowerCase());
    return found ? { ...found } : null;
  }

  async createResponsibleArea(areaObj) {
    const now = new Date().toISOString();
    const record = { ...areaObj, created_at: now, updated_at: now };
    this.responsibleAreas.push(record);
    return { ...record };
  }

  async deleteResponsibleArea(id) {
    const idx = this.responsibleAreas.findIndex(a => a.id === id);
    if (idx === -1) return null;
    const [removed] = this.responsibleAreas.splice(idx, 1);
    return { ...removed };
  }

  async listChecklistItems() {
    return [...this.checklistItems].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  }

  async findChecklistItemById(id) {
    const found = this.checklistItems.find(i => i.id === id);
    return found ? { ...found } : null;
  }

  async createChecklistItem(itemObj) {
    const now = new Date().toISOString();
    const maxOrder = this.checklistItems.reduce((m, i) => Math.max(m, i.sort_order || 0), 0);
    const record = {
      ...itemObj,
      sort_order: itemObj.sort_order !== undefined ? itemObj.sort_order : maxOrder + 1,
      created_at: now,
      updated_at: now
    };
    this.checklistItems.push(record);
    return { ...record };
  }

  async updateChecklistItem(id, label) {
    const idx = this.checklistItems.findIndex(i => i.id === id);
    if (idx === -1) return null;
    this.checklistItems[idx] = { ...this.checklistItems[idx], label, updated_at: new Date().toISOString() };
    return { ...this.checklistItems[idx] };
  }

  async deleteChecklistItem(id) {
    const idx = this.checklistItems.findIndex(i => i.id === id);
    if (idx === -1) return null;
    const [removed] = this.checklistItems.splice(idx, 1);
    return { ...removed };
  }

  async listMachines() {
    return this.machines.map(m => ({
      ...m,
      position_mappings: (m.position_mappings || []).map(pm => ({
        ...pm,
        electric_keys: [...(pm.electric_keys || [])],
        pneumatic_keys: [...(pm.pneumatic_keys || [])],
        accessories: [...(pm.accessories || [])]
      }))
    }));
  }

  async findMachineById(id) {
    const found = this.machines.find(m => m.id === id);
    if (!found) return null;
    return {
      ...found,
      position_mappings: (found.position_mappings || []).map(pm => ({
        ...pm,
        electric_keys: [...(pm.electric_keys || [])],
        pneumatic_keys: [...(pm.pneumatic_keys || [])],
        accessories: [...(pm.accessories || [])]
      }))
    };
  }

  async findMachineByAreaAndName(workAreaGroup, workAreaSub, name) {
    const found = this.machines.find(
      m => m.work_area_group === workAreaGroup &&
           m.work_area_sub.trim().toLowerCase() === String(workAreaSub).trim().toLowerCase() &&
           m.name.trim().toLowerCase() === String(name).trim().toLowerCase()
    );
    return found ? this.findMachineById(found.id) : null;
  }

  async createMachineWithMappings(machineObj, mappings = []) {
    const now = new Date().toISOString();
    const label = [machineObj.work_area_main, machineObj.work_area_group, machineObj.work_area_sub].filter(Boolean).join(' / ');
    const record = {
      ...machineObj,
      work_area_label: label || null,
      sort_order: machineObj.sort_order !== undefined ? machineObj.sort_order : this.machines.length + 1,
      position_mappings: mappings.map((m, idx) => ({
        ...m,
        machine_id: machineObj.id,
        sort_order: m.sort_order !== undefined ? m.sort_order : idx + 1,
        created_at: now,
        updated_at: now
      })),
      created_at: now,
      updated_at: now
    };
    this.machines.push(record);
    return this.findMachineById(record.id);
  }

  async updateMachineWithMappings(id, machineObj, mappings = []) {
    const idx = this.machines.findIndex(m => m.id === id);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    const label = [machineObj.work_area_main, machineObj.work_area_group, machineObj.work_area_sub].filter(Boolean).join(' / ');
    this.machines[idx] = {
      ...this.machines[idx],
      ...machineObj,
      work_area_label: label || null,
      position_mappings: mappings.map((m, i) => ({
        ...m,
        machine_id: id,
        sort_order: m.sort_order !== undefined ? m.sort_order : i + 1,
        created_at: now,
        updated_at: now
      })),
      updated_at: now
    };
    return this.findMachineById(id);
  }

  async deleteMachine(id) {
    const idx = this.machines.findIndex(m => m.id === id);
    if (idx === -1) return null;
    const [removed] = this.machines.splice(idx, 1);
    return { ...removed };
  }

  async deleteRequestWithTransaction(id) {
    const idx = this.requests.findIndex(r => r.id === id);
    if (idx === -1) return null;
    const [removed] = this.requests.splice(idx, 1);
    const now = new Date().toISOString();
    for (const eq of this.equipment) {
      if (eq.current_request_id === id) {
        eq.equipment_status = 'AVAILABLE';
        eq.current_borrower_id = null;
        eq.current_request_id = null;
        eq.updated_at = now;
      }
    }
    this.history = this.history.filter(h => h.request_id !== id);
    return { ...removed };
  }

  async listRequests() {
    return [...this.requests].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  async findRequestById(id) {
    const found = this.requests.find(r => r.id === id);
    return found ? { ...found } : null;
  }

  async getRequestHistory(requestId) {
    return this.history.filter(h => h.request_id === requestId);
  }

  async createRequestWithTransaction(reqObj, historyEntries) {
    const codeList = Array.isArray(reqObj.lototo_code_list) && reqObj.lototo_code_list.length > 0
      ? reqObj.lototo_code_list
      : [reqObj.lototo_code];

    const matchedEqs = [];
    for (const codeItem of codeList) {
      const eq = this.equipment.find(e => e.lototo_code === codeItem && e.equipment_status === 'AVAILABLE');
      if (!eq) {
        const err = new Error(`อุปกรณ์ LOTOTO (${codeItem}) ไม่พร้อมใช้งานหรือไม่พบในคลัง`);
        err.statusCode = 409;
        throw err;
      }
      matchedEqs.push(eq);
    }

    const now = new Date().toISOString();
    for (const eq of matchedEqs) {
      eq.equipment_status = reqObj.approval_status === 'APPROVED' ? 'LOCKED' : 'BORROWED';
      eq.current_borrower_id = reqObj.requester_id;
      eq.current_request_id = reqObj.id;
      eq.updated_at = now;
    }

    const record = { ...reqObj, created_at: now, updated_at: now };
    this.requests.push(record);
    for (const h of historyEntries) {
      this.history.push({ ...h, request_id: reqObj.id });
    }
    return { ...record };
  }

  async executeRequestActionWithTransaction({ requestId, action, actorId, actorName, comment, lenderSignature, returnSignature, borrowChecklist, returnChecklist, actualReturnTime, actualDurationHours, returnPhotoUrl, returnAzureBlobContainer, returnAzureBlobName }) {
    const req = this.requests.find(r => r.id === requestId);
    if (!req) {
      const err = new Error('ไม่พบคำขอที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    const act = action.toUpperCase();
    if ((act === 'APPROVE' || act === 'REJECT') && req.approval_status !== 'PENDING') {
      const err = new Error('Invalid transition');
      err.statusCode = 409;
      throw err;
    }
    if (act === 'RETURN' && req.approval_status !== 'APPROVED') {
      const err = new Error('Invalid transition');
      err.statusCode = 409;
      throw err;
    }

    const linkedEqs = this.equipment.filter(
      e => e.current_request_id === requestId || (e.current_request_id === null && e.lototo_code === req.lototo_code)
    );
    const now = new Date().toISOString();

    if (act === 'APPROVE') {
      req.approval_status = 'APPROVED';
      req.approver_id = actorId;
      req.approver_name = actorName;
      req.approver_comment = comment || null;
      req.lender_signature = lenderSignature;
      req.lender_signed_at = now;
      req.approved_at = now;
      if (borrowChecklist) req.borrow_checklist = borrowChecklist;
      for (const eq of linkedEqs) {
        eq.equipment_status = 'LOCKED';
        eq.updated_at = now;
      }
    } else if (act === 'REJECT') {
      req.approval_status = 'REJECTED';
      req.approver_id = actorId;
      req.approver_name = actorName;
      req.approver_comment = comment || null;
      if (borrowChecklist) req.borrow_checklist = borrowChecklist;
      for (const eq of linkedEqs) {
        eq.equipment_status = 'AVAILABLE';
        eq.current_borrower_id = null;
        eq.current_request_id = null;
        eq.updated_at = now;
      }
    } else if (act === 'RETURN') {
      const effectiveReturnIso = actualReturnTime ? new Date(actualReturnTime).toISOString() : now;
      req.approval_status = 'RETURNED';
      req.return_signature = returnSignature;
      req.return_receiver_id = actorId;
      req.return_receiver_name = actorName;
      req.actual_return_time = effectiveReturnIso;
      if (actualDurationHours !== undefined && actualDurationHours !== null) {
        req.actual_duration_hours = Number(actualDurationHours);
        req.estimated_duration_hours = Number(actualDurationHours);
      }
      if (returnChecklist) req.return_checklist = returnChecklist;
      if (returnPhotoUrl) req.return_photo_url = returnPhotoUrl;
      if (returnAzureBlobContainer) req.return_azure_blob_container = returnAzureBlobContainer;
      if (returnAzureBlobName) req.return_azure_blob_blobname = returnAzureBlobName;
      for (const eq of linkedEqs) {
        eq.equipment_status = 'AVAILABLE';
        eq.current_borrower_id = null;
        eq.current_request_id = null;
        eq.updated_at = now;
      }
    }
    req.updated_at = now;

    this.history.push({
      id: `HIST-${Date.now()}-${Math.random()}`,
      request_id: requestId,
      actor_id: actorId,
      actor_name: actorName,
      action: act === 'APPROVE' ? 'APPROVED' : act === 'REJECT' ? 'REJECTED' : 'RETURNED',
      comment: comment || null,
      timestamp: now
    });

    return { ...req };
  }
}

class InMemoryStorageDouble {
  constructor() {
    this.isConfigured = true;
    this.uploads = [];
  }

  async uploadIsolationPhoto({ lototoCode, fileName }) {
    const blobName = `${lototoCode.toLowerCase()}_test_${fileName}`;
    const blobUrl = `https://testaccount.blob.core.windows.net/lototo-isolation-photos/${blobName}`;
    this.uploads.push({ blobName, blobUrl });
    return {
      success: true,
      blobUrl,
      blobName,
      container: 'lototo-isolation-photos',
      account: 'testaccount'
    };
  }

  getReadSasUrl(blobName, baseUrl) {
    return `${baseUrl}?sv=2024-11-04&sp=r&sig=signed`;
  }
}

async function startTestServer(db = new InMemorySqlDbDouble(), storage = new InMemoryStorageDouble(), configOverrides = {}) {
  const config = createTestConfig(configOverrides);
  const app = createApp({ config, db, storage });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { server, baseUrl, db, storage };
}

async function jsonFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Calculation engine computes duration and multi-energy risk score accurately', () => {
  const dur = LototoCalculationEngine.calculateIsolationDuration('2026-12-15T08:00:00Z', '2026-12-15T18:00:00Z');
  assert.equal(dur.calculation.totalDurationHours, 10);

  const risk = LototoCalculationEngine.evaluateSafetyRiskScore(['Electrical', 'Chemical'], 10);
  // Base 10 + Electrical 20 + Chemical 25 + >8h 10 = 65 (HIGH)
  assert.equal(risk.calculation.score, 65);
  assert.equal(risk.calculation.riskLevel, 'HIGH');
});

test('AzureBlobStorageService throws when unconfigured (no mock emulation)', async () => {
  const storage = new AzureBlobStorageService({ connectionString: '', containerName: 'lototo-isolation-photos' });
  assert.equal(storage.isConfigured, false);
  await assert.rejects(
    () =>
      storage.uploadIsolationPhoto({
        lototoCode: 'LOTO-01',
        fileName: 'test.png',
        mimeType: 'image/png',
        fileContent: 'data:image/png;base64,iVBORw0KGgo='
      }),
    /Azure Blob Storage/
  );
});

test('Full-stack API lifecycle: initial setup, RBAC, dual-sign verification, Blob SAS, and state transitions', async (t) => {
  const { server, baseUrl, storage } = await startTestServer();
  t.after(() => server.close());

  // 1. Health & setup-status before any user exists
  const statusRes = await jsonFetch(`${baseUrl}/api/status`);
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.status, 'ONLINE');
  assert.equal(statusRes.data.databaseConnected, true);

  const setupStatus1 = await jsonFetch(`${baseUrl}/api/auth/setup-status`);
  assert.equal(setupStatus1.data.needsSetup, true);

  // 2. Create first ADMIN via /api/auth/setup
  const setupRes = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'she_admin',
      password: 'StrongPassword123',
      name: 'ณรงค์ ปลอดภัย',
      position: 'เจ้าหน้าที่ความปลอดภัย SHE',
      responsible_area: 'ฝ่ายความปลอดภัย'
    }
  });
  assert.equal(setupRes.status, 201);
  assert.equal(setupRes.data.user.role, 'ADMIN');
  assert.equal(setupRes.data.user.password_hash, undefined);
  const adminToken = setupRes.data.token;

  // 3. Setup endpoint must permanently lock after first user exists
  const setupLocked = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'attacker',
      password: 'StrongPassword123',
      name: 'Attacker',
      position: 'Hacker',
      responsible_area: 'None'
    }
  });
  assert.equal(setupLocked.status, 403);

  // 4. Public registration MUST force OPERATOR even if client sends role='ADMIN'
  const regRes = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'somchai_tech',
      password: 'TechPassword123',
      name: 'สมชาย ช่างซ่อม',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'Line 1',
      role: 'ADMIN'
    }
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.user.role, 'OPERATOR');
  const operatorToken = regRes.data.token;

  // 5. OPERATOR cannot list users or add equipment
  const opUsers = await jsonFetch(`${baseUrl}/api/users`, {
    headers: { Authorization: `Bearer ${operatorToken}` }
  });
  assert.equal(opUsers.status, 403);

  const opAddEq = await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: { lototo_code: 'LOTO-PAD-01', name: 'Padlock #1', category: 'Padlock', storage_location: 'Station A' }
  });
  assert.equal(opAddEq.status, 403);

  // 6. ADMIN adds equipment (duplicate rejected with 409)
  const addEq1 = await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-PAD-01', name: 'Safety Padlock #1', category: 'Padlock', storage_location: 'Station A' }
  });
  assert.equal(addEq1.status, 201);

  const dupEq = await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-PAD-01', name: 'Duplicate', category: 'Padlock', storage_location: 'Station A' }
  });
  assert.equal(dupEq.status, 409);

  // 7. OPERATOR cannot bypass approval by spoofing lender_signature without valid approver_password
  const fakeDualSign = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: {
      lototo_code: 'LOTO-PAD-01',
      target_machine_tag: 'PUMP-01',
      work_description: 'Bearing replacement',
      energy_types: ['Electrical'],
      start_time: '2026-12-15T08:00:00Z',
      expected_end_time: '2026-12-15T12:00:00Z',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: setupRes.data.user.id,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approver_password: 'wrong-password'
    }
  });
  assert.equal(fakeDualSign.status, 403);

  // 8. OPERATOR submits valid PENDING request with isolation photo uploaded to Blob Storage
  const createReq = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: {
      lototo_code: 'LOTO-PAD-01',
      target_machine_tag: 'PUMP-01',
      work_description: 'Bearing replacement',
      energy_types: ['Electrical', 'Hydraulic'],
      start_time: '2026-12-15T08:00:00Z',
      expected_end_time: '2026-12-15T12:00:00Z',
      photo_name: 'pump.png',
      photo_mime_type: 'image/png',
      photo_base64: 'data:image/png;base64,iVBORw0KGgo=',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(createReq.status, 201);
  assert.equal(createReq.data.request.approval_status, 'PENDING');
  assert.equal(storage.uploads.length, 1);
  assert.match(createReq.data.request.isolation_photo_url, /\?sv=.*sig=signed/);

  const reqId = createReq.data.request.id;

  // 9. Borrowing the same BORROWED lock fails with 409
  const doubleBorrow = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: {
      lototo_code: 'LOTO-PAD-01',
      target_machine_tag: 'PUMP-02',
      work_description: 'Another job',
      energy_types: ['Electrical'],
      start_time: '2026-12-15T08:00:00Z',
      expected_end_time: '2026-12-15T12:00:00Z',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(doubleBorrow.status, 409);

  // 10. OPERATOR cannot approve requests
  const opApprove = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: {
      request_id: reqId,
      action: 'APPROVE',
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(opApprove.status, 403);

  // 11. ADMIN approves and then returns equipment; audit trail records every transition
  const approveRes = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'APPROVE',
      approver_comment: 'Verified zero energy',
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.request.approval_status, 'APPROVED');

  const returnRes = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      approver_comment: 'Tryout OK',
      return_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(returnRes.status, 200);
  assert.equal(returnRes.data.request.approval_status, 'RETURNED');

  const histRes = await jsonFetch(`${baseUrl}/api/requests/${reqId}/history`, {
    headers: { Authorization: `Bearer ${operatorToken}` }
  });
  assert.equal(histRes.status, 200);
  assert.deepEqual(
    histRes.data.history.map(h => h.action),
    ['SUBMITTED', 'APPROVED', 'RETURNED']
  );

  // 12. Unknown API route returns JSON 404 (not SPA HTML)
  const missingApi = await jsonFetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(missingApi.status, 404);
  assert.equal(missingApi.data.success, false);
});

test('Work areas API: PD1/PD2 hierarchy, Pack/Mix groups, add/delete sub-areas, RBAC, and request snapshot', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'area_admin',
      password: 'StrongPassword123',
      name: 'Admin Area',
      position: 'SHE Lead',
      responsible_area: 'PD1'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;

  const opReg = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'area_operator',
      password: 'TechPassword123',
      name: 'Operator Area',
      position: 'Technician',
      responsible_area: 'PD1 Pack'
    }
  });
  assert.equal(opReg.status, 201);
  const operatorToken = opReg.data.token;

  // 1. Initial hierarchy has PD1 (PD1 Pack, PD1 Mix) and PD2 (PD2 Pack, PD2 Mix) with 0 sub-areas
  const initialAreas = await jsonFetch(`${baseUrl}/api/work-areas`, {
    headers: { Authorization: `Bearer ${operatorToken}` }
  });
  assert.equal(initialAreas.status, 200);
  assert.deepEqual(
    initialAreas.data.hierarchy.map(m => m.code),
    ['PD1', 'PD2']
  );
  assert.deepEqual(
    initialAreas.data.hierarchy[0].groups.map(g => g.code),
    ['PD1 Pack', 'PD1 Mix']
  );
  assert.deepEqual(
    initialAreas.data.hierarchy[1].groups.map(g => g.code),
    ['PD2 Pack', 'PD2 Mix']
  );
  assert.equal(initialAreas.data.workAreas.length, 0);

  // 2. OPERATOR cannot add sub-areas
  const opCreate = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: { sub_group: 'PD1 Pack', name: 'Line 1' }
  });
  assert.equal(opCreate.status, 403);

  // 3. Invalid sub_group or mismatched main_area rejected with 400
  const invalidGroup = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD3 Pack', name: 'Line 1' }
  });
  assert.equal(invalidGroup.status, 400);

  const mismatchedMain = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { main_area: 'PD2', sub_group: 'PD1 Pack', name: 'Line 1' }
  });
  assert.equal(mismatchedMain.status, 400);

  // 4. ADMIN adds sub-areas; duplicate in same group fails with 409, same name in another group succeeds
  const addPd1Pack = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD1 Pack', name: 'Line 1' }
  });
  assert.equal(addPd1Pack.status, 201);
  assert.equal(addPd1Pack.data.workArea.main_area, 'PD1');
  assert.equal(addPd1Pack.data.workArea.sub_group, 'PD1 Pack');
  const pd1PackSubId = addPd1Pack.data.workArea.id;

  const dupSameGroup = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD1 Pack', name: 'line 1' }
  });
  assert.equal(dupSameGroup.status, 409);

  const addPd2Mix = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD2 Mix', name: 'Line 1' }
  });
  assert.equal(addPd2Mix.status, 201);
  assert.equal(addPd2Mix.data.workArea.main_area, 'PD2');

  const addTail1 = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD1 Pack', name: 'ท้ายไลน์ 1' }
  });
  assert.equal(addTail1.status, 201);
  assert.equal(addTail1.data.workArea.main_area, 'PD1');
  assert.equal(addTail1.data.workArea.sub_group, 'PD1 Pack');

  const addTail2 = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD2 Pack', name: 'ท้ายไลน์ 2' }
  });
  assert.equal(addTail2.status, 201);
  assert.equal(addTail2.data.workArea.main_area, 'PD2');
  assert.equal(addTail2.data.workArea.sub_group, 'PD2 Pack');

  // Legacy 'ท้ายไลน์ 1' as top-level sub_group is rejected
  const legacyTailGroup = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'ท้ายไลน์ 1', name: 'Palletizer 1' }
  });
  assert.equal(legacyTailGroup.status, 400);

  // 5. Request created with work_area_id stores full hierarchy snapshot
  const addEq = await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-WA-01', name: 'Padlock WA', category: 'Padlock', storage_location: 'PD1 / PD1 Pack' }
  });
  assert.equal(addEq.status, 201);

  const reqWithArea = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: {
      lototo_code: 'LOTO-WA-01',
      target_machine_tag: 'PACK-M01',
      work_area_id: pd1PackSubId,
      work_description: 'Conveyor belt inspection',
      energy_types: ['Electrical'],
      start_time: '2026-12-15T08:00:00Z',
      expected_end_time: '2026-12-15T10:00:00Z',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(reqWithArea.status, 201);
  assert.equal(reqWithArea.data.request.work_area_main, 'PD1');
  assert.equal(reqWithArea.data.request.work_area_group, 'PD1 Pack');
  assert.equal(reqWithArea.data.request.work_area_sub, 'Line 1');
  assert.equal(reqWithArea.data.request.work_area_label, 'PD1 / PD1 Pack / Line 1');

  // 6. OPERATOR cannot delete; ADMIN can delete; request snapshot remains intact
  const opDel = await jsonFetch(`${baseUrl}/api/work-areas/${encodeURIComponent(pd1PackSubId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${operatorToken}` }
  });
  assert.equal(opDel.status, 403);

  const adminDel = await jsonFetch(`${baseUrl}/api/work-areas/${encodeURIComponent(pd1PackSubId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(adminDel.status, 200);

  const delMissing = await jsonFetch(`${baseUrl}/api/work-areas/${encodeURIComponent(pd1PackSubId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delMissing.status, 404);

  const reqListAfterDel = await jsonFetch(`${baseUrl}/api/requests`, {
    headers: { Authorization: `Bearer ${operatorToken}` }
  });
  assert.equal(reqListAfterDel.status, 200);
  assert.equal(reqListAfterDel.data.requests[0].work_area_label, 'PD1 / PD1 Pack / Line 1');
});

test('Approval Center borrow & return key checklists: validation and persistence', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'chk_admin',
      password: 'StrongPassword123',
      name: 'Checklist Admin',
      position: 'SHE Supervisor',
      responsible_area: 'PD1'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;

  await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-CHK-01', name: 'Safety Padlock Key #1', category: 'Padlock', storage_location: 'PD1 / PD1 Pack' }
  });

  const createReq = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'LOTO-CHK-01',
      target_machine_tag: 'MIXER-01',
      work_area_group: 'PD1 Mix',
      work_description: 'Replace mixer seal',
      energy_types: ['Electrical'],
      start_time: '2026-12-15T08:00:00Z',
      expected_end_time: '2026-12-15T12:00:00Z',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(createReq.status, 201);
  const reqId = createReq.data.request.id;

  const borrowChecklistIds = [
    'verify_lock_and_key_code',
    'verify_lock_condition_and_tag',
    'verify_isolation_point_and_area',
    'verify_zero_energy_tryout',
    'verify_key_custody_rule'
  ];

  // Incomplete borrow checklist must fail with 400
  const incompleteApprove = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'APPROVE',
      lender_signature: 'data:image/png;base64,iVBORw0KGgo=',
      checklist: borrowChecklistIds.slice(0, 3).map(id => ({ id, checked: true }))
    }
  });
  assert.equal(incompleteApprove.status, 400);

  // Complete borrow checklist succeeds and persists all 5 items
  const completeApprove = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'APPROVE',
      lender_signature: 'data:image/png;base64,iVBORw0KGgo=',
      checklist: borrowChecklistIds.map(id => ({ id, checked: true }))
    }
  });
  assert.equal(completeApprove.status, 200);
  assert.equal(completeApprove.data.request.approval_status, 'APPROVED');
  assert.equal(completeApprove.data.request.borrow_checklist.length, 5);
  assert.equal(completeApprove.data.request.borrow_checklist.every(i => i.checked), true);

  const returnChecklistIds = [
    'verify_work_completed_and_tools_cleared',
    'verify_personnel_safe_and_guards_restored',
    'verify_affected_notified_before_unlock',
    'verify_lock_tag_removed_and_key_returned',
    'verify_equipment_stored_ready'
  ];

  // Incomplete return checklist must fail with 400
  const incompleteReturn = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      return_signature: 'data:image/png;base64,iVBORw0KGgo=',
      checklist: returnChecklistIds.slice(0, 4).map(id => ({ id, checked: true }))
    }
  });
  assert.equal(incompleteReturn.status, 400);

  // Complete return checklist succeeds and persists all 5 items
  const completeReturn = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      return_signature: 'data:image/png;base64,iVBORw0KGgo=',
      checklist: returnChecklistIds.map(id => ({ id, checked: true }))
    }
  });
  assert.equal(completeReturn.status, 200);
  assert.equal(completeReturn.data.request.approval_status, 'RETURNED');
  assert.equal(completeReturn.data.request.return_checklist.length, 5);
  assert.equal(completeReturn.data.request.return_checklist.every(i => i.checked), true);
});

test('Positions API: default positions, Admin add/delete, duplicate prevention, and RBAC', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  // 1. Default positions exist before login (for registration dropdown)
  const initialPos = await jsonFetch(`${baseUrl}/api/positions`);
  assert.equal(initialPos.status, 200);
  assert.deepEqual(
    initialPos.data.positions.map(p => p.name),
    ['ช่างซ่อมบำรุง', 'พนักงานคุมเครื่อง']
  );

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'pos_admin',
      password: 'StrongPassword123',
      name: 'Admin Pos',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'PD1'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;

  const opReg = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'pos_op',
      password: 'TechPassword123',
      name: 'Operator Pos',
      position: 'พนักงานคุมเครื่อง',
      responsible_area: 'PD1 Pack'
    }
  });
  assert.equal(opReg.status, 201);
  const operatorToken = opReg.data.token;

  // 2. OPERATOR cannot add or delete positions
  const opAdd = await jsonFetch(`${baseUrl}/api/positions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: { name: 'หัวหน้ากะ' }
  });
  assert.equal(opAdd.status, 403);

  const opDel = await jsonFetch(`${baseUrl}/api/positions/POS-DEFAULT-1`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${operatorToken}` }
  });
  assert.equal(opDel.status, 403);

  // 3. ADMIN adds new position; empty rejected 400; duplicate rejected 409
  const emptyAdd = await jsonFetch(`${baseUrl}/api/positions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { name: '   ' }
  });
  assert.equal(emptyAdd.status, 400);

  const dupDefault = await jsonFetch(`${baseUrl}/api/positions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { name: 'ช่างซ่อมบำรุง' }
  });
  assert.equal(dupDefault.status, 409);

  const createdPos = await jsonFetch(`${baseUrl}/api/positions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { name: 'หัวหน้ากะ' }
  });
  assert.equal(createdPos.status, 201);
  const newPosId = createdPos.data.position.id;

  // 3.5 ADMIN can edit/rename position; OPERATOR cannot; duplicate rejected 409
  const opEdit = await jsonFetch(`${baseUrl}/api/positions/${encodeURIComponent(newPosId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${operatorToken}` },
    body: { name: 'หัวหน้างาน' }
  });
  assert.equal(opEdit.status, 403);

  const dupEdit = await jsonFetch(`${baseUrl}/api/positions/${encodeURIComponent(newPosId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { name: 'ช่างซ่อมบำรุง' }
  });
  assert.equal(dupEdit.status, 409);

  const editRes = await jsonFetch(`${baseUrl}/api/positions/${encodeURIComponent(newPosId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { name: 'หัวหน้างานผลิต' }
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.position.name, 'หัวหน้างานผลิต');

  // 4. ADMIN deletes position; deleting again returns 404
  const delRes = await jsonFetch(`${baseUrl}/api/positions/${encodeURIComponent(newPosId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delRes.status, 200);

  const delAgain = await jsonFetch(`${baseUrl}/api/positions/${encodeURIComponent(newPosId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delAgain.status, 404);
});

test('Borrow-to-return linked duration calculation and return equipment photo upload', async (t) => {
  const { server, baseUrl, storage } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'dur_admin',
      password: 'StrongPassword123',
      name: 'Duration Admin',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'PD1'
    }
  });
  const adminToken = adminSetup.data.token;
  const adminId = adminSetup.data.user.id;

  await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-TIME-01', name: 'Lock Time #1', category: 'Padlock', storage_location: 'PD1 / PD1 Pack / ท้ายไลน์ 1' }
  });

  const tail1Sub = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD1 Pack', name: 'ท้ายไลน์ 1' }
  });
  assert.equal(tail1Sub.status, 201);
  const tail1SubId = tail1Sub.data.workArea.id;

  // Borrow with only start_time + mandatory dual signatures (no expected_end_time / energy_types)
  const borrowRes = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'LOTO-TIME-01',
      target_machine_tag: 'PALLETIZER-01',
      work_area_id: tail1SubId,
      work_description: 'Adjust end-of-line sensor',
      start_time: '2026-12-16T08:00:00Z',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(borrowRes.status, 201);
  assert.equal(borrowRes.data.request.approval_status, 'APPROVED');
  assert.equal(borrowRes.data.request.work_area_main, 'PD1');
  assert.equal(borrowRes.data.request.work_area_group, 'PD1 Pack');
  assert.equal(borrowRes.data.request.work_area_sub, 'ท้ายไลน์ 1');
  const reqId = borrowRes.data.request.id;

  // Return earlier than borrow time fails with 400
  const invalidReturn = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      return_time: '2026-12-16T07:30:00Z',
      return_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(invalidReturn.status, 400);

  // Return 2.5 hours later with return equipment photo computes exact actual_duration_hours = 2.5 and returns signed SAS URL
  const validReturn = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      return_time: '2026-12-16T10:30:00Z',
      return_signature: 'data:image/png;base64,iVBORw0KGgo=',
      return_photo_name: 'return_lock.png',
      return_photo_mime_type: 'image/png',
      return_photo_base64: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(validReturn.status, 200);
  assert.equal(validReturn.data.request.approval_status, 'RETURNED');
  assert.equal(validReturn.data.request.actual_duration_hours, 2.5);
  assert.equal(validReturn.data.duration.calculation.totalDurationHours, 2.5);
  assert.equal(storage.uploads.length, 1);
  assert.match(validReturn.data.request.return_photo_url, /\?sv=.*sig=signed/);
  assert.ok(validReturn.data.request.return_azure_blob_blobname);

  // GET /api/requests returns Read SAS URL for return photo as well
  const listAfterReturn = await jsonFetch(`${baseUrl}/api/requests`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(listAfterReturn.status, 200);
  const returnedItem = listAfterReturn.data.requests.find(r => r.id === reqId);
  assert.ok(returnedItem);
  assert.match(returnedItem.return_photo_url, /\?sv=.*sig=signed/);

  // Re-submitting RETURN on an already returned request fails with 409 without uploading another blob
  const duplicateReturn = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      return_time: '2026-12-16T11:00:00Z',
      return_signature: 'data:image/png;base64,iVBORw0KGgo=',
      return_photo_name: 'dup.png',
      return_photo_mime_type: 'image/png',
      return_photo_base64: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(duplicateReturn.status, 409);
  assert.equal(storage.uploads.length, 1);
});

test('Admin user deletion protects self, active equipment, and preserves historical requests', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'del_admin',
      password: 'StrongPassword123',
      name: 'Primary Admin',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'PD1'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;
  const adminId = adminSetup.data.user.id;

  const opCreate = await jsonFetch(`${baseUrl}/api/users`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      username: 'del_operator',
      password: 'OperatorPassword123',
      name: 'Temp Operator',
      position: 'พนักงานคุมเครื่อง',
      responsible_area: 'PD1 / PD1 Pack',
      role: 'OPERATOR'
    }
  });
  assert.equal(opCreate.status, 201);
  const opId = opCreate.data.user.id;

  const opLogin = await jsonFetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: { username: 'del_operator', password: 'OperatorPassword123' }
  });
  assert.equal(opLogin.status, 200);
  const opToken = opLogin.data.token;

  // Non-admin cannot delete users
  const opDelAttempt = await jsonFetch(`${baseUrl}/api/users/${encodeURIComponent(adminId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(opDelAttempt.status, 403);

  // Admin cannot delete own account
  const selfDelAttempt = await jsonFetch(`${baseUrl}/api/users/${encodeURIComponent(adminId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(selfDelAttempt.status, 400);

  // Operator borrows equipment -> deleting while active must fail with 409
  await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-DEL-01', name: 'Lock Del #1', category: 'Padlock', storage_location: 'PD1' }
  });

  const borrowRes = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opToken}` },
    body: {
      lototo_code: 'LOTO-DEL-01',
      target_machine_tag: 'PACK-01',
      work_area_group: 'PD1 Pack',
      work_description: 'Belt inspection',
      start_time: '2026-12-17T02:00:00Z',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      approver_password: 'StrongPassword123',
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(borrowRes.status, 201);
  const reqId = borrowRes.data.request.id;

  const activeDelAttempt = await jsonFetch(`${baseUrl}/api/users/${encodeURIComponent(opId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(activeDelAttempt.status, 409);

  // Return equipment, then Admin deletes operator successfully
  const retRes = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      return_time: '2026-12-17T03:00:00Z',
      return_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(retRes.status, 200);

  const delOk = await jsonFetch(`${baseUrl}/api/users/${encodeURIComponent(opId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delOk.status, 200);
  assert.equal(delOk.data.deleted.username, 'del_operator');

  // Deleted user can no longer authenticate or use previous token
  const loginAfterDel = await jsonFetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: { username: 'del_operator', password: 'OperatorPassword123' }
  });
  assert.equal(loginAfterDel.status, 401);

  const meAfterDel = await jsonFetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(meAfterDel.status, 401);

  // Historical LOTOTO request is preserved with borrower's name intact
  const reqListAfterDel = await jsonFetch(`${baseUrl}/api/requests`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(reqListAfterDel.status, 200);
  const preservedReq = reqListAfterDel.data.requests.find(r => r.id === reqId);
  assert.ok(preservedReq);
  assert.equal(preservedReq.name, 'Temp Operator');
  assert.equal(preservedReq.requester_id, null);

  // Deleting again returns 404
  const delAgain = await jsonFetch(`${baseUrl}/api/users/${encodeURIComponent(opId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delAgain.status, 404);
});

test('PD1 sub-areas sort as LINE ICE followed by LINE 1 through LINE 10', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'sort_admin',
      password: 'StrongPassword123',
      name: 'Sort Admin',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'PD1'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;

  const scrambled = [
    'ท้ายไลน์ 1', 'LINE 10', 'LINE 2', 'LINE 1', 'LINE ICE', 'LINE 9',
    'LINE 4', 'LINE 7', 'LINE 3', 'LINE 8', 'LINE 5', 'LINE 6'
  ];

  for (const name of scrambled) {
    const createRes = await jsonFetch(`${baseUrl}/api/work-areas`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { main_area: 'PD1', sub_group: 'PD1 Pack', name }
    });
    assert.equal(createRes.status, 201);
  }

  const getRes = await jsonFetch(`${baseUrl}/api/work-areas`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(getRes.status, 200);

  const expectedOrder = [
    'LINE ICE', 'LINE 1', 'LINE 2', 'LINE 3', 'LINE 4',
    'LINE 5', 'LINE 6', 'LINE 7', 'LINE 8', 'LINE 9', 'LINE 10', 'ท้ายไลน์ 1'
  ];

  const flatNames = getRes.data.workAreas.map(w => w.name);
  assert.deepEqual(flatNames, expectedOrder);

  const pd1Pack = getRes.data.hierarchy.find(m => m.code === 'PD1').groups.find(g => g.code === 'PD1 Pack');
  assert.deepEqual(pd1Pack.sub_areas.map(s => s.name), expectedOrder);
});

test('Registration, initial setup, and admin user management succeed without responsible_area', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const setupRes = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'noarea_admin',
      password: 'StrongPassword123',
      name: 'No Area Admin',
      position: 'ช่างซ่อมบำรุง'
    }
  });
  assert.equal(setupRes.status, 201);
  assert.equal(setupRes.data.user.responsible_area, '-');
  const adminToken = setupRes.data.token;

  const regRes = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'noarea_op',
      password: 'OperatorPassword123',
      name: 'No Area Operator',
      position: 'พนักงานคุมเครื่อง'
    }
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.user.responsible_area, '-');

  const createUserRes = await jsonFetch(`${baseUrl}/api/users`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      username: 'noarea_op2',
      password: 'OperatorPassword123',
      name: 'No Area Operator 2',
      position: 'ช่างซ่อมบำรุง',
      role: 'OPERATOR'
    }
  });
  assert.equal(createUserRes.status, 201);
  assert.equal(createUserRes.data.user.responsible_area, '-');
});

test('Managed Responsible Areas API defaults to PD1 Mix & PD1 Pack with Admin add/delete and auto-linking', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'ra_admin',
      password: 'StrongPassword123',
      name: 'RA Admin',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'PD1 Pack'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;

  const opReg = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'ra_operator',
      password: 'OperatorPassword123',
      name: 'RA Operator',
      position: 'พนักงานคุมเครื่อง'
    }
  });
  assert.equal(opReg.status, 201);
  const opToken = opReg.data.token;

  // Defaults include PD1 Mix and PD1 Pack with auto-linked main_area & sub_group
  const listRes = await jsonFetch(`${baseUrl}/api/responsible-areas`, {
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(listRes.status, 200);
  assert.deepEqual(
    listRes.data.responsibleAreas.map(a => ({ name: a.name, main_area: a.main_area, sub_group: a.sub_group })),
    [
      { name: 'PD1 Mix', main_area: 'PD1', sub_group: 'PD1 Mix' },
      { name: 'PD1 Pack', main_area: 'PD1', sub_group: 'PD1 Pack' }
    ]
  );

  // Operator cannot create responsible area (403)
  const opAdd = await jsonFetch(`${baseUrl}/api/responsible-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opToken}` },
    body: { name: 'PD2 Pack' }
  });
  assert.equal(opAdd.status, 403);

  // Admin creates PD2 Pack without explicit sub_group -> auto-infers PD2 / PD2 Pack
  const addPd2 = await jsonFetch(`${baseUrl}/api/responsible-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { name: 'PD2 Pack' }
  });
  assert.equal(addPd2.status, 201);
  assert.equal(addPd2.data.responsibleArea.main_area, 'PD2');
  assert.equal(addPd2.data.responsibleArea.sub_group, 'PD2 Pack');
  const pd2Id = addPd2.data.responsibleArea.id;

  // Duplicate fails with 409
  const dupAdd = await jsonFetch(`${baseUrl}/api/responsible-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { name: 'pd2 pack' }
  });
  assert.equal(dupAdd.status, 409);

  // Admin deletes added responsible area
  const delRes = await jsonFetch(`${baseUrl}/api/responsible-areas/${encodeURIComponent(pd2Id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delRes.status, 200);

  const delAgain = await jsonFetch(`${baseUrl}/api/responsible-areas/${encodeURIComponent(pd2Id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delAgain.status, 404);
});

test('POST /api/requests auto-records submission timestamp when start_time is omitted', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'autots_admin',
      password: 'StrongPassword123',
      name: 'Auto Timestamp Admin',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'PD1 Pack'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;
  const adminId = adminSetup.data.user.id;

  await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-AUTO-TS', name: 'Lock Auto TS', category: 'Padlock', storage_location: 'PD1 Pack' }
  });

  const beforeMs = Date.now();
  const borrowRes = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'LOTO-AUTO-TS',
      target_machine_tag: 'LINE-1',
      work_area_group: 'PD1 Pack',
      work_description: 'Auto timestamp borrow test',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  const afterMs = Date.now();

  assert.equal(borrowRes.status, 201);
  assert.ok(borrowRes.data.request.start_time);
  const recordedMs = new Date(borrowRes.data.request.start_time).getTime();
  assert.ok(recordedMs >= beforeMs - 1000 && recordedMs <= afterMs + 1000);
});

test('Admin can manage return checklist items (CRUD) and delete recorded borrow jobs & history', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const adminSetup = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'chk_admin',
      password: 'StrongPassword123',
      name: 'Checklist Admin',
      position: 'ช่างซ่อมบำรุง',
      responsible_area: 'PD1 Pack'
    }
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.data.token;
  const adminId = adminSetup.data.user.id;

  const opReg = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'chk_operator',
      password: 'OperatorPassword123',
      name: 'Checklist Operator',
      position: 'พนักงานคุมเครื่อง'
    }
  });
  assert.equal(opReg.status, 201);
  const opToken = opReg.data.token;

  // 1. Both Operator and Admin can read checklist items
  const listRes = await jsonFetch(`${baseUrl}/api/checklist-items`, {
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.items.length, 5);

  // 2. Operator cannot add/edit/delete checklist items (403)
  const opAdd = await jsonFetch(`${baseUrl}/api/checklist-items`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opToken}` },
    body: { label: 'Unauthorized item' }
  });
  assert.equal(opAdd.status, 403);

  // 3. Admin adds & edits a custom return checklist item
  const addRes = await jsonFetch(`${baseUrl}/api/checklist-items`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { label: 'ตรวจสอบแรงดันลมก่อนเปิดเครื่อง' }
  });
  assert.equal(addRes.status, 201);
  const customItemId = addRes.data.item.id;

  const editRes = await jsonFetch(`${baseUrl}/api/checklist-items/${encodeURIComponent(customItemId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { label: 'ตรวจสอบแรงดันลมและระบบไฟก่อนเปิดเครื่อง' }
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.item.label, 'ตรวจสอบแรงดันลมและระบบไฟก่อนเปิดเครื่อง');

  // 4. Create an active borrowed job and verify live checklist enforcement on RETURN
  await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { lototo_code: 'LOTO-CHK-01', name: 'Lock CHK 1', category: 'Padlock', storage_location: 'PD1 Pack' }
  });

  const borrowRes = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'LOTO-CHK-01',
      target_machine_tag: 'LINE-1',
      work_area_group: 'PD1 Pack',
      work_description: 'Checklist & delete verification',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(borrowRes.status, 201);
  const reqId = borrowRes.data.request.id;

  // Missing the newly added 6th checklist item fails with 400
  const incompleteReturn = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      return_signature: 'data:image/png;base64,iVBORw0KGgo=',
      checklist: listRes.data.items.map(i => ({ id: i.id, checked: true }))
    }
  });
  assert.equal(incompleteReturn.status, 400);

  // Admin deletes custom checklist item (200)
  const delChk = await jsonFetch(`${baseUrl}/api/checklist-items/${encodeURIComponent(customItemId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delChk.status, 200);

  // 5. Operator cannot delete recorded requests (403)
  const opDelReq = await jsonFetch(`${baseUrl}/api/requests/${encodeURIComponent(reqId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(opDelReq.status, 403);

  // 6. Admin deletes active request -> releases equipment back to AVAILABLE & deletes audit history
  const adminDelReq = await jsonFetch(`${baseUrl}/api/requests/${encodeURIComponent(reqId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(adminDelReq.status, 200);

  const eqList = await jsonFetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  const releasedEq = eqList.data.equipment.find(e => e.lototo_code === 'LOTO-CHK-01');
  assert.equal(releasedEq.equipment_status, 'AVAILABLE');
  assert.equal(releasedEq.current_request_id, null);

  const histAfterDel = await jsonFetch(`${baseUrl}/api/requests/${encodeURIComponent(reqId)}/history`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(histAfterDel.data.history.length, 0);

  const delAgain = await jsonFetch(`${baseUrl}/api/requests/${encodeURIComponent(reqId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delAgain.status, 404);
});

test('Linked Machine -> Position -> Multi-key & Accessories CRUD and atomic borrow/return lifecycle (Line Ice / PD1 Pack)', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const setupRes = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'machine_admin',
      password: 'Password123',
      name: 'หัวหน้า Line Ice',
      position: 'หัวหน้างาน',
      responsible_area: 'PD1 Pack'
    }
  });
  const adminToken = setupRes.data.token;
  const adminId = setupRes.data.user.id;

  const regRes = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'lineice_tech',
      password: 'Password123',
      name: 'ช่างสมศักดิ์',
      position: 'ช่างซ่อมบำรุง'
    }
  });
  const opToken = regRes.data.token;

  // Create LINE ICE sub-area in PD1 Pack
  const areaRes = await jsonFetch(`${baseUrl}/api/work-areas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: { sub_group: 'PD1 Pack', name: 'LINE ICE' }
  });
  assert.equal(areaRes.status, 201);
  const lineIceAreaId = areaRes.data.workArea.id;

  // Operator cannot create machine (403)
  const opAddMch = await jsonFetch(`${baseUrl}/api/machines`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opToken}` },
    body: {
      name: 'Unauthorized Machine',
      work_area_id: lineIceAreaId,
      position_mappings: [{ position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 191'] }]
    }
  });
  assert.equal(opAddMch.status, 403);

  // Admin creates Weight checker Line Ice with Maintenance & Operator mappings + accessory
  const addMch1 = await jsonFetch(`${baseUrl}/api/machines`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Weight checker Line Ice',
      work_area_id: lineIceAreaId,
      position_mappings: [
        {
          position_name: 'ช่างซ่อมบำรุง',
          electric_keys: ['E 191 (Main Power)', 'E 272', 'E 188'],
          pneumatic_keys: [],
          accessories: ['ป้าย']
        },
        {
          position_name: 'พนักงานคุมเครื่อง',
          electric_keys: ['E 272', 'E 188'],
          pneumatic_keys: [],
          accessories: []
        }
      ]
    }
  });
  assert.equal(addMch1.status, 201);
  const weightCheckerId = addMch1.data.machine.id;
  assert.equal(addMch1.data.machine.work_area_main, 'PD1');
  assert.equal(addMch1.data.machine.work_area_group, 'PD1 Pack');
  assert.equal(addMch1.data.machine.work_area_sub, 'LINE ICE');
  assert.equal(addMch1.data.machine.position_mappings.length, 2);

  // Verify keys were auto-created in LototoEquipment as กุญแจไฟฟ้า (สีฟ้า)
  const eqList1 = await jsonFetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(eqList1.status, 200);
  const eqCodes = eqList1.data.equipment.map(e => e.lototo_code).sort();
  assert.deepEqual(eqCodes, ['E 188', 'E 191', 'E 272']);
  assert.equal(eqList1.data.equipment.find(e => e.lototo_code === 'E 191').color, 'สีฟ้า');

  // Create second machine sharing E 191 (Vertical Lift Line Ice)
  const addMch2 = await jsonFetch(`${baseUrl}/api/machines`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Vertical Lift Line Ice',
      work_area_id: lineIceAreaId,
      position_mappings: [
        {
          position_name: 'ช่างซ่อมบำรุง',
          electric_keys: ['E 191 (Main Power)', 'E 184', 'E 185', 'E 186'],
          pneumatic_keys: [],
          accessories: []
        }
      ]
    }
  });
  assert.equal(addMch2.status, 201);
  const verticalLiftId = addMch2.data.machine.id;

  // Duplicate machine in same area rejected (409)
  const dupMch = await jsonFetch(`${baseUrl}/api/machines`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Weight checker Line Ice',
      work_area_id: lineIceAreaId,
      position_mappings: [{ position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 191'] }]
    }
  });
  assert.equal(dupMch.status, 409);

  // Operator reads machines list (200)
  const listMch = await jsonFetch(`${baseUrl}/api/machines`, {
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(listMch.status, 200);
  assert.equal(listMch.data.machines.length, 2);

  // Borrow all 3 keys for Weight checker Line Ice (ช่างซ่อมบำรุง) + ป้าย; omit work_area to test auto-link from machine
  const borrowMulti = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      machine_id: weightCheckerId,
      machine_position: 'ช่างซ่อมบำรุง',
      lototo_codes: [
        { code: 'E 191', label: 'E 191 (Main Power)', key_type: 'ELECTRIC', color: 'สีฟ้า' },
        { code: 'E 272', label: 'E 272', key_type: 'ELECTRIC', color: 'สีฟ้า' },
        { code: 'E 188', label: 'E 188', key_type: 'ELECTRIC', color: 'สีฟ้า' }
      ],
      accessories: ['ป้าย'],
      work_description: 'ซ่อมเซนเซอร์ Weight checker Line Ice',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(borrowMulti.status, 201);
  assert.equal(borrowMulti.data.request.target_machine_tag, 'Weight checker Line Ice');
  assert.equal(borrowMulti.data.request.work_area_group, 'PD1 Pack');
  assert.equal(borrowMulti.data.request.work_area_sub, 'LINE ICE');
  assert.equal(borrowMulti.data.request.machine_position, 'ช่างซ่อมบำรุง');
  assert.equal(borrowMulti.data.request.accessories, 'ป้าย');
  assert.equal(borrowMulti.data.request.lototo_code, 'E 191, E 272, E 188');
  assert.equal(borrowMulti.data.request.lototo_codes.length, 3);
  const multiReqId = borrowMulti.data.request.id;

  // All 3 physical keys must now be LOCKED
  const eqAfterBorrow = await jsonFetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  for (const c of ['E 191', 'E 272', 'E 188']) {
    assert.equal(eqAfterBorrow.data.equipment.find(e => e.lototo_code === c).equipment_status, 'LOCKED');
  }

  // Attempting to borrow shared key E 191 on Vertical Lift Line Ice fails with 409
  const conflictBorrow = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      machine_id: verticalLiftId,
      machine_position: 'ช่างซ่อมบำรุง',
      lototo_codes: [{ code: 'E 191', label: 'E 191 (Main Power)', key_type: 'ELECTRIC', color: 'สีฟ้า' }],
      work_description: 'Conflict check',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(conflictBorrow.status, 409);

  // Returning the multi-key request releases ALL 3 keys back to AVAILABLE
  const retRes = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: multiReqId,
      action: 'RETURN',
      return_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(retRes.status, 200);
  const eqAfterReturn = await jsonFetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  for (const c of ['E 191', 'E 272', 'E 188']) {
    assert.equal(eqAfterReturn.data.equipment.find(e => e.lototo_code === c).equipment_status, 'AVAILABLE');
  }

  // Admin updates & deletes machine cleanly
  const updMch = await jsonFetch(`${baseUrl}/api/machines/${encodeURIComponent(verticalLiftId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Vertical Lift Line Ice',
      work_area_id: lineIceAreaId,
      position_mappings: [
        { position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 191 (Main Power)', 'E 184', 'E 185', 'E 186'], pneumatic_keys: ['V 66'], accessories: ['ป้าย'] }
      ]
    }
  });
  assert.equal(updMch.status, 200);
  assert.deepEqual(updMch.data.machine.position_mappings[0].pneumatic_keys, ['V 66']);

  const delMch = await jsonFetch(`${baseUrl}/api/machines/${encodeURIComponent(verticalLiftId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delMch.status, 200);
});

test('Azure Free Plan mode: LocalDatabaseService + LocalPhotoStorageService persistence, signed photo URLs, backup, and cleanup', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lototo-free-test-'));
  t.after(() => {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  });

  const config = createTestConfig({ storageMode: 'free', dataDir: tmpDir });
  const localDb = new LocalDatabaseService(tmpDir);
  await localDb.ensureSchema();
  const localStorage = new LocalPhotoStorageService({
    dataDir: tmpDir,
    sasExpiryHours: 24,
    getSigningSecret: () => config.auth.jwtSecret
  });

  const { server, baseUrl } = await startTestServer(localDb, localStorage, { storageMode: 'free', dataDir: tmpDir });
  t.after(() => server.close());

  // 1. /api/status reports free mode ONLINE with storageStats
  const statusRes = await jsonFetch(`${baseUrl}/api/status`);
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.storageMode, 'free');
  assert.equal(statusRes.data.databaseConnected, true);
  assert.equal(statusRes.data.azureStorageConnected, true);
  assert.ok(statusRes.data.storageStats);
  assert.equal(statusRes.data.storageStats.quotaMb, 1024);

  // 2. Setup initial admin
  const setupRes = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'free_admin',
      password: 'Password123',
      name: 'ผู้ดูแล Free Plan',
      position: 'หัวหน้างาน',
      responsible_area: 'PD1 Pack'
    }
  });
  assert.equal(setupRes.status, 201);
  const adminToken = setupRes.data.token;
  const adminId = setupRes.data.user.id;

  // 3. Verify auto-seeded PD1 Pack (Line Ice + Line 1..10 = 80 machines) + PD1 Mix (29 machines) = 109 machines & 303 keys
  const mchRes = await jsonFetch(`${baseUrl}/api/machines`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(mchRes.status, 200);
  assert.equal(mchRes.data.machines.length, 109);

  const eqRes = await jsonFetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(eqRes.status, 200);
  assert.equal(eqRes.data.equipment.length, 303);

  // 4. Create multi-key request with local photo upload (Line 1 Doody: electric + pneumatic keys)
  const doody = mchRes.data.machines.find(m => m.name === 'Doody Line 1');
  assert.ok(doody);
  const borrowRes = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      machine_id: doody.id,
      machine_position: 'ช่างซ่อมบำรุง',
      lototo_codes: [
        { code: 'E 321', label: 'E 321', key_type: 'ELECTRIC', color: 'สีฟ้า' },
        { code: 'V 66', label: 'V 66', key_type: 'PNEUMATIC', color: 'สีเหลือง' }
      ],
      work_description: 'Free plan test with photo',
      photo_name: 'lock.png',
      photo_mime_type: 'image/png',
      photo_base64: 'data:image/png;base64,iVBORw0KGgo=',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(borrowRes.status, 201);
  const reqId = borrowRes.data.request.id;
  const signedPhotoUrl = borrowRes.data.request.isolation_photo_url;
  assert.match(signedPhotoUrl, /^\/api\/uploads\/.*\?exp=\d+&sig=[a-f0-9]+$/);

  // 5. Signed local photo URL serves image (200); tampered signature fails (403)
  const photoOk = await fetch(`${baseUrl}${signedPhotoUrl}`);
  assert.equal(photoOk.status, 200);
  assert.equal(photoOk.headers.get('content-type'), 'image/png');

  const photoTampered = await fetch(`${baseUrl}${signedPhotoUrl}00`);
  assert.equal(photoTampered.status, 403);

  // 6. Admin backup endpoint exports full snapshot without password hashes
  const backupRes = await jsonFetch(`${baseUrl}/api/admin/backup`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(backupRes.status, 200);
  assert.equal(backupRes.data.users.length, 1);
  assert.equal(backupRes.data.users[0].password_hash, undefined);
  assert.equal(backupRes.data.machines.length, 109);
  assert.equal(backupRes.data.requests.length, 1);

  // 7. Verify data survives cold restart (fresh LocalDatabaseService instance reading same tmpDir)
  const restartedDb = new LocalDatabaseService(tmpDir);
  await restartedDb.ensureSchema();
  assert.equal(await restartedDb.getUserCount(), 1);
  const savedReqs = await restartedDb.listRequests();
  assert.equal(savedReqs.length, 1);
  assert.equal(savedReqs[0].id, reqId);

  // 8. Deleting request cleans up local photo file on disk to save F1 storage
  const delRes = await jsonFetch(`${baseUrl}/api/requests/${encodeURIComponent(reqId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delRes.status, 200);
  const photoAfterDel = await fetch(`${baseUrl}${signedPhotoUrl}`);
  assert.equal(photoAfterDel.status, 404);
});

test('Single-call /api/auth/init, /api/bootstrap, and enriched mutation payloads eliminate automatic polling/refetching', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lototo-bootstrap-test-'));
  t.after(() => {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  });

  const localDb = new LocalDatabaseService(tmpDir);
  await localDb.ensureSchema();
  const config = createTestConfig({ storageMode: 'free', dataDir: tmpDir });
  const localStorage = new LocalPhotoStorageService({
    dataDir: tmpDir,
    sasExpiryHours: 24,
    getSigningSecret: () => config.auth.jwtSecret
  });

  const { server, baseUrl } = await startTestServer(localDb, localStorage, { storageMode: 'free', dataDir: tmpDir });
  t.after(() => server.close());

  // 1. Public /api/auth/init returns status, needsSetup=true, and seeded positions in 1 call
  const authInitBefore = await jsonFetch(`${baseUrl}/api/auth/init`);
  assert.equal(authInitBefore.status, 200);
  assert.equal(authInitBefore.data.success, true);
  assert.equal(authInitBefore.data.needsSetup, true);
  assert.equal(authInitBefore.data.storageMode, 'free');
  assert.ok(Array.isArray(authInitBefore.data.positions) && authInitBefore.data.positions.length >= 2);

  // 2. /api/bootstrap rejects unauthenticated callers
  const bootUnauth = await jsonFetch(`${baseUrl}/api/bootstrap`);
  assert.equal(bootUnauth.status, 401);

  // 3. Setup ADMIN & register OPERATOR
  const setupRes = await jsonFetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    body: {
      username: 'boot_admin',
      password: 'Password123',
      name: 'ผู้ดูแลระบบ Bootstrap',
      position: 'หัวหน้างาน',
      responsible_area: 'PD1 Pack'
    }
  });
  assert.equal(setupRes.status, 201);
  const adminToken = setupRes.data.token;
  const adminId = setupRes.data.user.id;

  const regRes = await jsonFetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      username: 'boot_op',
      password: 'Password123',
      name: 'พนักงาน Bootstrap',
      position: 'พนักงานคุมเครื่อง'
    }
  });
  assert.equal(regRes.status, 201);
  const opToken = regRes.data.token;

  // After setup, /api/auth/init reports needsSetup=false
  const authInitAfter = await jsonFetch(`${baseUrl}/api/auth/init`);
  assert.equal(authInitAfter.status, 200);
  assert.equal(authInitAfter.data.needsSetup, false);

  // 4. ADMIN /api/bootstrap returns full dataset including users & serverStatus
  const adminBoot = await jsonFetch(`${baseUrl}/api/bootstrap`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(adminBoot.status, 200);
  assert.equal(adminBoot.data.success, true);
  assert.equal(adminBoot.data.user.role, 'ADMIN');
  assert.equal(adminBoot.data.users.length, 2);
  assert.equal(adminBoot.data.machines.length, 109);
  assert.equal(adminBoot.data.equipment.length, 303);
  assert.ok(Array.isArray(adminBoot.data.workAreas) && adminBoot.data.workAreas.length > 0);
  assert.ok(Array.isArray(adminBoot.data.hierarchy) && adminBoot.data.hierarchy.length === 2);
  const pd1PackGroup = adminBoot.data.hierarchy[0].groups.find(g => g.code === 'PD1 Pack');
  assert.ok(pd1PackGroup);
  assert.deepEqual(
    pd1PackGroup.sub_areas.map(s => s.name),
    ['LINE ICE', 'LINE 1', 'LINE 2', 'LINE 3', 'LINE 4', 'LINE 5', 'LINE 6', 'LINE 7', 'LINE 8', 'LINE 9', 'LINE 10', 'ท้ายไลน์ 1']
  );
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_group === 'PD1 Pack').length, 80);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE ICE').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 1').length, 6);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 2').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 3').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 4').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 5').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 6').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 7').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 8').length, 6);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 9').length, 6);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'LINE 10').length, 6);
  const overheadIce = adminBoot.data.machines.find(m => m.id === 'MCH-LINEICE-3');
  assert.ok(overheadIce);
  assert.equal(overheadIce.position_mappings[0].electric_keys[0], 'E 295 (Main Conveyor Line Ice)');
  const vLift7 = adminBoot.data.machines.find(m => m.id === 'MCH-LINE7-3');
  assert.ok(vLift7);
  assert.deepEqual(vLift7.position_mappings[0].electric_keys, ['E 247 (Main Power)', 'E 240', 'E 241', 'E 242']);
  const wc10 = adminBoot.data.machines.find(m => m.id === 'MCH-LINE10-6');
  assert.ok(wc10);
  assert.deepEqual(wc10.position_mappings[0].electric_keys, ['E 271 (Main Power)', 'E 282', 'E 268']);
  const pd1MixGroup = adminBoot.data.hierarchy[0].groups.find(g => g.code === 'PD1 Mix');
  assert.ok(pd1MixGroup);
  assert.deepEqual(pd1MixGroup.sub_areas.map(s => s.name), ['Mix Ice', 'Mix 1-2', 'Mix 3', 'Mix 4']);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_group === 'PD1 Mix').length, 29);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'Mix Ice').length, 10);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'Mix 1-2').length, 8);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'Mix 3').length, 5);
  assert.equal(adminBoot.data.machines.filter(m => m.work_area_sub === 'Mix 4').length, 6);
  const weightingHopper = adminBoot.data.machines.find(m => m.name === 'ชุดชั่งน้ำหนัก (Weighting Hopper)');
  assert.ok(weightingHopper);
  assert.deepEqual(weightingHopper.position_mappings[0].electric_keys, []);
  assert.deepEqual(weightingHopper.position_mappings[0].pneumatic_keys, ['V 37', 'V 87']);
  assert.ok(Array.isArray(adminBoot.data.checklistItems) && adminBoot.data.checklistItems.length > 0);
  assert.ok(adminBoot.data.serverStatus && adminBoot.data.serverStatus.storageStats);

  // 5. OPERATOR /api/bootstrap omits user directory (empty array) while returning operational data
  const opBoot = await jsonFetch(`${baseUrl}/api/bootstrap`, {
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(opBoot.status, 200);
  assert.equal(opBoot.data.user.role, 'OPERATOR');
  assert.deepEqual(opBoot.data.users, []);
  assert.equal(opBoot.data.machines.length, 109);

  // 6. Machine create & update return createdEquipment for newly registered keys
  const lineIceArea = adminBoot.data.workAreas.find(w => w.sub_group === 'PD1 Pack' && w.name.toUpperCase() === 'LINE ICE');
  assert.ok(lineIceArea);
  const createMachineRes = await jsonFetch(`${baseUrl}/api/machines`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Test Wrapper Line Ice',
      work_area_id: lineIceArea.id,
      position_mappings: [
        {
          position_name: 'ช่างซ่อมบำรุง',
          electric_keys: ['E 991'],
          pneumatic_keys: ['V 991'],
          accessories: ['ป้าย']
        }
      ]
    }
  });
  assert.equal(createMachineRes.status, 201);
  assert.ok(Array.isArray(createMachineRes.data.createdEquipment));
  assert.equal(createMachineRes.data.createdEquipment.length, 2);
  const machineId = createMachineRes.data.machine.id;

  const updateMachineRes = await jsonFetch(`${baseUrl}/api/machines/${encodeURIComponent(machineId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Test Wrapper Line Ice',
      work_area_id: lineIceArea.id,
      position_mappings: [
        {
          position_name: 'ช่างซ่อมบำรุง',
          electric_keys: ['E 991', 'E 992'],
          pneumatic_keys: ['V 991'],
          accessories: ['ป้าย']
        }
      ]
    }
  });
  assert.equal(updateMachineRes.status, 200);
  assert.equal(updateMachineRes.data.createdEquipment.length, 1);
  assert.equal(updateMachineRes.data.createdEquipment[0].lototo_code, 'E 992');

  // 7. Request create, action (RETURN), and delete return updatedEquipment + storageStats directly
  const borrowRes = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      machine_id: machineId,
      machine_position: 'ช่างซ่อมบำรุง',
      lototo_codes: [
        { code: 'E 991', label: 'E 991', key_type: 'ELECTRIC', color: 'สีฟ้า' },
        { code: 'V 991', label: 'V 991', key_type: 'PNEUMATIC', color: 'สีเหลือง' }
      ],
      work_description: 'Mutation response verification',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(borrowRes.status, 201);
  assert.equal(borrowRes.data.updatedEquipment.length, 2);
  assert.ok(borrowRes.data.updatedEquipment.every(eq => eq.equipment_status === 'LOCKED'));
  assert.ok(borrowRes.data.storageStats);
  const reqId = borrowRes.data.request.id;

  const returnRes = await jsonFetch(`${baseUrl}/api/requests/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      request_id: reqId,
      action: 'RETURN',
      approver_comment: 'Returned OK',
      return_signature: 'data:image/png;base64,iVBORw0KGgo=',
      checklist: adminBoot.data.checklistItems.map(item => ({ id: item.id, label: item.label, checked: true }))
    }
  });
  assert.equal(returnRes.status, 200);
  assert.equal(returnRes.data.request.approval_status, 'RETURNED');
  assert.equal(returnRes.data.updatedEquipment.length, 2);
  assert.ok(returnRes.data.updatedEquipment.every(eq => eq.equipment_status === 'AVAILABLE'));
  assert.ok(returnRes.data.storageStats);

  // Borrow again then delete to verify DELETE returns restored updatedEquipment
  const borrow2Res = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      machine_id: machineId,
      machine_position: 'ช่างซ่อมบำรุง',
      lototo_codes: [{ code: 'E 992', label: 'E 992', key_type: 'ELECTRIC', color: 'สีฟ้า' }],
      work_description: 'Delete response verification',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: adminId,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(borrow2Res.status, 201);
  assert.equal(borrow2Res.data.updatedEquipment[0].equipment_status, 'LOCKED');

  const delRes = await jsonFetch(`${baseUrl}/api/requests/${encodeURIComponent(borrow2Res.data.request.id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delRes.status, 200);
  assert.equal(delRes.data.updatedEquipment.length, 1);
  assert.equal(delRes.data.updatedEquipment[0].lototo_code, 'E 992');
  assert.equal(delRes.data.updatedEquipment[0].equipment_status, 'AVAILABLE');
  assert.ok(delRes.data.storageStats);

  // 8. Lead / Shift Lead (even OPERATOR account) records borrow with borrower self-signature + authorizer signature, NO password
  const leadBorrowRes = await jsonFetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opToken}` },
    body: {
      name: 'หัวหน้ากะ Shift Lead',
      position: 'Shift Lead',
      responsible_area: 'PD1 Pack',
      machine_id: machineId,
      machine_position: 'ช่างซ่อมบำรุง',
      lototo_codes: [{ code: 'E 992', label: 'E 992', key_type: 'ELECTRIC', color: 'สีฟ้า' }],
      work_description: 'Lead records borrow on behalf of maintenance tech without phone',
      borrower_signature: 'data:image/png;base64,iVBORw0KGgo=',
      approval_status: 'APPROVED',
      approver_id: regRes.data.user.id,
      lender_signature: 'data:image/png;base64,iVBORw0KGgo='
    }
  });
  assert.equal(leadBorrowRes.status, 201);
  assert.equal(leadBorrowRes.data.request.position, 'Shift Lead');
  assert.equal(leadBorrowRes.data.request.machine_position, 'ช่างซ่อมบำรุง');
  assert.equal(leadBorrowRes.data.request.approval_status, 'APPROVED');
  assert.ok(leadBorrowRes.data.request.borrower_signature);
  assert.ok(leadBorrowRes.data.request.lender_signature);
  assert.equal(leadBorrowRes.data.request.approver_name, 'หัวหน้ากะ Shift Lead');
  assert.equal(leadBorrowRes.data.updatedEquipment[0].equipment_status, 'LOCKED');

  // 9. Admin adds equipment linked directly to an existing machine (normalizes e995 -> E 995 + preserves note)
  const addLinkedEqRes = await jsonFetch(`${baseUrl}/api/equipment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'e995',
      name: 'กุญแจไฟฟ้า E 995 (สีฟ้า)',
      category: 'กุญแจไฟฟ้า',
      color: 'สีฟ้า',
      storage_location: 'PD1 Pack / LINE ICE',
      link_machine_id: machineId,
      link_positions: ['ช่างซ่อมบำรุง', 'พนักงานคุมเครื่อง'],
      key_label_note: 'Main Power'
    }
  });
  assert.equal(addLinkedEqRes.status, 201);
  assert.equal(addLinkedEqRes.data.equipment.lototo_code, 'E 995');
  assert.ok(addLinkedEqRes.data.updatedMachine);
  assert.equal(addLinkedEqRes.data.updatedMachine.id, machineId);
  const maintMapAfterAdd = addLinkedEqRes.data.updatedMachine.position_mappings.find(m => m.position_name === 'ช่างซ่อมบำรุง');
  const opMapAfterAdd = addLinkedEqRes.data.updatedMachine.position_mappings.find(m => m.position_name === 'พนักงานคุมเครื่อง');
  assert.ok(maintMapAfterAdd.electric_keys.includes('E 995 (Main Power)'));
  assert.ok(opMapAfterAdd.electric_keys.includes('E 995 (Main Power)'));
  const eq995Id = addLinkedEqRes.data.equipment.id;

  // OPERATOR cannot edit or delete equipment
  const opEditEqRes = await jsonFetch(`${baseUrl}/api/equipment/${encodeURIComponent(eq995Id)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${opToken}` },
    body: { lototo_code: 'E 996', name: 'Nope', category: 'กุญแจไฟฟ้า', storage_location: 'PD1 Pack / LINE ICE' }
  });
  assert.equal(opEditEqRes.status, 403);

  const opDelEqRes = await jsonFetch(`${baseUrl}/api/equipment/${encodeURIComponent(eq995Id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${opToken}` }
  });
  assert.equal(opDelEqRes.status, 403);

  // 10. Admin renames equipment code E 995 -> E 996 and syncs linked machines while preserving (Main Power) note
  const renameEqRes = await jsonFetch(`${baseUrl}/api/equipment/${encodeURIComponent(eq995Id)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'e996',
      name: 'กุญแจไฟฟ้า E 996 (สีฟ้า)',
      category: 'กุญแจไฟฟ้า',
      color: 'สีฟ้า',
      storage_location: 'PD1 Pack / LINE ICE',
      sync_machines: true
    }
  });
  assert.equal(renameEqRes.status, 200);
  assert.equal(renameEqRes.data.equipment.lototo_code, 'E 996');
  assert.equal(renameEqRes.data.previousCode, 'E 995');
  assert.equal(renameEqRes.data.updatedMachines.length, 1);
  const renamedMaint = renameEqRes.data.updatedMachines[0].position_mappings.find(m => m.position_name === 'ช่างซ่อมบำรุง');
  assert.ok(renamedMaint.electric_keys.includes('E 996 (Main Power)'));
  assert.ok(!renamedMaint.electric_keys.some(k => k.includes('E 995')));

  // Duplicate code rename rejected with 409
  const dupRenameRes = await jsonFetch(`${baseUrl}/api/equipment/${encodeURIComponent(eq995Id)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'E 991',
      name: 'Duplicate',
      category: 'กุญแจไฟฟ้า',
      storage_location: 'PD1 Pack / LINE ICE'
    }
  });
  assert.equal(dupRenameRes.status, 409);

  // LOCKED equipment (E 992) cannot be renamed or deleted while locked
  const eqListRes = await jsonFetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  const eq992 = eqListRes.data.equipment.find(e => e.lototo_code === 'E 992');
  assert.ok(eq992);
  assert.equal(eq992.equipment_status, 'LOCKED');

  const renameLockedRes = await jsonFetch(`${baseUrl}/api/equipment/${encodeURIComponent(eq992.id)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      lototo_code: 'E 998',
      name: 'Locked Rename',
      category: 'กุญแจไฟฟ้า',
      storage_location: 'PD1 Pack / LINE ICE'
    }
  });
  assert.equal(renameLockedRes.status, 409);

  const deleteLockedRes = await jsonFetch(`${baseUrl}/api/equipment/${encodeURIComponent(eq992.id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(deleteLockedRes.status, 409);

  // 11. Admin deletes AVAILABLE equipment E 996 and unlinks it from linked machines
  const deleteEqRes = await jsonFetch(`${baseUrl}/api/equipment/${encodeURIComponent(eq995Id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(deleteEqRes.status, 200);
  assert.equal(deleteEqRes.data.deleted.lototo_code, 'E 996');
  assert.equal(deleteEqRes.data.updatedMachines.length, 1);
  const maintAfterDel = deleteEqRes.data.updatedMachines[0].position_mappings.find(m => m.position_name === 'ช่างซ่อมบำรุง');
  const opAfterDel = deleteEqRes.data.updatedMachines[0].position_mappings.find(m => m.position_name === 'พนักงานคุมเครื่อง');
  assert.ok(!maintAfterDel.electric_keys.some(k => k.includes('E 996')));
  assert.equal(opAfterDel, undefined);

  // 12. Updating a machine with remove_unused_equipment=true removes orphaned keys while preserving shared keys
  const sharedMachineRes = await jsonFetch(`${baseUrl}/api/machines`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Test Shared Key Machine',
      work_area_id: lineIceArea.id,
      position_mappings: [
        {
          position_name: 'ช่างซ่อมบำรุง',
          electric_keys: ['E 991'],
          pneumatic_keys: [],
          accessories: []
        }
      ]
    }
  });
  assert.equal(sharedMachineRes.status, 201);

  const replaceKeysRes = await jsonFetch(`${baseUrl}/api/machines/${encodeURIComponent(machineId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      name: 'Test Wrapper Line Ice',
      work_area_id: lineIceArea.id,
      remove_unused_equipment: true,
      position_mappings: [
        {
          position_name: 'ช่างซ่อมบำรุง',
          electric_keys: ['E 992', 'E 997'],
          pneumatic_keys: [],
          accessories: ['ป้าย']
        }
      ]
    }
  });
  assert.equal(replaceKeysRes.status, 200);
  assert.ok(replaceKeysRes.data.createdEquipment.some(e => e.lototo_code === 'E 997'));
  assert.deepEqual(replaceKeysRes.data.removedEquipmentCodes, ['V 991']);

  const eqAfterCleanupRes = await jsonFetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  const codesAfterCleanup = new Set(eqAfterCleanupRes.data.equipment.map(e => e.lototo_code));
  assert.ok(codesAfterCleanup.has('E 997'));
  assert.ok(codesAfterCleanup.has('E 991'));
  assert.ok(!codesAfterCleanup.has('V 991'));
  assert.ok(!codesAfterCleanup.has('E 996'));
});
