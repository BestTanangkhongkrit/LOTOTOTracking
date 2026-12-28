/**
 * Embedded Persistent File-Backed Database Service for Microsoft Azure Free Plan (App Service F1)
 *
 * Stores all LOTOTO records in a crash-safe, atomically written JSON database file on
 * Azure App Service persistent storage (/home/lototo-data on Linux, %HOME%\lototo-data on Windows)
 * with zero external database cost, zero Auto-pause delays, and zero native binary dependencies.
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { PACK_EXTENSION_SEEDS } = require('./pack_seed_data');

const DEFAULT_POSITIONS = [
  { id: 'POS-DEFAULT-1', name: 'ช่างซ่อมบำรุง', created_by: null, created_by_name: 'System' },
  { id: 'POS-DEFAULT-2', name: 'พนักงานคุมเครื่อง', created_by: null, created_by_name: 'System' }
];

const DEFAULT_RESPONSIBLE_AREAS = [
  { id: 'RA-DEFAULT-1', name: 'PD1 Mix', main_area: 'PD1', sub_group: 'PD1 Mix', created_by: null, created_by_name: 'System' },
  { id: 'RA-DEFAULT-2', name: 'PD1 Pack', main_area: 'PD1', sub_group: 'PD1 Pack', created_by: null, created_by_name: 'System' }
];

const DEFAULT_RETURN_CHECKLIST = [
  { id: 'verify_work_completed_and_tools_cleared', label: 'งานซ่อมบำรุงเสร็จสมบูรณ์ เก็บเครื่องมือและวัสดุออกจากพื้นที่เครื่องจักรครบถ้วน', sort_order: 1 },
  { id: 'verify_personnel_safe_and_guards_restored', label: 'ตรวจสอบความปลอดภัยพื้นที่ ไม่มีผู้ปฏิบัติงานในจุดอันตราย และติดตั้งฝาครอบ/การ์ดกลับครบแล้ว', sort_order: 2 },
  { id: 'verify_affected_notified_before_unlock', label: 'แจ้งหัวหน้างาน/เจ้าของพื้นที่และผู้เกี่ยวข้องทุกคนก่อนปลดล็อกและจ่ายพลังงานกลับ', sort_order: 3 },
  { id: 'verify_lock_tag_removed_and_key_returned', label: 'ปลดแม่กุญแจและป้ายเตือนออกจากจุดล็อกแล้ว พร้อมส่งคืนแม่กุญแจและลูกกุญแจครบถ้วนตรงรหัส', sort_order: 4 },
  { id: 'verify_equipment_stored_ready', label: 'ตรวจสภาพอุปกรณ์ LOTOTO ไม่ชำรุด และจัดเก็บกลับเข้าตู้สถานีในสถานะพร้อมใช้งาน', sort_order: 5 }
];

const LINE_ICE_KEYS = [
  { id: 'EQ-LINEICE-E184', lototo_code: 'E 184', name: 'กุญแจไฟฟ้า E 184 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Vertical Lift' },
  { id: 'EQ-LINEICE-E185', lototo_code: 'E 185', name: 'กุญแจไฟฟ้า E 185 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Vertical Lift' },
  { id: 'EQ-LINEICE-E186', lototo_code: 'E 186', name: 'กุญแจไฟฟ้า E 186 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Vertical Lift' },
  { id: 'EQ-LINEICE-E188', lototo_code: 'E 188', name: 'กุญแจไฟฟ้า E 188 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Weight checker' },
  { id: 'EQ-LINEICE-E190', lototo_code: 'E 190', name: 'กุญแจไฟฟ้า E 190 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Case Sealer' },
  { id: 'EQ-LINEICE-E191', lototo_code: 'E 191', name: 'กุญแจไฟฟ้า E 191 (สีฟ้า - Main Power)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Main Power' },
  { id: 'EQ-LINEICE-E272', lototo_code: 'E 272', name: 'กุญแจไฟฟ้า E 272 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Weight checker' },
  { id: 'EQ-LINEICE-E283', lototo_code: 'E 283', name: 'กุญแจไฟฟ้า E 283 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Overhead Conveyor' },
  { id: 'EQ-LINEICE-E295', lototo_code: 'E 295', name: 'กุญแจไฟฟ้า E 295 (สีฟ้า - Main Power)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE ICE', notes: 'Line Ice - Overhead Conveyor Main Power' }
];

const LINE_ICE_MACHINES = [
  {
    id: 'MCH-LINEICE-1',
    name: 'Weight checker Line Ice',
    description: 'เครื่องตรวจสอบน้ำหนัก Line Ice',
    sort_order: 1,
    position_mappings: [
      { id: 'MPM-LINEICE-1-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 191 (Main Power)', 'E 272', 'E 188'], pneumatic_keys: [], accessories: ['ป้าย'], sort_order: 1 },
      { id: 'MPM-LINEICE-1-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 272', 'E 188'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINEICE-2',
    name: 'Vertical Lift Line Ice',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line Ice',
    sort_order: 2,
    position_mappings: [
      { id: 'MPM-LINEICE-2-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 191 (Main Power)', 'E 184', 'E 185', 'E 186'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-LINEICE-2-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 184 (Main Power)', 'E 185', 'E 186'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINEICE-3',
    name: 'Overhead Conveyor Line Ice',
    description: 'สายพานลำเลียงด้านบน Line Ice',
    sort_order: 3,
    position_mappings: [
      { id: 'MPM-LINEICE-3-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 295 (Main Power)', 'E 283'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-LINEICE-3-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 283'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINEICE-4',
    name: 'Case Sealer Line Ice',
    description: 'เครื่องปิดกล่อง Line Ice',
    sort_order: 4,
    position_mappings: [
      { id: 'MPM-LINEICE-4-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 191 (Main Power)', 'E 190'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-LINEICE-4-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 190'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  }
];

const LINE_1_KEYS = [
  { id: 'EQ-LINE1-E49', lototo_code: 'E 49', name: 'กุญแจไฟฟ้า E 49 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Topack' },
  { id: 'EQ-LINE1-E82', lototo_code: 'E 82', name: 'กุญแจไฟฟ้า E 82 (สีฟ้า - Main Power)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Topack Main Power' },
  { id: 'EQ-LINE1-E192', lototo_code: 'E 192', name: 'กุญแจไฟฟ้า E 192 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Vertical Lift' },
  { id: 'EQ-LINE1-E193', lototo_code: 'E 193', name: 'กุญแจไฟฟ้า E 193 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Vertical Lift' },
  { id: 'EQ-LINE1-E194', lototo_code: 'E 194', name: 'กุญแจไฟฟ้า E 194 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Vertical Lift' },
  { id: 'EQ-LINE1-E196', lototo_code: 'E 196', name: 'กุญแจไฟฟ้า E 196 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Weight checker' },
  { id: 'EQ-LINE1-E198', lototo_code: 'E 198', name: 'กุญแจไฟฟ้า E 198 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Case Sealer' },
  { id: 'EQ-LINE1-E199', lototo_code: 'E 199', name: 'กุญแจไฟฟ้า E 199 (สีฟ้า - Main Power)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Main Power' },
  { id: 'EQ-LINE1-E273', lototo_code: 'E 273', name: 'กุญแจไฟฟ้า E 273 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Weight checker' },
  { id: 'EQ-LINE1-E284', lototo_code: 'E 284', name: 'กุญแจไฟฟ้า E 284 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Overhead Conveyor' },
  { id: 'EQ-LINE1-E294', lototo_code: 'E 294', name: 'กุญแจไฟฟ้า E 294 (สีฟ้า - Main Power)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Overhead Conveyor Main Power' },
  { id: 'EQ-LINE1-E301', lototo_code: 'E 301', name: 'กุญแจไฟฟ้า E 301 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Doody' },
  { id: 'EQ-LINE1-E302', lototo_code: 'E 302', name: 'กุญแจไฟฟ้า E 302 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Doody' },
  { id: 'EQ-LINE1-E321', lototo_code: 'E 321', name: 'กุญแจไฟฟ้า E 321 (สีฟ้า)', category: 'กุญแจไฟฟ้า', color: 'สีฟ้า', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Doody' },
  { id: 'EQ-LINE1-V39', lototo_code: 'V 39', name: 'กุญแจลม V 39 (สีเหลือง)', category: 'กุญแจลม', color: 'สีเหลือง', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Topack' },
  { id: 'EQ-LINE1-V41', lototo_code: 'V 41', name: 'กุญแจลม V 41 (สีเหลือง)', category: 'กุญแจลม', color: 'สีเหลือง', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Topack' },
  { id: 'EQ-LINE1-V66', lototo_code: 'V 66', name: 'กุญแจลม V 66 (สีเหลือง)', category: 'กุญแจลม', color: 'สีเหลือง', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Doody' },
  { id: 'EQ-LINE1-V102', lototo_code: 'V 102', name: 'กุญแจลม V 102 (สีเหลือง)', category: 'กุญแจลม', color: 'สีเหลือง', storage_location: 'PD1 Pack / LINE 1', notes: 'Line 1 - Doody' }
];

const LINE_1_MACHINES = [
  {
    id: 'MCH-LINE1-1',
    name: 'Weight checker Line 1',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 1',
    sort_order: 1,
    position_mappings: [
      { id: 'MPM-LINE1-1-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 199 (Main Power)', 'E 273', 'E 196'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-LINE1-1-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 273', 'E 196'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINE1-2',
    name: 'Doody Line 1',
    description: 'เครื่อง Doody Line 1',
    sort_order: 2,
    position_mappings: [
      { id: 'MPM-LINE1-2-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 321', 'E 301', 'E 302'], pneumatic_keys: ['V 66', 'V 102'], accessories: [], sort_order: 1 },
      { id: 'MPM-LINE1-2-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 301', 'E 302'], pneumatic_keys: ['V 102'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINE1-3',
    name: 'Vertical Lift Line 1',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 1',
    sort_order: 3,
    position_mappings: [
      { id: 'MPM-LINE1-3-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 199 (Main Power)', 'E 192', 'E 193', 'E 194'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-LINE1-3-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 192', 'E 193', 'E 194'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINE1-4',
    name: 'Line 1 Topack',
    description: 'เครื่องบรรจุ Topack Line 1',
    sort_order: 4,
    position_mappings: [
      { id: 'MPM-LINE1-4-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 82 (Main Power)', 'E 49'], pneumatic_keys: ['V 39', 'V 41'], accessories: [], sort_order: 1 },
      { id: 'MPM-LINE1-4-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 49'], pneumatic_keys: ['V 41'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINE1-5',
    name: 'Overhead Conveyor Line 1',
    description: 'สายพานลำเลียงด้านบน Line 1',
    sort_order: 5,
    position_mappings: [
      { id: 'MPM-LINE1-5-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 294 (Main Power)', 'E 284'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-LINE1-5-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 284'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-LINE1-6',
    name: 'Case Sealer Line 1',
    description: 'เครื่องปิดกล่อง Line 1',
    sort_order: 6,
    position_mappings: [
      { id: 'MPM-LINE1-6-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 199 (Main Power)', 'E 198'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-LINE1-6-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 198'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  }
];

function buildSeedKeyEntries(prefix, areaStorage, defaultNote, electricCodes = [], pneumaticCodes = [], customNotes = {}) {
  const entries = [];
  for (const raw of electricCodes) {
    const code = String(raw).trim().toUpperCase().replace(/^([A-Z])\s*(\d+)$/, '$1 $2');
    const compact = code.replace(/\s+/g, '');
    const extraNote = customNotes[code] || '';
    const displayName = extraNote ? `กุญแจไฟฟ้า ${code} (สีฟ้า - ${extraNote})` : `กุญแจไฟฟ้า ${code} (สีฟ้า)`;
    entries.push({
      id: `EQ-${prefix}-${compact}`,
      lototo_code: code,
      name: displayName,
      category: 'กุญแจไฟฟ้า',
      color: 'สีฟ้า',
      storage_location: areaStorage,
      notes: extraNote ? `${defaultNote} - ${extraNote}` : defaultNote
    });
  }
  for (const raw of pneumaticCodes) {
    const code = String(raw).trim().toUpperCase().replace(/^([A-Z])\s*(\d+)$/, '$1 $2');
    const compact = code.replace(/\s+/g, '');
    const extraNote = customNotes[code] || '';
    const displayName = extraNote ? `กุญแจลม ${code} (สีเหลือง - ${extraNote})` : `กุญแจลม ${code} (สีเหลือง)`;
    entries.push({
      id: `EQ-${prefix}-${compact}`,
      lototo_code: code,
      name: displayName,
      category: 'กุญแจลม',
      color: 'สีเหลือง',
      storage_location: areaStorage,
      notes: extraNote ? `${defaultNote} - ${extraNote}` : defaultNote
    });
  }
  return entries;
}

function buildSharedPositionMappings(idPrefix, electricKeys = [], pneumaticKeys = [], accessories = []) {
  return [
    { id: `${idPrefix}-M`, position_name: 'ช่างซ่อมบำรุง', electric_keys: [...electricKeys], pneumatic_keys: [...pneumaticKeys], accessories: [...accessories], sort_order: 1 },
    { id: `${idPrefix}-O`, position_name: 'พนักงานคุมเครื่อง', electric_keys: [...electricKeys], pneumatic_keys: [...pneumaticKeys], accessories: [...accessories], sort_order: 2 }
  ];
}

const MIX_ICE_KEYS = buildSeedKeyEntries(
  'MIXICE',
  'PD1 Mix / Mix Ice',
  'Mix Ice',
  ['E 126', 'E 127', 'E 128', 'E 129', 'E 130', 'E 131', 'E 132', 'E 133', 'E 134', 'E 135', 'E 136', 'E 137', 'E 138', 'E 139', 'E 140', 'E 141', 'E 142', 'E 143'],
  ['V 37', 'V 71', 'V 72', 'V 74', 'V 75', 'V 76', 'V 78', 'V 79', 'V 80', 'V 81', 'V 82', 'V 83', 'V 84', 'V 85', 'V 86', 'V 87']
);

const MIX_ICE_MACHINES = [
  {
    id: 'MCH-MIXICE-1',
    name: 'ชุดจ่ายส่วนผสม (Stl07)',
    description: 'ชุดจ่ายส่วนผสม (Stl07) - Mix Ice',
    sort_order: 1,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-1', ['E 126', 'E 133', 'E 134'], ['V 37', 'V 82', 'V 83', 'V 84', 'V 85'])
  },
  {
    id: 'MCH-MIXICE-2',
    name: 'Main Control Ice Coffee (Mixer)',
    description: 'Main Control Ice Coffee (Mixer) - Mix Ice',
    sort_order: 2,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-2', ['E 126', 'E 127'], ['V 37', 'V 71', 'V 72'])
  },
  {
    id: 'MCH-MIXICE-3',
    name: 'ชุดเทส่วนผสม (Creamer)',
    description: 'ชุดเทส่วนผสม (Creamer) - Mix Ice',
    sort_order: 3,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-3', ['E 126', 'E 135', 'E 136'], [])
  },
  {
    id: 'MCH-MIXICE-4',
    name: 'ชุดจ่ายส่วนผสม (Sugar)',
    description: 'ชุดจ่ายส่วนผสม (Sugar) - Mix Ice',
    sort_order: 4,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-4', ['E 126', 'E 130', 'E 131', 'E 132'], ['V 37', 'V 78', 'V 79', 'V 80', 'V 81'])
  },
  {
    id: 'MCH-MIXICE-5',
    name: 'ชุดเทส่วนผสม (Stl07)',
    description: 'ชุดเทส่วนผสม (Stl07) - Mix Ice',
    sort_order: 5,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-5', ['E 126', 'E 139', 'E 140'], [])
  },
  {
    id: 'MCH-MIXICE-6',
    name: 'เครื่องดูดฝุ่น (Dust Collector)',
    description: 'เครื่องดูดฝุ่น (Dust Collector) - Mix Ice',
    sort_order: 6,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-6', ['E 126', 'E 141'], ['V 37', 'V 86'])
  },
  {
    id: 'MCH-MIXICE-7',
    name: 'ชุดจ่ายส่วนผสม (Creamer)',
    description: 'ชุดจ่ายส่วนผสม (Creamer) - Mix Ice',
    sort_order: 7,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-7', ['E 126', 'E 128', 'E 129'], ['V 37', 'V 74', 'V 75', 'V 76'])
  },
  {
    id: 'MCH-MIXICE-8',
    name: 'เครื่อง Vacuum Ice Coffee',
    description: 'เครื่อง Vacuum Ice Coffee - Mix Ice',
    sort_order: 8,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-8', ['E 126', 'E 142', 'E 143'], [])
  },
  {
    id: 'MCH-MIXICE-9',
    name: 'ชุดชั่งน้ำหนัก (Weighting Hopper)',
    description: 'ชุดชั่งน้ำหนัก (Weighting Hopper) - Mix Ice',
    sort_order: 9,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-9', [], ['V 37', 'V 87'])
  },
  {
    id: 'MCH-MIXICE-10',
    name: 'ชุดเทส่วนผสม (Sugar)',
    description: 'ชุดเทส่วนผสม (Sugar) - Mix Ice',
    sort_order: 10,
    position_mappings: buildSharedPositionMappings('MPM-MIXICE-10', ['E 126', 'E 137', 'E 138'], [])
  }
];

const MIX_1_2_KEYS = buildSeedKeyEntries(
  'MIX12',
  'PD1 Mix / Mix 1-2',
  'Mix 1-2',
  ['E 1', 'E 2', 'E 3', 'E 4', 'E 5', 'E 6', 'E 7', 'E 9', 'E 10', 'E 14', 'E 15', 'E 31', 'E 321', 'E 325', 'E 326'],
  ['V 1', 'V 2', 'V 3', 'V 4', 'V 5', 'V 6', 'V 7', 'V 8', 'V 9', 'V 33', 'V 95'],
  { 'E 321': 'Main Control DB DOODY LINE X-4' }
);

const MIX_1_2_MACHINES = [
  {
    id: 'MCH-MIX12-1',
    name: 'Mix 1',
    description: 'เครื่องผสม Mix 1',
    sort_order: 1,
    position_mappings: [
      { id: 'MPM-MIX12-1-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 1', 'E 2', 'E 3'], pneumatic_keys: ['V 1', 'V 2', 'V 3'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-1-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 2', 'E 3'], pneumatic_keys: ['V 2', 'V 3'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX12-2',
    name: 'เครื่อง C7 Mixer 1',
    description: 'เครื่อง C7 Mixer 1',
    sort_order: 2,
    position_mappings: [
      { id: 'MPM-MIX12-2-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 1', 'E 3'], pneumatic_keys: ['V 1'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-2-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 3'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX12-3',
    name: 'Mix 2',
    description: 'เครื่องผสม Mix 2',
    sort_order: 3,
    position_mappings: [
      { id: 'MPM-MIX12-3-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 1', 'E 14', 'E 15'], pneumatic_keys: ['V 1', 'V 9', 'V 33'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-3-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 14', 'E 15'], pneumatic_keys: ['V 9', 'V 33'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX12-4',
    name: 'เครื่อง C14 Mixer 2',
    description: 'เครื่อง C14 Mixer 2',
    sort_order: 4,
    position_mappings: [
      { id: 'MPM-MIX12-4-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 1', 'E 15'], pneumatic_keys: ['V 1'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-4-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 15'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX12-5',
    name: 'Storage Tank (RM) Mix 1-2',
    description: 'Storage Tank (RM) Mix 1-2',
    sort_order: 5,
    position_mappings: [
      { id: 'MPM-MIX12-5-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 1', 'E 4', 'E 5', 'E 6', 'E 7', 'E 9', 'E 10', 'E 31'], pneumatic_keys: ['V 1', 'V 3', 'V 4', 'V 5', 'V 6', 'V 7', 'V 8'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-5-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 4', 'E 5', 'E 6', 'E 7', 'E 9', 'E 10', 'E 31'], pneumatic_keys: ['V 3', 'V 4', 'V 5', 'V 6', 'V 7', 'V 8'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX12-6',
    name: 'Screw Feeder Mix 1',
    description: 'Screw Feeder Mix 1',
    sort_order: 6,
    position_mappings: [
      { id: 'MPM-MIX12-6-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 321 (Main Control DB DOODY LINE X-4)', 'E 325'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-6-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 325'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX12-7',
    name: 'Screw Feeder Mix 2',
    description: 'Screw Feeder Mix 2',
    sort_order: 7,
    position_mappings: [
      { id: 'MPM-MIX12-7-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 321 (Main Control DB DOODY LINE X-4)', 'E 326'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-7-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 326'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX12-8',
    name: 'Dust Collector Mixer 1-2',
    description: 'Dust Collector Mixer 1-2',
    sort_order: 8,
    position_mappings: [
      { id: 'MPM-MIX12-8-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 1'], pneumatic_keys: ['V 1', 'V 95'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX12-8-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: [], pneumatic_keys: ['V 95'], accessories: [], sort_order: 2 }
    ]
  }
];

const MIX_3_KEYS = buildSeedKeyEntries(
  'MIX3',
  'PD1 Mix / Mix 3',
  'Mix 3',
  ['E 17', 'E 18', 'E 19', 'E 21', 'E 22', 'E 23', 'E 24', 'E 25', 'E 27', 'E 322', 'E 327'],
  ['V 10', 'V 11', 'V 12', 'V 13', 'V 14', 'V 15', 'V 16', 'V 17', 'V 18', 'V 19', 'V 20', 'V 96', 'V 98'],
  { 'E 322': 'Main Control DB DOODY LINE 5-9' }
);

const MIX_3_MACHINES = [
  {
    id: 'MCH-MIX3-1',
    name: 'Mix 3',
    description: 'เครื่องผสม Mix 3',
    sort_order: 1,
    position_mappings: [
      { id: 'MPM-MIX3-1-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 17', 'E 27'], pneumatic_keys: ['V 16', 'V 17', 'V 19'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX3-1-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 27'], pneumatic_keys: ['V 17', 'V 19'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX3-2',
    name: 'Storage Tank (RM) Mix 3',
    description: 'Storage Tank (RM) Mix 3',
    sort_order: 2,
    position_mappings: [
      { id: 'MPM-MIX3-2-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 17', 'E 18', 'E 19', 'E 21', 'E 22', 'E 23', 'E 24', 'E 25'], pneumatic_keys: ['V 16', 'V 10', 'V 11', 'V 12', 'V 13', 'V 14', 'V 15', 'V 18'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX3-2-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 18', 'E 19', 'E 21', 'E 22', 'E 23', 'E 24', 'E 25'], pneumatic_keys: ['V 10', 'V 11', 'V 12', 'V 13', 'V 14', 'V 15', 'V 18'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX3-3',
    name: 'Screw Feeder Mix 3',
    description: 'Screw Feeder Mix 3',
    sort_order: 3,
    position_mappings: [
      { id: 'MPM-MIX3-3-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 322 (Main Control DB DOODY LINE 5-9)', 'E 327'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX3-3-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 327'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX3-4',
    name: 'เครื่อง C8 Mixer 3',
    description: 'เครื่อง C8 Mixer 3',
    sort_order: 4,
    position_mappings: [
      { id: 'MPM-MIX3-4-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 17'], pneumatic_keys: ['V 16', 'V 20', 'V 98'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX3-4-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: [], pneumatic_keys: ['V 20', 'V 98'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX3-5',
    name: 'Dust Collector Mixer 3',
    description: 'Dust Collector Mixer 3',
    sort_order: 5,
    position_mappings: [
      { id: 'MPM-MIX3-5-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 17'], pneumatic_keys: ['V 16', 'V 96'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX3-5-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: [], pneumatic_keys: ['V 96'], accessories: [], sort_order: 2 }
    ]
  }
];

const MIX_4_KEYS = buildSeedKeyEntries(
  'MIX4',
  'PD1 Mix / Mix 4',
  'Mix 4',
  ['E 29', 'E 34', 'E 35', 'E 36', 'E 37', 'E 38', 'E 39', 'E 40', 'E 41', 'E 116', 'E 322', 'E 328'],
  ['V 21', 'V 22', 'V 23', 'V 24', 'V 26', 'V 27', 'V 28', 'V 29', 'V 30', 'V 31', 'V 32', 'V 97', 'V 99'],
  { 'E 322': 'Main Control DB DOODY LINE 5-9' }
);

const MIX_4_MACHINES = [
  {
    id: 'MCH-MIX4-1',
    name: 'Mix 4',
    description: 'เครื่องผสม Mix 4',
    sort_order: 1,
    position_mappings: [
      { id: 'MPM-MIX4-1-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 29', 'E 41'], pneumatic_keys: ['V 30', 'V 27', 'V 31'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX4-1-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 41'], pneumatic_keys: ['V 27', 'V 31'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX4-2',
    name: 'Storage Tank (RM) Mix 4',
    description: 'Storage Tank (RM) Mix 4',
    sort_order: 2,
    position_mappings: [
      { id: 'MPM-MIX4-2-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 29', 'E 34', 'E 35', 'E 36', 'E 37', 'E 38', 'E 39', 'E 40'], pneumatic_keys: ['V 30', 'V 21', 'V 22', 'V 23', 'V 24', 'V 26', 'V 28', 'V 29'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX4-2-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 34', 'E 35', 'E 36', 'E 37', 'E 38', 'E 39', 'E 40'], pneumatic_keys: ['V 21', 'V 22', 'V 23', 'V 24', 'V 26', 'V 28', 'V 29'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX4-3',
    name: 'Screw Feeder Mix 4',
    description: 'Screw Feeder Mix 4',
    sort_order: 3,
    position_mappings: [
      { id: 'MPM-MIX4-3-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 322 (Main Control DB DOODY LINE 5-9)', 'E 328'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX4-3-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 328'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX4-4',
    name: 'เครื่อง C8 Mixer 4',
    description: 'เครื่อง C8 Mixer 4',
    sort_order: 4,
    position_mappings: [
      { id: 'MPM-MIX4-4-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 29'], pneumatic_keys: ['V 30', 'V 99', 'V 32'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX4-4-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: [], pneumatic_keys: ['V 99', 'V 32'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX4-5',
    name: 'Dust Collector Mixer 4',
    description: 'Dust Collector Mixer 4',
    sort_order: 5,
    position_mappings: [
      { id: 'MPM-MIX4-5-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 29'], pneumatic_keys: ['V 30', 'V 97'], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX4-5-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: [], pneumatic_keys: ['V 97'], accessories: [], sort_order: 2 }
    ]
  },
  {
    id: 'MCH-MIX4-6',
    name: 'Dust Collector Rework Station',
    description: 'Dust Collector Rework Station - Mix 4',
    sort_order: 6,
    position_mappings: [
      { id: 'MPM-MIX4-6-M', position_name: 'ช่างซ่อมบำรุง', electric_keys: ['E 116'], pneumatic_keys: [], accessories: [], sort_order: 1 },
      { id: 'MPM-MIX4-6-O', position_name: 'พนักงานคุมเครื่อง', electric_keys: ['E 116'], pneumatic_keys: [], accessories: [], sort_order: 2 }
    ]
  }
];

function createEmptyState() {
  return {
    version: 1,
    users: [],
    equipment: [],
    workAreas: [],
    positions: [],
    responsibleAreas: [],
    checklistItems: [],
    machines: [],
    requests: [],
    history: [],
    migrations: []
  };
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function normalizeAreaCompact(val) {
  return String(val || '').replace(/[\s_-]+/g, '').trim().toUpperCase();
}

function normalizeEquipmentCodeCompact(val) {
  return String(val || '').replace(/\s+/g, '').trim().toUpperCase();
}

function stripPasswordHash(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return { ...safe };
}

class LocalDatabaseService {
  constructor(dataDir) {
    this.dataDir = dataDir || path.join(__dirname, '..', 'data');
    this.dbFilePath = path.join(this.dataDir, 'lototo-db.json');
    this.backupFilePath = path.join(this.dataDir, 'lototo-db.bak.json');
    this.tempFilePath = path.join(this.dataDir, 'lototo-db.json.tmp');
    this.state = null;
    this.writeQueue = Promise.resolve();
    this.mode = 'free';
  }

  get isConfigured() {
    return Boolean(this.dataDir);
  }

  async ensureLoaded() {
    if (this.state) return this.state;

    fs.mkdirSync(this.dataDir, { recursive: true });
    let loaded = null;

    for (const candidate of [this.dbFilePath, this.backupFilePath]) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const raw = fs.readFileSync(candidate, 'utf8');
        if (raw && raw.trim()) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            loaded = { ...createEmptyState(), ...parsed };
            break;
          }
        }
      } catch (err) {
        console.warn(`[LOTOTO LocalDB] Failed to parse ${path.basename(candidate)}:`, err.message);
      }
    }

    this.state = loaded || createEmptyState();
    return this.state;
  }

  async persistState() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const serialized = JSON.stringify(this.state, null, 2);
    await fs.promises.writeFile(this.tempFilePath, serialized, 'utf8');

    if (fs.existsSync(this.dbFilePath)) {
      try {
        await fs.promises.copyFile(this.dbFilePath, this.backupFilePath);
      } catch (_) {
        // Best-effort backup copy
      }
    }

    try {
      await fs.promises.rename(this.tempFilePath, this.dbFilePath);
    } catch (err) {
      // Windows fallback when destination file is briefly locked
      await fs.promises.copyFile(this.tempFilePath, this.dbFilePath);
      try {
        await fs.promises.unlink(this.tempFilePath);
      } catch (_) {}
    }
  }

  withLock(fn) {
    const run = this.writeQueue.then(async () => {
      await this.ensureLoaded();
      return fn();
    });
    this.writeQueue = run.catch(() => {});
    return run;
  }

  async getPool() {
    await this.ensureLoaded();
    return true;
  }

  async checkHealth() {
    try {
      await this.ensureLoaded();
      return true;
    } catch (err) {
      console.error('[LOTOTO LocalDB] Health check failed:', err.message);
      return false;
    }
  }

  getDbFileSizeBytes() {
    try {
      if (fs.existsSync(this.dbFilePath)) {
        return fs.statSync(this.dbFilePath).size;
      }
    } catch (_) {}
    return 0;
  }

  async ensureSchema() {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      let dirty = !fs.existsSync(this.dbFilePath);

      const hasMigration = (key) => this.state.migrations.includes(key);
      const markMigration = (key) => {
        if (!this.state.migrations.includes(key)) {
          this.state.migrations.push(key);
          dirty = true;
        }
      };

      // 1. Seed default positions (once)
      if (!hasMigration('20261216_seed_default_positions')) {
        if (this.state.positions.length === 0) {
          for (const p of DEFAULT_POSITIONS) {
            this.state.positions.push({ ...p, created_at: now, updated_at: now });
          }
          dirty = true;
        }
        markMigration('20261216_seed_default_positions');
      }

      // 2. Seed default responsible areas (once)
      if (!hasMigration('20261216_seed_default_responsible_areas')) {
        if (this.state.responsibleAreas.length === 0) {
          for (const ra of DEFAULT_RESPONSIBLE_AREAS) {
            this.state.responsibleAreas.push({ ...ra, created_at: now, updated_at: now });
          }
          dirty = true;
        }
        markMigration('20261216_seed_default_responsible_areas');
      }

      // 3. Seed default return checklist items (once)
      if (!hasMigration('20261217_seed_default_return_checklist')) {
        if (this.state.checklistItems.length === 0) {
          for (const item of DEFAULT_RETURN_CHECKLIST) {
            this.state.checklistItems.push({
              ...item,
              created_by: null,
              created_by_name: 'System',
              created_at: now,
              updated_at: now
            });
          }
          dirty = true;
        }
        markMigration('20261217_seed_default_return_checklist');
      }

      // 4. Tail-line sub-areas under PD1 Pack / PD2 Pack
      if (!hasMigration('20261217_move_tail_line_to_pack_subareas')) {
        if (!this.state.workAreas.some(w => w.sub_group === 'PD1 Pack' && w.name === 'ท้ายไลน์ 1')) {
          this.state.workAreas.push({
            id: 'WA-DEFAULT-TL1',
            main_area: 'PD1',
            sub_group: 'PD1 Pack',
            name: 'ท้ายไลน์ 1',
            description: 'พื้นที่ย่อยท้ายไลน์ 1 ในกลุ่มงาน PD1 Pack',
            created_by: null,
            created_by_name: 'System',
            created_at: now,
            updated_at: now
          });
          dirty = true;
        }
        if (!this.state.workAreas.some(w => w.sub_group === 'PD2 Pack' && w.name === 'ท้ายไลน์ 2')) {
          this.state.workAreas.push({
            id: 'WA-DEFAULT-TL2',
            main_area: 'PD2',
            sub_group: 'PD2 Pack',
            name: 'ท้ายไลน์ 2',
            description: 'พื้นที่ย่อยท้ายไลน์ 2 ในกลุ่มงาน PD2 Pack',
            created_by: null,
            created_by_name: 'System',
            created_at: now,
            updated_at: now
          });
          dirty = true;
        }
        markMigration('20261217_move_tail_line_to_pack_subareas');
      }

      const seedAreaMachines = (migrationKey, subGroup, compactKey, defaultId, defaultName, areaDesc, keys, machines, labelPatches = []) => {
        if (hasMigration(migrationKey)) return;

        const mainArea = subGroup.startsWith('PD2') ? 'PD2' : 'PD1';
        let area = this.state.workAreas.find(
          w => w.sub_group === subGroup && normalizeAreaCompact(w.name) === compactKey
        );
        if (!area) {
          area = {
            id: defaultId,
            main_area: mainArea,
            sub_group: subGroup,
            name: defaultName,
            description: areaDesc,
            created_by: null,
            created_by_name: 'System',
            created_at: now,
            updated_at: now
          };
          this.state.workAreas.push(area);
          dirty = true;
        }

        for (const k of keys) {
          const targetCompact = normalizeEquipmentCodeCompact(k.lototo_code);
          const exists = this.state.equipment.some(
            eq => normalizeEquipmentCodeCompact(eq.lototo_code) === targetCompact
          );
          if (!exists) {
            this.state.equipment.push({
              ...k,
              equipment_status: 'AVAILABLE',
              current_borrower_id: null,
              current_request_id: null,
              image_azure_url: null,
              updated_at: now
            });
            dirty = true;
          }
        }

        for (const m of machines) {
          const exists = this.state.machines.some(
            existing =>
              existing.work_area_group === subGroup &&
              normalizeAreaCompact(existing.work_area_sub) === compactKey &&
              existing.name.trim().toLowerCase() === m.name.trim().toLowerCase()
          );
          if (!exists) {
            this.state.machines.push({
              id: m.id,
              name: m.name,
              work_area_id: area.id,
              work_area_main: mainArea,
              work_area_group: subGroup,
              work_area_sub: area.name,
              work_area_label: `${mainArea} / ${subGroup} / ${area.name}`,
              description: m.description || null,
              sort_order: m.sort_order,
              position_mappings: m.position_mappings.map(pm => ({
                ...pm,
                machine_id: m.id,
                created_at: now,
                updated_at: now
              })),
              created_by: null,
              created_by_name: 'System',
              created_at: now,
              updated_at: now
            });
            dirty = true;
          }
        }

        for (const patch of labelPatches || []) {
          const machine = this.state.machines.find(m => m.id === patch.machineId);
          if (!machine || !Array.isArray(machine.position_mappings)) continue;
          const mapping = machine.position_mappings.find(pm => pm.id === patch.mappingId);
          if (!mapping) continue;
          if (JSON.stringify(mapping.electric_keys || []) === JSON.stringify(patch.oldElectricKeys || [])) {
            mapping.electric_keys = [...patch.newElectricKeys];
            mapping.updated_at = now;
            dirty = true;
          }
        }

        markMigration(migrationKey);
      };

      // 5. Seed Line Ice (PD1 Pack)
      seedAreaMachines(
        '20261220_seed_line_ice_machines',
        'PD1 Pack',
        'LINEICE',
        'WA-DEFAULT-LINE-ICE',
        'LINE ICE',
        'สายการผลิต Line Ice ในกลุ่มงาน PD1 Pack',
        LINE_ICE_KEYS,
        LINE_ICE_MACHINES
      );

      // 6. Seed Line 1 (PD1 Pack)
      seedAreaMachines(
        '20261220_seed_line_1_machines',
        'PD1 Pack',
        'LINE1',
        'WA-DEFAULT-LINE-1',
        'LINE 1',
        'สายการผลิต Line 1 ในกลุ่มงาน PD1 Pack',
        LINE_1_KEYS,
        LINE_1_MACHINES
      );

      // 7. Seed Mix Ice (PD1 Mix)
      seedAreaMachines(
        '20261225_seed_mix_ice_machines',
        'PD1 Mix',
        'MIXICE',
        'WA-DEFAULT-MIX-ICE',
        'Mix Ice',
        'พื้นที่ผสม Mix Ice ในกลุ่มงาน PD1 Mix',
        MIX_ICE_KEYS,
        MIX_ICE_MACHINES
      );

      // 8. Seed Mix 1-2 (PD1 Mix)
      seedAreaMachines(
        '20261225_seed_mix_1_2_machines',
        'PD1 Mix',
        'MIX12',
        'WA-DEFAULT-MIX-1-2',
        'Mix 1-2',
        'พื้นที่ผสม Mix 1-2 ในกลุ่มงาน PD1 Mix',
        MIX_1_2_KEYS,
        MIX_1_2_MACHINES
      );

      // 9. Seed Mix 3 (PD1 Mix)
      seedAreaMachines(
        '20261225_seed_mix_3_machines',
        'PD1 Mix',
        'MIX3',
        'WA-DEFAULT-MIX-3',
        'Mix 3',
        'พื้นที่ผสม Mix 3 ในกลุ่มงาน PD1 Mix',
        MIX_3_KEYS,
        MIX_3_MACHINES
      );

      // 10. Seed Mix 4 (PD1 Mix)
      seedAreaMachines(
        '20261225_seed_mix_4_machines',
        'PD1 Mix',
        'MIX4',
        'WA-DEFAULT-MIX-4',
        'Mix 4',
        'พื้นที่ผสม Mix 4 ในกลุ่มงาน PD1 Mix',
        MIX_4_KEYS,
        MIX_4_MACHINES
      );

      // 11. Seed full PD1 Pack lines (Line Ice extras + Line 1 label updates + Line 2 through Line 10)
      for (const seed of PACK_EXTENSION_SEEDS) {
        seedAreaMachines(
          seed.migrationKey,
          seed.subGroup,
          seed.compactKey,
          seed.defaultId,
          seed.defaultName,
          seed.areaDesc,
          seed.keys || [],
          seed.machines || [],
          seed.labelPatches || []
        );
      }

      if (dirty) {
        await this.persistState();
      }
    });
  }

  async bootstrapAdminIfEmpty(bootstrapConfig) {
    if (!bootstrapConfig || !bootstrapConfig.username || !bootstrapConfig.password) {
      return false;
    }
    const count = await this.getUserCount();
    if (count > 0) return false;

    const passwordHash = await bcrypt.hash(bootstrapConfig.password, 10);
    await this.createUser({
      id: `USR-${Date.now()}`,
      username: bootstrapConfig.username,
      password_hash: passwordHash,
      name: bootstrapConfig.name || 'System Administrator',
      position: bootstrapConfig.position || 'System Administrator',
      responsible_area: bootstrapConfig.responsibleArea || 'Plant Operations',
      role: 'ADMIN',
      phone: null,
      email: null,
      status: 'ACTIVE'
    });
    console.log(`[LOTOTO Bootstrap] Created initial admin account "${bootstrapConfig.username}"`);
    return true;
  }

  async exportSnapshot() {
    await this.ensureLoaded();
    return {
      exported_at: new Date().toISOString(),
      storage_mode: 'azure-free-persistent',
      users: this.state.users.map(stripPasswordHash),
      equipment: deepClone(this.state.equipment),
      workAreas: deepClone(this.state.workAreas),
      positions: deepClone(this.state.positions),
      responsibleAreas: deepClone(this.state.responsibleAreas),
      checklistItems: deepClone(this.state.checklistItems),
      machines: deepClone(this.state.machines),
      requests: deepClone(this.state.requests),
      history: deepClone(this.state.history)
    };
  }

  async getUserCount() {
    await this.ensureLoaded();
    return this.state.users.length;
  }

  async findUserByUsername(username) {
    await this.ensureLoaded();
    const target = String(username || '').toLowerCase();
    const u = this.state.users.find(x => String(x.username || '').toLowerCase() === target);
    return u ? { ...u } : null;
  }

  async findUserById(id, includePasswordHash = false) {
    await this.ensureLoaded();
    const u = this.state.users.find(x => x.id === id);
    if (!u) return null;
    return includePasswordHash ? { ...u } : stripPasswordHash(u);
  }

  async listUsers() {
    await this.ensureLoaded();
    return [...this.state.users]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .map(stripPasswordHash);
  }

  async listApprovers() {
    await this.ensureLoaded();
    return this.state.users
      .filter(u => u.role === 'ADMIN' && u.status === 'ACTIVE')
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'th'))
      .map(u => ({
        id: u.id,
        name: u.name,
        position: u.position,
        responsible_area: u.responsible_area
      }));
  }

  async createUser(userObj) {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const record = {
        id: userObj.id,
        username: userObj.username,
        password_hash: userObj.password_hash,
        name: userObj.name,
        position: userObj.position,
        responsible_area: userObj.responsible_area,
        role: userObj.role || 'OPERATOR',
        phone: userObj.phone || null,
        email: userObj.email || null,
        status: userObj.status || 'ACTIVE',
        created_at: now,
        updated_at: now
      };
      this.state.users.push(record);
      await this.persistState();
      return stripPasswordHash(record);
    });
  }

  async updateUser(id, fields) {
    return this.withLock(async () => {
      const idx = this.state.users.findIndex(u => u.id === id);
      if (idx === -1) return null;
      const now = new Date().toISOString();
      this.state.users[idx] = {
        ...this.state.users[idx],
        name: fields.name,
        position: fields.position,
        responsible_area: fields.responsible_area,
        role: fields.role,
        phone: fields.phone || null,
        email: fields.email || null,
        status: fields.status,
        ...(fields.password_hash ? { password_hash: fields.password_hash } : {}),
        updated_at: now
      };
      await this.persistState();
      return stripPasswordHash(this.state.users[idx]);
    });
  }

  async deleteUserWithTransaction(id) {
    return this.withLock(async () => {
      const idx = this.state.users.findIndex(u => u.id === id);
      if (idx === -1) return null;
      const target = this.state.users[idx];

      if (target.role === 'ADMIN') {
        const otherActiveAdmins = this.state.users.filter(
          u => u.role === 'ADMIN' && u.status === 'ACTIVE' && u.id !== id
        );
        if (otherActiveAdmins.length === 0) {
          const err = new Error('ไม่สามารถลบผู้ดูแลระบบ (Admin) คนสุดท้ายในระบบได้');
          err.statusCode = 400;
          throw err;
        }
      }

      const activeEq = this.state.equipment.find(
        eq => eq.current_borrower_id === id && (eq.equipment_status === 'BORROWED' || eq.equipment_status === 'LOCKED')
      );
      if (activeEq) {
        const err = new Error(`ไม่สามารถลบบัญชีนี้ได้ เนื่องจากยังมีอุปกรณ์ LOTOTO (${activeEq.lototo_code}) ที่ยืมค้างอยู่ กรุณารับคืนอุปกรณ์ก่อนลบบัญชี`);
        err.statusCode = 409;
        throw err;
      }

      for (const eq of this.state.equipment) {
        if (eq.current_borrower_id === id) eq.current_borrower_id = null;
      }
      for (const req of this.state.requests) {
        if (req.requester_id === id) req.requester_id = null;
        if (req.approver_id === id) req.approver_id = null;
        if (req.return_receiver_id === id) req.return_receiver_id = null;
      }

      const [removed] = this.state.users.splice(idx, 1);
      await this.persistState();
      return stripPasswordHash(removed);
    });
  }

  async listEquipment() {
    await this.ensureLoaded();
    return [...this.state.equipment]
      .sort((a, b) => String(a.lototo_code || '').localeCompare(String(b.lototo_code || ''), 'en', { numeric: true }))
      .map(eq => {
        const borrower = eq.current_borrower_id
          ? this.state.users.find(u => u.id === eq.current_borrower_id)
          : null;
        return {
          ...eq,
          current_borrower_name: borrower ? borrower.name : null
        };
      });
  }

  async findEquipmentById(id) {
    await this.ensureLoaded();
    const eq = this.state.equipment.find(e => e.id === id);
    if (!eq) return null;
    const borrower = eq.current_borrower_id
      ? this.state.users.find(u => u.id === eq.current_borrower_id)
      : null;
    return {
      ...eq,
      current_borrower_name: borrower ? borrower.name : null
    };
  }

  async findEquipmentByCode(lototoCode) {
    await this.ensureLoaded();
    const target = String(lototoCode || '').trim().toUpperCase();
    const eq = this.state.equipment.find(e => String(e.lototo_code || '').trim().toUpperCase() === target);
    if (!eq) return null;
    const borrower = eq.current_borrower_id
      ? this.state.users.find(u => u.id === eq.current_borrower_id)
      : null;
    return {
      ...eq,
      current_borrower_name: borrower ? borrower.name : null
    };
  }

  async createEquipment(eqObj) {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const record = {
        id: eqObj.id,
        lototo_code: eqObj.lototo_code,
        name: eqObj.name,
        category: eqObj.category,
        color: eqObj.color || null,
        storage_location: eqObj.storage_location,
        equipment_status: eqObj.equipment_status || 'AVAILABLE',
        current_borrower_id: null,
        current_request_id: null,
        image_azure_url: eqObj.image_azure_url || null,
        notes: eqObj.notes || null,
        updated_at: now
      };
      this.state.equipment.push(record);
      await this.persistState();
      return { ...record, current_borrower_name: null };
    });
  }

  async updateEquipment(id, fields) {
    return this.withLock(async () => {
      const idx = this.state.equipment.findIndex(e => e.id === id);
      if (idx === -1) return null;
      const now = new Date().toISOString();
      this.state.equipment[idx] = {
        ...this.state.equipment[idx],
        lototo_code: fields.lototo_code,
        name: fields.name,
        category: fields.category,
        color: fields.color || null,
        storage_location: fields.storage_location,
        notes: fields.notes || null,
        updated_at: now
      };
      await this.persistState();
      const updated = this.state.equipment[idx];
      const borrower = updated.current_borrower_id
        ? this.state.users.find(u => u.id === updated.current_borrower_id)
        : null;
      return { ...updated, current_borrower_name: borrower ? borrower.name : null };
    });
  }

  async deleteEquipment(id) {
    return this.withLock(async () => {
      const idx = this.state.equipment.findIndex(e => e.id === id);
      if (idx === -1) return null;
      const [removed] = this.state.equipment.splice(idx, 1);
      await this.persistState();
      return { ...removed, current_borrower_name: null };
    });
  }

  async listWorkAreas() {
    await this.ensureLoaded();
    return [...this.state.workAreas]
      .sort((a, b) => `${a.main_area}|${a.sub_group}|${a.name}`.localeCompare(`${b.main_area}|${b.sub_group}|${b.name}`, 'th'))
      .map(w => ({ ...w }));
  }

  async findWorkAreaById(id) {
    await this.ensureLoaded();
    const found = this.state.workAreas.find(w => w.id === id);
    return found ? { ...found } : null;
  }

  async findWorkAreaByGroupAndName(subGroup, name) {
    await this.ensureLoaded();
    const target = String(name || '').toLowerCase();
    const found = this.state.workAreas.find(
      w => w.sub_group === subGroup && String(w.name || '').toLowerCase() === target
    );
    return found ? { ...found } : null;
  }

  async createWorkArea(areaObj) {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const record = {
        id: areaObj.id,
        main_area: areaObj.main_area,
        sub_group: areaObj.sub_group,
        name: areaObj.name,
        description: areaObj.description || null,
        created_by: areaObj.created_by || null,
        created_by_name: areaObj.created_by_name || null,
        created_at: now,
        updated_at: now
      };
      this.state.workAreas.push(record);
      await this.persistState();
      return { ...record };
    });
  }

  async deleteWorkArea(id) {
    return this.withLock(async () => {
      const idx = this.state.workAreas.findIndex(w => w.id === id);
      if (idx === -1) return null;
      const [removed] = this.state.workAreas.splice(idx, 1);
      await this.persistState();
      return { ...removed };
    });
  }

  async listPositions() {
    await this.ensureLoaded();
    return this.state.positions.map(p => ({ ...p }));
  }

  async findPositionById(id) {
    await this.ensureLoaded();
    const found = this.state.positions.find(p => p.id === id);
    return found ? { ...found } : null;
  }

  async findPositionByName(name) {
    await this.ensureLoaded();
    const target = String(name || '').toLowerCase();
    const found = this.state.positions.find(p => String(p.name || '').toLowerCase() === target);
    return found ? { ...found } : null;
  }

  async createPosition(posObj) {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const record = {
        id: posObj.id,
        name: posObj.name,
        created_by: posObj.created_by || null,
        created_by_name: posObj.created_by_name || null,
        created_at: now,
        updated_at: now
      };
      this.state.positions.push(record);
      await this.persistState();
      return { ...record };
    });
  }

  async updatePosition(id, name) {
    return this.withLock(async () => {
      const idx = this.state.positions.findIndex(p => p.id === id);
      if (idx === -1) return null;
      this.state.positions[idx] = {
        ...this.state.positions[idx],
        name,
        updated_at: new Date().toISOString()
      };
      await this.persistState();
      return { ...this.state.positions[idx] };
    });
  }

  async deletePosition(id) {
    return this.withLock(async () => {
      const idx = this.state.positions.findIndex(p => p.id === id);
      if (idx === -1) return null;
      const [removed] = this.state.positions.splice(idx, 1);
      await this.persistState();
      return { ...removed };
    });
  }

  async listResponsibleAreas() {
    await this.ensureLoaded();
    return this.state.responsibleAreas.map(a => ({ ...a }));
  }

  async findResponsibleAreaById(id) {
    await this.ensureLoaded();
    const found = this.state.responsibleAreas.find(a => a.id === id);
    return found ? { ...found } : null;
  }

  async findResponsibleAreaByName(name) {
    await this.ensureLoaded();
    const target = String(name || '').toLowerCase();
    const found = this.state.responsibleAreas.find(a => String(a.name || '').toLowerCase() === target);
    return found ? { ...found } : null;
  }

  async createResponsibleArea(areaObj) {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const record = {
        id: areaObj.id,
        name: areaObj.name,
        main_area: areaObj.main_area,
        sub_group: areaObj.sub_group,
        created_by: areaObj.created_by || null,
        created_by_name: areaObj.created_by_name || null,
        created_at: now,
        updated_at: now
      };
      this.state.responsibleAreas.push(record);
      await this.persistState();
      return { ...record };
    });
  }

  async deleteResponsibleArea(id) {
    return this.withLock(async () => {
      const idx = this.state.responsibleAreas.findIndex(a => a.id === id);
      if (idx === -1) return null;
      const [removed] = this.state.responsibleAreas.splice(idx, 1);
      await this.persistState();
      return { ...removed };
    });
  }

  async listChecklistItems() {
    await this.ensureLoaded();
    return [...this.state.checklistItems]
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0))
      .map(i => ({ ...i }));
  }

  async findChecklistItemById(id) {
    await this.ensureLoaded();
    const found = this.state.checklistItems.find(i => i.id === id);
    return found ? { ...found } : null;
  }

  async createChecklistItem(itemObj) {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const maxOrder = this.state.checklistItems.reduce((m, i) => Math.max(m, Number(i.sort_order || 0)), 0);
      const record = {
        id: itemObj.id,
        label: itemObj.label,
        sort_order: itemObj.sort_order !== undefined && itemObj.sort_order !== null ? Number(itemObj.sort_order) : maxOrder + 1,
        created_by: itemObj.created_by || null,
        created_by_name: itemObj.created_by_name || null,
        created_at: now,
        updated_at: now
      };
      this.state.checklistItems.push(record);
      await this.persistState();
      return { ...record };
    });
  }

  async updateChecklistItem(id, label) {
    return this.withLock(async () => {
      const idx = this.state.checklistItems.findIndex(i => i.id === id);
      if (idx === -1) return null;
      this.state.checklistItems[idx] = {
        ...this.state.checklistItems[idx],
        label,
        updated_at: new Date().toISOString()
      };
      await this.persistState();
      return { ...this.state.checklistItems[idx] };
    });
  }

  async deleteChecklistItem(id) {
    return this.withLock(async () => {
      const idx = this.state.checklistItems.findIndex(i => i.id === id);
      if (idx === -1) return null;
      const [removed] = this.state.checklistItems.splice(idx, 1);
      await this.persistState();
      return { ...removed };
    });
  }

  async listMachines() {
    await this.ensureLoaded();
    return [...this.state.machines]
      .sort((a, b) => {
        const keyA = `${a.work_area_main}|${a.work_area_group}|${a.work_area_sub}`;
        const keyB = `${b.work_area_main}|${b.work_area_group}|${b.work_area_sub}`;
        const cmp = keyA.localeCompare(keyB, 'th', { numeric: true });
        if (cmp !== 0) return cmp;
        const ord = Number(a.sort_order || 0) - Number(b.sort_order || 0);
        if (ord !== 0) return ord;
        return String(a.name || '').localeCompare(String(b.name || ''), 'th');
      })
      .map(m => deepClone(m));
  }

  async findMachineById(id) {
    await this.ensureLoaded();
    const found = this.state.machines.find(m => m.id === id);
    return found ? deepClone(found) : null;
  }

  async findMachineByAreaAndName(workAreaGroup, workAreaSub, name) {
    await this.ensureLoaded();
    const targetSub = String(workAreaSub || '').trim().toLowerCase();
    const targetName = String(name || '').trim().toLowerCase();
    const found = this.state.machines.find(
      m =>
        m.work_area_group === workAreaGroup &&
        String(m.work_area_sub || '').trim().toLowerCase() === targetSub &&
        String(m.name || '').trim().toLowerCase() === targetName
    );
    return found ? deepClone(found) : null;
  }

  async createMachineWithMappings(machineObj, mappings = []) {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const sameArea = this.state.machines.filter(
        m => m.work_area_group === machineObj.work_area_group && m.work_area_sub === machineObj.work_area_sub
      );
      const maxOrder = sameArea.reduce((max, m) => Math.max(max, Number(m.sort_order || 0)), 0);
      const label = [machineObj.work_area_main, machineObj.work_area_group, machineObj.work_area_sub].filter(Boolean).join(' / ');
      const record = {
        id: machineObj.id,
        name: machineObj.name,
        work_area_id: machineObj.work_area_id || null,
        work_area_main: machineObj.work_area_main,
        work_area_group: machineObj.work_area_group,
        work_area_sub: machineObj.work_area_sub,
        work_area_label: label || null,
        description: machineObj.description || null,
        sort_order: machineObj.sort_order !== undefined && machineObj.sort_order !== null ? Number(machineObj.sort_order) : maxOrder + 1,
        position_mappings: mappings.map((m, i) => ({
          id: m.id,
          machine_id: machineObj.id,
          position_name: m.position_name,
          electric_keys: [...(m.electric_keys || [])],
          pneumatic_keys: [...(m.pneumatic_keys || [])],
          accessories: [...(m.accessories || [])],
          sort_order: m.sort_order !== undefined ? Number(m.sort_order) : i + 1,
          created_at: now,
          updated_at: now
        })),
        created_by: machineObj.created_by || null,
        created_by_name: machineObj.created_by_name || null,
        created_at: now,
        updated_at: now
      };
      this.state.machines.push(record);
      await this.persistState();
      return deepClone(record);
    });
  }

  async updateMachineWithMappings(id, machineObj, mappings = []) {
    return this.withLock(async () => {
      const idx = this.state.machines.findIndex(m => m.id === id);
      if (idx === -1) return null;
      const now = new Date().toISOString();
      const label = [machineObj.work_area_main, machineObj.work_area_group, machineObj.work_area_sub].filter(Boolean).join(' / ');
      this.state.machines[idx] = {
        ...this.state.machines[idx],
        name: machineObj.name,
        work_area_id: machineObj.work_area_id || null,
        work_area_main: machineObj.work_area_main,
        work_area_group: machineObj.work_area_group,
        work_area_sub: machineObj.work_area_sub,
        work_area_label: label || null,
        description: machineObj.description || null,
        position_mappings: mappings.map((m, i) => ({
          id: m.id,
          machine_id: id,
          position_name: m.position_name,
          electric_keys: [...(m.electric_keys || [])],
          pneumatic_keys: [...(m.pneumatic_keys || [])],
          accessories: [...(m.accessories || [])],
          sort_order: m.sort_order !== undefined ? Number(m.sort_order) : i + 1,
          created_at: now,
          updated_at: now
        })),
        updated_at: now
      };
      await this.persistState();
      return deepClone(this.state.machines[idx]);
    });
  }

  async deleteMachine(id) {
    return this.withLock(async () => {
      const idx = this.state.machines.findIndex(m => m.id === id);
      if (idx === -1) return null;
      const [removed] = this.state.machines.splice(idx, 1);
      await this.persistState();
      return deepClone(removed);
    });
  }

  async deleteRequestWithTransaction(id) {
    return this.withLock(async () => {
      const idx = this.state.requests.findIndex(r => r.id === id);
      if (idx === -1) return null;
      const [removed] = this.state.requests.splice(idx, 1);
      const now = new Date().toISOString();
      for (const eq of this.state.equipment) {
        if (eq.current_request_id === id) {
          eq.equipment_status = 'AVAILABLE';
          eq.current_borrower_id = null;
          eq.current_request_id = null;
          eq.updated_at = now;
        }
      }
      this.state.history = this.state.history.filter(h => h.request_id !== id);
      await this.persistState();
      return deepClone(removed);
    });
  }

  async listRequests() {
    await this.ensureLoaded();
    return [...this.state.requests]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .map(r => deepClone(r));
  }

  async findRequestById(id) {
    await this.ensureLoaded();
    const found = this.state.requests.find(r => r.id === id);
    return found ? deepClone(found) : null;
  }

  async getRequestHistory(requestId) {
    await this.ensureLoaded();
    return this.state.history
      .filter(h => h.request_id === requestId)
      .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0))
      .map(h => ({ ...h }));
  }

  async createRequestWithTransaction(reqObj, historyEntries = []) {
    return this.withLock(async () => {
      const codeList = Array.isArray(reqObj.lototo_code_list) && reqObj.lototo_code_list.length > 0
        ? reqObj.lototo_code_list
        : [reqObj.lototo_code];

      const matchedEqs = [];
      for (const codeItem of codeList) {
        const target = String(codeItem || '').trim().toUpperCase();
        const eq = this.state.equipment.find(
          e => String(e.lototo_code || '').trim().toUpperCase() === target && e.equipment_status === 'AVAILABLE'
        );
        if (!eq) {
          const err = new Error(`อุปกรณ์ LOTOTO (${codeItem}) ไม่พร้อมใช้งานหรือไม่พบในคลัง`);
          err.statusCode = 409;
          throw err;
        }
        matchedEqs.push(eq);
      }

      const now = new Date().toISOString();
      const targetEqStatus = reqObj.approval_status === 'APPROVED' ? 'LOCKED' : 'BORROWED';
      for (const eq of matchedEqs) {
        eq.equipment_status = targetEqStatus;
        eq.current_borrower_id = reqObj.requester_id;
        eq.current_request_id = reqObj.id;
        eq.updated_at = now;
      }

      const record = {
        id: reqObj.id,
        request_number: reqObj.request_number,
        requester_id: reqObj.requester_id,
        name: reqObj.name,
        position: reqObj.position,
        responsible_area: reqObj.responsible_area,
        lototo_code: reqObj.lototo_code,
        equipment_name: reqObj.equipment_name,
        target_machine_tag: reqObj.target_machine_tag,
        machine_id: reqObj.machine_id || null,
        machine_position: reqObj.machine_position || null,
        lototo_codes: Array.isArray(reqObj.lototo_codes) ? deepClone(reqObj.lototo_codes) : [],
        accessories: reqObj.accessories || null,
        work_area_id: reqObj.work_area_id || null,
        work_area_main: reqObj.work_area_main || null,
        work_area_group: reqObj.work_area_group || null,
        work_area_sub: reqObj.work_area_sub || null,
        work_area_label: reqObj.work_area_label || null,
        work_description: reqObj.work_description,
        energy_types: Array.isArray(reqObj.energy_types) ? [...reqObj.energy_types] : [],
        start_time: new Date(reqObj.start_time).toISOString(),
        expected_end_time: new Date(reqObj.expected_end_time).toISOString(),
        estimated_duration_hours: Number(reqObj.estimated_duration_hours || 0),
        risk_score: Number(reqObj.risk_score || 0),
        risk_level: reqObj.risk_level || 'LOW',
        isolation_photo_url: reqObj.isolation_photo_url || null,
        azure_blob_container: reqObj.azure_blob_container || null,
        azure_blob_blobname: reqObj.azure_blob_blobname || null,
        borrower_signature: reqObj.borrower_signature || null,
        borrower_signed_at: reqObj.borrower_signed_at ? new Date(reqObj.borrower_signed_at).toISOString() : null,
        approval_status: reqObj.approval_status,
        approver_id: reqObj.approver_id || null,
        approver_name: reqObj.approver_name || null,
        approver_comment: reqObj.approver_comment || null,
        lender_signature: reqObj.lender_signature || null,
        lender_signed_at: reqObj.lender_signed_at ? new Date(reqObj.lender_signed_at).toISOString() : null,
        approved_at: reqObj.approved_at ? new Date(reqObj.approved_at).toISOString() : null,
        return_signature: null,
        return_receiver_id: null,
        return_receiver_name: null,
        actual_return_time: null,
        actual_duration_hours: null,
        return_photo_url: null,
        return_azure_blob_container: null,
        return_azure_blob_blobname: null,
        borrow_checklist: null,
        return_checklist: null,
        created_at: now,
        updated_at: now
      };

      this.state.requests.push(record);
      for (const entry of historyEntries) {
        this.state.history.push({
          id: entry.id,
          request_id: reqObj.id,
          actor_id: entry.actor_id,
          actor_name: entry.actor_name,
          action: entry.action,
          comment: entry.comment || null,
          timestamp: entry.timestamp ? new Date(entry.timestamp).toISOString() : now
        });
      }

      await this.persistState();
      return deepClone(record);
    });
  }

  async executeRequestActionWithTransaction({
    requestId,
    action,
    actorId,
    actorName,
    comment,
    lenderSignature,
    returnSignature,
    borrowChecklist,
    returnChecklist,
    actualReturnTime,
    actualDurationHours,
    returnPhotoUrl,
    returnAzureBlobContainer,
    returnAzureBlobName
  }) {
    return this.withLock(async () => {
      const req = this.state.requests.find(r => r.id === requestId);
      if (!req) {
        const err = new Error('ไม่พบคำขอที่ระบุ');
        err.statusCode = 404;
        throw err;
      }

      const act = String(action || '').toUpperCase();
      const now = new Date().toISOString();

      if ((act === 'APPROVE' || act === 'REJECT') && req.approval_status !== 'PENDING') {
        const err = new Error('สามารถอนุมัติหรือปฏิเสธได้เฉพาะคำขอที่อยู่ในสถานะรออนุมัติ (PENDING) เท่านั้น');
        err.statusCode = 409;
        throw err;
      }
      if (act === 'RETURN' && req.approval_status !== 'APPROVED') {
        const err = new Error('สามารถตรวจรับคืนได้เฉพาะคำขอที่ได้รับอนุมัติแล้ว (APPROVED) เท่านั้น');
        err.statusCode = 409;
        throw err;
      }

      const linkedEqs = this.state.equipment.filter(
        e => e.current_request_id === requestId || (e.current_request_id === null && e.lototo_code === req.lototo_code)
      );

      if (act === 'APPROVE') {
        req.approval_status = 'APPROVED';
        req.approver_id = actorId;
        req.approver_name = actorName;
        req.approver_comment = comment || null;
        req.lender_signature = lenderSignature || null;
        if (lenderSignature) req.lender_signed_at = now;
        req.approved_at = now;
        if (Array.isArray(borrowChecklist)) req.borrow_checklist = deepClone(borrowChecklist);
        for (const eq of linkedEqs) {
          eq.equipment_status = 'LOCKED';
          eq.updated_at = now;
        }
      } else if (act === 'REJECT') {
        req.approval_status = 'REJECTED';
        req.approver_id = actorId;
        req.approver_name = actorName;
        req.approver_comment = comment || null;
        if (lenderSignature) {
          req.lender_signature = lenderSignature;
          req.lender_signed_at = now;
        }
        if (Array.isArray(borrowChecklist)) req.borrow_checklist = deepClone(borrowChecklist);
        for (const eq of linkedEqs) {
          eq.equipment_status = 'AVAILABLE';
          eq.current_borrower_id = null;
          eq.current_request_id = null;
          eq.updated_at = now;
        }
      } else if (act === 'RETURN') {
        const effectiveReturnDate = actualReturnTime ? new Date(actualReturnTime) : new Date();
        const computedDurationHours = actualDurationHours !== undefined && actualDurationHours !== null
          ? Number(actualDurationHours)
          : Number(
              Math.max(0, (effectiveReturnDate.getTime() - new Date(req.start_time).getTime()) / (1000 * 60 * 60)).toFixed(2)
            );
        req.approval_status = 'RETURNED';
        req.return_signature = returnSignature || null;
        req.return_receiver_id = actorId;
        req.return_receiver_name = actorName;
        req.actual_return_time = effectiveReturnDate.toISOString();
        req.actual_duration_hours = computedDurationHours;
        req.estimated_duration_hours = computedDurationHours;
        if (Array.isArray(returnChecklist)) req.return_checklist = deepClone(returnChecklist);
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

      const historyActionMap = {
        APPROVE: 'APPROVED',
        REJECT: 'REJECTED',
        RETURN: 'RETURNED'
      };
      this.state.history.push({
        id: `HIST-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        request_id: requestId,
        actor_id: actorId,
        actor_name: actorName,
        action: historyActionMap[act],
        comment: comment || null,
        timestamp: now
      });

      await this.persistState();
      return deepClone(req);
    });
  }
}

module.exports = { LocalDatabaseService };
