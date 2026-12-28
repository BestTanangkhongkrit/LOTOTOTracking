/**
 * LOTOTO Safety Management - Production REST API Client
 *
 * Communicates directly with the Node.js / Express REST API backed by
 * Microsoft Azure SQL Database and Azure Blob Storage.
 */

const API_BASE = window.location.origin.startsWith('http')
  ? `${window.location.origin}/api`
  : '/api';

const TOKEN_STORAGE_KEY = 'lototo_auth_token';

const ApiClient = {
  onUnauthorized: null,

  getToken() {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  },

  setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  },

  logout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  },

  async request(path, options = {}) {
    const { method = 'GET', body, auth = true } = options;
    const headers = {};

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth) {
      const token = this.getToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
    } catch (err) {
      return {
        success: false,
        status: 0,
        message: 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้ กรุณาตรวจสอบเครือข่ายหรือสถานะ Backend'
      };
    }

    let data;
    try {
      data = await response.json();
    } catch (_) {
      data = {
        success: false,
        message: `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (HTTP ${response.status})`
      };
    }

    if (response.status === 401 && auth) {
      this.logout();
      if (typeof this.onUnauthorized === 'function') {
        this.onUnauthorized(data.message);
      }
    }

    return {
      ...data,
      status: response.status,
      success: Boolean(response.ok && data.success !== false)
    };
  },

  async getStatus() {
    return this.request('/status', { auth: false });
  },

  async getAuthInit() {
    return this.request('/auth/init', { auth: false });
  },

  async getBootstrapData() {
    return this.request('/bootstrap');
  },

  async getSetupStatus() {
    return this.request('/auth/setup-status', { auth: false });
  },

  async setupInitialAdmin(payload) {
    const data = await this.request('/auth/setup', {
      method: 'POST',
      body: payload,
      auth: false
    });
    if (data.success && data.token) {
      this.setToken(data.token);
    }
    return data;
  },

  async login(username, password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: { username, password },
      auth: false
    });
    if (data.success && data.token) {
      this.setToken(data.token);
    }
    return data;
  },

  async register(payload) {
    const data = await this.request('/auth/register', {
      method: 'POST',
      body: payload,
      auth: false
    });
    if (data.success && data.token) {
      this.setToken(data.token);
    }
    return data;
  },

  async getCurrentUser() {
    return this.request('/auth/me');
  },

  async getApprovers() {
    const data = await this.request('/users/approvers');
    return data.success ? data.approvers || [] : [];
  },

  async getUsers() {
    const data = await this.request('/users');
    if (!data.success) throw new Error(data.message || 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้');
    return data.users || [];
  },

  async saveUser(userData) {
    if (userData.id) {
      return this.request(`/users/${encodeURIComponent(userData.id)}`, {
        method: 'PUT',
        body: userData
      });
    }
    return this.request('/users', {
      method: 'POST',
      body: userData
    });
  },

  async deleteUser(userId) {
    return this.request(`/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE'
    });
  },

  async getEquipment() {
    const data = await this.request('/equipment');
    if (!data.success) throw new Error(data.message || 'ไม่สามารถโหลดรายการอุปกรณ์ได้');
    return data.equipment || [];
  },

  async createEquipment(eqData) {
    return this.request('/equipment', {
      method: 'POST',
      body: eqData
    });
  },

  async updateEquipment(id, eqData) {
    return this.request(`/equipment/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: eqData
    });
  },

  async deleteEquipment(id) {
    return this.request(`/equipment/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async getWorkAreas() {
    const data = await this.request('/work-areas');
    if (!data.success) throw new Error(data.message || 'ไม่สามารถโหลดข้อมูลพื้นที่การทำงานได้');
    return {
      hierarchy: data.hierarchy || [],
      workAreas: data.workAreas || []
    };
  },

  async createWorkArea(areaData) {
    return this.request('/work-areas', {
      method: 'POST',
      body: areaData
    });
  },

  async deleteWorkArea(id) {
    return this.request(`/work-areas/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async getPositions() {
    const data = await this.request('/positions', { auth: false });
    if (!data.success) return [];
    return data.positions || [];
  },

  async createPosition(name) {
    return this.request('/positions', {
      method: 'POST',
      body: { name }
    });
  },

  async updatePosition(id, name) {
    return this.request(`/positions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { name }
    });
  },

  async deletePosition(id) {
    return this.request(`/positions/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async getResponsibleAreas() {
    const data = await this.request('/responsible-areas');
    if (!data.success) return [];
    return data.responsibleAreas || [];
  },

  async createResponsibleArea(areaData) {
    return this.request('/responsible-areas', {
      method: 'POST',
      body: areaData
    });
  },

  async deleteResponsibleArea(id) {
    return this.request(`/responsible-areas/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async getChecklistItems() {
    const data = await this.request('/checklist-items');
    if (!data.success) return [];
    return data.items || [];
  },

  async createChecklistItem(label) {
    return this.request('/checklist-items', {
      method: 'POST',
      body: { label }
    });
  },

  async updateChecklistItem(id, label) {
    return this.request(`/checklist-items/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { label }
    });
  },

  async deleteChecklistItem(id) {
    return this.request(`/checklist-items/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async getMachines() {
    const data = await this.request('/machines');
    if (!data.success) return [];
    return data.machines || [];
  },

  async createMachine(machineData) {
    return this.request('/machines', {
      method: 'POST',
      body: machineData
    });
  },

  async updateMachine(id, machineData) {
    return this.request(`/machines/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: machineData
    });
  },

  async deleteMachine(id) {
    return this.request(`/machines/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async getRequests() {
    const data = await this.request('/requests');
    if (!data.success) throw new Error(data.message || 'ไม่สามารถโหลดรายการคำขอได้');
    return data.requests || [];
  },

  async getRequestHistory(requestId) {
    const data = await this.request(`/requests/${encodeURIComponent(requestId)}/history`);
    return data.success ? data.history || [] : [];
  },

  async createRequest(payload) {
    return this.request('/requests', {
      method: 'POST',
      body: payload
    });
  },

  async deleteRequest(requestId) {
    return this.request(`/requests/${encodeURIComponent(requestId)}`, {
      method: 'DELETE'
    });
  },

  async executeRequestAction(requestId, action, approverComment, signatureData = null, checklist = null, returnTime = null, returnPhoto = null) {
    const act = action.toUpperCase();
    const payload = {
      request_id: requestId,
      action: act,
      approver_comment: approverComment,
      lender_signature: act !== 'RETURN' ? signatureData : null,
      return_signature: act === 'RETURN' ? signatureData : null
    };
    if (checklist !== null && checklist !== undefined) {
      payload.checklist = checklist;
    }
    if (act === 'RETURN' && returnTime) {
      payload.return_time = returnTime;
    }
    if (act === 'RETURN' && returnPhoto && returnPhoto.base64) {
      payload.return_photo_base64 = returnPhoto.base64;
      payload.return_photo_name = returnPhoto.name || 'return_equipment.jpg';
      payload.return_photo_mime_type = returnPhoto.mimeType || 'image/jpeg';
    }
    return this.request('/requests/action', {
      method: 'POST',
      body: payload
    });
  },

  async downloadBackup() {
    const token = this.getToken();
    try {
      const response = await fetch(`${API_BASE}/admin/backup`, {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!response.ok) {
        let msg = `ไม่สามารถสำรองข้อมูลได้ (HTTP ${response.status})`;
        try {
          const data = await response.json();
          if (data && data.message) msg = data.message;
        } catch (_) {}
        return { success: false, message: msg };
      }
      const blob = await response.blob();
      const dateStr = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lototo-backup-${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { success: true, message: `ดาวน์โหลดไฟล์สำรองข้อมูล lototo-backup-${dateStr}.json เรียบร้อย` };
    } catch (err) {
      return { success: false, message: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อสำรองข้อมูลได้' };
    }
  }
};

window.ApiClient = ApiClient;
