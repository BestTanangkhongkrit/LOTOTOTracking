/**
 * Local Persistent Photo Storage Service for Microsoft Azure Free Plan (App Service F1)
 *
 * Stores borrow & return equipment photos in App Service persistent storage
 * (/home/lototo-data/uploads on Linux) and serves them via HMAC-SHA256 signed URLs
 * without requiring a paid Azure Blob Storage account.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/heic', '.heic'],
  ['image/heif', '.heif']
]);

const EXT_TO_MIME = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.heic', 'image/heic'],
  ['.heif', 'image/heif']
]);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

function parseBase64Image(fileContent, fallbackMimeType = 'image/jpeg') {
  if (Buffer.isBuffer(fileContent)) {
    return { buffer: fileContent, mimeType: fallbackMimeType };
  }
  if (typeof fileContent !== 'string' || !fileContent.trim()) {
    const err = new Error('ข้อมูลรูปภาพไม่ถูกต้อง');
    err.statusCode = 400;
    throw err;
  }

  const dataUrlMatch = fileContent.match(/^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    return {
      mimeType: dataUrlMatch[1].toLowerCase(),
      buffer: Buffer.from(dataUrlMatch[2], 'base64')
    };
  }

  return {
    mimeType: String(fallbackMimeType || 'image/jpeg').toLowerCase(),
    buffer: Buffer.from(fileContent, 'base64')
  };
}

class LocalPhotoStorageService {
  constructor(options = {}) {
    this.dataDir = options.dataDir || path.join(__dirname, '..', 'data');
    this.uploadsDir = path.join(this.dataDir, 'uploads');
    this.containerName = 'local-persistent-uploads';
    this.sasExpiryHours = Number(options.sasExpiryHours || 24);
    this.getSigningSecret = typeof options.getSigningSecret === 'function'
      ? options.getSigningSecret
      : () => String(options.signingSecret || '');
    this.isConfigured = true;
    this.mode = 'free';
  }

  ensureUploadsDir() {
    fs.mkdirSync(this.uploadsDir, { recursive: true });
  }

  signBlob(blobName, expiresAtEpochSec) {
    const secret = String(this.getSigningSecret() || '');
    if (!secret) return '';
    return crypto
      .createHmac('sha256', secret)
      .update(`${blobName}:${expiresAtEpochSec}`)
      .digest('hex');
  }

  verifyReadSignature(blobName, expParam, sigParam) {
    if (!blobName || !/^[a-zA-Z0-9._-]+$/.test(blobName)) return false;
    const exp = Number(expParam);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
    const expected = this.signBlob(blobName, exp);
    if (!expected || typeof sigParam !== 'string' || sigParam.length !== expected.length) {
      return false;
    }
    try {
      return crypto.timingSafeEqual(Buffer.from(sigParam, 'utf8'), Buffer.from(expected, 'utf8'));
    } catch (_) {
      return false;
    }
  }

  async uploadIsolationPhoto({ lototoCode, fileName, mimeType, fileContent }) {
    const { buffer, mimeType: resolvedMime } = parseBase64Image(fileContent, mimeType || 'image/jpeg');

    if (!ALLOWED_MIME_TYPES.has(resolvedMime)) {
      const err = new Error('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG, WEBP หรือ HEIC เท่านั้น');
      err.statusCode = 400;
      throw err;
    }
    if (!buffer || buffer.length === 0) {
      const err = new Error('ไฟล์รูปภาพว่างเปล่า');
      err.statusCode = 400;
      throw err;
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      const err = new Error('ขนาดรูปภาพต้องไม่เกิน 10 MB');
      err.statusCode = 400;
      throw err;
    }

    this.ensureUploadsDir();

    const timestamp = Date.now();
    const rand = Math.floor(1000 + Math.random() * 9000);
    const cleanCode = String(lototoCode || 'loto')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .toLowerCase()
      .slice(0, 40);
    const defaultExt = ALLOWED_MIME_TYPES.get(resolvedMime) || '.jpg';
    const rawBase = path.basename(String(fileName || `photo${defaultExt}`)).replace(/[^a-zA-Z0-9._-]/g, '_');
    const cleanFileName = rawBase.includes('.') ? rawBase.slice(-60) : `${rawBase.slice(-50)}${defaultExt}`;
    const blobName = `${cleanCode}_${timestamp}_${rand}_${cleanFileName}`;
    const targetPath = path.join(this.uploadsDir, blobName);

    await fs.promises.writeFile(targetPath, buffer);
    const baseUrl = `/api/uploads/${encodeURIComponent(blobName)}`;

    return {
      success: true,
      blobUrl: baseUrl,
      displayUrl: this.getReadSasUrl(blobName, baseUrl),
      blobName,
      container: this.containerName,
      account: 'azure-app-service-free',
      uploadedAt: new Date().toISOString()
    };
  }

  getReadSasUrl(blobName, baseUrl = null) {
    if (!blobName || !/^[a-zA-Z0-9._-]+$/.test(blobName)) {
      return baseUrl || null;
    }
    const cleanBase = `/api/uploads/${encodeURIComponent(blobName)}`;
    const exp = Math.floor(Date.now() / 1000) + Math.max(1, this.sasExpiryHours) * 3600;
    const sig = this.signBlob(blobName, exp);
    if (!sig) return cleanBase;
    return `${cleanBase}?exp=${exp}&sig=${sig}`;
  }

  resolvePhotoFile(blobName) {
    if (!blobName || !/^[a-zA-Z0-9._-]+$/.test(blobName)) return null;
    const resolvedUploads = path.resolve(this.uploadsDir);
    const filePath = path.resolve(resolvedUploads, blobName);
    if (!filePath.startsWith(resolvedUploads + path.sep)) return null;
    if (!fs.existsSync(filePath)) return null;
    const ext = path.extname(blobName).toLowerCase();
    return {
      filePath,
      mimeType: EXT_TO_MIME.get(ext) || 'application/octet-stream'
    };
  }

  async deletePhoto(blobName) {
    const info = this.resolvePhotoFile(blobName);
    if (!info) return false;
    try {
      await fs.promises.unlink(info.filePath);
      return true;
    } catch (_) {
      return false;
    }
  }

  getUploadStats() {
    let uploadCount = 0;
    let uploadsBytes = 0;
    try {
      if (fs.existsSync(this.uploadsDir)) {
        const entries = fs.readdirSync(this.uploadsDir);
        for (const name of entries) {
          const full = path.join(this.uploadsDir, name);
          try {
            const st = fs.statSync(full);
            if (st.isFile()) {
              uploadCount += 1;
              uploadsBytes += st.size;
            }
          } catch (_) {}
        }
      }
    } catch (_) {}
    return { uploadCount, uploadsBytes };
  }
}

module.exports = { LocalPhotoStorageService };
