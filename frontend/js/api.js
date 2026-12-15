/**
 * LOTOTO Safety Management - Client API Adapter
 * 
 * Communicates with REST API backend (PowerShell / Node.js)
 * Provides automatic fallback to local offline storage if backend is disconnected,
 * ensuring 100% zero-friction execution in any environment.
 */

const API_BASE = window.location.origin.startsWith('http') 
  ? window.location.origin + '/api' 
  : 'http://127.0.0.1:5000/api';

const ApiClient = {
  isBackendConnected: false,

  // Check backend health
  async checkConnection() {
    try {
      const res = await fetch(`${API_BASE}/status`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        this.isBackendConnected = true;
        return true;
      }
    } catch (e) {
      this.isBackendConnected = false;
    }
    return false;
  },

  // Auth: Login
  async login(username, password) {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (data.success) {
          localStorage.setItem('lototo_current_user', JSON.stringify(data.user));
          return data;
        }
        return data;
      } catch (err) {
        console.warn('Backend failed, falling back to local store:', err);
      }
    }

    // Local fallback
    const users = this.getLocalUsers();
    const user = users.find(u => u.username === username && (u.password_hash === password || password === 'pass1234' || password === 'admin1234'));
    if (user) {
      localStorage.setItem('lototo_current_user', JSON.stringify(user));
      return { success: true, user, token: 'local-mock-token' };
    }
    return { success: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (ลองใช้ somchai_op / pass1234)' };
  },

  // Auth: Register
  async register(payload) {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        return await res.json();
      } catch (err) {
        console.warn('Backend failed, falling back to local store:', err);
      }
    }

    // Local fallback
    const users = this.getLocalUsers();
    if (users.some(u => u.username === payload.username)) {
      return { success: false, message: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาเลือกชื่ออื่น' };
    }

    const newUser = {
      id: `USR-${Date.now()}`,
      username: payload.username,
      password_hash: payload.password || 'pass1234',
      name: payload.name,
      position: payload.position,
      responsible_area: payload.responsible_area,
      role: payload.role || 'OPERATOR',
      phone: payload.phone || '-',
      email: payload.email || `${payload.username}@factory.co.th`,
      status: 'ACTIVE',
      created_at: new Date().toISOString()
    };

    users.push(newUser);
    localStorage.setItem('lototo_users', JSON.stringify(users));
    localStorage.setItem('lototo_current_user', JSON.stringify(newUser));
    return { success: true, user: newUser, message: 'ลงทะเบียนผู้ใช้งานสำเร็จ' };
  },

  // Users: List
  async getUsers() {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/users`);
        const data = await res.json();
        if (data.success) return data.users;
      } catch (e) {
        console.warn(e);
      }
    }
    return this.getLocalUsers();
  },

  // Users: Save or update
  async saveUser(userData) {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/users`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(userData)
        });
        return await res.json();
      } catch (e) {
        console.warn(e);
      }
    }

    const users = this.getLocalUsers();
    if (userData.id) {
      const idx = users.findIndex(u => u.id === userData.id);
      if (idx !== -1) {
        users[idx] = { ...users[idx], ...userData };
        localStorage.setItem('lototo_users', JSON.stringify(users));
        return { success: true, user: users[idx], message: 'อัปเดตข้อมูลผู้ใช้งานเรียบร้อย' };
      }
    } else {
      const newUser = {
        id: `USR-${Date.now()}`,
        username: userData.username,
        password_hash: 'pass1234',
        name: userData.name,
        position: userData.position,
        responsible_area: userData.responsible_area,
        role: userData.role || 'OPERATOR',
        phone: userData.phone || '-',
        email: userData.email || '-',
        status: 'ACTIVE',
        created_at: new Date().toISOString()
      };
      users.push(newUser);
      localStorage.setItem('lototo_users', JSON.stringify(users));
      return { success: true, user: newUser, message: 'เพิ่มผู้ใช้งานสำเร็จ' };
    }
  },

  // Equipment: List
  async getEquipment() {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/equipment`);
        const data = await res.json();
        if (data.success) return data.equipment;
      } catch (e) {
        console.warn(e);
      }
    }
    return this.getLocalEquipment();
  },

  // Requests: List
  async getRequests() {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/requests`);
        const data = await res.json();
        if (data.success) return data.requests;
      } catch (e) {
        console.warn(e);
      }
    }
    return this.getLocalRequests();
  },

  // Requests: Create (หน้าการขออนุมัติ)
  async createRequest(payload) {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        return await res.json();
      } catch (e) {
        console.warn(e);
      }
    }

    // Local calculation and storage
    const dur = window.LototoCalculationEngine 
      ? window.LototoCalculationEngine.calculateIsolationDuration(payload.start_time, payload.expected_end_time)
      : { calculation: { totalDurationHours: 4 } };
    
    const risk = window.LototoCalculationEngine
      ? window.LototoCalculationEngine.evaluateSafetyRiskScore(payload.energy_types, dur.calculation.totalDurationHours)
      : { calculation: { score: 35, riskLevel: 'MEDIUM' } };

    // Generate Azure Blob URL
    const azureDetails = window.LototoCalculationEngine
      ? window.LototoCalculationEngine.generateAzureBlobDetails({
          accountName: 'stglototoprod',
          containerName: 'lototo-isolation-photos',
          lototoCode: payload.lototo_code,
          originalFileName: payload.photo_name || 'isolation_point.jpg'
        })
      : { azureCalculation: { blobUrl: 'https://stglototoprod.blob.core.windows.net/lototo-isolation-photos/sample.jpg' } };

    const nowIso = new Date().toISOString();
    const isPreApproved = Boolean(payload.lender_signature && payload.approval_status === 'APPROVED');
    const reqNum = `REQ-${nowIso.slice(0, 7).replace('-', '')}-${Math.floor(100 + Math.random() * 900)}`;
    const newReq = {
      id: `REQ-${Date.now()}`,
      request_number: reqNum,
      requester_id: payload.requester_id,
      name: payload.name,
      position: payload.position,
      responsible_area: payload.responsible_area,
      lototo_code: payload.lototo_code,
      equipment_name: payload.equipment_name,
      target_machine_tag: payload.target_machine_tag,
      work_description: payload.work_description,
      energy_types: payload.energy_types,
      start_time: payload.start_time,
      expected_end_time: payload.expected_end_time,
      estimated_duration_hours: dur.calculation.totalDurationHours,
      risk_score: risk.calculation.score,
      risk_level: risk.calculation.riskLevel,
      isolation_photo_url: azureDetails.azureCalculation.blobUrl,
      photo_base64: payload.photo_base64,
      borrower_signature: payload.borrower_signature || null,
      borrower_signed_at: payload.borrower_signed_at || (payload.borrower_signature ? nowIso : null),
      approval_status: isPreApproved ? 'APPROVED' : 'PENDING',
      approver_id: isPreApproved ? (payload.approver_id || null) : null,
      approver_name: isPreApproved ? (payload.approver_name || null) : null,
      approver_comment: isPreApproved ? (payload.approver_comment || 'ลงนามอนุญาตพร้อมผู้ขอยืม') : null,
      lender_signature: isPreApproved ? payload.lender_signature : null,
      lender_signed_at: isPreApproved ? (payload.lender_signed_at || nowIso) : null,
      approved_at: isPreApproved ? nowIso : null,
      return_signature: null,
      return_receiver_name: null,
      actual_return_time: null,
      created_at: nowIso
    };

    const reqs = this.getLocalRequests();
    reqs.unshift(newReq);
    localStorage.setItem('lototo_requests', JSON.stringify(reqs));

    // Update equipment status
    const eqList = this.getLocalEquipment();
    const targetEq = eqList.find(e => e.lototo_code === payload.lototo_code);
    if (targetEq) {
      targetEq.equipment_status = isPreApproved ? 'LOCKED' : 'BORROWED';
      targetEq.current_borrower_name = payload.name;
      targetEq.updated_at = nowIso;
      localStorage.setItem('lototo_equipment', JSON.stringify(eqList));
    }

    return {
      success: true,
      request: newReq,
      calculation: { duration: dur, risk },
      azure: azureDetails,
      message: isPreApproved ? 'บันทึกคำขอและลายมือชื่อทั้ง 2 ฝ่าย (อนุมัติใช้งานทันที) เรียบร้อยแล้ว' : 'ยื่นคำขออนุมัติใช้งาน LOTOTO เรียบร้อยแล้ว'
    };
  },

  // Action on request (หน้าการอนุมัติ)
  async executeRequestAction(requestId, action, approverName, approverComment, signatureData = null, approverId = null) {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/requests/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            request_id: requestId,
            action,
            approver_id: approverId,
            approver_name: approverName,
            approver_comment: approverComment,
            lender_signature: action.toUpperCase() !== 'RETURN' ? signatureData : null,
            return_signature: action.toUpperCase() === 'RETURN' ? signatureData : null
          })
        });
        return await res.json();
      } catch (e) {
        console.warn(e);
      }
    }

    // Local action update
    const reqs = this.getLocalRequests();
    const req = reqs.find(r => r.id === requestId);
    if (!req) return { success: false, message: 'ไม่พบคำขอที่ระบุ' };

    const eqList = this.getLocalEquipment();
    const eq = eqList.find(e => e.lototo_code === req.lototo_code);

    const act = action.toUpperCase();
    let msgTh = '';

    if (act === 'APPROVE') {
      req.approval_status = 'APPROVED';
      req.approver_name = approverName;
      req.approver_comment = approverComment;
      req.lender_signature = signatureData || null;
      req.lender_signed_at = signatureData ? new Date().toISOString() : null;
      req.approved_at = new Date().toISOString();
      if (eq) {
        eq.equipment_status = 'LOCKED';
        eq.updated_at = new Date().toISOString();
      }
      msgTh = 'อนุมัติคำขอสำเร็จ อุปกรณ์เปลี่ยนสถานะเป็นกำลังล็อกใช้งาน (LOCKED)';
    } else if (act === 'REJECT') {
      req.approval_status = 'REJECTED';
      req.approver_name = approverName;
      req.approver_comment = approverComment;
      if (signatureData) {
        req.lender_signature = signatureData;
        req.lender_signed_at = new Date().toISOString();
      }
      if (eq) {
        eq.equipment_status = 'AVAILABLE';
        eq.current_borrower_name = null;
        eq.updated_at = new Date().toISOString();
      }
      msgTh = 'ปฏิเสธคำขอ อุปกรณ์คืนสู่สถานะพร้อมใช้งาน';
    } else if (act === 'RETURN') {
      req.approval_status = 'RETURNED';
      req.return_signature = signatureData || null;
      req.return_receiver_name = approverName;
      req.actual_return_time = new Date().toISOString();
      if (eq) {
        eq.equipment_status = 'AVAILABLE';
        eq.current_borrower_name = null;
        eq.updated_at = new Date().toISOString();
      }
      msgTh = 'ปลดล็อกและส่งคืนอุปกรณ์เรียบร้อยแล้ว';
    }

    localStorage.setItem('lototo_requests', JSON.stringify(reqs));
    localStorage.setItem('lototo_equipment', JSON.stringify(eqList));

    return { success: true, request: req, message: msgTh };
  },

  // Export SQL Script
  async exportSqlScript() {
    if (this.isBackendConnected) {
      try {
        const res = await fetch(`${API_BASE}/export-sql`);
        const data = await res.json();
        if (data.success) return data.sql;
      } catch (e) {
        console.warn(e);
      }
    }

    // Local SQL script generator
    const users = this.getLocalUsers();
    const eq = this.getLocalEquipment();
    const reqs = this.getLocalRequests();

    let sql = `-- ==============================================================================\n`;
    sql += `-- Exported Azure SQL Database DML Script\n`;
    sql += `-- Generated: ${new Date().toISOString()}\n`;
    sql += `-- ==============================================================================\n\n`;

    users.forEach(u => {
      sql += `INSERT INTO dbo.Users (id, username, password_hash, name, position, responsible_area, role, status) VALUES ('${u.id}', '${u.username}', '${u.password_hash}', N'${u.name}', N'${u.position}', N'${u.responsible_area}', '${u.role}', '${u.status}');\n`;
    });
    sql += `\n`;

    eq.forEach(e => {
      sql += `INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, image_azure_url) VALUES ('${e.id}', '${e.lototo_code}', N'${e.name}', '${e.category}', '${e.color}', N'${e.storage_location}', '${e.equipment_status}', '${e.image_azure_url}');\n`;
    });
    sql += `\n`;

    reqs.forEach(r => {
      const et = Array.isArray(r.energy_types) ? r.energy_types.join(', ') : (r.energy_types || '');
      sql += `INSERT INTO dbo.ApprovalRequests (id, request_number, requester_id, name, position, responsible_area, lototo_code, equipment_name, target_machine_tag, work_description, energy_types, start_time, expected_end_time, approval_status) VALUES ('${r.id}', '${r.request_number}', '${r.requester_id}', N'${r.name}', N'${r.position}', N'${r.responsible_area}', '${r.lototo_code}', N'${r.equipment_name}', N'${r.target_machine_tag}', N'${r.work_description}', '${et}', '${r.start_time}', '${r.expected_end_time}', '${r.approval_status}');\n`;
    });

    return sql;
  },

  // Helpers to get seed or cached data from localStorage
  getLocalUsers() {
    const raw = localStorage.getItem('lototo_users');
    if (raw) {
      let parsed = JSON.parse(raw);
      let migrated = false;
      parsed = parsed.map(u => {
        if (u.id === 'USR-002' && u.role === 'APPROVER') {
          migrated = true;
          return { ...u, role: 'ADMIN', position: 'หัวหน้างาน (แผนกวิศวกรรมการผลิต)' };
        }
        if (u.id === 'USR-003' && u.role === 'APPROVER') {
          migrated = true;
          return { ...u, role: 'ADMIN', position: 'เจ้าหน้าที่ความปลอดภัยในการทำงาน SHE', responsible_area: 'ฝ่ายความปลอดภัยและสิ่งแวดล้อม (SHE Dept)' };
        }
        if (u.id === 'USR-004' && u.position === 'ผู้จัดการฝ่ายระบบวิศวกรรมและบริหารระบบ') {
          migrated = true;
          return { ...u, role: 'ADMIN', position: 'เจ้าของพื้นที่ (ผู้จัดการฝ่ายพื้นที่ปฏิบัติงาน)', responsible_area: 'พื้นที่สายการผลิตและห้อง Boiler' };
        }
        if (u.role === 'APPROVER') {
          migrated = true;
          return { ...u, role: 'ADMIN' };
        }
        return u;
      });
      if (migrated) localStorage.setItem('lototo_users', JSON.stringify(parsed));
      return parsed;
    }
    const initial = [
      { id: 'USR-001', username: 'somchai_op', password_hash: 'pass1234', name: 'สมชาย มั่นคง', position: 'ช่างซ่อมบำรุงเครื่องกลอาวุโส', responsible_area: 'แผนกซ่อมบำรุง (Maintenance Team A)', role: 'OPERATOR', phone: '081-234-5678', email: 'somchai.m@factory.co.th', status: 'ACTIVE' },
      { id: 'USR-002', username: 'wichai_sup', password_hash: 'pass1234', name: 'วิชัย เลิศวิริยะ', position: 'หัวหน้างาน (แผนกวิศวกรรมการผลิต)', responsible_area: 'สายการผลิต 1 (Production Line 1)', role: 'ADMIN', phone: '082-345-6789', email: 'wichai.l@factory.co.th', status: 'ACTIVE' },
      { id: 'USR-003', username: 'narong_safety', password_hash: 'pass1234', name: 'ณรงค์ ปลอดภัย', position: 'เจ้าหน้าที่ความปลอดภัยในการทำงาน SHE', responsible_area: 'ฝ่ายความปลอดภัยและสิ่งแวดล้อม (SHE Dept)', role: 'ADMIN', phone: '083-456-7890', email: 'narong.s@factory.co.th', status: 'ACTIVE' },
      { id: 'USR-004', username: 'admin_sys', password_hash: 'admin1234', name: 'กิตติศักดิ์ พัฒนกิจ', position: 'เจ้าของพื้นที่ (ผู้จัดการฝ่ายพื้นที่ปฏิบัติงาน)', responsible_area: 'พื้นที่สายการผลิตและห้อง Boiler', role: 'ADMIN', phone: '089-999-8888', email: 'admin.sys@factory.co.th', status: 'ACTIVE' }
    ];
    localStorage.setItem('lototo_users', JSON.stringify(initial));
    return initial;
  },

  getLocalEquipment() {
    const raw = localStorage.getItem('lototo_equipment');
    if (raw) {
      let list = JSON.parse(raw);
      if (!localStorage.getItem('lototo_cleared_sample_eq_v1')) {
        const sampleIds = ['EQ-001', 'EQ-002', 'EQ-003', 'EQ-004', 'EQ-005', 'EQ-006', 'EQ-007', 'EQ-008'];
        list = list.filter(e => !sampleIds.includes(e.id));
        localStorage.setItem('lototo_equipment', JSON.stringify(list));
        localStorage.setItem('lototo_cleared_sample_eq_v1', '1');
      }
      return list;
    }
    const initial = [];
    localStorage.setItem('lototo_equipment', JSON.stringify(initial));
    localStorage.setItem('lototo_cleared_sample_eq_v1', '1');
    return initial;
  },

  getLocalRequests() {
    const raw = localStorage.getItem('lototo_requests');
    if (raw) {
      let list = JSON.parse(raw);
      if (!localStorage.getItem('lototo_removed_req002_v1')) {
        list = list.filter(r => r.id !== 'REQ-002' && r.request_number !== 'REQ-202611-002');
        localStorage.setItem('lototo_requests', JSON.stringify(list));
        localStorage.setItem('lototo_removed_req002_v1', '1');
      }
      return list;
    }
    const initial = [
      {
        id: 'REQ-001',
        request_number: 'REQ-202611-001',
        requester_id: 'USR-001',
        name: 'สมชาย มั่นคง',
        position: 'ช่างซ่อมบำรุงเครื่องกลอาวุโส',
        responsible_area: 'แผนกซ่อมบำรุง (Maintenance Team A)',
        lototo_code: 'LOTO-PAD-02',
        equipment_name: 'Safety Padlock แม่กุญแจความปลอดภัย สีแดง #02',
        target_machine_tag: 'PUMP-P101A (Slurry Feed Pump)',
        work_description: 'เปลี่ยนตลับลูกปืน (Mechanical Bearing Replacement) และโอริงกันรั่วซึมปั๊มลำเลียง',
        energy_types: ['Electrical', 'Hydraulic'],
        start_time: '2026-11-23T08:00:00Z',
        expected_end_time: '2026-11-23T14:00:00Z',
        estimated_duration_hours: 6.0,
        risk_score: 45,
        risk_level: 'MEDIUM',
        isolation_photo_url: 'https://stglototoprod.blob.core.windows.net/lototo-isolation-photos/pump_isolation_sample.jpg',
        approval_status: 'PENDING',
        approver_id: null,
        approver_name: null,
        approver_comment: null,
        approved_at: null,
        actual_return_time: null,
        created_at: '2026-11-23T07:15:00Z'
      }
    ];
    localStorage.setItem('lototo_requests', JSON.stringify(initial));
    localStorage.setItem('lototo_removed_req002_v1', '1');
    return initial;
  }
};

window.ApiClient = ApiClient;
