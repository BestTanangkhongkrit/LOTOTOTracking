-- ==============================================================================
-- Microsoft Azure SQL Database / SQL Server Schema
-- System: LOTOTO (Lockout / Tagout / Tryout) Safety Management Web Application
-- ==============================================================================

-- Drop tables if they exist (for clean deployment / migrations)
IF OBJECT_ID('dbo.ApprovalHistory', 'U') IS NOT NULL DROP TABLE dbo.ApprovalHistory;
IF OBJECT_ID('dbo.ApprovalRequests', 'U') IS NOT NULL DROP TABLE dbo.ApprovalRequests;
IF OBJECT_ID('dbo.LototoEquipment', 'U') IS NOT NULL DROP TABLE dbo.LototoEquipment;
IF OBJECT_ID('dbo.Users', 'U') IS NOT NULL DROP TABLE dbo.Users;

-- ------------------------------------------------------------------------------
-- 1. Table: Users (ตารางข้อมูลผู้ใช้งาน / เจ้าหน้าที่)
-- ------------------------------------------------------------------------------
CREATE TABLE dbo.Users (
    id NVARCHAR(50) PRIMARY KEY,
    username NVARCHAR(50) NOT NULL UNIQUE,
    password_hash NVARCHAR(255) NOT NULL,
    name NVARCHAR(100) NOT NULL,              -- ชื่อ (Required field)
    position NVARCHAR(100) NOT NULL,          -- ตำแหน่ง (Required field)
    responsible_area NVARCHAR(100) NOT NULL,  -- พื้นที่รับผิดชอบ (Required field)
    role NVARCHAR(20) NOT NULL DEFAULT 'OPERATOR', -- 'OPERATOR', 'APPROVER', 'ADMIN'
    phone NVARCHAR(20) NULL,
    email NVARCHAR(100) NULL,
    status NVARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE', 'SUSPENDED'
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- ------------------------------------------------------------------------------
-- 2. Table: LototoEquipment (ตารางอุปกรณ์ LOTOTO)
-- ------------------------------------------------------------------------------
CREATE TABLE dbo.LototoEquipment (
    id NVARCHAR(50) PRIMARY KEY,
    lototo_code NVARCHAR(50) NOT NULL UNIQUE,  -- รหัส LOTOTO ที่ยืม (Required field)
    name NVARCHAR(120) NOT NULL,               -- ชื่ออุปกรณ์ (เช่น กุญแจ Safety Padlock สีแดง #01)
    category NVARCHAR(50) NOT NULL,            -- หมวดหมู่ (Padlock, Hasp, Valve Lock, Circuit Breaker)
    color NVARCHAR(30) NULL,                   -- สี เช่น Red, Yellow, Blue
    storage_location NVARCHAR(100) NOT NULL,   -- ตู้จัดเก็บ / สถานี LOTOTO Station
    equipment_status NVARCHAR(30) NOT NULL DEFAULT 'AVAILABLE', 
    -- สถานะของอุปกรณ์: 
    -- 'AVAILABLE'   (พร้อมใช้งาน)
    -- 'BORROWED'    (ถูกยืม / เตรียมติดตั้ง)
    -- 'LOCKED'      (กำลังล็อกใช้งาน / ตัดแยกพลังงาน)
    -- 'MAINTENANCE' (ชำรุด / อยู่ระหว่างซ่อมบำรุง)
    current_borrower_id NVARCHAR(50) NULL FOREIGN KEY REFERENCES dbo.Users(id),
    current_request_id NVARCHAR(50) NULL,
    image_azure_url NVARCHAR(1000) NULL,       -- ลิงก์รูปภาพบน Azure Blob Storage
    notes NVARCHAR(255) NULL,
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- ------------------------------------------------------------------------------
-- 3. Table: ApprovalRequests (ตารางการขออนุมัติยืมและปลดล็อก LOTOTO)
-- ------------------------------------------------------------------------------
CREATE TABLE dbo.ApprovalRequests (
    id NVARCHAR(50) PRIMARY KEY,
    request_number NVARCHAR(50) NOT NULL UNIQUE, -- เลขที่คำขอ เช่น REQ-202611-001
    requester_id NVARCHAR(50) NOT NULL FOREIGN KEY REFERENCES dbo.Users(id),
    name NVARCHAR(100) NOT NULL,                 -- ชื่อผู้ขอ (Snapshot at time of request)
    position NVARCHAR(100) NOT NULL,             -- ตำแหน่งผู้ขอ
    responsible_area NVARCHAR(100) NOT NULL,     -- พื้นที่รับผิดชอบ
    lototo_code NVARCHAR(50) NOT NULL,           -- รหัส LOTOTO ที่ยืม
    equipment_name NVARCHAR(120) NOT NULL,       -- ชื่ออุปกรณ์ LOTOTO
    target_machine_tag NVARCHAR(100) NOT NULL,   -- หมายเลขเครื่องจักร / แท็กที่ปฏิบัติงาน
    work_description NVARCHAR(1000) NOT NULL,    -- รายละเอียดงานและเหตุผลที่ตัดแยกพลังงาน
    energy_types NVARCHAR(255) NOT NULL,         -- ชนิดพลังงาน เช่น Electrical, Pneumatic, Hydraulic, Chemical
    start_time DATETIME2 NOT NULL,               -- วันเวลาเริ่มตัดแยก
    expected_end_time DATETIME2 NOT NULL,        -- วันเวลาคาดว่าจะแล้วเสร็จ
    
    -- Calculation fields (Calculated in English backend)
    estimated_duration_hours DECIMAL(8, 2) NOT NULL DEFAULT 0.0,
    risk_score INT NOT NULL DEFAULT 0,
    risk_level NVARCHAR(20) NOT NULL DEFAULT 'LOW', -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
    
    -- Microsoft Azure Blob Storage fields for photo evidence & signatures
    isolation_photo_url NVARCHAR(1000) NULL,     -- Azure Blob Storage URL ของรูปถ่ายจุดตัดแยก
    azure_blob_container NVARCHAR(100) NOT NULL DEFAULT 'lototo-isolation-photos',
    azure_blob_blobname NVARCHAR(255) NULL,
    borrower_signature_url NVARCHAR(MAX) NULL,   -- ลายเซ็นผู้ขอยืม (Base64 หรือ Azure Blob URL)
    borrower_signed_at DATETIME2 NULL,           -- วันเวลาที่ผู้ขอยืมเซ็นชื่อ
    
    -- Approval status (Required field)
    approval_status NVARCHAR(30) NOT NULL DEFAULT 'PENDING',
    -- 'PENDING'  (รอการอนุมัติ)
    -- 'APPROVED' (อนุมัติแล้ว - อนุญาตให้ปฏิบัติงานได้)
    -- 'REJECTED' (ปฏิเสธ / ส่งกลับแก้ไข)
    -- 'RETURNED' (ปลดล็อกและส่งคืนอุปกรณ์เรียบร้อย)

    approver_id NVARCHAR(50) NULL FOREIGN KEY REFERENCES dbo.Users(id),
    approver_name NVARCHAR(100) NULL,
    approver_comment NVARCHAR(500) NULL,
    approval_signature_url NVARCHAR(MAX) NULL,   -- ลายเซ็นผู้ให้ยืม / ผู้อนุมัติ (Base64 หรือ Azure Blob URL)
    lender_signed_at DATETIME2 NULL,             -- วันเวลาที่ผู้ให้ยืมเซ็นชื่อ
    approved_at DATETIME2 NULL,
    return_signature_url NVARCHAR(MAX) NULL,     -- ลายเซ็นผู้ตรวจรับคืนอุปกรณ์
    actual_return_time DATETIME2 NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- ------------------------------------------------------------------------------
-- 4. Table: ApprovalHistory (ตารางบันทึกประวัติการอนุมัติ / Audit Log)
-- ------------------------------------------------------------------------------
CREATE TABLE dbo.ApprovalHistory (
    id NVARCHAR(50) PRIMARY KEY,
    request_id NVARCHAR(50) NOT NULL FOREIGN KEY REFERENCES dbo.ApprovalRequests(id),
    actor_id NVARCHAR(50) NOT NULL,
    actor_name NVARCHAR(100) NOT NULL,
    action NVARCHAR(50) NOT NULL, -- 'SUBMITTED', 'APPROVED', 'REJECTED', 'RETURNED'
    comment NVARCHAR(500) NULL,
    timestamp DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- ------------------------------------------------------------------------------
-- Indexes for Performance in Azure SQL
-- ------------------------------------------------------------------------------
CREATE INDEX IX_Users_Username ON dbo.Users(username);
CREATE INDEX IX_Users_Role ON dbo.Users(role);
CREATE INDEX IX_Equipment_Code ON dbo.LototoEquipment(lototo_code);
CREATE INDEX IX_Equipment_Status ON dbo.LototoEquipment(equipment_status);
CREATE INDEX IX_Requests_Status ON dbo.ApprovalRequests(approval_status);
CREATE INDEX IX_Requests_LototoCode ON dbo.ApprovalRequests(lototo_code);
CREATE INDEX IX_Requests_CreatedAt ON dbo.ApprovalRequests(created_at DESC);
