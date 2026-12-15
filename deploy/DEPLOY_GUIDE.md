# คู่มือการ Deploy ระบบ LOTOTO Safety Management บน Microsoft Azure

ระบบนี้เป็น Full-Stack Web Application (Node.js / Express + Microsoft Azure SQL Database + Microsoft Azure Blob Storage)

---

### 1. เตรียมทรัพยากรบน Microsoft Azure Portal

1. **Microsoft Azure SQL Database**
   - สร้าง SQL Server และ Database (เช่น `lototo_safety_db`)
   - เปิด Firewall rule ให้ **Allow Azure services and resources to access this server**
   - (ไม่บังคับ) สามารถรันไฟล์ `backend/database/schema.sql` ล่วงหน้า หรือเปิด `AUTO_INIT_SCHEMA=true` เพื่อให้ระบบสร้างตารางอัตโนมัติเมื่อเริ่มต้นทำงาน

2. **Microsoft Azure Storage Account (Blob Storage)**
   - สร้าง Storage Account (รองรับทั้งแบบ Private Container โดยระบบจะสร้าง Read SAS URL ชั่วคราวให้โดยอัตโนมัติ)
   - คัดลอก **Connection String** จากเมนู **Security + networking > Access keys**
   - สร้าง Container (ค่าเริ่มต้น: `lototo-isolation-photos`)

3. **Microsoft Azure App Service (Web App)**
   - สร้าง **Web App** โดยเลือก Runtime stack เป็น **Node 20 LTS** (หรือใหม่กว่า) บน **Linux**
   - ตรวจสอบ Startup Command (ค่าเริ่มต้น `npm start` หรือ `node backend/server.js`)

---

### 2. ตั้งค่า Environment Variables บน Azure Portal

เข้าไปที่ App Service > **Settings > Environment variables > App settings** แล้วเพิ่มตัวแปรต่อไปนี้:

| ชื่อตัวแปร (Name) | ค่าที่แนะนำ (Value) | คำอธิบาย |
|---|---|---|
| `NODE_ENV` | `production` | โหมด Production |
| `JWT_SECRET` | `<สตริงสุ่มความยาว 32+ ตัวอักษร>` | คีย์ลับสำหรับลงนาม JWT Token (จำเป็น) |
| `JWT_EXPIRES_IN` | `12h` | อายุเซสชันของ Token |
| `ALLOW_SELF_REGISTER` | `true` | เปิด/ปิดการสมัครสมาชิกด้วยตนเอง (`false` หากให้ Admin สร้างให้เท่านั้น) |
| `AUTO_INIT_SCHEMA` | `true` | สร้างตารางใน Azure SQL อัตโนมัติหากยังไม่มี |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `true` | ให้ Azure รัน `npm install` อัตโนมัติตอน Deploy |
| `AZURE_SQL_SERVER` | `<server>.database.windows.net` | Hostname ของ Azure SQL Server |
| `AZURE_SQL_DATABASE` | `lototo_safety_db` | ชื่อฐานข้อมูล |
| `AZURE_SQL_USER` | `<sql_user>` | ชื่อผู้ใช้ SQL |
| `AZURE_SQL_PASSWORD` | `<sql_password>` | รหัสผ่าน SQL |
| `AZURE_SQL_PORT` | `1433` | พอร์ต SQL Server |
| `AZURE_SQL_ENCRYPT` | `true` | บังคับเข้ารหัส TLS |
| `AZURE_SQL_TRUST_SERVER_CERTIFICATE` | `false` | ใช้ `false` สำหรับ Azure SQL |
| `AZURE_STORAGE_ACCOUNT_NAME` | `<storage_account>` | ชื่อ Storage Account |
| `AZURE_STORAGE_CONTAINER_NAME` | `lototo-isolation-photos` | ชื่อ Blob Container สำหรับเก็บรูปถ่าย |
| `AZURE_STORAGE_CONNECTION_STRING` | `<connection_string>` | Connection String ของ Storage Account |
| `AZURE_SAS_EXPIRY_HOURS` | `24` | อายุของ Read SAS URL สำหรับแสดงรูปภาพ |

---

### 3. Deploy โค้ดขึ้น Azure App Service

- เชื่อมต่อผ่าน **Deployment Center** (GitHub / Azure Repos) หรืออัปโหลดผ่าน Azure CLI:
  ```bash
  az webapp up --name <your-app-name> --resource-group <your-rg> --runtime "NODE:20-lts"
  ```
- หลัง Deploy เสร็จ เปิด `https://<your-app-name>.azurewebsites.net/api/status` เพื่อตรวจสอบสถานะ:
  - `databaseConnected: true`
  - `azureStorageConnected: true`
  - `authConfigured: true`

---

### 4. การตั้งค่าผู้ดูแลระบบคนแรก (Initial Admin Setup)

- เมื่อเปิดหน้าเว็บครั้งแรกกับฐานข้อมูลที่ยังไม่มีผู้ใช้ ระบบจะแสดงหน้า **ตั้งค่าผู้ดูแลระบบคนแรก** อัตโนมัติ เพื่อสร้างบัญชี `ADMIN` แรกอย่างปลอดภัย (หน้านี้จะถูกล็อกถาวรทันทีเมื่อมีบัญชีผู้ใช้อย่างน้อย 1 บัญชีในระบบ)
- หรือสามารถกำหนดผ่าน Environment Variables (`BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD`) เพื่อให้ระบบสร้างให้อัตโนมัติตอนสตาร์ทเซิร์ฟเวอร์
