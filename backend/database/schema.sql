-- ==============================================================================
-- Microsoft Azure SQL Database Schema (Idempotent Production DDL)
-- System: LOTOTO (Lockout / Tagout / Tryout) Safety Management Web Application
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Table: Users
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.Users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        id NVARCHAR(50) PRIMARY KEY,
        username NVARCHAR(50) NOT NULL UNIQUE,
        password_hash NVARCHAR(255) NOT NULL,
        name NVARCHAR(100) NOT NULL,
        position NVARCHAR(100) NOT NULL,
        responsible_area NVARCHAR(100) NOT NULL,
        role NVARCHAR(20) NOT NULL DEFAULT 'OPERATOR', -- 'OPERATOR', 'ADMIN'
        phone NVARCHAR(20) NULL,
        email NVARCHAR(100) NULL,
        status NVARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE', 'SUSPENDED'
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- ------------------------------------------------------------------------------
-- 2. Table: LototoEquipment
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.LototoEquipment', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.LototoEquipment (
        id NVARCHAR(50) PRIMARY KEY,
        lototo_code NVARCHAR(50) NOT NULL UNIQUE,
        name NVARCHAR(120) NOT NULL,
        category NVARCHAR(50) NOT NULL,
        color NVARCHAR(30) NULL,
        storage_location NVARCHAR(100) NOT NULL,
        equipment_status NVARCHAR(30) NOT NULL DEFAULT 'AVAILABLE', -- 'AVAILABLE', 'BORROWED', 'LOCKED', 'MAINTENANCE'
        current_borrower_id NVARCHAR(50) NULL FOREIGN KEY REFERENCES dbo.Users(id),
        current_request_id NVARCHAR(50) NULL,
        image_azure_url NVARCHAR(1000) NULL,
        notes NVARCHAR(255) NULL,
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- ------------------------------------------------------------------------------
-- 3. Table: ApprovalRequests
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.ApprovalRequests', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ApprovalRequests (
        id NVARCHAR(50) PRIMARY KEY,
        request_number NVARCHAR(50) NOT NULL UNIQUE,
        requester_id NVARCHAR(50) NULL FOREIGN KEY REFERENCES dbo.Users(id),
        name NVARCHAR(100) NOT NULL,
        position NVARCHAR(100) NOT NULL,
        responsible_area NVARCHAR(100) NOT NULL,
        lototo_code NVARCHAR(255) NOT NULL,
        equipment_name NVARCHAR(500) NOT NULL,
        target_machine_tag NVARCHAR(100) NOT NULL,
        machine_id NVARCHAR(50) NULL,
        machine_position NVARCHAR(100) NULL,
        lototo_codes_json NVARCHAR(MAX) NULL,
        accessories NVARCHAR(500) NULL,
        work_area_id NVARCHAR(50) NULL,
        work_area_main NVARCHAR(20) NULL,
        work_area_group NVARCHAR(50) NULL,
        work_area_sub NVARCHAR(120) NULL,
        work_area_label NVARCHAR(255) NULL,
        work_description NVARCHAR(1000) NOT NULL,
        energy_types NVARCHAR(255) NOT NULL,
        start_time DATETIME2 NOT NULL,
        expected_end_time DATETIME2 NOT NULL,

        -- Calculation fields (Calculated in English backend)
        estimated_duration_hours DECIMAL(8, 2) NOT NULL DEFAULT 0.0,
        risk_score INT NOT NULL DEFAULT 0,
        risk_level NVARCHAR(20) NOT NULL DEFAULT 'LOW', -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'

        -- Microsoft Azure Blob Storage & Digital Signatures
        isolation_photo_url NVARCHAR(1000) NULL,
        azure_blob_container NVARCHAR(100) NULL,
        azure_blob_blobname NVARCHAR(255) NULL,
        borrower_signature_url NVARCHAR(MAX) NULL,
        borrower_signed_at DATETIME2 NULL,

        -- Approval status: 'PENDING', 'APPROVED', 'REJECTED', 'RETURNED'
        approval_status NVARCHAR(30) NOT NULL DEFAULT 'PENDING',
        approver_id NVARCHAR(50) NULL FOREIGN KEY REFERENCES dbo.Users(id),
        approver_name NVARCHAR(100) NULL,
        approver_comment NVARCHAR(500) NULL,
        approval_signature_url NVARCHAR(MAX) NULL,
        lender_signed_at DATETIME2 NULL,
        approved_at DATETIME2 NULL,
        return_signature_url NVARCHAR(MAX) NULL,
        return_receiver_id NVARCHAR(50) NULL FOREIGN KEY REFERENCES dbo.Users(id),
        return_receiver_name NVARCHAR(100) NULL,
        actual_return_time DATETIME2 NULL,
        actual_duration_hours DECIMAL(8, 2) NULL,
        return_photo_url NVARCHAR(1000) NULL,
        return_azure_blob_container NVARCHAR(100) NULL,
        return_azure_blob_blobname NVARCHAR(255) NULL,
        borrow_checklist NVARCHAR(MAX) NULL,
        return_checklist NVARCHAR(MAX) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- Safe schema migration for existing deployments
IF COL_LENGTH('dbo.ApprovalRequests', 'return_receiver_id') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD return_receiver_id NVARCHAR(50) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'return_receiver_name') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD return_receiver_name NVARCHAR(100) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'work_area_id') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD work_area_id NVARCHAR(50) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'work_area_main') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD work_area_main NVARCHAR(20) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'work_area_group') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD work_area_group NVARCHAR(50) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'work_area_sub') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD work_area_sub NVARCHAR(120) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'work_area_label') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD work_area_label NVARCHAR(255) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'borrow_checklist') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD borrow_checklist NVARCHAR(MAX) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'return_checklist') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD return_checklist NVARCHAR(MAX) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'actual_duration_hours') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD actual_duration_hours DECIMAL(8, 2) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'return_photo_url') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD return_photo_url NVARCHAR(1000) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'return_azure_blob_container') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD return_azure_blob_container NVARCHAR(100) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'return_azure_blob_blobname') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD return_azure_blob_blobname NVARCHAR(255) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'machine_id') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD machine_id NVARCHAR(50) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'machine_position') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD machine_position NVARCHAR(100) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'lototo_codes_json') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD lototo_codes_json NVARCHAR(MAX) NULL;
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'accessories') IS NULL
BEGIN
    ALTER TABLE dbo.ApprovalRequests ADD accessories NVARCHAR(500) NULL;
END;

-- Widen lototo_code & equipment_name on existing deployments to support multi-key machine lockouts
IF COL_LENGTH('dbo.ApprovalRequests', 'lototo_code') IS NOT NULL
   AND COL_LENGTH('dbo.ApprovalRequests', 'lototo_code') < 510
BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Requests_LototoCode' AND object_id = OBJECT_ID('dbo.ApprovalRequests'))
        EXEC(N'DROP INDEX IX_Requests_LototoCode ON dbo.ApprovalRequests;');

    EXEC(N'ALTER TABLE dbo.ApprovalRequests ALTER COLUMN lototo_code NVARCHAR(255) NOT NULL;');
END;

IF COL_LENGTH('dbo.ApprovalRequests', 'equipment_name') IS NOT NULL
   AND COL_LENGTH('dbo.ApprovalRequests', 'equipment_name') < 1000
BEGIN
    EXEC(N'ALTER TABLE dbo.ApprovalRequests ALTER COLUMN equipment_name NVARCHAR(500) NOT NULL;');
END;

-- Allow deleting user accounts while preserving historical LOTOTO records
IF EXISTS (
    SELECT 1
    FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.ApprovalRequests')
      AND name = 'requester_id'
      AND is_nullable = 0
)
BEGIN
    DECLARE @dropReqFkSql NVARCHAR(MAX) = N'';
    SELECT @dropReqFkSql = @dropReqFkSql + N'ALTER TABLE dbo.ApprovalRequests DROP CONSTRAINT ' + QUOTENAME(fk.name) + N'; '
    FROM sys.foreign_keys AS fk
    INNER JOIN sys.foreign_key_columns AS fkc ON fk.object_id = fkc.constraint_object_id
    INNER JOIN sys.columns AS cp ON fkc.parent_object_id = cp.object_id AND fkc.parent_column_id = cp.column_id
    WHERE fk.parent_object_id = OBJECT_ID('dbo.ApprovalRequests')
      AND cp.name = 'requester_id';

    IF LEN(@dropReqFkSql) > 0
        EXEC sp_executesql @dropReqFkSql;

    EXEC(N'ALTER TABLE dbo.ApprovalRequests ALTER COLUMN requester_id NVARCHAR(50) NULL;');

    IF NOT EXISTS (
        SELECT 1
        FROM sys.foreign_keys AS fk
        INNER JOIN sys.foreign_key_columns AS fkc ON fk.object_id = fkc.constraint_object_id
        INNER JOIN sys.columns AS cp ON fkc.parent_object_id = cp.object_id AND fkc.parent_column_id = cp.column_id
        WHERE fk.parent_object_id = OBJECT_ID('dbo.ApprovalRequests')
          AND cp.name = 'requester_id'
    )
    BEGIN
        EXEC(N'ALTER TABLE dbo.ApprovalRequests ADD CONSTRAINT FK_ApprovalRequests_Requester FOREIGN KEY (requester_id) REFERENCES dbo.Users(id);');
    END;
END;

-- ------------------------------------------------------------------------------
-- 4. Table: WorkAreas (PD1/PD2 -> PD1 Pack, PD1 Mix, PD2 Pack, PD2 Mix -> Sub-Areas)
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.WorkAreas', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkAreas (
        id NVARCHAR(50) PRIMARY KEY,
        main_area NVARCHAR(20) NOT NULL,      -- 'PD1', 'PD2'
        sub_group NVARCHAR(50) NOT NULL,      -- 'PD1 Pack', 'PD1 Mix', 'PD2 Pack', 'PD2 Mix'
        name NVARCHAR(120) NOT NULL,          -- User-managed sub-area name
        description NVARCHAR(255) NULL,
        created_by NVARCHAR(50) NULL,
        created_by_name NVARCHAR(100) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- ------------------------------------------------------------------------------
-- 5. Table: ApprovalHistory (Audit Log)
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.ApprovalHistory', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ApprovalHistory (
        id NVARCHAR(50) PRIMARY KEY,
        request_id NVARCHAR(50) NOT NULL FOREIGN KEY REFERENCES dbo.ApprovalRequests(id),
        actor_id NVARCHAR(50) NOT NULL,
        actor_name NVARCHAR(100) NOT NULL,
        action NVARCHAR(50) NOT NULL, -- 'SUBMITTED', 'APPROVED', 'REJECTED', 'RETURNED'
        comment NVARCHAR(500) NULL,
        timestamp DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- ------------------------------------------------------------------------------
-- 6. Table: Positions (Managed User / Requester Positions)
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.Positions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Positions (
        id NVARCHAR(50) PRIMARY KEY,
        name NVARCHAR(100) NOT NULL,
        created_by NVARCHAR(50) NULL,
        created_by_name NVARCHAR(100) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );

    EXEC(N'
        INSERT INTO dbo.Positions (id, name, created_by_name)
        VALUES
            (N''POS-DEFAULT-1'', N''ช่างซ่อมบำรุง'', N''System''),
            (N''POS-DEFAULT-2'', N''พนักงานคุมเครื่อง'', N''System'');
    ');
END;

-- Update legacy default label on existing deployments if unchanged
IF OBJECT_ID('dbo.Positions', 'U') IS NOT NULL
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.Positions WHERE id = N'POS-DEFAULT-2' AND name = N'พนักงานควบคุมเครื่องจักร')
       AND NOT EXISTS (SELECT 1 FROM dbo.Positions WHERE name = N'พนักงานคุมเครื่อง')
    BEGIN
        UPDATE dbo.Positions
        SET name = N'พนักงานคุมเครื่อง', updated_at = SYSUTCDATETIME()
        WHERE id = N'POS-DEFAULT-2';
    END;
END;

-- ------------------------------------------------------------------------------
-- 7. Table: ResponsibleAreas (Managed Responsible Areas linked to PD1/PD2 & Group)
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.ResponsibleAreas', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ResponsibleAreas (
        id NVARCHAR(50) PRIMARY KEY,
        name NVARCHAR(100) NOT NULL,
        main_area NVARCHAR(20) NOT NULL DEFAULT N'PD1',
        sub_group NVARCHAR(50) NOT NULL DEFAULT N'PD1 Pack',
        created_by NVARCHAR(50) NULL,
        created_by_name NVARCHAR(100) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );

    EXEC(N'
        INSERT INTO dbo.ResponsibleAreas (id, name, main_area, sub_group, created_by_name)
        VALUES
            (N''RA-DEFAULT-1'', N''PD1 Mix'', N''PD1'', N''PD1 Mix'', N''System''),
            (N''RA-DEFAULT-2'', N''PD1 Pack'', N''PD1'', N''PD1 Pack'', N''System'');
    ');
END;

-- ------------------------------------------------------------------------------
-- 8. Table: ReturnChecklistItems (Admin-managed Unlock & Return Key Checklist)
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.ReturnChecklistItems', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReturnChecklistItems (
        id NVARCHAR(50) PRIMARY KEY,
        label NVARCHAR(500) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        created_by NVARCHAR(50) NULL,
        created_by_name NVARCHAR(100) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );

    EXEC(N'
        INSERT INTO dbo.ReturnChecklistItems (id, label, sort_order, created_by_name)
        VALUES
            (N''verify_work_completed_and_tools_cleared'', N''งานซ่อมบำรุงเสร็จสมบูรณ์ เก็บเครื่องมือและวัสดุออกจากพื้นที่เครื่องจักรครบถ้วน'', 1, N''System''),
            (N''verify_personnel_safe_and_guards_restored'', N''ตรวจสอบความปลอดภัยพื้นที่ ไม่มีผู้ปฏิบัติงานในจุดอันตราย และติดตั้งฝาครอบ/การ์ดกลับครบแล้ว'', 2, N''System''),
            (N''verify_affected_notified_before_unlock'', N''แจ้งหัวหน้างาน/เจ้าของพื้นที่และผู้เกี่ยวข้องทุกคนก่อนปลดล็อกและจ่ายพลังงานกลับ'', 3, N''System''),
            (N''verify_lock_tag_removed_and_key_returned'', N''ปลดแม่กุญแจและป้ายเตือนออกจากจุดล็อกแล้ว พร้อมส่งคืนแม่กุญแจและลูกกุญแจครบถ้วนตรงรหัส'', 4, N''System''),
            (N''verify_equipment_stored_ready'', N''ตรวจสภาพอุปกรณ์ LOTOTO ไม่ชำรุด และจัดเก็บกลับเข้าตู้สถานีในสถานะพร้อมใช้งาน'', 5, N''System'');
    ');
END;

-- ------------------------------------------------------------------------------
-- 9. Table: Machines (Linked to WorkAreas: PD1/PD2 -> Pack/Mix -> Sub-Area)
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.Machines', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Machines (
        id NVARCHAR(50) PRIMARY KEY,
        name NVARCHAR(150) NOT NULL,
        work_area_id NVARCHAR(50) NULL,
        work_area_main NVARCHAR(20) NOT NULL DEFAULT N'PD1',
        work_area_group NVARCHAR(50) NOT NULL DEFAULT N'PD1 Pack',
        work_area_sub NVARCHAR(120) NOT NULL,
        description NVARCHAR(255) NULL,
        sort_order INT NOT NULL DEFAULT 0,
        created_by NVARCHAR(50) NULL,
        created_by_name NVARCHAR(100) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- ------------------------------------------------------------------------------
-- 10. Table: MachinePositionMappings (Machine -> Position -> Keys & Accessories)
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.MachinePositionMappings', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.MachinePositionMappings (
        id NVARCHAR(50) PRIMARY KEY,
        machine_id NVARCHAR(50) NOT NULL FOREIGN KEY REFERENCES dbo.Machines(id) ON DELETE CASCADE,
        position_name NVARCHAR(100) NOT NULL,      -- 'ช่างซ่อมบำรุง', 'พนักงานคุมเครื่อง'
        electric_keys NVARCHAR(MAX) NULL,          -- JSON array of blue electric lock labels
        pneumatic_keys NVARCHAR(MAX) NULL,         -- JSON array of yellow pneumatic lock labels
        accessories NVARCHAR(500) NULL,            -- JSON array of accessory labels e.g. ["ป้าย"]
        sort_order INT NOT NULL DEFAULT 0,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- ------------------------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Users_Username' AND object_id = OBJECT_ID('dbo.Users'))
    CREATE INDEX IX_Users_Username ON dbo.Users(username);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Users_Role' AND object_id = OBJECT_ID('dbo.Users'))
    CREATE INDEX IX_Users_Role ON dbo.Users(role);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Equipment_Code' AND object_id = OBJECT_ID('dbo.LototoEquipment'))
    CREATE INDEX IX_Equipment_Code ON dbo.LototoEquipment(lototo_code);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Equipment_Status' AND object_id = OBJECT_ID('dbo.LototoEquipment'))
    CREATE INDEX IX_Equipment_Status ON dbo.LototoEquipment(equipment_status);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Requests_Status' AND object_id = OBJECT_ID('dbo.ApprovalRequests'))
    CREATE INDEX IX_Requests_Status ON dbo.ApprovalRequests(approval_status);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Requests_LototoCode' AND object_id = OBJECT_ID('dbo.ApprovalRequests'))
    CREATE INDEX IX_Requests_LototoCode ON dbo.ApprovalRequests(lototo_code);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Requests_CreatedAt' AND object_id = OBJECT_ID('dbo.ApprovalRequests'))
    CREATE INDEX IX_Requests_CreatedAt ON dbo.ApprovalRequests(created_at DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_History_RequestId' AND object_id = OBJECT_ID('dbo.ApprovalHistory'))
    CREATE INDEX IX_History_RequestId ON dbo.ApprovalHistory(request_id, timestamp);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_WorkAreas_MainGroup' AND object_id = OBJECT_ID('dbo.WorkAreas'))
BEGIN
    EXEC(N'CREATE INDEX IX_WorkAreas_MainGroup ON dbo.WorkAreas(main_area, sub_group, name)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_WorkAreas_GroupName' AND object_id = OBJECT_ID('dbo.WorkAreas'))
BEGIN
    EXEC(N'CREATE UNIQUE INDEX UX_WorkAreas_GroupName ON dbo.WorkAreas(sub_group, name)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Requests_WorkAreaGroup' AND object_id = OBJECT_ID('dbo.ApprovalRequests'))
BEGIN
    EXEC(N'CREATE INDEX IX_Requests_WorkAreaGroup ON dbo.ApprovalRequests(work_area_main, work_area_group)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Positions_Name' AND object_id = OBJECT_ID('dbo.Positions'))
BEGIN
    EXEC(N'CREATE UNIQUE INDEX UX_Positions_Name ON dbo.Positions(name)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_ResponsibleAreas_Name' AND object_id = OBJECT_ID('dbo.ResponsibleAreas'))
BEGIN
    EXEC(N'CREATE UNIQUE INDEX UX_ResponsibleAreas_Name ON dbo.ResponsibleAreas(name)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Machines_WorkArea' AND object_id = OBJECT_ID('dbo.Machines'))
BEGIN
    EXEC(N'CREATE INDEX IX_Machines_WorkArea ON dbo.Machines(work_area_main, work_area_group, work_area_sub)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Machines_AreaName' AND object_id = OBJECT_ID('dbo.Machines'))
BEGIN
    EXEC(N'CREATE UNIQUE INDEX UX_Machines_AreaName ON dbo.Machines(work_area_group, work_area_sub, name)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MachinePosMap_Machine' AND object_id = OBJECT_ID('dbo.MachinePositionMappings'))
BEGIN
    EXEC(N'CREATE INDEX IX_MachinePosMap_Machine ON dbo.MachinePositionMappings(machine_id, sort_order)');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_MachinePosMap_MachinePos' AND object_id = OBJECT_ID('dbo.MachinePositionMappings'))
BEGIN
    EXEC(N'CREATE UNIQUE INDEX UX_MachinePosMap_MachinePos ON dbo.MachinePositionMappings(machine_id, position_name)');
END;

-- ------------------------------------------------------------------------------
-- One-time Data Migration: Move 'ท้ายไลน์ 1' and 'ท้ายไลน์ 2' into Pack sub-areas
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.SchemaMigrations', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.SchemaMigrations (
        migration_key NVARCHAR(100) PRIMARY KEY,
        applied_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

EXEC(N'
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE migration_key = N''20261217_move_tail_line_to_pack_subareas'')
BEGIN
    UPDATE w
    SET w.main_area = N''PD1'', w.sub_group = N''PD1 Pack'', w.updated_at = SYSUTCDATETIME()
    FROM dbo.WorkAreas w
    WHERE w.sub_group = N''ท้ายไลน์ 1''
      AND NOT EXISTS (
          SELECT 1 FROM dbo.WorkAreas existing
          WHERE existing.sub_group = N''PD1 Pack'' AND existing.name = w.name
      );

    UPDATE w
    SET w.main_area = N''PD2'', w.sub_group = N''PD2 Pack'', w.updated_at = SYSUTCDATETIME()
    FROM dbo.WorkAreas w
    WHERE w.sub_group = N''ท้ายไลน์ 2''
      AND NOT EXISTS (
          SELECT 1 FROM dbo.WorkAreas existing
          WHERE existing.sub_group = N''PD2 Pack'' AND existing.name = w.name
      );

    DELETE FROM dbo.WorkAreas WHERE sub_group IN (N''ท้ายไลน์ 1'', N''ท้ายไลน์ 2'');

    IF NOT EXISTS (SELECT 1 FROM dbo.WorkAreas WHERE sub_group = N''PD1 Pack'' AND name = N''ท้ายไลน์ 1'')
    BEGIN
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (N''WA-DEFAULT-TL1'', N''PD1'', N''PD1 Pack'', N''ท้ายไลน์ 1'', N''พื้นที่ย่อยท้ายไลน์ 1 ในกลุ่มงาน PD1 Pack'', N''System'');
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.WorkAreas WHERE sub_group = N''PD2 Pack'' AND name = N''ท้ายไลน์ 2'')
    BEGIN
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (N''WA-DEFAULT-TL2'', N''PD2'', N''PD2 Pack'', N''ท้ายไลน์ 2'', N''พื้นที่ย่อยท้ายไลน์ 2 ในกลุ่มงาน PD2 Pack'', N''System'');
    END;

    IF OBJECT_ID(''dbo.ResponsibleAreas'', ''U'') IS NOT NULL
    BEGIN
        UPDATE dbo.ResponsibleAreas
        SET main_area = N''PD1'', sub_group = N''PD1 Pack'', updated_at = SYSUTCDATETIME()
        WHERE sub_group = N''ท้ายไลน์ 1'';

        UPDATE dbo.ResponsibleAreas
        SET main_area = N''PD2'', sub_group = N''PD2 Pack'', updated_at = SYSUTCDATETIME()
        WHERE sub_group = N''ท้ายไลน์ 2'';
    END;

    INSERT INTO dbo.SchemaMigrations (migration_key)
    VALUES (N''20261217_move_tail_line_to_pack_subareas'');
END;
');

-- ------------------------------------------------------------------------------
-- One-time Data Migration: Seed Line Ice (PD1 Pack) Machines, Positions, Keys & Accessories
-- ------------------------------------------------------------------------------
EXEC(N'
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE migration_key = N''20261220_seed_line_ice_machines'')
BEGIN
    DECLARE @lineIceId NVARCHAR(50) = NULL;
    DECLARE @lineIceName NVARCHAR(120) = N''LINE ICE'';

    SELECT TOP 1
        @lineIceId = id,
        @lineIceName = name
    FROM dbo.WorkAreas
    WHERE sub_group = N''PD1 Pack''
      AND UPPER(REPLACE(LTRIM(RTRIM(name)), N'' '', N'''')) = N''LINEICE'';

    IF @lineIceId IS NULL
    BEGIN
        SET @lineIceId = N''WA-DEFAULT-LINE-ICE'';
        SET @lineIceName = N''LINE ICE'';
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (@lineIceId, N''PD1'', N''PD1 Pack'', @lineIceName, N''สายการผลิต Line Ice ในกลุ่มงาน PD1 Pack'', N''System'');
    END;

    -- Seed Line Ice electric keys (สีฟ้า) into LototoEquipment if not already present
    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 184'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E184'', N''E 184'', N''กุญแจไฟฟ้า E 184 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Vertical Lift'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 185'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E185'', N''E 185'', N''กุญแจไฟฟ้า E 185 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Vertical Lift'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 186'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E186'', N''E 186'', N''กุญแจไฟฟ้า E 186 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Vertical Lift'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 188'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E188'', N''E 188'', N''กุญแจไฟฟ้า E 188 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Weight checker'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 190'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E190'', N''E 190'', N''กุญแจไฟฟ้า E 190 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Case Sealer'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 191'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E191'', N''E 191'', N''กุญแจไฟฟ้า E 191 (สีฟ้า - Main Power)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Main Power'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 272'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E272'', N''E 272'', N''กุญแจไฟฟ้า E 272 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Weight checker'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 283'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E283'', N''E 283'', N''กุญแจไฟฟ้า E 283 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Overhead Conveyor'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 295'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINEICE-E295'', N''E 295'', N''กุญแจไฟฟ้า E 295 (สีฟ้า - Main Power)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE ICE'', N''AVAILABLE'', N''Line Ice - Overhead Conveyor Main Power'');

    -- 1. Weight checker Line Ice
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @lineIceName AND name = N''Weight checker Line Ice'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINEICE-1'', N''Weight checker Line Ice'', @lineIceId, N''PD1'', N''PD1 Pack'', @lineIceName, N''เครื่องตรวจสอบน้ำหนัก Line Ice'', 1, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINEICE-1-M'', N''MCH-LINEICE-1'', N''ช่างซ่อมบำรุง'', N''["E 191 (Main Power)","E 272","E 188"]'', N''[]'', N''["ป้าย"]'', 1),
            (N''MPM-LINEICE-1-O'', N''MCH-LINEICE-1'', N''พนักงานคุมเครื่อง'', N''["E 272","E 188"]'', N''[]'', N''[]'', 2);
    END;

    -- 2. Vertical Lift Line Ice
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @lineIceName AND name = N''Vertical Lift Line Ice'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINEICE-2'', N''Vertical Lift Line Ice'', @lineIceId, N''PD1'', N''PD1 Pack'', @lineIceName, N''เครื่องลิฟต์ลำเลียงแนวตั้ง Line Ice'', 2, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINEICE-2-M'', N''MCH-LINEICE-2'', N''ช่างซ่อมบำรุง'', N''["E 191 (Main Power)","E 184","E 185","E 186"]'', N''[]'', N''[]'', 1),
            (N''MPM-LINEICE-2-O'', N''MCH-LINEICE-2'', N''พนักงานคุมเครื่อง'', N''["E 184 (Main Power)","E 185","E 186"]'', N''[]'', N''[]'', 2);
    END;

    -- 3. Overhead Conveyor Line Ice
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @lineIceName AND name = N''Overhead Conveyor Line Ice'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINEICE-3'', N''Overhead Conveyor Line Ice'', @lineIceId, N''PD1'', N''PD1 Pack'', @lineIceName, N''สายพานลำเลียงด้านบน Line Ice'', 3, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINEICE-3-M'', N''MCH-LINEICE-3'', N''ช่างซ่อมบำรุง'', N''["E 295 (Main Power)","E 283"]'', N''[]'', N''[]'', 1),
            (N''MPM-LINEICE-3-O'', N''MCH-LINEICE-3'', N''พนักงานคุมเครื่อง'', N''["E 283"]'', N''[]'', N''[]'', 2);
    END;

    -- 4. Case Sealer Line Ice
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @lineIceName AND name = N''Case Sealer Line Ice'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINEICE-4'', N''Case Sealer Line Ice'', @lineIceId, N''PD1'', N''PD1 Pack'', @lineIceName, N''เครื่องปิดกล่อง Line Ice'', 4, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINEICE-4-M'', N''MCH-LINEICE-4'', N''ช่างซ่อมบำรุง'', N''["E 191 (Main Power)","E 190"]'', N''[]'', N''[]'', 1),
            (N''MPM-LINEICE-4-O'', N''MCH-LINEICE-4'', N''พนักงานคุมเครื่อง'', N''["E 190"]'', N''[]'', N''[]'', 2);
    END;

    INSERT INTO dbo.SchemaMigrations (migration_key)
    VALUES (N''20261220_seed_line_ice_machines'');
END;
');

-- ------------------------------------------------------------------------------
-- One-time Data Migration: Seed Line 1 (PD1 Pack) Machines, Positions & Keys
-- ------------------------------------------------------------------------------
EXEC(N'
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE migration_key = N''20261220_seed_line_1_machines'')
BEGIN
    DECLARE @line1Id NVARCHAR(50) = NULL;
    DECLARE @line1Name NVARCHAR(120) = N''LINE 1'';

    SELECT TOP 1
        @line1Id = id,
        @line1Name = name
    FROM dbo.WorkAreas
    WHERE sub_group = N''PD1 Pack''
      AND UPPER(REPLACE(LTRIM(RTRIM(name)), N'' '', N'''')) = N''LINE1'';

    IF @line1Id IS NULL
    BEGIN
        SET @line1Id = N''WA-DEFAULT-LINE-1'';
        SET @line1Name = N''LINE 1'';
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (@line1Id, N''PD1'', N''PD1 Pack'', @line1Name, N''สายการผลิต Line 1 ในกลุ่มงาน PD1 Pack'', N''System'');
    END;

    -- Seed Line 1 electric keys (สีฟ้า) into LototoEquipment if not already present
    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 49'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E49'', N''E 49'', N''กุญแจไฟฟ้า E 49 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Topack'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 82'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E82'', N''E 82'', N''กุญแจไฟฟ้า E 82 (สีฟ้า - Main Power)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Topack Main Power'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 192'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E192'', N''E 192'', N''กุญแจไฟฟ้า E 192 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Vertical Lift'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 193'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E193'', N''E 193'', N''กุญแจไฟฟ้า E 193 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Vertical Lift'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 194'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E194'', N''E 194'', N''กุญแจไฟฟ้า E 194 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Vertical Lift'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 196'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E196'', N''E 196'', N''กุญแจไฟฟ้า E 196 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Weight checker'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 198'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E198'', N''E 198'', N''กุญแจไฟฟ้า E 198 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Case Sealer'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 199'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E199'', N''E 199'', N''กุญแจไฟฟ้า E 199 (สีฟ้า - Main Power)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Main Power'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 273'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E273'', N''E 273'', N''กุญแจไฟฟ้า E 273 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Weight checker'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 284'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E284'', N''E 284'', N''กุญแจไฟฟ้า E 284 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Overhead Conveyor'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 294'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E294'', N''E 294'', N''กุญแจไฟฟ้า E 294 (สีฟ้า - Main Power)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Overhead Conveyor Main Power'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 301'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E301'', N''E 301'', N''กุญแจไฟฟ้า E 301 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Doody'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 302'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E302'', N''E 302'', N''กุญแจไฟฟ้า E 302 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Doody'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''E 321'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-E321'', N''E 321'', N''กุญแจไฟฟ้า E 321 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Doody'');

    -- Seed Line 1 pneumatic keys (สีเหลือง) into LototoEquipment if not already present
    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''V 39'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-V39'', N''V 39'', N''กุญแจลม V 39 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Topack'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''V 41'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-V41'', N''V 41'', N''กุญแจลม V 41 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Topack'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''V 66'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-V66'', N''V 66'', N''กุญแจลม V 66 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Doody'');

    IF NOT EXISTS (SELECT 1 FROM dbo.LototoEquipment WHERE UPPER(LTRIM(RTRIM(lototo_code))) = N''V 102'')
        INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
        VALUES (N''EQ-LINE1-V102'', N''V 102'', N''กุญแจลม V 102 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''PD1 Pack / LINE 1'', N''AVAILABLE'', N''Line 1 - Doody'');

    -- 1. Weight checker Line 1
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @line1Name AND name = N''Weight checker Line 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINE1-1'', N''Weight checker Line 1'', @line1Id, N''PD1'', N''PD1 Pack'', @line1Name, N''เครื่องตรวจสอบน้ำหนัก Line 1'', 1, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINE1-1-M'', N''MCH-LINE1-1'', N''ช่างซ่อมบำรุง'', N''["E 199 (Main Power)","E 273","E 196"]'', N''[]'', N''[]'', 1),
            (N''MPM-LINE1-1-O'', N''MCH-LINE1-1'', N''พนักงานคุมเครื่อง'', N''["E 273","E 196"]'', N''[]'', N''[]'', 2);
    END;

    -- 2. Doody Line 1
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @line1Name AND name = N''Doody Line 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINE1-2'', N''Doody Line 1'', @line1Id, N''PD1'', N''PD1 Pack'', @line1Name, N''เครื่อง Doody Line 1'', 2, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINE1-2-M'', N''MCH-LINE1-2'', N''ช่างซ่อมบำรุง'', N''["E 321","E 301","E 302"]'', N''["V 66","V 102"]'', N''[]'', 1),
            (N''MPM-LINE1-2-O'', N''MCH-LINE1-2'', N''พนักงานคุมเครื่อง'', N''["E 301","E 302"]'', N''["V 102"]'', N''[]'', 2);
    END;

    -- 3. Vertical Lift Line 1
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @line1Name AND name = N''Vertical Lift Line 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINE1-3'', N''Vertical Lift Line 1'', @line1Id, N''PD1'', N''PD1 Pack'', @line1Name, N''เครื่องลิฟต์ลำเลียงแนวตั้ง Line 1'', 3, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINE1-3-M'', N''MCH-LINE1-3'', N''ช่างซ่อมบำรุง'', N''["E 199 (Main Power)","E 192","E 193","E 194"]'', N''[]'', N''[]'', 1),
            (N''MPM-LINE1-3-O'', N''MCH-LINE1-3'', N''พนักงานคุมเครื่อง'', N''["E 192","E 193","E 194"]'', N''[]'', N''[]'', 2);
    END;

    -- 4. Line 1 Topack
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @line1Name AND name = N''Line 1 Topack'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINE1-4'', N''Line 1 Topack'', @line1Id, N''PD1'', N''PD1 Pack'', @line1Name, N''เครื่องบรรจุ Topack Line 1'', 4, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINE1-4-M'', N''MCH-LINE1-4'', N''ช่างซ่อมบำรุง'', N''["E 82 (Main Power)","E 49"]'', N''["V 39","V 41"]'', N''[]'', 1),
            (N''MPM-LINE1-4-O'', N''MCH-LINE1-4'', N''พนักงานคุมเครื่อง'', N''["E 49"]'', N''["V 41"]'', N''[]'', 2);
    END;

    -- 5. Overhead Conveyor Line 1
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @line1Name AND name = N''Overhead Conveyor Line 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINE1-5'', N''Overhead Conveyor Line 1'', @line1Id, N''PD1'', N''PD1 Pack'', @line1Name, N''สายพานลำเลียงด้านบน Line 1'', 5, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINE1-5-M'', N''MCH-LINE1-5'', N''ช่างซ่อมบำรุง'', N''["E 294 (Main Power)","E 284"]'', N''[]'', N''[]'', 1),
            (N''MPM-LINE1-5-O'', N''MCH-LINE1-5'', N''พนักงานคุมเครื่อง'', N''["E 284"]'', N''[]'', N''[]'', 2);
    END;

    -- 6. Case Sealer Line 1
    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Pack'' AND work_area_sub = @line1Name AND name = N''Case Sealer Line 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-LINE1-6'', N''Case Sealer Line 1'', @line1Id, N''PD1'', N''PD1 Pack'', @line1Name, N''เครื่องปิดกล่อง Line 1'', 6, N''System'');

        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order)
        VALUES
            (N''MPM-LINE1-6-M'', N''MCH-LINE1-6'', N''ช่างซ่อมบำรุง'', N''["E 199 (Main Power)","E 198"]'', N''[]'', N''[]'', 1),
            (N''MPM-LINE1-6-O'', N''MCH-LINE1-6'', N''พนักงานคุมเครื่อง'', N''["E 198"]'', N''[]'', N''[]'', 2);
    END;

    INSERT INTO dbo.SchemaMigrations (migration_key)
    VALUES (N''20261220_seed_line_1_machines'');
END;
');
