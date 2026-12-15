-- ==============================================================================
-- Seed Data for Microsoft Azure SQL Database / SQL Server
-- System: LOTOTO Safety Management Web Application
-- ==============================================================================

-- 1. Insert Initial Users
INSERT INTO dbo.Users (id, username, password_hash, name, position, responsible_area, role, phone, email, status)
VALUES
('USR-001', 'somchai_op', 'pass1234', N'สมชาย มั่นคง', N'ช่างซ่อมบำรุงเครื่องกลอาวุโส', N'แผนกซ่อมบำรุง (Maintenance Team A)', 'OPERATOR', '081-234-5678', 'somchai.m@factory.co.th', 'ACTIVE'),
('USR-002', 'wichai_sup', 'pass1234', N'วิชัย เลิศวิริยะ', N'หัวหน้างาน (แผนกวิศวกรรมการผลิต)', N'สายการผลิต 1 (Production Line 1)', 'ADMIN', '082-345-6789', 'wichai.l@factory.co.th', 'ACTIVE'),
('USR-003', 'narong_safety', 'pass1234', N'ณรงค์ ปลอดภัย', N'เจ้าหน้าที่ความปลอดภัยในการทำงาน SHE', N'ฝ่ายความปลอดภัยและสิ่งแวดล้อม (SHE Dept)', 'ADMIN', '083-456-7890', 'narong.s@factory.co.th', 'ACTIVE'),
('USR-004', 'admin_sys', 'admin1234', N'กิตติศักดิ์ พัฒนกิจ', N'เจ้าของพื้นที่ (ผู้จัดการฝ่ายพื้นที่ปฏิบัติงาน)', N'พื้นที่สายการผลิตและห้อง Boiler', 'ADMIN', '089-999-8888', 'admin.sys@factory.co.th', 'ACTIVE');

-- 2. LOTOTO Equipment Inventory (Add equipment via Web App "+ เพิ่มอุปกรณ์")

-- 3. Insert Initial Approval Requests
INSERT INTO dbo.ApprovalRequests (
    id, request_number, requester_id, name, position, responsible_area, 
    lototo_code, equipment_name, target_machine_tag, work_description, energy_types, 
    start_time, expected_end_time, estimated_duration_hours, risk_score, risk_level,
    isolation_photo_url, approval_status, approver_name, approver_comment, approved_at
)
VALUES
('REQ-001', 'REQ-202611-001', 'USR-001', N'สมชาย มั่นคง', N'ช่างซ่อมบำรุงเครื่องกลอาวุโส', N'แผนกซ่อมบำรุง (Maintenance Team A)',
 'LOTO-PAD-02', N'Safety Padlock แม่กุญแจความปลอดภัย สีแดง #02', N'PUMP-P101A (Slurry Feed Pump)',
 N'เปลี่ยนตลับลูกปืน (Mechanical Bearing Replacement) และโอริงกันรั่วซึมปั๊มลำเลียง',
 'Electrical, Hydraulic',
 DATEADD(hour, -2, SYSUTCDATETIME()), DATEADD(hour, 4, SYSUTCDATETIME()),
 6.0, 45, 'MEDIUM',
 'https://stglototoprod.blob.core.windows.net/lototo-isolation-photos/pump_isolation_sample.jpg',
 'PENDING', NULL, NULL, NULL);
