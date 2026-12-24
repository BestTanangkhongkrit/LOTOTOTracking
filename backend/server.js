/**
 * LOTOTO Safety System - Production Server Entrypoint
 *
 * Defaults to Microsoft Azure Free Plan mode (App Service F1 persistent storage on /home)
 * with zero external Azure SQL / Blob cost. Set STORAGE_MODE=azure to use Azure SQL & Blob.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const config = require('./config');
const { DatabaseService } = require('./db');
const { LocalDatabaseService } = require('./local_db');
const AzureBlobStorageService = require('./azure_storage');
const { LocalPhotoStorageService } = require('./local_storage');
const { createApp } = require('./app');

function ensureFreePlanJwtSecret(dataDir) {
  if (config.isAuthConfigured) return;
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const secretFile = path.join(dataDir, '.jwt_secret');
    let secret = '';
    if (fs.existsSync(secretFile)) {
      secret = fs.readFileSync(secretFile, 'utf8').trim();
    }
    if (!secret || secret.length < 32) {
      secret = crypto.randomBytes(48).toString('hex');
      fs.writeFileSync(secretFile, secret, { encoding: 'utf8', mode: 0o600 });
      console.log(`[LOTOTO Free Plan] Generated persistent JWT secret in ${secretFile}`);
    }
    config.auth.jwtSecret = secret;
  } catch (err) {
    console.warn('[LOTOTO Config] Could not persist fallback JWT secret:', err.message);
  }
}

async function startServer() {
  const isFreePlan = config.storageMode === 'free';
  let db;
  let storage;

  if (isFreePlan) {
    ensureFreePlanJwtSecret(config.dataDir);
    db = new LocalDatabaseService(config.dataDir);
    storage = new LocalPhotoStorageService({
      dataDir: config.dataDir,
      sasExpiryHours: config.storage.sasExpiryHours,
      getSigningSecret: () => config.auth.jwtSecret
    });
    console.log(`[LOTOTO Azure Free Plan] Persistent storage active at: ${config.dataDir}`);
  } else {
    db = new DatabaseService(config.sql);
    storage = new AzureBlobStorageService(config.storage);
    if (!db.isConfigured) {
      console.warn('[LOTOTO Config] WARNING: Azure SQL environment variables are incomplete.');
    }
    if (!storage.isConfigured) {
      console.warn('[LOTOTO Config] WARNING: AZURE_STORAGE_CONNECTION_STRING is not configured.');
    }
  }

  if (!config.isAuthConfigured) {
    console.warn('[LOTOTO Config] WARNING: JWT_SECRET is missing or shorter than 16 characters.');
  }

  if (db.isConfigured) {
    try {
      await db.getPool();
      console.log(
        isFreePlan
          ? '[LOTOTO Database] Ready (Embedded Persistent Storage - Azure Free Plan)'
          : '[LOTOTO Database] Connected to Microsoft Azure SQL Database'
      );
      if (config.autoInitSchema) {
        await db.ensureSchema();
        console.log('[LOTOTO Database] Schema & seed data verified');
      }
      await db.bootstrapAdminIfEmpty(config.bootstrapAdmin);
    } catch (err) {
      console.error('[LOTOTO Database] Initial connection/schema check failed:', err.message);
    }
  }

  const app = createApp({ config, db, storage });

  app.listen(config.port, () => {
    console.log(`[LOTOTO Server] Running on port ${config.port} (${config.nodeEnv}, mode=${config.storageMode})`);
  });
}

startServer().catch((err) => {
  console.error('[LOTOTO Server] Fatal startup error:', err);
  process.exit(1);
});
