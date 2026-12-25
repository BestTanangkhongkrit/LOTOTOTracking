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

-- ------------------------------------------------------------------------------
-- One-time Data Migration: Seed Mix Ice (PD1 Mix) Machines, Positions & Keys
-- ------------------------------------------------------------------------------
EXEC(N'
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE migration_key = N''20261225_seed_mix_ice_machines'')
BEGIN
    DECLARE @mixIceId NVARCHAR(50) = NULL;
    DECLARE @mixIceName NVARCHAR(120) = N''Mix Ice'';

    SELECT TOP 1 @mixIceId = id, @mixIceName = name
    FROM dbo.WorkAreas
    WHERE sub_group = N''PD1 Mix''
      AND UPPER(REPLACE(REPLACE(LTRIM(RTRIM(name)), N'' '', N''''), N''-'', N'''')) = N''MIXICE'';

    IF @mixIceId IS NULL
    BEGIN
        SET @mixIceId = N''WA-DEFAULT-MIX-ICE'';
        SET @mixIceName = N''Mix Ice'';
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (@mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''พื้นที่ผสม Mix Ice ในกลุ่มงาน PD1 Mix'', N''System'');
    END;

    -- Seed Mix Ice keys (18 electric + 16 pneumatic)
    DECLARE @mixIceKeys TABLE (id NVARCHAR(50), code NVARCHAR(50), name NVARCHAR(150), category NVARCHAR(50), color NVARCHAR(30), notes NVARCHAR(255));
    INSERT INTO @mixIceKeys (id, code, name, category, color, notes) VALUES
        (N''EQ-MIXICE-E126'', N''E 126'', N''กุญแจไฟฟ้า E 126 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E127'', N''E 127'', N''กุญแจไฟฟ้า E 127 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E128'', N''E 128'', N''กุญแจไฟฟ้า E 128 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E129'', N''E 129'', N''กุญแจไฟฟ้า E 129 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E130'', N''E 130'', N''กุญแจไฟฟ้า E 130 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E131'', N''E 131'', N''กุญแจไฟฟ้า E 131 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E132'', N''E 132'', N''กุญแจไฟฟ้า E 132 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E133'', N''E 133'', N''กุญแจไฟฟ้า E 133 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E134'', N''E 134'', N''กุญแจไฟฟ้า E 134 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E135'', N''E 135'', N''กุญแจไฟฟ้า E 135 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E136'', N''E 136'', N''กุญแจไฟฟ้า E 136 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E137'', N''E 137'', N''กุญแจไฟฟ้า E 137 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E138'', N''E 138'', N''กุญแจไฟฟ้า E 138 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E139'', N''E 139'', N''กุญแจไฟฟ้า E 139 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E140'', N''E 140'', N''กุญแจไฟฟ้า E 140 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E141'', N''E 141'', N''กุญแจไฟฟ้า E 141 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E142'', N''E 142'', N''กุญแจไฟฟ้า E 142 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-E143'', N''E 143'', N''กุญแจไฟฟ้า E 143 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix Ice''),
        (N''EQ-MIXICE-V37'', N''V 37'', N''กุญแจลม V 37 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V71'', N''V 71'', N''กุญแจลม V 71 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V72'', N''V 72'', N''กุญแจลม V 72 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V74'', N''V 74'', N''กุญแจลม V 74 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V75'', N''V 75'', N''กุญแจลม V 75 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V76'', N''V 76'', N''กุญแจลม V 76 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V78'', N''V 78'', N''กุญแจลม V 78 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V79'', N''V 79'', N''กุญแจลม V 79 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V80'', N''V 80'', N''กุญแจลม V 80 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V81'', N''V 81'', N''กุญแจลม V 81 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V82'', N''V 82'', N''กุญแจลม V 82 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V83'', N''V 83'', N''กุญแจลม V 83 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V84'', N''V 84'', N''กุญแจลม V 84 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V85'', N''V 85'', N''กุญแจลม V 85 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V86'', N''V 86'', N''กุญแจลม V 86 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice''),
        (N''EQ-MIXICE-V87'', N''V 87'', N''กุญแจลม V 87 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix Ice'');

    INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
    SELECT k.id, k.code, k.name, k.category, k.color, N''PD1 Mix / Mix Ice'', N''AVAILABLE'', k.notes
    FROM @mixIceKeys k
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.LototoEquipment e
        WHERE UPPER(REPLACE(LTRIM(RTRIM(e.lototo_code)), N'' '', N'''')) = UPPER(REPLACE(k.code, N'' '', N''''))
    );

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''ชุดจ่ายส่วนผสม (Stl07)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-1'', N''ชุดจ่ายส่วนผสม (Stl07)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''ชุดจ่ายส่วนผสม (Stl07) - Mix Ice'', 1, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-1-M'', N''MCH-MIXICE-1'', N''ช่างซ่อมบำรุง'', N''["E 126","E 133","E 134"]'', N''["V 37","V 82","V 83","V 84","V 85"]'', N''[]'', 1),
            (N''MPM-MIXICE-1-O'', N''MCH-MIXICE-1'', N''พนักงานคุมเครื่อง'', N''["E 126","E 133","E 134"]'', N''["V 37","V 82","V 83","V 84","V 85"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''Main Control Ice Coffee (Mixer)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-2'', N''Main Control Ice Coffee (Mixer)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''Main Control Ice Coffee (Mixer) - Mix Ice'', 2, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-2-M'', N''MCH-MIXICE-2'', N''ช่างซ่อมบำรุง'', N''["E 126","E 127"]'', N''["V 37","V 71","V 72"]'', N''[]'', 1),
            (N''MPM-MIXICE-2-O'', N''MCH-MIXICE-2'', N''พนักงานคุมเครื่อง'', N''["E 126","E 127"]'', N''["V 37","V 71","V 72"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''ชุดเทส่วนผสม (Creamer)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-3'', N''ชุดเทส่วนผสม (Creamer)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''ชุดเทส่วนผสม (Creamer) - Mix Ice'', 3, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-3-M'', N''MCH-MIXICE-3'', N''ช่างซ่อมบำรุง'', N''["E 126","E 135","E 136"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIXICE-3-O'', N''MCH-MIXICE-3'', N''พนักงานคุมเครื่อง'', N''["E 126","E 135","E 136"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''ชุดจ่ายส่วนผสม (Sugar)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-4'', N''ชุดจ่ายส่วนผสม (Sugar)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''ชุดจ่ายส่วนผสม (Sugar) - Mix Ice'', 4, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-4-M'', N''MCH-MIXICE-4'', N''ช่างซ่อมบำรุง'', N''["E 126","E 130","E 131","E 132"]'', N''["V 37","V 78","V 79","V 80","V 81"]'', N''[]'', 1),
            (N''MPM-MIXICE-4-O'', N''MCH-MIXICE-4'', N''พนักงานคุมเครื่อง'', N''["E 126","E 130","E 131","E 132"]'', N''["V 37","V 78","V 79","V 80","V 81"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''ชุดเทส่วนผสม (Stl07)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-5'', N''ชุดเทส่วนผสม (Stl07)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''ชุดเทส่วนผสม (Stl07) - Mix Ice'', 5, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-5-M'', N''MCH-MIXICE-5'', N''ช่างซ่อมบำรุง'', N''["E 126","E 139","E 140"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIXICE-5-O'', N''MCH-MIXICE-5'', N''พนักงานคุมเครื่อง'', N''["E 126","E 139","E 140"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''เครื่องดูดฝุ่น (Dust Collector)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-6'', N''เครื่องดูดฝุ่น (Dust Collector)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''เครื่องดูดฝุ่น (Dust Collector) - Mix Ice'', 6, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-6-M'', N''MCH-MIXICE-6'', N''ช่างซ่อมบำรุง'', N''["E 126","E 141"]'', N''["V 37","V 86"]'', N''[]'', 1),
            (N''MPM-MIXICE-6-O'', N''MCH-MIXICE-6'', N''พนักงานคุมเครื่อง'', N''["E 126","E 141"]'', N''["V 37","V 86"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''ชุดจ่ายส่วนผสม (Creamer)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-7'', N''ชุดจ่ายส่วนผสม (Creamer)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''ชุดจ่ายส่วนผสม (Creamer) - Mix Ice'', 7, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-7-M'', N''MCH-MIXICE-7'', N''ช่างซ่อมบำรุง'', N''["E 126","E 128","E 129"]'', N''["V 37","V 74","V 75","V 76"]'', N''[]'', 1),
            (N''MPM-MIXICE-7-O'', N''MCH-MIXICE-7'', N''พนักงานคุมเครื่อง'', N''["E 126","E 128","E 129"]'', N''["V 37","V 74","V 75","V 76"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''เครื่อง Vacuum Ice Coffee'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-8'', N''เครื่อง Vacuum Ice Coffee'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''เครื่อง Vacuum Ice Coffee - Mix Ice'', 8, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-8-M'', N''MCH-MIXICE-8'', N''ช่างซ่อมบำรุง'', N''["E 126","E 142","E 143"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIXICE-8-O'', N''MCH-MIXICE-8'', N''พนักงานคุมเครื่อง'', N''["E 126","E 142","E 143"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''ชุดชั่งน้ำหนัก (Weighting Hopper)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-9'', N''ชุดชั่งน้ำหนัก (Weighting Hopper)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''ชุดชั่งน้ำหนัก (Weighting Hopper) - Mix Ice'', 9, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-9-M'', N''MCH-MIXICE-9'', N''ช่างซ่อมบำรุง'', N''[]'', N''["V 37","V 87"]'', N''[]'', 1),
            (N''MPM-MIXICE-9-O'', N''MCH-MIXICE-9'', N''พนักงานคุมเครื่อง'', N''[]'', N''["V 37","V 87"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mixIceName AND name = N''ชุดเทส่วนผสม (Sugar)'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIXICE-10'', N''ชุดเทส่วนผสม (Sugar)'', @mixIceId, N''PD1'', N''PD1 Mix'', @mixIceName, N''ชุดเทส่วนผสม (Sugar) - Mix Ice'', 10, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIXICE-10-M'', N''MCH-MIXICE-10'', N''ช่างซ่อมบำรุง'', N''["E 126","E 137","E 138"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIXICE-10-O'', N''MCH-MIXICE-10'', N''พนักงานคุมเครื่อง'', N''["E 126","E 137","E 138"]'', N''[]'', N''[]'', 2);
    END;

    INSERT INTO dbo.SchemaMigrations (migration_key)
    VALUES (N''20261225_seed_mix_ice_machines'');
END;
');

-- ------------------------------------------------------------------------------
-- One-time Data Migration: Seed Mix 1-2 (PD1 Mix) Machines, Positions & Keys
-- ------------------------------------------------------------------------------
EXEC(N'
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE migration_key = N''20261225_seed_mix_1_2_machines'')
BEGIN
    DECLARE @mix12Id NVARCHAR(50) = NULL;
    DECLARE @mix12Name NVARCHAR(120) = N''Mix 1-2'';

    SELECT TOP 1 @mix12Id = id, @mix12Name = name
    FROM dbo.WorkAreas
    WHERE sub_group = N''PD1 Mix''
      AND UPPER(REPLACE(REPLACE(LTRIM(RTRIM(name)), N'' '', N''''), N''-'', N'''')) = N''MIX12'';

    IF @mix12Id IS NULL
    BEGIN
        SET @mix12Id = N''WA-DEFAULT-MIX-1-2'';
        SET @mix12Name = N''Mix 1-2'';
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (@mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''พื้นที่ผสม Mix 1-2 ในกลุ่มงาน PD1 Mix'', N''System'');
    END;

    DECLARE @mix12Keys TABLE (id NVARCHAR(50), code NVARCHAR(50), name NVARCHAR(150), category NVARCHAR(50), color NVARCHAR(30), notes NVARCHAR(255));
    INSERT INTO @mix12Keys (id, code, name, category, color, notes) VALUES
        (N''EQ-MIX12-E1'', N''E 1'', N''กุญแจไฟฟ้า E 1 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E2'', N''E 2'', N''กุญแจไฟฟ้า E 2 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E3'', N''E 3'', N''กุญแจไฟฟ้า E 3 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E4'', N''E 4'', N''กุญแจไฟฟ้า E 4 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E5'', N''E 5'', N''กุญแจไฟฟ้า E 5 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E6'', N''E 6'', N''กุญแจไฟฟ้า E 6 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E7'', N''E 7'', N''กุญแจไฟฟ้า E 7 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E9'', N''E 9'', N''กุญแจไฟฟ้า E 9 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E10'', N''E 10'', N''กุญแจไฟฟ้า E 10 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E14'', N''E 14'', N''กุญแจไฟฟ้า E 14 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E15'', N''E 15'', N''กุญแจไฟฟ้า E 15 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E31'', N''E 31'', N''กุญแจไฟฟ้า E 31 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E321'', N''E 321'', N''กุญแจไฟฟ้า E 321 (สีฟ้า - Main Control DB DOODY LINE X-4)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2 - Main Control DB DOODY LINE X-4''),
        (N''EQ-MIX12-E325'', N''E 325'', N''กุญแจไฟฟ้า E 325 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-E326'', N''E 326'', N''กุญแจไฟฟ้า E 326 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 1-2''),
        (N''EQ-MIX12-V1'', N''V 1'', N''กุญแจลม V 1 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V2'', N''V 2'', N''กุญแจลม V 2 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V3'', N''V 3'', N''กุญแจลม V 3 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V4'', N''V 4'', N''กุญแจลม V 4 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V5'', N''V 5'', N''กุญแจลม V 5 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V6'', N''V 6'', N''กุญแจลม V 6 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V7'', N''V 7'', N''กุญแจลม V 7 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V8'', N''V 8'', N''กุญแจลม V 8 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V9'', N''V 9'', N''กุญแจลม V 9 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V33'', N''V 33'', N''กุญแจลม V 33 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2''),
        (N''EQ-MIX12-V95'', N''V 95'', N''กุญแจลม V 95 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 1-2'');

    INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
    SELECT k.id, k.code, k.name, k.category, k.color, N''PD1 Mix / Mix 1-2'', N''AVAILABLE'', k.notes
    FROM @mix12Keys k
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.LototoEquipment e
        WHERE UPPER(REPLACE(LTRIM(RTRIM(e.lototo_code)), N'' '', N'''')) = UPPER(REPLACE(k.code, N'' '', N''''))
    );

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''Mix 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-1'', N''Mix 1'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''เครื่องผสม Mix 1'', 1, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-1-M'', N''MCH-MIX12-1'', N''ช่างซ่อมบำรุง'', N''["E 1","E 2","E 3"]'', N''["V 1","V 2","V 3"]'', N''[]'', 1),
            (N''MPM-MIX12-1-O'', N''MCH-MIX12-1'', N''พนักงานคุมเครื่อง'', N''["E 2","E 3"]'', N''["V 2","V 3"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''เครื่อง C7 Mixer 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-2'', N''เครื่อง C7 Mixer 1'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''เครื่อง C7 Mixer 1'', 2, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-2-M'', N''MCH-MIX12-2'', N''ช่างซ่อมบำรุง'', N''["E 1","E 3"]'', N''["V 1"]'', N''[]'', 1),
            (N''MPM-MIX12-2-O'', N''MCH-MIX12-2'', N''พนักงานคุมเครื่อง'', N''["E 3"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''Mix 2'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-3'', N''Mix 2'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''เครื่องผสม Mix 2'', 3, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-3-M'', N''MCH-MIX12-3'', N''ช่างซ่อมบำรุง'', N''["E 1","E 14","E 15"]'', N''["V 1","V 9","V 33"]'', N''[]'', 1),
            (N''MPM-MIX12-3-O'', N''MCH-MIX12-3'', N''พนักงานคุมเครื่อง'', N''["E 14","E 15"]'', N''["V 9","V 33"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''เครื่อง C14 Mixer 2'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-4'', N''เครื่อง C14 Mixer 2'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''เครื่อง C14 Mixer 2'', 4, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-4-M'', N''MCH-MIX12-4'', N''ช่างซ่อมบำรุง'', N''["E 1","E 15"]'', N''["V 1"]'', N''[]'', 1),
            (N''MPM-MIX12-4-O'', N''MCH-MIX12-4'', N''พนักงานคุมเครื่อง'', N''["E 15"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''Storage Tank (RM) Mix 1-2'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-5'', N''Storage Tank (RM) Mix 1-2'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''Storage Tank (RM) Mix 1-2'', 5, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-5-M'', N''MCH-MIX12-5'', N''ช่างซ่อมบำรุง'', N''["E 1","E 4","E 5","E 6","E 7","E 9","E 10","E 31"]'', N''["V 1","V 3","V 4","V 5","V 6","V 7","V 8"]'', N''[]'', 1),
            (N''MPM-MIX12-5-O'', N''MCH-MIX12-5'', N''พนักงานคุมเครื่อง'', N''["E 4","E 5","E 6","E 7","E 9","E 10","E 31"]'', N''["V 3","V 4","V 5","V 6","V 7","V 8"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''Screw Feeder Mix 1'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-6'', N''Screw Feeder Mix 1'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''Screw Feeder Mix 1'', 6, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-6-M'', N''MCH-MIX12-6'', N''ช่างซ่อมบำรุง'', N''["E 321 (Main Control DB DOODY LINE X-4)","E 325"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIX12-6-O'', N''MCH-MIX12-6'', N''พนักงานคุมเครื่อง'', N''["E 325"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''Screw Feeder Mix 2'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-7'', N''Screw Feeder Mix 2'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''Screw Feeder Mix 2'', 7, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-7-M'', N''MCH-MIX12-7'', N''ช่างซ่อมบำรุง'', N''["E 321 (Main Control DB DOODY LINE X-4)","E 326"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIX12-7-O'', N''MCH-MIX12-7'', N''พนักงานคุมเครื่อง'', N''["E 326"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix12Name AND name = N''Dust Collector Mixer 1-2'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX12-8'', N''Dust Collector Mixer 1-2'', @mix12Id, N''PD1'', N''PD1 Mix'', @mix12Name, N''Dust Collector Mixer 1-2'', 8, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX12-8-M'', N''MCH-MIX12-8'', N''ช่างซ่อมบำรุง'', N''["E 1"]'', N''["V 1","V 95"]'', N''[]'', 1),
            (N''MPM-MIX12-8-O'', N''MCH-MIX12-8'', N''พนักงานคุมเครื่อง'', N''[]'', N''["V 95"]'', N''[]'', 2);
    END;

    INSERT INTO dbo.SchemaMigrations (migration_key)
    VALUES (N''20261225_seed_mix_1_2_machines'');
END;
');

-- ------------------------------------------------------------------------------
-- One-time Data Migration: Seed Mix 3 (PD1 Mix) Machines, Positions & Keys
-- ------------------------------------------------------------------------------
EXEC(N'
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE migration_key = N''20261225_seed_mix_3_machines'')
BEGIN
    DECLARE @mix3Id NVARCHAR(50) = NULL;
    DECLARE @mix3Name NVARCHAR(120) = N''Mix 3'';

    SELECT TOP 1 @mix3Id = id, @mix3Name = name
    FROM dbo.WorkAreas
    WHERE sub_group = N''PD1 Mix''
      AND UPPER(REPLACE(REPLACE(LTRIM(RTRIM(name)), N'' '', N''''), N''-'', N'''')) = N''MIX3'';

    IF @mix3Id IS NULL
    BEGIN
        SET @mix3Id = N''WA-DEFAULT-MIX-3'';
        SET @mix3Name = N''Mix 3'';
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (@mix3Id, N''PD1'', N''PD1 Mix'', @mix3Name, N''พื้นที่ผสม Mix 3 ในกลุ่มงาน PD1 Mix'', N''System'');
    END;

    DECLARE @mix3Keys TABLE (id NVARCHAR(50), code NVARCHAR(50), name NVARCHAR(150), category NVARCHAR(50), color NVARCHAR(30), notes NVARCHAR(255));
    INSERT INTO @mix3Keys (id, code, name, category, color, notes) VALUES
        (N''EQ-MIX3-E17'', N''E 17'', N''กุญแจไฟฟ้า E 17 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E18'', N''E 18'', N''กุญแจไฟฟ้า E 18 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E19'', N''E 19'', N''กุญแจไฟฟ้า E 19 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E21'', N''E 21'', N''กุญแจไฟฟ้า E 21 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E22'', N''E 22'', N''กุญแจไฟฟ้า E 22 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E23'', N''E 23'', N''กุญแจไฟฟ้า E 23 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E24'', N''E 24'', N''กุญแจไฟฟ้า E 24 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E25'', N''E 25'', N''กุญแจไฟฟ้า E 25 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E27'', N''E 27'', N''กุญแจไฟฟ้า E 27 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-E322'', N''E 322'', N''กุญแจไฟฟ้า E 322 (สีฟ้า - Main Control DB DOODY LINE 5-9)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3 - Main Control DB DOODY LINE 5-9''),
        (N''EQ-MIX3-E327'', N''E 327'', N''กุญแจไฟฟ้า E 327 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 3''),
        (N''EQ-MIX3-V10'', N''V 10'', N''กุญแจลม V 10 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V11'', N''V 11'', N''กุญแจลม V 11 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V12'', N''V 12'', N''กุญแจลม V 12 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V13'', N''V 13'', N''กุญแจลม V 13 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V14'', N''V 14'', N''กุญแจลม V 14 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V15'', N''V 15'', N''กุญแจลม V 15 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V16'', N''V 16'', N''กุญแจลม V 16 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V17'', N''V 17'', N''กุญแจลม V 17 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V18'', N''V 18'', N''กุญแจลม V 18 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V19'', N''V 19'', N''กุญแจลม V 19 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V20'', N''V 20'', N''กุญแจลม V 20 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V96'', N''V 96'', N''กุญแจลม V 96 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3''),
        (N''EQ-MIX3-V98'', N''V 98'', N''กุญแจลม V 98 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 3'');

    INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
    SELECT k.id, k.code, k.name, k.category, k.color, N''PD1 Mix / Mix 3'', N''AVAILABLE'', k.notes
    FROM @mix3Keys k
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.LototoEquipment e
        WHERE UPPER(REPLACE(LTRIM(RTRIM(e.lototo_code)), N'' '', N'''')) = UPPER(REPLACE(k.code, N'' '', N''''))
    );

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix3Name AND name = N''Mix 3'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX3-1'', N''Mix 3'', @mix3Id, N''PD1'', N''PD1 Mix'', @mix3Name, N''เครื่องผสม Mix 3'', 1, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX3-1-M'', N''MCH-MIX3-1'', N''ช่างซ่อมบำรุง'', N''["E 17","E 27"]'', N''["V 16","V 17","V 19"]'', N''[]'', 1),
            (N''MPM-MIX3-1-O'', N''MCH-MIX3-1'', N''พนักงานคุมเครื่อง'', N''["E 27"]'', N''["V 17","V 19"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix3Name AND name = N''Storage Tank (RM) Mix 3'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX3-2'', N''Storage Tank (RM) Mix 3'', @mix3Id, N''PD1'', N''PD1 Mix'', @mix3Name, N''Storage Tank (RM) Mix 3'', 2, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX3-2-M'', N''MCH-MIX3-2'', N''ช่างซ่อมบำรุง'', N''["E 17","E 18","E 19","E 21","E 22","E 23","E 24","E 25"]'', N''["V 16","V 10","V 11","V 12","V 13","V 14","V 15","V 18"]'', N''[]'', 1),
            (N''MPM-MIX3-2-O'', N''MCH-MIX3-2'', N''พนักงานคุมเครื่อง'', N''["E 18","E 19","E 21","E 22","E 23","E 24","E 25"]'', N''["V 10","V 11","V 12","V 13","V 14","V 15","V 18"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix3Name AND name = N''Screw Feeder Mix 3'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX3-3'', N''Screw Feeder Mix 3'', @mix3Id, N''PD1'', N''PD1 Mix'', @mix3Name, N''Screw Feeder Mix 3'', 3, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX3-3-M'', N''MCH-MIX3-3'', N''ช่างซ่อมบำรุง'', N''["E 322 (Main Control DB DOODY LINE 5-9)","E 327"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIX3-3-O'', N''MCH-MIX3-3'', N''พนักงานคุมเครื่อง'', N''["E 327"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix3Name AND name = N''เครื่อง C8 Mixer 3'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX3-4'', N''เครื่อง C8 Mixer 3'', @mix3Id, N''PD1'', N''PD1 Mix'', @mix3Name, N''เครื่อง C8 Mixer 3'', 4, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX3-4-M'', N''MCH-MIX3-4'', N''ช่างซ่อมบำรุง'', N''["E 17"]'', N''["V 16","V 20","V 98"]'', N''[]'', 1),
            (N''MPM-MIX3-4-O'', N''MCH-MIX3-4'', N''พนักงานคุมเครื่อง'', N''[]'', N''["V 20","V 98"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix3Name AND name = N''Dust Collector Mixer 3'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX3-5'', N''Dust Collector Mixer 3'', @mix3Id, N''PD1'', N''PD1 Mix'', @mix3Name, N''Dust Collector Mixer 3'', 5, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX3-5-M'', N''MCH-MIX3-5'', N''ช่างซ่อมบำรุง'', N''["E 17"]'', N''["V 16","V 96"]'', N''[]'', 1),
            (N''MPM-MIX3-5-O'', N''MCH-MIX3-5'', N''พนักงานคุมเครื่อง'', N''[]'', N''["V 96"]'', N''[]'', 2);
    END;

    INSERT INTO dbo.SchemaMigrations (migration_key)
    VALUES (N''20261225_seed_mix_3_machines'');
END;
');

-- ------------------------------------------------------------------------------
-- One-time Data Migration: Seed Mix 4 (PD1 Mix) Machines, Positions & Keys
-- ------------------------------------------------------------------------------
EXEC(N'
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE migration_key = N''20261225_seed_mix_4_machines'')
BEGIN
    DECLARE @mix4Id NVARCHAR(50) = NULL;
    DECLARE @mix4Name NVARCHAR(120) = N''Mix 4'';

    SELECT TOP 1 @mix4Id = id, @mix4Name = name
    FROM dbo.WorkAreas
    WHERE sub_group = N''PD1 Mix''
      AND UPPER(REPLACE(REPLACE(LTRIM(RTRIM(name)), N'' '', N''''), N''-'', N'''')) = N''MIX4'';

    IF @mix4Id IS NULL
    BEGIN
        SET @mix4Id = N''WA-DEFAULT-MIX-4'';
        SET @mix4Name = N''Mix 4'';
        INSERT INTO dbo.WorkAreas (id, main_area, sub_group, name, description, created_by_name)
        VALUES (@mix4Id, N''PD1'', N''PD1 Mix'', @mix4Name, N''พื้นที่ผสม Mix 4 ในกลุ่มงาน PD1 Mix'', N''System'');
    END;

    DECLARE @mix4Keys TABLE (id NVARCHAR(50), code NVARCHAR(50), name NVARCHAR(150), category NVARCHAR(50), color NVARCHAR(30), notes NVARCHAR(255));
    INSERT INTO @mix4Keys (id, code, name, category, color, notes) VALUES
        (N''EQ-MIX4-E29'', N''E 29'', N''กุญแจไฟฟ้า E 29 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E34'', N''E 34'', N''กุญแจไฟฟ้า E 34 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E35'', N''E 35'', N''กุญแจไฟฟ้า E 35 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E36'', N''E 36'', N''กุญแจไฟฟ้า E 36 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E37'', N''E 37'', N''กุญแจไฟฟ้า E 37 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E38'', N''E 38'', N''กุญแจไฟฟ้า E 38 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E39'', N''E 39'', N''กุญแจไฟฟ้า E 39 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E40'', N''E 40'', N''กุญแจไฟฟ้า E 40 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E41'', N''E 41'', N''กุญแจไฟฟ้า E 41 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E116'', N''E 116'', N''กุญแจไฟฟ้า E 116 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-E322'', N''E 322'', N''กุญแจไฟฟ้า E 322 (สีฟ้า - Main Control DB DOODY LINE 5-9)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4 - Main Control DB DOODY LINE 5-9''),
        (N''EQ-MIX4-E328'', N''E 328'', N''กุญแจไฟฟ้า E 328 (สีฟ้า)'', N''กุญแจไฟฟ้า'', N''สีฟ้า'', N''Mix 4''),
        (N''EQ-MIX4-V21'', N''V 21'', N''กุญแจลม V 21 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V22'', N''V 22'', N''กุญแจลม V 22 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V23'', N''V 23'', N''กุญแจลม V 23 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V24'', N''V 24'', N''กุญแจลม V 24 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V26'', N''V 26'', N''กุญแจลม V 26 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V27'', N''V 27'', N''กุญแจลม V 27 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V28'', N''V 28'', N''กุญแจลม V 28 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V29'', N''V 29'', N''กุญแจลม V 29 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V30'', N''V 30'', N''กุญแจลม V 30 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V31'', N''V 31'', N''กุญแจลม V 31 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V32'', N''V 32'', N''กุญแจลม V 32 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V97'', N''V 97'', N''กุญแจลม V 97 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4''),
        (N''EQ-MIX4-V99'', N''V 99'', N''กุญแจลม V 99 (สีเหลือง)'', N''กุญแจลม'', N''สีเหลือง'', N''Mix 4'');

    INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, notes)
    SELECT k.id, k.code, k.name, k.category, k.color, N''PD1 Mix / Mix 4'', N''AVAILABLE'', k.notes
    FROM @mix4Keys k
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.LototoEquipment e
        WHERE UPPER(REPLACE(LTRIM(RTRIM(e.lototo_code)), N'' '', N'''')) = UPPER(REPLACE(k.code, N'' '', N''''))
    );

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix4Name AND name = N''Mix 4'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX4-1'', N''Mix 4'', @mix4Id, N''PD1'', N''PD1 Mix'', @mix4Name, N''เครื่องผสม Mix 4'', 1, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX4-1-M'', N''MCH-MIX4-1'', N''ช่างซ่อมบำรุง'', N''["E 29","E 41"]'', N''["V 30","V 27","V 31"]'', N''[]'', 1),
            (N''MPM-MIX4-1-O'', N''MCH-MIX4-1'', N''พนักงานคุมเครื่อง'', N''["E 41"]'', N''["V 27","V 31"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix4Name AND name = N''Storage Tank (RM) Mix 4'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX4-2'', N''Storage Tank (RM) Mix 4'', @mix4Id, N''PD1'', N''PD1 Mix'', @mix4Name, N''Storage Tank (RM) Mix 4'', 2, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX4-2-M'', N''MCH-MIX4-2'', N''ช่างซ่อมบำรุง'', N''["E 29","E 34","E 35","E 36","E 37","E 38","E 39","E 40"]'', N''["V 30","V 21","V 22","V 23","V 24","V 26","V 28","V 29"]'', N''[]'', 1),
            (N''MPM-MIX4-2-O'', N''MCH-MIX4-2'', N''พนักงานคุมเครื่อง'', N''["E 34","E 35","E 36","E 37","E 38","E 39","E 40"]'', N''["V 21","V 22","V 23","V 24","V 26","V 28","V 29"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix4Name AND name = N''Screw Feeder Mix 4'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX4-3'', N''Screw Feeder Mix 4'', @mix4Id, N''PD1'', N''PD1 Mix'', @mix4Name, N''Screw Feeder Mix 4'', 3, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX4-3-M'', N''MCH-MIX4-3'', N''ช่างซ่อมบำรุง'', N''["E 322 (Main Control DB DOODY LINE 5-9)","E 328"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIX4-3-O'', N''MCH-MIX4-3'', N''พนักงานคุมเครื่อง'', N''["E 328"]'', N''[]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix4Name AND name = N''เครื่อง C8 Mixer 4'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX4-4'', N''เครื่อง C8 Mixer 4'', @mix4Id, N''PD1'', N''PD1 Mix'', @mix4Name, N''เครื่อง C8 Mixer 4'', 4, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX4-4-M'', N''MCH-MIX4-4'', N''ช่างซ่อมบำรุง'', N''["E 29"]'', N''["V 30","V 99","V 32"]'', N''[]'', 1),
            (N''MPM-MIX4-4-O'', N''MCH-MIX4-4'', N''พนักงานคุมเครื่อง'', N''[]'', N''["V 99","V 32"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix4Name AND name = N''Dust Collector Mixer 4'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX4-5'', N''Dust Collector Mixer 4'', @mix4Id, N''PD1'', N''PD1 Mix'', @mix4Name, N''Dust Collector Mixer 4'', 5, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX4-5-M'', N''MCH-MIX4-5'', N''ช่างซ่อมบำรุง'', N''["E 29"]'', N''["V 30","V 97"]'', N''[]'', 1),
            (N''MPM-MIX4-5-O'', N''MCH-MIX4-5'', N''พนักงานคุมเครื่อง'', N''[]'', N''["V 97"]'', N''[]'', 2);
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.Machines WHERE work_area_group = N''PD1 Mix'' AND work_area_sub = @mix4Name AND name = N''Dust Collector Rework Station'')
    BEGIN
        INSERT INTO dbo.Machines (id, name, work_area_id, work_area_main, work_area_group, work_area_sub, description, sort_order, created_by_name)
        VALUES (N''MCH-MIX4-6'', N''Dust Collector Rework Station'', @mix4Id, N''PD1'', N''PD1 Mix'', @mix4Name, N''Dust Collector Rework Station - Mix 4'', 6, N''System'');
        INSERT INTO dbo.MachinePositionMappings (id, machine_id, position_name, electric_keys, pneumatic_keys, accessories, sort_order) VALUES
            (N''MPM-MIX4-6-M'', N''MCH-MIX4-6'', N''ช่างซ่อมบำรุง'', N''["E 116"]'', N''[]'', N''[]'', 1),
            (N''MPM-MIX4-6-O'', N''MCH-MIX4-6'', N''พนักงานคุมเครื่อง'', N''["E 116"]'', N''[]'', N''[]'', 2);
    END;

    INSERT INTO dbo.SchemaMigrations (migration_key)
    VALUES (N''20261225_seed_mix_4_machines'');
END;
');
