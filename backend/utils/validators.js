const mongoose = require('mongoose');

/**
 * Pure validation helpers used across REST controllers, middleware,
 * and CSV/JSON import pipelines (Module 3).
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_DIFFICULTIES = ['easy', 'medium', 'hard'];

const isValidObjectId = (id) => {
  return (
    typeof id === 'string' &&
    mongoose.Types.ObjectId.isValid(id) &&
    new mongoose.Types.ObjectId(id).toString() === id
  );
};

const isValidEmail = (email) => {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
};

/**
 * Validates a question payload against QuizCore rules:
 * - question: required string, 10 to 1000 chars
 * - options: array of exactly 4 non-empty strings
 * - correctAnswer: integer 0, 1, 2, or 3
 * - difficulty: optional ('easy' | 'medium' | 'hard'), defaults to 'medium'
 * - isActive: optional boolean, defaults to true
 * - subjectId, categoryId: positive integers
 */
const validateQuestionPayload = (payload, { partial = false } = {}) => {
  const errors = [];
  const sanitized = {};

  if (!partial || payload.question !== undefined) {
    const q = typeof payload.question === 'string' ? payload.question.trim() : '';
    if (!q) {
      errors.push('Question text is required.');
    } else if (q.length < 3 || q.length > 1000) {
      errors.push('Question text must be between 3 and 1000 characters.');
    } else {
      sanitized.question = q;
    }
  }

  if (!partial || payload.options !== undefined) {
    if (!Array.isArray(payload.options) || payload.options.length !== 4) {
      errors.push('Exactly 4 options are required.');
    } else {
      const cleanedOptions = payload.options.map((opt) =>
        typeof opt === 'string' ? opt.trim() : ''
      );
      if (cleanedOptions.some((opt) => opt.length === 0)) {
        errors.push('All 4 options must be non-empty strings.');
      } else {
        sanitized.options = cleanedOptions;
      }
    }
  }

  if (!partial || payload.correctAnswer !== undefined) {
    const answerNum = Number(payload.correctAnswer);
    if (
      payload.correctAnswer === '' ||
      payload.correctAnswer === null ||
      payload.correctAnswer === undefined ||
      !Number.isInteger(answerNum) ||
      answerNum < 0 ||
      answerNum > 3
    ) {
      errors.push('correctAnswer must be an integer between 0 and 3.');
    } else {
      sanitized.correctAnswer = answerNum;
    }
  }

  if (payload.difficulty !== undefined && payload.difficulty !== '') {
    const diff = String(payload.difficulty).trim().toLowerCase();
    if (!VALID_DIFFICULTIES.includes(diff)) {
      errors.push('difficulty must be easy, medium, or hard.');
    } else {
      sanitized.difficulty = diff;
    }
  } else if (!partial) {
    sanitized.difficulty = 'medium';
  }

  if (payload.isActive !== undefined) {
    if (typeof payload.isActive === 'boolean') {
      sanitized.isActive = payload.isActive;
    } else if (payload.isActive === 'true' || payload.isActive === 'false') {
      sanitized.isActive = payload.isActive === 'true';
    } else {
      errors.push('isActive must be a boolean.');
    }
  } else if (!partial) {
    sanitized.isActive = true;
  }

  if (!partial || payload.subjectId !== undefined) {
    const subId = Number(payload.subjectId);
    if (!Number.isInteger(subId) || subId <= 0) {
      errors.push('subjectId must be a positive integer.');
    } else {
      sanitized.subjectId = subId;
    }
  }

  if (!partial || payload.categoryId !== undefined) {
    const catId = Number(payload.categoryId);
    if (!Number.isInteger(catId) || catId <= 0) {
      errors.push('categoryId must be a positive integer.');
    } else {
      sanitized.categoryId = catId;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized
  };
};

const validateRegistrationPayload = (payload) => {
  const errors = [];
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';
  const confirmPassword =
    typeof payload.confirmPassword === 'string' ? payload.confirmPassword : '';

  if (!name || name.length < 2 || name.length > 80) {
    errors.push('Name is required and must be between 2 and 80 characters.');
  }
  if (!isValidEmail(email)) {
    errors.push('A valid email address is required.');
  }
  if (!password || password.length < 6) {
    errors.push('Password must be at least 6 characters long.');
  }
  if (password !== confirmPassword) {
    errors.push('Password and confirmPassword do not match.');
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: { name, email, password }
  };
};

const validateLoginPayload = (payload) => {
  const errors = [];
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (!isValidEmail(email)) {
    errors.push('A valid email address is required.');
  }
  if (!password) {
    errors.push('Password is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: { email, password }
  };
};

const validateQuizSubmissionPayload = (payload) => {
  const errors = [];
  const { answers } = payload || {};

  if (!Array.isArray(answers) || answers.length === 0) {
    errors.push('answers must be a non-empty array.');
    return { valid: false, errors, sanitized: [] };
  }

  const seenQuestionIds = new Set();
  const sanitized = [];

  answers.forEach((entry, index) => {
    const qId = entry && typeof entry.questionId === 'string' ? entry.questionId.trim() : '';
    const selected = entry ? Number(entry.selectedOption) : NaN;

    if (!isValidObjectId(qId)) {
      errors.push(`answers[${index}].questionId is not a valid ObjectId.`);
    } else if (seenQuestionIds.has(qId)) {
      errors.push(`Duplicate questionId detected in submission: ${qId}`);
    } else {
      seenQuestionIds.add(qId);
    }

    if (
      entry?.selectedOption === '' ||
      entry?.selectedOption === null ||
      entry?.selectedOption === undefined ||
      !Number.isInteger(selected) ||
      selected < 0 ||
      selected > 3
    ) {
      errors.push(`answers[${index}].selectedOption must be an integer between 0 and 3.`);
    }

    if (isValidObjectId(qId) && Number.isInteger(selected) && selected >= 0 && selected <= 3) {
      sanitized.push({ questionId: qId, selectedOption: selected });
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    sanitized
  };
};

module.exports = {
  VALID_DIFFICULTIES,
  isValidObjectId,
  isValidEmail,
  validateQuestionPayload,
  validateRegistrationPayload,
  validateLoginPayload,
  validateQuizSubmissionPayload
};
