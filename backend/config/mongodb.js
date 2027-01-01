const dns = require('dns');
const mongoose = require('mongoose');

const REQUIRED_DB_NAME = 'quizcore';

/**
 * On Windows, Node.js c-ares sometimes defaults dns.getServers() to ['127.0.0.1'],
 * causing mongodb+srv:// SRV lookups to fail with querySrv ECONNREFUSED.
 * When that happens, configure reliable public DNS resolvers for SRV lookups.
 */
const ensureSrvDnsResolution = (uri) => {
  if (!uri.startsWith('mongodb+srv://')) {
    return;
  }
  const servers = dns.getServers();
  if (
    process.platform === 'win32' &&
    servers.length > 0 &&
    servers.every((s) => s === '127.0.0.1' || s === '::1')
  ) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
};

/**
 * Validates that MONGO_URI is configured and not left as the placeholder.
 */
const validateMongoUri = () => {
  const uri = process.env.MONGO_URI;
  if (!uri || uri.trim() === '' || uri.includes('YOUR_MONGODB_ATLAS_URI')) {
    throw new Error(
      'MONGO_URI is not configured in backend/.env. Provide a valid MongoDB Atlas connection string.'
    );
  }
  const trimmed = uri.trim();
  ensureSrvDnsResolution(trimmed);
  return trimmed;
};

/**
 * Connects Mongoose to MongoDB Atlas using the "quizcore" database (Module 8).
 * Fails clearly if MongoDB is unavailable; never falls back to mock data.
 */
const connectMongoDB = async () => {
  const uri = validateMongoUri();

  mongoose.connection.on('connected', () => {
    console.log(`[MongoDB] Connected to database "${mongoose.connection.name}".`);
  });

  mongoose.connection.on('error', (err) => {
    console.error('[MongoDB] Connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Disconnected from MongoDB.');
  });

  await mongoose.connect(uri, {
    dbName: REQUIRED_DB_NAME,
    serverSelectionTimeoutMS: 8000
  });

  return mongoose.connection;
};

const disconnectMongoDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

module.exports = {
  REQUIRED_DB_NAME,
  ensureSrvDnsResolution,
  validateMongoUri,
  connectMongoDB,
  disconnectMongoDB
};
