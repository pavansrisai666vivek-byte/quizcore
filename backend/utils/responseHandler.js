/**
 * Standard JSON Response Helpers (Module 1 & Module 3)
 * Keeps every API response in a consistent format:
 * { success: boolean, message: string, data?: any, meta?: object }
 */

/**
 * Send a standardized success JSON response.
 * @param {import('express').Response} res
 * @param {number} statusCode - HTTP status code (200, 201, etc.)
 * @param {string} message - Human-readable status message
 * @param {*} [data=null] - Response payload
 * @param {object} [meta] - Optional pagination or summary metadata
 */
const sendSuccess = (res, statusCode, message, data = null, meta = undefined) => {
  const payload = {
    success: true,
    message,
    data
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
};

/**
 * Send a standardized error JSON response.
 * Never exposes internal database stack traces to normal API clients.
 * @param {import('express').Response} res
 * @param {number} statusCode - HTTP error status code (400, 401, 403, 404, 500)
 * @param {string} message - Safe error message
 * @param {Array} [errors] - Optional list of validation error details
 */
const sendError = (res, statusCode, message, errors = undefined) => {
  const payload = {
    success: false,
    message
  };

  if (errors !== undefined) {
    payload.errors = errors;
  }

  return res.status(statusCode).json(payload);
};

/**
 * Custom operational error class for predictable API error handling.
 */
class AppError extends Error {
  /**
   * @param {string} message - Safe client-facing error message
   * @param {number} statusCode - HTTP status code
   * @param {Array} [errors] - Optional validation errors array
   */
  constructor(message, statusCode = 500, errors = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = {
  sendSuccess,
  sendError,
  AppError
};
