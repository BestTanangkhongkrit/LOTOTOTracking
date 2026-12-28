/**
 * LOTOTO Safety Management - Production Express Application Factory
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const bcrypt = require('bcryptjs');

const LototoCalculationEngine = require('./calculation_engine');
const { signToken, createAuthMiddleware } = require('./middleware/auth');

const ALLOWED_ROLES = new Set(['OPERATOR', 'ADMIN']);
const ALLOWED_USER_STATUS = new Set(['ACTIVE', 'INACTIVE', 'SUSPENDED']);
const ALLOWED_ACTIONS = new Set(['APPROVE', 'REJECT', 'RETURN']);

const WORK_AREA_HIERARCHY = [
  {
    code: 'PD1',
    label: 'PD1',
    groups: [
      { code: 'PD1 Pack', label: 'PD1 Pack', main_area: 'PD1' },
      { code: 'PD1 Mix', label: 'PD1 Mix', main_area: 'PD1' }
    ]
  },
  {
    code: 'PD2',
    label: 'PD2',
    groups: [
      { code: 'PD2 Pack', label: 'PD2 Pack', main_area: 'PD2' },
      { code: 'PD2 Mix', label: 'PD2 Mix', main_area: 'PD2' }
    ]
  }
];

const WORK_AREA_GROUP_MAP = new Map([
  ['PD1 Pack', 'PD1'],
  ['PD1 Mix', 'PD1'],
  ['PD2 Pack', 'PD2'],
  ['PD2 Mix', 'PD2']
]);

const ALLOWED_MAIN_AREAS = new Set(['PD1', 'PD2']);

const WORK_AREA_GROUP_ORDER = new Map([
  ['PD1 Pack', 0],
  ['PD1 Mix', 1],
  ['PD2 Pack', 2],
  ['PD2 Mix', 3]
]);

function getWorkAreaSubRank(area) {
  const name = String((area && area.name) || '').trim();
  const mainArea = String((area && area.main_area) || '').trim().toUpperCase();
  const normalized = name.replace(/[\s_-]+/g, ' ').trim().toUpperCase();

  if (mainArea === 'PD1' || !mainArea) {
    if (/^(LINE|MIX)\s*ICE$/.test(normalized)) {
      return { bucket: 0, num: 0 };
    }
    const lineMatch = normalized.match(/^(LINE|MIX)\s*(\d+)(?:\s+\d+)?$/);
    if (lineMatch) {
      return { bucket: 1, num: parseInt(lineMatch[2], 10) };
    }
  }
  return { bucket: 2, num: 0 };
}

function compareWorkAreaSubAreas(a, b) {
  const rankA = getWorkAreaSubRank(a);
  const rankB = getWorkAreaSubRank(b);
  if (rankA.bucket !== rankB.bucket) {
    return rankA.bucket - rankB.bucket;
  }
  if (rankA.bucket === 1 && rankA.num !== rankB.num) {
    return rankA.num - rankB.num;
  }
  const nameA = String((a && a.name) || '').trim();
  const nameB = String((b && b.name) || '').trim();
  return nameA.localeCompare(nameB, 'th', { numeric: true, sensitivity: 'base' });
}

function sortWorkAreas(workAreas = []) {
  return [...workAreas].sort((a, b) => {
    const mainA = a && a.main_area === 'PD1' ? 0 : a && a.main_area === 'PD2' ? 1 : 2;
    const mainB = b && b.main_area === 'PD1' ? 0 : b && b.main_area === 'PD2' ? 1 : 2;
    if (mainA !== mainB) return mainA - mainB;

    const grpA = WORK_AREA_GROUP_ORDER.has(a && a.sub_group) ? WORK_AREA_GROUP_ORDER.get(a.sub_group) : 99;
    const grpB = WORK_AREA_GROUP_ORDER.has(b && b.sub_group) ? WORK_AREA_GROUP_ORDER.get(b.sub_group) : 99;
    if (grpA !== grpB) return grpA - grpB;

    return compareWorkAreaSubAreas(a, b);
  });
}

function buildWorkAreaHierarchy(workAreas = []) {
  return WORK_AREA_HIERARCHY.map(main => ({
    code: main.code,
    label: main.label,
    groups: main.groups.map(group => ({
      code: group.code,
      label: group.label,
      main_area: group.main_area,
      sub_areas: workAreas.filter(w => w.sub_group === group.code).sort(compareWorkAreaSubAreas)
    }))
  }));
}

function formatWorkAreaLabel(mainArea, subGroup, subName) {
  return [mainArea, subGroup, subName].filter(Boolean).join(' / ') || null;
}

function inferWorkAreaLinkFromName(rawName) {
  const name = String(rawName || '').trim();
  if (!name) return null;
  if (WORK_AREA_GROUP_MAP.has(name)) {
    return { main_area: WORK_AREA_GROUP_MAP.get(name), sub_group: name };
  }
  const normalized = name.replace(/[\s_-]+/g, ' ').trim().toUpperCase();
  if (normalized === 'PD1 PACK' || (normalized.includes('PD1') && normalized.includes('PACK'))) {
    return { main_area: 'PD1', sub_group: 'PD1 Pack' };
  }
  if (normalized === 'PD1 MIX' || (normalized.includes('PD1') && normalized.includes('MIX'))) {
    return { main_area: 'PD1', sub_group: 'PD1 Mix' };
  }
  if (normalized.includes('ท้ายไลน์ 1') || normalized.includes('ท้ายไลน์1') || (normalized.includes('PD1') && normalized.includes('ท้ายไลน์'))) {
    return { main_area: 'PD1', sub_group: 'PD1 Pack' };
  }
  if (normalized === 'PD2 PACK' || (normalized.includes('PD2') && normalized.includes('PACK'))) {
    return { main_area: 'PD2', sub_group: 'PD2 Pack' };
  }
  if (normalized === 'PD2 MIX' || (normalized.includes('PD2') && normalized.includes('MIX'))) {
    return { main_area: 'PD2', sub_group: 'PD2 Mix' };
  }
  if (normalized.includes('ท้ายไลน์ 2') || normalized.includes('ท้ายไลน์2') || (normalized.includes('PD2') && normalized.includes('ท้ายไลน์'))) {
    return { main_area: 'PD2', sub_group: 'PD2 Pack' };
  }
  if (normalized.includes('PD2')) {
    return { main_area: 'PD2', sub_group: 'PD2 Pack' };
  }
  if (normalized.includes('PD1')) {
    return { main_area: 'PD1', sub_group: 'PD1 Pack' };
  }
  return null;
}

const BORROW_KEY_CHECKLIST = [
  {
    id: 'verify_lock_and_key_code',
    label: 'ตรวจสอบรหัสแม่กุญแจและลูกกุญแจตรงตามรายการที่ขอยืม (1 แม่กุญแจ : 1 ลูกกุญแจ)'
  },
  {
    id: 'verify_lock_condition_and_tag',
    label: 'ตรวจสภาพแม่กุญแจ ก้ามปู (Hasp) และป้ายเตือน Danger Tag พร้อมใช้งานและระบุชื่อผู้ยืมชัดเจน'
  },
  {
    id: 'verify_isolation_point_and_area',
    label: 'ยืนยันจุดตัดแยกพลังงาน หมายเลขเครื่องจักร และพื้นที่การทำงานถูกต้องตรงกัน'
  },
  {
    id: 'verify_zero_energy_tryout',
    label: 'ตัดแยกแหล่งพลังงานอันตรายและทดสอบ Tryout ยืนยันพลังงานเป็นศูนย์ (Zero Energy) แล้ว'
  },
  {
    id: 'verify_key_custody_rule',
    label: 'ผู้ขอยืมรับทราบข้อกำหนดการถือลูกกุญแจไว้กับตัวตลอดเวลา และห้ามส่งต่อให้ผู้อื่น'
  }
];

const RETURN_KEY_CHECKLIST = [
  {
    id: 'verify_work_completed_and_tools_cleared',
    label: 'งานซ่อมบำรุงเสร็จสมบูรณ์ เก็บเครื่องมือและวัสดุออกจากพื้นที่เครื่องจักรครบถ้วน'
  },
  {
    id: 'verify_personnel_safe_and_guards_restored',
    label: 'ตรวจสอบความปลอดภัยพื้นที่ ไม่มีผู้ปฏิบัติงานในจุดอันตราย และติดตั้งฝาครอบ/การ์ดกลับครบแล้ว'
  },
  {
    id: 'verify_affected_notified_before_unlock',
    label: 'แจ้งหัวหน้างาน/เจ้าของพื้นที่และผู้เกี่ยวข้องทุกคนก่อนปลดล็อกและจ่ายพลังงานกลับ'
  },
  {
    id: 'verify_lock_tag_removed_and_key_returned',
    label: 'ปลดแม่กุญแจและป้ายเตือนออกจากจุดล็อกแล้ว พร้อมส่งคืนแม่กุญแจและลูกกุญแจครบถ้วนตรงรหัส'
  },
  {
    id: 'verify_equipment_stored_ready',
    label: 'ตรวจสภาพอุปกรณ์ LOTOTO ไม่ชำรุด และจัดเก็บกลับเข้าตู้สถานีในสถานะพร้อมใช้งาน'
  }
];

function normalizeActionChecklist(action, rawChecklist, actorName, customReturnTemplate = null) {
  if (rawChecklist === undefined || rawChecklist === null) {
    return { valid: true, items: null };
  }

  const template = action === 'RETURN'
    ? (Array.isArray(customReturnTemplate) ? customReturnTemplate : RETURN_KEY_CHECKLIST)
    : BORROW_KEY_CHECKLIST;
  if (template.length === 0) {
    return { valid: true, items: [] };
  }
  const checkedMap = new Map();

  if (Array.isArray(rawChecklist)) {
    for (const entry of rawChecklist) {
      if (entry && typeof entry === 'object' && entry.id) {
        checkedMap.set(String(entry.id), Boolean(entry.checked));
      } else if (typeof entry === 'string') {
        checkedMap.set(entry, true);
      }
    }
  } else if (typeof rawChecklist === 'object') {
    for (const [k, v] of Object.entries(rawChecklist)) {
      checkedMap.set(String(k), Boolean(v));
    }
  } else {
    return {
      valid: false,
      message: 'รูปแบบข้อมูลรายการเช็คลิสต์ไม่ถูกต้อง'
    };
  }

  const nowIso = new Date().toISOString();
  const normalized = template.map(item => ({
    id: item.id,
    label: item.label,
    checked: Boolean(checkedMap.get(item.id)),
    checked_at: checkedMap.get(item.id) ? nowIso : null,
    checked_by: checkedMap.get(item.id) ? actorName : null
  }));

  if (action === 'APPROVE' || action === 'RETURN') {
    const allChecked = normalized.every(item => item.checked);
    if (!allChecked) {
      return {
        valid: false,
        message: action === 'APPROVE'
          ? 'กรุณาตรวจสอบและติ๊กเช็คลิสต์การยืมกุญแจให้ครบทุกรายการก่อนอนุมัติ'
          : 'กรุณาตรวจสอบและติ๊กเช็คลิสต์การคืนกุญแจให้ครบทุกรายการก่อนตรวจรับคืน'
      };
    }
  }

  return { valid: true, items: normalized };
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function sanitizeText(val, maxLen = 1000) {
  if (val === undefined || val === null) return '';
  return String(val).trim().slice(0, maxLen);
}

function extractBaseKeyCode(rawLabel) {
  const cleaned = String(rawLabel || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .replace(/^([A-Z])\s*(\d+)$/, '$1 $2');
  return cleaned.slice(0, 50);
}

function normalizeStringList(rawValue, maxLen = 100) {
  const items = Array.isArray(rawValue)
    ? rawValue
    : typeof rawValue === 'string'
      ? rawValue.split(/[\n,]+/)
      : [];
  const seen = new Set();
  const result = [];
  for (const raw of items) {
    const cleaned = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

function normalizeMachineMappings(rawMappings) {
  if (!Array.isArray(rawMappings) || rawMappings.length === 0) {
    return {
      valid: false,
      message: 'กรุณาระบุตำแหน่งและรหัสกุญแจอย่างน้อย 1 ตำแหน่ง (เช่น ช่างซ่อมบำรุง หรือ พนักงานคุมเครื่อง)'
    };
  }

  const seenPositions = new Set();
  const normalized = [];

  for (let i = 0; i < rawMappings.length; i += 1) {
    const entry = rawMappings[i] || {};
    const positionName = sanitizeText(entry.position_name, 100);
    if (!positionName) {
      return { valid: false, message: 'กรุณาระบุชื่อตำแหน่งให้ครบทุกรายการ' };
    }
    const posKey = positionName.toLowerCase();
    if (seenPositions.has(posKey)) {
      return { valid: false, message: `ตำแหน่ง "${positionName}" ซ้ำกันในเครื่องจักรเดียวกัน` };
    }
    seenPositions.add(posKey);

    const electricKeys = normalizeStringList(entry.electric_keys, 100);
    const pneumaticKeys = normalizeStringList(entry.pneumatic_keys, 100);
    const accessories = normalizeStringList(entry.accessories, 100);

    if (electricKeys.length === 0 && pneumaticKeys.length === 0) {
      return {
        valid: false,
        message: `กรุณาระบุรหัสกุญแจอย่างน้อย 1 รายการสำหรับตำแหน่ง "${positionName}"`
      };
    }

    normalized.push({
      id: `MPM-${Date.now()}-${i + 1}-${Math.floor(100 + Math.random() * 900)}`,
      position_name: positionName,
      electric_keys: electricKeys,
      pneumatic_keys: pneumaticKeys,
      accessories,
      sort_order: i + 1
    });
  }

  return { valid: true, mappings: normalized };
}

function normalizeEquipmentCodeInput(rawCode) {
  return sanitizeText(rawCode, 50)
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .replace(/^([A-Z])\s*(\d+)$/, '$1 $2')
    .slice(0, 50);
}

function isPneumaticKeyType(category, color) {
  const cat = String(category || '').toLowerCase();
  const col = String(color || '').toLowerCase();
  return (
    cat.includes('ลม') ||
    cat.includes('valve') ||
    cat.includes('pneumatic') ||
    col.includes('เหลือง') ||
    col.includes('yellow')
  );
}

function extractKeyNoteText(rawLabel) {
  const text = String(rawLabel || '');
  const openIdx = text.indexOf('(');
  const closeIdx = text.lastIndexOf(')');
  if (openIdx >= 0 && closeIdx > openIdx + 1) {
    return text.slice(openIdx + 1, closeIdx).trim();
  }
  return '';
}

function formatKeyLabelWithCode(rawLabel, newCode) {
  const note = extractKeyNoteText(rawLabel);
  return note ? `${newCode} (${note})`.slice(0, 100) : newCode;
}

function collectMachineBaseKeyCodes(mappings) {
  const set = new Set();
  for (const m of mappings || []) {
    for (const label of m.electric_keys || []) {
      const code = extractBaseKeyCode(label);
      if (code) set.add(code);
    }
    for (const label of m.pneumatic_keys || []) {
      const code = extractBaseKeyCode(label);
      if (code) set.add(code);
    }
  }
  return set;
}

function dedupeKeyLabels(labels) {
  const seen = new Set();
  const result = [];
  for (const raw of labels || []) {
    const cleaned = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

async function syncEquipmentChangeInMachines(db, oldCode, newCode, { newCategory, newColor, targetMachineId } = {}) {
  const machines = await db.listMachines();
  const targetIsPneumatic = newCategory || newColor ? isPneumaticKeyType(newCategory, newColor) : null;
  const updatedMachines = [];

  for (const machine of machines) {
    if (targetMachineId && machine.id !== targetMachineId) continue;
    const mappings = Array.isArray(machine.position_mappings) ? machine.position_mappings : [];
    let machineChanged = false;
    const nextMappings = [];

    for (let i = 0; i < mappings.length; i += 1) {
      const m = mappings[i];
      const nextElectric = [];
      const nextPneumatic = [];
      let mappingChanged = false;

      for (const label of m.electric_keys || []) {
        if (extractBaseKeyCode(label) === oldCode) {
          const updatedLabel = formatKeyLabelWithCode(label, newCode);
          if (targetIsPneumatic === true) {
            nextPneumatic.push(updatedLabel);
            mappingChanged = true;
          } else {
            nextElectric.push(updatedLabel);
            if (updatedLabel !== label) mappingChanged = true;
          }
        } else {
          nextElectric.push(label);
        }
      }

      for (const label of m.pneumatic_keys || []) {
        if (extractBaseKeyCode(label) === oldCode) {
          const updatedLabel = formatKeyLabelWithCode(label, newCode);
          if (targetIsPneumatic === false) {
            nextElectric.push(updatedLabel);
            mappingChanged = true;
          } else {
            nextPneumatic.push(updatedLabel);
            if (updatedLabel !== label) mappingChanged = true;
          }
        } else {
          nextPneumatic.push(label);
        }
      }

      if (mappingChanged) machineChanged = true;
      nextMappings.push({
        id: `MPM-${Date.now()}-${i + 1}-${Math.floor(100 + Math.random() * 900)}`,
        position_name: m.position_name,
        electric_keys: dedupeKeyLabels(nextElectric),
        pneumatic_keys: dedupeKeyLabels(nextPneumatic),
        accessories: Array.isArray(m.accessories) ? m.accessories : [],
        sort_order: m.sort_order !== undefined ? m.sort_order : i + 1
      });
    }

    if (machineChanged) {
      const updated = await db.updateMachineWithMappings(
        machine.id,
        {
          name: machine.name,
          work_area_id: machine.work_area_id || null,
          work_area_main: machine.work_area_main,
          work_area_group: machine.work_area_group,
          work_area_sub: machine.work_area_sub,
          description: machine.description || null
        },
        nextMappings
      );
      if (updated) updatedMachines.push(updated);
    }
  }

  return updatedMachines;
}

async function unlinkEquipmentCodeFromMachines(db, targetCode) {
  const machines = await db.listMachines();
  const updatedMachines = [];

  for (const machine of machines) {
    const mappings = Array.isArray(machine.position_mappings) ? machine.position_mappings : [];
    let machineChanged = false;
    const nextMappings = [];

    for (let i = 0; i < mappings.length; i += 1) {
      const m = mappings[i];
      const nextElectric = (m.electric_keys || []).filter(label => extractBaseKeyCode(label) !== targetCode);
      const nextPneumatic = (m.pneumatic_keys || []).filter(label => extractBaseKeyCode(label) !== targetCode);
      if (
        nextElectric.length !== (m.electric_keys || []).length ||
        nextPneumatic.length !== (m.pneumatic_keys || []).length
      ) {
        machineChanged = true;
      }
      if (nextElectric.length > 0 || nextPneumatic.length > 0) {
        nextMappings.push({
          id: `MPM-${Date.now()}-${i + 1}-${Math.floor(100 + Math.random() * 900)}`,
          position_name: m.position_name,
          electric_keys: nextElectric,
          pneumatic_keys: nextPneumatic,
          accessories: Array.isArray(m.accessories) ? m.accessories : [],
          sort_order: m.sort_order !== undefined ? m.sort_order : i + 1
        });
      }
    }

    if (machineChanged) {
      const updated = await db.updateMachineWithMappings(
        machine.id,
        {
          name: machine.name,
          work_area_id: machine.work_area_id || null,
          work_area_main: machine.work_area_main,
          work_area_group: machine.work_area_group,
          work_area_sub: machine.work_area_sub,
          description: machine.description || null
        },
        nextMappings
      );
      if (updated) updatedMachines.push(updated);
    }
  }

  return updatedMachines;
}

async function ensureEquipmentForMachineMappings(db, mappings, workAreaGroup, workAreaSub, machineName) {
  const storageLoc = [workAreaGroup, workAreaSub].filter(Boolean).join(' / ') || 'LOTO Station';
  const entries = [];
  for (const m of mappings) {
    for (const label of m.electric_keys || []) {
      const code = extractBaseKeyCode(label);
      if (code) entries.push({ code, label, category: 'กุญแจไฟฟ้า', color: 'สีฟ้า' });
    }
    for (const label of m.pneumatic_keys || []) {
      const code = extractBaseKeyCode(label);
      if (code) entries.push({ code, label, category: 'กุญแจลม', color: 'สีเหลือง' });
    }
  }

  const seenCodes = new Set();
  const createdEquipment = [];
  for (const item of entries) {
    if (seenCodes.has(item.code)) continue;
    seenCodes.add(item.code);
    const existing = await db.findEquipmentByCode(item.code);
    if (existing) continue;
    try {
      const created = await db.createEquipment({
        id: `EQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        lototo_code: item.code,
        name: `${item.category} ${item.code} (${item.color})`,
        category: item.category,
        color: item.color,
        storage_location: storageLoc.slice(0, 100),
        equipment_status: 'AVAILABLE',
        image_azure_url: null,
        notes: machineName ? `${workAreaSub || ''} - ${machineName}`.trim().slice(0, 255) : null
      });
      if (created) createdEquipment.push(created);
    } catch (err) {
      if (!(err && (err.number === 2601 || err.number === 2627))) {
        throw err;
      }
    }
  }
  return createdEquipment;
}

function isValidIsoDate(val) {
  if (!val) return false;
  const d = new Date(val);
  return !Number.isNaN(d.getTime());
}

function createApp({ config, db, storage }) {
  const app = express();
  const { requireAuth, requireAdmin } = createAuthMiddleware({ db, config });

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://cdn.tailwindcss.com'],
          scriptSrcAttr: ["'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://*.blob.core.windows.net'],
          connectSrc: ["'self'", 'https://*.blob.core.windows.net'],
          upgradeInsecureRequests: null
        }
      }
    })
  );

  if (config.corsOrigins && config.corsOrigins.length > 0) {
    app.use(
      cors({
        origin(origin, cb) {
          if (!origin || config.corsOrigins.includes(origin)) {
            return cb(null, true);
          }
          return cb(new Error('Not allowed by CORS'));
        }
      })
    );
  } else {
    app.use(cors());
  }

  app.use(express.json({ limit: '15mb' }));
  app.use(express.static(path.join(__dirname, '..', 'frontend')));

  function enrichRequestPhoto(reqItem) {
    if (!reqItem) return reqItem;
    const enriched = { ...reqItem };
    if (enriched.azure_blob_blobname && storage.isConfigured) {
      enriched.isolation_photo_url = storage.getReadSasUrl(
        enriched.azure_blob_blobname,
        enriched.isolation_photo_url
      );
    }
    if (enriched.return_azure_blob_blobname && storage.isConfigured) {
      enriched.return_photo_url = storage.getReadSasUrl(
        enriched.return_azure_blob_blobname,
        enriched.return_photo_url
      );
    }
    return enriched;
  }

  function ensureAuthAndDbReady(req, res, next) {
    if (!config.isAuthConfigured) {
      return res.status(503).json({
        success: false,
        message: 'ระบบยังไม่ได้ตั้งค่า JWT_SECRET บน Environment Variables'
      });
    }
    if (!db.isConfigured) {
      return res.status(503).json({
        success: false,
        message: 'ระบบยังไม่ได้ตั้งค่า Azure SQL Database บน Environment Variables'
      });
    }
    return next();
  }

  function buildStorageStats(storageMode) {
    if (storageMode !== 'free') return null;
    const dbSizeBytes = typeof db.getDbFileSizeBytes === 'function' ? db.getDbFileSizeBytes() : 0;
    const uploadInfo = typeof storage.getUploadStats === 'function'
      ? storage.getUploadStats()
      : { uploadCount: 0, uploadsBytes: 0 };
    return {
      dbSizeBytes,
      uploadsBytes: uploadInfo.uploadsBytes,
      uploadCount: uploadInfo.uploadCount,
      totalBytes: dbSizeBytes + uploadInfo.uploadsBytes,
      quotaMb: 1024
    };
  }

  async function resolveEquipmentListByCodes(codes = []) {
    const result = [];
    const seen = new Set();
    for (const raw of codes) {
      const code = String(raw || '').trim();
      if (!code || seen.has(code.toUpperCase())) continue;
      seen.add(code.toUpperCase());
      const eq = await db.findEquipmentByCode(code);
      if (eq) result.push(eq);
    }
    return result;
  }

  function extractRequestCodes(reqObj) {
    if (!reqObj) return [];
    if (Array.isArray(reqObj.lototo_codes) && reqObj.lototo_codes.length > 0) {
      return reqObj.lototo_codes.map(item => (item && typeof item === 'object' ? item.code : item)).filter(Boolean);
    }
    return String(reqObj.lototo_code || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }

  // 1. Health & Readiness Status
  app.get(
    '/api/status',
    asyncHandler(async (req, res) => {
      const dbConnected = await db.checkHealth();
      const missingConfig = config.getMissingConfigKeys();
      const storageMode = config.storageMode || (db.mode === 'free' ? 'free' : 'azure');
      const allReady = dbConnected && config.isAuthConfigured && storage.isConfigured;
      const storageStats = buildStorageStats(storageMode);

      res.status(dbConnected && config.isAuthConfigured ? 200 : 503).json({
        status: allReady ? 'ONLINE' : 'MISCONFIGURED',
        service: storageMode === 'free'
          ? 'LOTOTO Safety System Backend (Azure Free Plan)'
          : 'LOTOTO Safety System Backend (Production)',
        storageMode,
        storageStats,
        timestamp: new Date().toISOString(),
        databaseConnected: dbConnected,
        azureStorageConnected: storage.isConfigured,
        authConfigured: config.isAuthConfigured,
        allowSelfRegister: config.auth.allowSelfRegister,
        missingConfig
      });
    })
  );

  // 1.2 Single-Call Public Auth Init (replaces 3 separate login-screen GET requests)
  app.get(
    '/api/auth/init',
    asyncHandler(async (req, res) => {
      const dbConnected = await db.checkHealth();
      const missingConfig = config.getMissingConfigKeys();
      const storageMode = config.storageMode || (db.mode === 'free' ? 'free' : 'azure');
      const allReady = dbConnected && config.isAuthConfigured && storage.isConfigured;

      let needsSetup = false;
      let positions = [];
      if (dbConnected && config.isAuthConfigured) {
        const [totalUsers, posList] = await Promise.all([
          db.getUserCount(),
          db.listPositions()
        ]);
        needsSetup = totalUsers === 0;
        positions = posList.map(p => ({ id: p.id, name: p.name, created_at: p.created_at }));
      }

      res.status(dbConnected && config.isAuthConfigured ? 200 : 503).json({
        success: dbConnected && config.isAuthConfigured,
        status: allReady ? 'ONLINE' : 'MISCONFIGURED',
        storageMode,
        databaseConnected: dbConnected,
        azureStorageConnected: storage.isConfigured,
        authConfigured: config.isAuthConfigured,
        allowSelfRegister: config.auth.allowSelfRegister,
        missingConfig,
        needsSetup,
        positions
      });
    })
  );

  // 1.3 Single-Call Authenticated Bootstrap (replaces 10 separate GET requests on initial login / manual sync)
  app.get(
    '/api/bootstrap',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const isAdmin = req.user.role === 'ADMIN';
      const storageMode = config.storageMode || (db.mode === 'free' ? 'free' : 'azure');

      const tasks = [
        db.listEquipment(),
        db.listRequests(),
        db.listApprovers(),
        db.listWorkAreas(),
        db.listPositions(),
        db.listResponsibleAreas(),
        db.listChecklistItems(),
        db.listMachines()
      ];
      if (isAdmin) {
        tasks.push(db.listUsers());
      }

      const results = await Promise.all(tasks);
      const workAreas = sortWorkAreas(results[3] || []);
      const positions = (results[4] || []).map(p => ({ id: p.id, name: p.name, created_at: p.created_at }));
      const responsibleAreas = (results[5] || []).map(a => ({
        id: a.id,
        name: a.name,
        main_area: a.main_area,
        sub_group: a.sub_group,
        created_at: a.created_at
      }));
      const checklistItems = (results[6] || []).map(item => ({
        id: item.id,
        label: item.label,
        sort_order: item.sort_order,
        created_at: item.created_at
      }));

      res.json({
        success: true,
        user: req.user,
        equipment: results[0] || [],
        requests: (results[1] || []).map(enrichRequestPhoto),
        approvers: results[2] || [],
        workAreas,
        hierarchy: buildWorkAreaHierarchy(workAreas),
        positions,
        responsibleAreas,
        checklistItems,
        machines: results[7] || [],
        users: isAdmin ? (results[8] || []) : [],
        serverStatus: {
          status: 'ONLINE',
          storageMode,
          storageStats: buildStorageStats(storageMode),
          databaseConnected: true,
          azureStorageConnected: storage.isConfigured,
          authConfigured: config.isAuthConfigured,
          allowSelfRegister: config.auth.allowSelfRegister,
          missingConfig: config.getMissingConfigKeys()
        }
      });
    })
  );

  // 1.5 Signed Local Persistent Photo Read Endpoint (Azure Free Plan)
  app.get(
    '/api/uploads/:blobName',
    asyncHandler(async (req, res) => {
      if (typeof storage.verifyReadSignature !== 'function' || typeof storage.resolvePhotoFile !== 'function') {
        return res.status(404).json({ success: false, message: 'ไม่พบไฟล์รูปภาพ' });
      }
      const blobName = sanitizeText(req.params.blobName, 255);
      const { exp, sig } = req.query || {};
      if (!storage.verifyReadSignature(blobName, exp, sig)) {
        return res.status(403).json({ success: false, message: 'ลิงก์ดูรูปภาพหมดอายุหรือไม่ถูกต้อง' });
      }
      const fileInfo = storage.resolvePhotoFile(blobName);
      if (!fileInfo) {
        return res.status(404).json({ success: false, message: 'ไม่พบไฟล์รูปภาพในระบบจัดเก็บ' });
      }
      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      return res.sendFile(fileInfo.filePath);
    })
  );

  // 1.6 Admin Full Data Backup Export (JSON snapshot without password hashes)
  app.get(
    '/api/admin/backup',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      let snapshot;
      if (typeof db.exportSnapshot === 'function') {
        snapshot = await db.exportSnapshot();
      } else {
        const [users, equipment, workAreas, positions, responsibleAreas, checklistItems, machines, requests] = await Promise.all([
          db.listUsers(),
          db.listEquipment(),
          db.listWorkAreas(),
          db.listPositions(),
          db.listResponsibleAreas(),
          db.listChecklistItems(),
          db.listMachines(),
          db.listRequests()
        ]);
        snapshot = {
          exported_at: new Date().toISOString(),
          storage_mode: config.storageMode || 'azure',
          users,
          equipment,
          workAreas,
          positions,
          responsibleAreas,
          checklistItems,
          machines,
          requests
        };
      }
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="lototo-backup-${dateStr}.json"`);
      return res.send(JSON.stringify(snapshot, null, 2));
    })
  );

  // 2. First-run Admin Setup Status
  app.get(
    '/api/auth/setup-status',
    ensureAuthAndDbReady,
    asyncHandler(async (req, res) => {
      const totalUsers = await db.getUserCount();
      res.json({
        success: true,
        needsSetup: totalUsers === 0,
        allowSelfRegister: config.auth.allowSelfRegister
      });
    })
  );

  // 3. First-run Initial Admin Creation (Locked permanently once 1 user exists)
  app.post(
    '/api/auth/setup',
    ensureAuthAndDbReady,
    asyncHandler(async (req, res) => {
      const totalUsers = await db.getUserCount();
      if (totalUsers > 0) {
        return res.status(403).json({
          success: false,
          message: 'ระบบมีการตั้งค่าผู้ดูแลระบบเริ่มต้นแล้ว กรุณาเข้าสู่ระบบตามปกติ'
        });
      }

      const username = sanitizeText(req.body.username, 50);
      const password = String(req.body.password || '');
      const name = sanitizeText(req.body.name, 100);
      const position = sanitizeText(req.body.position, 100);
      const responsible_area = sanitizeText(req.body.responsible_area, 100) || '-';
      const email = sanitizeText(req.body.email, 100) || null;
      const phone = sanitizeText(req.body.phone, 20) || null;

      if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
        return res.status(400).json({
          success: false,
          message: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ . _ - ความยาว 3-50 ตัวอักษร'
        });
      }
      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'
        });
      }
      if (!name || !position) {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอกชื่อและตำแหน่งให้ครบถ้วน'
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await db.createUser({
        id: `USR-${Date.now()}`,
        username,
        password_hash: passwordHash,
        name,
        position,
        responsible_area,
        role: 'ADMIN',
        phone,
        email,
        status: 'ACTIVE'
      });

      const token = signToken(user, config.auth);
      res.status(201).json({
        success: true,
        user,
        token,
        message: 'ตั้งค่าผู้ดูแลระบบคนแรกสำเร็จ'
      });
    })
  );

  // 4. Auth: Login
  app.post(
    '/api/auth/login',
    ensureAuthAndDbReady,
    asyncHandler(async (req, res) => {
      const username = sanitizeText(req.body.username, 50);
      const password = String(req.body.password || '');

      if (!username || !password) {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'
        });
      }

      const userWithHash = await db.findUserByUsername(username);
      if (!userWithHash) {
        return res.status(401).json({
          success: false,
          message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
        });
      }

      if (userWithHash.status !== 'ACTIVE') {
        return res.status(403).json({
          success: false,
          message: 'บัญชีผู้ใช้งานนี้ถูกระงับหรือปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ'
        });
      }

      const isMatch = await bcrypt.compare(password, userWithHash.password_hash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
        });
      }

      const { password_hash, ...safeUser } = userWithHash;
      const token = signToken(safeUser, config.auth);
      res.json({
        success: true,
        user: safeUser,
        token
      });
    })
  );

  // 5. Auth: Public Registration (OPERATOR role only)
  app.post(
    '/api/auth/register',
    ensureAuthAndDbReady,
    asyncHandler(async (req, res) => {
      if (!config.auth.allowSelfRegister) {
        return res.status(403).json({
          success: false,
          message: 'ระบบปิดการลงทะเบียนด้วยตนเอง กรุณาติดต่อ Admin เพื่อสร้างบัญชี'
        });
      }

      const username = sanitizeText(req.body.username, 50);
      const password = String(req.body.password || '');
      const name = sanitizeText(req.body.name, 100);
      const position = sanitizeText(req.body.position, 100);
      const responsible_area = sanitizeText(req.body.responsible_area, 100) || '-';
      const email = sanitizeText(req.body.email, 100) || null;
      const phone = sanitizeText(req.body.phone, 20) || null;

      if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
        return res.status(400).json({
          success: false,
          message: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ . _ - ความยาว 3-50 ตัวอักษร'
        });
      }
      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'
        });
      }
      if (!name || !position) {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอกข้อมูลชื่อและตำแหน่งให้ครบถ้วน'
        });
      }

      const existing = await db.findUserByUsername(username);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'ชื่อผู้ใช้นี้มีในระบบแล้ว'
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await db.createUser({
        id: `USR-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        username,
        password_hash: passwordHash,
        name,
        position,
        responsible_area,
        role: 'OPERATOR',
        phone,
        email,
        status: 'ACTIVE'
      });

      const token = signToken(user, config.auth);
      res.status(201).json({
        success: true,
        user,
        token,
        message: 'ลงทะเบียนผู้ใช้งานสำเร็จ'
      });
    })
  );

  // 6. Auth: Current Profile
  app.get('/api/auth/me', ensureAuthAndDbReady, requireAuth, (req, res) => {
    res.json({ success: true, user: req.user });
  });

  // 7. Active Authorizers Directory (Any authenticated user for Request Form dropdown)
  app.get(
    '/api/users/approvers',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const approvers = await db.listApprovers();
      res.json({ success: true, approvers });
    })
  );

  // 8. Users Management (Admin Only)
  app.get(
    '/api/users',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const users = await db.listUsers();
      res.json({ success: true, users });
    })
  );

  async function handleUpsertUser(req, res) {
    const id = req.params.id || sanitizeText(req.body.id, 50);
    const name = sanitizeText(req.body.name, 100);
    const position = sanitizeText(req.body.position, 100);
    const responsible_area = sanitizeText(req.body.responsible_area, 100) || '-';
    const role = sanitizeText(req.body.role, 20).toUpperCase() || 'OPERATOR';
    const phone = sanitizeText(req.body.phone, 20) || null;
    const email = sanitizeText(req.body.email, 100) || null;
    const status = sanitizeText(req.body.status, 20).toUpperCase() || 'ACTIVE';
    const password = req.body.password !== undefined ? String(req.body.password) : '';

    if (!name || !position) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกชื่อและตำแหน่งให้ครบถ้วน'
      });
    }
    if (!ALLOWED_ROLES.has(role)) {
      return res.status(400).json({ success: false, message: 'สิทธิ์การใช้งาน (Role) ไม่ถูกต้อง' });
    }
    if (!ALLOWED_USER_STATUS.has(status)) {
      return res.status(400).json({ success: false, message: 'สถานะผู้ใช้งานไม่ถูกต้อง' });
    }

    if (id) {
      if (id === req.user.id && (role !== 'ADMIN' || status !== 'ACTIVE')) {
        return res.status(400).json({
          success: false,
          message: 'ไม่สามารถลดสิทธิ์หรือปิดการใช้งานบัญชีที่กำลังล็อกอินอยู่ได้'
        });
      }

      const updateFields = { name, position, responsible_area, role, phone, email, status };
      if (password) {
        if (password.length < 6) {
          return res.status(400).json({
            success: false,
            message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร'
          });
        }
        updateFields.password_hash = await bcrypt.hash(password, 10);
      }

      const updated = await db.updateUser(id, updateFields);
      if (!updated) {
        return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้ที่ระบุ' });
      }
      return res.json({ success: true, user: updated, message: 'อัปเดตข้อมูลผู้ใช้งานเรียบร้อย' });
    }

    const username = sanitizeText(req.body.username, 50);
    if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
      return res.status(400).json({
        success: false,
        message: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ . _ - ความยาว 3-50 ตัวอักษร'
      });
    }
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากำหนดรหัสผ่านอย่างน้อย 6 ตัวอักษร'
      });
    }

    const duplicate = await db.findUserByUsername(username);
    if (duplicate) {
      return res.status(409).json({ success: false, message: 'ชื่อผู้ใช้นี้มีในระบบแล้ว' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await db.createUser({
      id: `USR-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      username,
      password_hash: passwordHash,
      name,
      position,
      responsible_area,
      role,
      phone,
      email,
      status
    });
    return res.status(201).json({ success: true, user: created, message: 'เพิ่มผู้ใช้งานสำเร็จ' });
  }

  app.post('/api/users', ensureAuthAndDbReady, requireAuth, requireAdmin, asyncHandler(handleUpsertUser));
  app.put('/api/users/:id', ensureAuthAndDbReady, requireAuth, requireAdmin, asyncHandler(handleUpsertUser));

  app.delete(
    '/api/users/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสผู้ใช้งานไม่ถูกต้อง'
        });
      }
      if (id === req.user.id) {
        return res.status(400).json({
          success: false,
          message: 'ไม่สามารถลบบัญชีของตัวเองที่กำลังใช้งานอยู่ได้'
        });
      }

      const deleted = await db.deleteUserWithTransaction(id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบผู้ใช้งานที่ต้องการลบ'
        });
      }

      return res.json({
        success: true,
        deleted,
        message: `ลบบัญชีผู้ใช้งาน "${deleted.name}" (@${deleted.username}) เรียบร้อยแล้ว`
      });
    })
  );

  // 9. LOTOTO Equipment
  app.get(
    '/api/equipment',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const equipment = await db.listEquipment();
      res.json({ success: true, equipment });
    })
  );

  app.post(
    '/api/equipment',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const lototo_code = normalizeEquipmentCodeInput(req.body.lototo_code);
      const name = sanitizeText(req.body.name, 120);
      const category = sanitizeText(req.body.category, 50);
      const color = sanitizeText(req.body.color, 30) || null;
      const storage_location = sanitizeText(req.body.storage_location, 100);
      const notes = sanitizeText(req.body.notes, 255) || null;
      const link_machine_id = sanitizeText(req.body.link_machine_id, 50) || null;
      const link_positions = normalizeStringList(req.body.link_positions, 100);
      const key_label_note = sanitizeText(req.body.key_label_note, 60);

      if (!lototo_code || !name || !category || !storage_location) {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอกรหัส LOTOTO ชื่ออุปกรณ์ ประเภท และจุดจัดเก็บให้ครบถ้วน'
        });
      }

      const existing = await db.findEquipmentByCode(lototo_code);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `รหัสอุปกรณ์ ${lototo_code} มีอยู่ในระบบแล้ว`
        });
      }

      let targetMachine = null;
      if (link_machine_id) {
        targetMachine = await db.findMachineById(link_machine_id);
        if (!targetMachine) {
          return res.status(404).json({
            success: false,
            message: 'ไม่พบเครื่องจักรที่ต้องการเชื่อมโยงอุปกรณ์'
          });
        }
      }

      const created = await db.createEquipment({
        id: `EQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        lototo_code,
        name,
        category,
        color,
        storage_location,
        equipment_status: 'AVAILABLE',
        image_azure_url: null,
        notes: notes || (targetMachine ? `${targetMachine.work_area_sub || ''} - ${targetMachine.name}`.trim().slice(0, 255) : null)
      });

      let updatedMachine = null;
      if (targetMachine) {
        const targetPositions = link_positions.length > 0 ? link_positions : ['ช่างซ่อมบำรุง'];
        const keyLabel = key_label_note ? `${lototo_code} (${key_label_note})`.slice(0, 100) : lototo_code;
        const pneumatic = isPneumaticKeyType(category, color);
        const existingMappings = Array.isArray(targetMachine.position_mappings)
          ? targetMachine.position_mappings.map((m, idx) => ({
              id: `MPM-${Date.now()}-${idx + 1}-${Math.floor(100 + Math.random() * 900)}`,
              position_name: m.position_name,
              electric_keys: [...(m.electric_keys || [])],
              pneumatic_keys: [...(m.pneumatic_keys || [])],
              accessories: [...(m.accessories || [])],
              sort_order: m.sort_order !== undefined ? m.sort_order : idx + 1
            }))
          : [];

        for (const posName of targetPositions) {
          let mapping = existingMappings.find(m => m.position_name.toLowerCase() === posName.toLowerCase());
          if (!mapping) {
            mapping = {
              id: `MPM-${Date.now()}-${existingMappings.length + 1}-${Math.floor(100 + Math.random() * 900)}`,
              position_name: posName,
              electric_keys: [],
              pneumatic_keys: [],
              accessories: [],
              sort_order: existingMappings.length + 1
            };
            existingMappings.push(mapping);
          }
          const list = pneumatic ? mapping.pneumatic_keys : mapping.electric_keys;
          const alreadyHas = list.some(label => extractBaseKeyCode(label) === lototo_code);
          if (!alreadyHas) {
            list.push(keyLabel);
          }
        }

        updatedMachine = await db.updateMachineWithMappings(
          targetMachine.id,
          {
            name: targetMachine.name,
            work_area_id: targetMachine.work_area_id || null,
            work_area_main: targetMachine.work_area_main,
            work_area_group: targetMachine.work_area_group,
            work_area_sub: targetMachine.work_area_sub,
            description: targetMachine.description || null
          },
          existingMappings
        );
      }

      res.status(201).json({
        success: true,
        equipment: created,
        updatedMachine,
        message: updatedMachine
          ? `เพิ่มอุปกรณ์ ${lototo_code} และเชื่อมโยงกับเครื่องจักร "${updatedMachine.name}" สำเร็จ`
          : 'เพิ่มอุปกรณ์ LOTOTO สำเร็จ'
      });
    })
  );

  app.put(
    '/api/equipment/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({ success: false, message: 'รหัสอ้างอิงอุปกรณ์ไม่ถูกต้อง' });
      }

      const current = await db.findEquipmentById(id);
      if (!current) {
        return res.status(404).json({ success: false, message: 'ไม่พบอุปกรณ์ LOTOTO ที่ต้องการแก้ไข' });
      }

      const lototo_code = normalizeEquipmentCodeInput(req.body.lototo_code || current.lototo_code);
      const name = sanitizeText(req.body.name !== undefined ? req.body.name : current.name, 120);
      const category = sanitizeText(req.body.category !== undefined ? req.body.category : current.category, 50);
      const color = req.body.color !== undefined ? sanitizeText(req.body.color, 30) || null : current.color;
      const storage_location = sanitizeText(
        req.body.storage_location !== undefined ? req.body.storage_location : current.storage_location,
        100
      );
      const notes = req.body.notes !== undefined ? sanitizeText(req.body.notes, 255) || null : current.notes;
      const syncMachines = req.body.sync_machines !== false;
      const targetMachineId = sanitizeText(req.body.target_machine_id, 50) || null;

      if (!lototo_code || !name || !category || !storage_location) {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอกรหัส LOTOTO ชื่ออุปกรณ์ ประเภท และพื้นที่/จุดจัดเก็บให้ครบถ้วน'
        });
      }

      const codeChanged = lototo_code !== current.lototo_code;
      if (codeChanged && (current.equipment_status === 'LOCKED' || current.equipment_status === 'BORROWED')) {
        return res.status(409).json({
          success: false,
          message: `ไม่สามารถเปลี่ยนรหัสอุปกรณ์ ${current.lototo_code} ขณะที่กำลังถูกยืมหรือล็อกอยู่ได้ กรุณาคืนกุญแจก่อน`
        });
      }

      if (codeChanged) {
        const duplicate = await db.findEquipmentByCode(lototo_code);
        if (duplicate && duplicate.id !== current.id) {
          return res.status(409).json({
            success: false,
            message: `รหัสอุปกรณ์ ${lototo_code} มีอยู่ในระบบแล้ว`
          });
        }
      }

      const updated = await db.updateEquipment(id, {
        lototo_code,
        name,
        category,
        color,
        storage_location,
        notes
      });

      let updatedMachines = [];
      const categorySwitched =
        isPneumaticKeyType(current.category, current.color) !== isPneumaticKeyType(category, color);
      if (syncMachines && (codeChanged || categorySwitched)) {
        updatedMachines = await syncEquipmentChangeInMachines(db, current.lototo_code, lototo_code, {
          newCategory: category,
          newColor: color,
          targetMachineId
        });
      }

      res.json({
        success: true,
        equipment: updated,
        previousCode: current.lototo_code,
        updatedMachines,
        message: codeChanged
          ? `เปลี่ยนรหัสอุปกรณ์จาก ${current.lototo_code} เป็น ${lototo_code} เรียบร้อยแล้ว${updatedMachines.length > 0 ? ` (อัปเดตเครื่องจักรที่เชื่อมโยง ${updatedMachines.length} เครื่อง)` : ''}`
          : `แก้ไขข้อมูลอุปกรณ์ ${lototo_code} เรียบร้อยแล้ว`
      });
    })
  );

  app.delete(
    '/api/equipment/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({ success: false, message: 'รหัสอ้างอิงอุปกรณ์ไม่ถูกต้อง' });
      }

      const current = await db.findEquipmentById(id);
      if (!current) {
        return res.status(404).json({ success: false, message: 'ไม่พบอุปกรณ์ LOTOTO ที่ต้องการลบ' });
      }

      if (current.equipment_status === 'LOCKED' || current.equipment_status === 'BORROWED') {
        return res.status(409).json({
          success: false,
          message: `ไม่สามารถลบอุปกรณ์ ${current.lototo_code} ขณะที่กำลังถูกยืมหรือล็อกอยู่ได้ กรุณาคืนกุญแจก่อน`
        });
      }

      const deleted = await db.deleteEquipment(id);
      const updatedMachines = await unlinkEquipmentCodeFromMachines(db, current.lototo_code);

      res.json({
        success: true,
        deleted,
        updatedMachines,
        message: `ลบอุปกรณ์ ${current.lototo_code} ออกจากคลังเรียบร้อยแล้ว${updatedMachines.length > 0 ? ` (ถอดออกจากเครื่องจักร ${updatedMachines.length} เครื่อง)` : ''}`
      });
    })
  );

  // 9.5 Work Areas (PD1 / PD2 -> PD1 Pack, PD1 Mix, PD2 Pack, PD2 Mix -> User-managed Sub-Areas)
  app.get(
    '/api/work-areas',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const workAreas = sortWorkAreas(await db.listWorkAreas());
      res.json({
        success: true,
        hierarchy: buildWorkAreaHierarchy(workAreas),
        workAreas
      });
    })
  );

  app.post(
    '/api/work-areas',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const subGroup = sanitizeText(req.body.sub_group, 50);
      const requestedMainArea = sanitizeText(req.body.main_area, 20);
      const name = sanitizeText(req.body.name, 120);
      const description = sanitizeText(req.body.description, 255) || null;

      if (!WORK_AREA_GROUP_MAP.has(subGroup)) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาเลือกกลุ่มงานให้ถูกต้อง (PD1 Pack, PD1 Mix, PD2 Pack หรือ PD2 Mix)'
        });
      }

      const resolvedMainArea = WORK_AREA_GROUP_MAP.get(subGroup);
      if (requestedMainArea && requestedMainArea !== resolvedMainArea) {
        return res.status(400).json({
          success: false,
          message: 'กลุ่มงานที่เลือกไม่สอดคล้องกับหัวข้อหลัก (PD1 / PD2)'
        });
      }

      if (!name) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุชื่อพื้นที่ย่อย'
        });
      }

      const existing = await db.findWorkAreaByGroupAndName(subGroup, name);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `พื้นที่ย่อย "${name}" มีอยู่ใน ${subGroup} แล้ว`
        });
      }

      try {
        const created = await db.createWorkArea({
          id: `WA-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          main_area: resolvedMainArea,
          sub_group: subGroup,
          name,
          description,
          created_by: req.user.id,
          created_by_name: req.user.name
        });

        return res.status(201).json({
          success: true,
          workArea: created,
          message: `เพิ่มพื้นที่ย่อย "${created.name}" ใน ${created.sub_group} สำเร็จ`
        });
      } catch (err) {
        if (err && (err.number === 2601 || err.number === 2627)) {
          return res.status(409).json({
            success: false,
            message: `พื้นที่ย่อย "${name}" มีอยู่ใน ${subGroup} แล้ว`
          });
        }
        throw err;
      }
    })
  );

  app.delete(
    '/api/work-areas/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสพื้นที่ย่อยไม่ถูกต้อง'
        });
      }

      const deleted = await db.deleteWorkArea(id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบพื้นที่ย่อยที่ต้องการลบ'
        });
      }

      return res.json({
        success: true,
        deleted,
        message: `ลบพื้นที่ย่อย "${deleted.name}" เรียบร้อยแล้ว`
      });
    })
  );

  // 9.6 Managed Positions (Default: ช่างซ่อมบำรุง, พนักงานควบคุมเครื่องจักร + Admin add/delete)
  app.get(
    '/api/positions',
    ensureAuthAndDbReady,
    asyncHandler(async (req, res) => {
      const positions = await db.listPositions();
      res.json({
        success: true,
        positions: positions.map(p => ({
          id: p.id,
          name: p.name,
          created_at: p.created_at
        }))
      });
    })
  );

  app.post(
    '/api/positions',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const name = sanitizeText(req.body.name, 100);
      if (!name) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุชื่อตำแหน่ง'
        });
      }

      const existing = await db.findPositionByName(name);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `ตำแหน่ง "${name}" มีอยู่ในระบบแล้ว`
        });
      }

      try {
        const created = await db.createPosition({
          id: `POS-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          name,
          created_by: req.user.id,
          created_by_name: req.user.name
        });

        return res.status(201).json({
          success: true,
          position: created,
          message: `เพิ่มตำแหน่ง "${created.name}" สำเร็จ`
        });
      } catch (err) {
        if (err && (err.number === 2601 || err.number === 2627)) {
          return res.status(409).json({
            success: false,
            message: `ตำแหน่ง "${name}" มีอยู่ในระบบแล้ว`
          });
        }
        throw err;
      }
    })
  );

  app.put(
    '/api/positions/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      const name = sanitizeText(req.body.name, 100);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสตำแหน่งไม่ถูกต้อง'
        });
      }
      if (!name) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุชื่อตำแหน่ง'
        });
      }

      const existing = await db.findPositionById(id);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบตำแหน่งที่ต้องการแก้ไข'
        });
      }

      const duplicate = await db.findPositionByName(name);
      if (duplicate && duplicate.id !== id) {
        return res.status(409).json({
          success: false,
          message: `ตำแหน่ง "${name}" มีอยู่ในระบบแล้ว`
        });
      }

      try {
        const updated = await db.updatePosition(id, name);
        return res.json({
          success: true,
          position: updated,
          message: `แก้ไขตำแหน่งเป็น "${updated.name}" สำเร็จ`
        });
      } catch (err) {
        if (err && (err.number === 2601 || err.number === 2627)) {
          return res.status(409).json({
            success: false,
            message: `ตำแหน่ง "${name}" มีอยู่ในระบบแล้ว`
          });
        }
        throw err;
      }
    })
  );

  app.delete(
    '/api/positions/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสตำแหน่งไม่ถูกต้อง'
        });
      }

      const deleted = await db.deletePosition(id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบตำแหน่งที่ต้องการลบ'
        });
      }

      return res.json({
        success: true,
        deleted,
        message: `ลบตำแหน่ง "${deleted.name}" เรียบร้อยแล้ว`
      });
    })
  );

  // 9.7 Managed Responsible Areas (Default: PD1 Mix, PD1 Pack + Admin add/delete, linked to PD1/PD2 & Group)
  app.get(
    '/api/responsible-areas',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const responsibleAreas = await db.listResponsibleAreas();
      res.json({
        success: true,
        responsibleAreas: responsibleAreas.map(a => ({
          id: a.id,
          name: a.name,
          main_area: a.main_area,
          sub_group: a.sub_group,
          created_at: a.created_at
        }))
      });
    })
  );

  app.post(
    '/api/responsible-areas',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const name = sanitizeText(req.body.name, 100);
      const requestedMain = sanitizeText(req.body.main_area, 20).toUpperCase();
      const requestedGroup = sanitizeText(req.body.sub_group, 50);

      if (!name) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุชื่อพื้นที่รับผิดชอบ'
        });
      }

      let resolvedMain = null;
      let resolvedGroup = null;

      if (requestedGroup) {
        if (!WORK_AREA_GROUP_MAP.has(requestedGroup)) {
          return res.status(400).json({
            success: false,
            message: 'กรุณาเลือกกลุ่มงานให้ถูกต้อง (PD1 Pack, PD1 Mix, PD2 Pack หรือ PD2 Mix)'
          });
        }
        resolvedGroup = requestedGroup;
        resolvedMain = WORK_AREA_GROUP_MAP.get(requestedGroup);
        if (requestedMain && requestedMain !== resolvedMain) {
          return res.status(400).json({
            success: false,
            message: 'กลุ่มงานที่เลือกไม่สอดคล้องกับหัวข้อหลัก (PD1 / PD2)'
          });
        }
      } else {
        const inferred = inferWorkAreaLinkFromName(name);
        if (inferred) {
          resolvedMain = inferred.main_area;
          resolvedGroup = inferred.sub_group;
        } else {
          resolvedMain = ALLOWED_MAIN_AREAS.has(requestedMain) ? requestedMain : 'PD1';
          resolvedGroup = resolvedMain === 'PD2' ? 'PD2 Pack' : 'PD1 Pack';
        }
      }

      const existing = await db.findResponsibleAreaByName(name);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `พื้นที่รับผิดชอบ "${name}" มีอยู่ในระบบแล้ว`
        });
      }

      try {
        const created = await db.createResponsibleArea({
          id: `RA-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          name,
          main_area: resolvedMain,
          sub_group: resolvedGroup,
          created_by: req.user.id,
          created_by_name: req.user.name
        });

        return res.status(201).json({
          success: true,
          responsibleArea: created,
          message: `เพิ่มพื้นที่รับผิดชอบ "${created.name}" (${created.main_area} › ${created.sub_group}) สำเร็จ`
        });
      } catch (err) {
        if (err && (err.number === 2601 || err.number === 2627)) {
          return res.status(409).json({
            success: false,
            message: `พื้นที่รับผิดชอบ "${name}" มีอยู่ในระบบแล้ว`
          });
        }
        throw err;
      }
    })
  );

  app.delete(
    '/api/responsible-areas/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสพื้นที่รับผิดชอบไม่ถูกต้อง'
        });
      }

      const deleted = await db.deleteResponsibleArea(id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบพื้นที่รับผิดชอบที่ต้องการลบ'
        });
      }

      return res.json({
        success: true,
        deleted,
        message: `ลบพื้นที่รับผิดชอบ "${deleted.name}" เรียบร้อยแล้ว`
      });
    })
  );

  // 9.8 Managed Return Checklist Items (Admin Add / Edit / Delete)
  app.get(
    '/api/checklist-items',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await db.listChecklistItems();
      res.json({
        success: true,
        items: items.map(item => ({
          id: item.id,
          label: item.label,
          sort_order: item.sort_order,
          created_at: item.created_at
        }))
      });
    })
  );

  app.post(
    '/api/checklist-items',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const label = sanitizeText(req.body.label, 500);
      if (!label) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุข้อความรายการเช็คลิสต์'
        });
      }

      const created = await db.createChecklistItem({
        id: `CHK-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        label,
        created_by: req.user.id,
        created_by_name: req.user.name
      });

      return res.status(201).json({
        success: true,
        item: created,
        message: 'เพิ่มรายการเช็คลิสต์คืนกุญแจสำเร็จ'
      });
    })
  );

  app.put(
    '/api/checklist-items/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      const label = sanitizeText(req.body.label, 500);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสรายการเช็คลิสต์ไม่ถูกต้อง'
        });
      }
      if (!label) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุข้อความรายการเช็คลิสต์'
        });
      }

      const updated = await db.updateChecklistItem(id, label);
      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบรายการเช็คลิสต์ที่ต้องการแก้ไข'
        });
      }

      return res.json({
        success: true,
        item: updated,
        message: 'แก้ไขรายการเช็คลิสต์เรียบร้อยแล้ว'
      });
    })
  );

  app.delete(
    '/api/checklist-items/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสรายการเช็คลิสต์ไม่ถูกต้อง'
        });
      }

      const deleted = await db.deleteChecklistItem(id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบรายการเช็คลิสต์ที่ต้องการลบ'
        });
      }

      return res.json({
        success: true,
        deleted,
        message: 'ลบรายการเช็คลิสต์เรียบร้อยแล้ว'
      });
    })
  );

  // 9.9 Managed Machines (Linked to Work Areas -> Positions -> Electric/Pneumatic Keys & Accessories)
  app.get(
    '/api/machines',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const machines = await db.listMachines();
      res.json({ success: true, machines });
    })
  );

  async function resolveMachineWorkArea(body) {
    const workAreaId = sanitizeText(body.work_area_id, 50) || null;
    if (workAreaId) {
      const found = await db.findWorkAreaById(workAreaId);
      if (!found) {
        return { valid: false, message: 'ไม่พบพื้นที่ย่อยที่เลือกในระบบ' };
      }
      return {
        valid: true,
        work_area_id: found.id,
        work_area_main: found.main_area,
        work_area_group: found.sub_group,
        work_area_sub: found.name
      };
    }

    const workAreaGroup = sanitizeText(body.work_area_group, 50);
    const workAreaSub = sanitizeText(body.work_area_sub, 120);
    if (!WORK_AREA_GROUP_MAP.has(workAreaGroup)) {
      return { valid: false, message: 'กรุณาเลือกกลุ่มงานให้ถูกต้อง (PD1 Pack, PD1 Mix, PD2 Pack หรือ PD2 Mix)' };
    }
    if (!workAreaSub) {
      return { valid: false, message: 'กรุณาระบุพื้นที่ย่อยที่เครื่องจักรสังกัด (เช่น LINE ICE)' };
    }

    const existingArea = await db.findWorkAreaByGroupAndName(workAreaGroup, workAreaSub);
    return {
      valid: true,
      work_area_id: existingArea ? existingArea.id : null,
      work_area_main: WORK_AREA_GROUP_MAP.get(workAreaGroup),
      work_area_group: workAreaGroup,
      work_area_sub: existingArea ? existingArea.name : workAreaSub
    };
  }

  app.post(
    '/api/machines',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const name = sanitizeText(body.name, 150).replace(/\s+/g, ' ');
      const description = sanitizeText(body.description, 255) || null;

      if (!name) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุชื่อเครื่องจักร'
        });
      }

      const areaRes = await resolveMachineWorkArea(body);
      if (!areaRes.valid) {
        return res.status(400).json({ success: false, message: areaRes.message });
      }

      const mapRes = normalizeMachineMappings(body.position_mappings);
      if (!mapRes.valid) {
        return res.status(400).json({ success: false, message: mapRes.message });
      }

      const existing = await db.findMachineByAreaAndName(areaRes.work_area_group, areaRes.work_area_sub, name);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `เครื่องจักร "${name}" มีอยู่ใน ${areaRes.work_area_group} › ${areaRes.work_area_sub} แล้ว`
        });
      }

      try {
        const created = await db.createMachineWithMappings(
          {
            id: `MCH-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            name,
            work_area_id: areaRes.work_area_id,
            work_area_main: areaRes.work_area_main,
            work_area_group: areaRes.work_area_group,
            work_area_sub: areaRes.work_area_sub,
            description,
            created_by: req.user.id,
            created_by_name: req.user.name
          },
          mapRes.mappings
        );

        const createdEquipment = await ensureEquipmentForMachineMappings(
          db,
          mapRes.mappings,
          areaRes.work_area_group,
          areaRes.work_area_sub,
          name
        );

        return res.status(201).json({
          success: true,
          machine: created,
          createdEquipment,
          message: `เพิ่มเครื่องจักร "${created.name}" และรหัสกุญแจที่เชื่อมโยงสำเร็จ`
        });
      } catch (err) {
        if (err && (err.number === 2601 || err.number === 2627)) {
          return res.status(409).json({
            success: false,
            message: `เครื่องจักร "${name}" มีอยู่ในพื้นที่นี้แล้ว`
          });
        }
        throw err;
      }
    })
  );

  app.put(
    '/api/machines/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      const body = req.body || {};
      const name = sanitizeText(body.name, 150).replace(/\s+/g, ' ');
      const description = sanitizeText(body.description, 255) || null;

      if (!id) {
        return res.status(400).json({ success: false, message: 'รหัสเครื่องจักรไม่ถูกต้อง' });
      }
      if (!name) {
        return res.status(400).json({ success: false, message: 'กรุณาระบุชื่อเครื่องจักร' });
      }

      const current = await db.findMachineById(id);
      if (!current) {
        return res.status(404).json({ success: false, message: 'ไม่พบเครื่องจักรที่ต้องการแก้ไข' });
      }

      const areaRes = await resolveMachineWorkArea(body);
      if (!areaRes.valid) {
        return res.status(400).json({ success: false, message: areaRes.message });
      }

      const mapRes = normalizeMachineMappings(body.position_mappings);
      if (!mapRes.valid) {
        return res.status(400).json({ success: false, message: mapRes.message });
      }

      const duplicate = await db.findMachineByAreaAndName(areaRes.work_area_group, areaRes.work_area_sub, name);
      if (duplicate && duplicate.id !== id) {
        return res.status(409).json({
          success: false,
          message: `เครื่องจักร "${name}" มีอยู่ใน ${areaRes.work_area_group} › ${areaRes.work_area_sub} แล้ว`
        });
      }

      try {
        const updated = await db.updateMachineWithMappings(
          id,
          {
            name,
            work_area_id: areaRes.work_area_id,
            work_area_main: areaRes.work_area_main,
            work_area_group: areaRes.work_area_group,
            work_area_sub: areaRes.work_area_sub,
            description
          },
          mapRes.mappings
        );

        const createdEquipment = await ensureEquipmentForMachineMappings(
          db,
          mapRes.mappings,
          areaRes.work_area_group,
          areaRes.work_area_sub,
          name
        );

        const removedEquipmentCodes = [];
        const removedEquipmentIds = [];
        if (body.remove_unused_equipment === true) {
          const oldCodes = collectMachineBaseKeyCodes(current.position_mappings);
          const newCodes = collectMachineBaseKeyCodes(mapRes.mappings);
          const droppedCodes = [...oldCodes].filter(code => !newCodes.has(code));
          if (droppedCodes.length > 0) {
            const allMachines = await db.listMachines();
            const stillReferenced = new Set();
            for (const m of allMachines) {
              for (const code of collectMachineBaseKeyCodes(m.position_mappings)) {
                stillReferenced.add(code);
              }
            }
            for (const code of droppedCodes) {
              if (stillReferenced.has(code)) continue;
              const eq = await db.findEquipmentByCode(code);
              if (eq && eq.equipment_status === 'AVAILABLE') {
                await db.deleteEquipment(eq.id);
                removedEquipmentCodes.push(eq.lototo_code);
                removedEquipmentIds.push(eq.id);
              }
            }
          }
        }

        return res.json({
          success: true,
          machine: updated,
          createdEquipment,
          removedEquipmentCodes,
          removedEquipmentIds,
          message: `แก้ไขข้อมูลเครื่องจักร "${updated.name}" เรียบร้อยแล้ว${removedEquipmentCodes.length > 0 ? ` (ลบรหัสกุญแจเก่าที่ไม่ได้ใช้ ${removedEquipmentCodes.length} รายการ)` : ''}`
        });
      } catch (err) {
        if (err && (err.number === 2601 || err.number === 2627)) {
          return res.status(409).json({
            success: false,
            message: `เครื่องจักร "${name}" มีอยู่ในพื้นที่นี้แล้ว`
          });
        }
        throw err;
      }
    })
  );

  app.delete(
    '/api/machines/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({ success: false, message: 'รหัสเครื่องจักรไม่ถูกต้อง' });
      }

      const deleted = await db.deleteMachine(id);
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'ไม่พบเครื่องจักรที่ต้องการลบ' });
      }

      return res.json({
        success: true,
        deleted,
        message: `ลบเครื่องจักร "${deleted.name}" เรียบร้อยแล้ว`
      });
    })
  );

  // 10. Approval Requests
  app.get(
    '/api/requests',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const requests = await db.listRequests();
      res.json({
        success: true,
        requests: requests.map(enrichRequestPhoto)
      });
    })
  );

  app.get(
    '/api/requests/:id/history',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const history = await db.getRequestHistory(req.params.id);
      res.json({ success: true, history });
    })
  );

  app.post(
    '/api/requests',
    ensureAuthAndDbReady,
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const lototoCode = sanitizeText(body.lototo_code, 50);
      const rawLototoCodes = Array.isArray(body.lototo_codes) ? body.lototo_codes : [];
      const reqMachineId = sanitizeText(body.machine_id, 50) || null;
      const reqMachinePosition = sanitizeText(body.machine_position, 100) || null;
      const rawAccessories = Array.isArray(body.accessories)
        ? normalizeStringList(body.accessories, 100).join(', ')
        : sanitizeText(body.accessories, 500);
      const accessories = rawAccessories ? rawAccessories.slice(0, 500) : null;

      let linkedMachine = null;
      if (reqMachineId) {
        linkedMachine = await db.findMachineById(reqMachineId);
        if (!linkedMachine) {
          return res.status(400).json({
            success: false,
            message: 'ไม่พบข้อมูลเครื่องจักรที่เลือกในระบบ กรุณารีเฟรชและเลือกใหม่'
          });
        }
      }

      const targetMachineTag = sanitizeText(body.target_machine_tag, 100) || (linkedMachine ? linkedMachine.name : '');
      const workDescription = sanitizeText(body.work_description, 1000);
      const reqWorkAreaId = sanitizeText(body.work_area_id, 50) || null;
      const reqWorkAreaGroup = sanitizeText(body.work_area_group, 50) || null;
      const reqWorkAreaMain = sanitizeText(body.work_area_main, 20) || null;
      const requestedEnergyTypes = Array.isArray(body.energy_types)
        ? body.energy_types.map(e => sanitizeText(e, 50)).filter(Boolean)
        : [];
      const rawStartTime = body.start_time;
      const hasExplicitStartTime = rawStartTime !== undefined && rawStartTime !== null && String(rawStartTime).trim() !== '';
      const expectedEndTime = body.expected_end_time;
      const borrowerSignature = body.borrower_signature;

      // Normalize 1 or more selected LOTOTO keys (backward-compatible with single lototo_code)
      const selectedKeySpecs = [];
      const seenKeyCodes = new Set();
      if (rawLototoCodes.length > 0) {
        for (const item of rawLototoCodes) {
          const isObj = item && typeof item === 'object';
          const rawCode = isObj ? (item.code || item.label || '') : String(item || '');
          const rawLabel = isObj ? (item.label || item.code || '') : String(item || '');
          const code = extractBaseKeyCode(rawCode);
          if (!code || seenKeyCodes.has(code)) continue;
          seenKeyCodes.add(code);
          selectedKeySpecs.push({
            code,
            label: sanitizeText(rawLabel, 100) || code,
            key_type: isObj ? sanitizeText(item.key_type, 30) || null : null,
            color: isObj ? sanitizeText(item.color, 30) || null : null
          });
        }
      } else if (lototoCode) {
        selectedKeySpecs.push({
          code: lototoCode,
          label: lototoCode,
          key_type: null,
          color: null
        });
      }

      if (selectedKeySpecs.length === 0 || !targetMachineTag || !workDescription) {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอกเครื่องจักร รหัสกุญแจ LOTOTO และเหตุผล/ลักษณะงานซ่อมบำรุงให้ครบถ้วน'
        });
      }
      if (hasExplicitStartTime && !isValidIsoDate(rawStartTime)) {
        return res.status(400).json({
          success: false,
          message: 'รูปแบบวันและเวลาที่จะทำการยืมไม่ถูกต้อง'
        });
      }
      const startTime = hasExplicitStartTime ? rawStartTime : new Date().toISOString();
      const resolvedExpectedEndTime = expectedEndTime || startTime;
      if (!isValidIsoDate(resolvedExpectedEndTime)) {
        return res.status(400).json({
          success: false,
          message: 'รูปแบบวันเวลาสิ้นสุดไม่ถูกต้อง'
        });
      }
      if (expectedEndTime && new Date(resolvedExpectedEndTime).getTime() < new Date(startTime).getTime()) {
        return res.status(400).json({
          success: false,
          message: 'วันเวลาสิ้นสุดต้องไม่น้อยกว่าวันเวลาที่ทำการยืม'
        });
      }
      const hasValidBorrowerSig = Boolean(borrowerSignature && String(borrowerSignature).startsWith('data:image/'));
      const hasValidLenderSig = Boolean(body.lender_signature && String(body.lender_signature).startsWith('data:image/'));
      if (!hasValidBorrowerSig && !hasValidLenderSig) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาลงลายมือชื่อผู้อนุญาตก่อนบันทึกในระบบ'
        });
      }

      const resolvedEquipments = [];
      for (const spec of selectedKeySpecs) {
        const eq = await db.findEquipmentByCode(spec.code);
        if (!eq) {
          return res.status(404).json({
            success: false,
            message: `ไม่พบอุปกรณ์ LOTOTO รหัส ${spec.code} ในระบบ`
          });
        }
        if (eq.equipment_status !== 'AVAILABLE') {
          return res.status(409).json({
            success: false,
            message: `อุปกรณ์ ${spec.code} ไม่พร้อมใช้งานในขณะนี้ (สถานะ: ${eq.equipment_status})`
          });
        }
        resolvedEquipments.push({
          eq,
          code: eq.lototo_code,
          label: spec.label || eq.lototo_code,
          name: eq.name,
          category: eq.category,
          color: spec.color || eq.color || null,
          key_type: spec.key_type || (eq.category === 'กุญแจลม' ? 'PNEUMATIC' : eq.category === 'กุญแจไฟฟ้า' ? 'ELECTRIC' : null)
        });
      }

      const lototoCodeList = resolvedEquipments.map(item => item.code);
      const summaryLototoCode = lototoCodeList.join(', ').slice(0, 255);
      const summaryEquipmentName = resolvedEquipments.length === 1
        ? resolvedEquipments[0].name
        : resolvedEquipments.map(item => item.label).join(', ').slice(0, 500);
      const lototoCodesPayload = resolvedEquipments.map(item => ({
        code: item.code,
        label: item.label,
        name: item.name,
        category: item.category,
        color: item.color,
        key_type: item.key_type
      }));

      let energyTypes = requestedEnergyTypes;
      if (energyTypes.length === 0 && rawLototoCodes.length > 0) {
        const inferred = new Set();
        for (const item of resolvedEquipments) {
          if (item.key_type === 'ELECTRIC') inferred.add('Electrical');
          if (item.key_type === 'PNEUMATIC') inferred.add('Pneumatic');
        }
        energyTypes = Array.from(inferred);
      }

      // Resolve optional Work Area selection (PD1 / PD2 -> Pack / Mix -> Sub-Area), auto-linking from machine if omitted
      let workAreaId = null;
      let workAreaMain = null;
      let workAreaGroup = null;
      let workAreaSub = null;
      let workAreaLabel = null;

      if (reqWorkAreaId) {
        const foundArea = await db.findWorkAreaById(reqWorkAreaId);
        if (!foundArea) {
          return res.status(400).json({
            success: false,
            message: 'ไม่พบพื้นที่ย่อยที่เลือกในระบบ กรุณารีเฟรชและเลือกใหม่'
          });
        }
        workAreaId = foundArea.id;
        workAreaMain = foundArea.main_area;
        workAreaGroup = foundArea.sub_group;
        workAreaSub = foundArea.name;
        workAreaLabel = formatWorkAreaLabel(workAreaMain, workAreaGroup, workAreaSub);
      } else if (reqWorkAreaGroup) {
        if (!WORK_AREA_GROUP_MAP.has(reqWorkAreaGroup)) {
          return res.status(400).json({
            success: false,
            message: 'กลุ่มพื้นที่การทำงานไม่ถูกต้อง (PD1 Pack, PD1 Mix, PD2 Pack หรือ PD2 Mix)'
          });
        }
        workAreaMain = WORK_AREA_GROUP_MAP.get(reqWorkAreaGroup);
        workAreaGroup = reqWorkAreaGroup;
        workAreaLabel = formatWorkAreaLabel(workAreaMain, workAreaGroup, null);
      } else if (reqWorkAreaMain) {
        if (!ALLOWED_MAIN_AREAS.has(reqWorkAreaMain)) {
          return res.status(400).json({
            success: false,
            message: 'หัวข้อพื้นที่การทำงานหลักไม่ถูกต้อง (PD1 หรือ PD2)'
          });
        }
        workAreaMain = reqWorkAreaMain;
        workAreaLabel = workAreaMain;
      } else if (linkedMachine) {
        workAreaId = linkedMachine.work_area_id || null;
        workAreaMain = linkedMachine.work_area_main || null;
        workAreaGroup = linkedMachine.work_area_group || null;
        workAreaSub = linkedMachine.work_area_sub || null;
        workAreaLabel = linkedMachine.work_area_label || formatWorkAreaLabel(workAreaMain, workAreaGroup, workAreaSub);
      }

      const requesterName = sanitizeText(body.name, 100) || req.user.name;
      const requesterPosition = sanitizeText(body.position, 100) || req.user.position;
      const requesterArea = sanitizeText(body.responsible_area, 100) || req.user.responsible_area || '-';

      // Check on-site authorizer signature (Lead / Shift Lead recorder signs directly without password)
      let isPreApproved = false;
      let validAuthorizer = null;
      const wantsPreApprove = Boolean(body.lender_signature && body.approval_status === 'APPROVED');

      if (wantsPreApprove) {
        if (!hasValidLenderSig) {
          return res.status(400).json({
            success: false,
            message: 'รูปแบบลายมือชื่อผู้อนุญาตไม่ถูกต้อง'
          });
        }

        const requestedApproverId = sanitizeText(body.approver_id, 50) || req.user.id;

        if (requestedApproverId === req.user.id) {
          // Lead / Shift Lead filling the form on their own device signs directly with no password prompt
          validAuthorizer = {
            id: req.user.id,
            name: requesterName
          };
          isPreApproved = true;
        } else {
          // Naming a different user as authorizer still requires active ADMIN + password verification
          validAuthorizer = await db.findUserById(requestedApproverId, true);
          if (!validAuthorizer || validAuthorizer.role !== 'ADMIN' || validAuthorizer.status !== 'ACTIVE') {
            return res.status(403).json({
              success: false,
              message: 'ผู้อนุญาตที่เลือกไม่มีสิทธิ์ Admin หรือบัญชีถูกระงับ'
            });
          }
          const approverPassword = String(body.approver_password || '');
          if (!approverPassword) {
            return res.status(403).json({
              success: false,
              message: 'กรุณากรอกรหัสผ่านของผู้อนุมัติเพื่อยืนยันการลงนามอนุมัติทันที'
            });
          }
          const passwordOk = await bcrypt.compare(approverPassword, validAuthorizer.password_hash);
          if (!passwordOk) {
            return res.status(403).json({
              success: false,
              message: 'รหัสผ่านยืนยันของผู้อนุมัติไม่ถูกต้อง'
            });
          }
          isPreApproved = true;
        }
      }

      // Upload isolation photo to Microsoft Azure Blob Storage (required if photo provided)
      let isolationPhotoUrl = null;
      let azureContainer = null;
      let azureBlobName = null;

      if (body.photo_base64) {
        const uploadRes = await storage.uploadIsolationPhoto({
          lototoCode: lototoCodeList[0],
          fileName: body.photo_name || 'isolation_point.jpg',
          mimeType: body.photo_mime_type || 'image/jpeg',
          fileContent: body.photo_base64
        });
        isolationPhotoUrl = uploadRes.blobUrl;
        azureContainer = uploadRes.container;
        azureBlobName = uploadRes.blobName;
      }

      // Calculation in English Engine
      const durationResult = LototoCalculationEngine.calculateIsolationDuration(startTime, resolvedExpectedEndTime);
      const riskResult = LototoCalculationEngine.evaluateSafetyRiskScore(
        energyTypes,
        durationResult.calculation.totalDurationHours
      );

      const nowIso = new Date().toISOString();
      const requestId = `REQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const reqNumber = `REQ-${nowIso.slice(0, 7).replace('-', '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      const historyEntries = [
        {
          id: `HIST-${Date.now()}-1`,
          actor_id: req.user.id,
          actor_name: requesterName,
          action: 'SUBMITTED',
          comment: workDescription,
          timestamp: nowIso
        }
      ];

      if (isPreApproved) {
        historyEntries.push({
          id: `HIST-${Date.now()}-2`,
          actor_id: validAuthorizer.id,
          actor_name: validAuthorizer.name,
          action: 'APPROVED',
          comment: sanitizeText(body.approver_comment, 500) || 'ลงนามอนุญาตหน้างานพร้อมผู้ขอยืม',
          timestamp: nowIso
        });
      }

      const createdReq = await db.createRequestWithTransaction(
        {
          id: requestId,
          request_number: reqNumber,
          requester_id: req.user.id,
          name: requesterName,
          position: requesterPosition,
          responsible_area: requesterArea,
          lototo_code: summaryLototoCode,
          lototo_code_list: lototoCodeList,
          lototo_codes: lototoCodesPayload,
          equipment_name: summaryEquipmentName,
          target_machine_tag: targetMachineTag,
          machine_id: linkedMachine ? linkedMachine.id : null,
          machine_position: reqMachinePosition,
          accessories,
          work_area_id: workAreaId,
          work_area_main: workAreaMain,
          work_area_group: workAreaGroup,
          work_area_sub: workAreaSub,
          work_area_label: workAreaLabel,
          work_description: workDescription,
          energy_types: energyTypes,
          start_time: new Date(startTime).toISOString(),
          expected_end_time: new Date(resolvedExpectedEndTime).toISOString(),
          estimated_duration_hours: durationResult.calculation.totalDurationHours,
          risk_score: riskResult.calculation.score,
          risk_level: riskResult.calculation.riskLevel,
          isolation_photo_url: isolationPhotoUrl,
          azure_blob_container: azureContainer,
          azure_blob_blobname: azureBlobName,
          borrower_signature: hasValidBorrowerSig ? borrowerSignature : null,
          borrower_signed_at: hasValidBorrowerSig ? (body.borrower_signed_at || nowIso) : null,
          approval_status: isPreApproved ? 'APPROVED' : 'PENDING',
          approver_id: isPreApproved ? validAuthorizer.id : null,
          approver_name: isPreApproved ? validAuthorizer.name : null,
          approver_comment: isPreApproved
            ? sanitizeText(body.approver_comment, 500) || `ลงนามอนุญาตโดย ${validAuthorizer.name} (${requesterPosition})`
            : null,
          lender_signature: isPreApproved ? body.lender_signature : null,
          lender_signed_at: isPreApproved ? nowIso : null,
          approved_at: isPreApproved ? nowIso : null
        },
        historyEntries
      );

      const updatedEquipment = await resolveEquipmentListByCodes(lototoCodeList);
      const storageMode = config.storageMode || (db.mode === 'free' ? 'free' : 'azure');

      res.status(201).json({
        success: true,
        request: enrichRequestPhoto(createdReq),
        updatedEquipment,
        storageStats: buildStorageStats(storageMode),
        calculation: { duration: durationResult, risk: riskResult },
        message: isPreApproved
          ? 'บันทึกข้อมูลการยืม LOTOTO และลายมือชื่อผู้อนุญาตลงระบบเรียบร้อยแล้ว'
          : 'บันทึกข้อมูลการยืม LOTOTO เรียบร้อยแล้ว'
      });
    })
  );

  // 11. Request Approval Action (Admin Only)
  app.post(
    '/api/requests/action',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const requestId = sanitizeText(req.body.request_id, 50);
      const action = sanitizeText(req.body.action, 20).toUpperCase();
      const comment = sanitizeText(req.body.approver_comment, 500);
      const lenderSignature = req.body.lender_signature || null;
      const returnSignature = req.body.return_signature || null;

      if (!requestId || !ALLOWED_ACTIONS.has(action)) {
        return res.status(400).json({
          success: false,
          message: 'ข้อมูลคำขอหรือคำสั่งดำเนินการไม่ถูกต้อง'
        });
      }

      if (action === 'APPROVE' && (!lenderSignature || !String(lenderSignature).startsWith('data:image/'))) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาลงลายมือชื่อผู้อนุมัติก่อนยืนยัน'
        });
      }
      if (action === 'RETURN' && (!returnSignature || !String(returnSignature).startsWith('data:image/'))) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาลงลายมือชื่อผู้ตรวจรับคืนก่อนยืนยัน'
        });
      }
      if (action === 'REJECT' && !comment) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุเหตุผลในการปฏิเสธคำขอ'
        });
      }

      const returnTemplate = action === 'RETURN' ? await db.listChecklistItems() : null;
      const checklistResult = normalizeActionChecklist(action, req.body.checklist, req.user.name, returnTemplate);
      if (!checklistResult.valid) {
        return res.status(400).json({
          success: false,
          message: checklistResult.message
        });
      }

      const defaultChecklistSummary = checklistResult.items
        ? action === 'APPROVE'
          ? `ตรวจเช็คลิสต์การยืมกุญแจครบ ${checklistResult.items.filter(i => i.checked).length}/${checklistResult.items.length} รายการ`
          : action === 'RETURN'
            ? `ตรวจเช็คลิสต์การคืนกุญแจครบ ${checklistResult.items.filter(i => i.checked).length}/${checklistResult.items.length} รายการ`
            : ''
        : '';

      let returnDate = null;
      let actualDurationHours = null;
      let returnDurationCalc = null;
      let returnPhotoUrl = null;
      let returnAzureBlobContainer = null;
      let returnAzureBlobName = null;

      if (action === 'RETURN') {
        const existingReq = await db.findRequestById(requestId);
        if (!existingReq) {
          return res.status(404).json({
            success: false,
            message: 'ไม่พบคำขอที่ระบุ'
          });
        }
        if (existingReq.approval_status !== 'APPROVED') {
          return res.status(409).json({
            success: false,
            message: 'สามารถรับคืนอุปกรณ์ได้เฉพาะคำขอที่อยู่ในสถานะอนุมัติแล้ว (APPROVED) เท่านั้น'
          });
        }

        const rawReturnTime = req.body.return_time;
        if (rawReturnTime !== undefined && rawReturnTime !== null && String(rawReturnTime).trim() !== '') {
          if (!isValidIsoDate(rawReturnTime)) {
            return res.status(400).json({
              success: false,
              message: 'รูปแบบวันและเวลาที่คืนกุญแจไม่ถูกต้อง'
            });
          }
          returnDate = new Date(rawReturnTime);
          if (returnDate.getTime() < new Date(existingReq.start_time).getTime()) {
            return res.status(400).json({
              success: false,
              message: 'วันและเวลาที่คืนกุญแจต้องไม่น้อยกว่าวันและเวลาที่ทำการยืม'
            });
          }
        } else {
          returnDate = new Date();
        }

        if (req.body.return_photo_base64) {
          const primaryCode = String(existingReq.lototo_code || 'loto').split(',')[0].trim() || 'loto';
          const uploadRes = await storage.uploadIsolationPhoto({
            lototoCode: `${primaryCode}_return`,
            fileName: req.body.return_photo_name || 'return_equipment.jpg',
            mimeType: req.body.return_photo_mime_type || 'image/jpeg',
            fileContent: req.body.return_photo_base64
          });
          returnPhotoUrl = uploadRes.blobUrl;
          returnAzureBlobContainer = uploadRes.container;
          returnAzureBlobName = uploadRes.blobName;
        }

        returnDurationCalc = LototoCalculationEngine.calculateIsolationDuration(existingReq.start_time, returnDate);
        actualDurationHours = returnDurationCalc.calculation.totalDurationHours;
      }

      const effectiveComment = comment || (
        action === 'RETURN' && returnDurationCalc
          ? `${defaultChecklistSummary ? `${defaultChecklistSummary} • ` : ''}ระยะเวลายืมใช้งานจริง ${returnDurationCalc.resultTh.formattedDuration}`
          : defaultChecklistSummary
      );

      const updated = await db.executeRequestActionWithTransaction({
        requestId,
        action,
        actorId: req.user.id,
        actorName: req.user.name,
        comment: effectiveComment,
        lenderSignature,
        returnSignature,
        borrowChecklist: action === 'APPROVE' || action === 'REJECT' ? checklistResult.items : null,
        returnChecklist: action === 'RETURN' ? checklistResult.items : null,
        actualReturnTime: returnDate,
        actualDurationHours,
        returnPhotoUrl,
        returnAzureBlobContainer,
        returnAzureBlobName
      });

      const msgMap = {
        APPROVE: 'อนุมัติการยืมกุญแจสำเร็จ อุปกรณ์เปลี่ยนสถานะเป็นกำลังล็อกใช้งาน (LOCKED)',
        REJECT: 'ปฏิเสธคำขอ อุปกรณ์คืนสู่สถานะพร้อมใช้งาน',
        RETURN: returnDurationCalc
          ? `ตรวจรับคืนกุญแจและปลดล็อกเรียบร้อยแล้ว (ระยะเวลาที่ยืมไป–คืน: ${returnDurationCalc.resultTh.formattedDuration})`
          : 'ตรวจรับคืนกุญแจและปลดล็อกเรียบร้อยแล้ว'
      };

      const updatedEquipment = await resolveEquipmentListByCodes(extractRequestCodes(updated));
      const storageMode = config.storageMode || (db.mode === 'free' ? 'free' : 'azure');

      res.json({
        success: true,
        request: enrichRequestPhoto(updated),
        updatedEquipment,
        storageStats: buildStorageStats(storageMode),
        duration: returnDurationCalc || undefined,
        message: msgMap[action]
      });
    })
  );

  // 11.5 Delete Request & Audit History (Admin Only)
  app.delete(
    '/api/requests/:id',
    ensureAuthAndDbReady,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = sanitizeText(req.params.id, 50);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: 'รหัสรายการไม่ถูกต้อง'
        });
      }

      const deleted = await db.deleteRequestWithTransaction(id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'ไม่พบรายการที่ต้องการลบ'
        });
      }

      if (typeof storage.deletePhoto === 'function') {
        if (deleted.azure_blob_blobname) {
          await storage.deletePhoto(deleted.azure_blob_blobname);
        }
        if (deleted.return_azure_blob_blobname) {
          await storage.deletePhoto(deleted.return_azure_blob_blobname);
        }
      }

      const updatedEquipment = await resolveEquipmentListByCodes(extractRequestCodes(deleted));
      const storageMode = config.storageMode || (db.mode === 'free' ? 'free' : 'azure');

      return res.json({
        success: true,
        deleted,
        updatedEquipment,
        storageStats: buildStorageStats(storageMode),
        message: `ลบรายการ "${deleted.request_number}" (${deleted.lototo_code}) และประวัติที่เกี่ยวข้องเรียบร้อยแล้ว`
      });
    })
  );

  // 12. Safety Calculation Endpoint
  app.post(
    '/api/calculate',
    ensureAuthAndDbReady,
    requireAuth,
    (req, res) => {
      const { start_time, expected_end_time, energy_types, is_high_voltage, is_confined_space } = req.body || {};
      if (!isValidIsoDate(start_time) || !isValidIsoDate(expected_end_time)) {
        return res.status(400).json({ success: false, message: 'วันเวลาไม่ถูกต้อง' });
      }
      const dur = LototoCalculationEngine.calculateIsolationDuration(start_time, expected_end_time);
      const risk = LototoCalculationEngine.evaluateSafetyRiskScore(
        energy_types,
        dur.calculation.totalDurationHours,
        Boolean(is_confined_space),
        Boolean(is_high_voltage)
      );
      res.json({ success: true, duration: dur, risk });
    }
  );

  // Explicit JSON 404 for unknown API paths
  app.use('/api', (req, res) => {
    res.status(404).json({
      success: false,
      message: `API endpoint not found: ${req.originalUrl}`
    });
  });

  // Global error handler
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        message: 'ขนาดข้อมูลหรือรูปภาพใหญ่เกินขีดจำกัด (สูงสุด 15MB)'
      });
    }
    const status = err.statusCode || 500;
    if (status >= 500) {
      console.error('[LOTOTO API Error]', err);
    }
    res.status(status).json({
      success: false,
      message: status >= 500 && config.nodeEnv === 'production'
        ? 'เกิดข้อผิดพลาดภายในระบบ กรุณาตรวจสอบการเชื่อมต่อฐานข้อมูลและลองใหม่อีกครั้ง'
        : err.message || 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ'
    });
  });

  // Fallback to SPA index.html for non-API routes
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
  });

  return app;
}

module.exports = { createApp };
