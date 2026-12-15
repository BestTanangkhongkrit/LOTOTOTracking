/**
 * LOTOTO Safety Management Web Application - Main Controller
 * 
 * Logic & Processing: English
 * UI & Presentation: Thai (ภาษาไทย)
 */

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
  // Initialize App
  await App.init();
});

const App = {
  currentUser: null,
  currentTab: 'dashboard',
  equipment: [],
  requests: [],
  users: [],
  selectedPhotoBase64: null,
  selectedPhotoName: null,
  activeFilter: 'ALL',

  async init() {
    // Check backend connection
    await window.ApiClient.checkConnection();
    this.updateConnectionBadge();

    // Load initial data first so user migration/role updates apply
    await this.refreshData();

    // Check saved session & sync with latest user list
    const savedUser = localStorage.getItem('lototo_current_user');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        this.currentUser = this.users.find(u => u.id === parsed.id) || parsed;
        if (this.currentUser.role === 'APPROVER') this.currentUser.role = 'ADMIN';
      } catch (e) {
        this.currentUser = null;
      }
    }

    if (!this.currentUser) {
      this.currentUser = this.users[0] || {
        id: 'USR-001',
        username: 'somchai_op',
        name: 'สมชาย มั่นคง',
        position: 'ช่างซ่อมบำรุงเครื่องกลอาวุโส',
        responsible_area: 'แผนกซ่อมบำรุง (Maintenance Team A)',
        role: 'OPERATOR'
      };
    }
    localStorage.setItem('lototo_current_user', JSON.stringify(this.currentUser));

    // Setup Event Listeners
    this.setupEventListeners();

    // Render initial view
    this.renderHeader();
    this.navigateTo(this.currentTab);
  },

  isAdmin(user = this.currentUser) {
    return Boolean(user && user.role === 'ADMIN');
  },

  async refreshData() {
    this.equipment = await window.ApiClient.getEquipment();
    this.requests = await window.ApiClient.getRequests();
    this.users = await window.ApiClient.getUsers();
  },

  updateConnectionBadge() {
    const badge = document.getElementById('backendStatusBadge');
    if (!badge) return;
    if (window.ApiClient.isBackendConnected) {
      badge.innerHTML = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 border border-emerald-300">
        <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
        REST API & Azure Connected
      </span>`;
    } else {
      badge.innerHTML = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border border-amber-300" title="โหมด Standalone / Offline Storage พร้อม Azure Storage Simulation">
        <span class="w-2 h-2 rounded-full bg-amber-500"></span>
        Standalone Mode (พร้อม Azure Mock)
      </span>`;
    }
  },

  renderHeader() {
    const userDisplay = document.getElementById('currentUserDisplay');
    const roleBadge = document.getElementById('currentRoleBadge');
    const admin = this.isAdmin();

    // Show/Hide Approval Center nav buttons (Admin only: หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE)
    document.querySelectorAll('[data-nav="approvals"]').forEach(btn => {
      if (admin) {
        btn.classList.remove('hidden');
        if (btn.closest('.mobile-bottom-nav')) btn.classList.add('flex');
      } else {
        btn.classList.add('hidden');
        btn.classList.remove('flex');
      }
    });
    const mobileGrid = document.getElementById('mobileBottomNavGrid');
    if (mobileGrid) {
      mobileGrid.classList.toggle('grid-cols-5', admin);
      mobileGrid.classList.toggle('grid-cols-4', !admin);
    }

    if (!userDisplay || !this.currentUser) return;

    const rolePill = admin
      ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-400/40 text-[9px] font-bold">ADMIN</span>'
      : '<span class="ml-1 px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/40 text-[9px] font-bold">OPERATOR</span>';

    userDisplay.innerHTML = `
      <div class="text-right">
        <div class="font-semibold text-white text-sm leading-tight">${this.currentUser.name} ${rolePill}</div>
        <div class="text-xs text-slate-400">${this.currentUser.position} • ${this.currentUser.responsible_area}</div>
      </div>
    `;

    const roleMap = {
      'OPERATOR': { label: 'ผู้ปฏิบัติงาน / ผู้ขอยืม (Operator)', color: 'bg-blue-100 text-blue-800 border-blue-200' },
      'ADMIN': { label: 'Admin (หัวหน้างาน / เจ้าของพื้นที่ / SHE)', color: 'bg-purple-100 text-purple-800 border-purple-200' }
    };
    const r = roleMap[this.currentUser.role] || roleMap['OPERATOR'];
    if (roleBadge) {
      roleBadge.className = `px-2.5 py-0.5 rounded-full text-xs font-medium border ${r.color}`;
      roleBadge.innerText = r.label;
    }
  },

  setupEventListeners() {
    // Navigation buttons
    document.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const tab = btn.getAttribute('data-nav');
        this.navigateTo(tab);
      });
    });

    // Quick Switch Role button
    const switchRoleBtn = document.getElementById('switchRoleBtn');
    if (switchRoleBtn) {
      switchRoleBtn.addEventListener('click', () => this.showSwitchUserModal());
    }

    // Export SQL button
    const exportSqlBtn = document.getElementById('exportSqlBtn');
    if (exportSqlBtn) {
      exportSqlBtn.addEventListener('click', () => this.showExportSqlModal());
    }
  },

  navigateTo(tab) {
    if (tab === 'approvals' && !this.isAdmin()) {
      this.showToast('ศูนย์การอนุมัติเข้าถึงได้เฉพาะ Admin (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้น', 'info');
      tab = 'dashboard';
    }
    this.currentTab = tab;

    // Update active nav styling
    document.querySelectorAll('[data-nav]').forEach(btn => {
      const target = btn.getAttribute('data-nav');
      if (target === tab) {
        btn.classList.add('text-amber-500', 'font-bold');
        btn.classList.remove('text-slate-500');
        const iconContainer = btn.querySelector('.nav-icon-container');
        if (iconContainer) iconContainer.classList.add('bg-amber-100', 'text-amber-600');
      } else {
        btn.classList.remove('text-amber-500', 'font-bold');
        btn.classList.add('text-slate-500');
        const iconContainer = btn.querySelector('.nav-icon-container');
        if (iconContainer) iconContainer.classList.remove('bg-amber-100', 'text-amber-600');
      }
    });

    const container = document.getElementById('mainContent');
    if (!container) return;

    window.scrollTo({ top: 0, behavior: 'smooth' });

    switch (tab) {
      case 'dashboard':
        this.renderDashboard(container);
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
      case 'login':
        this.renderAuthPage(container);
        break;
      default:
        this.renderDashboard(container);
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

    container.innerHTML = `
      <div class="space-y-6">
        <!-- Top Banner / Safety Notice -->
        <div class="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white rounded-2xl p-5 shadow-xl border border-slate-700 relative overflow-hidden">
          <div class="absolute -right-6 -bottom-6 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl"></div>
          <div class="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 class="text-xl md:text-2xl font-bold tracking-tight">ระบบบริหารจัดการความปลอดภัย LOTOTO</h1>
            </div>
            <div class="flex items-center gap-2">
              <button onclick="App.navigateTo('request')" class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shadow-lg transition flex items-center gap-2 text-sm">
                <span>➕</span> ขออนุมัติยืม LOTOTO
              </button>
            </div>
          </div>
        </div>

        <!-- Metric KPI Cards (Responsive Grid: 2 cols on mobile, 4 cols on desktop) -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          <!-- Total Equipment -->
          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">อุปกรณ์ LOTOTO ทั้งหมด</span>
              <span class="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-sm font-bold">🔐</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold text-slate-800">${totalEq} <span class="text-xs font-normal text-slate-500">ชิ้น</span></div>
            <div class="mt-1 text-xs text-emerald-600 font-medium">พร้อมใช้งาน ${availableEq} ชิ้น</div>
          </div>

          <!-- Active Locked / In-Use -->
          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">กำลังล็อกตัดแยก (LOCKED)</span>
              <span class="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center text-sm font-bold">⛔</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold text-amber-600">${lockedEq} <span class="text-xs font-normal text-slate-500">จุด</span></div>
            <div class="mt-1 text-xs text-slate-500 font-medium">ถูกยืมรอติดตั้ง ${borrowedEq} ชิ้น</div>
          </div>

          <!-- Pending Approvals -->
          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card ${this.isAdmin() ? 'cursor-pointer' : ''}" ${this.isAdmin() ? `onclick="App.navigateTo('approvals')"` : ''}>
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">คำขอรอการอนุมัติ</span>
              <span class="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center text-sm font-bold ${pendingReqs > 0 ? 'animate-pulse' : ''}">⏳</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold ${pendingReqs > 0 ? 'text-rose-600' : 'text-slate-800'}">
              ${pendingReqs} <span class="text-xs font-normal text-slate-500">รายการ</span>
            </div>
            <div class="mt-1 text-xs text-rose-500 font-medium">${pendingReqs > 0 ? 'รอ Admin (หัวหน้างาน/เจ้าของพื้นที่/SHE) อนุมัติ' : 'ไม่มีคำขอคั่งค้าง'}</div>
          </div>

          <!-- Active Permits -->
          <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm lototo-card">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">งานที่ได้รับอนุมัติแล้ว</span>
              <span class="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm font-bold">✅</span>
            </div>
            <div class="mt-2 text-2xl font-extrabold text-emerald-600">${approvedReqs} <span class="text-xs font-normal text-slate-500">งาน</span></div>
            <div class="mt-1 text-xs text-emerald-600 font-medium">ความปลอดภัย 100% Zero Accident</div>
          </div>
        </div>

        <!-- Equipment Inventory Status Grid -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 class="text-base md:text-lg font-bold text-slate-800">สถานะอุปกรณ์ LOTOTO ในคลังสถานี</h2>
              <p class="text-xs text-slate-500">แสดงรายการและสถานะของอุปกรณ์แบบเรียลไทม์</p>
            </div>
            <div class="flex items-center gap-2">
              <button onclick="App.showAddEquipmentModal()" class="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition">
                + เพิ่มอุปกรณ์
              </button>
            </div>
          </div>

          ${this.equipment.length === 0 ? `
            <div class="text-center py-8 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <div class="text-3xl mb-2">🔐</div>
              <div class="text-sm font-semibold text-slate-600">ยังไม่มีรายการอุปกรณ์ LOTOTO ในคลังสถานี</div>
              <button onclick="App.showAddEquipmentModal()" class="mt-3 px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow transition">
                + เพิ่มอุปกรณ์ LOTOTO
              </button>
            </div>
          ` : `
            <!-- Equipment Cards Grid (Responsive) -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              ${this.equipment.map(eq => {
                const statusInfo = window.LototoCalculationEngine 
                  ? window.LototoCalculationEngine.translateEquipmentStatus(eq.equipment_status)
                  : { labelTh: eq.equipment_status, bg: 'bg-gray-100 text-gray-800' };

                return `
                  <div class="border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between hover:border-amber-300 transition bg-slate-50/50">
                    <div>
                      <div class="flex items-start justify-between gap-2">
                        <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">${eq.lototo_code}</span>
                        <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${statusInfo.bg}">
                          ${statusInfo.labelTh}
                        </span>
                      </div>
                      <div class="font-bold text-slate-800 text-sm mt-2 line-clamp-1">${eq.name}</div>
                      <div class="text-xs text-slate-500 mt-1 flex items-center gap-1">
                        <span>📍 ${eq.storage_location}</span>
                      </div>
                      ${eq.current_borrower_name ? `
                        <div class="text-[11px] bg-amber-50 text-amber-800 px-2 py-1 rounded mt-2 border border-amber-200">
                          ผู้ยืม: <strong>${eq.current_borrower_name}</strong>
                        </div>
                      ` : ''}
                    </div>
                    <div class="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-400">
                      <span>ประเภท: ${eq.category}</span>
                      <button onclick="App.openRequestForEquipment('${eq.lototo_code}')" class="text-amber-600 font-bold hover:underline" ${eq.equipment_status !== 'AVAILABLE' ? 'disabled style="opacity:0.4;cursor:not-allowed"' : ''}>
                        ขอยืมชิ้นนี้ &rarr;
                      </button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <!-- Recent Isolation Jobs Table -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h2 class="text-base md:text-lg font-bold text-slate-800">รายการคำขอและงานตัดแยกพลังงานล่าสุด</h2>
              <p class="text-xs text-slate-500">ผลการคำนวณระยะเวลาและความเสี่ยงด้านความปลอดภัย</p>
            </div>
            ${this.isAdmin() ? `
              <button onclick="App.navigateTo('approvals')" class="text-xs text-amber-600 font-bold hover:underline">
                เข้าศูนย์การอนุมัติ &rarr;
              </button>
            ` : `
              <span class="text-[11px] text-slate-400">เฉพาะ Admin อนุมัติ</span>
            `}
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs md:text-sm">
              <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200">
                <tr>
                  <th class="py-3 px-3">เลขที่ / วันที่</th>
                  <th class="py-3 px-3">ผู้ขอใช้งาน (ชื่อ/ตำแหน่ง)</th>
                  <th class="py-3 px-3">พื้นที่ / จุดปฏิบัติงาน</th>
                  <th class="py-3 px-3">รหัส LOTOTO</th>
                  <th class="py-3 px-3">คำนวณเวลา & ความเสี่ยง</th>
                  <th class="py-3 px-3">สถานะคำขอ</th>
                  <th class="py-3 px-3 text-right">ดำเนินการ</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${this.requests.slice(0, 5).map(req => {
                  const statusInfo = window.LototoCalculationEngine 
                    ? window.LototoCalculationEngine.translateApprovalStatus(req.approval_status)
                    : { labelTh: req.approval_status, bg: 'bg-gray-100 text-gray-800' };

                  // Run English calculation for display
                  const dur = window.LototoCalculationEngine
                    ? window.LototoCalculationEngine.calculateIsolationDuration(req.start_time, req.expected_end_time)
                    : { calculation: { totalDurationHours: req.estimated_duration_hours || 4 }, resultTh: { formattedDuration: `${req.estimated_duration_hours} ชม.` } };

                  return `
                    <tr class="hover:bg-slate-50/80 transition">
                      <td class="py-3 px-3">
                        <div class="font-bold text-slate-800 font-mono text-xs">${req.request_number}</div>
                        <div class="text-[11px] text-slate-400">${new Date(req.created_at).toLocaleDateString('th-TH')}</div>
                      </td>
                      <td class="py-3 px-3">
                        <div class="font-semibold text-slate-800">${req.name}</div>
                        <div class="text-[11px] text-slate-500">${req.position}</div>
                      </td>
                      <td class="py-3 px-3">
                        <div class="font-medium text-slate-700">${req.target_machine_tag}</div>
                        <div class="text-[11px] text-slate-500">${req.responsible_area}</div>
                      </td>
                      <td class="py-3 px-3">
                        <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                          ${req.lototo_code}
                        </span>
                      </td>
                      <td class="py-3 px-3">
                        <div class="text-xs font-medium text-slate-700">${dur.resultTh ? dur.resultTh.formattedDuration : req.estimated_duration_hours + ' ชม.'}</div>
                        <span class="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ${req.risk_level === 'HIGH' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}">
                          Risk: ${req.risk_score || 30}/100 (${req.risk_level || 'LOW'})
                        </span>
                      </td>
                      <td class="py-3 px-3">
                        <span class="inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${statusInfo.bg}">
                          ${statusInfo.labelTh}
                        </span>
                      </td>
                      <td class="py-3 px-3 text-right">
                        <button onclick="App.showRequestDetailModal('${req.id}')" class="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition">
                          ดูรายละเอียด
                        </button>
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
  // 2. REQUEST APPROVAL VIEW (หน้าการขออนุมัติ)
  // --------------------------------------------------------------------------
  renderRequestForm(container, preselectedLototoCode = null) {
    const availableEquipment = this.equipment.filter(e => e.equipment_status === 'AVAILABLE');

    // Default time: now + 4 hours
    const now = new Date();
    const end = new Date(now.getTime() + (4 * 60 * 60 * 1000));
    const nowLocalIso = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const endLocalIso = new Date(end.getTime() - end.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

    container.innerHTML = `
      <div class="max-w-3xl mx-auto space-y-6">
        <!-- Form Header -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <h1 class="text-lg md:text-xl font-bold text-slate-800">แบบฟอร์มการขออนุมัติยืมและตัดแยกพลังงาน LOTOTO</h1>
            <p class="text-xs text-slate-500 mt-1">กรอกข้อมูลเพื่อส่งให้หัวหน้างาน/จป. พิจารณาอนุมัติตามขั้นตอนความปลอดภัย</p>
          </div>
          <button onclick="App.navigateTo('dashboard')" class="text-xs text-slate-500 hover:text-slate-800 font-semibold px-3 py-1.5 bg-slate-100 rounded-lg">
            &larr; กลับหน้าหลัก
          </button>
        </div>

        <form id="lototoRequestForm" class="space-y-6" onsubmit="App.handleRequestSubmit(event)">
          <!-- Section 1: ข้อมูลผู้ขอ (Name, Position, Responsible Area) -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center gap-2 border-b border-slate-100 pb-3">
              <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">1</span>
              <h2 class="font-bold text-slate-800 text-sm md:text-base">ข้อมูลผู้ขอใช้งาน (Requester Profile)</h2>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อ - นามสกุล <span class="text-red-500">*</span></label>
                <input type="text" id="reqName" required value="${this.currentUser.name}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50">
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง <span class="text-red-500">*</span></label>
                <input type="text" id="reqPosition" required value="${this.currentUser.position}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50">
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่รับผิดชอบ <span class="text-red-500">*</span></label>
                <input type="text" id="reqArea" required value="${this.currentUser.responsible_area}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50">
              </div>
            </div>
          </div>

          <!-- Section 2: เลือกอุปกรณ์ LOTOTO ที่ยืม (รหัส LOTOTO) -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">2</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">อุปกรณ์ LOTOTO ที่ต้องการยืม (Equipment Selection)</h2>
              </div>
              <button type="button" onclick="App.showAddEquipmentModal()" class="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition">
                + เพิ่มอุปกรณ์
              </button>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">รหัส LOTOTO และชื่ออุปกรณ์ <span class="text-red-500">*</span></label>
              <select id="reqLototoCode" required class="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white" onchange="App.handleEquipmentSelectChange(this.value)">
                <option value="">${this.equipment.length === 0 ? '-- ยังไม่มีอุปกรณ์ในคลัง (กด + เพิ่มอุปกรณ์ ด้านขวาบน) --' : '-- กรุณาเลือกรหัสอุปกรณ์ LOTOTO --'}</option>
                ${this.equipment.map(eq => `
                  <option value="${eq.lototo_code}" ${preselectedLototoCode === eq.lototo_code ? 'selected' : ''} ${eq.equipment_status !== 'AVAILABLE' ? 'disabled' : ''}>
                    ${eq.lototo_code} - ${eq.name} (${eq.equipment_status === 'AVAILABLE' ? 'พร้อมใช้งาน' : 'ไม่ว่าง: ' + eq.equipment_status})
                  </option>
                `).join('')}
              </select>
            </div>

            <!-- Selected Equipment Quick Card -->
            <div id="selectedEquipmentPreview" class="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 hidden">
              <!-- Dynamically populated -->
            </div>
          </div>

          <!-- Section 3: รายละเอียดเครื่องจักรและแหล่งพลังงาน -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center gap-2 border-b border-slate-100 pb-3">
              <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">3</span>
              <h2 class="font-bold text-slate-800 text-sm md:text-base">รายละเอียดหน้างานและชนิดพลังงานอันตราย</h2>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">หมายเลขเครื่องจักร / Tag No. <span class="text-red-500">*</span></label>
                <input type="text" id="reqMachineTag" required placeholder="เช่น PUMP-P102, MCC-PANEL-03, V-105" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">เหตุผลและลักษณะงานซ่อมบำรุง <span class="text-red-500">*</span></label>
                <input type="text" id="reqWorkDesc" required placeholder="เช่น ซ่อมเปลี่ยนซีลปั๊ม, บำรุงรักษามอเตอร์ประจำปี" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>
            </div>

            <!-- Hazardous Energy Types Checkboxes -->
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-2">ชนิดของพลังงานที่ต้องตัดแยก (Hazardous Energy Sources) <span class="text-red-500">*</span></label>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs" onchange="App.triggerLiveCalculation()">
                <label class="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer transition">
                  <input type="checkbox" name="energyType" value="Electrical" class="w-4 h-4 rounded text-amber-600 focus:ring-amber-500" checked>
                  <span class="font-medium text-slate-800">⚡ ไฟฟ้า (Electrical)</span>
                </label>
                <label class="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer transition">
                  <input type="checkbox" name="energyType" value="Pneumatic" class="w-4 h-4 rounded text-amber-600 focus:ring-amber-500">
                  <span class="font-medium text-slate-800">💨 ลม / นิวแมติก (Pneumatic)</span>
                </label>
              </div>
            </div>
          </div>

          <!-- Section 4: กำหนดเวลาและผลการคำนวณภาษาอังกฤษ (English Calculation Engine) -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">4</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">กำหนดวันเวลา และผลคำนวณความปลอดภัย</h2>
              </div>
              <span class="text-[11px] font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded">English Engine</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">วันเวลาเริ่มตัดแยกพลังงาน <span class="text-red-500">*</span></label>
                <input type="datetime-local" id="reqStartTime" required value="${nowLocalIso}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500" onchange="App.triggerLiveCalculation()">
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">วันเวลาคาดว่าจะแล้วเสร็จ <span class="text-red-500">*</span></label>
                <input type="datetime-local" id="reqEndTime" required value="${endLocalIso}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500" onchange="App.triggerLiveCalculation()">
              </div>
            </div>

            <!-- Live Calculation Output Banner -->
            <div id="liveCalculationCard" class="p-4 rounded-xl bg-gradient-to-r from-slate-50 to-amber-50/40 border border-slate-200">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div class="text-xs text-slate-500 font-medium">ระยะเวลาตัดแยกที่คำนวณได้:</div>
                  <div id="calcDurationDisplay" class="text-lg font-bold text-slate-800 mt-0.5">4 ชั่วโมง 00 นาที</div>
                  <div class="text-[11px] text-slate-400">Total Duration: 4.00 Hours</div>
                </div>
                <div>
                  <div class="text-xs text-slate-500 font-medium">ระดับความเสี่ยง (Safety Risk Score):</div>
                  <div id="calcRiskDisplay" class="flex items-center gap-2 mt-0.5">
                    <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                      30 / 100 (ความเสี่ยงปานกลาง)
                    </span>
                  </div>
                  <div id="calcGuidelineDisplay" class="text-[11px] text-slate-600 mt-1">
                    ระบายแรงดันตกค้าง (Bleed-off) และแขวนป้ายเตือน Danger Tag ให้ครบถ้วน
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Section 5: รูปถ่ายจุดตัดแยกบน Microsoft Azure Blob Storage -->
          <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">5</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">รูปถ่ายจุดตัดแยกพลังงาน</h2>
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">แนบรูปถ่ายจุดล็อกหน้างาน / ป้ายเตือน (รองรับกล้องมือถือ)</label>
              <div class="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-slate-300 border-dashed rounded-xl hover:border-amber-400 transition bg-slate-50/50">
                <div class="space-y-2 text-center">
                  <div class="text-3xl">📷</div>
                  <div class="flex text-xs text-slate-600 justify-center">
                    <label for="reqPhotoInput" class="relative cursor-pointer bg-white rounded-md font-semibold text-amber-600 hover:text-amber-500 px-2 py-1 shadow-sm border border-slate-200">
                      <span>ถ่ายภาพหรือเลือกไฟล์</span>
                      <input id="reqPhotoInput" type="file" accept="image/*" class="sr-only" onchange="App.handlePhotoSelected(event)">
                    </label>
                  </div>
                  <p class="text-[11px] text-slate-400">PNG, JPG, HEIC สูงสุด 10MB</p>
                </div>
              </div>
            </div>

            <!-- Image preview & Azure URL Simulator -->
            <div id="photoPreviewContainer" class="hidden p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div class="flex items-center gap-3">
                <img id="photoPreviewImg" src="" alt="Isolation Preview" class="w-20 h-20 object-cover rounded-lg border border-slate-300">
                <div class="text-xs space-y-1">
                  <div class="font-bold text-slate-800" id="photoFileName">photo.jpg</div>
                  <div class="text-[11px] text-blue-600 font-mono break-all" id="azureBlobUrlDisplay">
                    https://stglototoprod.blob.core.windows.net/lototo-isolation-photos/...
                  </div>
                  <div class="text-[11px] text-emerald-600 font-semibold">✓ พร้อมส่งขึ้น Cloud Container เรียบร้อย</div>
                </div>
              </div>
            </div>
          </div>

          <!-- Section 6: ลายมือชื่อผู้ขอยืม และ ผู้อนุญาต (อยู่หน้าเดียวกัน) -->
          <div id="borrowerSignatureSection" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center">6</span>
                <h2 class="font-bold text-slate-800 text-sm md:text-base">ลงลายมือชื่อผู้ขอยืม และ ผู้อนุญาต</h2>
              </div>
              <span class="text-[11px] text-slate-500">ลงนามพร้อมกันในหน้านี้ได้เลย</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Left: Borrower Signature -->
              <div class="p-4 rounded-xl border border-amber-200 bg-amber-50/30 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-800">✍️ ลายมือชื่อผู้ขอยืม <span class="text-red-500">*</span></span>
                  <span id="borrowerSignStatus" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">ยังไม่ได้เซ็นชื่อ</span>
                </div>
                <div class="flex items-center justify-between text-xs text-slate-600">
                  <span>ผู้ขอยืม: <strong id="borrowerSignNamePreview" class="text-slate-800">${this.currentUser.name}</strong></span>
                  <button type="button" onclick="SignaturePadManager.clear('borrowerSignatureCanvas')" class="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition">
                    🗑️ ล้างลายเซ็น
                  </button>
                </div>
                <canvas id="borrowerSignatureCanvas" width="600" height="180" style="touch-action: none;" class="w-full h-36 bg-white rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-400 cursor-crosshair transition"></canvas>
                <p class="text-[11px] text-slate-500 text-center">บังคับลงลายมือชื่อผู้ขอยืมก่อนส่งคำขอ</p>
              </div>

              <!-- Right: Authorizer Signature -->
              <div class="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-800">✍️ ลายมือชื่อผู้อนุญาต (หัวหน้างาน / เจ้าของพื้นที่)</span>
                  <span id="authorizerSignStatus" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">ยังไม่ได้เซ็นชื่อ</span>
                </div>
                <div class="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <select id="reqAuthorizerId" class="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
                    ${(() => {
                      const list = this.users.filter(u => u.role === 'ADMIN' && (u.position.includes('หัวหน้างาน') || u.position.includes('เจ้าของพื้นที่')));
                      const opts = list.length > 0 ? list : this.users.filter(u => u.role === 'ADMIN');
                      return opts.map(u => `<option value="${u.id}" ${this.currentUser.id === u.id ? 'selected' : ''}>${u.name} (${u.position})</option>`).join('');
                    })()}
                  </select>
                  <button type="button" onclick="SignaturePadManager.clear('authorizerSignatureCanvas')" class="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition shrink-0">
                    🗑️ ล้างลายเซ็น
                  </button>
                </div>
                <canvas id="authorizerSignatureCanvas" width="600" height="180" style="touch-action: none;" class="w-full h-36 bg-white rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-400 cursor-crosshair transition"></canvas>
                <input type="text" id="reqAuthorizerComment" placeholder="หมายเหตุหัวหน้างาน / เจ้าของพื้นที่ (ถ้ามี)" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
                <p class="text-[11px] text-slate-500 text-center">หากหัวหน้างาน / เจ้าของพื้นที่เซ็นในหน้านี้ ระบบจะอนุมัติทันที (หรือเว้นว่างเพื่อรออนุมัติ)</p>
              </div>
            </div>
          </div>

          <!-- Submit Buttons -->
          <div class="flex items-center justify-end gap-3 pt-2">
            <button type="button" onclick="App.navigateTo('dashboard')" class="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition">
              ยกเลิก
            </button>
            <button type="submit" id="submitReqBtn" class="px-6 py-2.5 text-sm font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl shadow-lg transition flex items-center gap-2">
              <span>🚀 ยืนยันการส่งคำขออนุมัติ</span>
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
        const preview = document.getElementById('borrowerSignNamePreview');
        if (preview) preview.innerText = ev.target.value || '-';
      });
    }

    if (preselectedLototoCode) {
      this.handleEquipmentSelectChange(preselectedLototoCode);
    }
    this.triggerLiveCalculation();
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
          <span class="font-bold text-slate-800">${eq.name}</span>
          <span class="text-slate-500 ml-2">(${eq.category} • สี: ${eq.color})</span>
          <div class="text-slate-400 mt-0.5">จัดเก็บ: ${eq.storage_location}</div>
        </div>
        <span class="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-slate-200 text-slate-700">${eq.lototo_code}</span>
      </div>
    `;
    this.triggerLiveCalculation();
  },

  handlePhotoSelected(event) {
    const file = event.target.files[0];
    if (!file) return;

    this.selectedPhotoName = file.name;
    const reader = new FileReader();
    reader.onload = (e) => {
      this.selectedPhotoBase64 = e.target.result;
      const container = document.getElementById('photoPreviewContainer');
      const img = document.getElementById('photoPreviewImg');
      const nameElem = document.getElementById('photoFileName');
      const urlDisplay = document.getElementById('azureBlobUrlDisplay');

      if (container && img && nameElem && urlDisplay) {
        container.classList.remove('hidden');
        img.src = this.selectedPhotoBase64;
        nameElem.innerText = file.name;

        const code = document.getElementById('reqLototoCode')?.value || 'LOTO';
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        urlDisplay.innerText = `https://stglototoprod.blob.core.windows.net/lototo-isolation-photos/${code.toLowerCase()}_${Date.now()}_${cleanName}`;
      }
    };
    reader.readAsDataURL(file);
  },

  triggerLiveCalculation() {
    const startInput = document.getElementById('reqStartTime');
    const endInput = document.getElementById('reqEndTime');
    if (!startInput || !endInput) return;

    const startVal = startInput.value;
    const endVal = endInput.value;
    if (!startVal || !endVal) return;

    // Collect energies
    const energyCheckboxes = document.querySelectorAll('input[name="energyType"]:checked');
    const energies = Array.from(energyCheckboxes).map(c => c.value);

    // Call English calculation engine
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
            ${risk.resultTh.scoreLabel} (${risk.resultTh.riskLevelTh})
          </span>
        `;
      }
      if (guideElem) guideElem.innerText = risk.resultTh.safetyGuidelineTh;
    }
  },

  async handleRequestSubmit(e) {
    e.preventDefault();

    if (!SignaturePadManager.hasSignature('borrowerSignatureCanvas')) {
      this.showToast('กรุณาลงลายมือชื่อผู้ขอยืมก่อนส่งคำขอ', 'info');
      document.getElementById('borrowerSignatureSection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const btn = document.getElementById('submitReqBtn');
    if (btn) btn.disabled = true;

    try {
      const name = document.getElementById('reqName').value;
      const position = document.getElementById('reqPosition').value;
      const area = document.getElementById('reqArea').value;
      const code = document.getElementById('reqLototoCode').value;
      const tag = document.getElementById('reqMachineTag').value;
      const desc = document.getElementById('reqWorkDesc').value;
      const start = document.getElementById('reqStartTime').value;
      const end = document.getElementById('reqEndTime').value;

      const energyCheckboxes = document.querySelectorAll('input[name="energyType"]:checked');
      const energies = Array.from(energyCheckboxes).map(c => c.value);

      const targetEq = this.equipment.find(eq => eq.lototo_code === code);
      const eqName = targetEq ? targetEq.name : code;

      const borrowerSignature = SignaturePadManager.getDataUrl('borrowerSignatureCanvas');
      const hasAuthorizerSign = SignaturePadManager.hasSignature('authorizerSignatureCanvas');
      const authorizerSignature = hasAuthorizerSign ? SignaturePadManager.getDataUrl('authorizerSignatureCanvas') : null;
      const authorizerId = document.getElementById('reqAuthorizerId')?.value || null;
      const authorizerUser = authorizerId ? this.users.find(u => u.id === authorizerId) : null;
      const authorizerComment = document.getElementById('reqAuthorizerComment')?.value || '';
      const nowIso = new Date().toISOString();

      const payload = {
        requester_id: this.currentUser.id,
        name,
        position,
        responsible_area: area,
        lototo_code: code,
        equipment_name: eqName,
        target_machine_tag: tag,
        work_description: desc,
        energy_types: energies,
        start_time: new Date(start).toISOString(),
        expected_end_time: new Date(end).toISOString(),
        photo_name: this.selectedPhotoName,
        photo_base64: this.selectedPhotoBase64,
        borrower_signature: borrowerSignature,
        borrower_signed_at: nowIso,
        approval_status: hasAuthorizerSign ? 'APPROVED' : 'PENDING',
        approver_id: hasAuthorizerSign && authorizerUser ? authorizerUser.id : null,
        approver_name: hasAuthorizerSign && authorizerUser ? authorizerUser.name : null,
        approver_comment: hasAuthorizerSign ? (authorizerComment || 'ลงนามอนุญาตพร้อมผู้ขอยืม') : null,
        lender_signature: authorizerSignature,
        lender_signed_at: hasAuthorizerSign ? nowIso : null
      };

      const res = await window.ApiClient.createRequest(payload);
      if (res.success) {
        this.showToast(res.message || 'ยื่นคำขออนุมัติใช้งาน LOTOTO เรียบร้อยแล้ว!', 'success');
        await this.refreshData();
        this.navigateTo(this.isAdmin() ? 'approvals' : 'dashboard');
      } else {
        alert(res.message || 'เกิดข้อผิดพลาดในการส่งคำขอ');
      }
    } catch (err) {
      alert('Error submitting request: ' + err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  openRequestForEquipment(code) {
    this.navigateTo('request');
    setTimeout(() => {
      const select = document.getElementById('reqLototoCode');
      if (select) {
        select.value = code;
        this.handleEquipmentSelectChange(code);
      }
    }, 100);
  },

  // --------------------------------------------------------------------------
  // 3. APPROVAL PAGE (หน้าการอนุมัติ - Admin Only)
  // --------------------------------------------------------------------------
  renderApprovalsPage(container) {
    if (!this.isAdmin()) {
      container.innerHTML = `
        <div class="max-w-lg mx-auto bg-white rounded-2xl p-8 border border-rose-200 shadow-sm text-center space-y-4">
          <div class="text-4xl">🔒</div>
          <h2 class="text-lg font-bold text-slate-800">จำกัดสิทธิ์เฉพาะ Admin เท่านั้น</h2>
          <p class="text-xs text-slate-600 leading-relaxed">
            ศูนย์การพิจารณาและอนุมัติ LOTOTO เปิดให้เข้าถึงเฉพาะ <strong>Admin</strong> ได้แก่ <strong>หัวหน้างาน</strong>, <strong>เจ้าของพื้นที่</strong> และ <strong>เจ้าหน้าที่ความปลอดภัยในการทำงาน (SHE)</strong> เท่านั้น
          </p>
          <button onclick="App.navigateTo('dashboard')" class="px-5 py-2.5 text-xs font-bold bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition">
            &larr; กลับไปหน้าภาพรวม
          </button>
        </div>
      `;
      return;
    }

    let filteredRequests = this.requests;
    if (this.activeFilter !== 'ALL') {
      filteredRequests = this.requests.filter(r => r.approval_status === this.activeFilter);
    }

    const pendingCount = this.requests.filter(r => r.approval_status === 'PENDING').length;

    container.innerHTML = `
      <div class="space-y-6">
        <!-- Page Header -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2">
              <h1 class="text-lg md:text-xl font-bold text-slate-800">ศูนย์การพิจารณาและอนุมัติ LOTOTO</h1>
              ${pendingCount > 0 ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 animate-pulse">${pendingCount} รายการรอพิจารณา</span>` : ''}
            </div>
            <p class="text-xs text-slate-500 mt-1">ตรวจสอบความเสี่ยง จุดตัดแยกพลังงาน และดำเนินการอนุมัติหรือปฏิเสธคำขอ</p>
          </div>

          <div class="flex items-center gap-2">
            <button onclick="App.navigateTo('request')" class="px-3.5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl transition shadow">
              + สร้างคำขอใหม่
            </button>
          </div>
        </div>

        <!-- Filter Tabs -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <button onclick="App.setApprovalFilter('ALL')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
            ทั้งหมด (${this.requests.length})
          </button>
          <button onclick="App.setApprovalFilter('PENDING')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeFilter === 'PENDING' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
            ⏳ รอการอนุมัติ (${pendingCount})
          </button>
          <button onclick="App.setApprovalFilter('APPROVED')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeFilter === 'APPROVED' ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
            ✅ อนุมัติแล้ว (${this.requests.filter(r => r.approval_status === 'APPROVED').length})
          </button>
          <button onclick="App.setApprovalFilter('RETURNED')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeFilter === 'RETURNED' ? 'bg-sky-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
            🔄 ปลดล็อก/คืนแล้ว (${this.requests.filter(r => r.approval_status === 'RETURNED').length})
          </button>
          <button onclick="App.setApprovalFilter('REJECTED')" class="px-3 py-1.5 rounded-xl font-semibold transition ${this.activeFilter === 'REJECTED' ? 'bg-rose-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">
            ❌ ปฏิเสธ (${this.requests.filter(r => r.approval_status === 'REJECTED').length})
          </button>
        </div>

        <!-- Request List Cards -->
        <div class="space-y-4">
          ${filteredRequests.length === 0 ? `
            <div class="bg-white rounded-2xl p-12 text-center border border-slate-200">
              <div class="text-4xl">📋</div>
              <div class="font-bold text-slate-700 mt-2 text-base">ไม่พบรายการคำขอในหมวดหมู่นี้</div>
              <div class="text-xs text-slate-400 mt-1">เลือกตัวกรองอื่น หรือสร้างคำขอใหม่ได้เลย</div>
            </div>
          ` : filteredRequests.map(req => {
            const statusInfo = window.LototoCalculationEngine 
              ? window.LototoCalculationEngine.translateApprovalStatus(req.approval_status)
              : { labelTh: req.approval_status, bg: 'bg-gray-100 text-gray-800' };

            // Run live English calculation for duration
            const dur = window.LototoCalculationEngine
              ? window.LototoCalculationEngine.calculateIsolationDuration(req.start_time, req.expected_end_time)
              : { calculation: { totalDurationHours: req.estimated_duration_hours || 4 }, resultTh: { formattedDuration: `${req.estimated_duration_hours} ชม.` } };

            const energies = Array.isArray(req.energy_types) ? req.energy_types : (req.energy_types ? [req.energy_types] : []);

            return `
              <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm lototo-card">
                <div class="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <!-- Left: Core Request Info -->
                  <div class="space-y-2 flex-1">
                    <div class="flex items-center flex-wrap gap-2">
                      <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">${req.request_number}</span>
                      <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${statusInfo.bg}">${statusInfo.labelTh}</span>
                      <span class="text-xs text-slate-400">ยื่นเมื่อ ${new Date(req.created_at).toLocaleString('th-TH')}</span>
                    </div>

                    <div class="text-base font-bold text-slate-800">
                      ${req.target_machine_tag} - <span class="text-slate-600 font-normal">${req.work_description}</span>
                    </div>

                    <!-- Requester Snapshot (Name, Position, Area) -->
                    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <div>👤 ผู้ขอ: <strong class="text-slate-800">${req.name}</strong></div>
                      <div>💼 ตำแหน่ง: <span class="text-slate-700">${req.position}</span></div>
                      <div>📍 พื้นที่รับผิดชอบ: <span class="text-slate-700">${req.responsible_area}</span></div>
                    </div>

                    <!-- Equipment Details & Energies -->
                    <div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
                      <span class="font-mono font-bold bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded">
                        🔐 ${req.lototo_code} (${req.equipment_name})
                      </span>
                      ${energies.map(e => `
                        <span class="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px]">
                          ⚡ ${e}
                        </span>
                      `).join('')}
                    </div>

                    <!-- English Calculation Results Banner -->
                    <div class="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
                      <div>⏱️ ระยะเวลา: <strong class="text-slate-700">${dur.resultTh ? dur.resultTh.formattedDuration : req.estimated_duration_hours + ' ชม.'}</strong></div>
                      <div>🛡️ Risk Score: <strong class="text-slate-700">${req.risk_score || 35}/100 (${req.risk_level || 'LOW'})</strong></div>
                      ${dur.resultTh && dur.calculation.isOverdue ? `
                        <span class="px-2 py-0.5 rounded text-[11px] font-bold ${dur.resultTh.overdueBadgeColor}">
                          ${dur.resultTh.isOverdueTh}
                        </span>
                      ` : ''}
                    </div>

                    <!-- Approval Details if Approved -->
                    ${req.approver_name ? `
                      <div class="text-xs bg-emerald-50 text-emerald-900 p-2.5 rounded-xl border border-emerald-200 mt-2">
                        ผู้อนุญาต: <strong>${req.approver_name}</strong> | อนุมัติเมื่อ: ${new Date(req.approved_at).toLocaleString('th-TH')}
                        ${req.approver_comment ? `<div class="text-emerald-700 mt-0.5">ความเห็น: "${req.approver_comment}"</div>` : ''}
                      </div>
                    ` : ''}

                    <!-- Signatures Preview (Borrower & Authorizer) -->
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                      <div class="p-2 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
                        <div class="text-[11px]">
                          <div class="font-semibold text-slate-600">✍️ ลายมือชื่อผู้ขอยืม</div>
                          <div class="text-slate-800 font-bold">${req.name}</div>
                          ${req.borrower_signed_at ? `<div class="text-[10px] text-slate-400">${new Date(req.borrower_signed_at).toLocaleString('th-TH')}</div>` : ''}
                        </div>
                        ${req.borrower_signature ? `
                          <img src="${req.borrower_signature}" onclick="App.showSignatureModal('${req.borrower_signature}', 'ลายมือชื่อผู้ขอยืม', '${req.name}')" class="h-10 w-24 object-contain bg-white rounded-lg border border-slate-200 p-0.5 cursor-pointer hover:border-amber-400" title="คลิกเพื่อขยายลายเซ็น">
                        ` : `<span class="text-[10px] text-slate-400 italic">ไม่มีลายเซ็น</span>`}
                      </div>

                      <div class="p-2 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
                        <div class="text-[11px]">
                          <div class="font-semibold text-slate-600">✍️ ลายมือชื่อผู้อนุญาต (หัวหน้างาน/เจ้าของพื้นที่)</div>
                          <div class="text-slate-800 font-bold">${req.approver_name || 'รอหัวหน้างาน/เจ้าของพื้นที่ลงนาม'}</div>
                          ${req.lender_signed_at ? `<div class="text-[10px] text-slate-400">${new Date(req.lender_signed_at).toLocaleString('th-TH')}</div>` : ''}
                        </div>
                        ${req.lender_signature ? `
                          <img src="${req.lender_signature}" onclick="App.showSignatureModal('${req.lender_signature}', 'ลายมือชื่อผู้อนุญาต (หัวหน้างาน / เจ้าของพื้นที่)', '${req.approver_name || ''}')" class="h-10 w-24 object-contain bg-white rounded-lg border border-slate-200 p-0.5 cursor-pointer hover:border-emerald-400" title="คลิกเพื่อขยายลายเซ็น">
                        ` : `<span class="text-[10px] text-slate-400 italic">${req.approval_status === 'PENDING' ? 'รอลงนาม' : 'ไม่มีลายเซ็น'}</span>`}
                      </div>
                    </div>
                  </div>

                  <!-- Right: Photo preview & Action buttons -->
                  <div class="flex flex-col sm:items-end justify-between gap-3 md:min-w-[200px]">
                    <!-- Isolation Photo Button -->
                    ${req.isolation_photo_url || req.photo_base64 ? `
                      <button onclick="App.showPhotoModal('${req.photo_base64 || req.isolation_photo_url}', '${req.lototo_code}', '${req.isolation_photo_url}')" class="group flex items-center gap-2 p-2 rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50 transition text-left">
                        <img src="${req.photo_base64 || req.isolation_photo_url}" onerror="this.src='https://placehold.co/100x100?text=Azure+Blob'" class="w-12 h-12 object-cover rounded-lg border border-slate-200">
                        <div class="text-xs">
                          <div class="font-bold text-slate-700 group-hover:text-blue-600">ดูรูปจุดตัดแยก</div>
                          <div class="text-[10px] text-blue-500 font-mono">Azure Blob Storage</div>
                        </div>
                      </button>
                    ` : `
                      <div class="text-xs text-slate-400 italic">ไม่มีรูปภาพแนบ</div>
                    `}

                    <!-- Approver Actions -->
                    <div class="flex items-center gap-2 mt-2 w-full sm:w-auto">
                      ${req.approval_status === 'PENDING' ? `
                        <button onclick="App.openApprovalActionModal('${req.id}', 'APPROVE')" class="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow transition">
                          ✓ อนุมัติ
                        </button>
                        <button onclick="App.openApprovalActionModal('${req.id}', 'REJECT')" class="flex-1 sm:flex-initial px-3 py-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition">
                          ✕ ไม่อนุมัติ
                        </button>
                      ` : req.approval_status === 'APPROVED' ? `
                        <button onclick="App.openApprovalActionModal('${req.id}', 'RETURN')" class="w-full sm:w-auto px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow transition flex items-center justify-center gap-1.5">
                          <span>🔄</span> ตรวจรับคืน / ปลดล็อก
                        </button>
                      ` : `
                        <span class="text-xs text-slate-400 italic">เสร็จสิ้นกระบวนการ</span>
                      `}
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  setApprovalFilter(filter) {
    this.activeFilter = filter;
    const container = document.getElementById('mainContent');
    if (container) this.renderApprovalsPage(container);
  },

  // --------------------------------------------------------------------------
  // 4. MANAGE ACCOUNT (หน้าจัดการบัญชีผู้ใช้งาน)
  // --------------------------------------------------------------------------
  renderManageAccount(container) {
    container.innerHTML = `
      <div class="space-y-6">
        <!-- Header -->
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

        <!-- Users Table & Cards (Responsive) -->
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

                  return `
                    <tr class="hover:bg-slate-50/80 transition">
                      <td class="py-3 px-4">
                        <div class="font-bold text-slate-800">${u.name}</div>
                        <div class="text-[11px] text-slate-400 font-mono">@${u.username}</div>
                      </td>
                      <td class="py-3 px-4 font-medium text-slate-700">${u.position}</td>
                      <td class="py-3 px-4 text-slate-600">${u.responsible_area}</td>
                      <td class="py-3 px-4">
                        <span class="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border ${roleBadge}">
                          ${roleText}
                        </span>
                      </td>
                      <td class="py-3 px-4 text-xs text-slate-500">
                        <div>📞 ${u.phone || '-'}</div>
                        <div>✉️ ${u.email || '-'}</div>
                      </td>
                      <td class="py-3 px-4">
                        <span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          ${u.status || 'ACTIVE'}
                        </span>
                      </td>
                      <td class="py-3 px-4 text-right">
                        <button onclick="App.showEditUserModal('${u.id}')" class="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition mr-1">
                          แก้ไข
                        </button>
                        <button onclick="App.switchUserDirectly('${u.id}')" class="px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition">
                          สลับใช้บัญชีนี้
                        </button>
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
  // 5. LOGIN / REGISTER VIEW
  // --------------------------------------------------------------------------
  renderAuthPage(container) {
    container.innerHTML = `
      <div class="max-w-md mx-auto space-y-6">
        <div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-xl">
          <div class="text-center mb-6">
            <div class="w-12 h-12 bg-amber-500 text-slate-950 font-black rounded-2xl flex items-center justify-center text-xl mx-auto shadow-md">
              🔐
            </div>
            <h1 class="text-xl font-bold text-slate-800 mt-3">เข้าสู่ระบบ LOTOTO Safety</h1>
            <p class="text-xs text-slate-500 mt-1">ระบบลงทะเบียนและยืนยันตัวตนสำหรับผู้ปฏิบัติงาน</p>
          </div>

          <!-- Tabs: Login vs Register -->
          <div class="flex border-b border-slate-200 mb-5">
            <button id="tabLoginBtn" onclick="App.toggleAuthTab('login')" class="flex-1 pb-2 text-sm font-bold border-b-2 border-amber-500 text-slate-800">
              เข้าสู่ระบบ (Login)
            </button>
            <button id="tabRegisterBtn" onclick="App.toggleAuthTab('register')" class="flex-1 pb-2 text-sm font-semibold border-b-2 border-transparent text-slate-400 hover:text-slate-600">
              ลงทะเบียนใหม่ (Register)
            </button>
          </div>

          <!-- Login Form -->
          <form id="loginForm" class="space-y-4" onsubmit="App.handleLogin(event)">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อผู้ใช้งาน (Username)</label>
              <input type="text" id="loginUsername" required value="somchai_op" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่าน (Password)</label>
              <input type="password" id="loginPassword" required value="pass1234" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>

            <button type="submit" class="w-full py-2.5 font-bold text-sm bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-md transition">
              เข้าสู่ระบบ
            </button>
          </form>

          <!-- Register Form -->
          <form id="registerForm" class="space-y-3 hidden" onsubmit="App.handleRegister(event)">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อ - นามสกุล <span class="text-red-500">*</span></label>
              <input type="text" id="regName" required placeholder="เช่น ประสิทธิ์ ยิ่งเจริญ" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อผู้ใช้ (Username) <span class="text-red-500">*</span></label>
                <input type="text" id="regUsername" required placeholder="prasit_tech" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่าน <span class="text-red-500">*</span></label>
                <input type="password" id="regPassword" required placeholder="••••••••" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง (Position) <span class="text-red-500">*</span></label>
              <input type="text" id="regPosition" required placeholder="เช่น ช่างเทคนิคไฟฟ้ากำลัง" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่รับผิดชอบ (Responsible Area) <span class="text-red-500">*</span></label>
              <input type="text" id="regArea" required placeholder="เช่น แผนก Boiler & Utility, สายการผลิต 2" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สิทธิ์การใช้งาน (Role) <span class="text-red-500">*</span></label>
              <select id="regRole" required class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="OPERATOR">ผู้ปฏิบัติงาน / ผู้ขอยืม (Operator - ไม่เห็นศูนย์การอนุมัติ)</option>
                <option value="ADMIN">Admin (หัวหน้างาน / เจ้าของพื้นที่ / เจ้าหน้าที่ความปลอดภัย SHE)</option>
              </select>
            </div>

            <button type="submit" class="w-full py-2.5 font-bold text-sm bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-md transition mt-2">
              สร้างบัญชีผู้ใช้
            </button>
          </form>

          <!-- Quick Demo Login Buttons -->
          <div class="mt-6 pt-5 border-t border-slate-100">
            <div class="text-xs font-semibold text-slate-400 text-center mb-3">กดเพื่อสลับเข้าทดสอบระบบทันที (Quick Demo)</div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <button onclick="App.quickLogin('USR-001')" class="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 text-left border border-blue-200">
                <div class="font-bold">สมชาย (ช่างซ่อมบำรุง)</div>
                <div class="text-[10px] text-blue-600">OPERATOR (ผู้ขอยืม)</div>
              </button>
              <button onclick="App.quickLogin('USR-002')" class="p-2 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 text-left border border-purple-200">
                <div class="font-bold">วิชัย (หัวหน้างาน)</div>
                <div class="text-[10px] text-purple-600">ADMIN • เห็นศูนย์อนุมัติ</div>
              </button>
              <button onclick="App.quickLogin('USR-004')" class="p-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-left border border-amber-200">
                <div class="font-bold">กิตติศักดิ์ (เจ้าของพื้นที่)</div>
                <div class="text-[10px] text-amber-700">ADMIN • เห็นศูนย์อนุมัติ</div>
              </button>
              <button onclick="App.quickLogin('USR-003')" class="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-left border border-emerald-200">
                <div class="font-bold">ณรงค์ (เจ้าหน้าที่ SHE)</div>
                <div class="text-[10px] text-emerald-600">ADMIN • เห็นศูนย์อนุมัติ</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  toggleAuthTab(tab) {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const tabLogin = document.getElementById('tabLoginBtn');
    const tabReg = document.getElementById('tabRegisterBtn');

    if (tab === 'login') {
      loginForm.classList.remove('hidden');
      registerForm.classList.add('hidden');
      tabLogin.className = 'flex-1 pb-2 text-sm font-bold border-b-2 border-amber-500 text-slate-800';
      tabReg.className = 'flex-1 pb-2 text-sm font-semibold border-b-2 border-transparent text-slate-400 hover:text-slate-600';
    } else {
      loginForm.classList.add('hidden');
      registerForm.classList.remove('hidden');
      tabReg.className = 'flex-1 pb-2 text-sm font-bold border-b-2 border-amber-500 text-slate-800';
      tabLogin.className = 'flex-1 pb-2 text-sm font-semibold border-b-2 border-transparent text-slate-400 hover:text-slate-600';
    }
  },

  async handleLogin(e) {
    e.preventDefault();
    const u = document.getElementById('loginUsername').value;
    const p = document.getElementById('loginPassword').value;

    const res = await window.ApiClient.login(u, p);
    if (res.success) {
      this.currentUser = res.user;
      this.renderHeader();
      this.showToast(`ยินดีต้อนรับ ${res.user.name}`, 'success');
      this.navigateTo('dashboard');
    } else {
      alert(res.message);
    }
  },

  async handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById('regName').value;
    const username = document.getElementById('regUsername').value;
    const password = document.getElementById('regPassword').value;
    const position = document.getElementById('regPosition').value;
    const area = document.getElementById('regArea').value;
    const role = document.getElementById('regRole').value;

    const res = await window.ApiClient.register({ name, username, password, position, responsible_area: area, role });
    if (res.success) {
      this.currentUser = res.user;
      await this.refreshData();
      this.renderHeader();
      this.showToast('ลงทะเบียนและเข้าสู่ระบบสำเร็จ!', 'success');
      this.navigateTo('dashboard');
    } else {
      alert(res.message);
    }
  },

  quickLogin(userId) {
    const user = this.users.find(u => u.id === userId);
    if (user) {
      this.currentUser = user;
      localStorage.setItem('lototo_current_user', JSON.stringify(user));
      this.renderHeader();
      this.showToast(`สลับบัญชีเป็น: ${user.name} (${user.role})`, 'info');
      this.navigateTo('dashboard');
    }
  },

  switchUserDirectly(userId) {
    this.quickLogin(userId);
  },

  // --------------------------------------------------------------------------
  // MODALS & ACTIONS
  // --------------------------------------------------------------------------
  openApprovalActionModal(requestId, action) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้น', 'info');
      return;
    }
    const req = this.requests.find(r => r.id === requestId);
    if (!req) return;

    const modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modalBackdrop.id = 'actionModal';

    const actionTextTh = {
      'APPROVE': { title: 'อนุมัติการขอใช้งาน LOTOTO (ผู้ขอยืม & หัวหน้างาน/เจ้าของพื้นที่)', btn: 'ยืนยันการอนุมัติ', color: 'bg-emerald-600 hover:bg-emerald-500 text-white', signLabel: '✍️ ลายมือชื่อผู้อนุญาต (หัวหน้างาน/เจ้าของพื้นที่) *', requiredSign: true },
      'REJECT': { title: 'ปฏิเสธ / ส่งกลับคำขอ', btn: 'ยืนยันการปฏิเสธ', color: 'bg-rose-600 hover:bg-rose-500 text-white', signLabel: '✍️ ลายมือชื่อผู้อนุญาต (ไม่บังคับ)', requiredSign: false },
      'RETURN': { title: 'ยืนยันการตรวจรับคืนและปลดล็อก', btn: 'ยืนยันปลดล็อกและคืนอุปกรณ์', color: 'bg-sky-600 hover:bg-sky-500 text-white', signLabel: '✍️ ลายมือชื่อผู้อนุญาต (หัวหน้างาน/เจ้าของพื้นที่) *', requiredSign: true }
    }[action];

    modalBackdrop.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-2xl w-full shadow-2xl modal-content-animated space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">${actionTextTh.title}</h3>
          <button onclick="document.getElementById('actionModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
          <div>เลขที่คำขอ: <strong class="font-mono text-slate-800">${req.request_number}</strong></div>
          <div>ผู้ขอยืม: <strong>${req.name}</strong> (${req.position})</div>
          <div>อุปกรณ์: <strong>${req.lototo_code}</strong> - ${req.equipment_name}</div>
          <div>เครื่องจักร: <strong>${req.target_machine_tag}</strong></div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">
            ${action === 'REJECT' ? 'ระบุเหตุผลในการปฏิเสธ *' : 'ข้อคิดเห็น / คำสั่งความปลอดภัย (Safety Remark)'}
          </label>
          <textarea id="modalCommentInput" rows="2" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="${action === 'APPROVE' ? 'เช่น ตรวจสอบจุดตัดแยก MCC เรียบร้อย แขวนป้าย Tag แล้ว อนุญาตปฏิบัติงาน' : 'ระบุข้อคิดเห็น...'}"></textarea>
        </div>

        <!-- Side-by-side Signatures: Borrower & Authorizer -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div class="p-3 rounded-xl border border-amber-200 bg-amber-50/30 space-y-2 flex flex-col justify-between">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold text-slate-700">✍️ ลายมือชื่อผู้ขอยืม</span>
              <span class="text-[10px] ${req.borrower_signature ? 'text-emerald-600 font-semibold' : 'text-slate-400'}">${req.borrower_signature ? '✓ ลงนามแล้ว' : 'ไม่มีลายเซ็น'}</span>
            </div>
            <div class="text-[11px] text-slate-500">ผู้ขอยืม: <strong class="text-slate-700">${req.name}</strong></div>
            ${req.borrower_signature ? `
              <img src="${req.borrower_signature}" alt="Borrower Signature" class="h-32 w-full object-contain bg-white rounded-xl border border-slate-200 p-1">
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
            <div class="text-[11px] text-slate-500">ผู้อนุญาต: <strong class="text-slate-700">${this.currentUser.name}</strong></div>
            <canvas id="lenderSignatureCanvas" width="600" height="170" style="touch-action: none;" class="w-full h-32 bg-white rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-400 cursor-crosshair transition"></canvas>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button onclick="document.getElementById('actionModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ยกเลิก
          </button>
          <button onclick="App.confirmRequestAction('${req.id}', '${action}')" class="px-4 py-2 text-xs font-bold rounded-xl shadow ${actionTextTh.color}">
            ${actionTextTh.btn}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modalBackdrop);
    SignaturePadManager.init('lenderSignatureCanvas', 'lenderSignStatus');
  },

  async confirmRequestAction(requestId, action) {
    if (!this.isAdmin()) {
      this.showToast('เฉพาะ Admin (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้น', 'info');
      return;
    }
    if ((action === 'APPROVE' || action === 'RETURN') && !SignaturePadManager.hasSignature('lenderSignatureCanvas')) {
      this.showToast('กรุณาลงลายมือชื่อผู้ให้ยืม/ผู้ตรวจรับก่อนยืนยัน', 'info');
      return;
    }

    const commentInput = document.getElementById('modalCommentInput');
    const comment = commentInput ? commentInput.value : '';
    const signatureData = SignaturePadManager.getDataUrl('lenderSignatureCanvas');

    const res = await window.ApiClient.executeRequestAction(requestId, action, this.currentUser.name, comment, signatureData, this.currentUser.id);
    document.getElementById('actionModal')?.remove();

    if (res.success) {
      this.showToast(res.message, 'success');
      await this.refreshData();
      this.renderApprovalsPage(document.getElementById('mainContent'));
    } else {
      alert(res.message);
    }
  },

  showSignatureModal(imgSrc, title, signerName) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'signatureModal';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-sm">${title}</h3>
            <div class="text-xs text-slate-500">ผู้ลงนาม: <strong class="text-slate-700">${signerName}</strong></div>
          </div>
          <button onclick="document.getElementById('signatureModal').remove()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-center">
          <img src="${imgSrc}" alt="${title}" class="max-h-48 w-full object-contain bg-white rounded-lg border border-slate-200 p-2">
        </div>
        <div class="flex justify-end">
          <button onclick="document.getElementById('signatureModal').remove()" class="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl">ปิด</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  showPhotoModal(imgSrc, lototoCode, azureUrl) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'photoModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-5 max-w-lg w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-sm">รูปถ่ายจุดตัดแยกพลังงาน</h3>
            <span class="text-[11px] font-mono text-slate-400">${lototoCode}</span>
          </div>
          <button onclick="document.getElementById('photoModal').remove()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>

        <div class="rounded-xl overflow-hidden bg-slate-100 border border-slate-200 max-h-80 flex items-center justify-center">
          <img src="${imgSrc}" onerror="this.src='https://placehold.co/600x400?text=Azure+Blob+Storage+Photo'" class="max-h-80 w-full object-contain">
        </div>

        <div class="bg-blue-50 p-3 rounded-xl border border-blue-200 text-xs text-blue-900 space-y-1">
          <div class="font-bold flex items-center gap-1.5">
            <span>☁️</span> Cloud Storage Endpoint
          </div>
          <div class="font-mono text-[11px] break-all text-blue-700">${azureUrl || imgSrc}</div>
          <div class="text-[10px] text-blue-500">Service: Microsoft Azure Blob Storage Container "lototo-isolation-photos"</div>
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

  showRequestDetailModal(reqId) {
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
            <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">${req.request_number}</span>
            <span class="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full ${statusInfo.bg}">${statusInfo.labelTh}</span>
          </div>
          <button onclick="document.getElementById('reqDetailModal').remove()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>

        <div class="space-y-3 text-xs text-slate-700">
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
            <div class="font-bold text-sm text-slate-800">ข้อมูลผู้ขอใช้งาน</div>
            <div>ชื่อ: <strong>${req.name}</strong></div>
            <div>ตำแหน่ง: <strong>${req.position}</strong></div>
            <div>พื้นที่รับผิดชอบ: <strong>${req.responsible_area}</strong></div>
          </div>

          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
            <div class="font-bold text-sm text-slate-800">ข้อมูลอุปกรณ์ LOTOTO & เครื่องจักร</div>
            <div>รหัส LOTOTO: <strong class="font-mono text-amber-700">${req.lototo_code}</strong> (${req.equipment_name})</div>
            <div>เครื่องจักร / จุดติดตั้ง: <strong>${req.target_machine_tag}</strong></div>
            <div>รายละเอียดงาน: <strong>${req.work_description}</strong></div>
            <div>ชนิดพลังงานอันตราย: <strong>${Array.isArray(req.energy_types) ? req.energy_types.join(', ') : req.energy_types}</strong></div>
          </div>

          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
            <div class="font-bold text-sm text-slate-800">ผลการคำนวณด้านความปลอดภัย (English Engine)</div>
            <div>เริ่มตัดแยก: ${new Date(req.start_time).toLocaleString('th-TH')}</div>
            <div>กำหนดเสร็จ: ${new Date(req.expected_end_time).toLocaleString('th-TH')}</div>
            <div>ระยะเวลาประมาณการ: <strong>${req.estimated_duration_hours || 4} ชั่วโมง</strong></div>
            <div>Safety Risk Score: <strong>${req.risk_score || 35}/100 (${req.risk_level || 'LOW'})</strong></div>
          </div>

          ${req.isolation_photo_url || req.photo_base64 ? `
            <div class="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <div class="font-bold text-slate-800 mb-2">รูปถ่ายจุดตัดแยกพลังงาน</div>
              <img src="${req.photo_base64 || req.isolation_photo_url}" class="max-h-48 rounded-lg mx-auto object-cover">
            </div>
          ` : ''}

          <!-- Signatures Section -->
          <div class="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
            <div class="font-bold text-sm text-slate-800">หลักฐานการลงลายมือชื่อ (ผู้ขอยืม และ ผู้อนุญาต)</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                <div class="font-semibold text-slate-700">✍️ ลายมือชื่อผู้ขอยืม</div>
                ${req.borrower_signature ? `
                  <img src="${req.borrower_signature}" class="h-20 w-full object-contain bg-slate-50 rounded-lg border border-slate-100 p-1">
                ` : `<div class="h-16 flex items-center justify-center text-slate-400 italic bg-slate-50 rounded-lg">ยังไม่มีลายเซ็น</div>`}
                <div class="text-[11px] text-slate-600">ชื่อ: <strong>${req.name}</strong></div>
                ${req.borrower_signed_at ? `<div class="text-[10px] text-slate-400">ลงนาม: ${new Date(req.borrower_signed_at).toLocaleString('th-TH')}</div>` : ''}
              </div>

              <div class="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                <div class="font-semibold text-slate-700">✍️ ลายมือชื่อผู้อนุญาต (หัวหน้างาน/เจ้าของพื้นที่)</div>
                ${req.lender_signature ? `
                  <img src="${req.lender_signature}" class="h-20 w-full object-contain bg-slate-50 rounded-lg border border-slate-100 p-1">
                ` : `<div class="h-16 flex items-center justify-center text-slate-400 italic bg-slate-50 rounded-lg">${req.approval_status === 'PENDING' ? 'รอหัวหน้างาน/เจ้าของพื้นที่ลงนาม' : 'ไม่มีลายเซ็น'}</div>`}
                <div class="text-[11px] text-slate-600">ชื่อ: <strong>${req.approver_name || '-'}</strong></div>
                ${req.lender_signed_at ? `<div class="text-[10px] text-slate-400">ลงนาม: ${new Date(req.lender_signed_at).toLocaleString('th-TH')}</div>` : ''}
              </div>
            </div>
            ${req.return_signature ? `
              <div class="bg-white p-2.5 rounded-xl border border-sky-200 space-y-1.5">
                <div class="font-semibold text-sky-700">🔄 ลายเซ็นผู้ตรวจรับคืนอุปกรณ์</div>
                <img src="${req.return_signature}" class="h-16 w-full object-contain bg-slate-50 rounded-lg border border-slate-100 p-1">
                <div class="text-[11px] text-slate-600">ผู้รับคืน: <strong>${req.return_receiver_name || '-'}</strong> • ${req.actual_return_time ? new Date(req.actual_return_time).toLocaleString('th-TH') : ''}</div>
              </div>
            ` : ''}
          </div>
        </div>

        <div class="flex justify-end pt-2">
          <button onclick="document.getElementById('reqDetailModal').remove()" class="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl">
            ปิด
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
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
              <input type="text" id="newUserUsername" required placeholder="somkiat_m" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สิทธิ์ (Role) <span class="text-red-500">*</span></label>
              <select id="newUserRole" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="OPERATOR">OPERATOR (ผู้ขอยืม)</option>
                <option value="ADMIN">ADMIN (หัวหน้างาน/เจ้าของพื้นที่/SHE)</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง (Position) <span class="text-red-500">*</span></label>
            <input type="text" id="newUserPosition" required placeholder="เช่น ช่างซ่อมบำรุง, หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">พื้นที่รับผิดชอบ (Responsible Area) <span class="text-red-500">*</span></label>
            <input type="text" id="newUserArea" required placeholder="เช่น แผนก Utilities, สายการผลิต 1" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">เบอร์โทรศัพท์</label>
              <input type="text" id="newUserPhone" placeholder="081-xxx-xxxx" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">อีเมล</label>
              <input type="email" id="newUserEmail" placeholder="user@factory.co.th" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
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
    const name = document.getElementById('newUserName').value;
    const username = document.getElementById('newUserUsername').value;
    const role = document.getElementById('newUserRole').value;
    const position = document.getElementById('newUserPosition').value;
    const responsible_area = document.getElementById('newUserArea').value;
    const phone = document.getElementById('newUserPhone').value;
    const email = document.getElementById('newUserEmail').value;

    const res = await window.ApiClient.saveUser({ name, username, role, position, responsible_area, phone, email });
    document.getElementById('userModal')?.remove();

    if (res.success) {
      this.showToast('เพิ่มผู้ใช้งานสำเร็จ', 'success');
      await this.refreshData();
      this.renderManageAccount(document.getElementById('mainContent'));
    } else {
      alert(res.message);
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

        <form id="editUserForm" class="space-y-3" onsubmit="App.saveEditUser(event, '${user.id}')">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่อ - นามสกุล</label>
            <input type="text" id="editUserName" required value="${user.name}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง (Position)</label>
              <input type="text" id="editUserPosition" required value="${user.position}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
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
            <input type="text" id="editUserArea" required value="${user.responsible_area}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">เบอร์โทรศัพท์</label>
              <input type="text" id="editUserPhone" value="${user.phone || ''}" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สถานะ</label>
              <select id="editUserStatus" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="ACTIVE" ${user.status === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
                <option value="INACTIVE" ${user.status === 'INACTIVE' ? 'selected' : ''}>INACTIVE</option>
              </select>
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
    const status = document.getElementById('editUserStatus').value;

    const res = await window.ApiClient.saveUser({ id: userId, name, position, role, responsible_area, phone, status });
    document.getElementById('editUserModal')?.remove();

    if (res.success) {
      this.showToast('อัปเดตข้อมูลผู้ใช้งานเรียบร้อย', 'success');
      await this.refreshData();
      if (this.currentUser.id === userId) {
        this.currentUser = { ...this.currentUser, name, position, role, responsible_area };
        localStorage.setItem('lototo_current_user', JSON.stringify(this.currentUser));
        this.renderHeader();
      }
      this.renderManageAccount(document.getElementById('mainContent'));
    } else {
      alert(res.message);
    }
  },

  showAddEquipmentModal() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'eqModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">เพิ่มอุปกรณ์ LOTOTO ในระบบ</h3>
          <button onclick="document.getElementById('eqModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <form id="addEqForm" class="space-y-3" onsubmit="App.saveNewEquipment(event)">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">รหัส LOTOTO <span class="text-red-500">*</span></label>
            <input type="text" id="newEqCode" required placeholder="เช่น LOTO-PAD-04, LOTO-HSP-03" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono">
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">ชื่ออุปกรณ์ LOTOTO <span class="text-red-500">*</span></label>
            <input type="text" id="newEqName" required placeholder="เช่น Safety Padlock กุญแจนอร์มัลสีแดง" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ประเภท</label>
              <select id="newEqCategory" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white">
                <option value="Padlock">Padlock</option>
                <option value="Hasp">Steel Hasp</option>
                <option value="Valve Lock">Valve Lockout</option>
                <option value="Circuit Breaker">Circuit Breaker</option>
                <option value="Cable Lockout">Cable Lockout</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">สี</label>
              <input type="text" id="newEqColor" placeholder="Red, Yellow, Blue" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">ตู้ / จุดจัดเก็บประจำสถานี</label>
            <input type="text" id="newEqStorage" required placeholder="เช่น ตู้ LOTO Station A (โซน Boiler)" class="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div class="flex items-center justify-end gap-2 pt-3">
            <button type="button" onclick="document.getElementById('eqModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
              ยกเลิก
            </button>
            <button type="submit" class="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 rounded-xl hover:bg-amber-400 shadow">
              บันทึกอุปกรณ์
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
  },

  async saveNewEquipment(e) {
    e.preventDefault();
    const code = document.getElementById('newEqCode').value;
    const name = document.getElementById('newEqName').value;
    const category = document.getElementById('newEqCategory').value;
    const color = document.getElementById('newEqColor').value || 'Red';
    const storage_location = document.getElementById('newEqStorage').value;

    const newEq = {
      id: `EQ-${Date.now()}`,
      lototo_code: code,
      name,
      category,
      color,
      storage_location,
      equipment_status: 'AVAILABLE',
      current_borrower_name: null,
      image_azure_url: `https://stglototoprod.blob.core.windows.net/lototo-equipment/${code.toLowerCase()}.jpg`,
      updated_at: new Date().toISOString()
    };

    this.equipment.push(newEq);
    localStorage.setItem('lototo_equipment', JSON.stringify(this.equipment));
    document.getElementById('eqModal')?.remove();

    this.showToast('เพิ่มอุปกรณ์ LOTOTO เรียบร้อย', 'success');
    const reqSelect = document.getElementById('reqLototoCode');
    if (this.currentTab === 'request' && reqSelect) {
      const opt = document.createElement('option');
      opt.value = newEq.lototo_code;
      opt.text = `${newEq.lototo_code} - ${newEq.name} (พร้อมใช้งาน)`;
      reqSelect.appendChild(opt);
      reqSelect.value = newEq.lototo_code;
      this.handleEquipmentSelectChange(newEq.lototo_code);
    } else {
      this.renderDashboard(document.getElementById('mainContent'));
    }
  },

  async showExportSqlModal() {
    const sql = await window.ApiClient.exportSqlScript();
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'exportSqlModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-2xl w-full shadow-2xl modal-content-animated space-y-4 max-h-[90vh] flex flex-col">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-800 text-base">Microsoft Azure SQL Database Export Script</h3>
            <p class="text-xs text-slate-500">คำสั่ง DML สำหรับนำไปรันบน Azure SQL Database / SQL Server</p>
          </div>
          <button onclick="document.getElementById('exportSqlModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="flex-1 overflow-hidden flex flex-col">
          <textarea readonly class="w-full flex-1 p-3 font-mono text-xs bg-slate-900 text-emerald-400 rounded-xl focus:outline-none resize-none border border-slate-800" rows="14">${sql}</textarea>
        </div>

        <div class="flex items-center justify-between pt-2">
          <button onclick="navigator.clipboard.writeText(\`${sql.replace(/`/g, '\\`')}\`); App.showToast('คัดลอกคำสั่ง SQL เรียบร้อย', 'success');" class="px-4 py-2 text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-xl transition">
            📋 คัดลอก SQL (Copy to Clipboard)
          </button>
          <button onclick="document.getElementById('exportSqlModal').remove()" class="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200">
            ปิด
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  showSwitchUserModal() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop';
    modal.id = 'switchUserModal';

    modal.innerHTML = `
      <div class="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl modal-content-animated space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-bold text-slate-800 text-base">สลับโปรไฟล์ผู้ใช้งาน</h3>
          <button onclick="document.getElementById('switchUserModal').remove()" class="text-slate-400 hover:text-slate-600 text-lg">&times;</button>
        </div>

        <div class="space-y-2">
          ${this.users.map(u => `
            <button onclick="App.quickLogin('${u.id}'); document.getElementById('switchUserModal').remove();" class="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 transition flex items-center justify-between">
              <div>
                <div class="font-bold text-slate-800 text-xs">${u.name}</div>
                <div class="text-[11px] text-slate-500">${u.position} • ${u.responsible_area}</div>
              </div>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded ${u.role === 'ADMIN' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}">${u.role}</span>
            </button>
          `).join('')}
        </div>
        <div class="text-[11px] text-slate-400 pt-1 border-t border-slate-100">
          * เฉพาะ <strong>ADMIN</strong> (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้นที่เห็นเมนูศูนย์การอนุมัติ
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  },

  showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const bg = type === 'success' ? 'bg-slate-900 text-amber-400 border-amber-500' : 'bg-slate-900 text-white border-slate-700';
    toast.className = `fixed top-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-2xl border text-xs md:text-sm font-semibold flex items-center gap-2 transform transition-all duration-300 translate-y-0 ${bg}`;
    toast.innerHTML = `<span>${type === 'success' ? '✓' : 'ℹ️'}</span> <span>${message}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }
};

window.App = App;
