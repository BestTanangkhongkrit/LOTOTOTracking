/**
 * Microsoft Azure SQL Database Repository Layer (mssql / tedious)
 */

const fs = require('fs');
const path = require('path');
const sql = require('mssql');
const bcrypt = require('bcryptjs');
const { PACK_EXTENSION_SEEDS, normalizeSeedCodeCompact } = require('./pack_seed_data');

function parseEnergyTypes(rawValue) {
  if (Array.isArray(rawValue)) return rawValue;
  if (!rawValue) return [];
  const trimmed = String(rawValue).trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch (_) {
      // Fallback to comma-separated parsing
    }
  }
  return trimmed
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

function parseChecklist(rawValue) {
  if (Array.isArray(rawValue)) return rawValue;
  if (!rawValue) return null;
  try {
    const parsed = JSON.parse(String(rawValue));
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

function parseJsonArray(rawValue) {
  if (Array.isArray(rawValue)) return rawValue;
  if (!rawValue) return [];
  try {
    const parsed = JSON.parse(String(rawValue));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function mapUserRow(row, includePasswordHash = false) {
  if (!row) return null;
  const user = {
    id: row.id,
    username: row.username,
    name: row.name,
    position: row.position,
    responsible_area: row.responsible_area,
    role: row.role,
    phone: row.phone || null,
    email: row.email || null,
    status: row.status,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
  if (includePasswordHash) {
    user.password_hash = row.password_hash;
  }
  return user;
}

function mapEquipmentRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    lototo_code: row.lototo_code,
    name: row.name,
    category: row.category,
    color: row.color || null,
    storage_location: row.storage_location,
    equipment_status: row.equipment_status,
    current_borrower_id: row.current_borrower_id || null,
    current_borrower_name: row.current_borrower_name || null,
    current_request_id: row.current_request_id || null,
    image_azure_url: row.image_azure_url || null,
    notes: row.notes || null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

function mapRequestRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    request_number: row.request_number,
    requester_id: row.requester_id,
    name: row.name,
    position: row.position,
    responsible_area: row.responsible_area,
    lototo_code: row.lototo_code,
    equipment_name: row.equipment_name,
    target_machine_tag: row.target_machine_tag,
    machine_id: row.machine_id || null,
    machine_position: row.machine_position || null,
    lototo_codes: parseJsonArray(row.lototo_codes_json),
    accessories: row.accessories || null,
    work_area_id: row.work_area_id || null,
    work_area_main: row.work_area_main || null,
    work_area_group: row.work_area_group || null,
    work_area_sub: row.work_area_sub || null,
    work_area_label: row.work_area_label || null,
    work_description: row.work_description,
    energy_types: parseEnergyTypes(row.energy_types),
    start_time: row.start_time ? new Date(row.start_time).toISOString() : null,
    expected_end_time: row.expected_end_time ? new Date(row.expected_end_time).toISOString() : null,
    estimated_duration_hours: Number(row.estimated_duration_hours || 0),
    risk_score: Number(row.risk_score || 0),
    risk_level: row.risk_level || 'LOW',
    isolation_photo_url: row.isolation_photo_url || null,
    azure_blob_container: row.azure_blob_container || null,
    azure_blob_blobname: row.azure_blob_blobname || null,
    borrower_signature: row.borrower_signature_url || null,
    borrower_signed_at: row.borrower_signed_at ? new Date(row.borrower_signed_at).toISOString() : null,
    approval_status: row.approval_status,
    approver_id: row.approver_id || null,
    approver_name: row.approver_name || null,
    approver_comment: row.approver_comment || null,
    lender_signature: row.approval_signature_url || null,
    lender_signed_at: row.lender_signed_at ? new Date(row.lender_signed_at).toISOString() : null,
    approved_at: row.approved_at ? new Date(row.approved_at).toISOString() : null,
    return_signature: row.return_signature_url || null,
    return_receiver_id: row.return_receiver_id || null,
    return_receiver_name: row.return_receiver_name || null,
    actual_return_time: row.actual_return_time ? new Date(row.actual_return_time).toISOString() : null,
    actual_duration_hours: row.actual_duration_hours !== null && row.actual_duration_hours !== undefined
      ? Number(row.actual_duration_hours)
      : null,
    return_photo_url: row.return_photo_url || null,
    return_azure_blob_container: row.return_azure_blob_container || null,
    return_azure_blob_blobname: row.return_azure_blob_blobname || null,
    borrow_checklist: parseChecklist(row.borrow_checklist),
    return_checklist: parseChecklist(row.return_checklist),
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

function mapWorkAreaRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    main_area: row.main_area,
    sub_group: row.sub_group,
    name: row.name,
    description: row.description || null,
    created_by: row.created_by || null,
    created_by_name: row.created_by_name || null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

function mapPositionRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    created_by: row.created_by || null,
    created_by_name: row.created_by_name || null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

function mapResponsibleAreaRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    main_area: row.main_area || 'PD1',
    sub_group: row.sub_group || 'PD1 Pack',
    created_by: row.created_by || null,
    created_by_name: row.created_by_name || null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

function mapChecklistItemRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    label: row.label,
    sort_order: Number(row.sort_order || 0),
    created_by: row.created_by || null,
    created_by_name: row.created_by_name || null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

function mapMachinePositionRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    machine_id: row.machine_id,
    position_name: row.position_name,
    electric_keys: parseJsonArray(row.electric_keys),
    pneumatic_keys: parseJsonArray(row.pneumatic_keys),
    accessories: parseJsonArray(row.accessories),
    sort_order: Number(row.sort_order || 0),
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

function mapMachineRow(row, mappings = []) {
  if (!row) return null;
  const labelParts = [row.work_area_main, row.work_area_group, row.work_area_sub].filter(Boolean);
  return {
    id: row.id,
    name: row.name,
    work_area_id: row.work_area_id || null,
    work_area_main: row.work_area_main || 'PD1',
    work_area_group: row.work_area_group || 'PD1 Pack',
    work_area_sub: row.work_area_sub || '',
    work_area_label: labelParts.join(' / ') || null,
    description: row.description || null,
    sort_order: Number(row.sort_order || 0),
    position_mappings: Array.isArray(mappings) ? mappings : [],
    created_by: row.created_by || null,
    created_by_name: row.created_by_name || null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

class DatabaseService {
  constructor(sqlConfig) {
    this.sqlConfig = sqlConfig;
    this.pool = null;
    this.connectingPromise = null;
  }

  get isConfigured() {
    return Boolean(this.sqlConfig && this.sqlConfig.server && this.sqlConfig.database && this.sqlConfig.user && this.sqlConfig.password);
  }

  async getPool() {
    if (!this.isConfigured) {
      throw new Error('Azure SQL Database is not configured.');
    }
    if (this.pool && this.pool.connected) {
      return this.pool;
    }
    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    const poolConfig = {
      server: this.sqlConfig.server,
      database: this.sqlConfig.database,
      user: this.sqlConfig.user,
      password: this.sqlConfig.password,
      port: this.sqlConfig.port || 1433,
      options: {
        encrypt: this.sqlConfig.encrypt !== false,
        trustServerCertificate: Boolean(this.sqlConfig.trustServerCertificate),
        enableArithAbort: true
      },
      pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
      },
      connectionTimeout: 15000,
      requestTimeout: 15000
    };

    this.connectingPromise = new sql.ConnectionPool(poolConfig)
      .connect()
      .then((connectedPool) => {
        this.pool = connectedPool;
        this.pool.on('error', (err) => {
          console.error('[Azure SQL] Pool error:', err.message);
          this.pool = null;
        });
        this.connectingPromise = null;
        return connectedPool;
      })
      .catch((err) => {
        this.pool = null;
        this.connectingPromise = null;
        throw err;
      });

    return this.connectingPromise;
  }

  async checkHealth() {
    if (!this.isConfigured) return false;
    try {
      const pool = await this.getPool();
      await pool.request().query('SELECT 1 AS ok');
      return true;
    } catch (err) {
      console.error('[Azure SQL] Health check failed:', err.message);
      return false;
    }
  }

  async ensureSchema() {
    const pool = await this.getPool();
    const schemaPath = path.join(__dirname, 'database', 'schema.sql');
    const ddl = fs.readFileSync(schemaPath, 'utf8');
    await pool.request().batch(ddl);
    await this.seedPackExtensionLines(pool);
  }

  async seedPackExtensionLines(pool) {
    for (const seed of PACK_EXTENSION_SEEDS) {
      const migCheck = await pool
        .request()
        .input('migrationKey', sql.NVarChar(100), seed.migrationKey)
        .query('SELECT 1 AS applied FROM dbo.SchemaMigrations WHERE migration_key = @migrationKey');
      if (migCheck.recordset.length > 0) continue;

      const mainArea = seed.subGroup.startsWith('PD2') ? 'PD2' : 'PD1';
      const areaRes = await pool
        .request()
        .input('subGroup', sql.NVarChar(50), seed.subGroup)
        .input('compactKey', sql.NVarChar(120), seed.compactKey)
        .query(`
          SELECT TOP 1 id, name
          FROM dbo.WorkAreas
          WHERE sub_group = @subGroup
            AND UPPER(REPLACE(REPLACE(REPLACE(LTRIM(RTRIM(name)), N' ', N''), N'-', N''), N'_', N'')) = @compactKey
        `);

      let areaId = areaRes.recordset[0]?.id || null;
      let areaName = areaRes.recordset[0]?.name || seed.defaultName;

      if (!areaId) {
        areaId = seed.defaultId;
        areaName = seed.defaultName;
        await pool
          .request()
          .input('id', sql.NVarChar(50), areaId)
          .input('mainArea', sql.NVarChar(20), mainArea)
          .input('subGroup', sql.NVarChar(50), seed.subGroup)
          .input('name', sql.NVarChar(120), areaName)
          .input('description', sql.NVarChar(255), seed.areaDesc)
          .query(`
            INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
            VALUES (@id, @mainArea, @subGroup, @name, @description, N'System')
          `);
      }

      for (const k of seed.keys || []) {
        const compactCode = normalizeSeedCodeCompact(k.lototo_code);
        const eqCheck = await pool
          .request()
          .input('compactCode', sql.NVarChar(50), compactCode)
          .query(`
            SELECT 1 AS found
            FROM dbo.LototoEquipment
            WHERE UPPER(REPLACE(LTRIM(RTRIM(lototo_code)), N' ', N'')) = @compactCode
          `);
        if (eqCheck.recordset.length === 0) {
          await pool
            .request()
            .input('id', sql.NVarChar(50), k.id)
            .input('lototoCode', sql.NVarChar(50), k.lototo_code)
            .input('name', sql.NVarChar(150), k.name)
            .input('category', sql.NVarChar(50), k.category)
            .input('color', sql.NVarChar(30), k.color)
            .input('storageLocation', sql.NVarChar(100), k.storage_location)
            .input('notes', sql.NVarChar(255), k.notes || null)
            .query(`
              INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
              VALUES (@id, @lototoCode, @name, @category, @color, @storageLocation, N'AVAILABLE', @notes)
            `);
        }
      }

      for (const m of seed.machines || []) {
        const mchCheck = await pool
          .request()
          .input('subGroup', sql.NVarChar(50), seed.subGroup)
          .input('areaSub', sql.NVarChar(120), areaName)
          .input('name', sql.NVarChar(150), m.name)
          .query(`
            SELECT 1 AS found
            FROM dbo.Machines
            WHERE work_area_group = @subGroup
              AND work_area_sub = @areaSub
              AND LOWER(LTRIM(RTRIM(name))) = LOWER(LTRIM(RTRIM(@name)))
          `);
        if (mchCheck.recordset.length === 0) {
          await pool
            .request()
            .input('id', sql.NVarChar(50), m.id)
            .input('name', sql.NVarChar(150), m.name)
            .input('workAreaId', sql.NVarChar(50), areaId)
            .input('mainArea', sql.NVarChar(20), mainArea)
            .input('subGroup', sql.NVarChar(50), seed.subGroup)
            .input('areaSub', sql.NVarChar(120), areaName)
            .input('description', sql.NVarChar(255), m.description || null)
            .input('sortOrder', sql.Int, m.sort_order || 0)
            .query(`
              INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
              VALUES (@id, @name, @workAreaId, @mainArea, @subGroup, @areaSub, @description, @sortOrder, N'System')
            `);

          for (const pm of m.position_mappings || []) {
            await pool
              .request()
              .input('id', sql.NVarChar(50), pm.id)
              .input('machineId', sql.NVarChar(50), m.id)
              .input('positionName', sql.NVarChar(100), pm.position_name)
              .input('electricKeys', sql.NVarChar(sql.MAX), JSON.stringify(pm.electric_keys || []))
              .input('pneumaticKeys', sql.NVarChar(sql.MAX), JSON.stringify(pm.pneumatic_keys || []))
              .input('accessories', sql.NVarChar(500), JSON.stringify(pm.accessories || []))
              .input('sortOrder', sql.Int, pm.sort_order || 0)
              .query(`
                INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
                VALUES (@id, @machineId, @positionName, @electricKeys, @pneumaticKeys, @accessories, @sortOrder)
              `);
          }
        }
      }

      for (const patch of seed.labelPatches || []) {
        await pool
          .request()
          .input('mappingId', sql.NVarChar(50), patch.mappingId)
          .input('machineId', sql.NVarChar(50), patch.machineId)
          .input('oldKeys', sql.NVarChar(sql.MAX), JSON.stringify(patch.oldElectricKeys || []))
          .input('newKeys', sql.NVarChar(sql.MAX), JSON.stringify(patch.newElectricKeys || []))
          .query(`
            UPDATE dbo.MachinePositionMappings
            SET electric_keys = @newKeys, updated_at = SYSUTCDATETIME()
            WHERE id = @mappingId AND machine_id = @machineId AND electric_keys = @oldKeys
          `);
      }

      await pool
        .request()
        .input('migrationKey', sql.NVarChar(100), seed.migrationKey)
        .query('INSERT INTO dbo.SchemaMigrations (migration_key) VALUES (@migrationKey)');
    }
  }

  async bootstrapAdminIfEmpty(bootstrapConfig) {
    if (!bootstrapConfig || !bootstrapConfig.username || !bootstrapConfig.password) {
      return false;
    }
    const count = await this.getUserCount();
    if (count > 0) return false;

    const passwordHash = await bcrypt.hash(bootstrapConfig.password, 12);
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

  async getUserCount() {
    const pool = await this.getPool();
    const res = await pool.request().query('SELECT COUNT(*) AS total FROM dbo.Users');
    return Number(res.recordset[0]?.total || 0);
  }

  async findUserByUsername(username) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('username', sql.NVarChar(50), username)
      .query('SELECT * FROM dbo.Users WHERE LOWER(username) = LOWER(@username)');
    return mapUserRow(res.recordset[0], true);
  }

  async findUserById(id, includePasswordHash = false) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('SELECT * FROM dbo.Users WHERE id = @id');
    return mapUserRow(res.recordset[0], includePasswordHash);
  }

  async listUsers() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT id, username, name, position, responsible_area, role, phone, email, status, created_at, updated_at
        FROM dbo.Users
        ORDER BY created_at DESC
      `);
    return res.recordset.map(r => mapUserRow(r, false));
  }

  async listApprovers() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT id, name, position, responsible_area
        FROM dbo.Users
        WHERE role = 'ADMIN' AND status = 'ACTIVE'
        ORDER BY name ASC
      `);
    return res.recordset;
  }

  async createUser(userObj) {
    const pool = await this.getPool();
    const now = new Date();
    await pool
      .request()
      .input('id', sql.NVarChar(50), userObj.id)
      .input('username', sql.NVarChar(50), userObj.username)
      .input('password_hash', sql.NVarChar(255), userObj.password_hash)
      .input('name', sql.NVarChar(100), userObj.name)
      .input('position', sql.NVarChar(100), userObj.position)
      .input('responsible_area', sql.NVarChar(100), userObj.responsible_area)
      .input('role', sql.NVarChar(20), userObj.role || 'OPERATOR')
      .input('phone', sql.NVarChar(20), userObj.phone || null)
      .input('email', sql.NVarChar(100), userObj.email || null)
      .input('status', sql.NVarChar(20), userObj.status || 'ACTIVE')
      .input('now', sql.DateTime2, now)
      .query(`
        INSERT INTO dbo.Users (
          id, username, password_hash, name, position, responsible_area, role, phone, email, status, created_at, updated_at
        ) VALUES (
          @id, @username, @password_hash, @name, @position, @responsible_area, @role, @phone, @email, @status, @now, @now
        )
      `);
    return this.findUserById(userObj.id, false);
  }

  async updateUser(id, fields) {
    const pool = await this.getPool();
    const now = new Date();
    const req = pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .input('name', sql.NVarChar(100), fields.name)
      .input('position', sql.NVarChar(100), fields.position)
      .input('responsible_area', sql.NVarChar(100), fields.responsible_area)
      .input('role', sql.NVarChar(20), fields.role)
      .input('phone', sql.NVarChar(20), fields.phone || null)
      .input('email', sql.NVarChar(100), fields.email || null)
      .input('status', sql.NVarChar(20), fields.status)
      .input('now', sql.DateTime2, now);

    let setPasswordSql = '';
    if (fields.password_hash) {
      req.input('password_hash', sql.NVarChar(255), fields.password_hash);
      setPasswordSql = ', password_hash = @password_hash';
    }

    const res = await req.query(`
      UPDATE dbo.Users
      SET name = @name,
          position = @position,
          responsible_area = @responsible_area,
          role = @role,
          phone = @phone,
          email = @email,
          status = @status,
          updated_at = @now
          ${setPasswordSql}
      WHERE id = @id
    `);

    if (!res.rowsAffected[0]) return null;
    return this.findUserById(id, false);
  }

  async deleteUserWithTransaction(id) {
    const pool = await this.getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const existingRes = await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query(`
          SELECT id, username, name, position, responsible_area, role, phone, email, status, created_at, updated_at
          FROM dbo.Users
          WHERE id = @id
        `);
      const target = mapUserRow(existingRes.recordset[0], false);
      if (!target) {
        await transaction.rollback();
        return null;
      }

      if (target.role === 'ADMIN') {
        const otherAdminRes = await new sql.Request(transaction)
          .input('id', sql.NVarChar(50), id)
          .query(`
            SELECT COUNT(*) AS total
            FROM dbo.Users
            WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id <> @id
          `);
        if (Number(otherAdminRes.recordset[0]?.total || 0) === 0) {
          const err = new Error('ไม่สามารถลบผู้ดูแลระบบ (Admin) คนสุดท้ายในระบบได้');
          err.statusCode = 400;
          throw err;
        }
      }

      const activeEqRes = await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query(`
          SELECT TOP 1 lototo_code
          FROM dbo.LototoEquipment
          WHERE current_borrower_id = @id
            AND equipment_status IN ('BORROWED', 'LOCKED')
        `);
      if (activeEqRes.recordset[0]) {
        const code = activeEqRes.recordset[0].lototo_code;
        const err = new Error(`ไม่สามารถลบบัญชีนี้ได้ เนื่องจากยังมีอุปกรณ์ LOTOTO (${code}) ที่ยืมค้างอยู่ กรุณารับคืนอุปกรณ์ก่อนลบบัญชี`);
        err.statusCode = 409;
        throw err;
      }

      // Preserve historical LOTOTO records & audit names while releasing user FK references
      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query('UPDATE dbo.LototoEquipment SET current_borrower_id = NULL WHERE current_borrower_id = @id');

      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query('UPDATE dbo.ApprovalRequests SET requester_id = NULL WHERE requester_id = @id');

      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query('UPDATE dbo.ApprovalRequests SET approver_id = NULL WHERE approver_id = @id');

      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query('UPDATE dbo.ApprovalRequests SET return_receiver_id = NULL WHERE return_receiver_id = @id');

      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query('DELETE FROM dbo.Users WHERE id = @id');

      await transaction.commit();
      return target;
    } catch (err) {
      try { await transaction.rollback(); } catch (_) {}
      throw err;
    }
  }

  async listEquipment() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT e.*, u.name AS current_borrower_name
        FROM dbo.LototoEquipment e
        LEFT JOIN dbo.Users u ON e.current_borrower_id = u.id
        ORDER BY e.lototo_code ASC
      `);
    return res.recordset.map(mapEquipmentRow);
  }

  async findEquipmentById(id) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query(`
        SELECT e.*, u.name AS current_borrower_name
        FROM dbo.LototoEquipment e
        LEFT JOIN dbo.Users u ON e.current_borrower_id = u.id
        WHERE e.id = @id
      `);
    return mapEquipmentRow(res.recordset[0]);
  }

  async findEquipmentByCode(lototoCode) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('lototo_code', sql.NVarChar(50), lototoCode)
      .query(`
        SELECT e.*, u.name AS current_borrower_name
        FROM dbo.LototoEquipment e
        LEFT JOIN dbo.Users u ON e.current_borrower_id = u.id
        WHERE e.lototo_code = @lototo_code
      `);
    return mapEquipmentRow(res.recordset[0]);
  }

  async createEquipment(eqObj) {
    const pool = await this.getPool();
    const now = new Date();
    await pool
      .request()
      .input('id', sql.NVarChar(50), eqObj.id)
      .input('lototo_code', sql.NVarChar(50), eqObj.lototo_code)
      .input('name', sql.NVarChar(120), eqObj.name)
      .input('category', sql.NVarChar(50), eqObj.category)
      .input('color', sql.NVarChar(30), eqObj.color || null)
      .input('storage_location', sql.NVarChar(100), eqObj.storage_location)
      .input('equipment_status', sql.NVarChar(30), eqObj.equipment_status || 'AVAILABLE')
      .input('image_azure_url', sql.NVarChar(1000), eqObj.image_azure_url || null)
      .input('notes', sql.NVarChar(255), eqObj.notes || null)
      .input('now', sql.DateTime2, now)
      .query(`
        INSERT INTO dbo.LototoEquipment (
          id, lototo_code, name, category, color, storage_location, equipment_status,
          current_borrower_id, current_request_id, image_azure_url, notes, updated_at
        ) VALUES (
          @id, @lototo_code, @name, @category, @color, @storage_location, @equipment_status,
          NULL, NULL, @image_azure_url, @notes, @now
        )
      `);
    return this.findEquipmentByCode(eqObj.lototo_code);
  }

  async updateEquipment(id, fields) {
    const pool = await this.getPool();
    const now = new Date();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .input('lototo_code', sql.NVarChar(50), fields.lototo_code)
      .input('name', sql.NVarChar(120), fields.name)
      .input('category', sql.NVarChar(50), fields.category)
      .input('color', sql.NVarChar(30), fields.color || null)
      .input('storage_location', sql.NVarChar(100), fields.storage_location)
      .input('notes', sql.NVarChar(255), fields.notes || null)
      .input('now', sql.DateTime2, now)
      .query(`
        UPDATE dbo.LototoEquipment
        SET lototo_code = @lototo_code,
            name = @name,
            category = @category,
            color = @color,
            storage_location = @storage_location,
            notes = @notes,
            updated_at = @now
        WHERE id = @id
      `);
    if (!res.rowsAffected[0]) return null;
    return this.findEquipmentById(id);
  }

  async deleteEquipment(id) {
    const existing = await this.findEquipmentById(id);
    if (!existing) return null;
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('DELETE FROM dbo.LototoEquipment WHERE id = @id');
    if (!res.rowsAffected[0]) return null;
    return existing;
  }

  async listWorkAreas() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT *
        FROM dbo.WorkAreas
        ORDER BY main_area ASC, sub_group ASC, name ASC
      `);
    return res.recordset.map(mapWorkAreaRow);
  }

  async findWorkAreaById(id) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('SELECT * FROM dbo.WorkAreas WHERE id = @id');
    return mapWorkAreaRow(res.recordset[0]);
  }

  async findWorkAreaByGroupAndName(subGroup, name) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('sub_group', sql.NVarChar(50), subGroup)
      .input('name', sql.NVarChar(120), name)
      .query('SELECT * FROM dbo.WorkAreas WHERE sub_group = @sub_group AND LOWER(name) = LOWER(@name)');
    return mapWorkAreaRow(res.recordset[0]);
  }

  async createWorkArea(areaObj) {
    const pool = await this.getPool();
    const now = new Date();
    await pool
      .request()
      .input('id', sql.NVarChar(50), areaObj.id)
      .input('main_area', sql.NVarChar(20), areaObj.main_area)
      .input('sub_group', sql.NVarChar(50), areaObj.sub_group)
      .input('name', sql.NVarChar(120), areaObj.name)
      .input('description', sql.NVarChar(255), areaObj.description || null)
      .input('created_by', sql.NVarChar(50), areaObj.created_by || null)
      .input('created_by_name', sql.NVarChar(100), areaObj.created_by_name || null)
      .input('now', sql.DateTime2, now)
      .query(`
        INSERT INTO dbo.WorkAreas (
          id, main_area, sub_group, name, description, created_by, created_by_name, created_at, updated_at
        ) VALUES (
          @id, @main_area, @sub_group, @name, @description, @created_by, @created_by_name, @now, @now
        )
      `);
    return this.findWorkAreaById(areaObj.id);
  }

  async deleteWorkArea(id) {
    const existing = await this.findWorkAreaById(id);
    if (!existing) return null;
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('DELETE FROM dbo.WorkAreas WHERE id = @id');
    if (!res.rowsAffected[0]) return null;
    return existing;
  }

  async listPositions() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT *
        FROM dbo.Positions
        ORDER BY created_at ASC, name ASC
      `);
    return res.recordset.map(mapPositionRow);
  }

  async findPositionById(id) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('SELECT * FROM dbo.Positions WHERE id = @id');
    return mapPositionRow(res.recordset[0]);
  }

  async findPositionByName(name) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('name', sql.NVarChar(100), name)
      .query('SELECT * FROM dbo.Positions WHERE LOWER(name) = LOWER(@name)');
    return mapPositionRow(res.recordset[0]);
  }

  async createPosition(posObj) {
    const pool = await this.getPool();
    const now = new Date();
    await pool
      .request()
      .input('id', sql.NVarChar(50), posObj.id)
      .input('name', sql.NVarChar(100), posObj.name)
      .input('created_by', sql.NVarChar(50), posObj.created_by || null)
      .input('created_by_name', sql.NVarChar(100), posObj.created_by_name || null)
      .input('now', sql.DateTime2, now)
      .query(`
        INSERT INTO dbo.Positions (
          id, name, created_by, created_by_name, created_at, updated_at
        ) VALUES (
          @id, @name, @created_by, @created_by_name, @now, @now
        )
      `);
    return this.findPositionById(posObj.id);
  }

  async updatePosition(id, name) {
    const pool = await this.getPool();
    const now = new Date();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .input('name', sql.NVarChar(100), name)
      .input('now', sql.DateTime2, now)
      .query(`
        UPDATE dbo.Positions
        SET name = @name,
            updated_at = @now
        WHERE id = @id
      `);
    if (!res.rowsAffected[0]) return null;
    return this.findPositionById(id);
  }

  async deletePosition(id) {
    const existing = await this.findPositionById(id);
    if (!existing) return null;
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('DELETE FROM dbo.Positions WHERE id = @id');
    if (!res.rowsAffected[0]) return null;
    return existing;
  }

  async listResponsibleAreas() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT *
        FROM dbo.ResponsibleAreas
        ORDER BY created_at ASC, name ASC
      `);
    return res.recordset.map(mapResponsibleAreaRow);
  }

  async findResponsibleAreaById(id) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('SELECT * FROM dbo.ResponsibleAreas WHERE id = @id');
    return mapResponsibleAreaRow(res.recordset[0]);
  }

  async findResponsibleAreaByName(name) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('name', sql.NVarChar(100), name)
      .query('SELECT * FROM dbo.ResponsibleAreas WHERE LOWER(name) = LOWER(@name)');
    return mapResponsibleAreaRow(res.recordset[0]);
  }

  async createResponsibleArea(areaObj) {
    const pool = await this.getPool();
    const now = new Date();
    await pool
      .request()
      .input('id', sql.NVarChar(50), areaObj.id)
      .input('name', sql.NVarChar(100), areaObj.name)
      .input('main_area', sql.NVarChar(20), areaObj.main_area)
      .input('sub_group', sql.NVarChar(50), areaObj.sub_group)
      .input('created_by', sql.NVarChar(50), areaObj.created_by || null)
      .input('created_by_name', sql.NVarChar(100), areaObj.created_by_name || null)
      .input('now', sql.DateTime2, now)
      .query(`
        INSERT INTO dbo.ResponsibleAreas (
          id, name, main_area, sub_group, created_by, created_by_name, created_at, updated_at
        ) VALUES (
          @id, @name, @main_area, @sub_group, @created_by, @created_by_name, @now, @now
        )
      `);
    return this.findResponsibleAreaById(areaObj.id);
  }

  async deleteResponsibleArea(id) {
    const existing = await this.findResponsibleAreaById(id);
    if (!existing) return null;
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('DELETE FROM dbo.ResponsibleAreas WHERE id = @id');
    if (!res.rowsAffected[0]) return null;
    return existing;
  }

  async listChecklistItems() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT *
        FROM dbo.ReturnChecklistItems
        ORDER BY sort_order ASC, created_at ASC
      `);
    return res.recordset.map(mapChecklistItemRow);
  }

  async findChecklistItemById(id) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('SELECT * FROM dbo.ReturnChecklistItems WHERE id = @id');
    return mapChecklistItemRow(res.recordset[0]);
  }

  async createChecklistItem(itemObj) {
    const pool = await this.getPool();
    const now = new Date();
    const maxRes = await pool
      .request()
      .query('SELECT ISNULL(MAX(sort_order), 0) AS max_order FROM dbo.ReturnChecklistItems');
    const nextOrder = itemObj.sort_order !== undefined && itemObj.sort_order !== null
      ? Number(itemObj.sort_order)
      : Number(maxRes.recordset[0]?.max_order || 0) + 1;

    await pool
      .request()
      .input('id', sql.NVarChar(50), itemObj.id)
      .input('label', sql.NVarChar(500), itemObj.label)
      .input('sort_order', sql.Int, nextOrder)
      .input('created_by', sql.NVarChar(50), itemObj.created_by || null)
      .input('created_by_name', sql.NVarChar(100), itemObj.created_by_name || null)
      .input('now', sql.DateTime2, now)
      .query(`
        INSERT INTO dbo.ReturnChecklistItems (
          id, label, sort_order, created_by, created_by_name, created_at, updated_at
        ) VALUES (
          @id, @label, @sort_order, @created_by, @created_by_name, @now, @now
        )
      `);
    return this.findChecklistItemById(itemObj.id);
  }

  async updateChecklistItem(id, label) {
    const pool = await this.getPool();
    const now = new Date();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .input('label', sql.NVarChar(500), label)
      .input('now', sql.DateTime2, now)
      .query(`
        UPDATE dbo.ReturnChecklistItems
        SET label = @label,
            updated_at = @now
        WHERE id = @id
      `);
    if (!res.rowsAffected[0]) return null;
    return this.findChecklistItemById(id);
  }

  async deleteChecklistItem(id) {
    const existing = await this.findChecklistItemById(id);
    if (!existing) return null;
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('DELETE FROM dbo.ReturnChecklistItems WHERE id = @id');
    if (!res.rowsAffected[0]) return null;
    return existing;
  }

  async listMachines() {
    const pool = await this.getPool();
    const [machinesRes, mappingsRes] = await Promise.all([
      pool.request().query(`
        SELECT *
        FROM dbo.Machines
        ORDER BY work_area_main ASC, work_area_group ASC, work_area_sub ASC, sort_order ASC, name ASC
      `),
      pool.request().query(`
        SELECT *
        FROM dbo.MachinePositionMappings
        ORDER BY sort_order ASC, position_name ASC
      `)
    ]);

    const mappingByMachine = new Map();
    for (const row of mappingsRes.recordset) {
      const mapped = mapMachinePositionRow(row);
      if (!mappingByMachine.has(mapped.machine_id)) {
        mappingByMachine.set(mapped.machine_id, []);
      }
      mappingByMachine.get(mapped.machine_id).push(mapped);
    }

    return machinesRes.recordset.map(row => mapMachineRow(row, mappingByMachine.get(row.id) || []));
  }

  async findMachineById(id) {
    const pool = await this.getPool();
    const [machineRes, mappingsRes] = await Promise.all([
      pool.request().input('id', sql.NVarChar(50), id).query('SELECT * FROM dbo.Machines WHERE id = @id'),
      pool.request().input('machine_id', sql.NVarChar(50), id).query(`
        SELECT *
        FROM dbo.MachinePositionMappings
        WHERE machine_id = @machine_id
        ORDER BY sort_order ASC, position_name ASC
      `)
    ]);
    if (!machineRes.recordset[0]) return null;
    return mapMachineRow(
      machineRes.recordset[0],
      mappingsRes.recordset.map(mapMachinePositionRow)
    );
  }

  async findMachineByAreaAndName(workAreaGroup, workAreaSub, name) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('work_area_group', sql.NVarChar(50), workAreaGroup)
      .input('work_area_sub', sql.NVarChar(120), workAreaSub)
      .input('name', sql.NVarChar(150), name)
      .query(`
        SELECT TOP 1 *
        FROM dbo.Machines
        WHERE work_area_group = @work_area_group
          AND LOWER(LTRIM(RTRIM(work_area_sub))) = LOWER(LTRIM(RTRIM(@work_area_sub)))
          AND LOWER(LTRIM(RTRIM(name))) = LOWER(LTRIM(RTRIM(@name)))
      `);
    if (!res.recordset[0]) return null;
    return this.findMachineById(res.recordset[0].id);
  }

  async createMachineWithMappings(machineObj, mappings = []) {
    const pool = await this.getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const now = new Date();
      const maxRes = await new sql.Request(transaction)
        .input('work_area_group', sql.NVarChar(50), machineObj.work_area_group)
        .input('work_area_sub', sql.NVarChar(120), machineObj.work_area_sub)
        .query(`
          SELECT ISNULL(MAX(sort_order), 0) AS max_order
          FROM dbo.Machines
          WHERE work_area_group = @work_area_group AND work_area_sub = @work_area_sub
        `);
      const nextOrder = machineObj.sort_order !== undefined && machineObj.sort_order !== null
        ? Number(machineObj.sort_order)
        : Number(maxRes.recordset[0]?.max_order || 0) + 1;

      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), machineObj.id)
        .input('name', sql.NVarChar(150), machineObj.name)
        .input('work_area_id', sql.NVarChar(50), machineObj.work_area_id || null)
        .input('work_area_main', sql.NVarChar(20), machineObj.work_area_main)
        .input('work_area_group', sql.NVarChar(50), machineObj.work_area_group)
        .input('work_area_sub', sql.NVarChar(120), machineObj.work_area_sub)
        .input('description', sql.NVarChar(255), machineObj.description || null)
        .input('sort_order', sql.Int, nextOrder)
        .input('created_by', sql.NVarChar(50), machineObj.created_by || null)
        .input('created_by_name', sql.NVarChar(100), machineObj.created_by_name || null)
        .input('now', sql.DateTime2, now)
        .query(`
          INSERT INTO dbo.Machines (
            id, name, work_area_id, work_area_main, work_area_group, work_area_sub,
            description, sort_order, created_by, created_by_name, created_at, updated_at
          ) VALUES (
            @id, @name, @work_area_id, @work_area_main, @work_area_group, @work_area_sub,
            @description, @sort_order, @created_by, @created_by_name, @now, @now
          )
        `);

      for (let i = 0; i < mappings.length; i += 1) {
        const m = mappings[i];
        await new sql.Request(transaction)
          .input('id', sql.NVarChar(50), m.id)
          .input('machine_id', sql.NVarChar(50), machineObj.id)
          .input('position_name', sql.NVarChar(100), m.position_name)
          .input('electric_keys', sql.NVarChar(sql.MAX), JSON.stringify(m.electric_keys || []))
          .input('pneumatic_keys', sql.NVarChar(sql.MAX), JSON.stringify(m.pneumatic_keys || []))
          .input('accessories', sql.NVarChar(500), JSON.stringify(m.accessories || []))
          .input('sort_order', sql.Int, m.sort_order !== undefined ? Number(m.sort_order) : i + 1)
          .input('now', sql.DateTime2, now)
          .query(`
            INSERT INTO dbo.MachinePositionMappings (
              id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order, created_at, updated_at
            ) VALUES (
              @id, @machine_id, @position_name, @electric_keys, @pneumatic_keys, @accessories, @sort_order, @now, @now
            )
          `);
      }

      await transaction.commit();
      return this.findMachineById(machineObj.id);
    } catch (err) {
      try { await transaction.rollback(); } catch (_) {}
      throw err;
    }
  }

  async updateMachineWithMappings(id, machineObj, mappings = []) {
    const pool = await this.getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const now = new Date();
      const res = await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .input('name', sql.NVarChar(150), machineObj.name)
        .input('work_area_id', sql.NVarChar(50), machineObj.work_area_id || null)
        .input('work_area_main', sql.NVarChar(20), machineObj.work_area_main)
        .input('work_area_group', sql.NVarChar(50), machineObj.work_area_group)
        .input('work_area_sub', sql.NVarChar(120), machineObj.work_area_sub)
        .input('description', sql.NVarChar(255), machineObj.description || null)
        .input('now', sql.DateTime2, now)
        .query(`
          UPDATE dbo.Machines
          SET name = @name,
              work_area_id = @work_area_id,
              work_area_main = @work_area_main,
              work_area_group = @work_area_group,
              work_area_sub = @work_area_sub,
              description = @description,
              updated_at = @now
          WHERE id = @id
        `);

      if (!res.rowsAffected[0]) {
        await transaction.rollback();
        return null;
      }

      await new sql.Request(transaction)
        .input('machine_id', sql.NVarChar(50), id)
        .query('DELETE FROM dbo.MachinePositionMappings WHERE machine_id = @machine_id');

      for (let i = 0; i < mappings.length; i += 1) {
        const m = mappings[i];
        await new sql.Request(transaction)
          .input('id', sql.NVarChar(50), m.id)
          .input('machine_id', sql.NVarChar(50), id)
          .input('position_name', sql.NVarChar(100), m.position_name)
          .input('electric_keys', sql.NVarChar(sql.MAX), JSON.stringify(m.electric_keys || []))
          .input('pneumatic_keys', sql.NVarChar(sql.MAX), JSON.stringify(m.pneumatic_keys || []))
          .input('accessories', sql.NVarChar(500), JSON.stringify(m.accessories || []))
          .input('sort_order', sql.Int, m.sort_order !== undefined ? Number(m.sort_order) : i + 1)
          .input('now', sql.DateTime2, now)
          .query(`
            INSERT INTO dbo.MachinePositionMappings (
              id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order, created_at, updated_at
            ) VALUES (
              @id, @machine_id, @position_name, @electric_keys, @pneumatic_keys, @accessories, @sort_order, @now, @now
            )
          `);
      }

      await transaction.commit();
      return this.findMachineById(id);
    } catch (err) {
      try { await transaction.rollback(); } catch (_) {}
      throw err;
    }
  }

  async deleteMachine(id) {
    const existing = await this.findMachineById(id);
    if (!existing) return null;
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('DELETE FROM dbo.Machines WHERE id = @id');
    if (!res.rowsAffected[0]) return null;
    return existing;
  }

  async deleteRequestWithTransaction(id) {
    const pool = await this.getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const existingRes = await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query('SELECT * FROM dbo.ApprovalRequests WHERE id = @id');
      const existing = mapRequestRow(existingRes.recordset[0]);
      if (!existing) {
        await transaction.rollback();
        return null;
      }

      const now = new Date();
      // Release equipment back to AVAILABLE if this request currently holds it
      await new sql.Request(transaction)
        .input('request_id', sql.NVarChar(50), id)
        .input('now', sql.DateTime2, now)
        .query(`
          UPDATE dbo.LototoEquipment
          SET equipment_status = 'AVAILABLE',
              current_borrower_id = NULL,
              current_request_id = NULL,
              updated_at = @now
          WHERE current_request_id = @request_id
        `);

      // Delete child audit history rows first (FK constraint)
      await new sql.Request(transaction)
        .input('request_id', sql.NVarChar(50), id)
        .query('DELETE FROM dbo.ApprovalHistory WHERE request_id = @request_id');

      // Delete request row
      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), id)
        .query('DELETE FROM dbo.ApprovalRequests WHERE id = @id');

      await transaction.commit();
      return existing;
    } catch (err) {
      try { await transaction.rollback(); } catch (_) {}
      throw err;
    }
  }

  async listRequests() {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query(`
        SELECT *
        FROM dbo.ApprovalRequests
        ORDER BY created_at DESC
      `);
    return res.recordset.map(mapRequestRow);
  }

  async findRequestById(id) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('id', sql.NVarChar(50), id)
      .query('SELECT * FROM dbo.ApprovalRequests WHERE id = @id');
    return mapRequestRow(res.recordset[0]);
  }

  async getRequestHistory(requestId) {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('request_id', sql.NVarChar(50), requestId)
      .query(`
        SELECT id, request_id, actor_id, actor_name, action, comment, timestamp
        FROM dbo.ApprovalHistory
        WHERE request_id = @request_id
        ORDER BY timestamp ASC
      `);
    return res.recordset.map(r => ({
      id: r.id,
      request_id: r.request_id,
      actor_id: r.actor_id,
      actor_name: r.actor_name,
      action: r.action,
      comment: r.comment || null,
      timestamp: r.timestamp ? new Date(r.timestamp).toISOString() : null
    }));
  }

  async createRequestWithTransaction(reqObj, historyEntries) {
    const pool = await this.getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const now = new Date();
      const targetEqStatus = reqObj.approval_status === 'APPROVED' ? 'LOCKED' : 'BORROWED';
      const codeList = Array.isArray(reqObj.lototo_code_list) && reqObj.lototo_code_list.length > 0
        ? reqObj.lototo_code_list
        : [reqObj.lototo_code];

      for (const codeItem of codeList) {
        const eqUpdateRes = await new sql.Request(transaction)
          .input('lototo_code', sql.NVarChar(50), codeItem)
          .input('equipment_status', sql.NVarChar(30), targetEqStatus)
          .input('current_borrower_id', sql.NVarChar(50), reqObj.requester_id)
          .input('current_request_id', sql.NVarChar(50), reqObj.id)
          .input('now', sql.DateTime2, now)
          .query(`
            UPDATE dbo.LototoEquipment
            SET equipment_status = @equipment_status,
                current_borrower_id = @current_borrower_id,
                current_request_id = @current_request_id,
                updated_at = @now
            WHERE lototo_code = @lototo_code AND equipment_status = 'AVAILABLE'
          `);

        if (!eqUpdateRes.rowsAffected[0]) {
          const err = new Error(`อุปกรณ์ LOTOTO (${codeItem}) ไม่พร้อมใช้งานหรือไม่พบในคลัง`);
          err.statusCode = 409;
          throw err;
        }
      }

      const energyString = Array.isArray(reqObj.energy_types)
        ? reqObj.energy_types.join(', ')
        : String(reqObj.energy_types || '');
      const lototoCodesJson = Array.isArray(reqObj.lototo_codes) && reqObj.lototo_codes.length > 0
        ? JSON.stringify(reqObj.lototo_codes)
        : null;

      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), reqObj.id)
        .input('request_number', sql.NVarChar(50), reqObj.request_number)
        .input('requester_id', sql.NVarChar(50), reqObj.requester_id)
        .input('name', sql.NVarChar(100), reqObj.name)
        .input('position', sql.NVarChar(100), reqObj.position)
        .input('responsible_area', sql.NVarChar(100), reqObj.responsible_area)
        .input('lototo_code', sql.NVarChar(255), reqObj.lototo_code)
        .input('equipment_name', sql.NVarChar(500), reqObj.equipment_name)
        .input('target_machine_tag', sql.NVarChar(100), reqObj.target_machine_tag)
        .input('machine_id', sql.NVarChar(50), reqObj.machine_id || null)
        .input('machine_position', sql.NVarChar(100), reqObj.machine_position || null)
        .input('lototo_codes_json', sql.NVarChar(sql.MAX), lototoCodesJson)
        .input('accessories', sql.NVarChar(500), reqObj.accessories || null)
        .input('work_area_id', sql.NVarChar(50), reqObj.work_area_id || null)
        .input('work_area_main', sql.NVarChar(20), reqObj.work_area_main || null)
        .input('work_area_group', sql.NVarChar(50), reqObj.work_area_group || null)
        .input('work_area_sub', sql.NVarChar(120), reqObj.work_area_sub || null)
        .input('work_area_label', sql.NVarChar(255), reqObj.work_area_label || null)
        .input('work_description', sql.NVarChar(1000), reqObj.work_description)
        .input('energy_types', sql.NVarChar(255), energyString)
        .input('start_time', sql.DateTime2, new Date(reqObj.start_time))
        .input('expected_end_time', sql.DateTime2, new Date(reqObj.expected_end_time))
        .input('estimated_duration_hours', sql.Decimal(8, 2), reqObj.estimated_duration_hours)
        .input('risk_score', sql.Int, reqObj.risk_score)
        .input('risk_level', sql.NVarChar(20), reqObj.risk_level)
        .input('isolation_photo_url', sql.NVarChar(1000), reqObj.isolation_photo_url || null)
        .input('azure_blob_container', sql.NVarChar(100), reqObj.azure_blob_container || null)
        .input('azure_blob_blobname', sql.NVarChar(255), reqObj.azure_blob_blobname || null)
        .input('borrower_signature_url', sql.NVarChar(sql.MAX), reqObj.borrower_signature || null)
        .input('borrower_signed_at', sql.DateTime2, reqObj.borrower_signed_at ? new Date(reqObj.borrower_signed_at) : null)
        .input('approval_status', sql.NVarChar(30), reqObj.approval_status)
        .input('approver_id', sql.NVarChar(50), reqObj.approver_id || null)
        .input('approver_name', sql.NVarChar(100), reqObj.approver_name || null)
        .input('approver_comment', sql.NVarChar(500), reqObj.approver_comment || null)
        .input('approval_signature_url', sql.NVarChar(sql.MAX), reqObj.lender_signature || null)
        .input('lender_signed_at', sql.DateTime2, reqObj.lender_signed_at ? new Date(reqObj.lender_signed_at) : null)
        .input('approved_at', sql.DateTime2, reqObj.approved_at ? new Date(reqObj.approved_at) : null)
        .input('now', sql.DateTime2, now)
        .query(`
          INSERT INTO dbo.ApprovalRequests (
            id, request_number, requester_id, name, position, responsible_area,
            lototo_code, equipment_name, target_machine_tag,
            machine_id, machine_position, lototo_codes_json, accessories,
            work_area_id, work_area_main, work_area_group, work_area_sub, work_area_label,
            work_description, energy_types,
            start_time, expected_end_time, estimated_duration_hours, risk_score, risk_level,
            isolation_photo_url, azure_blob_container, azure_blob_blobname,
            borrower_signature_url, borrower_signed_at, approval_status,
            approver_id, approver_name, approver_comment, approval_signature_url,
            lender_signed_at, approved_at, created_at, updated_at
          ) VALUES (
            @id, @request_number, @requester_id, @name, @position, @responsible_area,
            @lototo_code, @equipment_name, @target_machine_tag,
            @machine_id, @machine_position, @lototo_codes_json, @accessories,
            @work_area_id, @work_area_main, @work_area_group, @work_area_sub, @work_area_label,
            @work_description, @energy_types,
            @start_time, @expected_end_time, @estimated_duration_hours, @risk_score, @risk_level,
            @isolation_photo_url, @azure_blob_container, @azure_blob_blobname,
            @borrower_signature_url, @borrower_signed_at, @approval_status,
            @approver_id, @approver_name, @approver_comment, @approval_signature_url,
            @lender_signed_at, @approved_at, @now, @now
          )
        `);

      for (const entry of historyEntries) {
        await new sql.Request(transaction)
          .input('id', sql.NVarChar(50), entry.id)
          .input('request_id', sql.NVarChar(50), reqObj.id)
          .input('actor_id', sql.NVarChar(50), entry.actor_id)
          .input('actor_name', sql.NVarChar(100), entry.actor_name)
          .input('action', sql.NVarChar(50), entry.action)
          .input('comment', sql.NVarChar(500), entry.comment || null)
          .input('timestamp', sql.DateTime2, new Date(entry.timestamp || now))
          .query(`
            INSERT INTO dbo.ApprovalHistory (id, request_id, actor_id, actor_name, action, comment, timestamp)
            VALUES (@id, @request_id, @actor_id, @actor_name, @action, @comment, @timestamp)
          `);
      }

      await transaction.commit();
      return this.findRequestById(reqObj.id);
    } catch (err) {
      try { await transaction.rollback(); } catch (_) {}
      throw err;
    }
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
    const pool = await this.getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const existingRes = await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), requestId)
        .query('SELECT * FROM dbo.ApprovalRequests WITH (UPDLOCK) WHERE id = @id');

      const existing = existingRes.recordset[0];
      if (!existing) {
        const err = new Error('ไม่พบคำขอที่ระบุ');
        err.statusCode = 404;
        throw err;
      }

      const act = action.toUpperCase();
      const now = new Date();

      if ((act === 'APPROVE' || act === 'REJECT') && existing.approval_status !== 'PENDING') {
        const err = new Error('สามารถอนุมัติหรือปฏิเสธได้เฉพาะคำขอที่อยู่ในสถานะรออนุมัติ (PENDING) เท่านั้น');
        err.statusCode = 409;
        throw err;
      }
      if (act === 'RETURN' && existing.approval_status !== 'APPROVED') {
        const err = new Error('สามารถตรวจรับคืนได้เฉพาะคำขอที่ได้รับอนุมัติแล้ว (APPROVED) เท่านั้น');
        err.statusCode = 409;
        throw err;
      }

      const borrowChecklistJson = Array.isArray(borrowChecklist) ? JSON.stringify(borrowChecklist) : null;
      const returnChecklistJson = Array.isArray(returnChecklist) ? JSON.stringify(returnChecklist) : null;

      if (act === 'APPROVE') {
        await new sql.Request(transaction)
          .input('id', sql.NVarChar(50), requestId)
          .input('approver_id', sql.NVarChar(50), actorId)
          .input('approver_name', sql.NVarChar(100), actorName)
          .input('approver_comment', sql.NVarChar(500), comment || null)
          .input('approval_signature_url', sql.NVarChar(sql.MAX), lenderSignature || null)
          .input('borrow_checklist', sql.NVarChar(sql.MAX), borrowChecklistJson)
          .input('now', sql.DateTime2, now)
          .query(`
            UPDATE dbo.ApprovalRequests
            SET approval_status = 'APPROVED',
                approver_id = @approver_id,
                approver_name = @approver_name,
                approver_comment = @approver_comment,
                approval_signature_url = @approval_signature_url,
                borrow_checklist = COALESCE(@borrow_checklist, borrow_checklist),
                lender_signed_at = CASE WHEN @approval_signature_url IS NOT NULL THEN @now ELSE lender_signed_at END,
                approved_at = @now,
                updated_at = @now
            WHERE id = @id
          `);

        await new sql.Request(transaction)
          .input('request_id', sql.NVarChar(50), requestId)
          .input('lototo_code', sql.NVarChar(255), existing.lototo_code)
          .input('now', sql.DateTime2, now)
          .query(`
            UPDATE dbo.LototoEquipment
            SET equipment_status = 'LOCKED',
                updated_at = @now
            WHERE current_request_id = @request_id
               OR (current_request_id IS NULL AND lototo_code = @lototo_code)
          `);
      } else if (act === 'REJECT') {
        await new sql.Request(transaction)
          .input('id', sql.NVarChar(50), requestId)
          .input('approver_id', sql.NVarChar(50), actorId)
          .input('approver_name', sql.NVarChar(100), actorName)
          .input('approver_comment', sql.NVarChar(500), comment || null)
          .input('approval_signature_url', sql.NVarChar(sql.MAX), lenderSignature || null)
          .input('borrow_checklist', sql.NVarChar(sql.MAX), borrowChecklistJson)
          .input('now', sql.DateTime2, now)
          .query(`
            UPDATE dbo.ApprovalRequests
            SET approval_status = 'REJECTED',
                approver_id = @approver_id,
                approver_name = @approver_name,
                approver_comment = @approver_comment,
                approval_signature_url = COALESCE(@approval_signature_url, approval_signature_url),
                borrow_checklist = COALESCE(@borrow_checklist, borrow_checklist),
                lender_signed_at = CASE WHEN @approval_signature_url IS NOT NULL THEN @now ELSE lender_signed_at END,
                updated_at = @now
            WHERE id = @id
          `);

        await new sql.Request(transaction)
          .input('request_id', sql.NVarChar(50), requestId)
          .input('lototo_code', sql.NVarChar(255), existing.lototo_code)
          .input('now', sql.DateTime2, now)
          .query(`
            UPDATE dbo.LototoEquipment
            SET equipment_status = 'AVAILABLE',
                current_borrower_id = NULL,
                current_request_id = NULL,
                updated_at = @now
            WHERE current_request_id = @request_id
               OR (current_request_id IS NULL AND lototo_code = @lototo_code)
          `);
      } else if (act === 'RETURN') {
        const effectiveReturnTime = actualReturnTime ? new Date(actualReturnTime) : now;
        const computedDurationHours = actualDurationHours !== undefined && actualDurationHours !== null
          ? Number(actualDurationHours)
          : Number(
              Math.max(0, (effectiveReturnTime.getTime() - new Date(existing.start_time).getTime()) / (1000 * 60 * 60)).toFixed(2)
            );

        await new sql.Request(transaction)
          .input('id', sql.NVarChar(50), requestId)
          .input('return_signature_url', sql.NVarChar(sql.MAX), returnSignature || null)
          .input('return_receiver_id', sql.NVarChar(50), actorId)
          .input('return_receiver_name', sql.NVarChar(100), actorName)
          .input('return_checklist', sql.NVarChar(sql.MAX), returnChecklistJson)
          .input('actual_return_time', sql.DateTime2, effectiveReturnTime)
          .input('actual_duration_hours', sql.Decimal(8, 2), computedDurationHours)
          .input('return_photo_url', sql.NVarChar(1000), returnPhotoUrl || null)
          .input('return_azure_blob_container', sql.NVarChar(100), returnAzureBlobContainer || null)
          .input('return_azure_blob_blobname', sql.NVarChar(255), returnAzureBlobName || null)
          .input('now', sql.DateTime2, now)
          .query(`
            UPDATE dbo.ApprovalRequests
            SET approval_status = 'RETURNED',
                return_signature_url = @return_signature_url,
                return_receiver_id = @return_receiver_id,
                return_receiver_name = @return_receiver_name,
                return_checklist = COALESCE(@return_checklist, return_checklist),
                actual_return_time = @actual_return_time,
                actual_duration_hours = @actual_duration_hours,
                estimated_duration_hours = @actual_duration_hours,
                return_photo_url = COALESCE(@return_photo_url, return_photo_url),
                return_azure_blob_container = COALESCE(@return_azure_blob_container, return_azure_blob_container),
                return_azure_blob_blobname = COALESCE(@return_azure_blob_blobname, return_azure_blob_blobname),
                updated_at = @now
            WHERE id = @id
          `);

        await new sql.Request(transaction)
          .input('request_id', sql.NVarChar(50), requestId)
          .input('lototo_code', sql.NVarChar(255), existing.lototo_code)
          .input('now', sql.DateTime2, now)
          .query(`
            UPDATE dbo.LototoEquipment
            SET equipment_status = 'AVAILABLE',
                current_borrower_id = NULL,
                current_request_id = NULL,
                updated_at = @now
            WHERE current_request_id = @request_id
               OR (current_request_id IS NULL AND lototo_code = @lototo_code)
          `);
      }

      const historyActionMap = {
        APPROVE: 'APPROVED',
        REJECT: 'REJECTED',
        RETURN: 'RETURNED'
      };

      await new sql.Request(transaction)
        .input('id', sql.NVarChar(50), `HIST-${Date.now()}-${Math.floor(Math.random() * 1000)}`)
        .input('request_id', sql.NVarChar(50), requestId)
        .input('actor_id', sql.NVarChar(50), actorId)
        .input('actor_name', sql.NVarChar(100), actorName)
        .input('action', sql.NVarChar(50), historyActionMap[act])
        .input('comment', sql.NVarChar(500), comment || null)
        .input('timestamp', sql.DateTime2, now)
        .query(`
          INSERT INTO dbo.ApprovalHistory (id, request_id, actor_id, actor_name, action, comment, timestamp)
          VALUES (@id, @request_id, @actor_id, @actor_name, @action, @comment, @timestamp)
        `);

      await transaction.commit();
      return this.findRequestById(requestId);
    } catch (err) {
      try { await transaction.rollback(); } catch (_) {}
      throw err;
    }
  }
}

module.exports = { DatabaseService, parseEnergyTypes };
