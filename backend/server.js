/**
 * LOTOTO Safety System - Production Server Entrypoint
 */

const config = require('./config');
const { DatabaseService } = require('./db');
const AzureBlobStorageService = require('./azure_storage');
const { createApp } = require('./app');

async function startServer() {
  const db = new DatabaseService(config.sql);
  const storage = new AzureBlobStorageService(config.storage);

  if (!config.isAuthConfigured) {
    console.warn('[LOTOTO Config] WARNING: JWT_SECRET is missing or shorter than 16 characters.');
  }
  if (!db.isConfigured) {
    console.warn('[LOTOTO Config] WARNING: Azure SQL environment variables are incomplete.');
  }
  if (!storage.isConfigured) {
    console.warn('[LOTOTO Config] WARNING: AZURE_STORAGE_CONNECTION_STRING is not configured.');
  }

  if (db.isConfigured) {
    try {
      await db.getPool();
      console.log('[LOTOTO Database] Connected to Microsoft Azure SQL Database');
      if (config.autoInitSchema) {
        await db.ensureSchema();
        console.log('[LOTOTO Database] Schema verified/initialized');
      }
      await db.bootstrapAdminIfEmpty(config.bootstrapAdmin);
    } catch (err) {
      console.error('[LOTOTO Database] Initial connection/schema check failed:', err.message);
    }
  }

  const app = createApp({ config, db, storage });

  app.listen(config.port, () => {
    console.log(`[LOTOTO Server] Running on port ${config.port} (${config.nodeEnv})`);
  });
}

startServer().catch((err) => {
  console.error('[LOTOTO Server] Fatal startup error:', err);
  process.exit(1);
});
