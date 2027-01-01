const { sendError } = require('../utils/responseHandler');
const { logErrorToFile } = require('./loggerMiddleware');

/**
 * 404 Not-Found Middleware (Module 5).
 * Triggered when no route matches the incoming HTTP method and path.
 */
const notFoundMiddleware = (req, res, next) => {
  return sendError(
    res,
    404,
    `Route not found: ${req.method} ${req.originalUrl}`
  );
};

/**
 * Global Error-Handling Middleware (Module 1, Module 3, Module 5).
 * Normalizes known errors (Mongoose, JWT, SQLite, JSON parse) and hides
 * internal stack traces and database details from API clients.
 */
const errorHandlerMiddleware = (err, req, res, next) => {
  // Always persist internal error details to logs/error.log
  logErrorToFile(err, req);

  if (process.env.NODE_ENV === 'development') {
    console.error(`[ErrorHandler] ${err.name}: ${err.message}`);
  }

  // Handle malformed JSON bodies sent by clients
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'Invalid JSON payload in request body.');
  }

  // Handle custom operational AppError
  if (err.isOperational) {
    return sendError(res, err.statusCode, err.message, err.errors);
  }

  // Mongoose invalid ObjectId (CastError)
  if (err.name === 'CastError') {
    return sendError(res, 400, `Invalid ${err.path || 'resource'} identifier format.`);
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((val) => val.message);
    return sendError(res, 400, 'Database validation failed.', errors);
  }

  // MongoDB duplicate key error (e.g., duplicate email)
  if (err.code === 11000) {
    const duplicateField = err.keyPattern ? Object.keys(err.keyPattern)[0] : 'field';
    return sendError(res, 409, `A record with that ${duplicateField} already exists.`);
  }

  // SQLite constraint errors (UNIQUE, FOREIGN KEY, NOT NULL)
  if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
    if (String(err.message).includes('UNIQUE')) {
      return sendError(res, 409, 'A record with that unique value already exists.');
    }
    if (String(err.message).includes('FOREIGN KEY')) {
      return sendError(res, 400, 'Invalid reference: related subject or record does not exist.');
    }
    return sendError(res, 400, 'Database constraint violation.');
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return sendError(res, 401, 'Invalid authentication token.');
  }
  if (err.name === 'TokenExpiredError') {
    return sendError(res, 401, 'Authentication token has expired. Please log in again.');
  }

  // Multer upload errors
  if (err.name === 'MulterError') {
    return sendError(res, 400, `File upload error: ${err.message}`);
  }

  // Fallback 500 Internal Server Error without leaking stack traces or DB internals
  return sendError(res, 500, 'An unexpected internal server error occurred.');
};

module.exports = {
  notFoundMiddleware,
  errorHandlerMiddleware
};
