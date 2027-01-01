const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');

const { sendSuccess, sendError } = require('./utils/responseHandler');
const { requestLogger } = require('./middleware/loggerMiddleware');
const {
  notFoundMiddleware,
  errorHandlerMiddleware
} = require('./middleware/errorMiddleware');

const authRoutes = require('./routes/authRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const questionRoutes = require('./routes/questionRoutes');
const quizRoutes = require('./routes/quizRoutes');
const resultRoutes = require('./routes/resultRoutes');
const adminRoutes = require('./routes/adminRoutes');
const subjectAdminRoutes = require('./routes/subjectAdminRoutes');
const leaderboardRoutes = require('./routes/leaderboardRoutes');
const syllabusRoutes = require('./routes/syllabusRoutes');

const app = express();

/**
 * Recursively removes keys starting with "$" or containing "."
 * to protect MongoDB queries from NoSQL operator injection (Part 6).
 */
const sanitizeObject = (target) => {
  if (!target || typeof target !== 'object') {
    return target;
  }

  if (Array.isArray(target)) {
    return target.map((item) => sanitizeObject(item));
  }

  const sanitized = {};
  for (const [key, value] of Object.entries(target)) {
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    sanitized[key] = sanitizeObject(value);
  }
  return sanitized;
};

const noSqlSanitizeMiddleware = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params);
  }
  next();
};

// Core security and parsing middleware (Module 1, 5, Part 6)
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (Postman, curl, mobile apps)
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin === 'http://localhost:5173' ||
        origin === 'http://127.0.0.1:5173' ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(noSqlSanitizeMiddleware);
app.use(requestLogger);

// Module 1: API Root & Health Check Endpoints
app.get('/api', (req, res) => {
  return sendSuccess(res, 200, 'Welcome to QuizCore Backend API', {
    name: 'QuizCore – Secure Online Quiz Management System',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      databaseHealth: '/api/health/database',
      auth: '/api/auth',
      subjects: '/api/subjects',
      categories: '/api/categories',
      questions: '/api/questions',
      quizzes: '/api/quizzes',
      results: '/api/results',
      admin: '/api/admin',
      subjectAdmin: '/api/subject-admin',
      leaderboard: '/api/leaderboard'
    }
  });
});

app.get('/api/health', (req, res) => {
  return sendSuccess(res, 200, 'QuizCore API server is healthy.', {
    status: 'UP',
    uptimeSeconds: Math.round(process.uptime()),
    nodeVersion: process.version,
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/health/database', async (req, res, next) => {
  try {
    // Check Mongoose connection state (0=disconnected, 1=connected, 2=connecting, 3=disconnecting)
    const mongoReadyState = mongoose.connection.readyState;
    const mongoStates = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    };

    let sqliteStatus = 'not_initialized';
    try {
      const { checkSqliteHealth } = require('./config/sqlite');
      const ok = await checkSqliteHealth();
      sqliteStatus = ok ? 'connected' : 'unavailable';
    } catch (err) {
      sqliteStatus = err.code === 'MODULE_NOT_FOUND' ? 'not_initialized' : 'error';
    }

    const mongoConnected = mongoReadyState === 1;
    const sqliteConnected = sqliteStatus === 'connected';
    const overallOk = mongoConnected && sqliteConnected;

    const healthData = {
      mongodb: {
        status: mongoStates[mongoReadyState] || 'unknown',
        database: mongoConnected ? mongoose.connection.name : null
      },
      sqlite: {
        status: sqliteStatus
      }
    };

    if (!overallOk) {
      return res.status(503).json({
        success: false,
        message: 'One or more databases are not ready.',
        data: healthData
      });
    }

    return sendSuccess(res, 200, 'All databases are connected and healthy.', healthData);
  } catch (err) {
    return next(err);
  }
});

// Modular Routing (Module 1)
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/subject-admin', subjectAdminRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/syllabus', syllabusRoutes);

// 404 and Global Error Handling Middleware (Module 5)
app.use(notFoundMiddleware);
app.use(errorHandlerMiddleware);

module.exports = app;
