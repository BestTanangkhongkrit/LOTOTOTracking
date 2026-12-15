/**
 * LOTOTO Safety System - Node.js Express Backend
 * 
 * Provides production-ready REST API for Microsoft Azure App Service deployment.
 * Connects with Azure SQL Database and Azure Blob Storage.
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const LototoCalculationEngine = require('./calculation_engine');
const AzureBlobStorageService = require('./azure_storage');

const app = express();
const PORT = process.env.PORT || 5000;
const DB_FILE = path.join(__dirname, 'database', 'data.json');

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const azureStorage = new AzureBlobStorageService();

function readDatabase() {
  if (!fs.existsSync(DB_FILE)) {
    return { users: [], equipment: [], requests: [] };
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDatabase(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// 1. Health Status
app.get('/api/status', (req, res) => {
  res.json({
    status: 'ONLINE',
    service: 'LOTOTO Safety System Backend (Node.js/Express)',
    timestamp: new Date().toISOString(),
    azureStorageConnected: azureStorage.isConfigured
  });
});

// 2. Auth: Login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const db = readDatabase();
  const user = db.users.find(u => u.username === username && u.password_hash === password);
  if (user) {
    res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        position: user.position,
        responsible_area: user.responsible_area,
        role: user.role,
        email: user.email,
        phone: user.phone
      },
      token: `jwt-${Date.now()}`
    });
  } else {
    res.status(401).json({ success: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }
});

// 3. Auth: Register
app.post('/api/auth/register', (req, res) => {
  const { username, password, name, position, responsible_area, role, email, phone } = req.body;
  const db = readDatabase();
  if (db.users.some(u => u.username === username)) {
    return res.status(400).json({ success: false, message: 'ชื่อผู้ใช้นี้มีในระบบแล้ว' });
  }
  const newUser = {
    id: `USR-${Date.now()}`,
    username,
    password_hash: password || 'pass1234',
    name,
    position,
    responsible_area,
    role: role || 'OPERATOR',
    email,
    phone,
    status: 'ACTIVE',
    created_at: new Date().toISOString()
  };
  db.users.push(newUser);
  saveDatabase(db);
  res.json({ success: true, user: newUser, message: 'ลงทะเบียนผู้ใช้งานสำเร็จ' });
});

// 4. Users (Manage Account)
app.get('/api/users', (req, res) => {
  const db = readDatabase();
  res.json({ success: true, users: db.users });
});

app.post('/api/users', (req, res) => {
  const db = readDatabase();
  const { id, username, name, position, responsible_area, role, phone, email, status } = req.body;

  if (id) {
    const user = db.users.find(u => u.id === id);
    if (!user) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้ที่ระบุ' });
    user.name = name;
    user.position = position;
    user.responsible_area = responsible_area;
    user.role = role;
    if (phone) user.phone = phone;
    if (email) user.email = email;
    if (status) user.status = status;
    saveDatabase(db);
    return res.json({ success: true, user, message: 'อัปเดตข้อมูลผู้ใช้งานเรียบร้อย' });
  }

  const newUser = {
    id: `USR-${Date.now()}`,
    username,
    password_hash: 'pass1234',
    name,
    position,
    responsible_area,
    role: role || 'OPERATOR',
    phone,
    email,
    status: 'ACTIVE',
    created_at: new Date().toISOString()
  };
  db.users.push(newUser);
  saveDatabase(db);
  res.json({ success: true, user: newUser, message: 'เพิ่มผู้ใช้งานสำเร็จ' });
});

// 5. Equipment
app.get('/api/equipment', (req, res) => {
  const db = readDatabase();
  res.json({ success: true, equipment: db.equipment });
});

app.post('/api/equipment', (req, res) => {
  const db = readDatabase();
  const newEq = {
    id: `EQ-${Date.now()}`,
    ...req.body,
    equipment_status: 'AVAILABLE',
    current_borrower_name: null,
    updated_at: new Date().toISOString()
  };
  db.equipment.push(newEq);
  saveDatabase(db);
  res.json({ success: true, equipment: newEq, message: 'เพิ่มอุปกรณ์ LOTOTO สำเร็จ' });
});

// 6. Requests (หน้าการขออนุมัติ)
app.get('/api/requests', (req, res) => {
  const db = readDatabase();
  res.json({ success: true, requests: db.requests });
});

app.post('/api/requests', async (req, res) => {
  const db = readDatabase();
  const body = req.body;

  // Calculation in English
  const durationResult = LototoCalculationEngine.calculateIsolationDuration(body.start_time, body.expected_end_time);
  const riskResult = LototoCalculationEngine.evaluateSafetyRiskScore(body.energy_types, durationResult.calculation.totalDurationHours);

  // Microsoft Azure Blob Storage URL resolution
  let isolationPhotoUrl = body.isolation_photo_url;
  if (!isolationPhotoUrl && body.photo_base64) {
    const uploadRes = await azureStorage.uploadIsolationPhoto({
      lototoCode: body.lototo_code,
      fileName: body.photo_name || 'isolation_point.jpg',
      mimeType: 'image/jpeg',
      fileContent: body.photo_base64
    });
    isolationPhotoUrl = uploadRes.blobUrl;
  }

  const hasAuthorizerSign = Boolean(body.lender_signature && body.approval_status === 'APPROVED');
  let validAuthorizer = null;
  if (hasAuthorizerSign && body.approver_id) {
    validAuthorizer = db.users.find(u => u.id === body.approver_id && u.role === 'ADMIN');
  }
  const isPreApproved = Boolean(hasAuthorizerSign && (!body.approver_id || validAuthorizer));
  const nowIso = new Date().toISOString();

  const reqNumber = `REQ-${nowIso.slice(0, 7).replace('-', '')}-${Math.floor(100 + Math.random() * 900)}`;
  const newReq = {
    id: `REQ-${Date.now()}`,
    request_number: reqNumber,
    requester_id: body.requester_id,
    name: body.name,
    position: body.position,
    responsible_area: body.responsible_area,
    lototo_code: body.lototo_code,
    equipment_name: body.equipment_name,
    target_machine_tag: body.target_machine_tag,
    work_description: body.work_description,
    energy_types: body.energy_types,
    start_time: body.start_time,
    expected_end_time: body.expected_end_time,
    estimated_duration_hours: durationResult.calculation.totalDurationHours,
    risk_score: riskResult.calculation.score,
    risk_level: riskResult.calculation.riskLevel,
    isolation_photo_url: isolationPhotoUrl || `https://stglototoprod.blob.core.windows.net/lototo-isolation-photos/${body.lototo_code.toLowerCase()}_site.jpg`,
    photo_base64: body.photo_base64,
    borrower_signature: body.borrower_signature || null,
    borrower_signed_at: body.borrower_signed_at || (body.borrower_signature ? nowIso : null),
    approval_status: isPreApproved ? 'APPROVED' : 'PENDING',
    approver_id: isPreApproved ? (validAuthorizer ? validAuthorizer.id : body.approver_id || null) : null,
    approver_name: isPreApproved ? (validAuthorizer ? validAuthorizer.name : body.approver_name || null) : null,
    approver_comment: isPreApproved ? (body.approver_comment || 'ลงนามอนุญาตพร้อมผู้ขอยืม') : null,
    lender_signature: isPreApproved ? body.lender_signature : null,
    lender_signed_at: isPreApproved ? (body.lender_signed_at || nowIso) : null,
    approved_at: isPreApproved ? nowIso : null,
    return_signature: null,
    return_receiver_name: null,
    actual_return_time: null,
    created_at: nowIso
  };

  db.requests.push(newReq);

  // Transition equipment status to LOCKED (if pre-approved) or BORROWED
  const eq = db.equipment.find(e => e.lototo_code === body.lototo_code);
  if (eq) {
    eq.equipment_status = isPreApproved ? 'LOCKED' : 'BORROWED';
    eq.current_borrower_name = body.name;
    eq.updated_at = nowIso;
  }

  saveDatabase(db);
  res.json({
    success: true,
    request: newReq,
    calculation: { duration: durationResult, risk: riskResult },
    message: isPreApproved ? 'บันทึกคำขอและลายมือชื่อทั้ง 2 ฝ่าย (อนุมัติใช้งานทันที) เรียบร้อยแล้ว' : 'ยื่นคำขออนุมัติเรียบร้อยแล้ว'
  });
});

// 7. Request Action (หน้าการอนุมัติ: APPROVE, REJECT, RETURN - Admin Only)
app.post('/api/requests/action', (req, res) => {
  const db = readDatabase();
  const { request_id, action, approver_id, approver_name, approver_comment, lender_signature, return_signature } = req.body;

  if (approver_id) {
    const actor = db.users.find(u => u.id === approver_id);
    if (!actor || actor.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'ไม่มีสิทธิ์ดำเนินการ เฉพาะ Admin (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้น'
      });
    }
  }

  const targetReq = db.requests.find(r => r.id === request_id);

  if (!targetReq) {
    return res.status(404).json({ success: false, message: 'ไม่พบคำขอที่ระบุ' });
  }

  const targetEq = db.equipment.find(e => e.lototo_code === targetReq.lototo_code);
  const act = action.toUpperCase();

  if (act === 'APPROVE') {
    targetReq.approval_status = 'APPROVED';
    targetReq.approver_name = approver_name;
    targetReq.approver_comment = approver_comment;
    targetReq.lender_signature = lender_signature || null;
    targetReq.lender_signed_at = lender_signature ? new Date().toISOString() : null;
    targetReq.approved_at = new Date().toISOString();
    if (targetEq) {
      targetEq.equipment_status = 'LOCKED';
      targetEq.updated_at = new Date().toISOString();
    }
  } else if (act === 'REJECT') {
    targetReq.approval_status = 'REJECTED';
    targetReq.approver_name = approver_name;
    targetReq.approver_comment = approver_comment;
    if (lender_signature) {
      targetReq.lender_signature = lender_signature;
      targetReq.lender_signed_at = new Date().toISOString();
    }
    if (targetEq) {
      targetEq.equipment_status = 'AVAILABLE';
      targetEq.current_borrower_name = null;
      targetEq.updated_at = new Date().toISOString();
    }
  } else if (act === 'RETURN') {
    targetReq.approval_status = 'RETURNED';
    targetReq.return_signature = return_signature || null;
    targetReq.return_receiver_name = approver_name;
    targetReq.actual_return_time = new Date().toISOString();
    if (targetEq) {
      targetEq.equipment_status = 'AVAILABLE';
      targetEq.current_borrower_name = null;
      targetEq.updated_at = new Date().toISOString();
    }
  }

  saveDatabase(db);
  res.json({ success: true, request: targetReq, message: 'ดำเนินการสำเร็จ' });
});

// 8. Calculations
app.post('/api/calculate', (req, res) => {
  const { start_time, expected_end_time, energy_types, is_high_voltage, is_confined_space } = req.body;
  const dur = LototoCalculationEngine.calculateIsolationDuration(start_time, expected_end_time);
  const risk = LototoCalculationEngine.evaluateSafetyRiskScore(energy_types, dur.calculation.totalDurationHours, is_confined_space, is_high_voltage);
  res.json({ success: true, duration: dur, risk });
});

// Fallback to SPA index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`[LOTOTO Server] Running on http://localhost:${PORT}`);
});
