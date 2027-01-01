const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const app = require('../app');
const { initializeSqlite } = require('../config/sqlite');
const { connectMongoDB } = require('../config/mongodb');

let initPromise = null;

const ensureInitialized = async () => {
  if (!initPromise) {
    initPromise = (async () => {
      await initializeSqlite();
      if (mongoose.connection.readyState !== 1) {
        await connectMongoDB();
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
};

module.exports = async (req, res) => {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err) {
    console.error('[Vercel API Init Error]', err.message);
    return res.status(500).json({
      success: false,
      message: 'Backend initialization failed: ' + err.message
    });
  }
};
