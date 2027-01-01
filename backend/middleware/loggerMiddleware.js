const fs = require('fs');
const os = require('os');
const path = require('path');

const LOGS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-logs')
  : path.join(__dirname, '..', 'logs');
const ACTIVITY_LOG_PATH = path.join(LOGS_DIR, 'activity.log');
const ERROR_LOG_PATH = path.join(LOGS_DIR, 'error.log');
const AUDIT_LOG_PATH = path.join(LOGS_DIR, 'audit.log');

// Rolling in-memory API performance metrics (Module 5 & API Monitoring)
const metricsStore = {
  totalRequests: 0,
  statusCounts: { s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0 },
  recentDurationsMs: [],
  recentErrors: [],
  routeHits: new Map()
};

const ensureLogsDir = async () => {
  await fs.promises.mkdir(LOGS_DIR, { recursive: true });
};

/**
 * Appends a log line asynchronously using Node.js fs.promises (Module 5 & Module 6).
 */
const appendLogAsync = async (filePath, entry) => {
  try {
    await ensureLogsDir();
    await fs.promises.appendFile(filePath, `${entry}\n`, 'utf8');
  } catch (err) {
    console.error('Failed to write log file:', err.message);
  }
};

/**
 * Records a structured JSON audit event into logs/audit.log asynchronously.
 * Covers admin question changes, student logins, failed logins, quiz submissions, and DB operations.
 */
const recordAuditEvent = (eventType, details = {}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    eventType,
    actorId: details.actorId || null,
    actorEmail: details.actorEmail || null,
    actorRole: details.actorRole || null,
    message: details.message || eventType,
    metadata: details.metadata || {}
  };
  appendLogAsync(AUDIT_LOG_PATH, JSON.stringify(entry));
};

/**
 * Reads structured audit events from logs/audit.log with optional eventType filter.
 */
const readAuditEvents = async ({ eventType = '', limit = 50 } = {}) => {
  try {
    const content = await fs.promises.readFile(AUDIT_LOG_PATH, 'utf8');
    const parsed = content
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    const filtered = eventType
      ? parsed.filter((ev) => ev.eventType === eventType)
      : parsed;

    const maxItems = Math.min(Math.max(1, Number(limit) || 50), 200);
    return {
      totalEvents: filtered.length,
      events: filtered.slice(-maxItems).reverse()
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { totalEvents: 0, events: [] };
    }
    throw err;
  }
};

/**
 * Request logging & API latency monitoring middleware (Module 5).
 */
const requestLogger = (req, res, next) => {
  const startHr = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startHr) / 1e6;
    const roundedMs = Number(durationMs.toFixed(2));
    const timestamp = new Date().toISOString();
    const userLabel = req.user ? `${req.user.role}:${req.user.id}` : 'anonymous';
    const logLine = `[${timestamp}] ${req.method} ${req.originalUrl} ${res.statusCode} ${roundedMs}ms user=${userLabel} ip=${req.ip}`;

    // Update rolling API monitoring metrics
    metricsStore.totalRequests += 1;
    if (res.statusCode >= 500) metricsStore.statusCounts.s5xx += 1;
    else if (res.statusCode >= 400) metricsStore.statusCounts.s4xx += 1;
    else if (res.statusCode >= 300) metricsStore.statusCounts.s3xx += 1;
    else metricsStore.statusCounts.s2xx += 1;

    metricsStore.recentDurationsMs.push(roundedMs);
    if (metricsStore.recentDurationsMs.length > 200) {
      metricsStore.recentDurationsMs.shift();
    }

    const routeKey = `${req.method} ${req.baseUrl}${req.route ? req.route.path : req.path}`;
    metricsStore.routeHits.set(routeKey, (metricsStore.routeHits.get(routeKey) || 0) + 1);

    if (process.env.NODE_ENV !== 'test') {
      console.log(logLine);
    }

    appendLogAsync(ACTIVITY_LOG_PATH, logLine);
  });

  next();
};

/**
 * Logs application errors to logs/error.log and rolling monitoring store.
 */
const logErrorToFile = (err, req) => {
  const timestamp = new Date().toISOString();
  const method = req ? req.method : 'SYSTEM';
  const url = req ? req.originalUrl : 'N/A';

  metricsStore.recentErrors.push({
    timestamp,
    method,
    url,
    name: err.name || 'Error',
    message: err.message
  });
  if (metricsStore.recentErrors.length > 30) {
    metricsStore.recentErrors.shift();
  }

  const logEntry = `[${timestamp}] ERROR ${method} ${url} | ${err.name}: ${err.message}\n${err.stack || ''}\n---`;
  appendLogAsync(ERROR_LOG_PATH, logEntry);
};

/**
 * Computes API monitoring summary from rolling request durations & status counts.
 */
const getApiMonitoringMetrics = () => {
  const durations = [...metricsStore.recentDurationsMs].sort((a, b) => a - b);
  const count = durations.length;
  const avgMs = count
    ? Number((durations.reduce((acc, v) => acc + v, 0) / count).toFixed(2))
    : 0;
  const p95Ms = count ? durations[Math.min(count - 1, Math.floor(count * 0.95))] : 0;
  const maxMs = count ? durations[count - 1] : 0;

  const topEndpoints = Array.from(metricsStore.routeHits.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([endpoint, hits]) => ({ endpoint, hits }));

  return {
    totalRequests: metricsStore.totalRequests,
    statusCounts: { ...metricsStore.statusCounts },
    latency: {
      sampleSize: count,
      avgResponseTimeMs: avgMs,
      p95ResponseTimeMs: p95Ms,
      maxResponseTimeMs: maxMs
    },
    topEndpoints,
    recentErrors: [...metricsStore.recentErrors].reverse().slice(0, 10)
  };
};

module.exports = {
  requestLogger,
  logErrorToFile,
  recordAuditEvent,
  readAuditEvents,
  getApiMonitoringMetrics,
  ACTIVITY_LOG_PATH,
  ERROR_LOG_PATH,
  AUDIT_LOG_PATH
};
