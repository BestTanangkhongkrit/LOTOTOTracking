# คู่มือการ Deploy ระบบ LOTOTO Safety Management บน Microsoft Azure Free Plan (F1)

ระบบถูกปรับให้ทำงานบน **Microsoft Azure App Service Free Plan (F1 — \$0/เดือน)** ได้ทันทีโดย**ไม่ต้องสร้าง Azure SQL Database และไม่ต้องสร้าง Azure Blob Storage**

---

### ข้อดีของโหมด Azure Free Plan (`STORAGE_MODE=free` — ค่าเริ่มต้น)

- **ฟรีถาวรบน App Service F1 อย่างเดียว**: ไม่เสียค่าฐานข้อมูล SQL และไม่มีปัญหาฐานข้อมูล Serverless หลับ (Auto-pause) หรือโควตา vCore หมด
- **เก็บข้อมูลถาวรบน `/home/lototo-data`**: บน Azure App Service โฟลเดอร์ `/home` เป็นพื้นที่จัดเก็บถาวร (1 GB ฟรี) แยกออกจากโค้ดเว็บ (`/home/site/wwwroot`) ทำให้ข้อมูลผู้ใช้ ประวัติการยืม–คืน และรูปถ่าย**ไม่หาย**เมื่อ Deploy ใหม่หรือรีสตาร์ตเครื่อง
- **ประหยัดพื้นที่และ CPU สำหรับแพลน F1**:
  - บีบอัดรูปถ่ายอัตโนมัติบนเบราว์เซอร์ก่อนอัปโหลด (สูงสุด 1280px, ~100–200 KB/รูป รองรับได้หลายพันรูปใน 1 GB)
  - ลบรูปถ่ายอัตโนมัติเมื่อ Admin ลบรายการยืม–คืน เพื่อคืนพื้นที่ดิสก์
  - ลดภาระ CPU ของการเข้ารหัสรหัสผ่าน (`bcrypt` cost 10) เพื่อให้ใช้งานภายใต้โควตา 60 CPU นาที/วัน ได้ลื่นไหล
  - แยกเฉพาะไฟล์ที่จำเป็นตอน Deploy (ไม่ส่งไฟล์ Excel และไฟล์ทดสอบขึ้น App Service)
- **สำรองข้อมูลได้ 1 คลิก**: Admin สามารถกดปุ่ม **💾 สำรองข้อมูล (Backup JSON)** ที่ด้านล่างหน้าภาพรวมเพื่อดาวน์โหลดไฟล์สำรองข้อมูลได้ตลอดเวลา

---

### 1. เตรียมทรัพยากรบน Microsoft Azure Portal (ใช้แค่ 1 อย่าง!)

1. สร้าง **Azure App Service (Web App)**
   - **Pricing Plan**: เลือก **Free F1** (\$0/เดือน)
   - **Runtime stack**: **Node 20 LTS** หรือ **Node 24 LTS** (Linux)
   - **Startup Command**: `npm start` (หรือปล่อยว่างตามค่าเริ่มต้น)

*(หากก่อนหน้านี้เคยสร้าง Azure SQL Database หรือ Storage Account ไว้ สามารถลบหรือหยุดเพื่อประหยัดค่าใช้จ่าย/เครดิตได้เลยครับ)*

---

### 2. ตั้งค่า Environment Variables บน Azure Portal

เข้าไปที่ App Service > **Settings > Environment variables > App settings**:

| ชื่อตัวแปร (Name) | ค่าที่แนะนำ (Value) | จำเป็นหรือไม่ |
|---|---|---|
| `JWT_SECRET` | `<สตริงสุ่มยาว 32+ ตัวอักษร>` | แนะนำ *(หากไม่ตั้ง ระบบสร้างและเก็บไว้ใน `/home/lototo-data/.jwt_secret` ให้อัตโนมัติ)* |
| `STORAGE_MODE` | `free` | ไม่จำเป็น *(ค่าเริ่มต้นคือ `free` อยู่แล้ว)* |
| `ALLOW_SELF_REGISTER` | `true` | ไม่จำเป็น *(ค่าเริ่มต้น `true`)* |

*(ตัวแปร `AZURE_SQL_*` และ `AZURE_STORAGE_*` เดิมที่มีอยู่ใน Portal สามารถลบทิ้งได้เลย หรือปล่อยไว้ก็ได้ ระบบจะไม่นำไปใช้จนกว่าจะตั้ง `STORAGE_MODE=azure`)*

---

### 3. Deploy และเริ่มใช้งาน

1. Push โค้ดขึ้น GitHub (`main`) — GitHub Actions จะรันเทสต์และส่งเฉพาะไฟล์ที่จำเป็นขึ้น Azure App Service อัตโนมัติ
2. เปิดหน้าเว็บ `https://<your-app-name>.azurewebsites.net`
   - ตรวจสอบสถานะได้ที่ `/api/status` (จะแสดง `storageMode: "free"`, `databaseConnected: true`, `status: "ONLINE"`)
3. ครั้งแรกที่เปิดระบบกับพื้นที่ `/home/lototo-data` ใหม่ ระบบจะแสดงหน้า **ตั้งค่าผู้ดูแลระบบคนแรก (Admin)** พร้อมนำเข้าข้อมูลตำแหน่ง พื้นที่ทำงาน เช็คลิสต์ และเครื่องจักร **Line Ice + Line 1** ให้อัตโนมัติทันที

---

### 4. การสลับกลับไปใช้ Azure SQL + Blob ในอนาคต (ทางเลือก)

หากในอนาคตต้องการอัปเกรดไปใช้ Azure SQL Database + Azure Blob Storage เพียงตั้งค่า `STORAGE_MODE=azure` พร้อมตัวแปร `AZURE_SQL_*` และ `AZURE_STORAGE_*` ใน Azure Portal ระบบจะสลับไปใช้ฐานข้อมูล Azure SQL และ Blob Storage ได้ทันทีโดยไม่ต้องแก้โค้ด
