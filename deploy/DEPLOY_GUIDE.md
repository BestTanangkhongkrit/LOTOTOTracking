# คู่มือการ Deploy ระบบ LOTOTO Safety Management

ไฟล์ HTML สำหรับ Deploy อยู่ที่:
- ไฟล์เดี่ยวสำเร็จรูป: **`lototo-app-deploy.html`** (หรือในโฟลเดอร์ **`deploy/index.html`**)
- การตั้งค่า Azure: **`deploy/staticwebapp.config.json`**

---

### วิธีการ Deploy ไปยัง Microsoft Azure (3 ทางเลือก)

#### ทางเลือกที่ 1: Deploy บน Microsoft Azure Static Web Apps (แนะนำ - ฟรีและเร็วที่สุด)
1. เข้าสู่ **[Azure Portal](https://portal.azure.com)**
2. ค้นหาบริการ **Static Web Apps** แล้วกด **Create**
3. เลือก Subscription และ Resource Group
4. เลือก Deployment Source:
   - หากผ่าน **GitHub / Azure DevOps**: ชี้ App location ไปที่โฟลเดอร์ `/deploy`
   - หากผ่าน **Azure CLI**:
     ```bash
     az staticwebapp up --name lototo-safety-app --source ./deploy
     ```
5. เมื่อเสร็จสิ้น จะได้รับ URL ใช้งานทันที (รองรับ HTTPS และโดเมนกำหนดเอง)

---

#### ทางเลือกที่ 2: Deploy บน Microsoft Azure Blob Storage Static Website (`$web`)
1. สร้าง **Azure Storage Account** บน Azure Portal
2. ไปที่เมนู **Static website** (แถบซ้ายมือ)
3. กด **Enable** แล้วใส่:
   - Index document name: `index.html`
   - Error document path: `index.html`
4. ไปที่ Container ชื่อ **`$web`**
5. อัปโหลดไฟล์ **`deploy/index.html`** ขึ้นไปที่โฟลเดอร์ root ของ `$web`
6. เข้าใช้งานผ่าน Web Endpoint URL ที่ Azure กำหนดให้ทันที

---

#### ทางเลือกที่ 3: เปิดใช้งานทันทีโดยไม่ต้องผ่านเซิร์ฟเวอร์ (Offline Standalone)
- ดับเบิลคลิกไฟล์ **`lototo-app-deploy.html`** หรือคลิกขวาเลือก Open with Google Chrome / Microsoft Edge
- ระบบจะทำงานได้ 100% เต็มทุกหน้าจอ สามารถทดสอบฟังก์ชันคำนวณภาษาอังกฤษ และแสดงผลภาษาไทยได้ทันที
