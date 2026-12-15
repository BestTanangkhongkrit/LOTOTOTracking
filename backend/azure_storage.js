/**
 * Microsoft Azure Blob Storage Integration Module (Production)
 *
 * Uses @azure/storage-blob SDK to upload isolation photos into a private
 * Azure Blob container and generates time-limited read SAS URLs for viewing.
 */

const {
  BlobServiceClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
  SASProtocol
} = require('@azure/storage-blob');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif'
]);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

function parseConnectionStringParts(connectionString) {
  const parts = {};
  if (!connectionString) return parts;
  for (const segment of connectionString.split(';')) {
    const idx = segment.indexOf('=');
    if (idx > 0) {
      const key = segment.slice(0, idx).trim();
      const val = segment.slice(idx + 1).trim();
      parts[key] = val;
    }
  }
  return parts;
}

function parseBase64Image(fileContent, fallbackMimeType = 'image/jpeg') {
  if (Buffer.isBuffer(fileContent)) {
    return { buffer: fileContent, mimeType: fallbackMimeType };
  }
  if (typeof fileContent !== 'string' || !fileContent.trim()) {
    throw new Error('ข้อมูลรูปภาพไม่ถูกต้อง');
  }

  const dataUrlMatch = fileContent.match(/^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    return {
      mimeType: dataUrlMatch[1].toLowerCase(),
      buffer: Buffer.from(dataUrlMatch[2], 'base64')
    };
  }

  return {
    mimeType: fallbackMimeType.toLowerCase(),
    buffer: Buffer.from(fileContent, 'base64')
  };
}

class AzureBlobStorageService {
  constructor(config = {}) {
    this.connectionString = config.connectionString || process.env.AZURE_STORAGE_CONNECTION_STRING || '';
    const connParts = parseConnectionStringParts(this.connectionString);
    this.accountName = config.accountName || process.env.AZURE_STORAGE_ACCOUNT_NAME || connParts.AccountName || '';
    this.accountKey = connParts.AccountKey || '';
    this.containerName = config.containerName || process.env.AZURE_STORAGE_CONTAINER_NAME || 'lototo-isolation-photos';
    this.sasExpiryHours = Number(config.sasExpiryHours || process.env.AZURE_SAS_EXPIRY_HOURS || 24);
    this.isConfigured = Boolean(
      this.connectionString &&
      this.containerName &&
      !this.connectionString.includes('YourAccountKey') &&
      !this.connectionString.includes('YourAzureConnectionString')
    );
    this.containerReady = false;
  }

  getBlobServiceClient() {
    if (!this.isConfigured) {
      const err = new Error('Azure Blob Storage ยังไม่ได้ตั้งค่า (กรุณาตรวจสอบ AZURE_STORAGE_CONNECTION_STRING)');
      err.statusCode = 503;
      throw err;
    }
    return BlobServiceClient.fromConnectionString(this.connectionString);
  }

  async ensureContainer(blobServiceClient) {
    const containerClient = blobServiceClient.getContainerClient(this.containerName);
    if (!this.containerReady) {
      await containerClient.createIfNotExists();
      this.containerReady = true;
    }
    return containerClient;
  }

  /**
   * Uploads an isolation photo to Microsoft Azure Blob Storage.
   */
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

    const blobServiceClient = this.getBlobServiceClient();
    const containerClient = await this.ensureContainer(blobServiceClient);

    const timestamp = Date.now();
    const cleanCode = (lototoCode || 'loto').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const cleanFileName = (fileName || 'isolation_point.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
    const blobName = `${cleanCode}_${timestamp}_${cleanFileName}`;

    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    await blockBlobClient.uploadData(buffer, {
      blobHTTPHeaders: {
        blobContentType: resolvedMime
      }
    });

    return {
      success: true,
      blobUrl: blockBlobClient.url,
      displayUrl: this.getReadSasUrl(blobName, blockBlobClient.url),
      blobName,
      container: this.containerName,
      account: this.accountName,
      uploadedAt: new Date().toISOString()
    };
  }

  /**
   * Generates a read-only SAS URL so images in a private container can be viewed safely.
   */
  getReadSasUrl(blobName, baseUrl = null) {
    if (!blobName) return baseUrl || null;
    const cleanBaseUrl =
      baseUrl ||
      (this.accountName
        ? `https://${this.accountName}.blob.core.windows.net/${this.containerName}/${blobName}`
        : null);

    if (!this.isConfigured || !this.accountName || !this.accountKey || !cleanBaseUrl) {
      return cleanBaseUrl;
    }

    try {
      const credential = new StorageSharedKeyCredential(this.accountName, this.accountKey);
      const startsOn = new Date(Date.now() - 5 * 60 * 1000);
      const expiresOn = new Date(Date.now() + this.sasExpiryHours * 60 * 60 * 1000);
      const sas = generateBlobSASQueryParameters(
        {
          containerName: this.containerName,
          blobName,
          permissions: BlobSASPermissions.parse('r'),
          startsOn,
          expiresOn,
          protocol: SASProtocol.Https
        },
        credential
      ).toString();

      return `${cleanBaseUrl}?${sas}`;
    } catch (err) {
      console.warn('[Azure Storage] Failed to generate read SAS URL:', err.message);
      return cleanBaseUrl;
    }
  }
}

module.exports = AzureBlobStorageService;
