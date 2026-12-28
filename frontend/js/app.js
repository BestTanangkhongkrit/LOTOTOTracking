/**
 * LOTOTO Safety Management Web Application - Production Main Controller
 *
 * Logic & Processing: English
 * UI & Presentation: Thai (ภาษาไทย)
 */

function escapeHtml(value) {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const DEFAULT_WORK_AREA_STRUCTURE = [
  {
    code: 'PD1',
    label: 'PD1',
    groups: [
      { code: 'PD1 Pack', label: 'PD1 Pack', main_area: 'PD1' },
      { code: 'PD1 Mix', label: 'PD1 Mix', main_area: 'PD1' }
    ]
  },
  {
    code: 'PD2',
    label: 'PD2',
    groups: [
      { code: 'PD2 Pack', label: 'PD2 Pack', main_area: 'PD2' },
      { code: 'PD2 Mix', label: 'PD2 Mix', main_area: 'PD2' }
    ]
  }
];

const WORK_AREA_GROUP_SLUGS = {
  'PD1 Pack': 'pd1_pack',
  'PD1 Mix': 'pd1_mix',
  'PD2 Pack': 'pd2_pack',
  'PD2 Mix': 'pd2_mix'
};

function groupToSlug(groupCode) {
  if (WORK_AREA_GROUP_SLUGS[groupCode]) return WORK_AREA_GROUP_SLUGS[groupCode];
  return String(groupCode || '').toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

function normalizeAreaMatchKey(val) {
  return String(val || '').replace(/[\s_-]+/g, '').trim().toUpperCase();
}

function extractBaseKeyCode(rawLabel) {
  return String(rawLabel || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .replace(/^([A-Z])\s*(\d+)$/, '$1 $2');
}

function extractKeyLabelNote(rawLabel) {
  const text = String(rawLabel || '');
  const openIdx = text.indexOf('(');
  const closeIdx = text.lastIndexOf(')');
  if (openIdx >= 0 && closeIdx > openIdx + 1) {
    return text.slice(openIdx + 1, closeIdx).trim();
  }
  return '';
}

function splitKeyInputList(rawText) {
  return String(rawText || '')
    .split(/[\n,]+/)
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function formatStorageBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function compressImageFileToDataUrl(file, maxDim = 1280, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = (ev) => {
      const originalDataUrl = ev.target.result;
      const mimeType = (file.type || 'image/jpeg').toLowerCase();
      // Keep tiny images or HEIC as-is
      if (file.size <= 150 * 1024 || mimeType.includes('heic') || mimeType.includes('heif')) {
        resolve({
          dataUrl: originalDataUrl,
          mimeType: file.type || 'image/jpeg',
          fileName: file.name,
          sizeBytes: file.size
        });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({
          dataUrl: originalDataUrl,
          mimeType: file.type || 'image/jpeg',
          fileName: file.name,
          sizeBytes: file.size
        });
      };
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            const scale = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          const approxBytes = Math.round((compressedDataUrl.length * 3) / 4);
          if (approxBytes < file.size) {
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
            resolve({
              dataUrl: compressedDataUrl,
              mimeType: 'image/jpeg',
              fileName: `${baseName}.jpg`,
              sizeBytes: approxBytes
            });
          } else {
            resolve({
              dataUrl: originalDataUrl,
              mimeType: file.type || 'image/jpeg',
              fileName: file.name,
              sizeBytes: file.size
            });
          }
        } catch (_) {
          resolve({
            dataUrl: originalDataUrl,
            mimeType: file.type || 'image/jpeg',
            fileName: file.name,
            sizeBytes: file.size
          });
        }
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function getWorkAreaSubRank(area) {
  const name = String((area && area.name) || '').trim();
  const mainArea = String((area && area.main_area) || '').trim().toUpperCase();
  const normalized = name.replace(/[\s_-]+/g, ' ').trim().toUpperCase();

  if (mainArea === 'PD1' || !mainArea) {
    if (/^(LINE|MIX)\s*ICE$/.test(normalized)) {
      return { bucket: 0, num: 0 };
    }
    const lineMatch = normalized.match(/^(LINE|MIX)\s*(\d+)(?:\s+\d+)?$/);
    if (lineMatch) {
      return { bucket: 1, num: parseInt(lineMatch[2], 10) };
    }
  }
  return { bucket: 2, num: 0 };
}

function compareWorkAreaSubAreas(a, b) {
  const rankA = getWorkAreaSubRank(a);
  const rankB = getWorkAreaSubRank(b);
  if (rankA.bucket !== rankB.bucket) {
    return rankA.bucket - rankB.bucket;
  }
  if (rankA.bucket === 1 && rankA.num !== rankB.num) {
    return rankA.num - rankB.num;
  }
  const nameA = String((a && a.name) || '').trim();
  const nameB = String((b && b.name) || '').trim();
  return nameA.localeCompare(nameB, 'th', { numeric: true, sensitivity: 'base' });
}

function inferResponsibleAreaLink(rawName) {
  const name = String(rawName || '').trim();
  if (!name) return null;
  const normalized = name.replace(/[\s_-]+/g, ' ').trim().toUpperCase();
  if (normalized === 'PD1 PACK' || (normalized.includes('PD1') && normalized.includes('PACK'))) {
    return { main_area: 'PD1', sub_group: 'PD1 Pack' };
  }
  if (normalized === 'PD1 MIX' || (normalized.includes('PD1') && normalized.includes('MIX'))) {
    return { main_area: 'PD1', sub_group: 'PD1 Mix' };
  }
  if (normalized.includes('ท้ายไลน์ 1') || normalized.includes('ท้ายไลน์1') || (normalized.includes('PD1') && normalized.includes('ท้ายไลน์'))) {
    return { main_area: 'PD1', sub_group: 'PD1 Pack' };
  }
  if (normalized === 'PD2 PACK' || (normalized.includes('PD2') && normalized.includes('PACK'))) {
    return { main_area: 'PD2', sub_group: 'PD2 Pack' };
  }
  if (normalized === 'PD2 MIX' || (normalized.includes('PD2') && normalized.includes('MIX'))) {
    return { main_area: 'PD2', sub_group: 'PD2 Mix' };
  }
  if (normalized.includes('ท้ายไลน์ 2') || normalized.includes('ท้ายไลน์2') || (normalized.includes('PD2') && normalized.includes('ท้ายไลน์'))) {
    return { main_area: 'PD2', sub_group: 'PD2 Pack' };
  }
  if (normalized.includes('PD2')) {
    return { main_area: 'PD2', sub_group: 'PD2 Pack' };
  }
  if (normalized.includes('PD1')) {
    return { main_area: 'PD1', sub_group: 'PD1 Pack' };
  }
  return null;
}

function formatBorrowReturnDurationTh(startIso, endIso = new Date()) {
  if (!startIso || !endIso) return '-';
  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return '-';
  const diffMs = Math.max(0, endMs - startMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  if (totalMinutes < 1) return 'น้อยกว่า 1 นาที';
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) parts.push(`${days} วัน`);
  if (hours > 0) parts.push(`${hours} ชั่วโมง`);
  if (minutes > 0) parts.push(`${minutes} นาที`);
  return parts.join(' ');
}

function toLocalDateTimeInputValue(dateObj = new Date()) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const BORROW_KEY_CHECKLIST = [
  {
    id: 'verify_lock_and_key_code',
    label: 'ตรวจสอบรหัสแม่กุญแจและลูกกุญแจตรงตามรายการที่ขอยืม (1 แม่กุญแจ : 1 ลูกกุญแจ)'
  },
  {
    id: 'verify_lock_condition_and_tag',
    label: 'ตรวจสภาพแม่กุญแจ ก้ามปู (Hasp) และป้ายเตือน Danger Tag พร้อมใช้งานและระบุชื่อผู้ยืมชัดเจน'
  },
  {
    id: 'verify_isolation_point_and_area',
    label: 'ยืนยันจุดตัดแยกพลังงาน หมายเลขเครื่องจักร และพื้นที่การทำงานถูกต้องตรงกัน'
  },
  {
    id: 'verify_zero_energy_tryout',
    label: 'ตัดแยกแหล่งพลังงานอันตรายและทดสอบ Tryout ยืนยันพลังงานเป็นศูนย์ (Zero Energy) แล้ว'
  },
  {
    id: 'verify_key_custody_rule',
    label: 'ผู้ขอยืมรับทราบข้อกำหนดการถือลูกกุญแจไว้กับตัวตลอดเวลา และห้ามส่งต่อให้ผู้อื่น'
  }
];

const RETURN_KEY_CHECKLIST = [
  {
    id: 'verify_work_completed_and_tools_cleared',
    label: 'งานซ่อมบำรุงเสร็จสมบูรณ์ เก็บเครื่องมือและวัสดุออกจากพื้นที่เครื่องจักรครบถ้วน'
  },
  {
    id: 'verify_personnel_safe_and_guards_restored',
    label: 'ตรวจสอบความปลอดภัยพื้นที่ ไม่มีผู้ปฏิบัติงานในจุดอันตราย และติดตั้งฝาครอบ/การ์ดกลับครบแล้ว'
  },
  {
    id: 'verify_affected_notified_before_unlock',
    label: 'แจ้งหัวหน้างาน/เจ้าของพื้นที่และผู้เกี่ยวข้องทุกคนก่อนปลดล็อกและจ่ายพลังงานกลับ'
  },
  {
    id: 'verify_lock_tag_removed_and_key_returned',
    label: 'ปลดแม่กุญแจและป้ายเตือนออกจากจุดล็อกแล้ว พร้อมส่งคืนแม่กุญแจและลูกกุญแจครบถ้วนตรงรหัส'
  },
  {
    id: 'verify_equipment_stored_ready',
    label: 'ตรวจสภาพอุปกรณ์ LOTOTO ไม่ชำรุด และจัดเก็บกลับเข้าตู้สถานีในสถานะพร้อมใช้งาน'
  }
];

/**
 * Reusable Digital Signature Pad Manager (Mouse + Touch + Stylus via Pointer Events)
 */
const SignaturePadManager = {
  pads: {},

  init(canvasId, statusId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#0f172a';

    const state = {
      canvas,
      ctx,
      statusId,
      isDrawing: false,
      hasSigned: false,
      lastX: 0,
      lastY: 0
    };

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height
      };
    };

    const updateStatus = () => {
      const statusEl = document.getElementById(statusId);
      if (!statusEl) return;
      if (state.hasSigned) {
        statusEl.className = 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200';
        statusEl.innerText = '✓ ลงลายมือชื่อแล้ว';
      } else {
        statusEl.className = 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200';
        statusEl.innerText = 'ยังไม่ได้เซ็นชื่อ';
      }
    };

    const startDraw = (e) => {
      e.preventDefault();
      if (canvas.setPointerCapture && e.pointerId !== undefined) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
      const pos = getPos(e);
      state.isDrawing = true;
      state.lastX = pos.x;
      state.lastY = pos.y;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 1.4, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      if (!state.hasSigned) {
        state.hasSigned = true;
        updateStatus();
      }
    };

    const moveDraw = (e) => {
      if (!state.isDrawing) return;
      e.preventDefault();
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(state.lastX, state.lastY);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      state.lastX = pos.x;
      state.lastY = pos.y;
    };

    const endDraw = () => {
      state.isDrawing = false;
    };

    canvas.addEventListener('pointerdown', startDraw);
    canvas.addEventListener('pointermove', moveDraw);
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);
    canvas.addEventListener('pointerleave', endDraw);

    this.pads[canvasId] = state;
    updateStatus();
  },

  clear(canvasId) {
    const state = this.pads[canvasId];
    if (!state) return;
    state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
    state.hasSigned = false;
    const statusEl = document.getElementById(state.statusId);
    if (statusEl) {
      statusEl.className = 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200';
      statusEl.innerText = 'ยังไม่ได้เซ็นชื่อ';
    }
  },

  hasSignature(canvasId) {
    return Boolean(this.pads[canvasId] && this.pads[canvasId].hasSigned);
  },

  getDataUrl(canvasId) {
    const state = this.pads[canvasId];
    if (!state || !state.hasSigned) return null;
    return state.canvas.toDataURL('image/png');
  }
};
window.SignaturePadManager = SignaturePadManager;

document.addEventListener('DOMContentLoaded', async () => {
  await App.init();
});

const APP_CACHE_STORAGE_KEY = 'lototo_app_cache_v4';
const BORROW_RECORDER_POSITIONS = ['Lead', 'Shift Lead'];

const App = {
  currentUser: null,
  currentTab: 'dashboard',
  equipment: [],
  requests: [],
  users: [],
  approvers: [],
  workAreas: [],
  workAreaHierarchy: [],
  positions: [],
  responsibleAreas: [],
  returnChecklistItems: [],
  checklistItemsLoaded: false,
  editingChecklistItemId: null,
  machines: [],
  editingMachineId: null,
  manageMachinesAreaFilter: 'ALL',
  requestSelectedMachineId: '',
  requestSelectedMachinePosition: '',
  requestSelectedKeyCodes: [],
  requestSelectedAccessories: [],
  serverStatus: null,
  allowSelfRegister: true,
  selectedPhotoBase64: null,
  selectedPhotoName: null,
  selectedPhotoMimeType: null,
  activeFilter: 'ALL',
  activeApprovalAreaFilter: 'ALL',
  activeApprovalViewMode: 'CHECKLIST',
  activeAreaMainFilter: 'ALL',
  dashboardEqGroupFilter: 'ALL',
  dashboardEqSearch: '',
  dashboardEqExpandedAreas: {},
  editingEqOriginalCode: '',
  checklistDrafts: {},
  returnPhotoDrafts: {},
  requestHistoryCache: {},

  isJwtExpiredLocally(token) {
    try {
      const parts = String(token || '').split('.');
      if (parts.length !== 3) return false;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64));
      if (payload && typeof payload.exp === 'number') {
        return Date.now() >= payload.exp * 1000;
      }
      return false;
    } catch {
      return false;
    }
  },

  saveLocalCache() {
    try {
      const token = window.ApiClient.getToken();
      if (!token || !this.currentUser) return;
      const payload = {
        version: 1,
        token,
        savedAt: new Date().toISOString(),
        user: this.currentUser,
        equipment: this.equipment,
        requests: this.requests,
        users: this.users,
        approvers: this.approvers,
        workAreas: this.workAreas,
        workAreaHierarchy: this.workAreaHierarchy,
        positions: this.positions,
        responsibleAreas: this.responsibleAreas,
        returnChecklistItems: this.returnChecklistItems,
        checklistItemsLoaded: this.checklistItemsLoaded,
        machines: this.machines,
        serverStatus: this.serverStatus,
        allowSelfRegister: this.allowSelfRegister
      };
      localStorage.setItem(APP_CACHE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // QuotaExceededError fallback: strip heavy base64 signature PNGs so cache still persists
      try {
        const token = window.ApiClient.getToken();
        if (!token || !this.currentUser) return;
        const liteRequests = (this.requests || []).map(r => ({
          ...r,
          borrower_signature: null,
          lender_signature: null,
          return_signature: null
        }));
        const litePayload = {
          version: 1,
          token,
          savedAt: new Date().toISOString(),
          user: this.currentUser,
          equipment: this.equipment,
          requests: liteRequests,
          users: this.users,
          approvers: this.approvers,
          workAreas: this.workAreas,
          workAreaHierarchy: this.workAreaHierarchy,
          positions: this.positions,
          responsibleAreas: this.responsibleAreas,
          returnChecklistItems: this.returnChecklistItems,
          checklistItemsLoaded: this.checklistItemsLoaded,
          machines: this.machines,
          serverStatus: this.serverStatus,
          allowSelfRegister: this.allowSelfRegister
        };
        localStorage.setItem(APP_CACHE_STORAGE_KEY, JSON.stringify(litePayload));
      } catch {
        // Ignore storage quota / private mode restrictions
      }
    }
  },

  loadLocalCache(expectedToken) {
    try {
      const raw = localStorage.getItem(APP_CACHE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !parsed.user || !parsed.user.id) return null;
      if (expectedToken && parsed.token !== expectedToken) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  clearLocalCache() {
    try {
      localStorage.removeItem(APP_CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  },

  applyBootstrapData(data, { persist = true } = {}) {
    if (!data) return;
    if (data.user) {
      this.currentUser = data.user;
    }
    if (data.serverStatus) {
      this.serverStatus = data.serverStatus;
      if (typeof data.serverStatus.allowSelfRegister === 'boolean') {
        this.allowSelfRegister = data.serverStatus.allowSelfRegister;
      }
    } else if (typeof data.allowSelfRegister === 'boolean') {
      this.allowSelfRegister = data.allowSelfRegister;
    }
    this.equipment = Array.isArray(data.equipment) ? data.equipment : [];
    this.requests = Array.isArray(data.requests) ? data.requests : [];
    this.approvers = Array.isArray(data.approvers) ? data.approvers : [];
    this.workAreas = Array.isArray(data.workAreas)
      ? data.workAreas.slice().sort(compareWorkAreaSubAreas)
      : [];
    const hierarchySource = Array.isArray(data.hierarchy) && data.hierarchy.length > 0
      ? data.hierarchy
      : (Array.isArray(data.workAreaHierarchy) && data.workAreaHierarchy.length > 0 ? data.workAreaHierarchy : null);
    this.workAreaHierarchy = hierarchySource
      ? hierarchySource.map(main => ({
          ...main,
          groups: (main.groups || []).map(group => ({
            ...group,
            sub_areas: (group.sub_areas || []).slice().sort(compareWorkAreaSubAreas)
          }))
        }))
      : this.buildLocalWorkAreaHierarchy(this.workAreas);
    this.positions = Array.isArray(data.positions) ? data.positions : [];
    this.responsibleAreas = Array.isArray(data.responsibleAreas) ? data.responsibleAreas : [];
    this.returnChecklistItems = Array.isArray(data.checklistItems)
      ? data.checklistItems
      : (Array.isArray(data.returnChecklistItems) ? data.returnChecklistItems : []);
    this.checklistItemsLoaded = true;
    this.machines = Array.isArray(data.machines) ? data.machines : [];
    this.users = this.isAdmin() && Array.isArray(data.users) ? data.users : [];
    this.requestHistoryCache = {};
    if (persist) {
      this.saveLocalCache();
    }
  },

  async loadBootstrapData() {
    const res = await window.ApiClient.getBootstrapData();
    if (!res || !res.success) {
      return res || { success: false, message: 'ไม่สามารถโหลดข้อมูลเริ่มต้นของระบบได้' };
    }
    this.applyBootstrapData(res, { persist: true });
    return res;
  },

  async handleManualSync() {
    if (!this.currentUser) return;
    const btn = document.getElementById('manualSyncBtn');
    if (btn) {
      btn.disabled = true;
      btn.classList.add('opacity-60');
    }
    try {
      const res = await this.loadBootstrapData();
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถอัปเดตข้อมูลจากเซิร์ฟเวอร์ได้', 'info');
        return;
      }
      this.renderHeader();
      this.navigateTo(this.currentTab || 'dashboard');
      this.showToast('อัปเดตข้อมูลล่าสุดจากเซิร์ฟเวอร์เรียบร้อยแล้ว', 'success');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('opacity-60');
      }
    }
  },

  mergeEquipmentUpdates(items = []) {
    if (!Array.isArray(items) || items.length === 0) return;
    const next = Array.isArray(this.equipment) ? this.equipment.slice() : [];
    items.forEach(item => {
      if (!item || !item.lototo_code) return;
      const idx = next.findIndex(e => e.lototo_code === item.lototo_code || (item.id && e.id === item.id));
      if (idx >= 0) {
        next[idx] = { ...next[idx], ...item };
      } else {
        next.push(item);
      }
    });
    next.sort((a, b) => String(a.lototo_code || '').localeCompare(String(b.lototo_code || ''), 'en', { numeric: true }));
    this.equipment = next;
  },

  applyMutationStorageStats(storageStats) {
    if (!storageStats) return;
    this.serverStatus = {
      ...(this.serverStatus || {}),
      storageStats
    };
  },

  syncApproversFromUsers() {
    if (!this.isAdmin() || !Array.isArray(this.users)) return;
    this.approvers = this.users
      .filter(u => u && u.role === 'ADMIN' && u.status === 'ACTIVE')
      .map(u => ({
        id: u.id,
        name: u.name,
        position: u.position,
        responsible_area: u.responsible_area,
        role: u.role
      }))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'th'));
  },

  upsertWorkAreaLocal(workArea) {
    if (!workArea || !workArea.id) return;
    const next = (this.workAreas || []).filter(w => w.id !== workArea.id);
    next.push(workArea);
    next.sort(compareWorkAreaSubAreas);
    this.workAreas = next;
    this.workAreaHierarchy = this.buildLocalWorkAreaHierarchy(this.workAreas);
    this.saveLocalCache();
  },

  removeWorkAreaLocal(areaId) {
    this.workAreas = (this.workAreas || []).filter(w => w.id !== areaId);
    this.workAreaHierarchy = this.buildLocalWorkAreaHierarchy(this.workAreas);
    this.saveLocalCache();
  },

  upsertRequestLocal(reqObj) {
    if (!reqObj || !reqObj.id) return;
    const idx = (this.requests || []).findIndex(r => r.id === reqObj.id);
    if (idx >= 0) {
      this.requests = this.requests.map((r, i) => (i === idx ? reqObj : r));
    } else {
      this.requests = [reqObj, ...(this.requests || [])];
    }
  },

  upsertMachineLocal(machineObj) {
    if (!machineObj || !machineObj.id) return;
    const idx = (this.machines || []).findIndex(m => m.id === machineObj.id);
    if (idx >= 0) {
      this.machines = this.machines.map((m, i) => (i === idx ? machineObj : m));
    } else {
      this.machines = [...(this.machines || []), machineObj];
    }
  },

  async init() {
    window.ApiClient.onUnauthorized = (msg) => this.handleUnauthorized(msg);
    this.setupEventListeners();

    const token = window.ApiClient.getToken();
    if (token) {
      if (this.isJwtExpiredLocally(token)) {
        window.ApiClient.logout();
        this.clearLocalCache();
      } else {
        // Hydrate directly from localStorage cache (0 automatic server requests on reload)
        const cached = this.loadLocalCache(token);
        if (cached) {
          this.applyBootstrapData(cached, { persist: false });
          this.renderHeader();
          this.navigateTo('dashboard');
          return;
        }

        // First-time load with valid token but no local cache yet: single bootstrap call
        const bootRes = await this.loadBootstrapData();
        if (bootRes.success && this.currentUser) {
          this.renderHeader();
          this.navigateTo('dashboard');
          return;
        }
        window.ApiClient.logout();
        this.clearLocalCache();
      }
    }

    this.currentUser = null;
    this.renderHeader();
    await this.showUnauthenticatedEntry();
  },

  async showUnauthenticatedEntry({ skipFetch = false } = {}) {
    const container = document.getElementById('mainContent');
    if (!container) return;

    if (skipFetch && this.serverStatus && this.serverStatus.databaseConnected && this.serverStatus.authConfigured) {
      this.renderAuthPage(container);
      return;
    }

    const initData = await window.ApiClient.getAuthInit();
    this.serverStatus = initData;
    if (initData && typeof initData.allowSelfRegister === 'boolean') {
      this.allowSelfRegister = initData.allowSelfRegister;
    }
    if (Array.isArray(initData.positions)) {
      this.positions = initData.positions;
    }
    if (initData && initData.databaseConnected && initData.authConfigured && initData.needsSetup) {
      this.renderInitialSetupPage(container);
      return;
    }

    this.renderAuthPage(container);
  },

  handleUnauthorized(msg) {
    if (!this.currentUser) return;
    this.clearLocalCache();
    this.currentUser = null;
    this.equipment = [];
    this.requests = [];
    this.users = [];
    this.approvers = [];
    this.workAreas = [];
    this.workAreaHierarchy = [];
    this.responsibleAreas = [];
    this.returnChecklistItems = [];
    this.checklistItemsLoaded = false;
    this.machines = [];
    this.checklistDrafts = {};
    this.returnPhotoDrafts = {};
    this.requestHistoryCache = {};
    this.renderHeader();
    if (msg) this.showToast(msg, 'info');
    this.showUnauthenticatedEntry({ skipFetch: true });
  },

  logout() {
    window.ApiClient.logout();
    this.clearLocalCache();
    this.currentUser = null;
    this.equipment = [];
    this.requests = [];
    this.users = [];
    this.approvers = [];
    this.workAreas = [];
    this.workAreaHierarchy = [];
    this.responsibleAreas = [];
    this.returnChecklistItems = [];
    this.checklistItemsLoaded = false;
    this.machines = [];
    this.checklistDrafts = {};
    this.returnPhotoDrafts = {};
    this.requestHistoryCache = {};
    this.renderHeader();
    this.showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
    this.showUnauthenticatedEntry({ skipFetch: true });
  },

  isAdmin(user = this.currentUser) {
    return Boolean(user && user.role === 'ADMIN');
  },

  buildLocalWorkAreaHierarchy(workAreas = []) {
    return DEFAULT_WORK_AREA_STRUCTURE.map(main => ({
      code: main.code,
      label: main.label,
      groups: main.groups.map(group => ({
        code: group.code,
        label: group.label,
        main_area: group.main_area,
        sub_areas: workAreas.filter(w => w.sub_group === group.code).sort(compareWorkAreaSubAreas)
      }))
    }));
  },

  getWorkAreaHierarchy() {
    if (Array.isArray(this.workAreaHierarchy) && this.workAreaHierarchy.length > 0) {
      return this.workAreaHierarchy;
    }
    return this.buildLocalWorkAreaHierarchy(this.workAreas);
  },

  renderWorkAreaDatalistHtml(datalistId = 'workAreaSuggestions') {
    const optionsSet = new Set();
    const hierarchy = this.getWorkAreaHierarchy();
    hierarchy.forEach(main => {
      main.groups.forEach(group => {
        (group.sub_areas || []).forEach(sub => {
          optionsSet.add(`${group.label} / ${sub.name}`);
        });
      });
    });
    (this.responsibleAreas || []).forEach(ra => {
      if (ra && ra.name) optionsSet.add(ra.name);
    });
    hierarchy.forEach(main => {
      optionsSet.add(main.label);
      main.groups.forEach(group => {
        optionsSet.add(`${main.label} / ${group.label}`);
      });
    });
    const options = Array.from(optionsSet);
    return `
      <datalist id="${escapeHtml(datalistId)}">
        ${options.map(opt => `<option value="${escapeHtml(opt)}"></option>`).join('')}
      </datalist>
    `;
  },

  isPneumaticEquipmentItem(eq) {
    if (!eq) return false;
    const cat = String(eq.category || '').toLowerCase();
    const col = String(eq.color || '').toLowerCase();
    return (
      cat.includes('ลม') ||
      cat.includes('valve') ||
      cat.includes('pneumatic') ||
      col.includes('เหลือง') ||
      col.includes('yellow')
    );
  },

  getLinkedMachinesForKeyCode(lototoCode) {
    const baseCode = extractBaseKeyCode(lototoCode);
    if (!baseCode) return [];
    const results = [];
    for (const m of this.machines || []) {
      const matchedPositions = [];
      for (const pm of m.position_mappings || []) {
        const hasKey =
          (pm.electric_keys || []).some(k => extractBaseKeyCode(k) === baseCode) ||
          (pm.pneumatic_keys || []).some(k => extractBaseKeyCode(k) === baseCode);
        if (hasKey && pm.position_name) {
          matchedPositions.push(pm.position_name);
        }
      }
      if (matchedPositions.length > 0) {
        results.push({ machine: m, positions: matchedPositions });
      }
    }
    return results;
  },

  getMachineTotalKeyCount(machine) {
    const seen = new Set();
    for (const pm of (machine && machine.position_mappings) || []) {
      for (const k of pm.electric_keys || []) {
        const c = extractBaseKeyCode(k);
        if (c) seen.add(c);
      }
      for (const k of pm.pneumatic_keys || []) {
        const c = extractBaseKeyCode(k);
        if (c) seen.add(c);
      }
    }
    return seen.size;
  },

  parseEquipmentAreaBucket(eq, linkedMachines = []) {
    const rawLoc = String((eq && eq.storage_location) || '').trim();
    const parts = rawLoc.split('/').map(s => s.trim()).filter(Boolean);
    const workAreas = Array.isArray(this.workAreas) ? this.workAreas : [];

    const matchWorkArea = (groupCandidate, subCandidate) => {
      const gKey = normalizeAreaMatchKey(groupCandidate);
      const sKey = normalizeAreaMatchKey(subCandidate);
      if (!sKey) return null;
      if (gKey) {
        const exact = workAreas.find(
          w => normalizeAreaMatchKey(w.sub_group) === gKey && normalizeAreaMatchKey(w.name) === sKey
        );
        if (exact) return exact;
      }
      const bySubOnly = workAreas.filter(w => normalizeAreaMatchKey(w.name) === sKey);
      if (bySubOnly.length === 1) return bySubOnly[0];
      return null;
    };

    const normalizeKnownGroup = (val) => {
      const norm = normalizeAreaMatchKey(val);
      if (norm === 'PD1PACK') return { mainArea: 'PD1', groupLabel: 'PD1 Pack' };
      if (norm === 'PD1MIX') return { mainArea: 'PD1', groupLabel: 'PD1 Mix' };
      if (norm === 'PD2PACK') return { mainArea: 'PD2', groupLabel: 'PD2 Pack' };
      if (norm === 'PD2MIX') return { mainArea: 'PD2', groupLabel: 'PD2 Mix' };
      return null;
    };

    let matchedArea = null;
    let parsedGroup = null;
    let parsedSub = '';

    if (parts.length >= 3) {
      matchedArea = matchWorkArea(parts[1], parts[2]);
      parsedGroup = normalizeKnownGroup(parts[1]);
      parsedSub = parts.slice(2).join(' / ');
    } else if (parts.length === 2) {
      matchedArea = matchWorkArea(parts[0], parts[1]);
      parsedGroup = normalizeKnownGroup(parts[0]);
      parsedSub = parts[1];
    } else if (parts.length === 1) {
      matchedArea = matchWorkArea('', parts[0]);
      parsedGroup = normalizeKnownGroup(parts[0]);
      parsedSub = parts[0];
    }

    if (matchedArea) {
      return {
        areaKey: `${matchedArea.sub_group} / ${matchedArea.name}`,
        mainArea: matchedArea.main_area,
        groupLabel: matchedArea.sub_group,
        subLabel: matchedArea.name,
        storageLocation: `${matchedArea.sub_group} / ${matchedArea.name}`,
        workAreaId: matchedArea.id,
        sortRef: matchedArea
      };
    }

    if (parsedGroup) {
      const subName = parsedSub && normalizeAreaMatchKey(parsedSub) !== normalizeAreaMatchKey(parsedGroup.groupLabel)
        ? parsedSub
        : 'ทั่วไป';
      return {
        areaKey: `${parsedGroup.groupLabel} / ${subName}`,
        mainArea: parsedGroup.mainArea,
        groupLabel: parsedGroup.groupLabel,
        subLabel: subName,
        storageLocation: subName === 'ทั่วไป' ? parsedGroup.groupLabel : `${parsedGroup.groupLabel} / ${subName}`,
        workAreaId: null,
        sortRef: { main_area: parsedGroup.mainArea, name: subName }
      };
    }

    if (linkedMachines.length > 0 && linkedMachines[0].machine) {
      const m0 = linkedMachines[0].machine;
      const wa = this.findWorkAreaForMachine(m0);
      if (wa) {
        return {
          areaKey: `${wa.sub_group} / ${wa.name}`,
          mainArea: wa.main_area,
          groupLabel: wa.sub_group,
          subLabel: wa.name,
          storageLocation: `${wa.sub_group} / ${wa.name}`,
          workAreaId: wa.id,
          sortRef: wa
        };
      }
      if (m0.work_area_group && m0.work_area_sub) {
        return {
          areaKey: `${m0.work_area_group} / ${m0.work_area_sub}`,
          mainArea: m0.work_area_main || 'PD1',
          groupLabel: m0.work_area_group,
          subLabel: m0.work_area_sub,
          storageLocation: `${m0.work_area_group} / ${m0.work_area_sub}`,
          workAreaId: m0.work_area_id || null,
          sortRef: { main_area: m0.work_area_main || 'PD1', name: m0.work_area_sub }
        };
      }
    }

    const inferred = inferResponsibleAreaLink(rawLoc);
    if (inferred) {
      return {
        areaKey: `${inferred.sub_group} / ${rawLoc || 'ทั่วไป'}`,
        mainArea: inferred.main_area,
        groupLabel: inferred.sub_group,
        subLabel: rawLoc || 'ทั่วไป',
        storageLocation: rawLoc || inferred.sub_group,
        workAreaId: null,
        sortRef: { main_area: inferred.main_area, name: rawLoc || 'ทั่วไป' }
      };
    }

    const fallbackName = rawLoc || 'ไม่ระบุพื้นที่';
    return {
      areaKey: `OTHER / ${fallbackName}`,
      mainArea: 'OTHER',
      groupLabel: 'พื้นที่อื่นๆ / คลังกลาง',
      subLabel: fallbackName,
      storageLocation: fallbackName,
      workAreaId: null,
      sortRef: { main_area: 'OTHER', name: fallbackName }
    };
  },

  buildDashboardEquipmentAreaGroups() {
    const groupOrder = {
      'PD1 Pack': 0,
      'PD1 Mix': 1,
      'PD2 Pack': 2,
      'PD2 Mix': 3
    };
    const bucketMap = new Map();

    const ensureBucket = (meta) => {
      if (!bucketMap.has(meta.areaKey)) {
        bucketMap.set(meta.areaKey, {
          ...meta,
          items: [],
          machines: []
        });
      }
      return bucketMap.get(meta.areaKey);
    };

    // Index all equipment items into area buckets
    for (const eq of this.equipment || []) {
      const linkedMachines = this.getLinkedMachinesForKeyCode(eq.lototo_code);
      const meta = this.parseEquipmentAreaBucket(eq, linkedMachines);
      const bucket = ensureBucket(meta);
      bucket.items.push({ eq, linkedMachines });
    }

    // Attach machines to their matching area buckets (also ensures areas with machines appear even if keys are shared)
    for (const m of this.machines || []) {
      const wa = this.findWorkAreaForMachine(m);
      const groupLabel = wa ? wa.sub_group : (m.work_area_group || 'พื้นที่อื่นๆ / คลังกลาง');
      const subLabel = wa ? wa.name : (m.work_area_sub || 'ทั่วไป');
      const mainArea = wa ? wa.main_area : (m.work_area_main || 'OTHER');
      const areaKey = mainArea === 'OTHER' ? `OTHER / ${subLabel}` : `${groupLabel} / ${subLabel}`;
      const bucket = ensureBucket({
        areaKey,
        mainArea,
        groupLabel,
        subLabel,
        storageLocation: mainArea === 'OTHER' ? subLabel : `${groupLabel} / ${subLabel}`,
        workAreaId: wa ? wa.id : (m.work_area_id || null),
        sortRef: wa || { main_area: mainArea, name: subLabel }
      });
      if (!bucket.machines.some(existing => existing.id === m.id)) {
        bucket.machines.push(m);
      }
    }

    const buckets = Array.from(bucketMap.values());
    buckets.forEach(b => {
      b.items.sort((a, bItem) =>
        String(a.eq.lototo_code || '').localeCompare(String(bItem.eq.lototo_code || ''), 'en', { numeric: true })
      );
      b.machines.sort((a, bM) => String(a.name || '').localeCompare(String(bM.name || ''), 'th', { numeric: true }));
    });

    buckets.sort((a, b) => {
      const gA = groupOrder[a.groupLabel] !== undefined ? groupOrder[a.groupLabel] : 99;
      const gB = groupOrder[b.groupLabel] !== undefined ? groupOrder[b.groupLabel] : 99;
      if (gA !== gB) return gA - gB;
      if (a.groupLabel !== b.groupLabel) {
        return a.groupLabel.localeCompare(b.groupLabel, 'th', { numeric: true });
      }
      return compareWorkAreaSubAreas(a.sortRef, b.sortRef);
    });

    // Compute group filter tabs
    const groupCounts = new Map();
    buckets.forEach(b => {
      const prev = groupCounts.get(b.groupLabel) || { count: 0, areas: 0 };
      groupCounts.set(b.groupLabel, { count: prev.count + b.items.length, areas: prev.areas + 1 });
    });

    const groupTabs = [
      { key: 'ALL', label: 'ทั้งหมด', count: (this.equipment || []).length, areas: buckets.length }
    ];
    Array.from(groupCounts.entries())
      .sort((a, b) => {
        const oA = groupOrder[a[0]] !== undefined ? groupOrder[a[0]] : 99;
        const oB = groupOrder[b[0]] !== undefined ? groupOrder[b[0]] : 99;
        return oA !== oB ? oA - oB : a[0].localeCompare(b[0], 'th');
      })
      .forEach(([label, stat]) => {
        groupTabs.push({ key: label, label, count: stat.count, areas: stat.areas });
      });

    return { buckets, groupTabs };
  },

  setDashboardEqGroupFilter(groupKey) {
    this.dashboardEqGroupFilter = groupKey || 'ALL';
    this.updateDashboardEquipmentInventoryDom();
  },

  setDashboardEqSearch(query) {
    this.dashboardEqSearch = String(query || '');
    this.updateDashboardEquipmentInventoryDom();
  },

  toggleDashboardEqArea(areaKey) {
    if (!areaKey) return;
    const isCurrentlyOpen = this.isDashboardEqAreaExpanded(areaKey);
    this.dashboardEqExpandedAreas[areaKey] = !isCurrentlyOpen;
    this.updateDashboardEquipmentInventoryDom();
  },

  expandCollapseAllDashboardEqAreas(expand) {
    const { buckets } = this.buildDashboardEquipmentAreaGroups();
    buckets.forEach(b => {
      this.dashboardEqExpandedAreas[b.areaKey] = Boolean(expand);
    });
    this.updateDashboardEquipmentInventoryDom();
  },

  isDashboardEqAreaExpanded(areaKey, indexInFiltered = -1) {
    if ((this.dashboardEqSearch || '').trim()) return true;
    if (Object.prototype.hasOwnProperty.call(this.dashboardEqExpandedAreas || {}, areaKey)) {
      return Boolean(this.dashboardEqExpandedAreas[areaKey]);
    }
    return indexInFiltered === 0;
  },

  updateDashboardEquipmentInventoryDom() {
    const tabsEl = document.getElementById('dashboardEqGroupTabs');
    const listEl = document.getElementById('dashboardEqInventoryContainer');
    const summaryEl = document.getElementById('dashboardEqSummaryText');
    if (!listEl) return;

    const { buckets, groupTabs } = this.buildDashboardEquipmentAreaGroups();
    if (tabsEl) {
      tabsEl.innerHTML = this.renderDashboardEqGroupTabsHtml(groupTabs);
    }
    if (summaryEl) {
      summaryEl.innerText = `จัดหมวดหมู่ตามแหล่งพื้นที่และเครื่องจักรที่เชื่อมโยง (ทั้งหมด ${(this.equipment || []).length} รายการ · ${buckets.length} พื้นที่)`;
    }
    listEl.innerHTML = this.renderDashboardEquipmentInventoryHtml(buckets);
  },

  renderDashboardEqGroupTabsHtml(groupTabs) {
    const active = this.dashboardEqGroupFilter || 'ALL';
    return groupTabs.map(tab => {
      const isSelected = active === tab.key;
      const cls = isSelected
        ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-sm'
        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200';
      return `
        <button type="button" data-group="${escapeHtml(tab.key)}" onclick="App.setDashboardEqGroupFilter(this.dataset.group)" class="px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ${cls}">
          <span>${escapeHtml(tab.label)}</span>
          <span class="px-1.5 py-0.2 rounded-full text-[10px] ${isSelected ? 'bg-amber-400/20 text-amber-300' : 'bg-white text-slate-500 border border-slate-200'}">${tab.count}</span>
        </button>
      `;
    }).join('');
  },

  renderDashboardEquipmentInventoryHtml(precomputedBuckets = null) {
    const admin = this.isAdmin();
    const { buckets } = precomputedBuckets
      ? { buckets: precomputedBuckets }
      : this.buildDashboardEquipmentAreaGroups();

    if (buckets.length === 0 && (this.equipment || []).length === 0) {
      return `
        <div class="text-center py-8 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
          <div class="text-3xl mb-2">🔐</div>
          <div class="text-sm font-semibold text-slate-600">ยังไม่มีรายการอุปกรณ์ LOTOTO ในคลังสถานี</div>
          ${admin ? `
            <button type="button" onclick="App.showAddEquipmentModal()" class="mt-3 px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow transition">
              + เพิ่มอุปกรณ์ LOTOTO
            </button>
          ` : `
            <p class="text-xs text-slate-400 mt-1">กรุณาติดต่อ Admin เพื่อเพิ่มรายการอุปกรณ์ LOTOTO เข้าระบบ</p>
          `}
        </div>
      `;
    }

    const activeGroup = this.dashboardEqGroupFilter || 'ALL';
    const searchTerm = (this.dashboardEqSearch || '').trim().toLowerCase();

    const filteredBuckets = [];
    for (const bucket of buckets) {
      if (activeGroup !== 'ALL' && bucket.groupLabel !== activeGroup) continue;

      if (!searchTerm) {
        filteredBuckets.push({
          ...bucket,
          visibleItems: bucket.items,
          visibleMachines: bucket.machines
        });
        continue;
      }

      const areaMatched =
        bucket.groupLabel.toLowerCase().includes(searchTerm) ||
        bucket.subLabel.toLowerCase().includes(searchTerm) ||
        bucket.storageLocation.toLowerCase().includes(searchTerm);

      const matchedMachines = areaMatched
        ? bucket.machines
        : bucket.machines.filter(m => {
            if ((m.name || '').toLowerCase().includes(searchTerm)) return true;
            return (m.position_mappings || []).some(pm =>
              (pm.electric_keys || []).some(k => k.toLowerCase().includes(searchTerm)) ||
              (pm.pneumatic_keys || []).some(k => k.toLowerCase().includes(searchTerm))
            );
          });

      const matchedItems = areaMatched
        ? bucket.items
        : bucket.items.filter(({ eq, linkedMachines }) => {
            if ((eq.lototo_code || '').toLowerCase().includes(searchTerm)) return true;
            if ((eq.name || '').toLowerCase().includes(searchTerm)) return true;
            if ((eq.category || '').toLowerCase().includes(searchTerm)) return true;
            if ((eq.storage_location || '').toLowerCase().includes(searchTerm)) return true;
            if ((eq.notes || '').toLowerCase().includes(searchTerm)) return true;
            if ((eq.current_borrower_name || '').toLowerCase().includes(searchTerm)) return true;
            return linkedMachines.some(lm => (lm.machine.name || '').toLowerCase().includes(searchTerm));
          });

      if (areaMatched || matchedItems.length > 0 || matchedMachines.length > 0) {
        filteredBuckets.push({
          ...bucket,
          visibleItems: matchedItems,
          visibleMachines: matchedMachines
        });
      }
    }

    if (filteredBuckets.length === 0) {
      return `
        <div class="text-center py-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-2">
          <div class="text-2xl">🔎</div>
          <div class="text-xs font-semibold text-slate-600">ไม่พบอุปกรณ์หรือเครื่องจักรที่ตรงกับคำค้นหา "${escapeHtml(this.dashboardEqSearch)}"</div>
          <button type="button" onclick="App.setDashboardEqSearch(''); App.setDashboardEqGroupFilter('ALL'); const i=document.getElementById('dashboardEqSearchInput'); if(i) i.value='';" class="px-3 py-1.5 text-[11px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg">
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      `;
    }

    const getGroupBadgeClass = (groupLabel) => {
      if (groupLabel === 'PD1 Pack') return 'bg-amber-100 text-amber-900 border-amber-200';
      if (groupLabel === 'PD1 Mix') return 'bg-violet-100 text-violet-900 border-violet-200';
      if (groupLabel === 'PD2 Pack') return 'bg-sky-100 text-sky-900 border-sky-200';
      if (groupLabel === 'PD2 Mix') return 'bg-teal-100 text-teal-900 border-teal-200';
      return 'bg-slate-200 text-slate-700 border-slate-300';
    };

    return `
      <div class="space-y-3">
        ${filteredBuckets.map((bucket, idx) => {
          const isOpen = this.isDashboardEqAreaExpanded(bucket.areaKey, idx);
          const totalInArea = bucket.visibleItems.length;
          const availInArea = bucket.visibleItems.filter(x => x.eq.equipment_status === 'AVAILABLE').length;
          const activeInArea = bucket.visibleItems.filter(x => x.eq.equipment_status === 'LOCKED' || x.eq.equipment_status === 'BORROWED').length;

          return `
            <div class="rounded-2xl border ${isOpen ? 'border-amber-300/80 shadow-sm' : 'border-slate-200'} bg-white overflow-hidden transition">
              <!-- Collapsible Area Header -->
              <div
                data-area-key="${escapeHtml(bucket.areaKey)}"
                onclick="App.toggleDashboardEqArea(this.dataset.areaKey)"
                class="px-4 py-3 ${isOpen ? 'bg-amber-50/50 border-b border-slate-200' : 'bg-slate-50/70 hover:bg-slate-100/70'} cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition"
              >
                <div class="flex items-center gap-2 flex-wrap min-w-0">
                  <span class="w-5 h-5 rounded-md bg-white border border-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0">
                    ${isOpen ? '▾' : '▸'}
                  </span>
                  <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-lg border ${getGroupBadgeClass(bucket.groupLabel)} shrink-0">
                    ${escapeHtml(bucket.groupLabel)}
                  </span>
                  <span class="font-extrabold text-slate-800 text-sm">${escapeHtml(bucket.subLabel)}</span>
                  <div class="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold">
                    <span class="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">${totalInArea} ชิ้น</span>
                    <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">พร้อมใช้ ${availInArea}</span>
                    ${activeInArea > 0 ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">กำลังล็อก/ยืม ${activeInArea}</span>` : ''}
                    ${bucket.visibleMachines.length > 0 ? `<span class="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">⚙️ ${bucket.visibleMachines.length} เครื่องจักร</span>` : ''}
                  </div>
                </div>

                ${admin ? `
                  <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      data-storage="${escapeHtml(bucket.storageLocation)}"
                      data-area-id="${escapeHtml(bucket.workAreaId || '')}"
                      onclick="event.stopPropagation(); App.showAddEquipmentModal(this.dataset.storage, this.dataset.areaId)"
                      class="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm transition"
                    >
                      + เพิ่มอุปกรณ์ในพื้นที่นี้
                    </button>
                    <button
                      type="button"
                      data-area-id="${escapeHtml(bucket.workAreaId || '')}"
                      onclick="event.stopPropagation(); App.showManageMachinesModal(this.dataset.areaId || null)"
                      class="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition"
                    >
                      ⚙️ จัดการเครื่องจักร
                    </button>
                  </div>
                ` : ''}
              </div>

              ${isOpen ? `
                <div class="p-4 space-y-3.5 bg-white">
                  ${bucket.visibleMachines.length > 0 ? `
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="text-xs font-bold text-slate-700">
                          ⚙️ เครื่องจักรในพื้นที่ ${escapeHtml(bucket.subLabel)} (${bucket.visibleMachines.length} เครื่อง)
                        </div>
                        ${admin ? `
                          <span class="text-[11px] text-amber-700 font-semibold">คลิกชื่อเครื่องจักรเพื่อเพิ่ม ลบ หรือเปลี่ยนรหัสกุญแจของเครื่องนั้น</span>
                        ` : ''}
                      </div>
                      <div class="flex flex-wrap gap-1.5">
                        ${bucket.visibleMachines.map(m => {
                          const keyCount = this.getMachineTotalKeyCount(m);
                          return admin ? `
                            <button
                              type="button"
                              onclick="App.openEditMachineModal('${escapeHtml(m.id)}')"
                              title="คลิกเพื่อแก้ไขรหัสกุญแจหรืออุปกรณ์ของเครื่อง ${escapeHtml(m.name)}"
                              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 text-slate-800 hover:text-amber-900 border border-slate-200 hover:border-amber-300 text-[11px] font-semibold shadow-sm transition"
                            >
                              <span>⚙️ ${escapeHtml(m.name)}</span>
                              <span class="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono">${keyCount}</span>
                              <span class="text-amber-600">✏️</span>
                            </button>
                          ` : `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-200 text-[11px] font-semibold">
                              <span>⚙️ ${escapeHtml(m.name)}</span>
                              <span class="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 font-mono">${keyCount}</span>
                            </span>
                          `;
                        }).join('')}
                      </div>
                    </div>
                  ` : ''}

                  ${bucket.visibleItems.length === 0 ? `
                    <div class="text-center py-5 text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
                      ยังไม่มีอุปกรณ์ที่จัดเก็บหลักในพื้นที่นี้ (รหัสกุญแจของเครื่องจักรอาจใช้ร่วมกับพื้นที่อื่น หรือกด "+ เพิ่มอุปกรณ์ในพื้นที่นี้")
                    </div>
                  ` : `
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      ${bucket.visibleItems.map(({ eq, linkedMachines }) => {
                        const statusInfo = window.LototoCalculationEngine
                          ? window.LototoCalculationEngine.translateEquipmentStatus(eq.equipment_status)
                          : { labelTh: eq.equipment_status, bg: 'bg-gray-100 text-gray-800' };
                        const isPneumatic = this.isPneumaticEquipmentItem(eq);
                        const isBusy = eq.equipment_status === 'LOCKED' || eq.equipment_status === 'BORROWED';
                        const codeBadgeCls = isPneumatic
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-sky-50 text-sky-900 border-sky-200';
                        const dotCls = isPneumatic ? 'bg-amber-400 border border-amber-500' : 'bg-sky-500';
                        const linkedPreview = linkedMachines.slice(0, 2).map(lm => lm.machine.name).join(', ');
                        const linkedMore = linkedMachines.length > 2 ? ` +${linkedMachines.length - 2}` : '';

                        return `
                          <div class="border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between hover:border-amber-300 transition bg-slate-50/50">
                            <div>
                              <div class="flex items-start justify-between gap-2">
                                <span class="inline-flex items-center gap-1.5 font-mono text-xs font-bold px-2 py-0.5 rounded-lg border ${codeBadgeCls}">
                                  <span class="w-2 h-2 rounded-full ${dotCls} shrink-0"></span>
                                  <span>${escapeHtml(eq.lototo_code)}</span>
                                </span>
                                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusInfo.bg} shrink-0">
                                  ${escapeHtml(statusInfo.labelTh)}
                                </span>
                              </div>
                              <div class="font-bold text-slate-800 text-xs md:text-sm mt-2 line-clamp-1" title="${escapeHtml(eq.name)}">${escapeHtml(eq.name)}</div>
                              ${linkedMachines.length > 0 ? `
                                <div class="text-[11px] text-slate-600 mt-1 line-clamp-2" title="${escapeHtml(linkedMachines.map(lm => lm.machine.name).join(', '))}">
                                  ⚙️ ${escapeHtml(linkedPreview)}${linkedMore ? `<span class="text-slate-400 font-semibold">${escapeHtml(linkedMore)}</span>` : ''}
                                </div>
                              ` : (eq.notes ? `
                                <div class="text-[11px] text-slate-500 mt-1 line-clamp-1" title="${escapeHtml(eq.notes)}">
                                  📝 ${escapeHtml(eq.notes)}
                                </div>
                              ` : '')}
                              ${eq.current_borrower_name ? `
                                <div class="text-[11px] bg-amber-50 text-amber-800 px-2 py-1 rounded mt-2 border border-amber-200">
                                  ผู้ยืม: <strong>${escapeHtml(eq.current_borrower_name)}</strong>
                                </div>
                              ` : ''}
                            </div>

                            <div class="mt-3 pt-2 border-t border-slate-200/70 space-y-2">
                              <div class="flex items-center justify-between text-[11px] text-slate-400 gap-2">
                                <span class="truncate">${escapeHtml(eq.category)}</span>
                                <button
                                  type="button"
                                  onclick="App.openRequestForEquipment('${escapeHtml(eq.lototo_code)}')"
                                  class="text-amber-600 font-bold hover:underline shrink-0"
                                  ${eq.equipment_status !== 'AVAILABLE' ? 'disabled style="opacity:0.4;cursor:not-allowed"' : ''}
                                >
                                  ขอยืมชิ้นนี้ &rarr;
                                </button>
                              </div>
                              ${admin ? `
                                <div class="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-200/50">
                                  <button
                                    type="button"
                                    onclick="App.showEditEquipmentModal('${escapeHtml(eq.id)}')"
                                    class="flex-1 px-2 py-1 text-[11px] font-semibold rounded-lg bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 transition text-center"
                                  >
                                    ✏️ แก้ไข/เปลี่ยนรหัส
                                  </button>
                                  <button
                                    type="button"
                                    onclick="App.openDeleteEquipmentModal('${escapeHtml(eq.id)}')"
                                    ${isBusy ? 'disabled title="กำลังถูกยืมหรือล็อกอยู่ ไม่สามารถลบได้"' : 'title="ลบอุปกรณ์นี้"'}
                                    class="px-2 py-1 text-[11px] font-semibold rounded-lg border transition ${isBusy ? 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed' : 'bg-white hover:bg-rose-50 text-rose-600 border-rose-200'}"
                                  >
                                    🗑️
                                  </button>
                                </div>
                              ` : ''}
                            </div>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  `}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  findWorkAreaForMachine(machine) {
    if (!machine) return null;
    if (machine.work_area_id) {
      const byId = this.workAreas.find(w => w.id === machine.work_area_id);
      if (byId) return byId;
    }
    const targetSubKey = normalizeAreaMatchKey(machine.work_area_sub);
    return this.workAreas.find(
      w => w.sub_group === machine.work_area_group && normalizeAreaMatchKey(w.name) === targetSubKey
    ) || null;
  },

  getMachinesForWorkArea(groupCode = '', subId = '') {
    const list = Array.isArray(this.machines) ? this.machines : [];
    if (subId) {
      const subObj = this.workAreas.find(w => w.id === subId);
      if (subObj) {
        const subKey = normalizeAreaMatchKey(subObj.name);
        return list.filter(
          m => (m.work_area_id && m.work_area_id === subObj.id) ||
               (m.work_area_group === subObj.sub_group && normalizeAreaMatchKey(m.work_area_sub) === subKey)
        );
      }
    }
    if (groupCode) {
      return list.filter(m => m.work_area_group === groupCode);
    }
    return list;
  },

  findEquipmentByBaseCode(code) {
    const target = extractBaseKeyCode(code);
    if (!target) return null;
    return (this.equipment || []).find(eq => extractBaseKeyCode(eq.lototo_code) === target) || null;
  },

  buildPositionOptionsHtml(selectedValue = '', placeholder = '-- เลือกตำแหน่ง --', includeFallbackCurrent = true) {
    const trimmedSelected = String(selectedValue || '').trim();
    const list = Array.isArray(this.positions) ? this.positions : [];
    const hasMatch = trimmedSelected
      ? list.some(p => p.name.toLowerCase() === trimmedSelected.toLowerCase())
      : false;

    const options = [`<option value="">${escapeHtml(placeholder)}</option>`];
    list.forEach(p => {
      const isSelected = trimmedSelected && p.name.toLowerCase() === trimmedSelected.toLowerCase();
      options.push(`<option value="${escapeHtml(p.name)}" ${isSelected ? 'selected' : ''}>${escapeHtml(p.name)}</option>`);
    });

    if (includeFallbackCurrent && trimmedSelected && !hasMatch) {
      options.push(`<option value="${escapeHtml(trimmedSelected)}" selected>${escapeHtml(trimmedSelected)} (ค่าเดิม)</option>`);
    }

    return options.join('');
  },

  renderPositionDatalistHtml(datalistId = 'positionSuggestions') {
    const list = Array.isArray(this.positions) ? this.positions : [];
    return `
      <datalist id="${escapeHtml(datalistId)}">
        ${list.map(p => `<option value="${escapeHtml(p.name)}"></option>`).join('')}
      </datalist>
    `;
  },

  syncAllPositionSelects(preferValue = null, targetSelectId = null) {
    const selectConfigs = [
      { id: 'newUserPosition', placeholder: '-- เลือกตำแหน่ง --', fallback: false },
      { id: 'editUserPosition', placeholder: '-- เลือกตำแหน่ง --', fallback: true },
      { id: 'regPosition', placeholder: '-- เลือกตำแหน่ง --', fallback: false }
    ];

    selectConfigs.forEach(cfg => {
      const sel = document.getElementById(cfg.id);
      if (!sel || sel.tagName !== 'SELECT') return;
      const desired = (preferValue && (!targetSelectId || targetSelectId === cfg.id))
        ? preferValue
        : sel.value;
      sel.innerHTML = this.buildPositionOptionsHtml(desired, cfg.placeholder, cfg.fallback);
    });
  },

  editingPositionId: null,
  renderManagePositionsModalList(targetSelectId = '') {
    const list = Array.isArray(this.positions) ? this.positions : [];
    if (list.length === 0) {
      return `
        <div class="text-center py-6 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60">
          <div class="text-xs font-semibold text-slate-500">ยังไม่มีรายการตำแหน่งในระบบ</div>
          <div class="text-[11px] text-slate-400 mt-1">พิมพ์ชื่อตำแหน่งด้านบนแล้วกด "+ เพิ่ม"</div>
        </div>
      `;
    }

    return `
      <div class="space-y-2 max-h-64 overflow-y-auto pr-0.5">
        ${list.map((pos, idx) => {
          const isEditing = this.editingPositionId === pos.id;
          if (isEditing) {
            return `
              <form class="flex items-center gap-1.5 p-2 rounded-xl border border-amber-300 bg-amber-50/40" onsubmit="App.saveEditPosition(event, '${escapeHtml(pos.id)}', '${escapeHtml(targetSelectId)}')">
                <input
                  type="text"
                  id="editPosInput_${escapeHtml(pos.id)}"
                  required
                  maxlength="100"
                  value="${escapeHtml(pos.name)}"
                  class="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                <button type="submit" id="saveEditPosBtn_${escapeHtml(pos.id)}" class="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shrink-0">
                  บันทึก
                </button>
                <button type="button" onclick="App.cancelEditPosition('${escapeHtml(targetSelectId)}')" class="px-2 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 shrink-0">
                  ยกเลิก
                </button>
              </form>
            `;
          }
          return `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center shrink-0">
                  ${idx + 1}
                </span>
                <span class="font-semibold text-slate-800 text-xs md:text-sm truncate">${escapeHtml(pos.name)}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick="App.startEditPosition('${escapeHtml(pos.id)}', '${escapeHtml(targetSelectId)}')"
                  class="px-2 py-1 text-[11px] font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
                  title="แก้ไขชื่อตำแหน่ง"
                >
                  ✏️ แก้ไข
                </button>
                <button
                  type="button"
                  onclick="App.openDeletePositionModal('${escapeHtml(pos.id)}', '${escapeHtml(targetSelectId)}')"
                  class="px-2 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
                  title="ลบตำแหน่งนี้"
                >
                  🗑️ ลบ
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  startEditPosition(positionId, targetSelectId = '') {
    this.editingPositionId = positionId;
    const modalList = document.getElementById('managePositionsModalList');
    if (modalList) {
      modalList.innerHTML = this.renderManagePositionsModalList(targetSelectId);
      setTimeout(() => {
        const inp = document.getElementById(`editPosInput_${positionId}`);
        if (inp) {
          inp.focus();
          inp.select();
        }
      }, 20);
    } else if (this.currentTab === 'accounts') {
      const accountPositionsBody = document.getElementById('accountPositionsCardBody');
      if (accountPositionsBody) {
        accountPositionsBody.innerHTML = this.renderAccountPositionsChipsHtml();
        setTimeout(() => {
          const inp = document.getElementById(`accountEditPosInput_${positionId}`);
          if (inp) {
            inp.focus();
            inp.select();
          }
        }, 20);
      }
    }
  },

  cancelEditPosition(targetSelectId = '') {
    this.editingPositionId = null;
    const modalList = document.getElementById('managePositionsModalList');
    if (modalList) {
      modalList.innerHTML = this.renderManagePositionsModalList(targetSelectId);
    }
    if (this.currentTab === 'accounts') {
      const accountPositionsBody = document.getElementById('accountPositionsCardBody');
      if (accountPositionsBody) {
        accountPositionsBody.innerHTML = this.renderAccountPositionsChipsHtml();
      }
    }
  },

  async saveEditPosition(e, positionId, targetSelectId = '', inputPrefix = 'editPosInput_') {
    e.preventDefault();
    if (!this.isAdmin()) return;
    const inp = document.getElementById(`${inputPrefix}${positionId}`);
    const newName = inp ? inp.value.trim() : '';
    if (!newName) {
      this.showToast('กรุณาระบุชื่อตำแหน่ง', 'info');
      return;
    }

    const oldPos = this.positions.find(p => p.id === positionId);
    const oldName = oldPos ? oldPos.name : null;

    const res = await window.ApiClient.updatePosition(positionId, newName);
    if (!res.success) {
      this.showToast(res.message || 'ไม่สามารถแก้ไขตำแหน่งได้', 'info');
      return;
    }

    this.editingPositionId = null;
    this.showToast(res.message || 'แก้ไขตำแหน่งสำเร็จ', 'success');
    const updatedPos = res.position || { id: positionId, name: newName };
    this.positions = this.positions.map(p => (p.id === positionId ? { ...p, ...updatedPos } : p));
    this.saveLocalCache();

    const updatedName = res.position ? res.position.name : newName;
    ['newUserPosition', 'editUserPosition', 'regPosition'].forEach(selId => {
      const sel = document.getElementById(selId);
      if (sel && sel.tagName === 'SELECT' && oldName && sel.value === oldName) {
        sel.innerHTML = this.buildPositionOptionsHtml(updatedName, '-- เลือกตำแหน่ง --', selId === 'editUserPosition');
      }
    });
    this.syncAllPositionSelects(null, targetSelectId || null);

    const modalList = document.getElementById('managePositionsModalList');
    if (modalList) {
      modalList.innerHTML = this.renderManagePositionsModalList(targetSelectId);
    }
    if (this.currentTab === 'accounts') {
      const accountPositionsBody = document.getElementById('accountPositionsCardBody');
      if (accountPositionsBody) {
        accountPositionsBody.innerHTML = this.renderAccountPositionsChipsHtml();
      }
    }
  },

  showManagePositionsModal(targetSelectId = '') {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่เพิ่ม แก้ไข หรือลบตำแหน่งได้', 'info');
      return;
    }

    this.editingPositionId = null;
    document.getElementById('managePositionsModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[55] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'managePositionsModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">💼 จัดการตำแหน่งงาน</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">เพิ่ม แก้ไข หรือลบรายการตำแหน่งงานสำหรับใช้ในระบบ LOTOTO</p>
          </div>
          <button onclick="document.getElementById('managePositionsModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form class="flex items-center gap-2" onsubmit="App.handleAddPosition(event, 'modalNewPositionInput', 'modalAddPositionBtn', '${escapeHtml(targetSelectId)}')">
          <input
            type="text"
            id="modalNewPositionInput"
            required
            maxlength="100"
            placeholder="พิมพ์ชื่อตำแหน่งใหม่ เช่น ช่างไฟฟ้า, หัวหน้ากะ..."
            class="flex-1 min-w-0 px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
          <button
            type="submit"
            id="modalAddPositionBtn"
            class="px-3.5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-sm transition shrink-0"
          >
            + เพิ่ม
          </button>
        </form>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span class="font-semibold">รายการตำแหน่งทั้งหมด</span>
            <span id="modalPositionsCount" class="font-bold text-slate-700">${this.positions.length} ตำแหน่ง</span>
          </div>
          <div id="managePositionsModalList">
            ${this.renderManagePositionsModalList(targetSelectId)}
          </div>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100">
          <button type="button" onclick="document.getElementById('managePositionsModal').remove()" class="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800">
            เสร็จสิ้น
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('modalNewPositionInput')?.focus(), 30);
  },

  async handleAddPosition(e, inputId, btnId, targetSelectId = '') {
    e.preventDefault();
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่เพิ่มตำแหน่งได้', 'info');
      return;
    }

    const input = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    const name = input ? input.value.trim() : '';
    if (!name) {
      this.showToast('กรุณาระบุชื่อตำแหน่ง', 'info');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังเพิ่ม...';
    }

    try {
      const res = await window.ApiClient.createPosition(name);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถเพิ่มตำแหน่งได้', 'info');
        return;
      }

      if (input) input.value = '';
      this.showToast(res.message || 'เพิ่มตำแหน่งสำเร็จ', 'success');
      const createdPos = res.position || { id: `POS-${Date.now()}`, name };
      if (!this.positions.some(p => p.id === createdPos.id)) {
        this.positions = [...this.positions, createdPos];
      }
      this.saveLocalCache();

      this.syncAllPositionSelects(res.position ? res.position.name : name, targetSelectId || null);

      const modalList = document.getElementById('managePositionsModalList');
      if (modalList) {
        modalList.innerHTML = this.renderManagePositionsModalList(targetSelectId);
      }
      const modalCount = document.getElementById('modalPositionsCount');
      if (modalCount) {
        modalCount.innerText = `${this.positions.length} ตำแหน่ง`;
      }

      if (this.currentTab === 'accounts') {
        const accountPositionsBody = document.getElementById('accountPositionsCardBody');
        if (accountPositionsBody) {
          accountPositionsBody.innerHTML = this.renderAccountPositionsChipsHtml();
        }
        const accountPositionsCount = document.getElementById('accountPositionsCount');
        if (accountPositionsCount) {
          accountPositionsCount.innerText = `${this.positions.length} ตำแหน่ง`;
        }
      }

      setTimeout(() => document.getElementById(inputId)?.focus(), 30);
    } finally {
      const currentBtn = document.getElementById(btnId);
      if (currentBtn) {
        currentBtn.disabled = false;
        currentBtn.innerText = '+ เพิ่ม';
      }
    }
  },

  openDeletePositionModal(positionId, targetSelectId = '') {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่ลบตำแหน่งได้', 'info');
      return;
    }
    const pos = this.positions.find(p => p.id === positionId);
    if (!pos) return;

    document.getElementById('deletePositionModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deletePositionModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">ยืนยันการลบตำแหน่ง</h3>
          <button onclick="document.getElementById('deletePositionModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="space-y-2 text-xs text-slate-600">
          <p>คุณต้องการลบตำแหน่งนี้ออกจากตัวเลือกใช่หรือไม่?</p>
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 font-bold text-sm">
            💼 ${escapeHtml(pos.name)}
          </div>
          <p class="text-[11px] text-slate-400">
            หมายเหตุ: ข้อมูลผู้ใช้และประวัติคำขอเดิมที่ใช้ตำแหน่งนี้จะยังคงถูกเก็บรักษาไว้ตามเดิม
          </p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deletePositionModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeletePositionBtn" onclick="App.confirmDeletePosition('${escapeHtml(pos.id)}', '${escapeHtml(targetSelectId)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow">
            🗑️ ยืนยันการลบ
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeletePosition(positionId, targetSelectId = '') {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('confirmDeletePositionBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deletePosition(positionId);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถลบตำแหน่งได้', 'info');
        return;
      }

      document.getElementById('deletePositionModal')?.remove();
      this.showToast(res.message || 'ลบตำแหน่งเรียบร้อยแล้ว', 'success');
      this.positions = this.positions.filter(p => p.id !== positionId);
      this.saveLocalCache();

      this.syncAllPositionSelects(null, null);

      const modalList = document.getElementById('managePositionsModalList');
      if (modalList) {
        modalList.innerHTML = this.renderManagePositionsModalList(targetSelectId);
      }
      const modalCount = document.getElementById('modalPositionsCount');
      if (modalCount) {
        modalCount.innerText = `${this.positions.length} ตำแหน่ง`;
      }

      if (this.currentTab === 'accounts') {
        const accountPositionsBody = document.getElementById('accountPositionsCardBody');
        if (accountPositionsBody) {
          accountPositionsBody.innerHTML = this.renderAccountPositionsChipsHtml();
        }
        const accountPositionsCount = document.getElementById('accountPositionsCount');
        if (accountPositionsCount) {
          accountPositionsCount.innerText = `${this.positions.length} ตำแหน่ง`;
        }
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันการลบ';
      }
    }
  },

  buildResponsibleAreaOptionsHtml(selectedValue = '', placeholder = '-- เลือกพื้นที่รับผิดชอบ --') {
    const trimmedSelected = String(selectedValue || '').trim();
    const list = Array.isArray(this.responsibleAreas) ? this.responsibleAreas : [];
    const options = [`<option value="">${escapeHtml(placeholder)}</option>`];
    list.forEach(item => {
      const isSelected = trimmedSelected && item.name.toLowerCase() === trimmedSelected.toLowerCase();
      options.push(`<option value="${escapeHtml(item.name)}" ${isSelected ? 'selected' : ''}>${escapeHtml(item.name)}</option>`);
    });
    return options.join('');
  },

  resolveResponsibleAreaLink(areaName) {
    const trimmed = String(areaName || '').trim();
    if (!trimmed) return null;
    const matched = (this.responsibleAreas || []).find(
      a => a.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (matched) {
      return {
        main_area: matched.main_area,
        sub_group: matched.sub_group,
        name: matched.name
      };
    }
    const inferred = inferResponsibleAreaLink(trimmed);
    if (inferred) {
      return {
        main_area: inferred.main_area,
        sub_group: inferred.sub_group,
        name: trimmed
      };
    }
    return null;
  },

  syncAllResponsibleAreaSelects(preferValue = null) {
    const sel = document.getElementById('reqArea');
    if (sel && sel.tagName === 'SELECT') {
      const desired = preferValue !== null && preferValue !== undefined ? preferValue : sel.value;
      sel.innerHTML = this.buildResponsibleAreaOptionsHtml(desired, '-- เลือกพื้นที่รับผิดชอบ --');
      this.handleRequestResponsibleAreaChange(sel.value);
    }
  },

  renderManageResponsibleAreasModalList() {
    const list = Array.isArray(this.responsibleAreas) ? this.responsibleAreas : [];
    if (list.length === 0) {
      return `
        <div class="text-center py-6 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60">
          <div class="text-xs font-semibold text-slate-500">ยังไม่มีรายการพื้นที่รับผิดชอบในระบบ</div>
          <div class="text-[11px] text-slate-400 mt-1">พิมพ์ชื่อพื้นที่รับผิดชอบด้านบนแล้วกด "+ เพิ่ม"</div>
        </div>
      `;
    }

    return `
      <div class="space-y-2 max-h-64 overflow-y-auto pr-0.5">
        ${list.map((area, idx) => {
          const isPd1 = area.main_area === 'PD1';
          return `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-6 h-6 rounded-lg ${isPd1 ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'} text-[11px] font-bold flex items-center justify-center shrink-0">
                  ${idx + 1}
                </span>
                <div class="min-w-0">
                  <div class="font-semibold text-slate-800 text-xs md:text-sm truncate">${escapeHtml(area.name)}</div>
                  <div class="text-[10px] text-slate-500">
                    เชื่อมโยงอัตโนมัติ: <strong class="${isPd1 ? 'text-amber-700' : 'text-sky-700'}">${escapeHtml(area.main_area)}</strong> › <strong class="text-slate-700">${escapeHtml(area.sub_group)}</strong>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onclick="App.openDeleteResponsibleAreaModal('${escapeHtml(area.id)}')"
                class="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition shrink-0"
                title="ลบพื้นที่รับผิดชอบนี้"
              >
                🗑️ ลบ
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  showManageResponsibleAreasModal() {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่เพิ่มหรือลบพื้นที่รับผิดชอบได้', 'info');
      return;
    }

    document.getElementById('manageRespAreasModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'manageRespAreasModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">📍 จัดการพื้นที่รับผิดชอบ (เพิ่ม / ลบ)</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">แต่ละพื้นที่รับผิดชอบจะเชื่อมโยงกับหัวข้อหลัก (PD1/PD2) และกลุ่มงานโดยอัตโนมัติ</p>
          </div>
          <button type="button" onclick="document.getElementById('manageRespAreasModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form class="space-y-3" onsubmit="App.handleAddResponsibleArea(event)">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อพื้นที่รับผิดชอบใหม่ <span class="text-red-500">*</span></label>
            <input
              type="text"
              id="modalNewRespAreaName"
              required
              maxlength="100"
              oninput="App.handleNewRespAreaNameInput(this.value)"
              placeholder="เช่น PD2 Pack, PD2 Mix"
              class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">เชื่อมโยงหัวข้อหลัก <span class="text-red-500">*</span></label>
              <select id="modalNewRespAreaMain" required onchange="App.handleNewRespAreaMainChange(this.value)" class="w-full px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="PD1">PD1</option>
                <option value="PD2">PD2</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">เชื่อมโยงกลุ่มงาน <span class="text-red-500">*</span></label>
              <select id="modalNewRespAreaGroup" required class="w-full px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="PD1 Pack">PD1 Pack</option>
                <option value="PD1 Mix">PD1 Mix</option>
              </select>
            </div>
          </div>

          <button type="submit" id="modalAddRespAreaBtn" class="w-full py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow transition">
            + เพิ่มพื้นที่รับผิดชอบ
          </button>
        </form>

        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span class="font-semibold">รายการพื้นที่รับผิดชอบปัจจุบัน</span>
            <span id="modalRespAreasCount" class="font-bold text-slate-700">${this.responsibleAreas.length} รายการ</span>
          </div>
          <div id="manageRespAreasModalList">
            ${this.renderManageResponsibleAreasModalList()}
          </div>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100">
          <button type="button" onclick="document.getElementById('manageRespAreasModal').remove()" class="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800">
            เสร็จสิ้น
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('modalNewRespAreaName')?.focus(), 30);
  },

  handleNewRespAreaMainChange(mainCode, preferGroup = null) {
    const groupSel = document.getElementById('modalNewRespAreaGroup');
    if (!groupSel) return;
    const mainObj = DEFAULT_WORK_AREA_STRUCTURE.find(m => m.code === mainCode) || DEFAULT_WORK_AREA_STRUCTURE[0];
    groupSel.innerHTML = mainObj.groups
      .map(g => `<option value="${escapeHtml(g.code)}" ${preferGroup === g.code ? 'selected' : ''}>${escapeHtml(g.label)}</option>`)
      .join('');
    if (preferGroup && mainObj.groups.some(g => g.code === preferGroup)) {
      groupSel.value = preferGroup;
    }
  },

  handleNewRespAreaNameInput(value) {
    const inferred = inferResponsibleAreaLink(value);
    if (!inferred) return;
    const mainSel = document.getElementById('modalNewRespAreaMain');
    if (mainSel) {
      mainSel.value = inferred.main_area;
      this.handleNewRespAreaMainChange(inferred.main_area, inferred.sub_group);
    }
  },

  async handleAddResponsibleArea(e) {
    e.preventDefault();
    if (!this.isAdmin()) return;

    const nameInput = document.getElementById('modalNewRespAreaName');
    const mainSel = document.getElementById('modalNewRespAreaMain');
    const groupSel = document.getElementById('modalNewRespAreaGroup');
    const btn = document.getElementById('modalAddRespAreaBtn');

    const name = nameInput ? nameInput.value.trim() : '';
    const main_area = mainSel ? mainSel.value : 'PD1';
    const sub_group = groupSel ? groupSel.value : 'PD1 Pack';
    if (!name) return;

    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังเพิ่ม...';
    }

    try {
      const res = await window.ApiClient.createResponsibleArea({ name, main_area, sub_group });
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถเพิ่มพื้นที่รับผิดชอบได้', 'info');
        return;
      }

      if (nameInput) nameInput.value = '';
      this.showToast(res.message || 'เพิ่มพื้นที่รับผิดชอบสำเร็จ', 'success');
      const createdArea = res.responsibleArea || { id: `RA-${Date.now()}`, name, main_area, sub_group };
      if (!this.responsibleAreas.some(a => a.id === createdArea.id)) {
        this.responsibleAreas = [...this.responsibleAreas, createdArea];
      }
      this.saveLocalCache();

      this.syncAllResponsibleAreaSelects(res.responsibleArea ? res.responsibleArea.name : name);

      const listEl = document.getElementById('manageRespAreasModalList');
      if (listEl) listEl.innerHTML = this.renderManageResponsibleAreasModalList();
      const countEl = document.getElementById('modalRespAreasCount');
      if (countEl) countEl.innerText = `${this.responsibleAreas.length} รายการ`;

      setTimeout(() => document.getElementById('modalNewRespAreaName')?.focus(), 30);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '+ เพิ่มพื้นที่รับผิดชอบ';
      }
    }
  },

  openDeleteResponsibleAreaModal(areaId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่ลบพื้นที่รับผิดชอบได้', 'info');
      return;
    }
    const area = this.responsibleAreas.find(a => a.id === areaId);
    if (!area) return;

    document.getElementById('deleteRespAreaModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deleteRespAreaModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">ยืนยันการลบพื้นที่รับผิดชอบ</h3>
          <button type="button" onclick="document.getElementById('deleteRespAreaModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="space-y-2 text-xs text-slate-600">
          <p>คุณต้องการลบพื้นที่รับผิดชอบนี้ออกจากตัวเลือกใช่หรือไม่?</p>
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-0.5">
            <div class="font-bold text-sm">📍 ${escapeHtml(area.name)}</div>
            <div class="text-[11px] text-rose-700">เชื่อมโยง: ${escapeHtml(area.main_area)} › ${escapeHtml(area.sub_group)}</div>
          </div>
          <p class="text-[11px] text-slate-400">
            หมายเหตุ: ประวัติคำขอเดิมที่ใช้พื้นที่รับผิดชอบนี้จะยังคงถูกเก็บรักษาไว้ตามเดิม
          </p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deleteRespAreaModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeleteRespAreaBtn" onclick="App.confirmDeleteResponsibleArea('${escapeHtml(area.id)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow">
            🗑️ ยืนยันการลบ
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeleteResponsibleArea(areaId) {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('confirmDeleteRespAreaBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deleteResponsibleArea(areaId);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถลบพื้นที่รับผิดชอบได้', 'info');
        return;
      }

      document.getElementById('deleteRespAreaModal')?.remove();
      this.showToast(res.message || 'ลบพื้นที่รับผิดชอบเรียบร้อยแล้ว', 'success');
      this.responsibleAreas = this.responsibleAreas.filter(a => a.id !== areaId);
      this.saveLocalCache();

      this.syncAllResponsibleAreaSelects(null);

      const listEl = document.getElementById('manageRespAreasModalList');
      if (listEl) listEl.innerHTML = this.renderManageResponsibleAreasModalList();
      const countEl = document.getElementById('modalRespAreasCount');
      if (countEl) countEl.innerText = `${this.responsibleAreas.length} รายการ`;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันการลบ';
      }
    }
  },

  renderAccountPositionsChipsHtml() {
    const list = Array.isArray(this.positions) ? this.positions : [];
    if (list.length === 0) {
      return `<div class="text-xs text-slate-400 italic py-2">ยังไม่มีรายการตำแหน่ง — พิมพ์ชื่อตำแหน่งด้านบนแล้วกด "+ เพิ่ม"</div>`;
    }
    return `
      <div class="flex flex-wrap gap-2">
        ${list.map(pos => {
          if (this.editingPositionId === pos.id) {
            return `
              <form class="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-50 border border-amber-300" onsubmit="App.saveEditPosition(event, '${escapeHtml(pos.id)}', '', 'accountEditPosInput_')">
                <input
                  type="text"
                  id="accountEditPosInput_${escapeHtml(pos.id)}"
                  required
                  maxlength="100"
                  value="${escapeHtml(pos.name)}"
                  class="w-36 px-2 py-0.5 text-xs rounded-lg border border-amber-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                <button type="submit" class="px-2 py-0.5 text-[11px] font-bold bg-emerald-600 text-white rounded-lg">บันทึก</button>
                <button type="button" onclick="App.cancelEditPosition()" class="px-1.5 py-0.5 text-[11px] text-slate-600 bg-slate-200 rounded-lg">ยกเลิก</button>
              </form>
            `;
          }
          return `
            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800">
              <span>💼 ${escapeHtml(pos.name)}</span>
              <button
                type="button"
                onclick="App.startEditPosition('${escapeHtml(pos.id)}')"
                class="text-amber-600 hover:text-amber-800 hover:bg-amber-100 rounded-md px-1 py-0.5 text-[11px] font-bold transition"
                title="แก้ไขตำแหน่ง ${escapeHtml(pos.name)}"
              >
                ✏️
              </button>
              <button
                type="button"
                onclick="App.openDeletePositionModal('${escapeHtml(pos.id)}')"
                class="text-rose-500 hover:text-rose-700 hover:bg-rose-100 rounded-md px-1 py-0.5 text-[11px] font-bold transition"
                title="ลบตำแหน่ง ${escapeHtml(pos.name)}"
              >
                &times;
              </button>
            </span>
          `;
        }).join('')}
      </div>
    `;
  },

  renderHeader() {
    const desktopNav = document.getElementById('desktopNav');
    const userControls = document.getElementById('userControls');
    const mobileBottomNav = document.getElementById('mobileBottomNav');
    const userDisplay = document.getElementById('currentUserDisplay');
    const isAuthenticated = Boolean(this.currentUser);
    const admin = this.isAdmin();

    document.documentElement.classList.toggle('auth-mode', !isAuthenticated);
    document.body.classList.toggle('auth-mode', !isAuthenticated);

    if (desktopNav) {
      desktopNav.classList.toggle('md:flex', isAuthenticated);
      desktopNav.classList.toggle('md:hidden', !isAuthenticated);
    }
    if (userControls) {
      userControls.classList.toggle('flex', isAuthenticated);
      userControls.classList.toggle('hidden', !isAuthenticated);
    }
    if (mobileBottomNav) {
      mobileBottomNav.classList.toggle('hidden', !isAuthenticated);
    }

    document.querySelectorAll('[data-nav="areas"], [data-nav="accounts"]').forEach(btn => {
      if (isAuthenticated && admin) {
        btn.classList.remove('hidden');
        if (btn.closest('.mobile-bottom-nav')) btn.classList.add('flex');
      } else {
        btn.classList.add('hidden');
        btn.classList.remove('flex');
      }
    });

    const mobileGrid = document.getElementById('mobileBottomNavGrid');
    if (mobileGrid) {
      mobileGrid.classList.toggle('grid-cols-6', isAuthenticated && admin);
      mobileGrid.classList.toggle('grid-cols-4', isAuthenticated && !admin);
      mobileGrid.classList.remove('grid-cols-5', 'grid-cols-3');
    }

    if (!userDisplay || !this.currentUser) return;

    const rolePill = admin
      ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-400/40 text-[9px] font-bold">ADMIN</span>'
      : '<span class="ml-1 px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/40 text-[9px] font-bold">OPERATOR</span>';

    userDisplay.innerHTML = `
      <div class="text-right">
        <div class="font-semibold text-white text-sm leading-tight">${escapeHtml(this.currentUser.name)} ${rolePill}</div>
        <div class="text-xs text-slate-400">${escapeHtml(this.currentUser.position)}${this.currentUser.responsible_area && this.currentUser.responsible_area !== '-' ? ` • ${escapeHtml(this.currentUser.responsible_area)}` : ''}</div>
      </div>
    `;
  },

  setupEventListeners() {
    document.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const tab = btn.getAttribute('data-nav');
        this.navigateTo(tab);
      });
    });
  },

  navigateTo(tab) {
    if (!this.currentUser) {
      this.showUnauthenticatedEntry();
      return;
    }

    if ((tab === 'areas' || tab === 'accounts') && !this.isAdmin()) {
      this.showToast('ส่วนนี้เข้าถึงได้เฉพาะ Admin (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้น', 'info');
      tab = 'dashboard';
    }
    this.currentTab = tab;

    document.querySelectorAll('[data-nav]').forEach(btn => {
      const target = btn.getAttribute('data-nav');
      const isMobile = Boolean(btn.closest('.mobile-bottom-nav'));
      const inactiveClass = isMobile ? 'text-slate-500' : 'text-slate-400';
      if (target === tab) {
        btn.classList.add('text-amber-500', 'font-bold');
        btn.classList.remove('text-slate-500', 'text-slate-400', 'font-semibold');
      } else {
        btn.classList.remove('text-amber-500', 'font-bold');
        btn.classList.add(inactiveClass, isMobile ? 'font-medium' : 'font-semibold');
      }
    });

    const container = document.getElementById('mainContent');
    if (!container) return;

    window.scrollTo({ top: 0, behavior: 'smooth' });

    switch (tab) {
      case 'dashboard':
        this.renderDashboard(container);
        break;
      case 'areas':
        this.renderWorkAreasPage(container);
        break;
      case 'request':
        this.renderRequestForm(container);
        break;
      case 'approvals':
        this.renderApprovalsPage(container);
        break;
      case 'accounts':
        this.renderManageAccount(container);
        break;
      default:
        this.renderDashboard(container);
    }
  },

  // --------------------------------------------------------------------------
  // 1.5 WORK AREAS VIEW (พื้นที่การทำงาน: PD1 / PD2 -> Pack / Mix -> พื้นที่ย่อย)
  // --------------------------------------------------------------------------
  setAreaMainFilter(mainCode) {
    this.activeAreaMainFilter = mainCode || 'ALL';
    const container = document.getElementById('mainContent');
    if (container && this.currentTab === 'areas') {
      this.renderWorkAreasPage(container);
    }
  },

  openWorkAreasTab(mainCode = 'ALL') {
    if (!this.isAdmin()) {
      this.showToast('ส่วนพื้นที่การทำงานเข้าถึงได้เฉพาะ Admin เท่านั้น', 'info');
      return;
    }
    this.activeAreaMainFilter = mainCode || 'ALL';
    this.navigateTo('areas');
  },

  renderWorkAreasPage(container) {
    if (!this.isAdmin()) {
      this.navigateTo('dashboard');
      return;
    }
    const admin = true;
    const hierarchy = this.getWorkAreaHierarchy();
    const visibleMains = this.activeAreaMainFilter === 'ALL'
      ? hierarchy
      : hierarchy.filter(m => m.code === this.activeAreaMainFilter);

    const activeReqs = this.requests.filter(r => r.approval_status === 'APPROVED' || r.approval_status === 'PENDING');
    const pd1Count = this.workAreas.filter(w => w.main_area === 'PD1').length;
    const pd2Count = this.workAreas.filter(w => w.main_area === 'PD2').length;

    container.innerHTML = `
      <div class="space-y-6">
        <!-- Header Banner -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h1 class="text-lg md:text-xl font-bold text-slate-800">🏭 พื้นที่การทำงาน (Work Areas)</h1>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                ทั้งหมด ${this.workAreas.length} พื้นที่ย่อย
              </span>
            </div>
            <p class="text-xs text-slate-500 mt-1">
              แบ่งโครงสร้างเป็น 2 หัวข้อใหญ่ (<strong>PD1</strong>, <strong>PD2</strong>) ย่อยเป็น <strong>PD1 Pack</strong>, <strong>PD1 Mix</strong> และ <strong>PD2 Pack</strong>, <strong>PD2 Mix</strong> พร้อมพื้นที่ย่อย (รวมถึงท้ายไลน์ 1 / ท้ายไลน์ 2 ในกลุ่ม Pack) ที่สามารถเพิ่มหรือลบได้เอง
            </p>
          </div>

          <div class="flex items-center gap-2 flex-wrap text-xs">
            <button type="button" onclick="App.showManageMachinesModal()" class="px-3 py-1.5 rounded-xl font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition">
              ⚙️ เครื่องจักร & กุญแจ (${(this.machines || []).length})
            </button>
            <button onclick="App.setAreaMainFilter('ALL')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeAreaMainFilter === 'ALL' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              ทั้งหมด (${this.workAreas.length})
            </button>
            <button onclick="App.setAreaMainFilter('PD1')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeAreaMainFilter === 'PD1' ? 'bg-amber-500 text-slate-950 font-bold shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              PD1 (${pd1Count})
            </button>
            <button onclick="App.setAreaMainFilter('PD2')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeAreaMainFilter === 'PD2' ? 'bg-sky-600 text-white font-bold shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              PD2 (${pd2Count})
            </button>
          </div>
        </div>

        <!-- Main Sections: PD1 & PD2 -->
        <div class="space-y-6">
          ${visibleMains.map(main => {
            const isPd1 = main.code === 'PD1';
            const mainTotalSubs = main.groups.reduce((sum, g) => sum + (g.sub_areas || []).length, 0);
            const mainActiveCount = activeReqs.filter(r => r.work_area_main === main.code).length;
            const headerAccent = isPd1
              ? 'from-slate-900 via-slate-800 to-amber-950 border-amber-500/30'
              : 'from-slate-900 via-slate-800 to-sky-950 border-sky-500/30';
            const badgeAccent = isPd1
              ? 'bg-amber-500 text-slate-950'
              : 'bg-sky-500 text-white';

            return `
              <section class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <!-- Main Heading Banner (PD1 / PD2) -->
                <div class="bg-gradient-to-r ${headerAccent} text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <span class="px-3 py-1 rounded-xl font-extrabold text-sm tracking-wide shadow ${badgeAccent}">
                      ${escapeHtml(main.label)}
                    </span>
                    <div>
                      <h2 class="text-base md:text-lg font-bold tracking-tight">พื้นที่การทำงาน ${escapeHtml(main.label)}</h2>
                      <p class="text-[11px] text-slate-300">
                        หมวดย่อย: ${main.groups.map(g => escapeHtml(g.label)).join(' • ')}
                      </p>
                    </div>
                  </div>
                  <div class="flex items-center gap-2 text-xs">
                    <span class="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 font-semibold">
                      📍 ${mainTotalSubs} พื้นที่ย่อย
                    </span>
                    ${mainActiveCount > 0 ? `
                      <span class="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-400/30 font-semibold">
                        🔐 LOTO ใช้งานอยู่ ${mainActiveCount} งาน
                      </span>
                    ` : ''}
                  </div>
                </div>

                <!-- Sub-groups Grid (Pack / Mix) -->
                <div class="p-4 md:p-5 grid grid-cols-1 lg:grid-cols-2 gap-4 bg-slate-50/40">
                  ${main.groups.map(group => {
                    const subAreas = group.sub_areas || [];
                    const slug = groupToSlug(group.code);
                    const isPack = group.code.toLowerCase().includes('pack');
                    const groupIcon = isPack ? '📦' : '⚙️';
                    const groupActiveCount = activeReqs.filter(r => r.work_area_group === group.code).length;

                    return `
                      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between overflow-hidden">
                        <div class="p-4 space-y-3">
                          <!-- Group Title -->
                          <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                            <div class="flex items-center gap-2">
                              <span class="w-8 h-8 rounded-xl ${isPd1 ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-sky-50 text-sky-700 border-sky-200'} border flex items-center justify-center text-sm">
                                ${groupIcon}
                              </span>
                              <div>
                                <h3 class="font-bold text-slate-800 text-sm md:text-base">${escapeHtml(group.label)}</h3>
                                <div class="text-[11px] text-slate-400">${escapeHtml(main.label)} &rsaquo; ${escapeHtml(group.label)}</div>
                              </div>
                            </div>
                            <div class="flex items-center gap-1.5">
                              ${groupActiveCount > 0 ? `
                                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                  🔐 ${groupActiveCount}
                                </span>
                              ` : ''}
                              <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                ${subAreas.length} พื้นที่ย่อย
                              </span>
                            </div>
                          </div>

                          <!-- Inline Add Sub-Area Form (Admin Only) -->
                          ${admin ? `
                            <form class="flex items-center gap-2" onsubmit="App.handleAddWorkArea(event, '${escapeHtml(group.code)}')">
                              <input
                                type="text"
                                id="newSubAreaInput_${slug}"
                                required
                                maxlength="120"
                                placeholder="พิมพ์ชื่อพื้นที่ย่อยใน ${escapeHtml(group.label)}..."
                                class="flex-1 min-w-0 px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 ${isPd1 ? 'focus:ring-amber-500' : 'focus:ring-sky-500'} bg-slate-50/70 focus:bg-white transition"
                              >
                              <button
                                type="submit"
                                id="addSubAreaBtn_${slug}"
                                class="px-3.5 py-2 text-xs font-bold rounded-xl shadow-sm transition shrink-0 ${isPd1 ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-sky-600 hover:bg-sky-500 text-white'}"
                              >
                                + เพิ่ม
                              </button>
                            </form>
                          ` : ''}

                          <!-- Sub-Areas List -->
                          ${subAreas.length === 0 ? `
                            <div class="text-center py-6 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60">
                              <div class="text-xs font-semibold text-slate-500">ยังไม่มีพื้นที่ย่อยใน ${escapeHtml(group.label)}</div>
                              <div class="text-[11px] text-slate-400 mt-1">
                                ${admin ? 'พิมพ์ชื่อพื้นที่ย่อยในช่องด้านบนแล้วกด "+ เพิ่ม" เพื่อเพิ่มพื้นที่ย่อย' : 'รอ Admin เพิ่มรายการพื้นที่ย่อยในหมวดนี้'}
                              </div>
                            </div>
                          ` : `
                            <div class="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                              ${subAreas.map((sub, idx) => {
                                const subLockedCount = activeReqs.filter(r => r.work_area_id === sub.id && r.approval_status === 'APPROVED').length;
                                const subPendingCount = activeReqs.filter(r => r.work_area_id === sub.id && r.approval_status === 'PENDING').length;
                                const subMachines = this.getMachinesForWorkArea(sub.sub_group, sub.id);

                                return `
                                  <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-white transition group">
                                    <div class="flex items-center gap-2.5 min-w-0">
                                      <span class="w-6 h-6 rounded-lg bg-slate-200/80 text-slate-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                                        ${idx + 1}
                                      </span>
                                      <div class="min-w-0">
                                        <div class="font-semibold text-slate-800 text-xs md:text-sm truncate">${escapeHtml(sub.name)}</div>
                                        ${sub.description ? `<div class="text-[11px] text-slate-400 truncate">${escapeHtml(sub.description)}</div>` : ''}
                                        ${(subLockedCount > 0 || subPendingCount > 0 || subMachines.length > 0) ? `
                                          <div class="flex items-center gap-1.5 mt-1 flex-wrap">
                                            ${subMachines.length > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">⚙️ ${subMachines.length} เครื่องจักร</span>` : ''}
                                            ${subLockedCount > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">🔐 ล็อกอยู่ ${subLockedCount}</span>` : ''}
                                            ${subPendingCount > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">⏳ รออนุมัติ ${subPendingCount}</span>` : ''}
                                          </div>
                                        ` : ''}
                                      </div>
                                    </div>

                                    <div class="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                                      ${admin ? `
                                        <button
                                          type="button"
                                          onclick="App.showManageMachinesModal('${escapeHtml(sub.id)}')"
                                          class="px-2 py-1 text-[11px] font-semibold rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 transition"
                                          title="ดู/เพิ่ม/แก้ไขเครื่องจักรและกุญแจในพื้นที่นี้"
                                        >
                                          ⚙️ เครื่องจักร${subMachines.length > 0 ? ` (${subMachines.length})` : ''}
                                        </button>
                                      ` : ''}
                                      <button
                                        type="button"
                                        onclick="App.openRequestForWorkArea('${escapeHtml(sub.id)}')"
                                        class="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
                                        title="บันทึกการยืม LOTOTO ในพื้นที่นี้"
                                      >
                                        บันทึกยืม
                                      </button>
                                      ${admin ? `
                                        <button
                                          type="button"
                                          onclick="App.openDeleteWorkAreaModal('${escapeHtml(sub.id)}')"
                                          class="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
                                          title="ลบพื้นที่ย่อยนี้"
                                        >
                                          🗑️ ลบ
                                        </button>
                                      ` : ''}
                                    </div>
                                  </div>
                                `;
                              }).join('')}
                            </div>
                          `}
                        </div>

                        <!-- Card Footer -->
                        <div class="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                          <span>กลุ่มงาน: ${escapeHtml(group.label)}</span>
                          <button
                            type="button"
                            onclick="App.openRequestForWorkArea(null, '${escapeHtml(group.code)}')"
                            class="text-amber-600 hover:text-amber-700 font-bold hover:underline"
                          >
                            บันทึกการยืมใน ${escapeHtml(group.label)} &rarr;
                          </button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </section>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  async handleAddWorkArea(e, subGroup) {
    e.preventDefault();
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่เพิ่มพื้นที่ย่อยได้', 'info');
      return;
    }

    const slug = groupToSlug(subGroup);
    const input = document.getElementById(`newSubAreaInput_${slug}`);
    const btn = document.getElementById(`addSubAreaBtn_${slug}`);
    const name = input ? input.value.trim() : '';
    if (!name) {
      this.showToast('กรุณาระบุชื่อพื้นที่ย่อย', 'info');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังเพิ่ม...';
    }

    try {
      const res = await window.ApiClient.createWorkArea({
        sub_group: subGroup,
        name
      });

      if (res.success) {
        this.showToast(res.message || 'เพิ่มพื้นที่ย่อยสำเร็จ', 'success');
        if (res.workArea) {
          this.upsertWorkAreaLocal(res.workArea);
        }
        if (this.currentTab === 'areas') {
          this.renderWorkAreasPage(document.getElementById('mainContent'));
          setTimeout(() => {
            document.getElementById(`newSubAreaInput_${slug}`)?.focus();
          }, 30);
        }
      } else {
        this.showToast(res.message || 'ไม่สามารถเพิ่มพื้นที่ย่อยได้', 'info');
      }
    } finally {
      const currentBtn = document.getElementById(`addSubAreaBtn_${slug}`);
      if (currentBtn) {
        currentBtn.disabled = false;
        currentBtn.innerText = '+ เพิ่ม';
      }
    }
  },

  openDeleteWorkAreaModal(areaId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่ลบพื้นที่ย่อยได้', 'info');
      return;
    }
    const area = this.workAreas.find(w => w.id === areaId);
    if (!area) return;

    document.getElementById('deleteWorkAreaModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deleteWorkAreaModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">ยืนยันการลบพื้นที่ย่อย</h3>
          <button onclick="document.getElementById('deleteWorkAreaModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="space-y-2 text-xs text-slate-600">
          <p>คุณต้องการลบพื้นที่ย่อยนี้ใช่หรือไม่?</p>
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
            <div class="text-[11px] text-rose-600 font-semibold">${escapeHtml(area.main_area)} &rsaquo; ${escapeHtml(area.sub_group)}</div>
            <div class="text-sm font-bold mt-0.5">${escapeHtml(area.name)}</div>
          </div>
          <p class="text-[11px] text-slate-400">
            หมายเหตุ: ประวัติคำขอ LOTOTO ที่เคยบันทึกไว้ก่อนหน้านี้จะยังคงถูกเก็บไว้ในระบบตามเดิม
          </p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deleteWorkAreaModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeleteWorkAreaBtn" onclick="App.confirmDeleteWorkArea('${escapeHtml(area.id)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow">
            🗑️ ยืนยันการลบ
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeleteWorkArea(areaId) {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('confirmDeleteWorkAreaBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deleteWorkArea(areaId);
      if (res.success) {
        document.getElementById('deleteWorkAreaModal')?.remove();
        this.showToast(res.message || 'ลบพื้นที่ย่อยเรียบร้อยแล้ว', 'success');
        this.removeWorkAreaLocal(areaId);
        if (this.currentTab === 'areas') {
          this.renderWorkAreasPage(document.getElementById('mainContent'));
        }
      } else {
        this.showToast(res.message || 'ไม่สามารถลบพื้นที่ย่อยได้', 'info');
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันการลบ';
      }
    }
  },

  openRequestForWorkArea(areaId = null, fallbackGroup = null) {
    let preselect = null;
    if (areaId) {
      const found = this.workAreas.find(w => w.id === areaId);
      if (found) {
        preselect = {
          main_area: found.main_area,
          sub_group: found.sub_group,
          id: found.id
        };
      }
    } else if (fallbackGroup) {
      const mainObj = this.getWorkAreaHierarchy().find(m => m.groups.some(g => g.code === fallbackGroup));
      if (mainObj) {
        preselect = {
          main_area: mainObj.code,
          sub_group: fallbackGroup,
          id: null
        };
      }
    }

    this.navigateTo('request');
    if (preselect) {
      setTimeout(() => {
        const matchedResp = (this.responsibleAreas || []).find(a => a.sub_group === preselect.sub_group);
        const areaSel = document.getElementById('reqArea');
        if (matchedResp && areaSel) {
          areaSel.value = matchedResp.name;
          this.handleRequestResponsibleAreaChange(matchedResp.name, preselect.id);
        } else {
          this.applyLinkedWorkAreaToRequestForm(preselect.main_area, preselect.sub_group, preselect.id);
        }
      }, 30);
    }
  },

  // --------------------------------------------------------------------------
  // 1. DASHBOARD VIEW
  // --------------------------------------------------------------------------
  renderDashboard(container) {
    const totalEq = this.equipment.length;
    const availableEq = this.equipment.filter(e => e.equipment_status === 'AVAILABLE').length;
    const lockedEq = this.equipment.filter(e => e.equipment_status === 'LOCKED').length;
    const borrowedEq = this.equipment.filter(e => e.equipment_status === 'BORROWED').length;
    const pendingReqs = this.requests.filter(r => r.approval_status === 'PENDING').length;
    const approvedReqs = this.requests.filter(r => r.approval_status === 'APPROVED').length;
    const activeReqs = this.requests.filter(r => r.approval_status === 'APPROVED' || r.approval_status === 'PENDING');
    const hierarchy = this.getWorkAreaHierarchy();
    const admin = this.isAdmin();

    container.innerHTML = `
      <div class="space-y-6">
        <!-- Top Banner -->
        <div class="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white rounded-2xl p-5 shadow-xl border border-slate-700 relative overflow-hidden">
          <div class="absolute -right-6 -bottom-6 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl"></div>
          <div class="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 class="text-xl md:text-2xl font-bold tracking-tight">ระบบบริหารจัดการความปลอดภัย LOTOTO</h1>
            </div>
            <div class="flex items-center gap-2">
              <button onclick="App.navigateTo('request')" class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shadow-lg transition flex items-center gap-2 text-sm">
                <span>➕</span> บันทึกการยืม LOTOTO
              </button>
            </div>
          </div>
        </div>

        <!-- Metric KPI Cards -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">อุปกรณ์ LOTOTO ทั้งหมด</span>
              <span class="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-sm font-bold">🔐</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold text-slate-800">${totalEq} <span class="text-xs font-normal text-slate-500">ชิ้น</span></div>
            <div class="mt-1 text-xs text-emerald-600 font-medium">พร้อมใช้งาน ${availableEq} ชิ้น</div>
          </div>

          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">กำลังล็อกตัดแยก (LOCKED)</span>
              <span class="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center text-sm font-bold">⛔</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold text-amber-600">${lockedEq} <span class="text-xs font-normal text-slate-500">จุด</span></div>
            <div class="mt-1 text-xs text-slate-500 font-medium">ถูกยืมรอติดตั้ง ${borrowedEq} ชิ้น</div>
          </div>

          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card cursor-pointer" onclick="App.navigateTo('approvals')">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">คำขอรอการอนุมัติ</span>
              <span class="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center text-sm font-bold ${pendingReqs > 0 ? 'animate-pulse' : ''}">⏳</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold ${pendingReqs > 0 ? 'text-rose-600' : 'text-slate-800'}">
              ${pendingReqs} <span class="text-xs font-normal text-slate-500">รายการ</span>
            </div>
            <div class="mt-1 text-xs text-rose-500 font-medium">${pendingReqs > 0 ? 'รอ Admin (หัวหน้างาน/เจ้าของพื้นที่/SHE) อนุมัติ' : 'ไม่มีคำขอคั่งค้าง'}</div>
          </div>

          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">งานที่กำลังปฏิบัติ (APPROVED)</span>
              <span class="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm font-bold">✅</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold text-emerald-600">${approvedReqs} <span class="text-xs font-normal text-slate-500">งาน</span></div>
            <div class="mt-1 text-xs text-emerald-600 font-medium">ติดตามสถานะแบบเรียลไทม์</div>
          </div>
        </div>

        ${admin ? `
        <!-- Work Areas Overview (PD1 / PD2) - Admin Only -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 class="text-base md:text-lg font-bold text-slate-800">🏭 พื้นที่การทำงาน (PD1 / PD2)</h2>
              <p class="text-xs text-slate-500">โครงสร้างพื้นที่หลักและพื้นที่ย่อยในสายการผลิต (${this.workAreas.length} พื้นที่ย่อย)</p>
            </div>
            <button onclick="App.openWorkAreasTab('ALL')" class="px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition self-start sm:self-auto">
              จัดการพื้นที่ย่อย &rarr;
            </button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${hierarchy.map(main => {
              const isPd1 = main.code === 'PD1';
              const mainSubs = main.groups.reduce((acc, g) => acc + (g.sub_areas || []).length, 0);
              const mainActive = activeReqs.filter(r => r.work_area_main === main.code).length;

              return `
                <div class="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="px-2.5 py-0.5 rounded-lg text-xs font-extrabold ${isPd1 ? 'bg-amber-500 text-slate-950' : 'bg-sky-600 text-white'}">
                        ${escapeHtml(main.label)}
                      </span>
                      <span class="text-xs font-semibold text-slate-600">${mainSubs} พื้นที่ย่อย</span>
                    </div>
                    <button onclick="App.openWorkAreasTab('${escapeHtml(main.code)}')" class="text-[11px] font-bold ${isPd1 ? 'text-amber-700' : 'text-sky-700'} hover:underline">
                      + เพิ่ม/ลบพื้นที่ย่อย &rarr;
                    </button>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${main.groups.map(group => {
                      const subs = group.sub_areas || [];
                      const groupActive = activeReqs.filter(r => r.work_area_group === group.code).length;
                      const previewSubs = subs.slice(0, 3);
                      const remaining = Math.max(0, subs.length - previewSubs.length);

                      return `
                        <div onclick="App.openWorkAreasTab('${escapeHtml(main.code)}')" class="cursor-pointer bg-white rounded-xl p-3 border border-slate-200 hover:border-amber-300 transition space-y-2">
                          <div class="flex items-center justify-between gap-1">
                            <span class="font-bold text-slate-800 text-xs">${escapeHtml(group.label)}</span>
                            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${subs.length} ย่อย</span>
                          </div>
                          ${previewSubs.length === 0 ? `
                            <div class="text-[11px] text-slate-400 italic">ยังไม่มีพื้นที่ย่อย</div>
                          ` : `
                            <div class="flex flex-wrap gap-1">
                              ${previewSubs.map(s => `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 truncate max-w-[120px]">${escapeHtml(s.name)}</span>`).join('')}
                              ${remaining > 0 ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-semibold">+${remaining}</span>` : ''}
                            </div>
                          `}
                          ${groupActive > 0 ? `
                            <div class="text-[10px] font-bold text-amber-700">🔐 กำลังใช้งาน LOTO ${groupActive} งาน</div>
                          ` : ''}
                        </div>
                      `;
                    }).join('')}
                  </div>

                  ${mainActive > 0 ? `
                    <div class="text-[11px] text-amber-700 font-semibold pt-1">
                      มีงาน LOTO ที่กำลังดำเนินการ/รออนุมัติใน ${escapeHtml(main.label)} จำนวน ${mainActive} รายการ
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
        ` : ''}

        <!-- Equipment Inventory Status Grouped by Work Area -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          ${(() => {
            const { buckets, groupTabs } = this.buildDashboardEquipmentAreaGroups();
            return `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 class="text-base md:text-lg font-bold text-slate-800">สถานะอุปกรณ์ LOTOTO ในคลังสถานี</h2>
                  <p id="dashboardEqSummaryText" class="text-xs text-slate-500">จัดหมวดหมู่ตามแหล่งพื้นที่และเครื่องจักรที่เชื่อมโยง (ทั้งหมด ${(this.equipment || []).length} รายการ · ${buckets.length} พื้นที่)</p>
                </div>
                ${admin ? `
                  <div class="flex items-center gap-2 flex-wrap">
                    <button type="button" onclick="App.showManageMachinesModal()" class="px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition">
                      ⚙️ จัดการเครื่องจักร &amp; กุญแจ
                    </button>
                    <button type="button" onclick="App.showAddEquipmentModal()" class="px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-sm transition">
                      + เพิ่มอุปกรณ์
                    </button>
                  </div>
                ` : ''}
              </div>

              ${(this.equipment || []).length > 0 || (this.machines || []).length > 0 ? `
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                  <div id="dashboardEqGroupTabs" class="flex items-center gap-1.5 flex-wrap">
                    ${this.renderDashboardEqGroupTabsHtml(groupTabs)}
                  </div>
                  <div class="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <div class="relative flex-1 sm:w-64">
                      <input
                        type="text"
                        id="dashboardEqSearchInput"
                        value="${escapeHtml(this.dashboardEqSearch || '')}"
                        oninput="App.setDashboardEqSearch(this.value)"
                        placeholder="🔍 ค้นหารหัสกุญแจ, เครื่องจักร, พื้นที่..."
                        class="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      <button type="button" onclick="App.expandCollapseAllDashboardEqAreas(true)" class="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition" title="ขยายทุกพื้นที่">
                        ขยายทั้งหมด
                      </button>
                      <button type="button" onclick="App.expandCollapseAllDashboardEqAreas(false)" class="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition" title="ย่อทุกพื้นที่">
                        ย่อทั้งหมด
                      </button>
                    </div>
                  </div>
                </div>
              ` : ''}

              <div id="dashboardEqInventoryContainer">
                ${this.renderDashboardEquipmentInventoryHtml(buckets)}
              </div>
            `;
          })()}
        </div>

        <!-- Recent Isolation Jobs Table -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h2 class="text-base md:text-lg font-bold text-slate-800">รายการคำขอและงานตัดแยกพลังงานล่าสุด</h2>
              <p class="text-xs text-slate-500">ผลการคำนวณระยะเวลาและความเสี่ยงด้านความปลอดภัย</p>
            </div>
            ${admin ? `
              <button onclick="App.navigateTo('approvals')" class="text-xs text-amber-600 font-bold hover:underline">
                ดูรายการเบิก–คืนกุญแจ &rarr;
              </button>
            ` : `
              <span class="text-[11px] text-slate-400">เฉพาะ Admin อนุมัติ</span>
            `}
          </div>

          ${this.requests.length === 0 ? `
            <div class="text-center py-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/50 text-xs text-slate-500">
              ยังไม่มีรายการคำขอตัดแยกพลังงานในระบบ
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs md:text-sm">
                <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200">
                  <tr>
                    <th class="py-3 px-3">เลขที่ / วันที่</th>
                    <th class="py-3 px-3">ผู้ขอใช้งาน (ชื่อ/ตำแหน่ง)</th>
                    <th class="py-3 px-3">พื้นที่ / จุดปฏิบัติงาน</th>
                    <th class="py-3 px-3">รหัสกุญแจ LOTOTO</th>
                    <th class="py-3 px-3">เวลายืม – คืน (ระยะเวลา)</th>
                    <th class="py-3 px-3">สถานะคำขอ</th>
                    <th class="py-3 px-3 text-right">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${this.requests.slice(0, 10).map(req => {
                    const statusInfo = window.LototoCalculationEngine
                      ? window.LototoCalculationEngine.translateApprovalStatus(req.approval_status)
                      : { labelTh: req.approval_status, bg: 'bg-gray-100 text-gray-800' };

                    const dur = window.LototoCalculationEngine
                      ? window.LototoCalculationEngine.calculateIsolationDuration(req.start_time, req.expected_end_time)
                      : { calculation: { totalDurationHours: req.estimated_duration_hours || 0 }, resultTh: { formattedDuration: `${req.estimated_duration_hours} ชม.` } };

                    return `
                      <tr class="hover:bg-slate-50/80 transition">
                        <td class="py-3 px-3">
                          <div class="font-bold text-slate-800 font-mono text-xs">${escapeHtml(req.request_number)}</div>
                          <div class="text-[11px] text-slate-400">${new Date(req.created_at).toLocaleDateString('th-TH')}</div>
                        </td>
                        <td class="py-3 px-3">
                          <div class="font-semibold text-slate-800">${escapeHtml(req.name)}</div>
                          <div class="text-[11px] text-slate-500">${escapeHtml(req.position)}</div>
                        </td>
                        <td class="py-3 px-3">
                          <div class="font-medium text-slate-700">${escapeHtml(req.target_machine_tag)}</div>
                          ${req.machine_position ? `<div class="text-[10px] font-semibold text-slate-500">ตำแหน่งชุดกุญแจ: ${escapeHtml(req.machine_position)}</div>` : ''}
                          ${req.work_area_label ? `
                            <div class="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 mt-0.5">
                              🏭 ${escapeHtml(req.work_area_label)}
                            </div>
                          ` : ''}
                          <div class="text-[11px] text-slate-500">${escapeHtml(req.responsible_area)}</div>
                        </td>
                        <td class="py-3 px-3">
                          ${this.renderRequestKeysBadgesHtml(req)}
                          ${req.accessories ? `<div class="mt-1"><span class="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200">🏷️ ${escapeHtml(req.accessories)}</span></div>` : ''}
                        </td>
                        <td class="py-3 px-3">
                          <div class="text-[11px] text-slate-600">🔑 ยืม: ${new Date(req.start_time).toLocaleString('th-TH')}</div>
                          ${req.approval_status === 'RETURNED' && req.actual_return_time ? `
                            <div class="text-[11px] text-sky-700">🔄 คืน: ${new Date(req.actual_return_time).toLocaleString('th-TH')}</div>
                            <span class="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200">
                              ⏱️ รวม ${escapeHtml(formatBorrowReturnDurationTh(req.start_time, req.actual_return_time))}
                            </span>
                          ` : req.approval_status === 'APPROVED' ? `
                            <span class="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                              ⏱️ ยืมไปแล้ว ${escapeHtml(formatBorrowReturnDurationTh(req.start_time))}
                            </span>
                          ` : `
                            <div class="text-[10px] text-slate-400">รอการเบิก/คืนกุญแจ</div>
                          `}
                        </td>
                        <td class="py-3 px-3">
                          <span class="inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${statusInfo.bg}">
                            ${escapeHtml(statusInfo.labelTh)}
                          </span>
                        </td>
                        <td class="py-3 px-3 text-right">
                          <div class="inline-flex items-center justify-end gap-1.5">
                            <button type="button" onclick="App.showRequestDetailModal('${escapeHtml(req.id)}')" class="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition">
                              ดูรายละเอียด
                            </button>
                            ${admin ? `
                              <button type="button" onclick="App.openDeleteRequestModal('${escapeHtml(req.id)}')" class="px-2 py-1 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg transition" title="ลบรายการและประวัตินี้">
                                🗑️
                              </button>
                            ` : ''}
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        ${admin ? `
          <!-- Azure Free Plan Persistent Storage & Backup Bar (Admin Only) -->
          <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center text-base shrink-0">☁️</span>
              <div class="text-xs">
                <div class="font-bold text-slate-800 flex items-center gap-2 flex-wrap">
                  <span>พื้นที่จัดเก็บข้อมูลบน Azure App Service</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    ${this.serverStatus && this.serverStatus.storageMode === 'azure' ? 'Azure SQL + Blob' : 'Azure Free Plan (F1)'}
                  </span>
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5">
                  ${this.serverStatus && this.serverStatus.storageStats
                    ? `ใช้งานแล้ว <strong>${escapeHtml(formatStorageBytes(this.serverStatus.storageStats.totalBytes))}</strong> / ${this.serverStatus.storageStats.quotaMb} MB (ฐานข้อมูล ${escapeHtml(formatStorageBytes(this.serverStatus.storageStats.dbSizeBytes))} • รูปถ่าย ${this.serverStatus.storageStats.uploadCount} รูป / ${escapeHtml(formatStorageBytes(this.serverStatus.storageStats.uploadsBytes))})`
                    : 'เก็บข้อมูลถาวรและบีบอัดรูปถ่ายอัตโนมัติสำหรับประหยัดพื้นที่'}
                </div>
              </div>
            </div>
            <button type="button" id="downloadBackupBtn" onclick="App.handleDownloadBackup()" class="px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-sm transition shrink-0">
              💾 สำรองข้อมูล (Backup JSON)
            </button>
          </div>
        ` : ''}
      </div>
    `;
  },

  async handleDownloadBackup() {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('downloadBackupBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังสร้างไฟล์สำรอง...';
    }
    try {
      const res = await window.ApiClient.downloadBackup();
      this.showToast(res.message || (res.success ? 'สำรองข้อมูลเรียบร้อย' : 'สำรองข้อมูลไม่สำเร็จ'), res.success ? 'success' : 'info');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '💾 สำรองข้อมูล (Backup JSON)';
      }
    }
  },

  // --------------------------------------------------------------------------
  // 2. REQUEST APPROVAL VIEW (หน้าบันทึกการยืม LOTOTO — 4 หัวข้อ, บันทึกเวลาส่งอัตโนมัติ)
  // --------------------------------------------------------------------------
  renderRequestForm(container, preselectedLototoCode = null) {
    this.selectedPhotoBase64 = null;
    this.selectedPhotoName = null;
    this.selectedPhotoMimeType = null;
    this.requestSelectedMachineId = '';
    this.requestSelectedMachinePosition = '';
    this.requestSelectedKeyCodes = [];
    this.requestSelectedAccessories = [];

    const admin = this.isAdmin();

    const matchedRecorderPos = BORROW_RECORDER_POSITIONS.find(
      p => this.currentUser.position && p.toLowerCase() === String(this.currentUser.position).trim().toLowerCase()
    ) || '';

    const matchedUserRespArea = (this.responsibleAreas || []).find(
      a => this.currentUser.responsible_area && a.name.toLowerCase() === String(this.currentUser.responsible_area).trim().toLowerCase()
    );
    const initialResponsibleArea = matchedUserRespArea ? matchedUserRespArea.name : '';

    container.innerHTML = `
      <div class="max-w-3xl mx-auto space-y-6">
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between gap-3">
          <div>
            <h1 class="text-lg md:text-xl font-bold text-slate-800">บันทึกการยืมกุญแจ LOTOTO</h1>
          </div>
          <button onclick="App.navigateTo('dashboard')" class="text-xs text-slate-500 hover:text-slate-800 font-semibold px-3 py-1.5 bg-slate-100 rounded-lg shrink-0">
            &larr; กลับหน้าหลัก
          </button>
        </div>

        <form id="lototoRequestForm" class="space-y-6" onsubmit="App.handleRequestSubmit(event)">
          <!-- หัวข้อที่ 1: ข้อมูลผู้ใช้งาน (Lead / Shift Lead ผู้กรอกข้อมูล) -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">1</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">ข้อมูลผู้ใช้งาน</h2>
              </div>
              <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">ผู้บันทึก / ผู้อนุญาต (Lead / Shift Lead)</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อ - นามสกุล <span class="text-red-500">*</span></label>
                <input type="text" id="reqName" required value="${escapeHtml(this.currentUser.name)}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50">
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่งงาน <span class="text-red-500">*</span></label>
                <select id="reqPosition" required onchange="App.handleRequestUserPositionChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                  <option value="">-- เลือกตำแหน่งงาน --</option>
                  ${BORROW_RECORDER_POSITIONS.map(pos => `<option value="${escapeHtml(pos)}" ${matchedRecorderPos === pos ? 'selected' : ''}>${escapeHtml(pos)}</option>`).join('')}
                </select>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="block text-xs font-semibold text-slate-700">พื้นที่รับผิดชอบ <span class="text-red-500">*</span></label>
                  ${admin ? `
                    <button type="button" onclick="App.showManageResponsibleAreasModal()" class="text-[11px] font-bold text-amber-700 hover:underline">
                      + เพิ่ม/ลบ
                    </button>
                  ` : ''}
                </div>
                <select id="reqArea" required onchange="App.handleRequestResponsibleAreaChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                  ${this.buildResponsibleAreaOptionsHtml(initialResponsibleArea, '-- เลือกพื้นที่รับผิดชอบ --')}
                </select>
              </div>
            </div>
          </div>

          <!-- หัวข้อที่ 2: พื้นที่การทำงาน -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">2</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">พื้นที่การทำงาน</h2>
              </div>
              ${admin ? `
                <button type="button" onclick="App.showQuickAddWorkAreaModal()" class="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition shrink-0">
                  ⚙️ เพิ่ม/ลบพื้นที่ย่อย
                </button>
              ` : ''}
            </div>

            <div class="space-y-3">
              <div id="reqWorkAreaPreview" class="text-[11px] font-bold text-amber-700 hidden"></div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่หลัก (PD1 / PD2)</label>
                  <input type="hidden" id="reqWorkAreaMain" value="">
                  <div id="reqWorkAreaMainDisplay" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-400 font-semibold">
                    -- เชื่อมโยงจากพื้นที่รับผิดชอบ --
                  </div>
                </div>

                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">กลุ่มงาน</label>
                  <input type="hidden" id="reqWorkAreaGroup" value="">
                  <div id="reqWorkAreaGroupDisplay" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-400 font-semibold">
                    -- เชื่อมโยงจากพื้นที่หลัก --
                  </div>
                </div>

                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่ย่อย <span class="text-red-500">*</span></label>
                  <select id="reqWorkAreaSub" disabled onchange="App.handleRequestSubAreaChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-100 text-slate-500">
                    <option value="">-- เลือกพื้นที่รับผิดชอบก่อน --</option>
                  </select>
                </div>
              </div>
              <div id="reqWorkAreaSubHint" class="text-[11px] text-slate-500 hidden"></div>
            </div>
          </div>

          <!-- หัวข้อที่ 3: รายละเอียดของงาน พร้อมรูปถ่ายตอนยืมอุปกรณ์ -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 flex-wrap">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">3</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">รายละเอียดของงาน <span class="text-amber-700 font-semibold">(พร้อมรูปถ่ายตอนยืมอุปกรณ์)</span></h2>
              </div>
              ${admin ? `
                <div class="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button type="button" onclick="App.showManageMachinesModal()" class="px-2.5 py-1 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg transition">
                    ⚙️ จัดการเครื่องจักร & กุญแจ
                  </button>
                  <button type="button" onclick="App.showAddEquipmentModal()" class="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition">
                    + เพิ่มรหัสกุญแจ
                  </button>
                </div>
              ` : ''}
            </div>

            <!-- Linked Machine & Position Selection -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="block text-xs font-semibold text-slate-700">เครื่องจักร <span class="text-red-500">*</span></label>
                  <span id="reqMachineAreaBadge" class="text-[10px] font-semibold text-amber-700 hidden"></span>
                </div>
                <select id="reqMachineSelect" onchange="App.handleRequestMachineSelectChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                  <option value="">-- เลือกเครื่องจักร --</option>
                </select>
              </div>

              <div id="reqMachinePositionWrap">
                <label class="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง (สำหรับเลือกชุดกุญแจ) <span class="text-red-500">*</span></label>
                <select id="reqMachinePosition" disabled onchange="App.handleRequestMachinePositionChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-100 text-slate-500">
                  <option value="">-- เลือกเครื่องจักรก่อน --</option>
                </select>
              </div>
            </div>

            <!-- Linked Keys & Accessories Panel (Shown when a machine from catalog is chosen) -->
            <div id="reqLinkedMachinePanel" class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div class="text-xs text-slate-500 text-center py-2">
                เลือก <strong>เครื่องจักร</strong> และ <strong>ตำแหน่ง (ช่างซ่อมบำรุง / พนักงานคุมเครื่อง)</strong> เพื่อแสดงรหัสกุญแจและอุปกรณ์เสริมที่เชื่อมโยงอัตโนมัติ
              </div>
            </div>

            <!-- Manual Fallback Panel (Shown when user selects custom/unlisted machine or preselected key) -->
            <div id="reqManualMachinePanel" class="hidden space-y-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/60">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">ระบุชื่อเครื่องจักร <span class="text-red-500">*</span></label>
                  <input type="text" id="reqMachineTagManual" placeholder="เช่น เครื่องบรรจุ Line 1, Mixer 3, PUMP-P102" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                </div>

                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">รหัสกุญแจ <span class="text-red-500">*</span></label>
                  <select id="reqLototoCode" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white" onchange="App.handleEquipmentSelectChange(this.value)">
                    ${this.buildEquipmentSelectOptionsHtml(preselectedLototoCode)}
                  </select>
                </div>
              </div>

              <div id="selectedEquipmentPreview" class="p-3 bg-white rounded-xl border border-slate-200 text-xs text-slate-600 hidden"></div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">อุปกรณ์เสริม (ถ้ามี)</label>
                <input type="text" id="reqManualAccessories" placeholder="เช่น ป้าย, ก้ามปู (Hasp), คีมล็อก" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">เหตุผลและลักษณะงานซ่อมบำรุง <span class="text-red-500">*</span></label>
              <textarea id="reqWorkDesc" rows="2" required placeholder="เช่น ซ่อมเปลี่ยนซีลปั๊ม, ปรับตั้งเครื่องจักร, บำรุงรักษามอเตอร์ประจำรอบ" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"></textarea>
            </div>

            <!-- Borrow photo attachment -->
            <div class="p-3.5 rounded-xl bg-amber-50/40 border border-amber-200/80 space-y-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div class="text-xs font-bold text-slate-800">📷 พร้อมรูปถ่ายตอนยืมอุปกรณ์</div>
                  <div class="text-[11px] text-slate-500">ถ่ายภาพหรือแนบรูปอุปกรณ์/จุดล็อกตอนยืมอุปกรณ์ (JPG, PNG, WEBP, HEIC สูงสุด 10MB)</div>
                </div>
                <label for="reqPhotoInput" class="cursor-pointer bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-bold px-3.5 py-1.5 text-xs shadow-sm transition shrink-0">
                  <span>📷 แนบหรือถ่ายภาพตอนยืม</span>
                  <input id="reqPhotoInput" type="file" accept="image/*" class="sr-only" onchange="App.handlePhotoSelected(event)">
                </label>
              </div>
              <div id="photoPreviewContainer" class="hidden p-2.5 bg-white rounded-xl border border-amber-200">
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <img id="photoPreviewImg" src="" alt="Borrow Equipment Photo Preview" class="w-16 h-16 object-cover rounded-lg border border-slate-300">
                    <div class="text-xs space-y-0.5">
                      <div class="font-bold text-slate-800" id="photoFileName">photo.jpg</div>
                      <div class="text-[11px] text-slate-500" id="photoFileSize"></div>
                      <div class="text-[11px] text-emerald-600 font-semibold">✓ พร้อมอัปโหลดรูปตอนยืมอุปกรณ์เมื่อบันทึก</div>
                    </div>
                  </div>
                  <button type="button" onclick="App.clearSelectedPhoto()" class="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition">
                    ลบรูป
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- หัวข้อที่ 4: ลายมือชื่อผู้ยืม และผู้อนุญาต (บังคับ) -->
          <div id="authorizerSignatureSection" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">4</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">ลายมือชื่อผู้ยืม และผู้อนุญาต <span class="text-red-500">(บังคับ)</span></h2>
              </div>
              <span class="text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">จำเป็นต้องลงนามทั้ง 2 ฝ่าย</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="p-4 rounded-xl border border-amber-200 bg-amber-50/30 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-800">✍️ ลายมือชื่อผู้ยืม <span class="text-red-500">*</span></span>
                  <span id="borrowerSignStatus" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">ยังไม่ได้เซ็นชื่อ</span>
                </div>
                <div class="flex items-center justify-end">
                  <button type="button" onclick="SignaturePadManager.clear('borrowerSignatureCanvas')" class="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition">
                    🗑️ ล้างลายเซ็น
                  </button>
                </div>
                <canvas id="borrowerSignatureCanvas" width="600" height="180" style="touch-action: none;" class="w-full h-36 bg-white rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-400 cursor-crosshair transition"></canvas>
                <p class="text-[11px] text-slate-500 text-center">ให้ผู้ยืมลงลายมือชื่อด้วยตนเองก่อนบันทึกในระบบ</p>
              </div>

              <div class="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-800">✍️ ลายมือชื่อผู้อนุญาต (Lead / Shift Lead) <span class="text-red-500">*</span></span>
                  <span id="authorizerSignStatus" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">ยังไม่ได้เซ็นชื่อ</span>
                </div>
                <div class="flex items-center justify-between gap-2 text-xs text-slate-600 flex-wrap">
                  <div>
                    ผู้อนุญาต: <strong id="authorizerSignNamePreview" class="text-slate-800">${escapeHtml(this.currentUser.name)}</strong>
                    <span id="authorizerSignPosPreview" class="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">${escapeHtml(matchedRecorderPos || 'Lead / Shift Lead')}</span>
                  </div>
                  <button type="button" onclick="SignaturePadManager.clear('authorizerSignatureCanvas')" class="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition shrink-0">
                    🗑️ ล้างลายเซ็น
                  </button>
                </div>
                <canvas id="authorizerSignatureCanvas" width="600" height="180" style="touch-action: none;" class="w-full h-36 bg-white rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-400 cursor-crosshair transition"></canvas>
                <input type="text" id="reqAuthorizerComment" placeholder="หมายเหตุผู้อนุญาต (ถ้ามี)" class="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
                <p class="text-[11px] text-slate-500 text-center">บังคับลงลายมือชื่อผู้อนุญาต (Lead / Shift Lead) ก่อนบันทึกในระบบ</p>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-end gap-3 pt-2">
            <button type="button" onclick="App.navigateTo('dashboard')" class="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition">
              ยกเลิก
            </button>
            <button type="submit" id="submitReqBtn" class="px-6 py-2.5 text-sm font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl shadow-lg transition flex items-center gap-2">
              <span>💾 บันทึกการยืม LOTOTO ลงระบบ</span>
            </button>
          </div>
        </form>
      </div>
    `;

    SignaturePadManager.init('borrowerSignatureCanvas', 'borrowerSignStatus');
    SignaturePadManager.init('authorizerSignatureCanvas', 'authorizerSignStatus');
    const reqNameInput = document.getElementById('reqName');
    if (reqNameInput) {
      reqNameInput.addEventListener('input', (ev) => {
        const preview = document.getElementById('authorizerSignNamePreview');
        if (preview) preview.innerText = ev.target.value || '-';
      });
    }

    this.handleRequestResponsibleAreaChange(initialResponsibleArea);
    if (preselectedLototoCode) {
      this.handleRequestMachineSelectChange('__MANUAL__');
      const eqSel = document.getElementById('reqLototoCode');
      if (eqSel) eqSel.value = preselectedLototoCode;
      this.handleEquipmentSelectChange(preselectedLototoCode);
    }
  },

  buildEquipmentSelectOptionsHtml(selectedCode = null) {
    return [
      `<option value="">${this.equipment.length === 0 ? '-- ยังไม่มีรหัสกุญแจในคลัง --' : '-- กรุณาเลือกรหัสกุญแจ LOTOTO --'}</option>`,
      ...this.equipment.map(eq => `
        <option value="${escapeHtml(eq.lototo_code)}" ${selectedCode === eq.lototo_code ? 'selected' : ''} ${eq.equipment_status !== 'AVAILABLE' ? 'disabled' : ''}>
          ${escapeHtml(eq.lototo_code)} - ${escapeHtml(eq.name)} (${eq.equipment_status === 'AVAILABLE' ? 'พร้อมใช้งาน' : 'ไม่ว่าง: ' + escapeHtml(eq.equipment_status)})
        </option>
      `)
    ].join('');
  },

  handleAuthorizerChange() {
    const select = document.getElementById('reqAuthorizerId');
    const wrap = document.getElementById('reqAuthorizerPasswordWrap');
    const pwdInput = document.getElementById('reqAuthorizerPassword');
    if (!select || !wrap) return;
    const selectedId = select.value;
    const needsPwd = Boolean(selectedId && this.currentUser && selectedId !== this.currentUser.id);
    wrap.classList.toggle('hidden', !needsPwd);
    if (pwdInput) pwdInput.required = needsPwd;
  },

  handleRequestResponsibleAreaChange(areaName, preselectSubId = null, options = {}) {
    const link = this.resolveResponsibleAreaLink(areaName);
    if (!link) {
      this.applyLinkedWorkAreaToRequestForm('', '', null, options);
      return;
    }
    this.applyLinkedWorkAreaToRequestForm(link.main_area, link.sub_group, preselectSubId, options);
  },

  applyLinkedWorkAreaToRequestForm(mainCode, groupCode, preselectSubId = null, options = {}) {
    const mainInput = document.getElementById('reqWorkAreaMain');
    const groupInput = document.getElementById('reqWorkAreaGroup');
    const mainDisplay = document.getElementById('reqWorkAreaMainDisplay');
    const groupDisplay = document.getElementById('reqWorkAreaGroupDisplay');

    if (mainInput) mainInput.value = mainCode || '';
    if (groupInput) groupInput.value = groupCode || '';

    if (mainDisplay) {
      if (mainCode) {
        const isPd1 = mainCode === 'PD1';
        mainDisplay.className = `w-full px-3 py-2 text-sm rounded-xl border font-bold ${isPd1 ? 'border-amber-300 bg-amber-50/70 text-amber-900' : 'border-sky-300 bg-sky-50/70 text-sky-900'}`;
        mainDisplay.innerText = mainCode;
      } else {
        mainDisplay.className = 'w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-400 font-semibold';
        mainDisplay.innerText = '-- เชื่อมโยงจากพื้นที่รับผิดชอบ --';
      }
    }

    if (groupDisplay) {
      if (groupCode) {
        const isPd1 = mainCode === 'PD1';
        groupDisplay.className = `w-full px-3 py-2 text-sm rounded-xl border font-bold ${isPd1 ? 'border-amber-300 bg-amber-50/70 text-amber-900' : 'border-sky-300 bg-sky-50/70 text-sky-900'}`;
        groupDisplay.innerText = groupCode;
      } else {
        groupDisplay.className = 'w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-400 font-semibold';
        groupDisplay.innerText = '-- เชื่อมโยงจากพื้นที่หลัก --';
      }
    }

    this.handleRequestGroupAreaChange(groupCode || '', preselectSubId, options);
  },

  handleRequestGroupAreaChange(groupCode, preselectSubId = null, options = {}) {
    const subSel = document.getElementById('reqWorkAreaSub');
    const hint = document.getElementById('reqWorkAreaSubHint');
    if (!subSel) return;

    if (!groupCode) {
      subSel.innerHTML = '<option value="">-- เลือกพื้นที่รับผิดชอบก่อน --</option>';
      subSel.disabled = true;
      subSel.required = false;
      subSel.className = 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-100 text-slate-500';
      if (hint) hint.classList.add('hidden');
      this.updateRequestWorkAreaPreview();
      if (!options.skipMachineRefresh) this.refreshRequestMachineOptions();
      return;
    }

    const subAreas = this.workAreas.filter(w => w.sub_group === groupCode).sort(compareWorkAreaSubAreas);
    if (subAreas.length === 0) {
      subSel.innerHTML = '<option value="">-- ยังไม่มีพื้นที่ย่อย (ใช้ระดับกลุ่มงาน) --</option>';
      subSel.disabled = true;
      subSel.required = false;
      subSel.className = 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-100 text-slate-500';
      if (hint) {
        hint.classList.remove('hidden');
        hint.innerHTML = this.isAdmin()
          ? `ยังไม่มีพื้นที่ย่อยใน <strong>${escapeHtml(groupCode)}</strong> — สามารถบันทึกในระดับกลุ่มงานได้ หรือกด <button type="button" onclick="App.showQuickAddWorkAreaModal('${escapeHtml(groupCode)}')" class="text-amber-700 font-bold underline">+ เพิ่มพื้นที่ย่อยทันที</button>`
          : `ยังไม่มีพื้นที่ย่อยใน <strong>${escapeHtml(groupCode)}</strong> — สามารถบันทึกในระดับกลุ่มงานได้`;
      }
    } else {
      subSel.disabled = false;
      subSel.required = true;
      subSel.className = 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white';
      subSel.innerHTML = [
        '<option value="">-- เลือกพื้นที่ย่อย --</option>',
        ...subAreas.map(s => `<option value="${escapeHtml(s.id)}" ${preselectSubId === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`)
      ].join('');
      if (preselectSubId) subSel.value = preselectSubId;
      if (hint) hint.classList.add('hidden');
    }

    this.updateRequestWorkAreaPreview();
    if (!options.skipMachineRefresh) {
      this.refreshRequestMachineOptions();
    }
  },

  handleRequestSubAreaChange() {
    this.updateRequestWorkAreaPreview();
    this.refreshRequestMachineOptions();
  },

  handleRequestUserPositionChange(posName) {
    // Section 1 position (Lead / Shift Lead) is intentionally separate from Section 3 machine key position (ช่างซ่อมบำรุง / พนักงานคุมเครื่อง)
    const posPreview = document.getElementById('authorizerSignPosPreview');
    if (posPreview) {
      posPreview.innerText = posName || 'Lead / Shift Lead';
    }
  },

  refreshRequestMachineOptions(preserveMachineId = null) {
    const sel = document.getElementById('reqMachineSelect');
    const areaBadge = document.getElementById('reqMachineAreaBadge');
    if (!sel) return;

    const groupVal = document.getElementById('reqWorkAreaGroup')?.value || '';
    const subId = document.getElementById('reqWorkAreaSub')?.value || '';
    const subObj = subId ? this.workAreas.find(w => w.id === subId) : null;

    const areaMachines = subObj
      ? this.getMachinesForWorkArea(groupVal, subId)
      : groupVal
        ? this.getMachinesForWorkArea(groupVal, '')
        : this.machines || [];
    const allMachines = this.machines || [];

    const options = [];
    if (subObj) {
      if (areaBadge) {
        areaBadge.classList.remove('hidden');
        areaBadge.innerText = areaMachines.length > 0
          ? `🏭 ${subObj.sub_group} › ${subObj.name} (${areaMachines.length} เครื่อง)`
          : `🏭 ${subObj.sub_group} › ${subObj.name} (ยังไม่มีข้อมูลเครื่องจักร)`;
      }
      if (areaMachines.length > 0) {
        options.push(`<option value="">-- เลือกเครื่องจักรใน ${escapeHtml(subObj.name)} --</option>`);
        areaMachines.forEach(m => {
          options.push(`<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`);
        });
      } else {
        options.push('<option value="__MANUAL__">✏️ ระบุชื่อเครื่องจักรเอง (พื้นที่นี้ยังไม่มีข้อมูลเครื่องจักร)</option>');
        if (allMachines.length > 0) {
          const grouped = new Map();
          allMachines.forEach(m => {
            const lbl = m.work_area_label || `${m.work_area_main} / ${m.work_area_group} / ${m.work_area_sub}`;
            if (!grouped.has(lbl)) grouped.set(lbl, []);
            grouped.get(lbl).push(m);
          });
          grouped.forEach((list, lbl) => {
            options.push(`<optgroup label="เครื่องจักรใน ${escapeHtml(lbl)}">`);
            list.forEach(m => {
              options.push(`<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`);
            });
            options.push('</optgroup>');
          });
        }
      }
      if (areaMachines.length > 0) {
        options.push('<option value="__MANUAL__">✏️ ระบุชื่อเครื่องจักรอื่นเอง</option>');
      }
    } else {
      if (areaBadge) {
        if (groupVal && areaMachines.length > 0) {
          areaBadge.classList.remove('hidden');
          areaBadge.innerText = `🏭 ${groupVal} (${areaMachines.length} เครื่อง)`;
        } else {
          areaBadge.classList.add('hidden');
        }
      }
      options.push('<option value="">-- เลือกเครื่องจักร (เชื่อมโยงพื้นที่การทำงานอัตโนมัติ) --</option>');
      const sourceList = areaMachines.length > 0 ? areaMachines : allMachines;
      const grouped = new Map();
      sourceList.forEach(m => {
        const lbl = m.work_area_label || `${m.work_area_main} / ${m.work_area_group} / ${m.work_area_sub}`;
        if (!grouped.has(lbl)) grouped.set(lbl, []);
        grouped.get(lbl).push(m);
      });
      grouped.forEach((list, lbl) => {
        options.push(`<optgroup label="${escapeHtml(lbl)}">`);
        list.forEach(m => {
          options.push(`<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`);
        });
        options.push('</optgroup>');
      });
      options.push('<option value="__MANUAL__">✏️ ระบุชื่อเครื่องจักรเอง</option>');
    }

    sel.innerHTML = options.join('');

    const desiredId = preserveMachineId !== null ? preserveMachineId : this.requestSelectedMachineId;
    const validValues = new Set(Array.from(sel.options).map(o => o.value));
    if (desiredId && validValues.has(desiredId)) {
      sel.value = desiredId;
      this.handleRequestMachineSelectChange(desiredId, { skipAreaSync: true });
    } else if (subObj && areaMachines.length === 0) {
      sel.value = '__MANUAL__';
      this.handleRequestMachineSelectChange('__MANUAL__', { skipAreaSync: true });
    } else {
      sel.value = '';
      this.handleRequestMachineSelectChange('', { skipAreaSync: true });
    }
  },

  handleRequestMachineSelectChange(machineId, options = {}) {
    this.requestSelectedMachineId = machineId || '';
    const posWrap = document.getElementById('reqMachinePositionWrap');
    const posSel = document.getElementById('reqMachinePosition');
    const linkedPanel = document.getElementById('reqLinkedMachinePanel');
    const manualPanel = document.getElementById('reqManualMachinePanel');
    const manualTagInput = document.getElementById('reqMachineTagManual');
    const manualCodeSel = document.getElementById('reqLototoCode');

    if (machineId === '__MANUAL__') {
      this.requestSelectedMachinePosition = '';
      this.requestSelectedKeyCodes = [];
      this.requestSelectedAccessories = [];
      if (posWrap) posWrap.classList.add('hidden');
      if (linkedPanel) linkedPanel.classList.add('hidden');
      if (manualPanel) manualPanel.classList.remove('hidden');
      if (manualTagInput) manualTagInput.required = true;
      if (manualCodeSel) manualCodeSel.required = true;
      return;
    }

    if (posWrap) posWrap.classList.remove('hidden');
    if (linkedPanel) linkedPanel.classList.remove('hidden');
    if (manualPanel) manualPanel.classList.add('hidden');
    if (manualTagInput) manualTagInput.required = false;
    if (manualCodeSel) manualCodeSel.required = false;

    const machine = (this.machines || []).find(m => m.id === machineId);
    if (!machine) {
      this.requestSelectedMachinePosition = '';
      this.requestSelectedKeyCodes = [];
      this.requestSelectedAccessories = [];
      if (posSel) {
        posSel.innerHTML = '<option value="">-- เลือกเครื่องจักรก่อน --</option>';
        posSel.disabled = true;
        posSel.className = 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-100 text-slate-500';
      }
      if (linkedPanel) {
        linkedPanel.innerHTML = `
          <div class="text-xs text-slate-500 text-center py-2">
            เลือก <strong>เครื่องจักร</strong> และ <strong>ตำแหน่ง (ช่างซ่อมบำรุง / พนักงานคุมเครื่อง)</strong> เพื่อแสดงรหัสกุญแจและอุปกรณ์เสริมที่เชื่อมโยงอัตโนมัติ
          </div>
        `;
      }
      return;
    }

    // Auto-link machine -> Work Area (Section 2) & Responsible Area (Section 1)
    if (!options.skipAreaSync) {
      const targetSub = this.findWorkAreaForMachine(machine);
      const currentGroup = document.getElementById('reqWorkAreaGroup')?.value || '';
      const currentSubId = document.getElementById('reqWorkAreaSub')?.value || '';
      const needsAreaSync = currentGroup !== machine.work_area_group || (targetSub && currentSubId !== targetSub.id);
      if (needsAreaSync) {
        const matchedResp = (this.responsibleAreas || []).find(a => a.sub_group === machine.work_area_group);
        const areaSel = document.getElementById('reqArea');
        if (matchedResp && areaSel) {
          areaSel.value = matchedResp.name;
          this.handleRequestResponsibleAreaChange(matchedResp.name, targetSub ? targetSub.id : null, { skipMachineRefresh: true });
        } else {
          this.applyLinkedWorkAreaToRequestForm(machine.work_area_main, machine.work_area_group, targetSub ? targetSub.id : null, { skipMachineRefresh: true });
        }
        const areaBadge = document.getElementById('reqMachineAreaBadge');
        if (areaBadge) {
          areaBadge.classList.remove('hidden');
          areaBadge.innerText = `🔗 ${machine.work_area_group} › ${machine.work_area_sub}`;
        }
      }
    }

    const mappings = Array.isArray(machine.position_mappings) ? machine.position_mappings : [];
    const prevPos = this.requestSelectedMachinePosition;
    const autoPos = mappings.find(pm => prevPos && pm.position_name.toLowerCase() === prevPos.toLowerCase())?.position_name
      || '';

    if (posSel) {
      posSel.disabled = mappings.length === 0;
      posSel.className = mappings.length > 0
        ? 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white'
        : 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-slate-100 text-slate-500';
      posSel.innerHTML = [
        '<option value="">-- เลือกตำแหน่ง (ช่างซ่อมบำรุง / พนักงานคุมเครื่อง) --</option>',
        ...mappings.map(pm => `<option value="${escapeHtml(pm.position_name)}" ${autoPos === pm.position_name ? 'selected' : ''}>${escapeHtml(pm.position_name)}</option>`)
      ].join('');
    }

    this.handleRequestMachinePositionChange(autoPos);
  },

  handleRequestMachinePositionChange(positionName) {
    this.requestSelectedMachinePosition = positionName || '';
    const posSel = document.getElementById('reqMachinePosition');
    if (posSel && posSel.value !== this.requestSelectedMachinePosition) {
      posSel.value = this.requestSelectedMachinePosition;
    }

    const machine = (this.machines || []).find(m => m.id === this.requestSelectedMachineId);
    if (!machine) return;

    const mapping = (machine.position_mappings || []).find(
      pm => pm.position_name.toLowerCase() === String(positionName || '').trim().toLowerCase()
    );

    if (!mapping) {
      this.requestSelectedKeyCodes = [];
      this.requestSelectedAccessories = [];
      this.renderRequestLinkedKeysPanel();
      return;
    }

    const nextKeys = [];
    const seenCodes = new Set();
    const collectKeys = (labels, keyType, color) => {
      (labels || []).forEach(label => {
        const code = extractBaseKeyCode(label);
        if (!code || seenCodes.has(code)) return;
        seenCodes.add(code);
        const eq = this.findEquipmentByBaseCode(code);
        if (eq && eq.equipment_status === 'AVAILABLE') {
          nextKeys.push({
            code: eq.lototo_code,
            label,
            key_type: keyType,
            color
          });
        }
      });
    };

    collectKeys(mapping.electric_keys, 'ELECTRIC', 'สีฟ้า');
    collectKeys(mapping.pneumatic_keys, 'PNEUMATIC', 'สีเหลือง');

    this.requestSelectedKeyCodes = nextKeys;
    this.requestSelectedAccessories = Array.isArray(mapping.accessories) ? [...mapping.accessories] : [];
    this.renderRequestLinkedKeysPanel();
  },

  getMachineMappingKeyCatalog(mapping) {
    const items = [];
    const seen = new Set();
    const pushGroup = (labels, keyType, color) => {
      (labels || []).forEach(label => {
        const code = extractBaseKeyCode(label);
        if (!code || seen.has(code)) return;
        seen.add(code);
        const eq = this.findEquipmentByBaseCode(code);
        items.push({
          code: eq ? eq.lototo_code : code,
          label,
          key_type: keyType,
          color,
          eq,
          available: Boolean(eq && eq.equipment_status === 'AVAILABLE')
        });
      });
    };
    pushGroup(mapping.electric_keys, 'ELECTRIC', 'สีฟ้า');
    pushGroup(mapping.pneumatic_keys, 'PNEUMATIC', 'สีเหลือง');
    return items;
  },

  renderRequestLinkedKeysPanel() {
    const panel = document.getElementById('reqLinkedMachinePanel');
    if (!panel) return;

    const machine = (this.machines || []).find(m => m.id === this.requestSelectedMachineId);
    if (!machine) {
      panel.innerHTML = `
        <div class="text-xs text-slate-500 text-center py-2">
          เลือก <strong>เครื่องจักร</strong> และ <strong>ตำแหน่ง (ช่างซ่อมบำรุง / พนักงานคุมเครื่อง)</strong> เพื่อแสดงรหัสกุญแจและอุปกรณ์เสริมที่เชื่อมโยงอัตโนมัติ
        </div>
      `;
      return;
    }

    const mappings = Array.isArray(machine.position_mappings) ? machine.position_mappings : [];
    const mapping = mappings.find(
      pm => pm.position_name.toLowerCase() === String(this.requestSelectedMachinePosition || '').trim().toLowerCase()
    );

    if (!mapping) {
      panel.innerHTML = `
        <div class="space-y-3">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="text-xs font-bold text-slate-800">
              ⚙️ ${escapeHtml(machine.name)}
              <span class="ml-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                🏭 ${escapeHtml(machine.work_area_label || `${machine.work_area_main} / ${machine.work_area_group} / ${machine.work_area_sub}`)}
              </span>
            </div>
          </div>
          <div class="text-xs text-slate-600">เลือกตำแหน่งเพื่อแสดงรหัสกุญแจและอุปกรณ์เสริมที่เชื่อมโยง:</div>
          <div class="flex items-center gap-2 flex-wrap">
            ${mappings.map(pm => `
              <button
                type="button"
                onclick="App.handleRequestMachinePositionChange('${escapeHtml(pm.position_name)}')"
                class="px-3.5 py-2 text-xs font-bold rounded-xl bg-white hover:bg-amber-50 text-slate-800 border border-slate-300 hover:border-amber-400 shadow-sm transition flex items-center gap-1.5"
              >
                <span>${pm.position_name.includes('ช่าง') ? '🔧' : '👷'}</span>
                <span>${escapeHtml(pm.position_name)}</span>
                <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${(pm.electric_keys || []).length + (pm.pneumatic_keys || []).length} กุญแจ</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
      return;
    }

    const catalog = this.getMachineMappingKeyCatalog(mapping);
    const electricItems = catalog.filter(k => k.key_type === 'ELECTRIC');
    const pneumaticItems = catalog.filter(k => k.key_type === 'PNEUMATIC');
    const availableCount = catalog.filter(k => k.available).length;
    const selectedCodesSet = new Set(this.requestSelectedKeyCodes.map(k => extractBaseKeyCode(k.code)));
    const selectedCount = catalog.filter(k => selectedCodesSet.has(extractBaseKeyCode(k.code))).length;
    const allAvailableSelected = availableCount > 0 && selectedCount === availableCount;
    const defaultAccessories = Array.isArray(mapping.accessories) ? mapping.accessories : [];
    const selectedAccSet = new Set(this.requestSelectedAccessories.map(a => a.toLowerCase()));
    const prevExtraVal = document.getElementById('reqAccessoriesExtra')?.value || '';

    const renderKeyCard = (item) => {
      const isChecked = selectedCodesSet.has(extractBaseKeyCode(item.code));
      const isElectric = item.key_type === 'ELECTRIC';
      const keyNote = extractKeyLabelNote(item.label);
      const accentBorder = !item.available
        ? 'border-rose-200 bg-rose-50/40 opacity-75 cursor-not-allowed'
        : isChecked
          ? (isElectric ? 'border-sky-400 bg-sky-50/70 ring-1 ring-sky-300' : 'border-amber-400 bg-amber-50/80 ring-1 ring-amber-300')
          : 'border-slate-200 bg-white hover:border-slate-300';

      const statusBadge = !item.eq
        ? '<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">ยังไม่พบในคลัง</span>'
        : item.available
          ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">พร้อมใช้งาน</span>'
          : `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">ไม่ว่าง (${escapeHtml(item.eq.equipment_status)})${item.eq.current_borrower_name ? ` • ${escapeHtml(item.eq.current_borrower_name)}` : ''}</span>`;

      return `
        <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl border transition ${item.available ? 'cursor-pointer' : ''} ${accentBorder}">
          <div class="flex items-center gap-2.5 min-w-0">
            <input
              type="checkbox"
              ${isChecked ? 'checked' : ''}
              ${item.available ? '' : 'disabled'}
              onchange="App.toggleRequestLinkedKey('${escapeHtml(item.code)}', '${escapeHtml(item.label)}', '${escapeHtml(item.key_type)}', '${escapeHtml(item.color)}', this.checked)"
              class="w-4 h-4 rounded ${isElectric ? 'text-sky-600 focus:ring-sky-500' : 'text-amber-500 focus:ring-amber-500'} shrink-0"
            >
            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${isElectric ? 'bg-sky-500' : 'bg-amber-400 border border-amber-500'}"></span>
            <div class="min-w-0 flex items-center gap-1.5 flex-wrap">
              <span class="font-mono font-extrabold text-xs md:text-sm text-slate-900">${escapeHtml(item.code)}</span>
              ${keyNote ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200">${escapeHtml(keyNote)}</span>` : ''}
            </div>
          </div>
          <div class="shrink-0">${statusBadge}</div>
        </label>
      `;
    };

    panel.innerHTML = `
      <div class="space-y-3.5">
        <!-- Linked Summary Strip -->
        <div class="flex items-center justify-between gap-2 flex-wrap pb-2.5 border-b border-slate-200">
          <div class="flex items-center gap-1.5 flex-wrap text-xs">
            <span class="font-bold text-slate-800">🔗 ${escapeHtml(machine.name)}</span>
            <span class="px-2 py-0.5 rounded-full font-bold bg-slate-900 text-white text-[11px]">${escapeHtml(mapping.position_name)}</span>
            <span class="px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-900 border border-amber-200 text-[10px]">
              🏭 ${escapeHtml(machine.work_area_label || `${machine.work_area_main} / ${machine.work_area_group} / ${machine.work_area_sub}`)}
            </span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full ${selectedCount > 0 ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-700 border border-rose-200'}">
              เลือกกุญแจ ${selectedCount}/${catalog.length} ดอก
            </span>
            ${availableCount > 0 ? `
              <button type="button" onclick="App.toggleAllRequestLinkedKeys()" class="text-[11px] font-bold text-sky-700 hover:underline">
                ${allAvailableSelected ? 'ล้างทั้งหมด' : 'เลือกที่ว่างทั้งหมด'}
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Electric Keys (Blue) & Pneumatic Keys (Yellow) -->
        <div class="grid grid-cols-1 ${pneumaticItems.length > 0 ? 'md:grid-cols-2' : ''} gap-3">
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <div class="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                <span class="w-3 h-3 rounded-full bg-sky-500 inline-block"></span>
                <span>กุญแจไฟฟ้า (สีฟ้า)</span>
              </div>
              <span class="text-[10px] font-semibold text-slate-500">${electricItems.length} รหัส</span>
            </div>
            ${electricItems.length === 0 ? `
              <div class="p-3 rounded-xl border border-dashed border-slate-200 bg-white text-[11px] text-slate-400 italic text-center">
                ไม่มีกุญแจไฟฟ้าสำหรับตำแหน่งนี้
              </div>
            ` : `
              <div class="space-y-1.5">
                ${electricItems.map(renderKeyCard).join('')}
              </div>
            `}
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <div class="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <span class="w-3 h-3 rounded-full bg-amber-400 border border-amber-500 inline-block"></span>
                <span>กุญแจลม (สีเหลือง)</span>
              </div>
              <span class="text-[10px] font-semibold text-slate-500">${pneumaticItems.length} รหัส</span>
            </div>
            ${pneumaticItems.length === 0 ? `
              <div class="p-2.5 rounded-xl border border-dashed border-slate-200 bg-white/70 text-[11px] text-slate-400 italic">
                ไม่มีกุญแจลมสำหรับเครื่องจักรและตำแหน่งนี้
              </div>
            ` : `
              <div class="space-y-1.5">
                ${pneumaticItems.map(renderKeyCard).join('')}
              </div>
            `}
          </div>
        </div>

        ${availableCount === 0 ? `
          <div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
            ⚠️ กุญแจทุกดอกของชุดนี้กำลังถูกใช้งานอยู่ในขณะนี้ กรุณารอรับคืนกุญแจก่อน หรือเลือกเครื่องจักร/รหัสกุญแจอื่น
          </div>
        ` : ''}

        <!-- Linked Accessories -->
        <div class="pt-2.5 border-t border-slate-200 space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="text-xs font-bold text-slate-800">🏷️ อุปกรณ์เสริม</div>
            <span class="text-[10px] text-slate-500">${defaultAccessories.length > 0 ? `เชื่อมโยงอัตโนมัติ ${defaultAccessories.length} รายการ` : 'ไม่มีอุปกรณ์เสริมบังคับ'}</span>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            ${defaultAccessories.length > 0 ? defaultAccessories.map(acc => {
              const checked = selectedAccSet.has(acc.toLowerCase());
              return `
                <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${checked ? 'bg-violet-50 border-violet-300 text-violet-900' : 'bg-white border-slate-200 text-slate-500'}">
                  <input
                    type="checkbox"
                    ${checked ? 'checked' : ''}
                    onchange="App.toggleRequestLinkedAccessory('${escapeHtml(acc)}', this.checked)"
                    class="w-3.5 h-3.5 rounded text-violet-600 focus:ring-violet-500"
                  >
                  <span>🏷️ ${escapeHtml(acc)}</span>
                </label>
              `;
            }).join('') : `
              <span class="text-xs text-slate-400 italic">ไม่มีอุปกรณ์เสริมที่กำหนดไว้</span>
            `}
            <input
              type="text"
              id="reqAccessoriesExtra"
              value="${escapeHtml(prevExtraVal)}"
              placeholder="เพิ่มอุปกรณ์เสริมอื่น (ถ้ามี)..."
              class="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
          </div>
        </div>
      </div>
    `;
  },

  toggleRequestLinkedKey(code, label, keyType, color, isChecked) {
    const targetCode = extractBaseKeyCode(code);
    if (isChecked) {
      if (!this.requestSelectedKeyCodes.some(k => extractBaseKeyCode(k.code) === targetCode)) {
        this.requestSelectedKeyCodes.push({ code, label, key_type: keyType, color });
      }
    } else {
      this.requestSelectedKeyCodes = this.requestSelectedKeyCodes.filter(
        k => extractBaseKeyCode(k.code) !== targetCode
      );
    }
    this.renderRequestLinkedKeysPanel();
  },

  toggleAllRequestLinkedKeys() {
    const machine = (this.machines || []).find(m => m.id === this.requestSelectedMachineId);
    if (!machine) return;
    const mapping = (machine.position_mappings || []).find(
      pm => pm.position_name.toLowerCase() === String(this.requestSelectedMachinePosition || '').trim().toLowerCase()
    );
    if (!mapping) return;

    const catalog = this.getMachineMappingKeyCatalog(mapping);
    const availableItems = catalog.filter(k => k.available);
    const selectedSet = new Set(this.requestSelectedKeyCodes.map(k => extractBaseKeyCode(k.code)));
    const allSelected = availableItems.length > 0 && availableItems.every(k => selectedSet.has(extractBaseKeyCode(k.code)));

    if (allSelected) {
      this.requestSelectedKeyCodes = [];
    } else {
      this.requestSelectedKeyCodes = availableItems.map(k => ({
        code: k.code,
        label: k.label,
        key_type: k.key_type,
        color: k.color
      }));
    }
    this.renderRequestLinkedKeysPanel();
  },

  toggleRequestLinkedAccessory(label, isChecked) {
    const target = String(label || '').trim();
    if (!target) return;
    if (isChecked) {
      if (!this.requestSelectedAccessories.some(a => a.toLowerCase() === target.toLowerCase())) {
        this.requestSelectedAccessories.push(target);
      }
    } else {
      this.requestSelectedAccessories = this.requestSelectedAccessories.filter(
        a => a.toLowerCase() !== target.toLowerCase()
      );
    }
    this.renderRequestLinkedKeysPanel();
  },

  updateRequestWorkAreaPreview() {
    const preview = document.getElementById('reqWorkAreaPreview');
    if (!preview) return;
    const mainVal = document.getElementById('reqWorkAreaMain')?.value || '';
    const groupVal = document.getElementById('reqWorkAreaGroup')?.value || '';
    const subId = document.getElementById('reqWorkAreaSub')?.value || '';
    const subObj = subId ? this.workAreas.find(w => w.id === subId) : null;

    const parts = [mainVal, groupVal, subObj ? subObj.name : null].filter(Boolean);
    if (parts.length === 0) {
      preview.classList.add('hidden');
      preview.innerText = '';
    } else {
      preview.classList.remove('hidden');
      preview.innerText = `พื้นที่ที่เลือก: ${parts.join(' › ')}`;
    }
  },

  renderQuickWorkAreaModalList(groupCode) {
    const subs = this.workAreas.filter(w => w.sub_group === groupCode).sort(compareWorkAreaSubAreas);
    if (subs.length === 0) {
      return `
        <div class="text-center py-5 px-3 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60 text-xs text-slate-400">
          ยังไม่มีพื้นที่ย่อยใน ${escapeHtml(groupCode)}
        </div>
      `;
    }
    return `
      <div class="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
        ${subs.map((sub, idx) => `
          <div class="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-5 h-5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
              <span class="font-semibold text-slate-800 truncate">${escapeHtml(sub.name)}</span>
            </div>
            <button
              type="button"
              onclick="App.deleteSubAreaFromQuickModal('${escapeHtml(sub.id)}')"
              class="px-2 py-0.5 text-[11px] font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition shrink-0"
            >
              🗑️ ลบ
            </button>
          </div>
        `).join('')}
      </div>
    `;
  },

  showQuickAddWorkAreaModal(defaultGroup = '') {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่เพิ่มหรือลบพื้นที่ย่อยได้', 'info');
      return;
    }

    const currentSelectedGroup = defaultGroup || document.getElementById('reqWorkAreaGroup')?.value || 'PD1 Pack';
    document.getElementById('quickWorkAreaModal')?.remove();

    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'quickWorkAreaModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">🏭 จัดการพื้นที่ย่อย (เพิ่ม / ลบ)</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">เลือกกลุ่มงานแล้วเพิ่มหรือลบพื้นที่ย่อยได้ทันที</p>
          </div>
          <button onclick="document.getElementById('quickWorkAreaModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form class="space-y-3" onsubmit="App.saveQuickAddWorkArea(event)">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">กลุ่มงาน (PD1 / PD2) <span class="text-red-500">*</span></label>
            <select id="quickSubAreaGroup" required onchange="App.handleQuickWorkAreaGroupChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
              <optgroup label="PD1">
                <option value="PD1 Pack" ${currentSelectedGroup === 'PD1 Pack' ? 'selected' : ''}>PD1 Pack</option>
                <option value="PD1 Mix" ${currentSelectedGroup === 'PD1 Mix' ? 'selected' : ''}>PD1 Mix</option>
              </optgroup>
              <optgroup label="PD2">
                <option value="PD2 Pack" ${currentSelectedGroup === 'PD2 Pack' ? 'selected' : ''}>PD2 Pack</option>
                <option value="PD2 Mix" ${currentSelectedGroup === 'PD2 Mix' ? 'selected' : ''}>PD2 Mix</option>
              </optgroup>
            </select>
          </div>

          <div class="flex items-center gap-2">
            <input type="text" id="quickSubAreaName" required maxlength="120" placeholder="พิมพ์ชื่อพื้นที่ย่อยใหม่..." class="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            <button type="submit" id="quickSubAreaSaveBtn" class="px-3.5 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl shadow shrink-0">
              + เพิ่ม
            </button>
          </div>
        </form>

        <div class="space-y-1.5">
          <div class="text-xs font-semibold text-slate-600">รายการพื้นที่ย่อยในกลุ่มนี้</div>
          <div id="quickWorkAreaListContainer">
            ${this.renderQuickWorkAreaModalList(currentSelectedGroup)}
          </div>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100">
          <button type="button" onclick="document.getElementById('quickWorkAreaModal').remove()" class="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800">
            เสร็จสิ้น
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('quickSubAreaName')?.focus(), 30);
  },

  handleQuickWorkAreaGroupChange(groupCode) {
    const listEl = document.getElementById('quickWorkAreaListContainer');
    if (listEl) listEl.innerHTML = this.renderQuickWorkAreaModalList(groupCode);
  },

  async saveQuickAddWorkArea(e) {
    e.preventDefault();
    const subGroup = document.getElementById('quickSubAreaGroup')?.value;
    const nameInput = document.getElementById('quickSubAreaName');
    const name = nameInput ? nameInput.value.trim() : '';
    const btn = document.getElementById('quickSubAreaSaveBtn');
    if (!subGroup || !name) return;

    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังเพิ่ม...';
    }

    try {
      const res = await window.ApiClient.createWorkArea({ sub_group: subGroup, name });
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถเพิ่มพื้นที่ย่อยได้', 'info');
        return;
      }

      if (nameInput) nameInput.value = '';
      this.showToast(res.message || 'เพิ่มพื้นที่ย่อยสำเร็จ', 'success');
      if (res.workArea) {
        this.upsertWorkAreaLocal(res.workArea);
      }

      const listEl = document.getElementById('quickWorkAreaListContainer');
      if (listEl) listEl.innerHTML = this.renderQuickWorkAreaModalList(subGroup);

      if (this.currentTab === 'request' && res.workArea) {
        const currentGroup = document.getElementById('reqWorkAreaGroup')?.value;
        if (currentGroup === res.workArea.sub_group) {
          this.handleRequestGroupAreaChange(currentGroup, res.workArea.id);
        } else {
          const matchedResp = (this.responsibleAreas || []).find(a => a.sub_group === res.workArea.sub_group);
          const areaSel = document.getElementById('reqArea');
          if (matchedResp && areaSel) {
            areaSel.value = matchedResp.name;
            this.handleRequestResponsibleAreaChange(matchedResp.name, res.workArea.id);
          } else if (!currentGroup) {
            this.applyLinkedWorkAreaToRequestForm(res.workArea.main_area, res.workArea.sub_group, res.workArea.id);
          }
        }
      }
      setTimeout(() => document.getElementById('quickSubAreaName')?.focus(), 30);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '+ เพิ่ม';
      }
    }
  },

  async deleteSubAreaFromQuickModal(areaId) {
    if (!this.isAdmin()) return;
    const groupCode = document.getElementById('quickSubAreaGroup')?.value || 'PD1 Pack';
    const res = await window.ApiClient.deleteWorkArea(areaId);
    if (!res.success) {
      this.showToast(res.message || 'ไม่สามารถลบพื้นที่ย่อยได้', 'info');
      return;
    }
    this.showToast(res.message || 'ลบพื้นที่ย่อยเรียบร้อยแล้ว', 'success');
    this.removeWorkAreaLocal(areaId);

    const listEl = document.getElementById('quickWorkAreaListContainer');
    if (listEl) listEl.innerHTML = this.renderQuickWorkAreaModalList(groupCode);

    if (this.currentTab === 'request') {
      const currentGroup = document.getElementById('reqWorkAreaGroup')?.value;
      const currentSub = document.getElementById('reqWorkAreaSub')?.value;
      if (currentGroup) {
        this.handleRequestGroupAreaChange(currentGroup, currentSub === areaId ? null : currentSub);
      }
    }
  },

  handleEquipmentSelectChange(code) {
    const preview = document.getElementById('selectedEquipmentPreview');
    if (!preview) return;
    const eq = this.equipment.find(e => e.lototo_code === code);
    if (!eq) {
      preview.classList.add('hidden');
      return;
    }
    preview.classList.remove('hidden');
    preview.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <span class="font-bold text-slate-800">${escapeHtml(eq.name)}</span>
          <span class="text-slate-500 ml-2">(${escapeHtml(eq.category)} • สี: ${escapeHtml(eq.color || '-')})</span>
          <div class="text-slate-400 mt-0.5">จัดเก็บ: ${escapeHtml(eq.storage_location)}</div>
        </div>
        <span class="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-slate-200 text-slate-700">${escapeHtml(eq.lototo_code)}</span>
      </div>
    `;
    this.triggerLiveCalculation();
  },

  async handlePhotoSelected(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      this.showToast('ขนาดรูปภาพต้องไม่เกิน 10 MB', 'info');
      event.target.value = '';
      return;
    }

    try {
      const processed = await compressImageFileToDataUrl(file);
      this.selectedPhotoName = processed.fileName;
      this.selectedPhotoMimeType = processed.mimeType;
      this.selectedPhotoBase64 = processed.dataUrl;

      const container = document.getElementById('photoPreviewContainer');
      const img = document.getElementById('photoPreviewImg');
      const nameElem = document.getElementById('photoFileName');
      const sizeElem = document.getElementById('photoFileSize');

      if (container && img && nameElem) {
        container.classList.remove('hidden');
        img.src = this.selectedPhotoBase64;
        nameElem.innerText = processed.fileName;
        if (sizeElem) {
          sizeElem.innerText = `ขนาด ${(processed.sizeBytes / 1024).toFixed(1)} KB (ปรับขนาดอัตโนมัติ)`;
        }
      }
    } catch (err) {
      this.showToast(err.message || 'ไม่สามารถอ่านไฟล์รูปภาพได้', 'info');
    }
  },

  clearSelectedPhoto() {
    this.selectedPhotoBase64 = null;
    this.selectedPhotoName = null;
    this.selectedPhotoMimeType = null;
    const input = document.getElementById('reqPhotoInput');
    if (input) input.value = '';
    document.getElementById('photoPreviewContainer')?.classList.add('hidden');
  },

  async handleReturnPhotoSelected(event, requestId) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      this.showToast('ขนาดรูปภาพต้องไม่เกิน 10 MB', 'info');
      event.target.value = '';
      return;
    }

    try {
      const processed = await compressImageFileToDataUrl(file);
      this.returnPhotoDrafts[requestId] = {
        base64: processed.dataUrl,
        name: processed.fileName,
        mimeType: processed.mimeType,
        sizeKb: (processed.sizeBytes / 1024).toFixed(1)
      };
      this.syncReturnPhotoPreviewUi(requestId);
    } catch (err) {
      this.showToast(err.message || 'ไม่สามารถอ่านไฟล์รูปภาพได้', 'info');
    }
  },

  clearReturnPhoto(requestId) {
    delete this.returnPhotoDrafts[requestId];
    const safeId = groupToSlug(requestId);
    const cardInput = document.getElementById(`cardRetPhotoInput_${safeId}`);
    if (cardInput) cardInput.value = '';
    const modalInput = document.getElementById(`modalRetPhotoInput_${safeId}`);
    if (modalInput) modalInput.value = '';
    this.syncReturnPhotoPreviewUi(requestId);
  },

  syncReturnPhotoPreviewUi(requestId) {
    const safeId = groupToSlug(requestId);
    const draft = this.returnPhotoDrafts[requestId] || null;
    ['card', 'modal'].forEach(prefix => {
      const box = document.getElementById(`${prefix}RetPhotoPreview_${safeId}`);
      const img = document.getElementById(`${prefix}RetPhotoImg_${safeId}`);
      const nameEl = document.getElementById(`${prefix}RetPhotoName_${safeId}`);
      const sizeEl = document.getElementById(`${prefix}RetPhotoSize_${safeId}`);
      if (!box) return;
      if (draft && draft.base64) {
        box.classList.remove('hidden');
        if (img) img.src = draft.base64;
        if (nameEl) nameEl.innerText = draft.name || 'return_equipment.jpg';
        if (sizeEl) sizeEl.innerText = `ขนาด ${draft.sizeKb || '-'} KB`;
      } else {
        box.classList.add('hidden');
        if (img) img.src = '';
      }
    });
  },

  triggerLiveCalculation() {
    const startInput = document.getElementById('reqStartTime');
    const endInput = document.getElementById('reqEndTime');
    if (!startInput || !endInput) return;

    const startVal = startInput.value;
    const endVal = endInput.value;
    if (!startVal || !endVal) return;

    const energyCheckboxes = document.querySelectorAll('input[name="energyType"]:checked');
    const energies = Array.from(energyCheckboxes).map(c => c.value);

    if (window.LototoCalculationEngine) {
      const dur = window.LototoCalculationEngine.calculateIsolationDuration(startVal, endVal);
      const risk = window.LototoCalculationEngine.evaluateSafetyRiskScore(energies, dur.calculation.totalDurationHours);

      const durElem = document.getElementById('calcDurationDisplay');
      const riskElem = document.getElementById('calcRiskDisplay');
      const guideElem = document.getElementById('calcGuidelineDisplay');

      if (durElem) durElem.innerText = dur.resultTh.formattedDuration;
      if (riskElem) {
        riskElem.innerHTML = `
          <span class="px-2.5 py-1 rounded-full text-xs font-bold border ${risk.resultTh.badgeColor}">
            ${escapeHtml(risk.resultTh.scoreLabel)} (${escapeHtml(risk.resultTh.riskLevelTh)})
          </span>
        `;
      }
      if (guideElem) guideElem.innerText = risk.resultTh.safetyGuidelineTh;
    }
  },

  async handleRequestSubmit(e) {
    e.preventDefault();

    const selectedPosition = (document.getElementById('reqPosition')?.value || '').trim();
    if (!selectedPosition) {
      this.showToast('กรุณาเลือกตำแหน่งงาน (Lead หรือ Shift Lead) ก่อนบันทึก', 'info');
      document.getElementById('reqPosition')?.focus();
      return;
    }

    const selectedRespArea = document.getElementById('reqArea')?.value || '';
    if (!selectedRespArea) {
      this.showToast('กรุณาเลือกพื้นที่รับผิดชอบก่อนบันทึก', 'info');
      document.getElementById('reqArea')?.focus();
      return;
    }

    const workAreaMain = document.getElementById('reqWorkAreaMain')?.value || '';
    const workAreaGroup = document.getElementById('reqWorkAreaGroup')?.value || '';
    const workAreaSubId = document.getElementById('reqWorkAreaSub')?.value || '';
    if (!workAreaMain || !workAreaGroup) {
      this.showToast('กรุณาเลือกพื้นที่รับผิดชอบเพื่อให้ระบบเชื่อมโยงพื้นที่การทำงานอัตโนมัติ', 'info');
      return;
    }
    const groupSubs = this.workAreas.filter(w => w.sub_group === workAreaGroup);
    if (groupSubs.length > 0 && !workAreaSubId) {
      this.showToast(`กรุณาเลือกพื้นที่ย่อยใน ${workAreaGroup}`, 'info');
      return;
    }

    if (!SignaturePadManager.hasSignature('borrowerSignatureCanvas')) {
      this.showToast('กรุณาให้ผู้ยืมลงลายมือชื่อก่อนบันทึกในระบบ (บังคับ)', 'info');
      document.getElementById('authorizerSignatureSection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!SignaturePadManager.hasSignature('authorizerSignatureCanvas')) {
      this.showToast('กรุณาลงลายมือชื่อผู้อนุญาต (Lead / Shift Lead) ก่อนบันทึกในระบบ (บังคับ)', 'info');
      document.getElementById('authorizerSignatureSection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const isManualMachine = this.requestSelectedMachineId === '__MANUAL__';
    const selectedMachine = !isManualMachine
      ? (this.machines || []).find(m => m.id === this.requestSelectedMachineId)
      : null;

    let code = '';
    let lototoCodesPayload = [];
    let tag = '';
    let eqName = '';
    let machineId = null;
    let machinePosition = null;
    let accessoriesList = [];

    if (isManualMachine) {
      tag = (document.getElementById('reqMachineTagManual')?.value || '').trim();
      code = (document.getElementById('reqLototoCode')?.value || '').trim();
      if (!tag) {
        this.showToast('กรุณาระบุชื่อเครื่องจักรก่อนบันทึก', 'info');
        document.getElementById('reqMachineTagManual')?.focus();
        return;
      }
      if (!code) {
        this.showToast('กรุณาเลือกรหัสกุญแจ LOTOTO ก่อนบันทึก', 'info');
        document.getElementById('reqLototoCode')?.focus();
        return;
      }
      const targetEq = this.equipment.find(eq => eq.lototo_code === code);
      eqName = targetEq ? targetEq.name : code;
      const manualAcc = splitKeyInputList(document.getElementById('reqManualAccessories')?.value || '');
      accessoriesList = manualAcc;
    } else {
      if (!selectedMachine) {
        this.showToast('กรุณาเลือกเครื่องจักร หรือเลือก "ระบุชื่อเครื่องจักรเอง"', 'info');
        document.getElementById('reqMachineSelect')?.focus();
        return;
      }
      if (!this.requestSelectedMachinePosition) {
        this.showToast('กรุณาเลือกตำแหน่ง (ช่างซ่อมบำรุง หรือ พนักงานคุมเครื่อง) เพื่อเชื่อมโยงชุดกุญแจ', 'info');
        document.getElementById('reqMachinePosition')?.focus();
        return;
      }
      if (!Array.isArray(this.requestSelectedKeyCodes) || this.requestSelectedKeyCodes.length === 0) {
        this.showToast('กรุณาเลือกรหัสกุญแจที่พร้อมใช้งานอย่างน้อย 1 ดอก', 'info');
        return;
      }
      machineId = selectedMachine.id;
      machinePosition = this.requestSelectedMachinePosition;
      tag = selectedMachine.name;
      lototoCodesPayload = this.requestSelectedKeyCodes.map(k => ({
        code: k.code,
        label: k.label,
        key_type: k.key_type,
        color: k.color
      }));
      code = lototoCodesPayload[0].code;
      eqName = lototoCodesPayload.map(k => k.label).join(', ');
      const extraAcc = splitKeyInputList(document.getElementById('reqAccessoriesExtra')?.value || '');
      const accSeen = new Set();
      [...(this.requestSelectedAccessories || []), ...extraAcc].forEach(item => {
        const key = item.toLowerCase();
        if (!accSeen.has(key)) {
          accSeen.add(key);
          accessoriesList.push(item);
        }
      });
    }

    const btn = document.getElementById('submitReqBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังบันทึกข้อมูลการยืมกุญแจ...';
    }

    try {
      const name = document.getElementById('reqName').value;
      const position = selectedPosition;
      const area = document.getElementById('reqArea').value;
      const desc = document.getElementById('reqWorkDesc').value;

      const borrowerSignature = SignaturePadManager.getDataUrl('borrowerSignatureCanvas');
      const authorizerSignature = SignaturePadManager.getDataUrl('authorizerSignatureCanvas');
      const authorizerComment = (document.getElementById('reqAuthorizerComment')?.value || '').trim();
      const nowIso = new Date().toISOString();

      const payload = {
        name,
        position,
        responsible_area: area,
        lototo_code: code,
        lototo_codes: lototoCodesPayload,
        equipment_name: eqName,
        target_machine_tag: tag,
        machine_id: machineId,
        machine_position: machinePosition,
        accessories: accessoriesList,
        work_area_id: workAreaSubId || null,
        work_area_main: workAreaMain || null,
        work_area_group: workAreaGroup || null,
        work_description: desc,
        energy_types: [],
        photo_name: this.selectedPhotoName,
        photo_mime_type: this.selectedPhotoMimeType,
        photo_base64: this.selectedPhotoBase64,
        borrower_signature: borrowerSignature,
        borrower_signed_at: nowIso,
        approval_status: 'APPROVED',
        approver_id: this.currentUser.id,
        approver_comment: authorizerComment || `ลงนามอนุญาตโดย ${name} (${position})`,
        lender_signature: authorizerSignature,
        lender_signed_at: nowIso
      };

      const res = await window.ApiClient.createRequest(payload);
      if (res.success) {
        this.clearSelectedPhoto();
        this.showToast(res.message || 'บันทึกข้อมูลการยืม LOTOTO ลงระบบเรียบร้อยแล้ว!', 'success');
        if (res.request) {
          this.upsertRequestLocal(res.request);
        }
        if (Array.isArray(res.updatedEquipment)) {
          this.mergeEquipmentUpdates(res.updatedEquipment);
        }
        this.applyMutationStorageStats(res.storageStats);
        this.saveLocalCache();
        this.navigateTo('approvals');
      } else {
        this.showToast(res.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล', 'info');
      }
    } catch (err) {
      this.showToast('เกิดข้อผิดพลาด: ' + err.message, 'info');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<span>💾 บันทึกการยืม LOTOTO ลงระบบ</span>';
      }
    }
  },

  openRequestForEquipment(code) {
    this.navigateTo('request');
    setTimeout(() => {
      const machineSel = document.getElementById('reqMachineSelect');
      if (machineSel) machineSel.value = '__MANUAL__';
      this.handleRequestMachineSelectChange('__MANUAL__', { skipAreaSync: true });
      const select = document.getElementById('reqLototoCode');
      if (select) {
        select.value = code;
        this.handleEquipmentSelectChange(code);
      }
    }, 50);
  },

  // --------------------------------------------------------------------------
  // 3. RECORDS PAGE (รายการการเบิก-คืนกุญแจ & เช็คลิสต์การปลดล็อกและคืนกุญแจ)
  // --------------------------------------------------------------------------
  getChecklistTemplate(phase) {
    if (phase === 'RETURN') {
      return this.checklistItemsLoaded ? this.returnChecklistItems : RETURN_KEY_CHECKLIST;
    }
    return [];
  },

  renderManageChecklistModalList() {
    const list = this.getChecklistTemplate('RETURN');
    if (list.length === 0) {
      return `
        <div class="text-center py-6 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60">
          <div class="text-xs font-semibold text-slate-500">ยังไม่มีรายการเช็คลิสต์การคืนกุญแจ</div>
          <div class="text-[11px] text-slate-400 mt-1">พิมพ์ข้อความเช็คลิสต์ด้านบนแล้วกด "+ เพิ่มรายการ"</div>
        </div>
      `;
    }

    return `
      <div class="space-y-2 max-h-72 overflow-y-auto pr-0.5">
        ${list.map((item, idx) => {
          const isEditing = this.editingChecklistItemId === item.id;
          if (isEditing) {
            return `
              <form class="space-y-2 p-2.5 rounded-xl border border-sky-300 bg-sky-50/50" onsubmit="App.saveEditChecklistItem(event, '${escapeHtml(item.id)}')">
                <textarea
                  id="editChecklistInput_${escapeHtml(item.id)}"
                  rows="2"
                  required
                  maxlength="500"
                  class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-sky-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                >${escapeHtml(item.label)}</textarea>
                <div class="flex items-center justify-end gap-1.5">
                  <button type="button" onclick="App.cancelEditChecklistItem()" class="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700">
                    ยกเลิก
                  </button>
                  <button type="submit" id="saveEditChecklistBtn_${escapeHtml(item.id)}" class="px-3 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white">
                    ✓ บันทึก
                  </button>
                </div>
              </form>
            `;
          }
          return `
            <div class="flex items-start justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition">
              <div class="flex items-start gap-2 min-w-0">
                <span class="w-6 h-6 rounded-lg bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  ${idx + 1}
                </span>
                <span class="text-slate-800 text-xs leading-snug">${escapeHtml(item.label)}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick="App.startEditChecklistItem('${escapeHtml(item.id)}')"
                  class="px-2 py-1 text-[11px] font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
                  title="แก้ไขรายการเช็คลิสต์"
                >
                  ✏️ แก้ไข
                </button>
                <button
                  type="button"
                  onclick="App.openDeleteChecklistItemModal('${escapeHtml(item.id)}')"
                  class="px-2 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
                  title="ลบรายการเช็คลิสต์"
                >
                  🗑️
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  showManageChecklistModal() {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่สามารถเพิ่ม แก้ไข หรือลบเช็คลิสต์ได้', 'info');
      return;
    }

    this.editingChecklistItemId = null;
    document.getElementById('manageChecklistModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'manageChecklistModal';

    const items = this.getChecklistTemplate('RETURN');
    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">⚙️ จัดการเช็คลิสต์การปลดล็อกและคืนกุญแจ</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">Admin สามารถเพิ่ม แก้ไข หรือลบรายการเช็คลิสต์ได้เอง (มีผลทันที)</p>
          </div>
          <button type="button" onclick="document.getElementById('manageChecklistModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form class="space-y-2" onsubmit="App.handleAddChecklistItem(event)">
          <label class="block text-xs font-semibold text-slate-700">เพิ่มรายการเช็คลิสต์ใหม่ <span class="text-red-500">*</span></label>
          <div class="flex items-start gap-2">
            <textarea
              id="modalNewChecklistLabel"
              rows="2"
              required
              maxlength="500"
              placeholder="เช่น ตรวจสอบความสะอาดพื้นที่และทดสอบการทำงานของเครื่องจักรเรียบร้อยแล้ว"
              class="flex-1 min-w-0 px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
            ></textarea>
            <button type="submit" id="modalAddChecklistBtn" class="px-3.5 py-2 text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white rounded-xl shadow transition shrink-0">
              + เพิ่ม
            </button>
          </div>
        </form>

        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span class="font-semibold">รายการเช็คลิสต์การปลดล็อกและคืนกุญแจปัจจุบัน</span>
            <span id="modalChecklistCount" class="font-bold text-slate-700">${items.length} ข้อ</span>
          </div>
          <div id="manageChecklistModalList">
            ${this.renderManageChecklistModalList()}
          </div>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100">
          <button type="button" onclick="document.getElementById('manageChecklistModal').remove()" class="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800">
            เสร็จสิ้น
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('modalNewChecklistLabel')?.focus(), 30);
  },

  startEditChecklistItem(itemId) {
    this.editingChecklistItemId = itemId;
    const listEl = document.getElementById('manageChecklistModalList');
    if (listEl) {
      listEl.innerHTML = this.renderManageChecklistModalList();
      setTimeout(() => {
        const inp = document.getElementById(`editChecklistInput_${itemId}`);
        if (inp) {
          inp.focus();
          inp.select();
        }
      }, 20);
    }
  },

  cancelEditChecklistItem() {
    this.editingChecklistItemId = null;
    const listEl = document.getElementById('manageChecklistModalList');
    if (listEl) listEl.innerHTML = this.renderManageChecklistModalList();
  },

  async handleAddChecklistItem(e) {
    e.preventDefault();
    if (!this.isAdmin()) return;
    const input = document.getElementById('modalNewChecklistLabel');
    const btn = document.getElementById('modalAddChecklistBtn');
    const label = input ? input.value.trim() : '';
    if (!label) return;

    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังเพิ่ม...';
    }

    try {
      const res = await window.ApiClient.createChecklistItem(label);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถเพิ่มรายการเช็คลิสต์ได้', 'info');
        return;
      }

      if (input) input.value = '';
      this.showToast(res.message || 'เพิ่มรายการเช็คลิสต์สำเร็จ', 'success');
      const createdItem = res.item || { id: `CHK-${Date.now()}`, phase: 'RETURN', label };
      if (!this.returnChecklistItems.some(i => i.id === createdItem.id)) {
        this.returnChecklistItems = [...this.returnChecklistItems, createdItem];
      }
      this.checklistItemsLoaded = true;
      this.saveLocalCache();

      const listEl = document.getElementById('manageChecklistModalList');
      if (listEl) listEl.innerHTML = this.renderManageChecklistModalList();
      const countEl = document.getElementById('modalChecklistCount');
      if (countEl) countEl.innerText = `${this.returnChecklistItems.length} ข้อ`;

      if (this.currentTab === 'approvals') {
        this.renderApprovalsPage(document.getElementById('mainContent'));
      }
      setTimeout(() => document.getElementById('modalNewChecklistLabel')?.focus(), 30);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '+ เพิ่ม';
      }
    }
  },

  async saveEditChecklistItem(e, itemId) {
    e.preventDefault();
    if (!this.isAdmin()) return;
    const inp = document.getElementById(`editChecklistInput_${itemId}`);
    const label = inp ? inp.value.trim() : '';
    if (!label) {
      this.showToast('กรุณาระบุข้อความรายการเช็คลิสต์', 'info');
      return;
    }

    const res = await window.ApiClient.updateChecklistItem(itemId, label);
    if (!res.success) {
      this.showToast(res.message || 'ไม่สามารถแก้ไขรายการเช็คลิสต์ได้', 'info');
      return;
    }

    this.editingChecklistItemId = null;
    this.showToast(res.message || 'แก้ไขรายการเช็คลิสต์เรียบร้อยแล้ว', 'success');
    const updatedItem = res.item || { id: itemId, label };
    this.returnChecklistItems = this.returnChecklistItems.map(i => (i.id === itemId ? { ...i, ...updatedItem } : i));
    this.checklistItemsLoaded = true;
    this.saveLocalCache();

    const listEl = document.getElementById('manageChecklistModalList');
    if (listEl) listEl.innerHTML = this.renderManageChecklistModalList();
    if (this.currentTab === 'approvals') {
      this.renderApprovalsPage(document.getElementById('mainContent'));
    }
  },

  openDeleteChecklistItemModal(itemId) {
    if (!this.isAdmin()) return;
    const item = this.getChecklistTemplate('RETURN').find(i => i.id === itemId);
    if (!item) return;

    document.getElementById('deleteChecklistItemModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deleteChecklistItemModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">ยืนยันการลบรายการเช็คลิสต์</h3>
          <button type="button" onclick="document.getElementById('deleteChecklistItemModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="space-y-2 text-xs text-slate-600">
          <p>คุณต้องการลบข้อเช็คลิสต์นี้ออกใช่หรือไม่?</p>
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 font-semibold leading-snug">
            ${escapeHtml(item.label)}
          </div>
          <p class="text-[11px] text-slate-400">
            หมายเหตุ: รายการที่คืนกุญแจไปแล้วจะยังคงเก็บประวัติเช็คลิสต์เดิมไว้ตามปกติ
          </p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deleteChecklistItemModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeleteChecklistItemBtn" onclick="App.confirmDeleteChecklistItem('${escapeHtml(item.id)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow">
            🗑️ ยืนยันการลบ
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeleteChecklistItem(itemId) {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('confirmDeleteChecklistItemBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deleteChecklistItem(itemId);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถลบรายการเช็คลิสต์ได้', 'info');
        return;
      }

      document.getElementById('deleteChecklistItemModal')?.remove();
      this.showToast(res.message || 'ลบรายการเช็คลิสต์เรียบร้อยแล้ว', 'success');
      this.returnChecklistItems = this.returnChecklistItems.filter(i => i.id !== itemId);
      this.checklistItemsLoaded = true;
      this.saveLocalCache();

      const listEl = document.getElementById('manageChecklistModalList');
      if (listEl) listEl.innerHTML = this.renderManageChecklistModalList();
      const countEl = document.getElementById('modalChecklistCount');
      if (countEl) countEl.innerText = `${this.returnChecklistItems.length} ข้อ`;

      if (this.currentTab === 'approvals') {
        this.renderApprovalsPage(document.getElementById('mainContent'));
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันการลบ';
      }
    }
  },

  openDeleteRequestModal(requestId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่สามารถลบประวัติหรืองานที่บันทึกได้', 'info');
      return;
    }
    const req = this.requests.find(r => r.id === requestId);
    if (!req) return;

    document.getElementById('deleteRequestModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deleteRequestModal';

    const isActiveHold = req.approval_status === 'PENDING' || req.approval_status === 'APPROVED';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-rose-700 text-base">🗑️ ยืนยันการลบรายการและประวัติ</h3>
          <button type="button" onclick="document.getElementById('deleteRequestModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5 text-slate-700">
          <div>เลขที่รายการ: <strong class="font-mono text-slate-900">${escapeHtml(req.request_number)}</strong></div>
          <div>รหัสกุญแจ LOTOTO: <strong class="font-mono text-amber-800">${escapeHtml(req.lototo_code)}</strong> (${escapeHtml(req.equipment_name)})</div>
          <div>ผู้เบิก: <strong>${escapeHtml(req.name)}</strong> • เครื่องจักร: <strong>${escapeHtml(req.target_machine_tag)}</strong></div>
          ${req.work_area_label ? `<div>พื้นที่การทำงาน: <strong>${escapeHtml(req.work_area_label)}</strong></div>` : ''}
        </div>

        <div class="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs leading-relaxed space-y-1">
          <div>⚠️ รายการบันทึกการยืมและประวัติการดำเนินการ (Audit Trail) ของงานนี้จะถูกลบออกจากระบบถาวร</div>
          ${isActiveHold ? `<div class="font-semibold text-amber-800">🔓 อุปกรณ์รหัส ${escapeHtml(req.lototo_code)} ที่ผูกกับงานนี้จะถูกปรับสถานะกลับเป็น "พร้อมใช้งาน (AVAILABLE)" โดยอัตโนมัติ</div>` : ''}
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deleteRequestModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeleteRequestBtn" onclick="App.confirmDeleteRequest('${escapeHtml(req.id)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow transition">
            🗑️ ยืนยันลบรายการ
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeleteRequest(requestId) {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('confirmDeleteRequestBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deleteRequest(requestId);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถลบรายการได้', 'info');
        return;
      }

      document.getElementById('deleteRequestModal')?.remove();
      document.getElementById('reqDetailModal')?.remove();
      delete this.checklistDrafts[requestId];
      delete this.returnPhotoDrafts[requestId];

      this.showToast(res.message || 'ลบรายการและประวัติเรียบร้อยแล้ว', 'success');
      this.requests = this.requests.filter(r => r.id !== requestId);
      delete this.requestHistoryCache[requestId];
      if (Array.isArray(res.updatedEquipment)) {
        this.mergeEquipmentUpdates(res.updatedEquipment);
      }
      this.applyMutationStorageStats(res.storageStats);
      this.saveLocalCache();

      const mainEl = document.getElementById('mainContent');
      if (mainEl) {
        if (this.currentTab === 'approvals') {
          this.renderApprovalsPage(mainEl);
        } else if (this.currentTab === 'dashboard') {
          this.renderDashboard(mainEl);
        }
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันลบรายการ';
      }
    }
  },

  getChecklistDraft(requestId, phase) {
    if (!this.checklistDrafts[requestId]) {
      this.checklistDrafts[requestId] = { BORROW: {}, RETURN: {} };
    }
    const key = phase === 'RETURN' ? 'RETURN' : 'BORROW';
    if (!this.checklistDrafts[requestId][key]) {
      this.checklistDrafts[requestId][key] = {};
    }
    return this.checklistDrafts[requestId][key];
  },

  getChecklistProgress(requestId, phase) {
    const template = this.getChecklistTemplate(phase);
    const draft = this.getChecklistDraft(requestId, phase);
    const checkedCount = template.filter(item => Boolean(draft[item.id])).length;
    const totalCount = template.length;
    return {
      checkedCount,
      totalCount,
      isComplete: checkedCount === totalCount
    };
  },

  buildChecklistPayload(requestId, phase) {
    const template = this.getChecklistTemplate(phase);
    const draft = this.getChecklistDraft(requestId, phase);
    return template.map(item => ({
      id: item.id,
      label: item.label,
      checked: Boolean(draft[item.id])
    }));
  },

  syncChecklistUi(requestId, phase) {
    const key = phase === 'RETURN' ? 'RETURN' : 'BORROW';
    const template = this.getChecklistTemplate(key);
    const draft = this.getChecklistDraft(requestId, key);
    const { checkedCount, totalCount, isComplete } = this.getChecklistProgress(requestId, key);
    const safeId = groupToSlug(requestId);

    template.forEach(item => {
      const checked = Boolean(draft[item.id]);
      const cardCb = document.getElementById(`cardChk_${key}_${safeId}_${item.id}`);
      const cardRow = document.getElementById(`cardChkRow_${key}_${safeId}_${item.id}`);
      if (cardCb) cardCb.checked = checked;
      if (cardRow) {
        cardRow.classList.toggle('bg-emerald-50/80', checked);
        cardRow.classList.toggle('border-emerald-200', checked);
        cardRow.classList.toggle('bg-white', !checked);
        cardRow.classList.toggle('border-slate-200', !checked);
      }

      const modalCb = document.getElementById(`modalChk_${key}_${safeId}_${item.id}`);
      const modalRow = document.getElementById(`modalChkRow_${key}_${safeId}_${item.id}`);
      if (modalCb) modalCb.checked = checked;
      if (modalRow) {
        modalRow.classList.toggle('bg-emerald-50/80', checked);
        modalRow.classList.toggle('border-emerald-200', checked);
        modalRow.classList.toggle('bg-white', !checked);
        modalRow.classList.toggle('border-slate-200', !checked);
      }
    });

    const cardProg = document.getElementById(`cardChkProg_${key}_${safeId}`);
    if (cardProg) {
      cardProg.innerText = isComplete
        ? `✓ ตรวจครบ ${checkedCount}/${totalCount}`
        : `ตรวจแล้ว ${checkedCount}/${totalCount}`;
      cardProg.className = isComplete
        ? 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200'
        : 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200';
    }

    const cardToggleAll = document.getElementById(`cardChkAll_${key}_${safeId}`);
    if (cardToggleAll) {
      cardToggleAll.innerText = isComplete ? 'ล้างทั้งหมด' : '✓ ติ๊กผ่านทั้งหมด';
    }

    const cardBtnCount = document.getElementById(`cardChkBtnCount_${key}_${safeId}`);
    if (cardBtnCount) {
      cardBtnCount.innerText = `(${checkedCount}/${totalCount})`;
    }

    const modalProg = document.getElementById(`modalChkProg_${key}_${safeId}`);
    if (modalProg) {
      modalProg.innerText = isComplete
        ? `✓ ตรวจครบ ${checkedCount}/${totalCount} รายการ`
        : `ตรวจเช็คแล้ว ${checkedCount}/${totalCount} รายการ`;
      modalProg.className = isComplete
        ? 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200'
        : 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200';
    }

    const modalToggleAll = document.getElementById(`modalChkAll_${key}_${safeId}`);
    if (modalToggleAll) {
      modalToggleAll.innerText = isComplete ? 'ล้างทั้งหมด' : '✓ ติ๊กผ่านทั้งหมด';
    }
  },

  toggleChecklistItem(requestId, phase, itemId, isChecked) {
    const key = phase === 'RETURN' ? 'RETURN' : 'BORROW';
    const draft = this.getChecklistDraft(requestId, key);
    draft[itemId] = Boolean(isChecked);
    this.syncChecklistUi(requestId, key);
  },

  toggleAllChecklistItems(requestId, phase) {
    const key = phase === 'RETURN' ? 'RETURN' : 'BORROW';
    const template = this.getChecklistTemplate(key);
    const draft = this.getChecklistDraft(requestId, key);
    const { isComplete } = this.getChecklistProgress(requestId, key);
    const nextVal = !isComplete;
    template.forEach(item => {
      draft[item.id] = nextVal;
    });
    this.syncChecklistUi(requestId, key);
  },

  renderCompletedChecklistRows(savedChecklist, template, fallbackNote = 'ยืนยันเรียบร้อยแล้ว') {
    const hasSaved = Array.isArray(savedChecklist) && savedChecklist.length > 0;
    const rows = hasSaved ? savedChecklist : template.map(item => ({ ...item, checked: true }));

    return `
      <div class="space-y-1.5">
        ${rows.map((item, idx) => {
          const isOk = Boolean(item.checked);
          return `
            <div class="flex items-start gap-2 p-2 rounded-xl border ${isOk ? 'bg-emerald-50/60 border-emerald-200/80 text-slate-700' : 'bg-rose-50/60 border-rose-200 text-rose-800'} text-xs">
              <span class="w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${isOk ? 'bg-emerald-600 text-white' : 'bg-rose-500 text-white'}">
                ${isOk ? '✓' : '✕'}
              </span>
              <span class="leading-snug">${idx + 1}. ${escapeHtml(item.label)}</span>
            </div>
          `;
        }).join('')}
        ${!hasSaved ? `<div class="text-[10px] text-slate-400 italic pt-0.5">* ${escapeHtml(fallbackNote)}</div>` : ''}
      </div>
    `;
  },

  renderApprovalsPage(container) {
    const admin = this.isAdmin();

    let filteredRequests = this.requests;
    if (this.activeFilter !== 'ALL') {
      filteredRequests = filteredRequests.filter(r => r.approval_status === this.activeFilter);
    }
    if (this.activeApprovalAreaFilter !== 'ALL') {
      if (this.activeApprovalAreaFilter === 'PD1' || this.activeApprovalAreaFilter === 'PD2') {
        filteredRequests = filteredRequests.filter(r => r.work_area_main === this.activeApprovalAreaFilter);
      } else {
        filteredRequests = filteredRequests.filter(r => r.work_area_group === this.activeApprovalAreaFilter);
      }
    }

    const pendingCount = this.requests.filter(r => r.approval_status === 'PENDING').length;
    const approvedCount = this.requests.filter(r => r.approval_status === 'APPROVED').length;
    const returnedCount = this.requests.filter(r => r.approval_status === 'RETURNED').length;
    const rejectedCount = this.requests.filter(r => r.approval_status === 'REJECTED').length;
    const viewMode = this.activeApprovalViewMode === 'TABLE' ? 'TABLE' : 'CHECKLIST';

    container.innerHTML = `
      <div class="space-y-6">
        <!-- Header Banner -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h1 class="text-lg md:text-xl font-bold text-slate-800">📋 รายการการเบิก – คืนกุญแจ LOTOTO</h1>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200">
                ทะเบียนเบิก–คืน & เช็คลิสต์กุญแจ
              </span>
              ${pendingCount > 0 ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 animate-pulse">${pendingCount} รายการรออนุมัติเบิกกุญแจ</span>` : ''}
            </div>
            <p class="text-xs text-slate-500 mt-1">
              แสดงข้อมูลการเบิก–คืนกุญแจ ผู้เบิก ผู้อนุญาต ผู้รับคืน วันเวลาเบิก–คืน พร้อมเช็คลิสต์การปลดล็อกและคืนกุญแจ
            </p>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <div class="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs">
              <button type="button" onclick="App.setApprovalViewMode('CHECKLIST')" class="px-3 py-1.5 rounded-lg font-semibold transition ${viewMode === 'CHECKLIST' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
                📋 เช็คลิสต์คืนกุญแจ
              </button>
              <button type="button" onclick="App.setApprovalViewMode('TABLE')" class="px-3 py-1.5 rounded-lg font-semibold transition ${viewMode === 'TABLE' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
                📊 ตารางสรุปเบิก–คืน
              </button>
            </div>
            ${admin ? `
              <button type="button" onclick="App.showManageChecklistModal()" class="px-3 py-2 text-xs font-bold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl transition">
                ⚙️ แก้ไข/เพิ่มเช็คลิสต์
              </button>
            ` : ''}
            <button onclick="App.navigateTo('request')" class="px-3.5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl transition shadow">
              + บันทึกการยืมกุญแจ
            </button>
          </div>
        </div>

        ${!admin ? `
          <div class="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
            <span>ℹ️</span>
            <span>คุณกำลังดูรายการการเบิก–คืนกุญแจในสิทธิ์ผู้ปฏิบัติงาน (<strong>OPERATOR</strong>) — เฉพาะ <strong>Admin</strong> เท่านั้นที่สามารถอนุมัติหรือตรวจรับคืนกุญแจได้</span>
          </div>
        ` : ''}

        <!-- Key Borrow & Return Summary KPI Bar -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button type="button" onclick="App.setApprovalFilter('PENDING')" class="text-left bg-white rounded-xl p-3.5 border ${this.activeFilter === 'PENDING' ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200'} shadow-sm hover:border-amber-300 transition">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-semibold text-slate-500">รออนุมัติเบิกกุญแจ</span>
              <span class="text-base">🔑</span>
            </div>
            <div class="mt-1.5 text-xl font-extrabold ${pendingCount > 0 ? 'text-amber-600' : 'text-slate-800'}">${pendingCount} <span class="text-xs font-normal text-slate-400">รายการ</span></div>
          </button>

          <button type="button" onclick="App.setApprovalFilter('APPROVED')" class="text-left bg-white rounded-xl p-3.5 border ${this.activeFilter === 'APPROVED' ? 'border-emerald-400 ring-2 ring-emerald-200' : 'border-slate-200'} shadow-sm hover:border-emerald-300 transition">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-semibold text-slate-500">เบิกแล้ว / รอคืนกุญแจ</span>
              <span class="text-base">🔐</span>
            </div>
            <div class="mt-1.5 text-xl font-extrabold ${approvedCount > 0 ? 'text-emerald-600' : 'text-slate-800'}">${approvedCount} <span class="text-xs font-normal text-slate-400">ชุด</span></div>
          </button>

          <button type="button" onclick="App.setApprovalFilter('RETURNED')" class="text-left bg-white rounded-xl p-3.5 border ${this.activeFilter === 'RETURNED' ? 'border-sky-400 ring-2 ring-sky-200' : 'border-slate-200'} shadow-sm hover:border-sky-300 transition">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-semibold text-slate-500">คืนกุญแจเรียบร้อย</span>
              <span class="text-base">✅</span>
            </div>
            <div class="mt-1.5 text-xl font-extrabold text-sky-700">${returnedCount} <span class="text-xs font-normal text-slate-400">รายการ</span></div>
          </button>

          <button type="button" onclick="App.setApprovalFilter('REJECTED')" class="text-left bg-white rounded-xl p-3.5 border ${this.activeFilter === 'REJECTED' ? 'border-rose-400 ring-2 ring-rose-200' : 'border-slate-200'} shadow-sm hover:border-rose-300 transition">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-semibold text-slate-500">ไม่อนุมัติ / ยกเลิก</span>
              <span class="text-base">❌</span>
            </div>
            <div class="mt-1.5 text-xl font-extrabold text-rose-600">${rejectedCount} <span class="text-xs font-normal text-slate-400">รายการ</span></div>
          </button>
        </div>

        <!-- Filters -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            <button onclick="App.setApprovalFilter('ALL')" class="px-3 py-1.5 rounded-xl font-semibold transition shrink-0 ${this.activeFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              ทั้งหมด (${this.requests.length})
            </button>
            <button onclick="App.setApprovalFilter('PENDING')" class="px-3 py-1.5 rounded-xl font-semibold transition shrink-0 ${this.activeFilter === 'PENDING' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              🔑 รอเบิกกุญแจ (${pendingCount})
            </button>
            <button onclick="App.setApprovalFilter('APPROVED')" class="px-3 py-1.5 rounded-xl font-semibold transition shrink-0 ${this.activeFilter === 'APPROVED' ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              🔐 เบิกแล้ว / รอคืน (${approvedCount})
            </button>
            <button onclick="App.setApprovalFilter('RETURNED')" class="px-3 py-1.5 rounded-xl font-semibold transition shrink-0 ${this.activeFilter === 'RETURNED' ? 'bg-sky-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              ✅ คืนกุญแจแล้ว (${returnedCount})
            </button>
            <button onclick="App.setApprovalFilter('REJECTED')" class="px-3 py-1.5 rounded-xl font-semibold transition shrink-0 ${this.activeFilter === 'REJECTED' ? 'bg-rose-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
              ❌ ปฏิเสธ (${rejectedCount})
            </button>
          </div>

          <div class="flex items-center gap-2 text-xs shrink-0">
            <label for="approvalAreaFilterSelect" class="text-slate-500 font-semibold">🏭 พื้นที่:</label>
            <select id="approvalAreaFilterSelect" onchange="App.setApprovalAreaFilter(this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="ALL" ${this.activeApprovalAreaFilter === 'ALL' ? 'selected' : ''}>ทุกพื้นที่การทำงาน</option>
              <option value="PD1" ${this.activeApprovalAreaFilter === 'PD1' ? 'selected' : ''}>PD1 (ทั้งหมด)</option>
              <option value="PD1 Pack" ${this.activeApprovalAreaFilter === 'PD1 Pack' ? 'selected' : ''}>PD1 › PD1 Pack</option>
              <option value="PD1 Mix" ${this.activeApprovalAreaFilter === 'PD1 Mix' ? 'selected' : ''}>PD1 › PD1 Mix</option>
              <option value="PD2" ${this.activeApprovalAreaFilter === 'PD2' ? 'selected' : ''}>PD2 (ทั้งหมด)</option>
              <option value="PD2 Pack" ${this.activeApprovalAreaFilter === 'PD2 Pack' ? 'selected' : ''}>PD2 › PD2 Pack</option>
              <option value="PD2 Mix" ${this.activeApprovalAreaFilter === 'PD2 Mix' ? 'selected' : ''}>PD2 › PD2 Mix</option>
            </select>
          </div>
        </div>

        ${filteredRequests.length === 0 ? `
          <div class="bg-white rounded-2xl p-12 text-center border border-slate-200">
            <div class="text-4xl">📋</div>
            <div class="font-bold text-slate-700 mt-2 text-base">ไม่พบรายการการเบิก–คืนกุญแจในหมวดหมู่นี้</div>
            <div class="text-xs text-slate-400 mt-1">เลือกตัวกรองสถานะ/พื้นที่อื่น หรือสร้างคำขอเบิกกุญแจใหม่ได้เลย</div>
          </div>
        ` : viewMode === 'TABLE' ? `
          <!-- Tabular Key Issue & Return Log -->
          <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div class="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div class="text-xs md:text-sm font-bold text-slate-800">📊 ตารางข้อมูลการเบิก – การคืนกุญแจ (${filteredRequests.length} รายการ)</div>
              <div class="text-[11px] text-slate-500">แสดงประวัติผู้เบิก ผู้อนุมัติจ่ายกุญแจ และผู้รับคืนครบทุกรายการ</div>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200">
                  <tr>
                    <th class="py-3 px-3">เลขที่ / รหัสกุญแจ</th>
                    <th class="py-3 px-3">พื้นที่ / เครื่องจักร</th>
                    <th class="py-3 px-3">ข้อมูลการเบิกกุญแจ</th>
                    <th class="py-3 px-3">ข้อมูลการคืนกุญแจ</th>
                    <th class="py-3 px-3">สถานะ</th>
                    <th class="py-3 px-3 text-right">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${filteredRequests.map(req => {
                    const statusMeta = {
                      PENDING: { label: '🔑 รอเบิกกุญแจ', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
                      APPROVED: { label: '🔐 เบิกแล้ว (รอคืน)', cls: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
                      RETURNED: { label: '✅ คืนกุญแจแล้ว', cls: 'bg-sky-100 text-sky-900 border-sky-200' },
                      REJECTED: { label: '❌ ไม่อนุมัติ', cls: 'bg-rose-100 text-rose-800 border-rose-200' }
                    }[req.approval_status] || { label: req.approval_status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };

                    const borrowDone = Array.isArray(req.borrow_checklist) ? req.borrow_checklist.filter(i => i.checked).length : null;
                    const returnDone = Array.isArray(req.return_checklist) ? req.return_checklist.filter(i => i.checked).length : null;

                    return `
                      <tr class="hover:bg-slate-50/80 transition align-top">
                        <td class="py-3 px-3">
                          <div class="font-mono font-extrabold text-amber-800">🔐 ${escapeHtml(req.lototo_code)}</div>
                          ${Array.isArray(req.lototo_codes) && req.lototo_codes.length > 0 ? `<div class="mt-1">${this.renderRequestKeysBadgesHtml(req)}</div>` : `<div class="text-[11px] text-slate-700 font-medium">${escapeHtml(req.equipment_name)}</div>`}
                          ${req.accessories ? `<div class="mt-1"><span class="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200">🏷️ อุปกรณ์เสริม: ${escapeHtml(req.accessories)}</span></div>` : ''}
                          <div class="font-mono text-[10px] text-slate-400 mt-0.5">${escapeHtml(req.request_number)}</div>
                        </td>
                        <td class="py-3 px-3">
                          <div class="font-bold text-slate-800">${escapeHtml(req.target_machine_tag)}</div>
                          ${req.machine_position ? `<div class="text-[10px] font-semibold text-slate-600 mt-0.5">ชุดกุญแจ: ${escapeHtml(req.machine_position)}</div>` : ''}
                          ${req.work_area_label ? `<div class="text-[11px] text-amber-800 font-semibold mt-0.5">🏭 ${escapeHtml(req.work_area_label)}</div>` : ''}
                          <div class="text-[11px] text-slate-500 line-clamp-1">${escapeHtml(req.work_description)}</div>
                        </td>
                        <td class="py-3 px-3 space-y-0.5">
                          <div>ผู้เบิก: <strong class="text-slate-800">${escapeHtml(req.name)}</strong> <span class="text-slate-400">(${escapeHtml(req.position)})</span></div>
                          <div class="text-[11px] text-slate-600">🔑 เวลายืม: <strong>${new Date(req.start_time).toLocaleString('th-TH')}</strong></div>
                          ${req.approver_name ? `<div class="text-[11px] text-emerald-700">ผู้อนุญาต: <strong>${escapeHtml(req.approver_name)}</strong></div>` : `<div class="text-[11px] text-amber-600">รอผู้อนุมัติจ่ายกุญแจ</div>`}
                          ${req.isolation_photo_url ? `<button type="button" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'borrow')" class="inline-block mt-0.5 text-[10px] font-bold text-amber-700 hover:underline">📷 ดูรูปตอนยืม</button>` : ''}
                        </td>
                        <td class="py-3 px-3 space-y-0.5">
                          ${req.approval_status === 'RETURNED' ? `
                            <div class="text-[11px] text-sky-700">ผู้รับคืน: <strong>${escapeHtml(req.return_receiver_name || '-')}</strong></div>
                            ${req.actual_return_time ? `<div class="text-[11px] text-sky-600 font-semibold">🔄 เวลาคืน: ${new Date(req.actual_return_time).toLocaleString('th-TH')}</div>` : ''}
                            ${req.actual_return_time ? `<div class="inline-block mt-0.5 px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-200 text-[10px] font-bold">⏱️ รวมเวลายืม–คืน: ${escapeHtml(formatBorrowReturnDurationTh(req.start_time, req.actual_return_time))}</div>` : ''}
                            ${returnDone !== null ? `<div class="text-[10px] text-sky-700 font-semibold">เช็คลิสต์คืน: ${returnDone}/${req.return_checklist.length}</div>` : ''}
                            ${req.return_photo_url ? `<div><button type="button" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'return')" class="mt-0.5 text-[10px] font-bold text-sky-700 hover:underline">📷 ดูรูปตอนคืน</button></div>` : ''}
                          ` : req.approval_status === 'APPROVED' ? `
                            <div class="text-[11px] font-semibold text-amber-700">ยังไม่ได้คืนกุญแจ</div>
                            <div class="inline-block mt-0.5 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">⏱️ นำกุญแจไปแล้ว: ${escapeHtml(formatBorrowReturnDurationTh(req.start_time))}</div>
                          ` : `<div class="text-[11px] text-slate-400">-</div>`}
                        </td>
                        <td class="py-3 px-3">
                          <span class="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusMeta.cls}">
                            ${escapeHtml(statusMeta.label)}
                          </span>
                        </td>
                        <td class="py-3 px-3 text-right">
                          <div class="flex items-center justify-end gap-1.5 flex-wrap">
                            ${admin && req.approval_status === 'PENDING' ? `
                              <button type="button" onclick="App.openApprovalActionModal('${escapeHtml(req.id)}', 'APPROVE')" class="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition">
                                ✓ อนุมัติเบิก
                              </button>
                              <button type="button" onclick="App.openApprovalActionModal('${escapeHtml(req.id)}', 'REJECT')" class="px-2 py-1 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg transition">
                                ✕
                              </button>
                            ` : admin && req.approval_status === 'APPROVED' ? `
                              <button type="button" onclick="App.openApprovalActionModal('${escapeHtml(req.id)}', 'RETURN')" class="px-2.5 py-1 text-[11px] font-bold bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition">
                                🔄 รับคืนกุญแจ
                              </button>
                            ` : ''}
                            <button type="button" onclick="App.showRequestDetailModal('${escapeHtml(req.id)}')" class="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition">
                              รายละเอียด
                            </button>
                            ${admin ? `
                              <button type="button" onclick="App.openDeleteRequestModal('${escapeHtml(req.id)}')" class="px-2 py-1 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg transition" title="ลบรายการและประวัตินี้">
                                🗑️
                              </button>
                            ` : ''}
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <!-- Return & Unlock Key Checklist Cards -->
          <div class="space-y-5">
            ${filteredRequests.map(req => {
              const statusMeta = {
                PENDING: { label: '🔑 รออนุมัติเบิกกุญแจ', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
                APPROVED: { label: '🔐 เบิกกุญแจแล้ว (รอคืนกุญแจ)', cls: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
                RETURNED: { label: '✅ ปลดล็อกและคืนกุญแจครบแล้ว', cls: 'bg-sky-100 text-sky-900 border-sky-200' },
                REJECTED: { label: '❌ ไม่อนุมัติการเบิกกุญแจ', cls: 'bg-rose-100 text-rose-800 border-rose-200' }
              }[req.approval_status] || { label: req.approval_status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };

              const dur = window.LototoCalculationEngine
                ? window.LototoCalculationEngine.calculateIsolationDuration(req.start_time, req.expected_end_time)
                : { calculation: { totalDurationHours: req.estimated_duration_hours || 0, isOverdue: false }, resultTh: { formattedDuration: `${req.estimated_duration_hours} ชม.` } };

              const energies = Array.isArray(req.energy_types) ? req.energy_types : (req.energy_types ? [req.energy_types] : []);
              const safeId = groupToSlug(req.id);
              const returnTemplate = this.getChecklistTemplate('RETURN');
              const returnDraft = this.getChecklistDraft(req.id, 'RETURN');
              const returnProg = this.getChecklistProgress(req.id, 'RETURN');

              return `
                <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <!-- Card Top Strip: Key Code, Status, Area, Quick Buttons -->
                  <div class="bg-slate-900 text-white px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div class="flex items-center flex-wrap gap-2">
                      <span class="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 shadow-sm">
                        🔐 ${escapeHtml(req.lototo_code)}
                      </span>
                      <span class="text-xs font-semibold text-slate-200">${escapeHtml(req.equipment_name)}</span>
                      <span class="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        ${escapeHtml(req.request_number)}
                      </span>
                      <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusMeta.cls}">
                        ${escapeHtml(statusMeta.label)}
                      </span>
                    </div>

                    <div class="flex items-center gap-2 flex-wrap">
                      ${req.isolation_photo_url ? `
                        <button type="button" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'borrow')" class="px-2.5 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 rounded-lg transition">
                          📷 รูปตอนยืม
                        </button>
                      ` : ''}
                      ${req.return_photo_url ? `
                        <button type="button" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'return')" class="px-2.5 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 rounded-lg transition">
                          📷 รูปตอนคืน
                        </button>
                      ` : ''}
                      <button type="button" onclick="App.showRequestDetailModal('${escapeHtml(req.id)}')" class="px-2.5 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition">
                        📄 รายละเอียด & ประวัติ
                      </button>
                      ${admin ? `
                        <button type="button" onclick="App.openDeleteRequestModal('${escapeHtml(req.id)}')" class="px-2.5 py-1 text-[11px] font-semibold bg-rose-950/80 hover:bg-rose-700 text-rose-200 hover:text-white border border-rose-700/70 rounded-lg transition" title="ลบรายการและประวัตินี้">
                          🗑️ ลบรายการ
                        </button>
                      ` : ''}
                    </div>
                  </div>

                  <!-- Job Context & Key Issue/Return Info Summary -->
                  <div class="px-5 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
                    <div class="flex flex-col md:flex-row md:items-center justify-between gap-2">
                      <div class="text-sm md:text-base font-bold text-slate-800">
                        ${escapeHtml(req.target_machine_tag)} — <span class="font-normal text-slate-600">${escapeHtml(req.work_description)}</span>
                      </div>
                      <div class="flex items-center gap-2 flex-wrap text-xs">
                        ${req.work_area_label ? `
                          <span class="px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-semibold">
                            🏭 ${escapeHtml(req.work_area_label)}
                          </span>
                        ` : ''}
                        ${dur.resultTh && dur.calculation.isOverdue && req.approval_status === 'APPROVED' ? `
                          <span class="px-2 py-0.5 rounded-lg text-[11px] font-bold ${dur.resultTh.overdueBadgeColor}">
                            ⚠️ ${escapeHtml(dur.resultTh.isOverdueTh)}
                          </span>
                        ` : ''}
                      </div>
                    </div>

                    <!-- Explicit Key Issue & Return Summary Strip -->
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      <div class="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span class="text-[10px] font-bold uppercase tracking-wide text-amber-700">🔑 ข้อมูลการเบิกกุญแจ</span>
                          <div class="text-slate-700 mt-0.5">ผู้เบิก: <strong class="text-slate-900">${escapeHtml(req.name)}</strong> (${escapeHtml(req.position)})</div>
                          <div class="text-[11px] text-slate-600">เวลายืมกุญแจ: <strong class="text-slate-800">${new Date(req.start_time).toLocaleString('th-TH')}</strong>${req.approver_name ? ` • ผู้อนุญาต: <strong>${escapeHtml(req.approver_name)}</strong>` : ''}</div>
                        </div>
                      </div>
                      <div class="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span class="text-[10px] font-bold uppercase tracking-wide text-sky-700">🔄 ข้อมูลการคืนกุญแจ & เวลาใช้งาน</span>
                          <div class="text-slate-700 mt-0.5">
                            ${req.approval_status === 'RETURNED'
                              ? `ผู้ตรวจรับคืน: <strong class="text-sky-800">${escapeHtml(req.return_receiver_name || '-')}</strong>${req.actual_return_time ? ` • คืนเมื่อ: <strong>${new Date(req.actual_return_time).toLocaleString('th-TH')}</strong>` : ''}`
                              : req.approval_status === 'APPROVED'
                                ? `<span class="text-amber-700 font-semibold">กำลังนำกุญแจไปใช้งาน (ยังไม่คืน)</span>`
                                : `<span class="text-slate-400">สถานะ: ยังไม่ได้เบิกจ่ายกุญแจ</span>`}
                          </div>
                          <div class="text-[11px] mt-0.5">
                            ${req.approval_status === 'RETURNED' && req.actual_return_time
                              ? `<span class="inline-block px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-200 font-bold">⏱️ ระยะเวลาที่เอาไป–เอามาคืน: ${escapeHtml(formatBorrowReturnDurationTh(req.start_time, req.actual_return_time))}</span>`
                              : req.approval_status === 'APPROVED'
                                ? `<span class="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 font-bold">⏱️ นำกุญแจไปแล้ว: ${escapeHtml(formatBorrowReturnDurationTh(req.start_time))}</span>`
                                : `<span class="text-slate-400">คำนวณระยะเวลารวมอัตโนมัติเมื่อคืนกุญแจ</span>`}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                      <div>📍 พื้นที่รับผิดชอบ: <span>${escapeHtml(req.responsible_area)}</span></div>
                      ${req.machine_position ? `<div>👷 ตำแหน่งชุดกุญแจ: <strong class="text-slate-800">${escapeHtml(req.machine_position)}</strong></div>` : ''}
                      ${req.accessories ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-50 text-violet-900 border border-violet-200 text-[11px] font-semibold">🏷️ อุปกรณ์เสริม: ${escapeHtml(req.accessories)}</span>` : ''}
                      ${Array.isArray(req.lototo_codes) && req.lototo_codes.length > 0 ? `<div class="w-full pt-0.5">${this.renderRequestKeysBadgesHtml(req)}</div>` : ''}
                      ${energies.length > 0 ? `
                        <div class="flex items-center gap-1 flex-wrap">
                          ${energies.map(e => `<span class="bg-white border border-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[10px] font-medium">⚡ ${escapeHtml(e)}</span>`).join('')}
                        </div>
                      ` : ''}
                    </div>
                  </div>

                  <!-- Card Body: Borrow Evidence + Unlock & Return Key Checklist ONLY -->
                  <div class="p-4 md:p-5 space-y-4">
                    <!-- Borrow Authorizer Signature, Photo & Legacy Pending Actions -->
                    <div class="grid grid-cols-1 ${req.borrower_signature ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'} gap-2.5">
                      ${req.borrower_signature ? `
                        <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-2">
                          <div class="text-[11px] min-w-0">
                            <div class="text-slate-500 font-semibold">✍️ ลายมือชื่อผู้ยืม</div>
                            <div class="text-[10px] text-slate-400">ลงนามด้วยตนเอง</div>
                          </div>
                          <img src="${escapeHtml(req.borrower_signature)}" onclick="App.showSignatureModalByReqId('${escapeHtml(req.id)}', 'borrower')" class="h-8 w-16 object-contain bg-white rounded border border-slate-200 p-0.5 cursor-pointer hover:border-amber-400 shrink-0" title="คลิกเพื่อขยายลายเซ็น">
                        </div>
                      ` : ''}

                      <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-2">
                        <div class="text-[11px] min-w-0">
                          <div class="text-slate-500 font-semibold">✍️ ผู้อนุญาตจ่ายกุญแจ ${req.position ? `(${escapeHtml(req.position)})` : ''}</div>
                          <div class="text-slate-800 font-bold truncate">${escapeHtml(req.approver_name || req.name || 'รอลงนาม')}</div>
                          ${req.approved_at ? `<div class="text-[10px] text-slate-400">${new Date(req.approved_at).toLocaleString('th-TH')}</div>` : ''}
                        </div>
                        ${req.lender_signature ? `
                          <img src="${escapeHtml(req.lender_signature)}" onclick="App.showSignatureModalByReqId('${escapeHtml(req.id)}', 'lender')" class="h-8 w-16 object-contain bg-white rounded border border-slate-200 p-0.5 cursor-pointer hover:border-emerald-400 shrink-0" title="คลิกเพื่อขยายลายเซ็น">
                        ` : `<span class="text-[10px] text-slate-400 italic">${req.approval_status === 'PENDING' ? 'รอลงนาม' : '-'}</span>`}
                      </div>

                      ${req.isolation_photo_url ? `
                        <button type="button" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'borrow')" class="p-2 rounded-xl border border-amber-200 bg-amber-50/30 hover:border-amber-400 transition flex items-center gap-2.5 text-left">
                          <img src="${escapeHtml(req.isolation_photo_url)}" onerror="this.style.display='none'" class="w-10 h-10 object-cover rounded-lg border border-slate-200 shrink-0">
                          <div class="text-[11px] min-w-0">
                            <div class="font-bold text-amber-800 truncate">📷 รูปถ่ายตอนยืมอุปกรณ์</div>
                            <div class="text-[10px] text-slate-500">คลิกเพื่อดูรูปขนาดใหญ่</div>
                          </div>
                        </button>
                      ` : `
                        <div class="p-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/30 flex items-center justify-center text-[11px] text-slate-400 italic">
                          ไม่มีรูปถ่ายตอนยืมอุปกรณ์
                        </div>
                      `}
                    </div>

                    ${req.approver_comment ? `
                      <div class="text-[11px] px-3 py-1.5 rounded-lg ${req.approval_status === 'REJECTED' ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}">
                        หมายเหตุ: "${escapeHtml(req.approver_comment)}"
                      </div>
                    ` : ''}

                    ${admin && req.approval_status === 'PENDING' ? `
                      <div class="flex items-center gap-2">
                        <button type="button" onclick="App.openApprovalActionModal('${escapeHtml(req.id)}', 'APPROVE')" class="flex-1 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow transition">
                          ✓ อนุมัติเบิกกุญแจ
                        </button>
                        <button type="button" onclick="App.openApprovalActionModal('${escapeHtml(req.id)}', 'REJECT')" class="px-3.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition shrink-0">
                          ✕ ไม่อนุมัติ
                        </button>
                      </div>
                    ` : ''}

                    <!-- RETURN & UNLOCK KEY CHECKLIST (Only Checklist) -->
                    <div class="rounded-2xl border ${req.approval_status === 'APPROVED' ? 'border-sky-300 bg-sky-50/20' : req.approval_status === 'RETURNED' ? 'border-sky-200 bg-sky-50/15' : 'border-slate-200 bg-slate-50/50'} p-4 flex flex-col justify-between gap-3">
                      <div class="space-y-3">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                          <div class="flex items-center gap-2">
                            <span class="w-6 h-6 rounded-full ${req.approval_status === 'APPROVED' ? 'bg-sky-600 text-white' : req.approval_status === 'RETURNED' ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-600'} text-xs font-extrabold flex items-center justify-center shrink-0">✓</span>
                            <div>
                              <h3 class="font-bold text-slate-800 text-xs md:text-sm">🔄 เช็คลิสต์การปลดล็อกและคืนกุญแจ</h3>
                              <div class="text-[11px] text-slate-500">ตรวจสอบหลังเสร็จงานก่อนปลดล็อกและตรวจรับคืนกุญแจ</div>
                            </div>
                          </div>

                          <div class="flex items-center gap-1.5 flex-wrap shrink-0">
                            ${admin ? `
                              <button type="button" onclick="App.showManageChecklistModal()" class="text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-2 py-0.5 rounded-lg transition" title="แก้ไขหรือเพิ่มรายการเช็คลิสต์">
                                ⚙️ แก้ไขเช็คลิสต์
                              </button>
                            ` : ''}
                            ${req.approval_status === 'APPROVED' ? (admin ? `
                              <span id="cardChkProg_RETURN_${safeId}" class="${returnProg.isComplete ? 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200' : 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200'}">
                                ${returnProg.isComplete ? `✓ ตรวจครบ ${returnProg.checkedCount}/${returnProg.totalCount}` : `ตรวจแล้ว ${returnProg.checkedCount}/${returnProg.totalCount}`}
                              </span>
                              ${returnTemplate.length > 0 ? `
                                <button type="button" id="cardChkAll_RETURN_${safeId}" onclick="App.toggleAllChecklistItems('${escapeHtml(req.id)}', 'RETURN')" class="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-white border border-sky-200 px-2 py-0.5 rounded-lg transition">
                                  ${returnProg.isComplete ? 'ล้างทั้งหมด' : '✓ ติ๊กผ่านทั้งหมด'}
                                </button>
                              ` : ''}
                            ` : `
                              <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 shrink-0">🔐 กำลังใช้งาน / รอคืน</span>
                            `) : req.approval_status === 'RETURNED' ? `
                              <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200 shrink-0">✓ รับคืนกุญแจแล้ว</span>
                            ` : req.approval_status === 'REJECTED' ? `
                              <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 shrink-0">ไม่ได้เบิกจ่าย</span>
                            ` : `
                              <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 shrink-0">🔒 รออนุมัติเบิกก่อน</span>
                            `}
                          </div>
                        </div>

                        ${req.approval_status === 'APPROVED' ? (returnTemplate.length === 0 ? `
                          <div class="text-xs text-slate-400 italic text-center py-3 border border-dashed border-slate-200 rounded-xl bg-white">
                            ยังไม่มีรายการเช็คลิสต์ ${admin ? '— กด "⚙️ แก้ไขเช็คลิสต์" เพื่อเพิ่มรายการ' : ''}
                          </div>
                        ` : admin ? `
                          <div class="space-y-1.5">
                            ${returnTemplate.map((item, idx) => {
                              const checked = Boolean(returnDraft[item.id]);
                              return `
                                <label id="cardChkRow_RETURN_${safeId}_${item.id}" class="flex items-start gap-2.5 p-2.5 rounded-xl border ${checked ? 'bg-emerald-50/80 border-emerald-200' : 'bg-white border-slate-200'} hover:border-sky-300 cursor-pointer transition text-xs">
                                  <input
                                    type="checkbox"
                                    id="cardChk_RETURN_${safeId}_${item.id}"
                                    ${checked ? 'checked' : ''}
                                    onchange="App.toggleChecklistItem('${escapeHtml(req.id)}', 'RETURN', '${item.id}', this.checked)"
                                    class="w-4 h-4 mt-0.5 rounded text-sky-600 focus:ring-sky-500 shrink-0"
                                  >
                                  <span class="text-slate-700 leading-snug"><strong class="text-slate-500 mr-1">${idx + 1}.</strong>${escapeHtml(item.label)}</span>
                                </label>
                              `;
                            }).join('')}
                          </div>
                        ` : `
                          <div class="space-y-1.5">
                            ${returnTemplate.map((item, idx) => `
                              <div class="flex items-start gap-2 p-2 rounded-xl border border-dashed border-sky-200 bg-white/80 text-xs text-slate-600">
                                <span class="w-4 h-4 rounded border border-sky-300 shrink-0 mt-0.5"></span>
                                <span class="leading-snug">${idx + 1}. ${escapeHtml(item.label)}</span>
                              </div>
                            `).join('')}
                          </div>
                        `) : req.approval_status === 'RETURNED' ? `
                          ${this.renderCompletedChecklistRows(req.return_checklist, returnTemplate, 'ตรวจรับคืนกุญแจเรียบร้อยแล้ว')}
                        ` : `
                          <div class="space-y-1.5 opacity-60 select-none">
                            ${returnTemplate.map((item, idx) => `
                              <div class="flex items-start gap-2 p-2 rounded-xl border border-dashed border-slate-200 bg-white/70 text-xs text-slate-400">
                                <span class="w-4 h-4 rounded border border-slate-300 shrink-0 mt-0.5"></span>
                                <span class="leading-snug">${idx + 1}. ${escapeHtml(item.label)}</span>
                              </div>
                            `).join('')}
                          </div>
                        `}
                      </div>

                      <!-- Stage 2 Footer: Return Photo Upload / Return Receiver Signature / Return Action Button -->
                      <div class="pt-3 border-t border-slate-200/80 space-y-2.5">
                        ${req.approval_status === 'RETURNED' ? `
                          <div class="p-2.5 rounded-xl border border-sky-200 bg-white flex items-center justify-between gap-2">
                            <div class="text-[11px] min-w-0">
                              <div class="text-sky-700 font-semibold">🔄 ผู้ตรวจรับคืนกุญแจ</div>
                              <div class="text-slate-800 font-bold truncate">${escapeHtml(req.return_receiver_name || '-')}</div>
                              ${req.actual_return_time ? `<div class="text-[10px] text-slate-400">คืนเมื่อ: ${new Date(req.actual_return_time).toLocaleString('th-TH')}</div>` : ''}
                            </div>
                            ${req.return_signature ? `
                              <img src="${escapeHtml(req.return_signature)}" onclick="App.showSignatureModalByReqId('${escapeHtml(req.id)}', 'return')" class="h-8 w-16 object-contain bg-slate-50 rounded border border-slate-200 p-0.5 cursor-pointer hover:border-sky-400 shrink-0" title="คลิกเพื่อขยายลายเซ็น">
                            ` : `<span class="text-[10px] text-slate-400 italic">ไม่มีลายเซ็น</span>`}
                          </div>
                          ${req.return_photo_url ? `
                            <button type="button" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'return')" class="w-full p-2 rounded-xl border border-sky-200 bg-white hover:border-sky-400 transition flex items-center gap-2.5 text-left">
                              <img src="${escapeHtml(req.return_photo_url)}" onerror="this.style.display='none'" class="w-12 h-12 object-cover rounded-lg border border-slate-200 shrink-0">
                              <div class="text-xs min-w-0">
                                <div class="font-bold text-sky-800">📷 รูปถ่ายตอนคืนอุปกรณ์ (หลังทำเสร็จ)</div>
                                <div class="text-[10px] text-slate-500">คลิกเพื่อดูรูปขนาดใหญ่</div>
                              </div>
                            </button>
                          ` : ''}
                        ` : req.approval_status === 'APPROVED' ? (admin ? `
                          <!-- Inline Return Equipment Photo Attachment -->
                          <div class="p-2.5 rounded-xl border border-sky-200 bg-white space-y-2">
                            <div class="flex items-center justify-between gap-2 flex-wrap">
                              <span class="text-[11px] font-bold text-sky-900">📷 แนบรูปภาพคืนอุปกรณ์ตอนทำเสร็จ</span>
                              <label for="cardRetPhotoInput_${safeId}" class="cursor-pointer px-2.5 py-1 text-[11px] font-bold rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition shrink-0">
                                <span>ถ่ายภาพ / เลือกรูป</span>
                                <input id="cardRetPhotoInput_${safeId}" type="file" accept="image/*" class="sr-only" onchange="App.handleReturnPhotoSelected(event, '${escapeHtml(req.id)}')">
                              </label>
                            </div>
                            <div id="cardRetPhotoPreview_${safeId}" class="${this.returnPhotoDrafts[req.id] ? '' : 'hidden'} p-2 rounded-lg bg-sky-50/60 border border-sky-200 flex items-center justify-between gap-2">
                              <div class="flex items-center gap-2 min-w-0">
                                <img id="cardRetPhotoImg_${safeId}" src="${this.returnPhotoDrafts[req.id] ? escapeHtml(this.returnPhotoDrafts[req.id].base64) : ''}" alt="Return Preview" class="w-12 h-12 object-cover rounded-lg border border-sky-200 shrink-0">
                                <div class="text-[11px] min-w-0">
                                  <div id="cardRetPhotoName_${safeId}" class="font-bold text-slate-800 truncate">${this.returnPhotoDrafts[req.id] ? escapeHtml(this.returnPhotoDrafts[req.id].name) : ''}</div>
                                  <div id="cardRetPhotoSize_${safeId}" class="text-[10px] text-slate-500">${this.returnPhotoDrafts[req.id] ? `ขนาด ${escapeHtml(this.returnPhotoDrafts[req.id].sizeKb)} KB` : ''}</div>
                                </div>
                              </div>
                              <button type="button" onclick="App.clearReturnPhoto('${escapeHtml(req.id)}')" class="px-2 py-1 text-[10px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg shrink-0">
                                ลบรูป
                              </button>
                            </div>
                          </div>

                          <div class="text-[11px] text-slate-600 flex items-center justify-between gap-2 flex-wrap">
                            <span>🔑 ยืมตั้งแต่: <strong>${new Date(req.start_time).toLocaleString('th-TH')}</strong></span>
                            <span class="font-bold text-amber-700">⏱️ ยืมไปแล้ว ${escapeHtml(formatBorrowReturnDurationTh(req.start_time))}</span>
                          </div>
                          <button type="button" onclick="App.openApprovalActionModal('${escapeHtml(req.id)}', 'RETURN')" class="w-full px-4 py-2.5 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow transition flex items-center justify-center gap-1.5">
                            <span>🔄 ยืนยันเช็คลิสต์และรับคืนกุญแจ</span>
                            <span id="cardChkBtnCount_RETURN_${safeId}" class="font-mono text-[11px] opacity-90">(${returnProg.checkedCount}/${returnProg.totalCount})</span>
                          </button>
                        ` : `
                          <div class="text-[11px] text-slate-600 flex items-center justify-between gap-2 flex-wrap">
                            <span>🔑 ยืมตั้งแต่: <strong>${new Date(req.start_time).toLocaleString('th-TH')}</strong></span>
                            <span class="font-bold text-amber-700">⏱️ ยืมไปแล้ว ${escapeHtml(formatBorrowReturnDurationTh(req.start_time))}</span>
                          </div>
                          <div class="text-[11px] text-sky-700 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 text-center font-medium">
                            รอ Admin ตรวจเช็คลิสต์และรับคืนกุญแจเมื่อปฏิบัติงานเสร็จ
                          </div>
                        `) : `
                          <div class="text-[11px] text-slate-400 text-center py-1">
                            ${req.approval_status === 'PENDING' ? 'เช็คลิสต์การคืนกุญแจจะเปิดให้ตรวจเช็คหลังอนุมัติเบิกกุญแจแล้ว' : 'ไม่มีรายการรับคืนสำหรับคำขอที่ปฏิเสธ'}
                          </div>
                        `}
                      </div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  },

  setApprovalViewMode(mode) {
    this.activeApprovalViewMode = mode === 'TABLE' ? 'TABLE' : 'CHECKLIST';
    const container = document.getElementById('mainContent');
    if (container) this.renderApprovalsPage(container);
  },

  setApprovalFilter(filter) {
    this.activeFilter = filter;
    const container = document.getElementById('mainContent');
    if (container) this.renderApprovalsPage(container);
  },

  setApprovalAreaFilter(areaFilter) {
    this.activeApprovalAreaFilter = areaFilter || 'ALL';
    const container = document.getElementById('mainContent');
    if (container) this.renderApprovalsPage(container);
  },

  // --------------------------------------------------------------------------
  // 4. MANAGE ACCOUNT (Admin Only)
  // --------------------------------------------------------------------------
  renderManageAccount(container) {
    if (!this.isAdmin()) {
      this.navigateTo('dashboard');
      return;
    }

    container.innerHTML = `
      <div class="space-y-6">
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 class="text-lg md:text-xl font-bold text-slate-800">จัดการข้อมูลผู้ใช้งานและสิทธิ์ความปลอดภัย</h1>
            <p class="text-xs text-slate-500 mt-1">
              จัดเก็บข้อมูล ชื่อ, ตำแหน่ง, พื้นที่รับผิดชอบ และกำหนดสิทธิ์การใช้งานระบบ LOTOTO
            </p>
          </div>

          <button onclick="App.showAddUserModal()" class="px-4 py-2 text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 rounded-xl shadow transition flex items-center gap-1.5 self-start sm:self-auto">
            <span>+</span> เพิ่มผู้ใช้งานใหม่
          </button>
        </div>

        <!-- Managed Positions Panel (Add / Delete) -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-sm md:text-base font-bold text-slate-800">💼 จัดการรายการตำแหน่ง (Positions)</h2>
                <span id="accountPositionsCount" class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">${this.positions.length} ตำแหน่ง</span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">ตัวเลือกตำแหน่งสำหรับบัญชีผู้ใช้งานและแบบฟอร์มบันทึกการยืม LOTOTO (สามารถเพิ่ม แก้ไข หรือลบได้เอง)</p>
            </div>
            <form class="flex items-center gap-2 w-full sm:w-auto" onsubmit="App.handleAddPosition(event, 'accountNewPositionInput', 'accountAddPositionBtn')">
              <input
                type="text"
                id="accountNewPositionInput"
                required
                maxlength="100"
                placeholder="เพิ่มตำแหน่งใหม่..."
                class="flex-1 sm:w-56 px-3 py-1.5 text-xs md:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50/70 focus:bg-white"
              >
              <button type="submit" id="accountAddPositionBtn" class="px-3.5 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-sm transition shrink-0">
                + เพิ่ม
              </button>
            </form>
          </div>
          <div id="accountPositionsCardBody" class="pt-1">
            ${this.renderAccountPositionsChipsHtml()}
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs md:text-sm">
              <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200">
                <tr>
                  <th class="py-3 px-4">ชื่อ - นามสกุล</th>
                  <th class="py-3 px-4">ตำแหน่ง (Position)</th>
                  <th class="py-3 px-4">พื้นที่รับผิดชอบ (Area)</th>
                  <th class="py-3 px-4">สิทธิ์การใช้งาน (Role)</th>
                  <th class="py-3 px-4">เบอร์โทร / อีเมล</th>
                  <th class="py-3 px-4">สถานะ</th>
                  <th class="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${this.users.map(u => {
                  const roleBadge = {
                    'OPERATOR': 'bg-blue-100 text-blue-800 border-blue-200',
                    'ADMIN': 'bg-purple-100 text-purple-800 border-purple-200'
                  }[u.role] || 'bg-gray-100 text-gray-800 border-gray-200';
                  const roleText = u.role === 'ADMIN' ? 'ADMIN (ผู้อนุมัติ)' : 'OPERATOR';
                  const isActive = u.status === 'ACTIVE';
                  const isSelf = this.currentUser && u.id === this.currentUser.id;

                  return `
                    <tr class="hover:bg-slate-50/80 transition">
                      <td class="py-3 px-4">
                        <div class="font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                          <span>${escapeHtml(u.name)}</span>
                          ${isSelf ? '<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">คุณ</span>' : ''}
                        </div>
                        <div class="text-[11px] text-slate-400 font-mono">@${escapeHtml(u.username)}</div>
                      </td>
                      <td class="py-3 px-4 font-medium text-slate-700">${escapeHtml(u.position)}</td>
                      <td class="py-3 px-4 text-slate-600">${escapeHtml(u.responsible_area)}</td>
                      <td class="py-3 px-4">
                        <span class="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border ${roleBadge}">
                          ${roleText}
                        </span>
                      </td>
                      <td class="py-3 px-4 text-xs text-slate-500">
                        <div>📞 ${escapeHtml(u.phone || '-')}</div>
                        <div>✉️ ${escapeHtml(u.email || '-')}</div>
                      </td>
                      <td class="py-3 px-4">
                        <span class="inline-flex items-center gap-1 text-xs font-semibold ${isActive ? 'text-emerald-600' : 'text-rose-600'}">
                          <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}"></span>
                          ${escapeHtml(u.status || 'ACTIVE')}
                        </span>
                      </td>
                      <td class="py-3 px-4 text-right">
                        <div class="inline-flex items-center justify-end gap-1.5">
                          <button type="button" onclick="App.showEditUserModal('${escapeHtml(u.id)}')" class="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition">
                            แก้ไข
                          </button>
                          ${!isSelf ? `
                            <button type="button" onclick="App.openDeleteUserModal('${escapeHtml(u.id)}')" class="px-2.5 py-1 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg transition" title="ลบบัญชีผู้ใช้นี้">
                              🗑️ ลบ
                            </button>
                          ` : ''}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  // --------------------------------------------------------------------------
  // 5. INITIAL SETUP & LOGIN / REGISTER VIEWS
  // --------------------------------------------------------------------------
  renderConfigAlert() {
    if (!this.serverStatus || (this.serverStatus.databaseConnected && this.serverStatus.authConfigured && this.serverStatus.azureStorageConnected)) {
      return '';
    }
    const isFreeMode = this.serverStatus.storageMode === 'free';
    const missing = Array.isArray(this.serverStatus.missingConfig) ? this.serverStatus.missingConfig : [];
    const items = [];
    if (!this.serverStatus.databaseConnected) {
      items.push(isFreeMode ? 'พื้นที่จัดเก็บฐานข้อมูลบนเซิร์ฟเวอร์ยังไม่พร้อม' : 'การเชื่อมต่อ Azure SQL Database ยังไม่พร้อม');
    }
    if (!this.serverStatus.authConfigured) items.push('ยังไม่ได้ตั้งค่า JWT_SECRET');
    if (!this.serverStatus.azureStorageConnected) {
      items.push(isFreeMode ? 'พื้นที่จัดเก็บรูปภาพยังไม่พร้อม' : 'ยังไม่ได้ตั้งค่า Azure Blob Storage');
    }

    return `
      <div class="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 text-xs space-y-1.5">
        <div class="font-bold">⚠️ ${missing.length > 0 ? 'ระบบยังตั้งค่า Environment Variables ไม่ครบถ้วน' : 'ไม่สามารถเชื่อมต่อระบบจัดเก็บข้อมูลได้ชั่วคราว'}</div>
        <ul class="list-disc list-inside space-y-0.5">
          ${items.map(msg => `<li>${escapeHtml(msg)}</li>`).join('')}
        </ul>
        ${missing.length > 0 ? `
          <div class="text-[11px] font-mono text-amber-800 pt-1">Missing keys: ${escapeHtml(missing.join(', '))}</div>
        ` : ''}
      </div>
    `;
  },

  renderInitialSetupPage(container) {
    container.innerHTML = `
      <div class="w-full max-w-[460px] mx-auto space-y-4">
        ${this.renderConfigAlert()}
        <div class="auth-card">
          <div class="auth-top-bar"></div>
          <div class="px-7 py-8 sm:px-9 sm:py-9">
            <div class="text-center mb-6">
              <img src="./img/jde-peets-logo.png" alt="JDE Peet's" class="h-11 mx-auto object-contain mb-3" onerror="this.style.display='none'">
              <h1 class="text-2xl font-extrabold text-[#141414] tracking-tight">ตั้งค่าผู้ดูแลระบบคนแรก</h1>
              <p class="text-xs font-medium text-[#6B5A4E] mt-1">LOTOTO System • สร้างบัญชี Admin เริ่มต้น</p>
            </div>

            <form class="space-y-3.5" onsubmit="App.handleInitialSetup(event)">
              <div>
                <label class="block text-xs font-bold text-[#2C2420] mb-1.5">ชื่อ - นามสกุล <span class="text-[#9A3E24]">*</span></label>
                <div class="auth-input-wrap">
                  <span class="auth-input-icon">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"/></svg>
                  </span>
                  <input type="text" id="setupName" required placeholder="เช่น กิตติศักดิ์ พัฒนกิจ" class="auth-input">
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-bold text-[#2C2420] mb-1.5">ชื่อผู้ใช้ (Username) <span class="text-[#9A3E24]">*</span></label>
                  <div class="auth-input-wrap">
                    <span class="auth-input-icon">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"/></svg>
                    </span>
                    <input type="text" id="setupUsername" required minlength="3" pattern="[a-zA-Z0-9._-]+" placeholder="admin" class="auth-input">
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-bold text-[#2C2420] mb-1.5">รหัสผ่าน (6 ตัวขึ้นไป) <span class="text-[#9A3E24]">*</span></label>
                  <div class="auth-input-wrap">
                    <span class="auth-input-icon">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"/></svg>
                    </span>
                    <input type="password" id="setupPassword" required minlength="6" placeholder="••••••••" class="auth-input">
                  </div>
                </div>
              </div>
              <div>
                <label class="block text-xs font-bold text-[#2C2420] mb-1.5">ระดับ / ตำแหน่ง (Position) <span class="text-[#9A3E24]">*</span></label>
                <div class="auth-input-wrap">
                  <span class="auth-input-icon">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 00.75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 00-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0112 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 01-.673-.38m0 0A2.18 2.18 0 013 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 013.413-.387m7.5 0V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25v.894m7.5 0a48.667 48.667 0 00-7.5 0"/></svg>
                  </span>
                  <input type="text" id="setupPosition" required value="เจ้าหน้าที่ความปลอดภัย SHE" placeholder="เจ้าหน้าที่ความปลอดภัย SHE" class="auth-input font-semibold text-[#2C2420]">
                </div>
              </div>
              <div>
                <label class="block text-xs font-bold text-[#2C2420] mb-1.5">พื้นที่รับผิดชอบ (Area) <span class="text-[#9A3E24]">*</span></label>
                <div class="auth-input-wrap">
                  <span class="auth-input-icon">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15"/></svg>
                  </span>
                  <input type="text" id="setupArea" required placeholder="เช่น โรงงานทั้งหมด, PD1 Pack" class="auth-input">
                </div>
              </div>
              <button type="submit" class="auth-btn-primary mt-2">
                สร้างบัญชี Admin และเข้าสู่ระบบ
              </button>
            </form>
          </div>
        </div>
      </div>
    `;
  },

  renderAuthPage(container) {
    const userIconSvg = '<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"/></svg>';
    const lockIconSvg = '<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"/></svg>';
    const briefcaseIconSvg = '<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 00.75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 00-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0112 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 01-.673-.38m0 0A2.18 2.18 0 013 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 013.413-.387m7.5 0V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25v.894m7.5 0a48.667 48.667 0 00-7.5 0"/></svg>';
    const eyeIconSvg = '<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>';
    const chevronDownSvg = '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/></svg>';

    container.innerHTML = `
      <div class="w-full max-w-[460px] mx-auto space-y-4">
        ${this.renderConfigAlert()}

        <div class="auth-card">
          <div class="auth-top-bar"></div>

          <!-- LOGIN VIEW -->
          <div id="loginView" class="px-7 py-8 sm:px-10 sm:py-10">
            <div class="text-center mb-8">
              <img src="./img/jde-peets-logo.png" alt="JDE Peet's" class="h-12 mx-auto object-contain mb-4" onerror="this.style.display='none'">
              <h1 class="text-2xl font-extrabold text-[#111111] tracking-tight">LOTOTO System</h1>
              <p class="text-xs font-semibold text-[#5C4E44] mt-1">ระบบบริหารความปลอดภัยการตัดแยกพลังงาน</p>
            </div>

            <form id="loginForm" class="space-y-5" onsubmit="App.handleLogin(event)">
              <div>
                <label for="loginUsername" class="block text-xs font-bold text-[#1E293B] mb-2">ชื่อผู้ใช้งาน (Username)</label>
                <div class="auth-input-wrap">
                  <span class="auth-input-icon">${userIconSvg}</span>
                  <input
                    type="text"
                    id="loginUsername"
                    required
                    autocomplete="username"
                    placeholder="กรอกชื่อผู้ใช้งาน (ตัวพิมพ์เล็ก/ใหญ่ได้)"
                    class="auth-input"
                  >
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between mb-2">
                  <label for="loginPassword" class="block text-xs font-bold text-[#1E293B]">รหัสผ่าน (Password)</label>
                  <button type="button" onclick="App.showForgotPasswordHint()" class="text-xs font-bold text-[#9A3E24] hover:text-[#7B2E18] hover:underline">
                    ลืมรหัสผ่าน?
                  </button>
                </div>
                <div class="auth-input-wrap">
                  <span class="auth-input-icon">${lockIconSvg}</span>
                  <input
                    type="password"
                    id="loginPassword"
                    required
                    autocomplete="current-password"
                    placeholder="กรอกรหัสผ่าน"
                    class="auth-input auth-input-pwd"
                  >
                  <button
                    type="button"
                    id="loginPwdEye"
                    onclick="App.togglePasswordVisibility('loginPassword', 'loginPwdEye')"
                    class="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#7C8898] hover:text-[#9A3E24] transition"
                    title="แสดง/ซ่อนรหัสผ่าน"
                  >
                    ${eyeIconSvg}
                  </button>
                </div>
              </div>

              <button type="submit" id="loginSubmitBtn" class="auth-btn-primary mt-1">
                เข้าสู่ระบบ
              </button>
            </form>

            ${this.allowSelfRegister ? `
              <div class="text-center text-xs text-[#6B5A4E] mt-7 pt-1">
                <span>ยังไม่มีบัญชีผู้ใช้งาน?</span>
                <button type="button" onclick="App.toggleAuthTab('register')" class="font-bold text-[#9A3E24] hover:text-[#7B2E18] hover:underline ml-1">
                  สมัครสมาชิกใหม่
                </button>
              </div>
            ` : ''}
          </div>

          <!-- REGISTER VIEW -->
          ${this.allowSelfRegister ? `
            <div id="registerView" class="hidden px-7 py-8 sm:px-10 sm:py-9">
              <div class="text-center mb-6">
                <h1 class="text-2xl font-extrabold text-[#1E1E1E] tracking-tight">สมัครสมาชิก LOTOTO System</h1>
                <p class="text-xs font-medium text-[#7A6B5D] mt-1">ระบบบริหารความปลอดภัยการตัดแยกพลังงาน</p>
              </div>

              <form id="registerForm" class="space-y-4" onsubmit="App.handleRegister(event)">
                <div>
                  <label for="regUsername" class="block text-xs font-bold text-[#1E293B] mb-1.5">ชื่อผู้ใช้งาน (Username) <span class="text-[#9A3E24]">*</span></label>
                  <div class="auth-input-wrap">
                    <span class="auth-input-icon">${userIconSvg}</span>
                    <input
                      type="text"
                      id="regUsername"
                      required
                      minlength="3"
                      pattern="[a-zA-Z0-9._-]+"
                      autocomplete="username"
                      placeholder="เช่น user01, somchai"
                      class="auth-input bg-[#F8FAFC] border-[#E2E8F0]"
                    >
                  </div>
                </div>

                <div>
                  <label for="regName" class="block text-xs font-bold text-[#1E293B] mb-1.5">ชื่อ-นามสกุลจริง (Full Name) <span class="text-[#9A3E24]">*</span></label>
                  <div class="auth-input-wrap">
                    <span class="auth-input-icon">${userIconSvg}</span>
                    <input
                      type="text"
                      id="regName"
                      required
                      autocomplete="name"
                      placeholder="เช่น นายสมชาย ใจดี"
                      class="auth-input bg-[#F8FAFC] border-[#E2E8F0]"
                    >
                  </div>
                </div>

                <div>
                  <label for="regPosition" class="block text-xs font-bold text-[#1E293B] mb-1.5">ระดับ / ตำแหน่ง (Position) <span class="text-[#9A3E24]">*</span></label>
                  <div class="auth-input-wrap">
                    <span class="auth-input-icon">${briefcaseIconSvg}</span>
                    ${this.positions.length > 0 ? `
                      <select id="regPosition" required class="auth-input auth-select">
                        ${this.buildPositionOptionsHtml('', '-- เลือกระดับ / ตำแหน่ง --', false)}
                      </select>
                      <span class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#475569]">
                        ${chevronDownSvg}
                      </span>
                    ` : `
                      <input
                        type="text"
                        id="regPosition"
                        required
                        placeholder="เช่น ช่างซ่อมบำรุง, พนักงานคุมเครื่อง"
                        class="auth-input bg-[#F8FAFC] border-[#E2E8F0]"
                      >
                    `}
                  </div>
                </div>

                <div>
                  <label for="regPassword" class="block text-xs font-bold text-[#1E293B] mb-1.5">รหัสผ่าน (Password) <span class="text-[#9A3E24]">*</span></label>
                  <div class="auth-input-wrap">
                    <span class="auth-input-icon">${lockIconSvg}</span>
                    <input
                      type="password"
                      id="regPassword"
                      required
                      minlength="6"
                      autocomplete="new-password"
                      placeholder="กำหนดรหัสผ่าน (อย่างน้อย 6 ตัวอักษร)"
                      class="auth-input auth-input-pwd bg-[#F8FAFC] border-[#E2E8F0]"
                    >
                    <button
                      type="button"
                      id="regPwdEye"
                      onclick="App.togglePasswordVisibility('regPassword', 'regPwdEye')"
                      class="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#7C8898] hover:text-[#9A3E24] transition"
                      title="แสดง/ซ่อนรหัสผ่าน"
                    >
                      ${eyeIconSvg}
                    </button>
                  </div>
                </div>

                <div>
                  <label for="regConfirmPassword" class="block text-xs font-bold text-[#1E293B] mb-1.5">ยืนยันรหัสผ่าน (Confirm Password) <span class="text-[#9A3E24]">*</span></label>
                  <div class="auth-input-wrap">
                    <span class="auth-input-icon">${lockIconSvg}</span>
                    <input
                      type="password"
                      id="regConfirmPassword"
                      required
                      minlength="6"
                      autocomplete="new-password"
                      placeholder="กรอกรหัสผ่านอีกครั้ง"
                      class="auth-input auth-input-pwd bg-[#F8FAFC] border-[#E2E8F0]"
                    >
                    <button
                      type="button"
                      id="regConfirmPwdEye"
                      onclick="App.togglePasswordVisibility('regConfirmPassword', 'regConfirmPwdEye')"
                      class="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#7C8898] hover:text-[#9A3E24] transition"
                      title="แสดง/ซ่อนรหัสผ่าน"
                    >
                      ${eyeIconSvg}
                    </button>
                  </div>
                </div>

                <button type="submit" id="registerSubmitBtn" class="auth-btn-primary mt-2">
                  ลงทะเบียนสมัครสมาชิก
                </button>
              </form>

              <div class="text-center mt-6">
                <button type="button" onclick="App.toggleAuthTab('login')" class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C4E44] hover:text-[#9A3E24] transition">
                  <span>&larr;</span>
                  <span>กลับสู่หน้าเข้าสู่ระบบ</span>
                </button>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  },

  toggleAuthTab(tab) {
    const loginView = document.getElementById('loginView');
    const registerView = document.getElementById('registerView');
    if (!loginView || !registerView) return;

    if (tab === 'login') {
      loginView.classList.remove('hidden');
      registerView.classList.add('hidden');
      setTimeout(() => document.getElementById('loginUsername')?.focus(), 30);
    } else {
      loginView.classList.add('hidden');
      registerView.classList.remove('hidden');
      setTimeout(() => document.getElementById('regUsername')?.focus(), 30);
    }
  },

  togglePasswordVisibility(inputId, btnId) {
    const input = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    if (!input) return;
    const willShow = input.type === 'password';
    input.type = willShow ? 'text' : 'password';
    if (btn) {
      btn.innerHTML = willShow
        ? '<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"/></svg>'
        : '<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>';
    }
  },

  showForgotPasswordHint() {
    this.showToast('หากลืมรหัสผ่าน กรุณาติดต่อผู้ดูแลระบบ (Admin) เพื่อตั้งค่ารหัสผ่านใหม่ให้คุณในเมนูจัดการบัญชี', 'info');
  },

  async handleInitialSetup(e) {
    e.preventDefault();
    const res = await window.ApiClient.setupInitialAdmin({
      name: document.getElementById('setupName').value,
      username: document.getElementById('setupUsername').value,
      password: document.getElementById('setupPassword').value,
      position: document.getElementById('setupPosition').value,
      responsible_area: document.getElementById('setupArea').value
    });

    if (res.success) {
      this.currentUser = res.user;
      await this.loadBootstrapData();
      this.renderHeader();
      this.showToast('ตั้งค่าผู้ดูแลระบบเริ่มต้นสำเร็จ!', 'success');
      this.navigateTo('dashboard');
    } else {
      this.showToast(res.message || 'ไม่สามารถสร้างบัญชีเริ่มต้นได้', 'info');
    }
  },

  async handleLogin(e) {
    e.preventDefault();
    const btn = document.getElementById('loginSubmitBtn');
    if (btn) btn.disabled = true;

    try {
      const u = document.getElementById('loginUsername').value;
      const p = document.getElementById('loginPassword').value;

      const res = await window.ApiClient.login(u, p);
      if (res.success) {
        this.currentUser = res.user;
        await this.loadBootstrapData();
        this.renderHeader();
        this.showToast(`ยินดีต้อนรับ ${res.user.name}`, 'success');
        this.navigateTo('dashboard');
      } else {
        this.showToast(res.message || 'เข้าสู่ระบบไม่สำเร็จ', 'info');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async handleRegister(e) {
    e.preventDefault();
    const password = document.getElementById('regPassword')?.value || '';
    const confirmPassword = document.getElementById('regConfirmPassword')?.value || '';
    if (password.length < 6) {
      this.showToast('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร', 'info');
      document.getElementById('regPassword')?.focus();
      return;
    }
    if (password !== confirmPassword) {
      this.showToast('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง', 'info');
      document.getElementById('regConfirmPassword')?.focus();
      return;
    }

    const btn = document.getElementById('registerSubmitBtn');
    if (btn) btn.disabled = true;

    try {
      const res = await window.ApiClient.register({
        name: document.getElementById('regName').value,
        username: document.getElementById('regUsername').value,
        password,
        position: document.getElementById('regPosition').value
      });

      if (res.success) {
        this.currentUser = res.user;
        await this.loadBootstrapData();
        this.renderHeader();
        this.showToast('ลงทะเบียนและเข้าสู่ระบบสำเร็จ!', 'success');
        this.navigateTo('dashboard');
      } else {
        this.showToast(res.message || 'ลงทะเบียนไม่สำเร็จ', 'info');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  // --------------------------------------------------------------------------
  // MODALS & ACTIONS
  // --------------------------------------------------------------------------
  openApprovalActionModal(requestId, action) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้น', 'info');
      return;
    }
    const req = this.requests.find(r => r.id === requestId);
    if (!req) return;

    document.getElementById('actionModal')?.remove();
    const modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modalBackdrop.id = 'actionModal';

    const actionTextTh = {
      'APPROVE': {
        title: '🔑 ยืนยันเช็คลิสต์และอนุมัติการยืมกุญแจ LOTOTO',
        btn: '✓ ยืนยันอนุมัติจ่ายกุญแจ',
        color: 'bg-emerald-600 hover:bg-emerald-500 text-white',
        signLabel: '✍️ ลายมือชื่อผู้อนุมัติจ่ายกุญแจ *',
        phase: 'BORROW',
        checklistTitle: 'เช็คลิสต์ก่อนอนุมัติยืมกุญแจนำไปล็อก (ต้องติ๊กครบทุกรายการ)'
      },
      'REJECT': {
        title: '❌ ปฏิเสธ / ส่งกลับคำขอยืมกุญแจ LOTOTO',
        btn: 'ยืนยันการปฏิเสธ',
        color: 'bg-rose-600 hover:bg-rose-500 text-white',
        signLabel: '✍️ ลายมือชื่อผู้อนุญาต (ไม่บังคับ)',
        phase: 'BORROW',
        checklistTitle: null
      },
      'RETURN': {
        title: '🔄 ยืนยันเช็คลิสต์การปลดล็อกและรับคืนกุญแจ LOTOTO',
        btn: '🔄 ยืนยันรับคืนกุญแจและปลดล็อก',
        color: 'bg-sky-600 hover:bg-sky-500 text-white',
        signLabel: '✍️ ลายมือชื่อผู้ตรวจรับคืนกุญแจ *',
        phase: 'RETURN',
        checklistTitle: 'เช็คลิสต์ก่อนปลดล็อกและตรวจรับคืนกุญแจ (ต้องติ๊กครบทุกรายการ)'
      }
    }[action];

    const phase = actionTextTh.phase;
    const safeId = groupToSlug(req.id);
    const template = this.getChecklistTemplate(phase);
    const needsChecklist = action === 'RETURN' && template.length > 0;
    const draft = this.getChecklistDraft(req.id, phase);
    const prog = this.getChecklistProgress(req.id, phase);

    modalBackdrop.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-2xl w-full shadow-2xl modal-content-animated space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">${actionTextTh.title}</h3>
          <button onclick="document.getElementById('actionModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <div>เลขที่คำขอ: <strong class="font-mono text-slate-800">${escapeHtml(req.request_number)}</strong></div>
          <div>รหัสกุญแจ LOTOTO: <strong class="font-mono text-amber-800">${escapeHtml(req.lototo_code)}</strong> (${escapeHtml(req.equipment_name)})</div>
          <div>ผู้ขอยืม: <strong>${escapeHtml(req.name)}</strong> (${escapeHtml(req.position)})</div>
          <div>เครื่องจักร: <strong>${escapeHtml(req.target_machine_tag)}</strong>${req.machine_position ? ` <span class="text-slate-500">(${escapeHtml(req.machine_position)})</span>` : ''}</div>
          <div>เวลายืมกุญแจ: <strong class="text-slate-800">${new Date(req.start_time).toLocaleString('th-TH')}</strong></div>
          ${req.work_area_label ? `<div>พื้นที่การทำงาน: <strong class="text-amber-800">${escapeHtml(req.work_area_label)}</strong></div>` : ''}
          ${req.accessories ? `<div class="sm:col-span-2">อุปกรณ์เสริม: <strong class="text-violet-800">🏷️ ${escapeHtml(req.accessories)}</strong></div>` : ''}
        </div>

        ${action === 'RETURN' ? `
          <div class="p-3.5 rounded-xl border border-sky-200 bg-sky-50/40 space-y-2.5">
            <div class="text-xs font-bold text-sky-900">⏱️ คำนวณเวลาการยืมและนำกุญแจมาคืน</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">วันและเวลาที่นำกุญแจมาคืน <span class="text-red-500">*</span></label>
                <input
                  type="datetime-local"
                  id="modalReturnTimeInput"
                  required
                  value="${toLocalDateTimeInputValue(new Date())}"
                  onchange="App.updateReturnDurationPreview('${escapeHtml(req.id)}')"
                  oninput="App.updateReturnDurationPreview('${escapeHtml(req.id)}')"
                  class="w-full px-3 py-2 text-xs md:text-sm rounded-xl border border-sky-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
              </div>
              <div class="bg-white p-2.5 rounded-xl border border-sky-200 text-xs space-y-1">
                <div class="text-[11px] text-slate-500">🔑 ยืมเมื่อ: <strong class="text-slate-800">${new Date(req.start_time).toLocaleString('th-TH')}</strong></div>
                <div class="text-[11px] text-slate-500">ระยะเวลาที่เอาไป–เอามาคืน:</div>
                <div id="modalReturnDurationDisplay" class="text-sm font-extrabold text-sky-700">${escapeHtml(formatBorrowReturnDurationTh(req.start_time, new Date()))}</div>
              </div>
            </div>
          </div>

          <div class="p-3.5 rounded-xl border border-sky-200 bg-sky-50/30 space-y-2">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div class="text-xs font-bold text-sky-900">📷 แนบรูปภาพคืนอุปกรณ์ตอนทำเสร็จ</div>
                <div class="text-[11px] text-slate-500">ถ่ายภาพหรืออัปโหลดรูปอุปกรณ์และจุดที่ปลดล็อกเรียบร้อยแล้ว (ไม่บังคับ, ขนาดไม่เกิน 10 MB)</div>
              </div>
              <label for="modalRetPhotoInput_${safeId}" class="cursor-pointer px-3 py-1.5 text-xs font-bold rounded-xl bg-white hover:bg-sky-100 text-sky-700 border border-sky-300 shadow-sm transition shrink-0">
                <span>📷 ถ่ายภาพ / เลือกรูป</span>
                <input id="modalRetPhotoInput_${safeId}" type="file" accept="image/*" class="sr-only" onchange="App.handleReturnPhotoSelected(event, '${escapeHtml(req.id)}')">
              </label>
            </div>
            <div id="modalRetPhotoPreview_${safeId}" class="${this.returnPhotoDrafts[req.id] ? '' : 'hidden'} p-2.5 rounded-xl bg-white border border-sky-200 flex items-center justify-between gap-2">
              <div class="flex items-center gap-3 min-w-0">
                <img id="modalRetPhotoImg_${safeId}" src="${this.returnPhotoDrafts[req.id] ? escapeHtml(this.returnPhotoDrafts[req.id].base64) : ''}" alt="Return Equipment Preview" class="w-14 h-14 object-cover rounded-lg border border-sky-200 shrink-0">
                <div class="text-xs min-w-0">
                  <div id="modalRetPhotoName_${safeId}" class="font-bold text-slate-800 truncate">${this.returnPhotoDrafts[req.id] ? escapeHtml(this.returnPhotoDrafts[req.id].name) : ''}</div>
                  <div id="modalRetPhotoSize_${safeId}" class="text-[11px] text-slate-500">${this.returnPhotoDrafts[req.id] ? `ขนาด ${escapeHtml(this.returnPhotoDrafts[req.id].sizeKb)} KB` : ''}</div>
                </div>
              </div>
              <button type="button" onclick="App.clearReturnPhoto('${escapeHtml(req.id)}')" class="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg shrink-0">
                ลบรูป
              </button>
            </div>
          </div>
        ` : ''}

        ${needsChecklist ? `
          <div class="p-3.5 rounded-xl border ${action === 'APPROVE' ? 'border-amber-200 bg-amber-50/30' : 'border-sky-200 bg-sky-50/30'} space-y-2.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="text-xs font-bold text-slate-800">📋 ${actionTextTh.checklistTitle} <span class="text-red-500">*</span></div>
              <div class="flex items-center gap-1.5">
                <span id="modalChkProg_${phase}_${safeId}" class="${prog.isComplete ? 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200' : 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200'}">
                  ${prog.isComplete ? `✓ ตรวจครบ ${prog.checkedCount}/${prog.totalCount} รายการ` : `ตรวจเช็คแล้ว ${prog.checkedCount}/${prog.totalCount} รายการ`}
                </span>
                <button type="button" id="modalChkAll_${phase}_${safeId}" onclick="App.toggleAllChecklistItems('${escapeHtml(req.id)}', '${phase}')" class="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 transition">
                  ${prog.isComplete ? 'ล้างทั้งหมด' : '✓ ติ๊กผ่านทั้งหมด'}
                </button>
              </div>
            </div>

            <div class="space-y-1.5">
              ${template.map((item, idx) => {
                const checked = Boolean(draft[item.id]);
                return `
                  <label id="modalChkRow_${phase}_${safeId}_${item.id}" class="flex items-start gap-2.5 p-2.5 rounded-xl border ${checked ? 'bg-emerald-50/80 border-emerald-200' : 'bg-white border-slate-200'} cursor-pointer transition text-xs">
                    <input
                      type="checkbox"
                      id="modalChk_${phase}_${safeId}_${item.id}"
                      ${checked ? 'checked' : ''}
                      onchange="App.toggleChecklistItem('${escapeHtml(req.id)}', '${phase}', '${item.id}', this.checked)"
                      class="w-4 h-4 mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 shrink-0"
                    >
                    <span class="text-slate-700 leading-snug"><strong class="text-slate-500 mr-1">${idx + 1}.</strong>${escapeHtml(item.label)}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">
            ${action === 'REJECT' ? 'ระบุเหตุผลในการปฏิเสธ *' : 'ข้อคิดเห็น / หมายเหตุการยืม–คืนกุญแจ (ไม่บังคับ)'}
          </label>
          <textarea id="modalCommentInput" rows="2" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="${action === 'APPROVE' ? 'เช่น ตรวจสอบแม่กุญแจและจุดตัดแยกเรียบร้อย จ่ายกุญแจให้ผู้ขอยืมแล้ว' : action === 'RETURN' ? 'เช่น ตรวจรับแม่กุญแจและลูกกุญแจครบถ้วน ปลดล็อกและทดสอบระบบปลอดภัยแล้ว' : 'ระบุเหตุผลที่ไม่อนุมัติ...'}"></textarea>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div class="p-3 rounded-xl border border-amber-200 bg-amber-50/30 space-y-2 flex flex-col justify-between">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold text-slate-700">✍️ ลายมือชื่อผู้ขอยืม</span>
              <span class="text-[10px] ${req.borrower_signature ? 'text-emerald-600 font-semibold' : 'text-slate-400'}">${req.borrower_signature ? '✓ ลงนามแล้ว' : 'ไม่มีลายเซ็น'}</span>
            </div>
            <div class="text-[11px] text-slate-500">ผู้ขอยืม: <strong class="text-slate-700">${escapeHtml(req.name)}</strong></div>
            ${req.borrower_signature ? `
              <img src="${escapeHtml(req.borrower_signature)}" alt="Borrower Signature" class="h-32 w-full object-contain bg-white rounded-xl border border-slate-200 p-1">
            ` : `<div class="h-32 flex items-center justify-center text-xs text-slate-400 italic bg-white rounded-xl border border-dashed border-slate-200">ไม่มีลายเซ็นผู้ขอยืม</div>`}
          </div>

          <div class="p-3 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-2">
            <div class="flex items-center justify-between gap-1">
              <label class="text-xs font-bold text-slate-700">${actionTextTh.signLabel}</label>
              <div class="flex items-center gap-1.5">
                <span id="lenderSignStatus" class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">ยังไม่ได้เซ็น</span>
                <button type="button" onclick="SignaturePadManager.clear('lenderSignatureCanvas')" class="px-2 py-0.5 text-[10px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition">
                  ล้าง
                </button>
              </div>
            </div>
            <div class="text-[11px] text-slate-500">ผู้ดำเนินการ: <strong class="text-slate-700">${escapeHtml(this.currentUser.name)}</strong></div>
            <canvas id="lenderSignatureCanvas" width="600" height="170" style="touch-action: none;" class="w-full h-32 bg-white rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-400 cursor-crosshair transition"></canvas>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button onclick="document.getElementById('actionModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button id="confirmActionBtn" onclick="App.confirmRequestAction('${escapeHtml(req.id)}', '${action}')" class="px-4 py-2 text-xs font-bold rounded-xl shadow ${actionTextTh.color}">
            ${actionTextTh.btn}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modalBackdrop);
    SignaturePadManager.init('lenderSignatureCanvas', 'lenderSignStatus');
  },

  updateReturnDurationPreview(requestId) {
    const req = this.requests.find(r => r.id === requestId);
    const input = document.getElementById('modalReturnTimeInput');
    const display = document.getElementById('modalReturnDurationDisplay');
    if (!req || !input || !display || !input.value) return;
    const retDate = new Date(input.value);
    const startDate = new Date(req.start_time);
    if (Number.isNaN(retDate.getTime())) return;
    if (retDate.getTime() < startDate.getTime()) {
      display.className = 'text-xs font-bold text-rose-600';
      display.innerText = '⚠️ เวลาคืนต้องไม่น้อยกว่าเวลายืม';
    } else {
      display.className = 'text-sm font-extrabold text-sky-700';
      display.innerText = formatBorrowReturnDurationTh(req.start_time, retDate);
    }
  },

  async confirmRequestAction(requestId, action) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้น', 'info');
      return;
    }
    const commentInput = document.getElementById('modalCommentInput');
    const comment = commentInput ? commentInput.value.trim() : '';

    const phase = action === 'RETURN' ? 'RETURN' : 'BORROW';
    let checklistPayload = null;
    let returnTimeIso = null;

    if (action === 'RETURN') {
      const req = this.requests.find(r => r.id === requestId);
      const returnInput = document.getElementById('modalReturnTimeInput');
      if (returnInput && returnInput.value) {
        const retDate = new Date(returnInput.value);
        if (Number.isNaN(retDate.getTime())) {
          this.showToast('รูปแบบวันและเวลาที่คืนกุญแจไม่ถูกต้อง', 'info');
          return;
        }
        if (req && retDate.getTime() < new Date(req.start_time).getTime()) {
          this.showToast('วันและเวลาที่คืนกุญแจต้องไม่น้อยกว่าวันและเวลาที่ทำการยืม', 'info');
          return;
        }
        returnTimeIso = retDate.toISOString();
      }
    }

    if (action === 'RETURN') {
      const prog = this.getChecklistProgress(requestId, 'RETURN');
      if (prog.totalCount > 0 && !prog.isComplete) {
        this.showToast(
          `กรุณาติ๊กเช็คลิสต์การคืนกุญแจให้ครบทั้ง ${prog.totalCount} รายการก่อนรับคืน (${prog.checkedCount}/${prog.totalCount})`,
          'info'
        );
        return;
      }
      if (prog.totalCount > 0) {
        checklistPayload = this.buildChecklistPayload(requestId, 'RETURN');
      }
    } else if (action === 'REJECT') {
      if (!comment) {
        this.showToast('กรุณาระบุเหตุผลในการปฏิเสธคำขอ', 'info');
        return;
      }
    }

    if ((action === 'APPROVE' || action === 'RETURN') && !SignaturePadManager.hasSignature('lenderSignatureCanvas')) {
      this.showToast('กรุณาลงลายมือชื่อก่อนยืนยัน', 'info');
      return;
    }

    const signatureData = SignaturePadManager.getDataUrl('lenderSignatureCanvas');
    const returnPhoto = action === 'RETURN' ? (this.returnPhotoDrafts[requestId] || null) : null;
    const actionBtn = document.getElementById('confirmActionBtn');
    if (actionBtn) actionBtn.disabled = true;

    try {
      const res = await window.ApiClient.executeRequestAction(requestId, action, comment, signatureData, checklistPayload, returnTimeIso, returnPhoto);
      if (res.success) {
        document.getElementById('actionModal')?.remove();
        if (this.checklistDrafts[requestId]) {
          delete this.checklistDrafts[requestId][phase];
        }
        if (action === 'RETURN') {
          delete this.returnPhotoDrafts[requestId];
        }
        this.showToast(res.message, 'success');
        if (res.request) {
          this.upsertRequestLocal(res.request);
        }
        delete this.requestHistoryCache[requestId];
        if (Array.isArray(res.updatedEquipment)) {
          this.mergeEquipmentUpdates(res.updatedEquipment);
        }
        this.applyMutationStorageStats(res.storageStats);
        this.saveLocalCache();
        this.renderApprovalsPage(document.getElementById('mainContent'));
      } else {
        this.showToast(res.message || 'ดำเนินการไม่สำเร็จ', 'info');
      }
    } finally {
      if (actionBtn) actionBtn.disabled = false;
    }
  },

  showSignatureModalByReqId(reqId, kind) {
    const req = this.requests.find(r => r.id === reqId);
    if (!req) return;
    let imgSrc = req.lender_signature;
    let title = 'ลายมือชื่อผู้อนุมัติจ่ายกุญแจ (หัวหน้างาน / เจ้าของพื้นที่)';
    let signerName = req.approver_name || '-';

    if (kind === 'borrower') {
      imgSrc = req.borrower_signature;
      title = 'ลายมือชื่อผู้ยืมกุญแจ';
      signerName = 'ผู้ยืม (ลงนามด้วยตนเอง)';
    } else if (kind === 'return') {
      imgSrc = req.return_signature;
      title = 'ลายมือชื่อผู้ตรวจรับคืนกุญแจ';
      signerName = req.return_receiver_name || '-';
    }
    if (!imgSrc) return;

    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'signatureModal';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-sm">${escapeHtml(title)}</h3>
            <div class="text-xs text-slate-500">ผู้ลงนาม: <strong class="text-slate-700">${escapeHtml(signerName)}</strong></div>
          </div>
          <button onclick="document.getElementById('signatureModal').remove()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-center">
          <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" class="max-h-48 w-full object-contain bg-white rounded-lg border border-slate-200 p-2">
        </div>
        <div class="flex justify-end">
          <button onclick="document.getElementById('signatureModal').remove()" class="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl">ปิด</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  showPhotoModalByReqId(reqId, kind = 'borrow') {
    const req = this.requests.find(r => r.id === reqId);
    if (!req) return;

    const isReturn = kind === 'return';
    const photoUrl = isReturn ? req.return_photo_url : req.isolation_photo_url;
    const blobName = isReturn ? req.return_azure_blob_blobname : req.azure_blob_blobname;
    const containerName = isReturn ? req.return_azure_blob_container : req.azure_blob_container;
    const modalTitle = isReturn ? 'รูปถ่ายตอนคืนอุปกรณ์ (หลังทำเสร็จ)' : 'รูปถ่ายตอนยืมอุปกรณ์';
    if (!photoUrl) return;

    document.getElementById('photoModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'photoModal';

    const isLocalStorage = containerName === 'local-persistent-uploads' || (this.serverStatus && this.serverStatus.storageMode === 'free');
    const containerLabel = isLocalStorage
      ? 'Service: Microsoft Azure App Service F1 Persistent Storage (/home)'
      : containerName
        ? `Service: Microsoft Azure Blob Storage Container "${escapeHtml(containerName)}"`
        : 'Service: Microsoft Azure Blob Storage';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-5 max-w-lg w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-sm">${escapeHtml(modalTitle)}</h3>
            <span class="text-[11px] font-mono text-slate-400">${escapeHtml(req.lototo_code)}</span>
          </div>
          <button onclick="document.getElementById('photoModal').remove()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>

        <div class="rounded-xl overflow-hidden bg-slate-100 border border-slate-200 max-h-80 flex items-center justify-center min-h-[160px]">
          <img src="${escapeHtml(photoUrl)}" onerror="this.outerHTML='<div class=\\'p-6 text-xs text-slate-500 text-center\\'>ไม่สามารถโหลดรูปภาพได้</div>'" class="max-h-80 w-full object-contain">
        </div>

        <div class="bg-blue-50 p-3 rounded-xl border border-blue-200 text-xs text-blue-900 space-y-1">
          <div class="font-bold flex items-center gap-1.5">
            <span>☁️</span> ${isLocalStorage ? 'Azure Free Plan Storage' : 'Cloud Storage Endpoint'}
          </div>
          <div class="font-mono text-[11px] break-all text-blue-700">${escapeHtml(blobName || photoUrl)}</div>
          <div class="text-[10px] text-blue-500">${containerLabel}</div>
        </div>

        <div class="flex justify-end">
          <button onclick="document.getElementById('photoModal').remove()" class="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl">
            ปิด
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async showRequestDetailModal(reqId) {
    const req = this.requests.find(r => r.id === reqId);
    if (!req) return;

    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'reqDetailModal';

    const statusInfo = window.LototoCalculationEngine
      ? window.LototoCalculationEngine.translateApprovalStatus(req.approval_status)
      : { labelTh: req.approval_status, bg: 'bg-gray-100 text-gray-800' };

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl modal-content-animated space-y-4 max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">${escapeHtml(req.request_number)}</span>
            <span class="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full ${statusInfo.bg}">${escapeHtml(statusInfo.labelTh)}</span>
          </div>
          <button onclick="document.getElementById('reqDetailModal').remove()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>

        <div class="space-y-3 text-xs text-slate-700">
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
            <div class="font-bold text-sm text-slate-800">ข้อมูลผู้ขอใช้งาน</div>
            <div>ชื่อ: <strong>${escapeHtml(req.name)}</strong></div>
            <div>ตำแหน่ง: <strong>${escapeHtml(req.position)}</strong></div>
            <div>พื้นที่รับผิดชอบ: <strong>${escapeHtml(req.responsible_area)}</strong></div>
          </div>

          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
            <div class="font-bold text-sm text-slate-800">ข้อมูลอุปกรณ์ LOTOTO & เครื่องจักร</div>
            <div>พื้นที่การทำงาน: <strong>${escapeHtml(req.work_area_label || '-')}</strong></div>
            <div>เครื่องจักร / จุดติดตั้ง: <strong>${escapeHtml(req.target_machine_tag)}</strong>${req.machine_position ? ` <span class="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold ml-1">${escapeHtml(req.machine_position)}</span>` : ''}</div>
            <div>รหัสกุญแจ LOTOTO: <strong class="font-mono text-amber-700">${escapeHtml(req.lototo_code)}</strong></div>
            ${Array.isArray(req.lototo_codes) && req.lototo_codes.length > 0 ? `<div class="pt-0.5">${this.renderRequestKeysBadgesHtml(req)}</div>` : `<div class="text-slate-500">อุปกรณ์: ${escapeHtml(req.equipment_name)}</div>`}
            ${req.accessories ? `<div>อุปกรณ์เสริม: <strong class="text-violet-800">🏷️ ${escapeHtml(req.accessories)}</strong></div>` : ''}
            <div>รายละเอียดงาน: <strong>${escapeHtml(req.work_description)}</strong></div>
            ${Array.isArray(req.energy_types) && req.energy_types.length > 0 ? `<div>ชนิดพลังงานอันตราย: <strong>${escapeHtml(req.energy_types.join(', '))}</strong></div>` : ''}
          </div>

          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
            <div class="font-bold text-sm text-slate-800">⏱️ วันและเวลาการยืม – คืนกุญแจ</div>
            <div>🔑 เวลายืมกุญแจ (นำออกไป): <strong>${new Date(req.start_time).toLocaleString('th-TH')}</strong></div>
            <div>🔄 เวลาคืนกุญแจ (นำมาคืน): <strong>${req.actual_return_time ? new Date(req.actual_return_time).toLocaleString('th-TH') : 'ยังไม่คืนกุญแจ'}</strong></div>
            <div>⏱️ ระยะเวลาที่เอาไปและเอามาคืน: <strong class="text-sky-700">${req.actual_return_time ? escapeHtml(formatBorrowReturnDurationTh(req.start_time, req.actual_return_time)) : req.approval_status === 'APPROVED' ? `นำกุญแจไปแล้ว ${escapeHtml(formatBorrowReturnDurationTh(req.start_time))}` : '-'}</strong></div>
          </div>

          ${(req.isolation_photo_url || req.return_photo_url) ? `
            <div class="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
              <div class="font-bold text-sm text-slate-800">📷 หลักฐานรูปถ่ายอุปกรณ์ (ตอนยืม และ ตอนคืน)</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="bg-white p-2.5 rounded-xl border border-amber-200/80 space-y-1.5">
                  <div class="font-semibold text-amber-800">📷 รูปถ่ายตอนยืมอุปกรณ์</div>
                  ${req.isolation_photo_url ? `
                    <img src="${escapeHtml(req.isolation_photo_url)}" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'borrow')" onerror="this.outerHTML='<div class=\\'text-xs text-slate-400 text-center py-4\\'>ไม่สามารถโหลดรูปภาพได้</div>'" class="h-36 w-full rounded-lg object-cover cursor-pointer border border-slate-200 hover:border-amber-400 transition" title="คลิกเพื่อดูรูปขนาดใหญ่">
                  ` : `<div class="h-24 flex items-center justify-center text-slate-400 italic bg-slate-50 rounded-lg border border-dashed border-slate-200">ไม่มีรูปถ่ายตอนยืม</div>`}
                </div>

                <div class="bg-white p-2.5 rounded-xl border border-sky-200/80 space-y-1.5">
                  <div class="font-semibold text-sky-800">📷 รูปถ่ายตอนคืนอุปกรณ์ (หลังทำเสร็จ)</div>
                  ${req.return_photo_url ? `
                    <img src="${escapeHtml(req.return_photo_url)}" onclick="App.showPhotoModalByReqId('${escapeHtml(req.id)}', 'return')" onerror="this.outerHTML='<div class=\\'text-xs text-slate-400 text-center py-4\\'>ไม่สามารถโหลดรูปภาพได้</div>'" class="h-36 w-full rounded-lg object-cover cursor-pointer border border-slate-200 hover:border-sky-400 transition" title="คลิกเพื่อดูรูปขนาดใหญ่">
                  ` : `<div class="h-24 flex items-center justify-center text-slate-400 italic bg-slate-50 rounded-lg border border-dashed border-slate-200">${req.approval_status === 'RETURNED' ? 'ไม่มีรูปถ่ายตอนคืน' : 'รอแนบเมื่อคืนอุปกรณ์'}</div>`}
                </div>
              </div>
            </div>
          ` : ''}

          ${(req.approval_status === 'RETURNED' || (Array.isArray(req.return_checklist) && req.return_checklist.length > 0)) ? `
            <div class="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
              <div class="font-bold text-sm text-sky-800">🔄 เช็คลิสต์การปลดล็อกและคืนกุญแจ</div>
              ${this.renderCompletedChecklistRows(req.return_checklist, this.getChecklistTemplate('RETURN'), 'ตรวจรับคืนกุญแจเรียบร้อยแล้ว')}
            </div>
          ` : ''}

          <div class="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
            <div class="font-bold text-sm text-slate-800">${req.borrower_signature ? 'หลักฐานการลงลายมือชื่อ (ผู้ขอยืม และ ผู้อนุญาต)' : 'หลักฐานการลงลายมือชื่อผู้อนุญาต'}</div>
            <div class="grid grid-cols-1 ${req.borrower_signature ? 'sm:grid-cols-2' : ''} gap-3">
              ${req.borrower_signature ? `
                <div class="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                  <div class="font-semibold text-slate-700">✍️ ลายมือชื่อผู้ยืม</div>
                  <img src="${escapeHtml(req.borrower_signature)}" class="h-20 w-full object-contain bg-slate-50 rounded-lg border border-slate-100 p-1">
                  ${req.borrower_signed_at ? `<div class="text-[10px] text-slate-400">ลงนาม: ${new Date(req.borrower_signed_at).toLocaleString('th-TH')}</div>` : ''}
                </div>
              ` : ''}

              <div class="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                <div class="font-semibold text-slate-700">✍️ ลายมือชื่อผู้อนุญาต ${req.position ? `(${escapeHtml(req.position)})` : ''}</div>
                ${req.lender_signature ? `
                  <img src="${escapeHtml(req.lender_signature)}" class="h-20 w-full object-contain bg-slate-50 rounded-lg border border-slate-100 p-1">
                ` : `<div class="h-16 flex items-center justify-center text-slate-400 italic bg-slate-50 rounded-lg">${req.approval_status === 'PENDING' ? 'รอหัวหน้างาน/เจ้าของพื้นที่ลงนาม' : 'ไม่มีลายเซ็น'}</div>`}
                <div class="text-[11px] text-slate-600">ชื่อ: <strong>${escapeHtml(req.approver_name || req.name || '-')}</strong></div>
                ${req.lender_signed_at ? `<div class="text-[10px] text-slate-400">ลงนาม: ${new Date(req.lender_signed_at).toLocaleString('th-TH')}</div>` : ''}
              </div>
            </div>
            ${req.return_signature ? `
              <div class="bg-white p-2.5 rounded-xl border border-sky-200 space-y-1.5">
                <div class="font-semibold text-sky-700">🔄 ลายเซ็นผู้ตรวจรับคืนอุปกรณ์</div>
                <img src="${escapeHtml(req.return_signature)}" class="h-16 w-full object-contain bg-slate-50 rounded-lg border border-slate-100 p-1">
                <div class="text-[11px] text-slate-600">ผู้รับคืน: <strong>${escapeHtml(req.return_receiver_name || '-')}</strong> • ${req.actual_return_time ? new Date(req.actual_return_time).toLocaleString('th-TH') : ''}</div>
              </div>
            ` : ''}
          </div>

          <div class="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
            <div class="font-bold text-sm text-slate-800">ประวัติการดำเนินการ (Audit Trail)</div>
            <div id="reqHistoryContainer" class="text-[11px] text-slate-500">กำลังโหลดประวัติ...</div>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2">
          <div>
            ${this.isAdmin() ? `
              <button type="button" onclick="App.openDeleteRequestModal('${escapeHtml(req.id)}')" class="px-3.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition">
                🗑️ ลบรายการนี้
              </button>
            ` : ''}
          </div>
          <button onclick="document.getElementById('reqDetailModal').remove()" class="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl">
            ปิด
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    let history = this.requestHistoryCache[req.id];
    if (!Array.isArray(history)) {
      history = await window.ApiClient.getRequestHistory(req.id);
      if (Array.isArray(history)) {
        this.requestHistoryCache[req.id] = history;
      }
    }
    const historyEl = document.getElementById('reqHistoryContainer');
    if (historyEl) {
      if (!history || history.length === 0) {
        historyEl.innerHTML = '<div class="italic text-slate-400">ไม่พบประวัติการดำเนินการ</div>';
      } else {
        historyEl.innerHTML = `<div class="space-y-1.5">${history.map(h => `
          <div class="bg-white p-2 rounded-lg border border-slate-200 flex items-start justify-between gap-2">
            <div>
              <span class="font-bold text-slate-800">${escapeHtml(h.action)}</span>
              <span class="text-slate-600"> โดย ${escapeHtml(h.actor_name)}</span>
              ${h.comment ? `<div class="text-slate-500 mt-0.5">${escapeHtml(h.comment)}</div>` : ''}
            </div>
            <span class="text-[10px] text-slate-400 shrink-0">${new Date(h.timestamp).toLocaleString('th-TH')}</span>
          </div>
        `).join('')}</div>`;
      }
    }
  },

  showAddUserModal() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'userModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">เพิ่มผู้ใช้งานใหม่ (Add User)</h3>
          <button onclick="document.getElementById('userModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form id="addUserForm" class="space-y-3" onsubmit="App.saveNewUser(event)">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อ - นามสกุล <span class="text-red-500">*</span></label>
            <input type="text" id="newUserName" required placeholder="เช่น สมเกียรติ มุ่งมั่น" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อผู้ใช้ (Username) <span class="text-red-500">*</span></label>
              <input type="text" id="newUserUsername" required minlength="3" pattern="[a-zA-Z0-9._-]+" placeholder="somkiat_m" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่าน (อย่างน้อย 6 ตัว) <span class="text-red-500">*</span></label>
              <input type="password" id="newUserPassword" required minlength="6" placeholder="••••••••" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สิทธิ์ (Role) <span class="text-red-500">*</span></label>
              <select id="newUserRole" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="OPERATOR">OPERATOR (ผู้ขอยืม)</option>
                <option value="ADMIN">ADMIN (หัวหน้างาน/เจ้าของพื้นที่/SHE)</option>
              </select>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-xs font-semibold text-slate-700">ตำแหน่ง (Position) <span class="text-red-500">*</span></label>
                <button type="button" onclick="App.showManagePositionsModal('newUserPosition')" class="text-[11px] font-bold text-amber-700 hover:underline">
                  + เพิ่ม/ลบ
                </button>
              </div>
              <select id="newUserPosition" required class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                ${this.buildPositionOptionsHtml('', '-- เลือกตำแหน่ง --', false)}
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่รับผิดชอบ (Responsible Area) <span class="text-red-500">*</span></label>
            <input type="text" id="newUserArea" list="newUserAreaSuggestions" required placeholder="เช่น PD1 / PD1 Pack, แผนก Utilities" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            ${this.renderWorkAreaDatalistHtml('newUserAreaSuggestions')}
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">เบอร์โทรศัพท์</label>
              <input type="text" id="newUserPhone" placeholder="081-xxx-xxxx" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">อีเมล</label>
              <input type="email" id="newUserEmail" placeholder="user@company.com" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-3">
            <button type="button" onclick="document.getElementById('userModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
              ยกเลิก
            </button>
            <button type="submit" class="px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-xl hover:bg-slate-800 shadow">
              บันทึกผู้ใช้
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async saveNewUser(e) {
    e.preventDefault();
    const res = await window.ApiClient.saveUser({
      name: document.getElementById('newUserName').value,
      username: document.getElementById('newUserUsername').value,
      password: document.getElementById('newUserPassword').value,
      role: document.getElementById('newUserRole').value,
      position: document.getElementById('newUserPosition').value,
      responsible_area: document.getElementById('newUserArea').value,
      phone: document.getElementById('newUserPhone').value,
      email: document.getElementById('newUserEmail').value
    });

    if (res.success) {
      document.getElementById('userModal')?.remove();
      this.showToast('เพิ่มผู้ใช้งานสำเร็จ', 'success');
      if (res.user) {
        this.users = [res.user, ...this.users.filter(u => u.id !== res.user.id)];
        this.syncApproversFromUsers();
        this.saveLocalCache();
      }
      this.renderManageAccount(document.getElementById('mainContent'));
    } else {
      this.showToast(res.message || 'ไม่สามารถเพิ่มผู้ใช้ได้', 'info');
    }
  },

  showEditUserModal(userId) {
    const user = this.users.find(u => u.id === userId);
    if (!user) return;

    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'editUserModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">แก้ไขข้อมูลผู้ใช้งาน</h3>
          <button onclick="document.getElementById('editUserModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form id="editUserForm" class="space-y-3" onsubmit="App.saveEditUser(event, '${escapeHtml(user.id)}')">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อ - นามสกุล</label>
            <input type="text" id="editUserName" required value="${escapeHtml(user.name)}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-xs font-semibold text-slate-700">ตำแหน่ง (Position)</label>
                <button type="button" onclick="App.showManagePositionsModal('editUserPosition')" class="text-[11px] font-bold text-amber-700 hover:underline">
                  + เพิ่ม/ลบ
                </button>
              </div>
              <select id="editUserPosition" required class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                ${this.buildPositionOptionsHtml(user.position, '-- เลือกตำแหน่ง --', true)}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สิทธิ์ (Role)</label>
              <select id="editUserRole" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="OPERATOR" ${user.role === 'OPERATOR' ? 'selected' : ''}>OPERATOR (ผู้ขอยืม)</option>
                <option value="ADMIN" ${user.role === 'ADMIN' ? 'selected' : ''}>ADMIN (หัวหน้างาน/เจ้าของพื้นที่/SHE)</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่รับผิดชอบ (Responsible Area)</label>
            <input type="text" id="editUserArea" list="editUserAreaSuggestions" value="${escapeHtml(user.responsible_area && user.responsible_area !== '-' ? user.responsible_area : '')}" placeholder="เช่น PD1 / PD1 Pack, แผนก Utilities" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            ${this.renderWorkAreaDatalistHtml('editUserAreaSuggestions')}
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">เบอร์โทรศัพท์</label>
              <input type="text" id="editUserPhone" value="${escapeHtml(user.phone || '')}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">อีเมล</label>
              <input type="email" id="editUserEmail" value="${escapeHtml(user.email || '')}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สถานะ</label>
              <select id="editUserStatus" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="ACTIVE" ${user.status === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
                <option value="INACTIVE" ${user.status === 'INACTIVE' ? 'selected' : ''}>INACTIVE</option>
                <option value="SUSPENDED" ${user.status === 'SUSPENDED' ? 'selected' : ''}>SUSPENDED</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่านใหม่ (ไม่บังคับ)</label>
              <input type="password" id="editUserPassword" minlength="6" placeholder="เว้นว่างหากไม่เปลี่ยน" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-3">
            <button type="button" onclick="document.getElementById('editUserModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
              ยกเลิก
            </button>
            <button type="submit" class="px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-xl hover:bg-slate-800 shadow">
              บันทึกการแก้ไข
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async saveEditUser(e, userId) {
    e.preventDefault();
    const name = document.getElementById('editUserName').value;
    const position = document.getElementById('editUserPosition').value;
    const role = document.getElementById('editUserRole').value;
    const responsible_area = document.getElementById('editUserArea').value;
    const phone = document.getElementById('editUserPhone').value;
    const email = document.getElementById('editUserEmail').value;
    const status = document.getElementById('editUserStatus').value;
    const password = document.getElementById('editUserPassword').value;

    const payload = { id: userId, name, position, role, responsible_area, phone, email, status };
    if (password) payload.password = password;

    const res = await window.ApiClient.saveUser(payload);

    if (res.success) {
      document.getElementById('editUserModal')?.remove();
      this.showToast('อัปเดตข้อมูลผู้ใช้งานเรียบร้อย', 'success');
      if (res.user) {
        this.users = this.users.map(u => (u.id === userId ? res.user : u));
        this.syncApproversFromUsers();
        if (this.currentUser && this.currentUser.id === userId) {
          this.currentUser = res.user;
          this.renderHeader();
        }
        this.saveLocalCache();
      }
      this.renderManageAccount(document.getElementById('mainContent'));
    } else {
      this.showToast(res.message || 'ไม่สามารถอัปเดตข้อมูลได้', 'info');
    }
  },

  openDeleteUserModal(userId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่สามารถลบบัญชีผู้ใช้ได้', 'info');
      return;
    }
    const user = this.users.find(u => u.id === userId);
    if (!user) return;
    if (this.currentUser && user.id === this.currentUser.id) {
      this.showToast('ไม่สามารถลบบัญชีของตัวเองที่กำลังใช้งานอยู่ได้', 'info');
      return;
    }

    document.getElementById('deleteUserModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deleteUserModal';

    const roleLabel = user.role === 'ADMIN' ? 'ADMIN (ผู้อนุมัติ)' : 'OPERATOR';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-rose-700 text-base">🗑️ ยืนยันการลบบัญชีผู้ใช้งาน</h3>
          <button type="button" onclick="document.getElementById('deleteUserModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5 text-slate-700">
          <div>ชื่อ - นามสกุล: <strong class="text-slate-900">${escapeHtml(user.name)}</strong></div>
          <div>ชื่อผู้ใช้: <strong class="font-mono text-slate-900">@${escapeHtml(user.username)}</strong></div>
          <div>ตำแหน่ง: <strong>${escapeHtml(user.position || '-')}</strong></div>
          <div>สิทธิ์การใช้งาน: <strong>${escapeHtml(roleLabel)}</strong></div>
        </div>

        <div class="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs leading-relaxed">
          ⚠️ เมื่อยืนยัน บัญชีผู้ใช้นี้จะถูกลบออกจากระบบถาวรและไม่สามารถเข้าสู่ระบบได้อีก (ประวัติการยืม–คืนอุปกรณ์ LOTOTO ที่ผ่านมาจะยังคงถูกเก็บรักษาไว้)
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deleteUserModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeleteUserBtn" onclick="App.confirmDeleteUser('${escapeHtml(user.id)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow transition">
            🗑️ ยืนยันลบบัญชี
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeleteUser(userId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่สามารถลบบัญชีผู้ใช้ได้', 'info');
      return;
    }
    const btn = document.getElementById('confirmDeleteUserBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deleteUser(userId);
      if (res.success) {
        document.getElementById('deleteUserModal')?.remove();
        this.showToast(res.message || 'ลบบัญชีผู้ใช้งานเรียบร้อยแล้ว', 'success');
        this.users = this.users.filter(u => u.id !== userId);
        this.syncApproversFromUsers();
        this.saveLocalCache();
        this.renderManageAccount(document.getElementById('mainContent'));
      } else {
        this.showToast(res.message || 'ไม่สามารถลบบัญชีผู้ใช้ได้', 'info');
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันลบบัญชี';
      }
    }
  },

  buildEquipmentMachineSelectOptions(filterAreaId = '', filterStorageLoc = '') {
    const allMachines = Array.isArray(this.machines) ? this.machines : [];
    const options = ['<option value="">-- ไม่เชื่อมโยง (เก็บเข้าคลังพื้นที่อย่างเดียว) --</option>'];
    if (allMachines.length === 0) return options.join('');

    let areaMachines = [];
    if (filterAreaId) {
      areaMachines = this.getMachinesForWorkArea('', filterAreaId);
    } else if (filterStorageLoc) {
      const targetKey = normalizeAreaMatchKey(filterStorageLoc);
      areaMachines = allMachines.filter(m => {
        const loc = `${m.work_area_group || ''} / ${m.work_area_sub || ''}`;
        return normalizeAreaMatchKey(loc) === targetKey || normalizeAreaMatchKey(m.work_area_sub) === targetKey;
      });
    }

    const areaMachineIds = new Set(areaMachines.map(m => m.id));
    if (areaMachines.length > 0) {
      options.push('<optgroup label="⚙️ เครื่องจักรในพื้นที่นี้">');
      areaMachines.forEach(m => {
        options.push(`<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.work_area_group)} › ${escapeHtml(m.work_area_sub)})</option>`);
      });
      options.push('</optgroup>');
    }

    const groupedOther = new Map();
    allMachines.forEach(m => {
      if (areaMachineIds.has(m.id)) return;
      const gLabel = `${m.work_area_group || 'อื่นๆ'} › ${m.work_area_sub || '-'}`;
      if (!groupedOther.has(gLabel)) groupedOther.set(gLabel, []);
      groupedOther.get(gLabel).push(m);
    });
    groupedOther.forEach((mList, gLabel) => {
      options.push(`<optgroup label="${escapeHtml(gLabel)}">`);
      mList.forEach(m => {
        options.push(`<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`);
      });
      options.push('</optgroup>');
    });

    return options.join('');
  },

  showAddEquipmentModal(defaultAreaLocation = '', defaultWorkAreaId = '') {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่เพิ่มอุปกรณ์ได้', 'info');
      return;
    }

    document.getElementById('eqModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'eqModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl modal-content-animated space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">➕ เพิ่มอุปกรณ์ LOTOTO ในระบบ</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">สามารถเพิ่มเข้าคลังพื้นที่ หรือเชื่อมโยงเข้ากับเครื่องจักรที่มีอยู่ได้ทันที</p>
          </div>
          <button type="button" onclick="document.getElementById('eqModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form id="addEqForm" class="space-y-3" onsubmit="App.saveNewEquipment(event)">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">รหัส LOTOTO <span class="text-red-500">*</span></label>
              <input type="text" id="newEqCode" required placeholder="เช่น E 299, V 105, LOTO-PAD-04" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono uppercase">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่ออุปกรณ์ LOTOTO <span class="text-red-500">*</span></label>
              <input type="text" id="newEqName" required placeholder="เช่น กุญแจไฟฟ้า E 299 (สีฟ้า)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ประเภท</label>
              <select id="newEqCategory" onchange="App.handleAddEqCategoryChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="กุญแจไฟฟ้า">🔵 กุญแจไฟฟ้า (สีฟ้า)</option>
                <option value="กุญแจลม">🟡 กุญแจลม (สีเหลือง)</option>
                <option value="Padlock">Padlock</option>
                <option value="Hasp">Steel Hasp</option>
                <option value="Valve Lock">Valve Lockout</option>
                <option value="Circuit Breaker">Circuit Breaker</option>
                <option value="Cable Lockout">Cable Lockout</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สี</label>
              <input type="text" id="newEqColor" value="สีฟ้า" placeholder="สีฟ้า, สีเหลือง, Red" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">แหล่งพื้นที่ / จุดจัดเก็บประจำสถานี <span class="text-red-500">*</span></label>
            <input type="text" id="newEqStorage" list="newEqStorageSuggestions" value="${escapeHtml(defaultAreaLocation || '')}" oninput="App.handleAddEqStorageInput(this.value)" required placeholder="เช่น PD1 Pack / LINE 1, PD1 Mix / Mix Ice" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            ${this.renderWorkAreaDatalistHtml('newEqStorageSuggestions')}
          </div>

          <!-- Optional Link to Existing Machine -->
          <div class="p-3.5 rounded-xl border border-sky-200 bg-sky-50/50 space-y-2.5">
            <div>
              <label class="block text-xs font-bold text-slate-800 mb-1">⚙️ เชื่อมโยงเข้ากับเครื่องจักรที่มีอยู่ (ไม่บังคับ)</label>
              <select id="newEqLinkMachineId" onchange="App.handleAddEqMachineChange(this.value)" class="w-full px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500">
                ${this.buildEquipmentMachineSelectOptions(defaultWorkAreaId, defaultAreaLocation)}
              </select>
            </div>
            <div id="newEqLinkMachineOptions" class="hidden space-y-2 pt-1 border-t border-sky-200/70">
              <div class="text-[11px] font-semibold text-slate-700">เลือกตำแหน่งที่จะผูกกุญแจนี้กับเครื่องจักร:</div>
              <div class="flex items-center gap-4 flex-wrap">
                <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" id="newEqLinkPosMaint" checked class="rounded border-slate-300 text-amber-500 focus:ring-amber-500">
                  <span>🔧 ช่างซ่อมบำรุง</span>
                </label>
                <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" id="newEqLinkPosOp" class="rounded border-slate-300 text-amber-500 focus:ring-amber-500">
                  <span>👷 พนักงานคุมเครื่อง</span>
                </label>
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">หมายเหตุต่อท้ายรหัสในเครื่องจักร (ถ้ามี)</label>
                <input type="text" id="newEqKeyNote" maxlength="60" placeholder="เช่น Main Power, Breaker (ระบบจะแสดงเป็น รหัส (Main Power))" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500">
              </div>
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button type="button" onclick="document.getElementById('eqModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
              ยกเลิก
            </button>
            <button type="submit" id="saveNewEqBtn" class="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 rounded-xl hover:bg-amber-400 shadow">
              บันทึกอุปกรณ์
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
  },

  handleAddEqCategoryChange(category) {
    const colorEl = document.getElementById('newEqColor');
    if (!colorEl) return;
    if (category === 'กุญแจไฟฟ้า') colorEl.value = 'สีฟ้า';
    else if (category === 'กุญแจลม' || category === 'Valve Lock') colorEl.value = 'สีเหลือง';
  },

  handleAddEqStorageInput(storageVal) {
    const sel = document.getElementById('newEqLinkMachineId');
    if (!sel || sel.value) return;
    sel.innerHTML = this.buildEquipmentMachineSelectOptions('', storageVal);
  },

  handleAddEqMachineChange(machineId) {
    const box = document.getElementById('newEqLinkMachineOptions');
    if (box) {
      box.classList.toggle('hidden', !machineId);
    }
    if (machineId) {
      const m = (this.machines || []).find(item => item.id === machineId);
      const storageEl = document.getElementById('newEqStorage');
      if (m && storageEl && !storageEl.value.trim()) {
        storageEl.value = [m.work_area_group, m.work_area_sub].filter(Boolean).join(' / ');
      }
    }
  },

  async saveNewEquipment(e) {
    e.preventDefault();
    const linkMachineId = document.getElementById('newEqLinkMachineId')?.value || '';
    const linkPositions = [];
    if (linkMachineId) {
      if (document.getElementById('newEqLinkPosMaint')?.checked) linkPositions.push('ช่างซ่อมบำรุง');
      if (document.getElementById('newEqLinkPosOp')?.checked) linkPositions.push('พนักงานคุมเครื่อง');
      if (linkPositions.length === 0) {
        this.showToast('กรุณาเลือกตำแหน่งอย่างน้อย 1 ตำแหน่งสำหรับเชื่อมโยงเครื่องจักร', 'info');
        return;
      }
    }

    const btn = document.getElementById('saveNewEqBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังบันทึก...';
    }

    try {
      const res = await window.ApiClient.createEquipment({
        lototo_code: document.getElementById('newEqCode').value,
        name: document.getElementById('newEqName').value,
        category: document.getElementById('newEqCategory').value,
        color: document.getElementById('newEqColor').value || 'สีฟ้า',
        storage_location: document.getElementById('newEqStorage').value,
        link_machine_id: linkMachineId || undefined,
        link_positions: linkMachineId ? linkPositions : undefined,
        key_label_note: linkMachineId ? (document.getElementById('newEqKeyNote')?.value || '').trim() : undefined
      });

      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถเพิ่มอุปกรณ์ได้', 'info');
        return;
      }

      document.getElementById('eqModal')?.remove();
      this.showToast(res.message || 'เพิ่มอุปกรณ์ LOTOTO เรียบร้อย', 'success');
      if (res.equipment) {
        this.mergeEquipmentUpdates([res.equipment]);
      }
      if (res.updatedMachine) {
        this.upsertMachineLocal(res.updatedMachine);
      }
      this.saveLocalCache();

      if (this.currentTab === 'request' && res.equipment) {
        const select = document.getElementById('reqLototoCode');
        if (select) {
          select.innerHTML = this.buildEquipmentSelectOptionsHtml(res.equipment.lototo_code);
          if (this.requestSelectedMachineId === '__MANUAL__') {
            select.value = res.equipment.lototo_code;
            this.handleEquipmentSelectChange(res.equipment.lototo_code);
          }
        }
        if (this.requestSelectedMachineId && this.requestSelectedMachineId !== '__MANUAL__') {
          this.renderRequestLinkedKeysPanel();
        }
      } else {
        this.renderDashboard(document.getElementById('mainContent'));
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = 'บันทึกอุปกรณ์';
      }
    }
  },

  showEditEquipmentModal(eqId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่แก้ไขอุปกรณ์ได้', 'info');
      return;
    }
    const eq = (this.equipment || []).find(item => item.id === eqId);
    if (!eq) {
      this.showToast('ไม่พบข้อมูลอุปกรณ์ที่ต้องการแก้ไข', 'info');
      return;
    }

    this.editingEqOriginalCode = eq.lototo_code;
    const linkedMachines = this.getLinkedMachinesForKeyCode(eq.lototo_code);
    const isBusy = eq.equipment_status === 'LOCKED' || eq.equipment_status === 'BORROWED';
    const knownCategories = ['กุญแจไฟฟ้า', 'กุญแจลม', 'Padlock', 'Hasp', 'Valve Lock', 'Circuit Breaker', 'Cable Lockout'];
    const categoryOptions = knownCategories.includes(eq.category)
      ? knownCategories
      : [eq.category, ...knownCategories];

    document.getElementById('editEqModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'editEqModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl modal-content-animated space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">✏️ แก้ไขข้อมูล / เปลี่ยนรหัสอุปกรณ์ LOTOTO</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">รหัสปัจจุบัน: <span class="font-mono font-bold text-slate-700">${escapeHtml(eq.lototo_code)}</span></p>
          </div>
          <button type="button" onclick="document.getElementById('editEqModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        ${isBusy ? `
          <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            ⚠️ อุปกรณ์นี้กำลังถูกยืมหรือล็อกใช้งานอยู่ จึงไม่สามารถเปลี่ยนรหัส LOTOTO ได้จนกว่าจะคืนกุญแจ (ยังสามารถแก้ไขชื่อ พื้นที่ หรือหมายเหตุได้)
          </div>
        ` : ''}

        <form id="editEqForm" class="space-y-3" onsubmit="App.saveEditEquipment(event, '${escapeHtml(eq.id)}')">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">รหัส LOTOTO <span class="text-red-500">*</span></label>
              <input
                type="text"
                id="editEqCode"
                value="${escapeHtml(eq.lototo_code)}"
                oninput="App.handleEditEqCodeInput(this.value)"
                ${isBusy ? 'readonly class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-500 font-mono uppercase cursor-not-allowed"' : 'required class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono uppercase"'}
              >
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่ออุปกรณ์ LOTOTO <span class="text-red-500">*</span></label>
              <input type="text" id="editEqName" required value="${escapeHtml(eq.name)}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ประเภท</label>
              <select id="editEqCategory" onchange="App.handleEditEqCategoryChange(this.value)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                ${categoryOptions.map(cat => `<option value="${escapeHtml(cat)}" ${cat === eq.category ? 'selected' : ''}>${escapeHtml(cat)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สี</label>
              <input type="text" id="editEqColor" value="${escapeHtml(eq.color || '')}" placeholder="สีฟ้า, สีเหลือง" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">แหล่งพื้นที่ / จุดจัดเก็บประจำสถานี <span class="text-red-500">*</span></label>
            <input type="text" id="editEqStorage" list="editEqStorageSuggestions" required value="${escapeHtml(eq.storage_location || '')}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            ${this.renderWorkAreaDatalistHtml('editEqStorageSuggestions')}
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">หมายเหตุ</label>
            <input type="text" id="editEqNotes" maxlength="255" value="${escapeHtml(eq.notes || '')}" placeholder="เช่น ชื่อเครื่องจักรหรือรายละเอียดเพิ่มเติม" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          ${linkedMachines.length > 0 ? `
            <div class="p-3.5 rounded-xl border border-sky-200 bg-sky-50/60 space-y-2.5">
              <div class="text-xs font-bold text-slate-800">
                ⚙️ เครื่องจักรที่เชื่อมโยงกับรหัส ${escapeHtml(eq.lototo_code)} (${linkedMachines.length} เครื่อง)
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${linkedMachines.map(lm => `
                  <button
                    type="button"
                    onclick="document.getElementById('editEqModal')?.remove(); App.openEditMachineModal('${escapeHtml(lm.machine.id)}')"
                    title="คลิกเพื่อแก้ไขแยกเฉพาะเครื่องจักรนี้"
                    class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-amber-50 text-[11px] font-semibold text-slate-700 border border-slate-200 hover:border-amber-300 transition"
                  >
                    <span>⚙️ ${escapeHtml(lm.machine.name)}</span>
                    <span class="text-[10px] text-slate-400">(${escapeHtml(lm.machine.work_area_sub || '')})</span>
                    <span class="text-amber-600">✏️</span>
                  </button>
                `).join('')}
              </div>
              <label class="flex items-start gap-2 text-xs text-slate-700 cursor-pointer pt-1 border-t border-sky-200/70">
                <input type="checkbox" id="editEqSyncMachines" checked class="mt-0.5 rounded border-slate-300 text-amber-500 focus:ring-amber-500">
                <span>หากเปลี่ยนรหัสหรือประเภทกุญแจ ให้อัปเดตรหัสใหม่ในเครื่องจักรที่เชื่อมโยงด้านบนอัตโนมัติ (คงหมายเหตุในวงเล็บไว้ครบถ้วน)</span>
              </label>
              ${linkedMachines.length > 1 ? `
                <div class="text-[11px] text-slate-500">
                  💡 หากต้องการเปลี่ยนรหัสเฉพาะบางเครื่อง (ไม่เปลี่ยนเครื่องอื่นที่ใช้ร่วมกัน) ให้คลิกชื่อเครื่องจักรด้านบนเพื่อแก้ไขแยกเฉพาะเครื่องนั้น
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div class="flex items-center justify-end gap-2 pt-2">
            <button type="button" onclick="document.getElementById('editEqModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
              ยกเลิก
            </button>
            <button type="submit" id="saveEditEqBtn" class="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 rounded-xl hover:bg-amber-400 shadow">
              ✓ บันทึกการแก้ไข
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
  },

  handleEditEqCodeInput(newCodeRaw) {
    const nameEl = document.getElementById('editEqName');
    const prevCode = this.editingEqOriginalCode;
    if (!nameEl || !prevCode) return;
    const normalizedNew = String(newCodeRaw || '').trim().toUpperCase().replace(/^([A-Z])\s*(\d+)$/, '$1 $2');
    if (!normalizedNew) return;
    if (nameEl.value.includes(prevCode)) {
      nameEl.value = nameEl.value.replace(prevCode, normalizedNew);
      this.editingEqOriginalCode = normalizedNew;
    }
  },

  handleEditEqCategoryChange(category) {
    const colorEl = document.getElementById('editEqColor');
    if (!colorEl) return;
    if (category === 'กุญแจไฟฟ้า') colorEl.value = 'สีฟ้า';
    else if (category === 'กุญแจลม' || category === 'Valve Lock') colorEl.value = 'สีเหลือง';
  },

  async saveEditEquipment(e, eqId) {
    e.preventDefault();
    if (!this.isAdmin()) return;

    const btn = document.getElementById('saveEditEqBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังบันทึก...';
    }

    try {
      const syncCheckbox = document.getElementById('editEqSyncMachines');
      const res = await window.ApiClient.updateEquipment(eqId, {
        lototo_code: document.getElementById('editEqCode').value,
        name: document.getElementById('editEqName').value,
        category: document.getElementById('editEqCategory').value,
        color: document.getElementById('editEqColor').value,
        storage_location: document.getElementById('editEqStorage').value,
        notes: document.getElementById('editEqNotes').value,
        sync_machines: syncCheckbox ? syncCheckbox.checked : true
      });

      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถแก้ไขข้อมูลอุปกรณ์ได้', 'info');
        return;
      }

      document.getElementById('editEqModal')?.remove();
      this.showToast(res.message || 'แก้ไขข้อมูลอุปกรณ์เรียบร้อยแล้ว', 'success');
      if (res.equipment) {
        this.mergeEquipmentUpdates([res.equipment]);
      }
      if (Array.isArray(res.updatedMachines)) {
        res.updatedMachines.forEach(m => this.upsertMachineLocal(m));
      }
      this.saveLocalCache();

      if (this.currentTab === 'dashboard') {
        this.renderDashboard(document.getElementById('mainContent'));
      } else if (this.currentTab === 'request') {
        this.renderRequestForm(document.getElementById('mainContent'));
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '✓ บันทึกการแก้ไข';
      }
    }
  },

  openDeleteEquipmentModal(eqId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่สามารถลบอุปกรณ์ได้', 'info');
      return;
    }
    const eq = (this.equipment || []).find(item => item.id === eqId);
    if (!eq) return;

    const isBusy = eq.equipment_status === 'LOCKED' || eq.equipment_status === 'BORROWED';
    if (isBusy) {
      this.showToast(`ไม่สามารถลบ ${eq.lototo_code} ขณะที่กำลังถูกยืมหรือล็อกอยู่ได้ กรุณาคืนกุญแจก่อน`, 'info');
      return;
    }

    const linkedMachines = this.getLinkedMachinesForKeyCode(eq.lototo_code);

    document.getElementById('deleteEqModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deleteEqModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">ยืนยันการลบอุปกรณ์ LOTOTO</h3>
          <button type="button" onclick="document.getElementById('deleteEqModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="space-y-2.5 text-xs text-slate-600">
          <p>คุณต้องการลบอุปกรณ์ LOTOTO รายการนี้ออกจากคลังสถานีใช่หรือไม่?</p>
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
            <div class="font-mono text-sm font-extrabold">${escapeHtml(eq.lototo_code)}</div>
            <div class="font-bold">${escapeHtml(eq.name)}</div>
            <div class="text-[11px] text-rose-700">📍 ${escapeHtml(eq.storage_location || '-')}</div>
          </div>
          ${linkedMachines.length > 0 ? `
            <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
              <div class="font-bold">⚠️ รหัสนี้จะถูกถอดออกจากเครื่องจักรที่เชื่อมโยง ${linkedMachines.length} เครื่องด้วย:</div>
              <div class="text-[11px]">${escapeHtml(linkedMachines.map(lm => lm.machine.name).join(', '))}</div>
            </div>
          ` : ''}
          <p class="text-[11px] text-slate-400">หมายเหตุ: ประวัติการยืม–คืนกุญแจในอดีตจะยังคงถูกเก็บไว้ตามปกติ</p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deleteEqModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeleteEqBtn" onclick="App.confirmDeleteEquipment('${escapeHtml(eq.id)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow">
            🗑️ ยืนยันการลบ
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeleteEquipment(eqId) {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('confirmDeleteEqBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deleteEquipment(eqId);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถลบอุปกรณ์ได้', 'info');
        return;
      }

      document.getElementById('deleteEqModal')?.remove();
      this.showToast(res.message || 'ลบอุปกรณ์เรียบร้อยแล้ว', 'success');
      this.equipment = (this.equipment || []).filter(item => item.id !== eqId);
      if (Array.isArray(res.updatedMachines)) {
        res.updatedMachines.forEach(m => this.upsertMachineLocal(m));
      }
      this.saveLocalCache();

      if (this.currentTab === 'dashboard') {
        this.renderDashboard(document.getElementById('mainContent'));
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันการลบ';
      }
    }
  },

  openEditMachineModal(machineId) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่สามารถแก้ไขข้อมูลเครื่องจักรได้', 'info');
      return;
    }
    const machine = (this.machines || []).find(m => m.id === machineId);
    if (!machine) {
      this.showToast('ไม่พบข้อมูลเครื่องจักรที่เลือก', 'info');
      return;
    }
    const areaObj = this.findWorkAreaForMachine(machine);
    this.showManageMachinesModal(areaObj ? areaObj.id : null);
    this.startEditMachine(machine.id);
  },

  renderRequestKeysBadgesHtml(req) {
    const keys = Array.isArray(req && req.lototo_codes) && req.lototo_codes.length > 0
      ? req.lototo_codes
      : [];
    if (keys.length === 0) {
      return `
        <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
          ${escapeHtml((req && req.lototo_code) || '-')}
        </span>
      `;
    }
    return `
      <div class="flex items-center gap-1 flex-wrap">
        ${keys.map(k => {
          const isPneumatic = k.key_type === 'PNEUMATIC' || k.color === 'สีเหลือง' || k.category === 'กุญแจลม';
          const cls = isPneumatic
            ? 'bg-amber-50 text-amber-900 border-amber-300'
            : 'bg-sky-50 text-sky-900 border-sky-300';
          const dotCls = isPneumatic ? 'bg-amber-400 border border-amber-500' : 'bg-sky-500';
          return `
            <span class="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg border ${cls}">
              <span class="w-2 h-2 rounded-full ${dotCls} shrink-0"></span>
              <span>${escapeHtml(k.label || k.code)}</span>
            </span>
          `;
        }).join('')}
      </div>
    `;
  },

  buildWorkAreaSelectOptionsForMachine(selectedWorkAreaId = '') {
    const hierarchy = this.getWorkAreaHierarchy();
    const options = ['<option value="">-- เลือกพื้นที่ย่อยที่เครื่องจักรสังกัด --</option>'];
    hierarchy.forEach(main => {
      (main.groups || []).forEach(group => {
        const subs = group.sub_areas || [];
        if (subs.length === 0) return;
        options.push(`<optgroup label="${escapeHtml(main.label)} › ${escapeHtml(group.label)}">`);
        subs.forEach(sub => {
          const sel = selectedWorkAreaId === sub.id ? 'selected' : '';
          options.push(`<option value="${escapeHtml(sub.id)}" ${sel}>${escapeHtml(group.label)} › ${escapeHtml(sub.name)}</option>`);
        });
        options.push('</optgroup>');
      });
    });
    return options.join('');
  },

  renderManageMachinesModalList() {
    const filterId = this.manageMachinesAreaFilter || 'ALL';
    const allMachines = Array.isArray(this.machines) ? this.machines : [];
    const filtered = filterId === 'ALL'
      ? allMachines
      : this.getMachinesForWorkArea('', filterId);

    if (filtered.length === 0) {
      return `
        <div class="text-center py-6 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60">
          <div class="text-xs font-semibold text-slate-500">ยังไม่มีข้อมูลเครื่องจักรในพื้นที่ที่เลือก</div>
          <div class="text-[11px] text-slate-400 mt-1">กรอกข้อมูลเครื่องจักร ตำแหน่ง รหัสกุญแจ และอุปกรณ์เสริมด้านบนเพื่อเพิ่มเข้าระบบ</div>
        </div>
      `;
    }

    return `
      <div class="space-y-3 max-h-80 overflow-y-auto pr-0.5">
        ${filtered.map((m, idx) => {
          const mappings = Array.isArray(m.position_mappings) ? m.position_mappings : [];
          return `
            <div class="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
              <div class="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2 min-w-0 flex-wrap">
                  <span class="w-5 h-5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
                  <span class="font-bold text-slate-800 text-xs md:text-sm">${escapeHtml(m.name)}</span>
                  <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                    🏭 ${escapeHtml(m.work_area_label || `${m.work_area_main} / ${m.work_area_group} / ${m.work_area_sub}`)}
                  </span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="App.startEditMachine('${escapeHtml(m.id)}')" class="px-2 py-1 text-[11px] font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition">
                    ✏️ แก้ไข
                  </button>
                  <button type="button" onclick="App.openDeleteMachineModal('${escapeHtml(m.id)}')" class="px-2 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition">
                    🗑️ ลบ
                  </button>
                </div>
              </div>
              <div class="p-3 space-y-2">
                ${mappings.map(pm => `
                  <div class="p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-1.5 text-xs">
                    <div class="font-bold text-slate-800">${pm.position_name.includes('ช่าง') ? '🔧' : '👷'} ${escapeHtml(pm.position_name)}</div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      ${(pm.electric_keys || []).map(k => `
                        <span class="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-sky-50 text-sky-900 border border-sky-200">
                          <span class="w-2 h-2 rounded-full bg-sky-500"></span>${escapeHtml(k)}
                        </span>
                      `).join('')}
                      ${(pm.pneumatic_keys || []).map(k => `
                        <span class="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-300">
                          <span class="w-2 h-2 rounded-full bg-amber-400 border border-amber-500"></span>${escapeHtml(k)}
                        </span>
                      `).join('')}
                      ${(pm.accessories || []).map(a => `
                        <span class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-violet-50 text-violet-900 border border-violet-200">
                          🏷️ ${escapeHtml(a)}
                        </span>
                      `).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  showManageMachinesModal(filterWorkAreaId = null) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin เท่านั้นที่สามารถจัดการข้อมูลเครื่องจักรและชุดกุญแจได้', 'info');
      return;
    }

    this.editingMachineId = null;
    this.manageMachinesAreaFilter = filterWorkAreaId || 'ALL';
    const defaultAreaId = filterWorkAreaId
      || this.workAreas.find(w => w.sub_group === 'PD1 Pack' && normalizeAreaMatchKey(w.name) === 'LINEICE')?.id
      || this.workAreas[0]?.id
      || '';

    document.getElementById('manageMachinesModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'manageMachinesModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-3xl w-full shadow-2xl modal-content-animated space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">⚙️ จัดการข้อมูลเครื่องจักร ตำแหน่ง รหัสกุญแจ และอุปกรณ์เสริม</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">เชื่อมโยงเครื่องจักรกับพื้นที่ทำงาน (PD1 / PD2) และรหัสกุญแจจะถูกเพิ่มเข้าคลังอุปกรณ์อัตโนมัติ</p>
          </div>
          <button type="button" onclick="document.getElementById('manageMachinesModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <!-- Add / Edit Machine Form -->
        <form id="machineEditorForm" class="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3" onsubmit="App.handleSaveMachineForm(event)">
          <div class="flex items-center justify-between gap-2">
            <div id="machineFormTitle" class="text-xs font-extrabold text-slate-800">➕ เพิ่มเครื่องจักรใหม่</div>
            <button type="button" id="cancelEditMachineBtn" onclick="App.cancelEditMachine()" class="hidden px-2.5 py-1 text-[11px] font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg">
              ยกเลิกการแก้ไข
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อเครื่องจักร <span class="text-red-500">*</span></label>
              <input type="text" id="machineFormName" required maxlength="150" placeholder="เช่น Weight checker Line Ice" class="w-full px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่ทำงานที่เชื่อมโยง <span class="text-red-500">*</span></label>
              <select id="machineFormWorkAreaId" required class="w-full px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
                ${this.buildWorkAreaSelectOptionsForMachine(defaultAreaId)}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <!-- Maintenance Technician Mapping -->
            <div class="p-3 rounded-xl border border-sky-200 bg-white space-y-2">
              <div class="text-xs font-bold text-slate-800">🔧 ตำแหน่ง: ช่างซ่อมบำรุง</div>
              <div>
                <label class="block text-[11px] font-semibold text-sky-900 mb-1">🔵 กุญแจไฟฟ้า สีฟ้า (คั่นด้วย , หรือขึ้นบรรทัดใหม่)</label>
                <input type="text" id="machineMaintElectric" placeholder="เช่น E 191 (Main Power), E 272, E 188" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono">
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-amber-900 mb-1">🟡 กุญแจลม สีเหลือง (ถ้ามี)</label>
                <input type="text" id="machineMaintPneumatic" placeholder="เช่น V 66, V 102" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono">
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-violet-900 mb-1">🏷️ อุปกรณ์เสริม (ถ้ามี)</label>
                <input type="text" id="machineMaintAccessories" placeholder="เช่น ป้าย" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-violet-500">
              </div>
            </div>

            <!-- Machine Operator Mapping -->
            <div class="p-3 rounded-xl border border-amber-200 bg-white space-y-2">
              <div class="text-xs font-bold text-slate-800">👷 ตำแหน่ง: พนักงานคุมเครื่อง</div>
              <div>
                <label class="block text-[11px] font-semibold text-sky-900 mb-1">🔵 กุญแจไฟฟ้า สีฟ้า (คั่นด้วย , หรือขึ้นบรรทัดใหม่)</label>
                <input type="text" id="machineOpElectric" placeholder="เช่น E 272, E 188" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono">
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-amber-900 mb-1">🟡 กุญแจลม สีเหลือง (ถ้ามี)</label>
                <input type="text" id="machineOpPneumatic" placeholder="เช่น V 102" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono">
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-violet-900 mb-1">🏷️ อุปกรณ์เสริม (ถ้ามี)</label>
                <input type="text" id="machineOpAccessories" placeholder="เช่น ป้าย" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-violet-500">
              </div>
            </div>
          </div>

          <div id="machineRemoveUnusedEqRow" class="hidden p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
            <label class="flex items-start gap-2 text-[11px] font-semibold text-amber-900 cursor-pointer">
              <input type="checkbox" id="machineRemoveUnusedEq" checked class="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500">
              <span>ลบรหัสกุญแจเก่าที่ถอดออกหรือถูกเปลี่ยนรหัส ออกจากคลังสถานีอัตโนมัติ (เฉพาะรหัสที่ไม่มีเครื่องจักรอื่นใช้ร่วมและไม่ได้ถูกล็อกอยู่)</span>
            </label>
          </div>

          <div class="flex items-center justify-end gap-2">
            <button type="submit" id="saveMachineFormBtn" class="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl shadow transition">
              + เพิ่มเครื่องจักร
            </button>
          </div>
        </form>

        <!-- Machine List Filter & Cards -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="text-xs font-bold text-slate-700">รายการเครื่องจักรในระบบ (<span id="manageMachinesCount">${(this.machines || []).length}</span> เครื่อง)</div>
            <select id="manageMachinesAreaFilterSelect" onchange="App.setManageMachinesAreaFilter(this.value)" class="px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold">
              <option value="ALL" ${this.manageMachinesAreaFilter === 'ALL' ? 'selected' : ''}>ทุกพื้นที่การทำงาน</option>
              ${this.workAreas.map(w => `<option value="${escapeHtml(w.id)}" ${this.manageMachinesAreaFilter === w.id ? 'selected' : ''}>${escapeHtml(w.sub_group)} › ${escapeHtml(w.name)}</option>`).join('')}
            </select>
          </div>
          <div id="manageMachinesListContainer">
            ${this.renderManageMachinesModalList()}
          </div>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100">
          <button type="button" onclick="document.getElementById('manageMachinesModal').remove()" class="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800">
            เสร็จสิ้น
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  setManageMachinesAreaFilter(areaId) {
    this.manageMachinesAreaFilter = areaId || 'ALL';
    const listEl = document.getElementById('manageMachinesListContainer');
    if (listEl) listEl.innerHTML = this.renderManageMachinesModalList();
    if (!this.editingMachineId && areaId && areaId !== 'ALL') {
      const formAreaSel = document.getElementById('machineFormWorkAreaId');
      if (formAreaSel) formAreaSel.value = areaId;
    }
  },

  startEditMachine(machineId) {
    const machine = (this.machines || []).find(m => m.id === machineId);
    if (!machine) return;
    this.editingMachineId = machine.id;

    const areaObj = this.findWorkAreaForMachine(machine);
    const maint = (machine.position_mappings || []).find(pm => pm.position_name.includes('ช่าง'));
    const op = (machine.position_mappings || []).find(pm => pm.position_name.includes('พนักงาน'));

    const titleEl = document.getElementById('machineFormTitle');
    const cancelBtn = document.getElementById('cancelEditMachineBtn');
    const saveBtn = document.getElementById('saveMachineFormBtn');
    if (titleEl) titleEl.innerText = `✏️ แก้ไขเครื่องจักร: ${machine.name}`;
    if (cancelBtn) cancelBtn.classList.remove('hidden');
    if (saveBtn) saveBtn.innerText = '✓ บันทึกการแก้ไข';
    document.getElementById('machineRemoveUnusedEqRow')?.classList.remove('hidden');

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val || '';
    };
    setVal('machineFormName', machine.name);
    if (areaObj) setVal('machineFormWorkAreaId', areaObj.id);
    setVal('machineMaintElectric', maint ? (maint.electric_keys || []).join(', ') : '');
    setVal('machineMaintPneumatic', maint ? (maint.pneumatic_keys || []).join(', ') : '');
    setVal('machineMaintAccessories', maint ? (maint.accessories || []).join(', ') : '');
    setVal('machineOpElectric', op ? (op.electric_keys || []).join(', ') : '');
    setVal('machineOpPneumatic', op ? (op.pneumatic_keys || []).join(', ') : '');
    setVal('machineOpAccessories', op ? (op.accessories || []).join(', ') : '');

    document.getElementById('machineFormName')?.focus();
  },

  cancelEditMachine() {
    this.editingMachineId = null;
    const titleEl = document.getElementById('machineFormTitle');
    const cancelBtn = document.getElementById('cancelEditMachineBtn');
    const saveBtn = document.getElementById('saveMachineFormBtn');
    if (titleEl) titleEl.innerText = '➕ เพิ่มเครื่องจักรใหม่';
    if (cancelBtn) cancelBtn.classList.add('hidden');
    if (saveBtn) saveBtn.innerText = '+ เพิ่มเครื่องจักร';
    document.getElementById('machineRemoveUnusedEqRow')?.classList.add('hidden');

    ['machineFormName', 'machineMaintElectric', 'machineMaintPneumatic', 'machineMaintAccessories', 'machineOpElectric', 'machineOpPneumatic', 'machineOpAccessories'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  },

  async handleSaveMachineForm(e) {
    e.preventDefault();
    if (!this.isAdmin()) return;

    const name = (document.getElementById('machineFormName')?.value || '').trim();
    const workAreaId = document.getElementById('machineFormWorkAreaId')?.value || '';
    if (!name || !workAreaId) {
      this.showToast('กรุณาระบุชื่อเครื่องจักรและพื้นที่ทำงานที่เชื่อมโยง', 'info');
      return;
    }

    const positionMappings = [];
    const maintElectric = splitKeyInputList(document.getElementById('machineMaintElectric')?.value);
    const maintPneumatic = splitKeyInputList(document.getElementById('machineMaintPneumatic')?.value);
    const maintAcc = splitKeyInputList(document.getElementById('machineMaintAccessories')?.value);
    if (maintElectric.length > 0 || maintPneumatic.length > 0) {
      positionMappings.push({
        position_name: 'ช่างซ่อมบำรุง',
        electric_keys: maintElectric,
        pneumatic_keys: maintPneumatic,
        accessories: maintAcc
      });
    }

    const opElectric = splitKeyInputList(document.getElementById('machineOpElectric')?.value);
    const opPneumatic = splitKeyInputList(document.getElementById('machineOpPneumatic')?.value);
    const opAcc = splitKeyInputList(document.getElementById('machineOpAccessories')?.value);
    if (opElectric.length > 0 || opPneumatic.length > 0) {
      positionMappings.push({
        position_name: 'พนักงานคุมเครื่อง',
        electric_keys: opElectric,
        pneumatic_keys: opPneumatic,
        accessories: opAcc
      });
    }

    if (positionMappings.length === 0) {
      this.showToast('กรุณาระบุรหัสกุญแจอย่างน้อย 1 ตำแหน่ง (ช่างซ่อมบำรุง หรือ พนักงานคุมเครื่อง)', 'info');
      return;
    }

    const btn = document.getElementById('saveMachineFormBtn');
    const prevLabel = btn ? btn.innerText : '';
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังบันทึก...';
    }

    try {
      const payload = { name, work_area_id: workAreaId, position_mappings: positionMappings };
      if (this.editingMachineId) {
        payload.remove_unused_equipment = Boolean(document.getElementById('machineRemoveUnusedEq')?.checked);
      }
      const res = this.editingMachineId
        ? await window.ApiClient.updateMachine(this.editingMachineId, payload)
        : await window.ApiClient.createMachine(payload);

      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถบันทึกข้อมูลเครื่องจักรได้', 'info');
        return;
      }

      this.showToast(res.message || 'บันทึกข้อมูลเครื่องจักรสำเร็จ', 'success');
      this.cancelEditMachine();
      if (res.machine) {
        this.upsertMachineLocal(res.machine);
      }
      if (Array.isArray(res.createdEquipment) && res.createdEquipment.length > 0) {
        this.mergeEquipmentUpdates(res.createdEquipment);
      }
      if (Array.isArray(res.removedEquipmentIds) && res.removedEquipmentIds.length > 0) {
        const removedSet = new Set(res.removedEquipmentIds);
        this.equipment = (this.equipment || []).filter(item => !removedSet.has(item.id));
      } else if (Array.isArray(res.removedEquipmentCodes) && res.removedEquipmentCodes.length > 0) {
        const removedCodeSet = new Set(res.removedEquipmentCodes);
        this.equipment = (this.equipment || []).filter(item => !removedCodeSet.has(item.lototo_code));
      }
      this.saveLocalCache();

      const listEl = document.getElementById('manageMachinesListContainer');
      if (listEl) listEl.innerHTML = this.renderManageMachinesModalList();
      const countEl = document.getElementById('manageMachinesCount');
      if (countEl) countEl.innerText = String((this.machines || []).length);

      if (this.currentTab === 'request') {
        this.refreshRequestMachineOptions(res.machine ? res.machine.id : null);
      } else if (this.currentTab === 'areas') {
        this.renderWorkAreasPage(document.getElementById('mainContent'));
      } else if (this.currentTab === 'dashboard') {
        this.renderDashboard(document.getElementById('mainContent'));
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = this.editingMachineId ? '✓ บันทึกการแก้ไข' : (prevLabel || '+ เพิ่มเครื่องจักร');
      }
    }
  },

  openDeleteMachineModal(machineId) {
    if (!this.isAdmin()) return;
    const machine = (this.machines || []).find(m => m.id === machineId);
    if (!machine) return;

    document.getElementById('deleteMachineModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'deleteMachineModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">ยืนยันการลบเครื่องจักร</h3>
          <button type="button" onclick="document.getElementById('deleteMachineModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="space-y-2 text-xs text-slate-600">
          <p>คุณต้องการลบข้อมูลเครื่องจักรและชุดกุญแจที่เชื่อมโยงนี้ใช่หรือไม่?</p>
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
            <div class="text-[11px] text-rose-600 font-semibold">${escapeHtml(machine.work_area_label || `${machine.work_area_group} / ${machine.work_area_sub}`)}</div>
            <div class="text-sm font-bold mt-0.5">${escapeHtml(machine.name)}</div>
          </div>
          <p class="text-[11px] text-slate-400">หมายเหตุ: ประวัติการยืมกุญแจที่บันทึกไว้แล้วจะยังคงอยู่ในระบบตามปกติ</p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('deleteMachineModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button type="button" id="confirmDeleteMachineBtn" onclick="App.confirmDeleteMachine('${escapeHtml(machine.id)}')" class="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow">
            🗑️ ยืนยันการลบ
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async confirmDeleteMachine(machineId) {
    if (!this.isAdmin()) return;
    const btn = document.getElementById('confirmDeleteMachineBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'กำลังลบ...';
    }

    try {
      const res = await window.ApiClient.deleteMachine(machineId);
      if (!res.success) {
        this.showToast(res.message || 'ไม่สามารถลบเครื่องจักรได้', 'info');
        return;
      }

      document.getElementById('deleteMachineModal')?.remove();
      if (this.editingMachineId === machineId) this.cancelEditMachine();
      this.showToast(res.message || 'ลบเครื่องจักรเรียบร้อยแล้ว', 'success');
      this.machines = this.machines.filter(m => m.id !== machineId);
      this.saveLocalCache();

      const listEl = document.getElementById('manageMachinesListContainer');
      if (listEl) listEl.innerHTML = this.renderManageMachinesModalList();
      const countEl = document.getElementById('manageMachinesCount');
      if (countEl) countEl.innerText = String((this.machines || []).length);

      if (this.currentTab === 'request') {
        this.refreshRequestMachineOptions(this.requestSelectedMachineId === machineId ? '' : this.requestSelectedMachineId);
      } else if (this.currentTab === 'areas') {
        this.renderWorkAreasPage(document.getElementById('mainContent'));
      } else if (this.currentTab === 'dashboard') {
        this.renderDashboard(document.getElementById('mainContent'));
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '🗑️ ยืนยันการลบ';
      }
    }
  },

  showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const bg = type === 'success' ? 'bg-slate-900 text-amber-400 border-amber-500' : 'bg-slate-900 text-white border-slate-700';
    toast.className = `fixed top-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-2xl border text-xs md:text-sm font-semibold flex items-center gap-2 transform transition-all duration-300 translate-y-0 ${bg}`;
    toast.innerHTML = `<span>${type === 'success' ? '✓' : 'ℹ️'}</span> <span>${escapeHtml(message)}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }
};

window.App = App;
