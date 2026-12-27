/**
 * Shared Seed Data for PD1 Pack (Line Ice, Line 1 through Line 10)
 *
 * Used by both LocalDatabaseService (Azure Free Plan) and DatabaseService (Azure SQL)
 * so both storage backends stay 100% identical with a single source of truth.
 */

function extractSeedBaseKeyCode(rawLabel) {
  return String(rawLabel || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .replace(/^([A-Z])\s*(\d+)$/, '$1 $2');
}

function extractSeedKeyNote(rawLabel) {
  const text = String(rawLabel || '');
  const openIdx = text.indexOf('(');
  const closeIdx = text.lastIndexOf(')');
  if (openIdx >= 0 && closeIdx > openIdx + 1) {
    return text.slice(openIdx + 1, closeIdx).trim();
  }
  return '';
}

function normalizeSeedCodeCompact(val) {
  return String(val || '').replace(/\s+/g, '').trim().toUpperCase();
}

function normalizeSeedAreaCompact(val) {
  return String(val || '').replace(/[\s_-]+/g, '').trim().toUpperCase();
}

function buildSharedMappings(idPrefix, electricKeys = [], pneumaticKeys = [], accessories = []) {
  return [
    {
      id: `${idPrefix}-M`,
      position_name: 'ช่างซ่อมบำรุง',
      electric_keys: [...electricKeys],
      pneumatic_keys: [...pneumaticKeys],
      accessories: [...accessories],
      sort_order: 1
    },
    {
      id: `${idPrefix}-O`,
      position_name: 'พนักงานคุมเครื่อง',
      electric_keys: [...electricKeys],
      pneumatic_keys: [...pneumaticKeys],
      accessories: [...accessories],
      sort_order: 2
    }
  ];
}

function buildDualMappings(idPrefix, maintElectric, maintPneumatic, opElectric, opPneumatic, maintAcc = [], opAcc = []) {
  return [
    {
      id: `${idPrefix}-M`,
      position_name: 'ช่างซ่อมบำรุง',
      electric_keys: [...maintElectric],
      pneumatic_keys: [...maintPneumatic],
      accessories: [...maintAcc],
      sort_order: 1
    },
    {
      id: `${idPrefix}-O`,
      position_name: 'พนักงานคุมเครื่อง',
      electric_keys: [...opElectric],
      pneumatic_keys: [...opPneumatic],
      accessories: [...opAcc],
      sort_order: 2
    }
  ];
}

function makeBucketConveyorMachine(lineNum) {
  return {
    id: `MCH-LINE${lineNum}-1`,
    name: 'Bucket Conveyor',
    description: `Bucket Conveyor - Line ${lineNum}`,
    sort_order: 1,
    position_mappings: buildDualMappings(
      `MPM-LINE${lineNum}-1`,
      ['E 84', 'E 90', 'E 118', 'E 117', 'E 154', 'E 155', 'E 156', 'E 157'],
      [],
      ['E 154', 'E 155', 'E 156', 'E 157'],
      []
    )
  };
}

function deriveSeedKeysFromMachines(keyPrefix, storageLocation, areaLabel, machines) {
  const seen = new Map();

  for (const machine of machines) {
    for (const pm of machine.position_mappings || []) {
      for (const label of pm.electric_keys || []) {
        const code = extractSeedBaseKeyCode(label);
        if (!code) continue;
        const compact = normalizeSeedCodeCompact(code);
        const note = extractSeedKeyNote(label);
        if (!seen.has(compact)) {
          seen.set(compact, {
            id: `EQ-${keyPrefix}-${compact}`,
            lototo_code: code,
            name: note ? `กุญแจไฟฟ้า ${code} (สีฟ้า - ${note})` : `กุญแจไฟฟ้า ${code} (สีฟ้า)`,
            category: 'กุญแจไฟฟ้า',
            color: 'สีฟ้า',
            storage_location: storageLocation,
            notes: note ? `${areaLabel} - ${note}` : `${areaLabel} - ${machine.name}`
          });
        }
      }
      for (const label of pm.pneumatic_keys || []) {
        const code = extractSeedBaseKeyCode(label);
        if (!code) continue;
        const compact = normalizeSeedCodeCompact(code);
        const note = extractSeedKeyNote(label);
        if (!seen.has(compact)) {
          seen.set(compact, {
            id: `EQ-${keyPrefix}-${compact}`,
            lototo_code: code,
            name: note ? `กุญแจลม ${code} (สีเหลือง - ${note})` : `กุญแจลม ${code} (สีเหลือง)`,
            category: 'กุญแจลม',
            color: 'สีเหลือง',
            storage_location: storageLocation,
            notes: note ? `${areaLabel} - ${note}` : `${areaLabel} - ${machine.name}`
          });
        }
      }
    }
  }

  return Array.from(seen.values());
}

const LINE_ICE_EXTRA_MACHINES = [
  {
    id: 'MCH-LINEICE-5',
    name: 'Ice Coffee Machine',
    description: 'เครื่อง Ice Coffee Machine - Line Ice',
    sort_order: 5,
    position_mappings: buildSharedMappings('MPM-LINEICE-5', ['E 144', 'E 146', 'E 147'], [])
  },
  {
    id: 'MCH-LINEICE-6',
    name: 'Main Control Ice Coffee',
    description: 'Main Control Ice Coffee - Line Ice',
    sort_order: 6,
    position_mappings: buildSharedMappings('MPM-LINEICE-6', [], ['V 37', 'V 71', 'V 73'])
  },
  {
    id: 'MCH-LINEICE-7',
    name: 'Vacuum Pump',
    description: 'Vacuum Pump - Line Ice',
    sort_order: 7,
    position_mappings: buildSharedMappings('MPM-LINEICE-7', ['E 145'], [])
  },
  {
    id: 'MCH-LINEICE-8',
    name: 'Main Control Ice Coffee (Packing)',
    description: 'Main Control Ice Coffee (Packing) - Line Ice',
    sort_order: 8,
    position_mappings: buildSharedMappings('MPM-LINEICE-8', ['E 144'], [])
  }
];

const LINE_2_MACHINES = [
  makeBucketConveyorMachine(2),
  {
    id: 'MCH-LINE2-2',
    name: 'Doody Line 2',
    description: 'เครื่อง Doody Line 2',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE2-2', ['E 321', 'E 303', 'E 304'], ['V 39', 'V 103'], ['E 303', 'E 304'], ['V 103'])
  },
  {
    id: 'MCH-LINE2-3',
    name: 'Vertical Lift Line 2',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 2',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE2-3', ['E 207 (Main Power)', 'E 200', 'E 201', 'E 202'], [], ['E 200', 'E 201', 'E 202'], [])
  },
  {
    id: 'MCH-LINE2-4',
    name: 'Line 2 Topack',
    description: 'เครื่องบรรจุ Topack Line 2',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE2-4', ['E 83', 'E 53'], ['V 66', 'V 45'], ['E 53'], ['V 45'])
  },
  {
    id: 'MCH-LINE2-5',
    name: 'Overhead Conveyor Line 2',
    description: 'สายพานลำเลียงด้านบน Line 2',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE2-5', ['E 294 (Main Conveyor Line 2)', 'E 285'], [], ['E 285'], [])
  },
  {
    id: 'MCH-LINE2-6',
    name: 'Case Sealer Line 2',
    description: 'เครื่องปิดกล่อง Line 2',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE2-6', ['E 207 (Main Power)', 'E 206'], [], ['E 206'], [])
  },
  {
    id: 'MCH-LINE2-7',
    name: 'Weight checker Line 2',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 2',
    sort_order: 7,
    position_mappings: buildDualMappings('MPM-LINE2-7', ['E 207 (Main Power)', 'E 274', 'E 204'], [], ['E 274', 'E 204'], [])
  },
  {
    id: 'MCH-LINE2-8',
    name: 'Hayssen Line 2',
    description: 'เครื่องบรรจุ Hayssen Line 2',
    sort_order: 8,
    position_mappings: buildDualMappings('MPM-LINE2-8', ['E 85', 'E 50', 'E 51'], ['V 66'], ['E 50', 'E 51'], ['V 66'])
  }
];

const LINE_3_MACHINES = [
  makeBucketConveyorMachine(3),
  {
    id: 'MCH-LINE3-2',
    name: 'Doody Line 3',
    description: 'เครื่อง Doody Line 3',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE3-2', ['E 321', 'E 305', 'E 306'], ['V 52', 'V 104'], ['E 305', 'E 306'], ['V 104'])
  },
  {
    id: 'MCH-LINE3-3',
    name: 'Vertical Lift Line 3',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 3',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE3-3', ['E 215 (Main Power)', 'E 208', 'E 209', 'E 210'], [], ['E 208', 'E 209', 'E 210'], [])
  },
  {
    id: 'MCH-LINE3-4',
    name: 'Line 3 Topack',
    description: 'เครื่องบรรจุ Topack Line 3',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE3-4', ['E 87', 'E 56'], ['V 52', 'V 48'], ['E 56'], ['V 48'])
  },
  {
    id: 'MCH-LINE3-5',
    name: 'Overhead Conveyor Line 3',
    description: 'สายพานลำเลียงด้านบน Line 3',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE3-5', ['E 294 (Main Conveyor Line 3)', 'E 286'], [], ['E 286'], [])
  },
  {
    id: 'MCH-LINE3-6',
    name: 'Case Sealer Line 3',
    description: 'เครื่องปิดกล่อง Line 3',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE3-6', ['E 215 (Main Power)', 'E 214'], [], ['E 214'], [])
  },
  {
    id: 'MCH-LINE3-7',
    name: 'Weight checker Line 3',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 3',
    sort_order: 7,
    position_mappings: buildDualMappings('MPM-LINE3-7', ['E 215 (Main Power)', 'E 275', 'E 212'], [], ['E 275', 'E 212'], [])
  },
  {
    id: 'MCH-LINE3-8',
    name: 'Hayssen Line 3',
    description: 'เครื่องบรรจุ Hayssen Line 3',
    sort_order: 8,
    position_mappings: buildDualMappings('MPM-LINE3-8', ['E 120', 'E 54', 'E 55'], ['V 52'], ['E 54', 'E 55'], ['V 52'])
  }
];

const LINE_4_MACHINES = [
  makeBucketConveyorMachine(4),
  {
    id: 'MCH-LINE4-2',
    name: 'Doody Line 4',
    description: 'เครื่อง Doody Line 4',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE4-2', ['E 321', 'E 307', 'E 308'], ['V 68', 'V 105'], ['E 307', 'E 308'], ['V 105'])
  },
  {
    id: 'MCH-LINE4-3',
    name: 'Vertical Lift Line 4',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 4',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE4-3', ['E 223 (Main Power)', 'E 216', 'E 217', 'E 218'], [], ['E 216', 'E 217', 'E 218'], [])
  },
  {
    id: 'MCH-LINE4-4',
    name: 'Line 4 Topack',
    description: 'เครื่องบรรจุ Topack Line 4',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE4-4', ['E 89', 'E 60'], ['V 68', 'V 53'], ['E 60'], ['V 53'])
  },
  {
    id: 'MCH-LINE4-5',
    name: 'Overhead Conveyor Line 4',
    description: 'สายพานลำเลียงด้านบน Line 4',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE4-5', ['E 294 (Main Conveyor Line 4)', 'E 287'], [], ['E 287'], [])
  },
  {
    id: 'MCH-LINE4-6',
    name: 'Case Sealer Line 4',
    description: 'เครื่องปิดกล่อง Line 4',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE4-6', ['E 223 (Main Power)', 'E 222'], [], ['E 222'], [])
  },
  {
    id: 'MCH-LINE4-7',
    name: 'Weight checker Line 4',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 4',
    sort_order: 7,
    position_mappings: buildDualMappings('MPM-LINE4-7', ['E 223 (Main Power)', 'E 276', 'E 220'], [], ['E 276', 'E 220'], [])
  },
  {
    id: 'MCH-LINE4-8',
    name: 'Hayssen Line 4',
    description: 'เครื่องบรรจุ Hayssen Line 4',
    sort_order: 8,
    position_mappings: buildDualMappings('MPM-LINE4-8', ['E 119', 'E 58', 'E 59'], ['V 68'], ['E 58', 'E 59'], ['V 68'])
  }
];

const LINE_5_MACHINES = [
  makeBucketConveyorMachine(5),
  {
    id: 'MCH-LINE5-2',
    name: 'Doody Line 5',
    description: 'เครื่อง Doody Line 5',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE5-2', ['E 321', 'E 309', 'E 310'], ['V 68', 'V 106'], ['E 309', 'E 310'], ['V 106'])
  },
  {
    id: 'MCH-LINE5-3',
    name: 'Vertical Lift Line 5',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 5',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE5-3', ['E 231 (Main Power)', 'E 224', 'E 225', 'E 226'], [], ['E 224', 'E 225', 'E 226'], [])
  },
  {
    id: 'MCH-LINE5-4',
    name: 'Line 5 Topack',
    description: 'เครื่องบรรจุ Topack Line 5',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE5-4', ['E 88', 'E 61'], ['V 68', 'V 54'], ['E 61'], ['V 54'])
  },
  {
    id: 'MCH-LINE5-5',
    name: 'Overhead Conveyor Line 5',
    description: 'สายพานลำเลียงด้านบน Line 5',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE5-5', ['E 294 (Main Conveyor Line 5)', 'E 288'], [], ['E 288'], [])
  },
  {
    id: 'MCH-LINE5-6',
    name: 'Case Sealer Line 5',
    description: 'เครื่องปิดกล่อง Line 5',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE5-6', ['E 231 (Main Power)', 'E 230'], [], ['E 230'], [])
  },
  {
    id: 'MCH-LINE5-7',
    name: 'Weight checker Line 5',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 5',
    sort_order: 7,
    position_mappings: buildDualMappings('MPM-LINE5-7', ['E 231 (Main Power)', 'E 277', 'E 228'], [], ['E 277', 'E 228'], [])
  },
  {
    id: 'MCH-LINE5-8',
    name: 'Hayssen Line 5',
    description: 'เครื่องบรรจุ Hayssen Line 5',
    sort_order: 8,
    position_mappings: buildDualMappings('MPM-LINE5-8', ['E 45', 'E 62', 'E 63'], ['V 68'], ['E 62', 'E 63'], ['V 68'])
  }
];

const LINE_6_MACHINES = [
  makeBucketConveyorMachine(6),
  {
    id: 'MCH-LINE6-2',
    name: 'Doody Line 6',
    description: 'เครื่อง Doody Line 6',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE6-2', ['E 322', 'E 311', 'E 312'], ['V 57', 'V 107'], ['E 311', 'E 312'], ['V 107'])
  },
  {
    id: 'MCH-LINE6-3',
    name: 'Vertical Lift Line 6',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 6',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE6-3', ['E 239 (Main Power)', 'E 232', 'E 233', 'E 234'], [], ['E 232', 'E 233', 'E 234'], [])
  },
  {
    id: 'MCH-LINE6-4',
    name: 'Line 6 Topack',
    description: 'เครื่องบรรจุ Topack Line 6',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE6-4', ['E 42', 'E 64'], ['V 57', 'V 58'], ['E 64'], ['V 58'])
  },
  {
    id: 'MCH-LINE6-5',
    name: 'Overhead Conveyor Line 6',
    description: 'สายพานลำเลียงด้านบน Line 6',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE6-5', ['E 294 (Main Conveyor Line 6)', 'E 289'], [], ['E 289'], [])
  },
  {
    id: 'MCH-LINE6-6',
    name: 'Case Sealer Line 6',
    description: 'เครื่องปิดกล่อง Line 6',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE6-6', ['E 239 (Main Power)', 'E 238'], [], ['E 238'], [])
  },
  {
    id: 'MCH-LINE6-7',
    name: 'Weight checker Line 6',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 6',
    sort_order: 7,
    position_mappings: buildDualMappings('MPM-LINE6-7', ['E 239 (Main Power)', 'E 278', 'E 236'], [], ['E 278', 'E 236'], [])
  },
  {
    id: 'MCH-LINE6-8',
    name: 'Wolf Line 6',
    description: 'เครื่องบรรจุ Wolf Line 6',
    sort_order: 8,
    position_mappings: buildDualMappings('MPM-LINE6-8', ['E 11', 'E 12'], ['V 44', 'V 35'], ['E 12'], ['V 35'])
  }
];

const LINE_7_MACHINES = [
  {
    id: 'MCH-LINE7-1',
    name: 'Doody Line 7.1',
    description: 'เครื่อง Doody Line 7.1',
    sort_order: 1,
    position_mappings: buildDualMappings('MPM-LINE7-1', ['E 322', 'E 313', 'E 314'], ['V 65', 'V 108'], ['E 313', 'E 314'], ['V 108'])
  },
  {
    id: 'MCH-LINE7-2',
    name: 'Doody Line 7.2',
    description: 'เครื่อง Doody Line 7.2',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE7-2', ['E 322', 'E 323', 'E 324'], ['V 65', 'V 112'], ['E 323', 'E 324'], ['V 112'])
  },
  {
    id: 'MCH-LINE7-3',
    name: 'Vertical Lift Line 7',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 7',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE7-3', ['E 247 (Main Power)', 'E 240', 'E 241', 'E 242'], [], ['E 240', 'E 241', 'E 242'], [])
  },
  {
    id: 'MCH-LINE7-4',
    name: 'Line 7 Topack',
    description: 'เครื่องบรรจุ Topack Line 7',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE7-4', ['E 44', 'E 66'], ['V 65', 'V 60'], ['E 66'], ['V 60'])
  },
  {
    id: 'MCH-LINE7-5',
    name: 'Overhead Conveyor Line 7',
    description: 'สายพานลำเลียงด้านบน Line 7',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE7-5', ['E 296 (Main Conveyor Line 7)', 'E 290'], [], ['E 290'], [])
  },
  {
    id: 'MCH-LINE7-6',
    name: 'Case Sealer Line 7',
    description: 'เครื่องปิดกล่อง Line 7',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE7-6', ['E 247 (Main Power)', 'E 246'], [], ['E 246'], [])
  },
  {
    id: 'MCH-LINE7-7',
    name: 'Weight checker Line 7',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 7',
    sort_order: 7,
    position_mappings: buildDualMappings('MPM-LINE7-7', ['E 247 (Main Power)', 'E 279', 'E 244'], [], ['E 279', 'E 244'], [])
  },
  {
    id: 'MCH-LINE7-8',
    name: 'Wolf Line 7',
    description: 'เครื่องบรรจุ Wolf Line 7',
    sort_order: 8,
    position_mappings: buildDualMappings('MPM-LINE7-8', ['E 57', 'E 65'], ['V 59', 'V 69', 'V 65'], ['E 65'], ['V 69', 'V 65'])
  }
];

const LINE_8_MACHINES = [
  {
    id: 'MCH-LINE8-1',
    name: 'Doody Line 8',
    description: 'เครื่อง Doody Line 8',
    sort_order: 1,
    position_mappings: buildDualMappings('MPM-LINE8-1', ['E 322', 'E 315', 'E 316'], ['V 61', 'V 109'], ['E 315', 'E 316'], ['V 109'])
  },
  {
    id: 'MCH-LINE8-2',
    name: 'Vertical Lift Line 8',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 8',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE8-2', ['E 255 (Main Power)', 'E 248', 'E 249', 'E 250'], [], ['E 248', 'E 249', 'E 250'], [])
  },
  {
    id: 'MCH-LINE8-3',
    name: 'Line 8 Topack',
    description: 'เครื่องบรรจุ Topack Line 8',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE8-3', ['E 94', 'E 67'], ['V 61', 'V 62'], ['E 67'], ['V 62'])
  },
  {
    id: 'MCH-LINE8-4',
    name: 'Overhead Conveyor Line 8',
    description: 'สายพานลำเลียงด้านบน Line 8',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE8-4', ['E 296 (Main Conveyor Line 8)', 'E 291'], [], ['E 291'], [])
  },
  {
    id: 'MCH-LINE8-5',
    name: 'Case Sealer Line 8',
    description: 'เครื่องปิดกล่อง Line 8',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE8-5', ['E 255 (Main Power)', 'E 254'], [], ['E 254'], [])
  },
  {
    id: 'MCH-LINE8-6',
    name: 'Weight checker Line 8',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 8',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE8-6', ['E 255 (Main Power)', 'E 280', 'E 252'], [], ['E 280', 'E 252'], [])
  }
];

const LINE_9_MACHINES = [
  {
    id: 'MCH-LINE9-1',
    name: 'Doody Line 9',
    description: 'เครื่อง Doody Line 9',
    sort_order: 1,
    position_mappings: buildDualMappings('MPM-LINE9-1', ['E 322', 'E 317', 'E 318'], ['V 61', 'V 110'], ['E 317', 'E 318'], ['V 110'])
  },
  {
    id: 'MCH-LINE9-2',
    name: 'Vertical Lift Line 9',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 9',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE9-2', ['E 263 (Main Power)', 'E 256', 'E 257', 'E 258'], [], ['E 256', 'E 257', 'E 258'], [])
  },
  {
    id: 'MCH-LINE9-3',
    name: 'Line 9 Topack',
    description: 'เครื่องบรรจุ Topack Line 9',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE9-3', ['E 96', 'E 68'], ['V 70', 'V 63'], ['E 68'], ['V 63'])
  },
  {
    id: 'MCH-LINE9-4',
    name: 'Overhead Conveyor Line 9',
    description: 'สายพานลำเลียงด้านบน Line 9',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE9-4', ['E 296 (Main Conveyor Line 9)', 'E 292'], [], ['E 292'], [])
  },
  {
    id: 'MCH-LINE9-5',
    name: 'Case Sealer Line 9',
    description: 'เครื่องปิดกล่อง Line 9',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE9-5', ['E 263 (Main Power)', 'E 262'], [], ['E 262'], [])
  },
  {
    id: 'MCH-LINE9-6',
    name: 'Weight checker Line 9',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 9',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE9-6', ['E 263 (Main Power)', 'E 281', 'E 260'], [], ['E 281', 'E 260'], [])
  }
];

const LINE_10_MACHINES = [
  {
    id: 'MCH-LINE10-1',
    name: 'Doody Line 10',
    description: 'เครื่อง Doody Line 10',
    sort_order: 1,
    position_mappings: buildDualMappings('MPM-LINE10-1', ['E 322', 'E 319', 'E 320'], ['V 70', 'V 111'], ['E 319', 'E 320'], ['V 111'])
  },
  {
    id: 'MCH-LINE10-2',
    name: 'Vertical Lift Line 10',
    description: 'เครื่องลิฟต์ลำเลียงแนวตั้ง Line 10',
    sort_order: 2,
    position_mappings: buildDualMappings('MPM-LINE10-2', ['E 271 (Main Power)', 'E 264', 'E 265', 'E 266'], [], ['E 264', 'E 265', 'E 266'], [])
  },
  {
    id: 'MCH-LINE10-3',
    name: 'Line 10 Topack',
    description: 'เครื่องบรรจุ Topack Line 10',
    sort_order: 3,
    position_mappings: buildDualMappings('MPM-LINE10-3', ['E 95', 'E 69'], ['V 70', 'V 64'], ['E 69'], ['V 64'])
  },
  {
    id: 'MCH-LINE10-4',
    name: 'Overhead Conveyor Line 10',
    description: 'สายพานลำเลียงด้านบน Line 10',
    sort_order: 4,
    position_mappings: buildDualMappings('MPM-LINE10-4', ['E 296 (Main Conveyor Line 10)', 'E 293'], [], ['E 293'], [])
  },
  {
    id: 'MCH-LINE10-5',
    name: 'Case Sealer Line 10',
    description: 'เครื่องปิดกล่อง Line 10',
    sort_order: 5,
    position_mappings: buildDualMappings('MPM-LINE10-5', ['E 271 (Main Power)', 'E 270'], [], ['E 270'], [])
  },
  {
    id: 'MCH-LINE10-6',
    name: 'Weight checker Line 10',
    description: 'เครื่องตรวจสอบน้ำหนัก Line 10',
    sort_order: 6,
    position_mappings: buildDualMappings('MPM-LINE10-6', ['E 271 (Main Power)', 'E 282', 'E 268'], [], ['E 282', 'E 268'], [])
  }
];

const PACK_EXTENSION_SEEDS = [
  {
    migrationKey: '20261227_seed_line_ice_pack_extras',
    subGroup: 'PD1 Pack',
    compactKey: 'LINEICE',
    defaultId: 'WA-DEFAULT-LINE-ICE',
    defaultName: 'LINE ICE',
    areaDesc: 'สายการผลิต Line Ice ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINEICE', 'PD1 Pack / LINE ICE', 'Line Ice', LINE_ICE_EXTRA_MACHINES),
    machines: LINE_ICE_EXTRA_MACHINES,
    labelPatches: [
      {
        machineId: 'MCH-LINEICE-3',
        mappingId: 'MPM-LINEICE-3-M',
        oldElectricKeys: ['E 295 (Main Power)', 'E 283'],
        newElectricKeys: ['E 295 (Main Conveyor Line Ice)', 'E 283']
      }
    ]
  },
  {
    migrationKey: '20261227_update_line_1_pack_labels',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE1',
    defaultId: 'WA-DEFAULT-LINE-1',
    defaultName: 'LINE 1',
    areaDesc: 'สายการผลิต Line 1 ในกลุ่มงาน PD1 Pack',
    keys: [],
    machines: [],
    labelPatches: [
      {
        machineId: 'MCH-LINE1-4',
        mappingId: 'MPM-LINE1-4-M',
        oldElectricKeys: ['E 82 (Main Power)', 'E 49'],
        newElectricKeys: ['E 82', 'E 49']
      },
      {
        machineId: 'MCH-LINE1-5',
        mappingId: 'MPM-LINE1-5-M',
        oldElectricKeys: ['E 294 (Main Power)', 'E 284'],
        newElectricKeys: ['E 294 (Main Conveyor Line 1)', 'E 284']
      }
    ]
  },
  {
    migrationKey: '20261227_seed_line_2_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE2',
    defaultId: 'WA-DEFAULT-LINE-2',
    defaultName: 'LINE 2',
    areaDesc: 'สายการผลิต Line 2 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE2', 'PD1 Pack / LINE 2', 'Line 2', LINE_2_MACHINES),
    machines: LINE_2_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_3_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE3',
    defaultId: 'WA-DEFAULT-LINE-3',
    defaultName: 'LINE 3',
    areaDesc: 'สายการผลิต Line 3 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE3', 'PD1 Pack / LINE 3', 'Line 3', LINE_3_MACHINES),
    machines: LINE_3_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_4_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE4',
    defaultId: 'WA-DEFAULT-LINE-4',
    defaultName: 'LINE 4',
    areaDesc: 'สายการผลิต Line 4 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE4', 'PD1 Pack / LINE 4', 'Line 4', LINE_4_MACHINES),
    machines: LINE_4_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_5_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE5',
    defaultId: 'WA-DEFAULT-LINE-5',
    defaultName: 'LINE 5',
    areaDesc: 'สายการผลิต Line 5 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE5', 'PD1 Pack / LINE 5', 'Line 5', LINE_5_MACHINES),
    machines: LINE_5_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_6_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE6',
    defaultId: 'WA-DEFAULT-LINE-6',
    defaultName: 'LINE 6',
    areaDesc: 'สายการผลิต Line 6 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE6', 'PD1 Pack / LINE 6', 'Line 6', LINE_6_MACHINES),
    machines: LINE_6_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_7_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE7',
    defaultId: 'WA-DEFAULT-LINE-7',
    defaultName: 'LINE 7',
    areaDesc: 'สายการผลิต Line 7 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE7', 'PD1 Pack / LINE 7', 'Line 7', LINE_7_MACHINES),
    machines: LINE_7_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_8_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE8',
    defaultId: 'WA-DEFAULT-LINE-8',
    defaultName: 'LINE 8',
    areaDesc: 'สายการผลิต Line 8 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE8', 'PD1 Pack / LINE 8', 'Line 8', LINE_8_MACHINES),
    machines: LINE_8_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_9_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE9',
    defaultId: 'WA-DEFAULT-LINE-9',
    defaultName: 'LINE 9',
    areaDesc: 'สายการผลิต Line 9 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE9', 'PD1 Pack / LINE 9', 'Line 9', LINE_9_MACHINES),
    machines: LINE_9_MACHINES
  },
  {
    migrationKey: '20261227_seed_line_10_machines',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE10',
    defaultId: 'WA-DEFAULT-LINE-10',
    defaultName: 'LINE 10',
    areaDesc: 'สายการผลิต Line 10 ในกลุ่มงาน PD1 Pack',
    keys: deriveSeedKeysFromMachines('LINE10', 'PD1 Pack / LINE 10', 'Line 10', LINE_10_MACHINES),
    machines: LINE_10_MACHINES
  },
  {
    migrationKey: '20261227_fix_line7_line10_key_codes',
    subGroup: 'PD1 Pack',
    compactKey: 'LINE10',
    defaultId: 'WA-DEFAULT-LINE-10',
    defaultName: 'LINE 10',
    areaDesc: 'สายการผลิต Line 10 ในกลุ่มงาน PD1 Pack',
    keys: [],
    machines: [],
    labelPatches: [
      {
        machineId: 'MCH-LINE7-3',
        mappingId: 'MPM-LINE7-3-M',
        oldElectricKeys: ['E 247 (Main Power)', 'E 240', 'E 241', 'E 42'],
        newElectricKeys: ['E 247 (Main Power)', 'E 240', 'E 241', 'E 242']
      },
      {
        machineId: 'MCH-LINE10-6',
        mappingId: 'MPM-LINE10-6-M',
        oldElectricKeys: ['E 271 (Main Power)', 'E 282', 'E 68'],
        newElectricKeys: ['E 271 (Main Power)', 'E 282', 'E 268']
      }
    ]
  }
];

module.exports = {
  PACK_EXTENSION_SEEDS,
  extractSeedBaseKeyCode,
  normalizeSeedCodeCompact,
  normalizeSeedAreaCompact
};
