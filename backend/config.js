/**
 * Centralized Environment & Runtime Configuration
 */

const path = require('path');
require('dotenv').config();

function resolveDefaultDataDir() {
  if (process.env.DATA_DIR && String(process.env.DATA_DIR).trim()) {
    return path.resolve(String(process.env.DATA_DIR).trim());
  }
  // On Microsoft Azure App Service (Linux or Windows), /home persists across restarts & deployments
  if (process.env.WEBSITE_SITE_NAME) {
    if (process.platform === 'win32') {
      return path.join(process.env.HOME || 'D:\\home', 'lototo-data');
    }
    return '/home/lototo-data';
  }
  return path.join(__dirname, '..', 'data');
}

function resolveStorageMode() {
  const raw = String(process.env.STORAGE_MODE || 'free').trim().toLowerCase();
  if (raw === 'azure' || raw === 'azure-sql' || raw === 'sql') {
    return 'azure';
  }
  return 'free';
}

function parseBoolean(value, defaultValue) {
  if (value === undefined || value === null || value === '') return defaultValue;
  return String(value).trim().toLowerCase() === 'true';
}

function parseIntOrDefault(value, defaultValue) {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

function isPlaceholder(value) {
  if (!value) return true;
  const v = String(value).trim();
  return (
    v === '' ||
    v.includes('your-azure-sql-server') ||
    v.includes('YourStrongPasswordHere') ||
    v.includes('YourAccountKey') ||
    v.includes('YourAzureConnectionString') ||
    v.includes('replace-with-a-strong-random-secret')
  );
}

const config = {
  port: parseIntOrDefault(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'production',
  storageMode: resolveStorageMode(),
  dataDir: resolveDefaultDataDir(),

  auth: {
    jwtSecret: isPlaceholder(process.env.JWT_SECRET) ? '' : process.env.JWT_SECRET.trim(),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
    allowSelfRegister: parseBoolean(process.env.ALLOW_SELF_REGISTER, true)
  },

  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),

  autoInitSchema: parseBoolean(process.env.AUTO_INIT_SCHEMA, true),

  sql: {
    server: isPlaceholder(process.env.AZURE_SQL_SERVER) ? '' : process.env.AZURE_SQL_SERVER.trim(),
    database: (process.env.AZURE_SQL_DATABASE || '').trim(),
    user: (process.env.AZURE_SQL_USER || '').trim(),
    password: isPlaceholder(process.env.AZURE_SQL_PASSWORD) ? '' : process.env.AZURE_SQL_PASSWORD,
    port: parseIntOrDefault(process.env.AZURE_SQL_PORT, 1433),
    encrypt: parseBoolean(process.env.AZURE_SQL_ENCRYPT, true),
    trustServerCertificate: parseBoolean(process.env.AZURE_SQL_TRUST_SERVER_CERTIFICATE, false)
  },

  storage: {
    connectionString: isPlaceholder(process.env.AZURE_STORAGE_CONNECTION_STRING)
      ? ''
      : process.env.AZURE_STORAGE_CONNECTION_STRING.trim(),
    accountName: (process.env.AZURE_STORAGE_ACCOUNT_NAME || '').trim(),
    containerName: (process.env.AZURE_STORAGE_CONTAINER_NAME || 'lototo-isolation-photos').trim(),
    sasExpiryHours: parseIntOrDefault(process.env.AZURE_SAS_EXPIRY_HOURS, 24)
  },

  bootstrapAdmin: {
    username: (process.env.BOOTSTRAP_ADMIN_USERNAME || '').trim(),
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD || '',
    name: (process.env.BOOTSTRAP_ADMIN_NAME || 'System Administrator').trim(),
    position: (process.env.BOOTSTRAP_ADMIN_POSITION || 'System Administrator').trim(),
    responsibleArea: (process.env.BOOTSTRAP_ADMIN_AREA || 'Plant Operations').trim()
  },

  get isSqlConfigured() {
    if (this.storageMode === 'free') return true;
    return Boolean(this.sql.server && this.sql.database && this.sql.user && this.sql.password);
  },

  get isStorageConfigured() {
    if (this.storageMode === 'free') return true;
    return Boolean(this.storage.connectionString && this.storage.containerName);
  },

  get isAuthConfigured() {
    return Boolean(this.auth.jwtSecret && this.auth.jwtSecret.length >= 16);
  },

  getMissingConfigKeys() {
    const missing = [];
    if (!this.auth.jwtSecret || this.auth.jwtSecret.length < 16) missing.push('JWT_SECRET');
    if (this.storageMode !== 'free') {
      if (!this.sql.server) missing.push('AZURE_SQL_SERVER');
      if (!this.sql.database) missing.push('AZURE_SQL_DATABASE');
      if (!this.sql.user) missing.push('AZURE_SQL_USER');
      if (!this.sql.password) missing.push('AZURE_SQL_PASSWORD');
      if (!this.storage.connectionString) missing.push('AZURE_STORAGE_CONNECTION_STRING');
      if (!this.storage.containerName) missing.push('AZURE_STORAGE_CONTAINER_NAME');
    }
    return missing;
  }
};

module.exports = config;
