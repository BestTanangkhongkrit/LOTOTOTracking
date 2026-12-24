# LOTOTO Safety Management Web Application
## ระบบบริหารจัดการความปลอดภัยการตัดแยกพลังงาน (Lockout / Tagout / Tryout)

Web Application สำหรับควบคุมและบริหารจัดการการตัดแยกพลังงานอันตรายตามมาตรฐานความปลอดภัยอุตสาหกรรม (OSHA LOTOTO) รองรับการใช้งานทั้งบนคอมพิวเตอร์และ **หน้าจอมือถือ (Mobile Responsive)** พัฒนาด้วยสถาปัตยกรรม Full-Stack (Node.js / Express + Microsoft Azure SQL Database + Microsoft Azure Blob Storage)

---

### 🌟 คุณสมบัติหลักของระบบ (Production Features)

1. **ระบบยืนยันตัวตนและสิทธิ์ความปลอดภัย (JWT Authentication & RBAC)**:
   - รหัสผ่านเข้ารหัสด้วย `bcryptjs` และยืนยันตัวตนด้วย JWT Token (`jsonwebtoken`)
   - รองรับ **Initial Admin Setup** เมื่อฐานข้อมูลยังไม่มีผู้ใช้ และปิดล็อกทันทีเมื่อสร้าง Admin คนแรกแล้ว
   - แบ่งสิทธิ์ชัดเจนระหว่าง `OPERATOR` (ผู้ปฏิบัติงาน/ผู้ขอยืม) และ `ADMIN` (หัวหน้างาน, เจ้าของพื้นที่, จป.วิชาชีพ SHE)

2. **หน้าภาพรวมระบบ (Dashboard)**:
   - การ์ดสถิติความปลอดภัยแบบเรียลไทม์จาก Azure SQL Database (อุปกรณ์ทั้งหมด, กำลังล็อกตัดแยก, คำขอรออนุมัติ, งานที่ได้รับอนุมัติ)
   - แผงแสดงสถานะอุปกรณ์ LOTOTO ในคลังสถานี และตารางติดตามงานตัดแยกพลังงานล่าสุด

3. **หน้าการขออนุมัติยืมและตัดแยกพลังงาน (Request Approval)**:
   - เลือกรหัส LOTOTO ที่พร้อมใช้งาน (พร้อม Transaction ป้องกันการยืมซ้ำพร้อมกัน)
   - เลือกชนิดพลังงานอันตรายครบทั้ง 5 ประเภท (Electrical, Pneumatic, Hydraulic, Chemical, Thermal)
   - **ระบบคำนวณแบบ Real-time (English Engine)**: คำนวณระยะเวลา (Estimated Duration) และคะแนนความเสี่ยง (Safety Risk Score) แสดงผลเป็นภาษาไทย
   - **อัปโหลดรูปถ่ายจุดตัดแยกพลังงานขึ้น Microsoft Azure Blob Storage จริง** พร้อมสร้าง Read SAS URL แบบจำกัดเวลา
   - **ลายมือชื่อดิจิทัล (Digital Signature Pad)**: รองรับการลงนามผู้ขอยืม และลงนามอนุมัติหน้างานร่วมกับผู้อนุญาต (ตรวจสอบรหัสผ่านผู้อนุญาตอย่างปลอดภัย)

4. **ศูนย์การพิจารณาและอนุมัติ (Approval Center - Admin Only)**:
   - กรองสถานะคำขอ: รออนุมัติ (Pending), อนุมัติแล้ว (Approved), คืนแล้ว (Returned), ไม่อนุมัติ (Rejected)
   - แสดงรูปถ่ายจาก Azure Blob Storage, ลายเซ็นดิจิทัล, และประวัติการดำเนินการ (**Audit Trail** จากตาราง `ApprovalHistory`)
   - ดำเนินการ **อนุมัติ (Approve)**, **ไม่อนุมัติ (Reject)** และ **ตรวจรับคืน/ปลดล็อก (Return)**

5. **หน้าจัดการบัญชีผู้ใช้งาน (Manage Account - Admin Only)**:
   - เพิ่ม แก้ไข ปิด/เปิดการใช้งาน กำหนดสิทธิ์ Role และรีเซ็ตรหัสผ่านผู้ใช้งานในองค์กร

---

### ☁️ โครงสร้างการจัดเก็บบน Microsoft Azure (รองรับ Free Plan F1 ฟรีถาวร)

- **โหมดเริ่มต้น (`STORAGE_MODE=free` — Azure App Service F1 ฟรี \$0/เดือน)**:
  - เก็บฐานข้อมูลแบบ Embedded Persistent (`backend/local_db.js`) และรูปถ่ายพร้อม Signed URL (`backend/local_storage.js`) บนพื้นที่ถาวร `/home/lototo-data` ของ Azure App Service (ไม่หายเมื่อ Deploy/รีสตาร์ต และไม่มีปัญหา DB หลับ/โควตาหมด)
  - บีบอัดรูปถ่ายอัตโนมัติบนเบราว์เซอร์ก่อนอัปโหลด พร้อมปุ่ม **สำรองข้อมูล (Backup JSON)** สำหรับ Admin
- **โหมด Azure SQL + Blob (`STORAGE_MODE=azure` — ทางเลือก)**:
  - รองรับสลับไปใช้ Azure SQL Database (`backend/db.js`, `backend/database/schema.sql`) และ Azure Blob Storage (`backend/azure_storage.js`) ได้ทันทีเมื่อตั้งค่า `STORAGE_MODE=azure`

---

### 🚀 วิธีการรันระบบในเครื่อง (Local Development)

1. ติดตั้ง Dependencies:
   ```bash
   npm install
   ```
2. คัดลอก `.env.example` เป็น `.env` แล้วระบุค่า `JWT_SECRET`, `AZURE_SQL_*`, และ `AZURE_STORAGE_*`
3. เริ่มต้นเซิร์ฟเวอร์:
   ```bash
   npm start
   ```
   หรือดับเบิลคลิก `start.bat` แล้วเปิดเบราว์เซอร์ไปที่ `http://127.0.0.1:5000/`

สำหรับขั้นตอนการ Deploy บน **Microsoft Azure App Service** ดูเพิ่มเติมได้ที่ [deploy/DEPLOY_GUIDE.md](deploy/DEPLOY_GUIDE.md)
