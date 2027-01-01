const { AppError } = require('../utils/responseHandler');
const {
  isValidObjectId,
  validateQuestionPayload,
  validateRegistrationPayload,
  validateLoginPayload,
  validateQuizSubmissionPayload
} = require('../utils/validators');

/**
 * Request Validation Middleware factories (Module 3 & Module 5).
 * Validates route parameters and JSON request bodies before controllers execute.
 */

const validateObjectIdParam = (paramName = 'id') => (req, res, next) => {
  const value = req.params[paramName];
  if (!isValidObjectId(value)) {
    return next(new AppError(`Invalid ${paramName} parameter: must be a valid MongoDB ObjectId.`, 400));
  }
  return next();
};

const validateCreateQuestion = (req, res, next) => {
  const { valid, errors, sanitized } = validateQuestionPayload(req.body, { partial: false });
  if (!valid) {
    return next(new AppError('Question validation failed.', 400, errors));
  }
  req.validatedBody = sanitized;
  return next();
};

const validateUpdateQuestion = (req, res, next) => {
  const allowedFields = [
    'question',
    'options',
    'correctAnswer',
    'difficulty',
    'isActive',
    'subjectId',
    'categoryId'
  ];
  const hasAnyField = allowedFields.some((field) => req.body[field] !== undefined);
  if (!hasAnyField) {
    return next(new AppError('At least one valid question field must be provided for update.', 400));
  }

  const { valid, errors, sanitized } = validateQuestionPayload(req.body, { partial: true });
  if (!valid) {
    return next(new AppError('Question update validation failed.', 400, errors));
  }
  req.validatedBody = sanitized;
  return next();
};

const validateRegister = (req, res, next) => {
  const { valid, errors, sanitized } = validateRegistrationPayload(req.body);
  if (!valid) {
    return next(new AppError('Registration validation failed.', 400, errors));
  }
  req.validatedBody = sanitized;
  return next();
};

const validateLogin = (req, res, next) => {
  const { valid, errors, sanitized } = validateLoginPayload(req.body);
  if (!valid) {
    return next(new AppError('Login validation failed.', 400, errors));
  }
  req.validatedBody = sanitized;
  return next();
};

const validateQuizSubmission = (req, res, next) => {
  // Allow empty answers when auto-terminated for cheating (4 warnings)
  if (req.body && req.body.terminatedForCheating === true && Array.isArray(req.body.answers) && req.body.answers.length === 0) {
    req.validatedBody = { answers: [] };
    return next();
  }
  const { valid, errors, sanitized } = validateQuizSubmissionPayload(req.body);
  if (!valid) {
    return next(new AppError('Quiz submission validation failed.', 400, errors));
  }
  req.validatedBody = { answers: sanitized };
  return next();
};

module.exports = {
  validateObjectIdParam,
  validateCreateQuestion,
  validateUpdateQuestion,
  validateRegister,
  validateLogin,
  validateQuizSubmission
};
