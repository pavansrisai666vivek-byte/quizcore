const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Question = require('../models/Question');
const Result = require('../models/Result');
const { initializeSqlite } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');
const { getJwtSecret } = require('../middleware/authMiddleware');
const { VALID_DIFFICULTIES, isValidObjectId } = require('../utils/validators');
const { recordAuditEvent } = require('../middleware/loggerMiddleware');

const PASS_DEFAULT = 40;

/**
 * GET /api/quizzes/configs
 * Lists quiz configurations stored in SQLite (with joined subject & category names).
 * Students only see active configs; admins see all configs.
 */
const getQuizConfigs = async (req, res, next) => {
  try {
    const db = await initializeSqlite();
    const isAdmin = req.user && req.user.role === 'admin';

    const rows = await db.all(
      `SELECT qc.*, s.name AS subject_name, c.name AS category_name
       FROM quiz_configs qc
       LEFT JOIN subjects s ON s.id = qc.subject_id
       LEFT JOIN categories c ON c.id = qc.category_id
       ${isAdmin ? '' : 'WHERE qc.is_active = 1'}
       ORDER BY qc.id DESC`
    );

    const formatted = rows.map((row) => {
      let questionIds = [];
      try {
        questionIds = JSON.parse(row.question_ids_json || '[]');
      } catch {
        questionIds = [];
      }
      return {
        id: row.id,
        title: row.title,
        subject_id: row.subject_id,
        subject_name: row.subject_name,
        category_id: row.category_id,
        category_name: row.category_name,
        difficulty: row.difficulty,
        duration_minutes: row.duration_minutes,
        question_limit: row.question_limit,
        marks_per_question: Number(row.marks_per_question || 1),
        pass_percentage: row.pass_percentage,
        is_random: Boolean(row.is_random),
        is_active: Boolean(row.is_active),
        question_ids: questionIds,
        created_at: row.created_at
      };
    });

    return sendSuccess(res, 200, 'Quiz configurations retrieved successfully.', formatted);
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/quizzes/configs (Admin only)
 * Creates a reusable timed quiz configuration in SQLite.
 */
const createQuizConfig = async (req, res, next) => {
  try {
    const {
      title,
      subject_id = null,
      category_id = null,
      difficulty = 'all',
      duration_minutes = 10,
      question_limit = 10,
      marks_per_question = 1,
      pass_percentage = 40,
      is_random = true,
      is_active = true,
      question_ids = []
    } = req.body;

    const trimmedTitle = typeof title === 'string' ? title.trim() : '';
    if (!trimmedTitle || trimmedTitle.length < 3 || trimmedTitle.length > 120) {
      throw new AppError('Quiz title must be between 3 and 120 characters.', 400);
    }

    const duration = Number(duration_minutes);
    const qLimit = Number(question_limit);
    const marksPerQ = Number(marks_per_question);
    const passPct = Number(pass_percentage);
    if (!Number.isInteger(duration) || duration < 1 || duration > 180) {
      throw new AppError('duration_minutes must be an integer between 1 and 180.', 400);
    }
    if (!Number.isInteger(qLimit) || qLimit < 1 || qLimit > 100) {
      throw new AppError('question_limit must be an integer between 1 and 100.', 400);
    }
    if (!Number.isFinite(marksPerQ) || marksPerQ <= 0 || marksPerQ > 100) {
      throw new AppError('Marks per question must be between 0.5 and 100.', 400);
    }
    if (!Number.isInteger(passPct) || passPct < 1 || passPct > 100) {
      throw new AppError('pass_percentage must be an integer between 1 and 100.', 400);
    }

    const normDiff = String(difficulty).toLowerCase();
    if (normDiff !== 'all' && !VALID_DIFFICULTIES.includes(normDiff)) {
      throw new AppError('difficulty must be all, easy, medium, or hard.', 400);
    }

    const validIds = Array.isArray(question_ids)
      ? question_ids.filter((id) => isValidObjectId(String(id)))
      : [];

    const subId = subject_id ? Number(subject_id) : null;
    const catId = category_id ? Number(category_id) : null;

    const db = await initializeSqlite();
    const result = await db.run(
      `INSERT INTO quiz_configs
        (title, subject_id, category_id, difficulty, duration_minutes, question_limit, marks_per_question, pass_percentage, is_random, is_active, question_ids_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trimmedTitle,
        subId,
        catId,
        normDiff,
        duration,
        qLimit,
        marksPerQ,
        passPct,
        is_random ? 1 : 0,
        is_active ? 1 : 0,
        JSON.stringify(validIds)
      ]
    );

    recordAuditEvent('ADMIN_QUIZ_CONFIG_CREATED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Admin created timed quiz "${trimmedTitle}" (${duration} min, ${marksPerQ} marks/Q)`,
      metadata: { quizConfigId: result.lastID, durationMinutes: duration, marksPerQuestion: marksPerQ }
    });

    return sendSuccess(res, 201, 'Timed quiz configuration created successfully.', {
      id: result.lastID,
      title: trimmedTitle,
      duration_minutes: duration,
      question_limit: qLimit,
      marks_per_question: marksPerQ,
      pass_percentage: passPct,
      is_active: Boolean(is_active)
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /api/quizzes/configs/:id (Admin only)
 */
const updateQuizConfig = async (req, res, next) => {
  try {
    const configId = Number(req.params.id);
    if (!Number.isInteger(configId) || configId <= 0) {
      throw new AppError('Invalid quiz configuration ID.', 400);
    }

    const db = await initializeSqlite();
    const existing = await db.get('SELECT * FROM quiz_configs WHERE id = ?', [configId]);
    if (!existing) {
      throw new AppError('Quiz configuration not found.', 404);
    }

    const nextTitle =
      req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
    const nextDuration =
      req.body.duration_minutes !== undefined
        ? Number(req.body.duration_minutes)
        : existing.duration_minutes;
    const nextLimit =
      req.body.question_limit !== undefined
        ? Number(req.body.question_limit)
        : existing.question_limit;
    const nextMarksPerQ =
      req.body.marks_per_question !== undefined
        ? Number(req.body.marks_per_question)
        : Number(existing.marks_per_question || 1);
    const nextPass =
      req.body.pass_percentage !== undefined
        ? Number(req.body.pass_percentage)
        : existing.pass_percentage;
    const nextDifficulty =
      req.body.difficulty !== undefined
        ? String(req.body.difficulty).toLowerCase()
        : existing.difficulty;
    const nextRandom =
      req.body.is_random !== undefined ? (req.body.is_random ? 1 : 0) : existing.is_random;
    const nextActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    const nextSubjectId =
      req.body.subject_id !== undefined
        ? (req.body.subject_id ? Number(req.body.subject_id) : null)
        : existing.subject_id;
    const nextCategoryId =
      req.body.category_id !== undefined
        ? (req.body.category_id ? Number(req.body.category_id) : null)
        : existing.category_id;
    const nextQuestionIdsJson =
      req.body.question_ids !== undefined
        ? JSON.stringify(
            Array.isArray(req.body.question_ids)
              ? req.body.question_ids.filter((id) => isValidObjectId(String(id)))
              : []
          )
        : existing.question_ids_json;

    if (!Number.isInteger(nextDuration) || nextDuration < 1 || nextDuration > 180) {
      throw new AppError('duration_minutes must be between 1 and 180.', 400);
    }

    await db.run(
      `UPDATE quiz_configs
       SET title = ?, subject_id = ?, category_id = ?, difficulty = ?,
           duration_minutes = ?, question_limit = ?, marks_per_question = ?, pass_percentage = ?,
           is_random = ?, is_active = ?, question_ids_json = ?
       WHERE id = ?`,
      [
        nextTitle,
        nextSubjectId,
        nextCategoryId,
        nextDifficulty,
        nextDuration,
        nextLimit,
        nextMarksPerQ,
        nextPass,
        nextRandom,
        nextActive,
        nextQuestionIdsJson,
        configId
      ]
    );

    recordAuditEvent('ADMIN_QUIZ_CONFIG_UPDATED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Admin updated timed quiz config #${configId} (${nextTitle})`,
      metadata: { quizConfigId: configId, is_active: Boolean(nextActive) }
    });

    return sendSuccess(res, 200, 'Quiz configuration updated successfully.', {
      id: configId,
      title: nextTitle,
      duration_minutes: nextDuration,
      is_active: Boolean(nextActive)
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/quizzes/configs/:id (Admin only)
 */
const deleteQuizConfig = async (req, res, next) => {
  try {
    const configId = Number(req.params.id);
    if (!Number.isInteger(configId) || configId <= 0) {
      throw new AppError('Invalid quiz configuration ID.', 400);
    }

    const db = await initializeSqlite();
    const result = await db.run('DELETE FROM quiz_configs WHERE id = ?', [configId]);
    if (result.changes === 0) {
      throw new AppError('Quiz configuration not found.', 404);
    }

    recordAuditEvent('ADMIN_QUIZ_CONFIG_DELETED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Admin deleted quiz configuration #${configId}`
    });

    return sendSuccess(res, 200, 'Quiz configuration deleted successfully.', { id: configId });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/quizzes
 * Fetches active quiz questions without correctAnswer (supports filters & random sampling).
 */
const getQuizQuestions = async (req, res, next) => {
  try {
    const { subjectId, categoryId, difficulty, random, limit = '20' } = req.query;
    const filter = { isActive: { $ne: false } };

    if (subjectId !== undefined && subjectId !== '') {
      const parsedSubjectId = Number(subjectId);
      if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
        throw new AppError('subjectId query parameter must be a positive integer.', 400);
      }
      filter.subjectId = parsedSubjectId;
    }

    if (categoryId !== undefined && categoryId !== '') {
      const parsedCategoryId = Number(categoryId);
      if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
        throw new AppError('categoryId query parameter must be a positive integer.', 400);
      }
      filter.categoryId = parsedCategoryId;
    }

    if (difficulty !== undefined && difficulty !== '' && difficulty !== 'all') {
      const normDiff = String(difficulty).toLowerCase();
      if (!VALID_DIFFICULTIES.includes(normDiff)) {
        throw new AppError('difficulty must be easy, medium, or hard.', 400);
      }
      filter.difficulty = normDiff;
    }

    const limitNum = Number(limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {
      throw new AppError('limit must be an integer between 1 and 100.', 400);
    }

    let questions;
    if (random === 'true') {
      questions = await Question.aggregate([
        { $match: filter },
        { $sample: { size: limitNum } },
        { $project: { correctAnswer: 0, __v: 0 } }
      ]);
    } else {
      questions = await Question.find(filter)
        .select('-correctAnswer -__v')
        .sort({ createdAt: -1 })
        .limit(limitNum)
        .lean();
    }

    return sendSuccess(
      res,
      200,
      questions.length > 0
        ? 'Quiz questions retrieved successfully (correct answers hidden).'
        : 'No quiz questions available for the selected filters.',
      questions,
      { total: questions.length }
    );
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/quizzes/start
 * Starts a server-timed examination session and issues a tamper-proof signed examSessionToken.
 * Server records startedAt and computes expiresAt so client-side timer manipulation cannot bypass deadlines.
 */
const startTimedQuiz = async (req, res, next) => {
  try {
    const {
      quizConfigId,
      subjectId,
      categoryId,
      difficulty = 'all',
      limit = 10,
      random = true
    } = req.body || {};

    let quizTitle = 'Custom Practice Exam';
    let durationMinutes = 10;
    let passPercentage = PASS_DEFAULT;
    let marksPerQuestion = 1;
    let questionLimit = Math.min(Math.max(1, Number(limit) || 10), 100);
    let useRandom = Boolean(random);
    let parsedConfigId = null;
    let resolvedSubjectId = subjectId ? Number(subjectId) : null;
    const filter = { isActive: { $ne: false } };
    let pinnedIds = [];

    if (quizConfigId) {
      parsedConfigId = Number(quizConfigId);
      const db = await initializeSqlite();
      const cfg = await db.get('SELECT * FROM quiz_configs WHERE id = ?', [parsedConfigId]);
      if (!cfg || !cfg.is_active) {
        throw new AppError('Selected quiz configuration is unavailable or inactive.', 404);
      }
      quizTitle = cfg.title;
      durationMinutes = cfg.duration_minutes;
      passPercentage = cfg.pass_percentage;
      marksPerQuestion = Number(cfg.marks_per_question || 1);
      questionLimit = cfg.question_limit;
      useRandom = Boolean(cfg.is_random);
      resolvedSubjectId = cfg.subject_id || null;
      if (cfg.subject_id) filter.subjectId = cfg.subject_id;
      if (cfg.category_id) filter.categoryId = cfg.category_id;
      if (cfg.difficulty && cfg.difficulty !== 'all') filter.difficulty = cfg.difficulty;
      try {
        pinnedIds = JSON.parse(cfg.question_ids_json || '[]').filter((id) =>
          isValidObjectId(id)
        );
      } catch {
        pinnedIds = [];
      }
    } else {
      if (subjectId) filter.subjectId = Number(subjectId);
      if (categoryId) filter.categoryId = Number(categoryId);
      if (difficulty && difficulty !== 'all') {
        const normDiff = String(difficulty).toLowerCase();
        if (!VALID_DIFFICULTIES.includes(normDiff)) {
          throw new AppError('difficulty must be easy, medium, or hard.', 400);
        }
        filter.difficulty = normDiff;
      }
    }

    let questions;
    if (pinnedIds.length > 0) {
      const mongoose = require('mongoose');
      filter._id = { $in: pinnedIds.map((id) => new mongoose.Types.ObjectId(id)) };
    }

    if (useRandom) {
      questions = await Question.aggregate([
        { $match: filter },
        { $sample: { size: questionLimit } },
        { $project: { correctAnswer: 0, __v: 0 } }
      ]);
    } else {
      questions = await Question.find(filter)
        .select('-correctAnswer -__v')
        .sort({ createdAt: -1 })
        .limit(questionLimit)
        .lean();
    }

    if (questions.length === 0) {
      throw new AppError('No active questions are available for this exam.', 404);
    }

    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);
    const examSessionId = crypto.randomUUID();
    const questionIds = questions.map((q) => q._id.toString());

    const examSessionToken = jwt.sign(
      {
        examSessionId,
        userId: req.user.id,
        subjectId: resolvedSubjectId,
        quizConfigId: parsedConfigId,
        quizTitle,
        durationMinutes,
        passPercentage,
        marksPerQuestion,
        startedAt: startedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        questionIds
      },
      getJwtSecret(),
      { expiresIn: `${durationMinutes + 5}m` }
    );

    recordAuditEvent('QUIZ_STARTED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `${req.user.email} started timed exam "${quizTitle}" (${durationMinutes} min, ${questions.length} questions)`,
      metadata: { examSessionId, quizConfigId: parsedConfigId, subjectId: resolvedSubjectId, durationMinutes }
    });

    return sendSuccess(res, 200, 'Timed exam session started.', {
      examSessionToken,
      examSessionId,
      subjectId: resolvedSubjectId,
      quizTitle,
      durationMinutes,
      passPercentage,
      marksPerQuestion,
      maxWarnings: 4,
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      serverTime: startedAt.toISOString(),
      questions
    });
  } catch (err) {
    return next(err);
  }
};

const MAX_CHEAT_WARNINGS = 4;

/**
 * POST /api/quizzes/violation
 * Logs an anti-cheating warning during a protected timed exam session.
 * Returns updated warning count and whether the exam must auto-terminate (on 4th warning).
 */
const recordViolation = async (req, res, next) => {
  try {
    const { examSessionToken, reason = 'Suspicious activity detected' } = req.body || {};
    if (!examSessionToken) {
      throw new AppError('examSessionToken is required to log a violation.', 400);
    }

    let decoded;
    try {
      decoded = jwt.verify(examSessionToken, getJwtSecret());
    } catch {
      return sendSuccess(res, 200, 'Session already expired.', {
        warningCount: MAX_CHEAT_WARNINGS,
        maxWarnings: MAX_CHEAT_WARNINGS,
        shouldTerminate: true
      });
    }

    if (decoded.userId !== req.user.id) {
      throw new AppError('Exam session token does not belong to this student.', 403);
    }

    const db = await initializeSqlite();
    const existingCountRow = await db.get(
      'SELECT COUNT(*) AS count FROM exam_violations WHERE exam_session_id = ?',
      [decoded.examSessionId]
    );
    const nextWarningNumber = (existingCountRow?.count || 0) + 1;

    await db.run(
      `INSERT INTO exam_violations (exam_session_id, user_id, subject_id, quiz_config_id, reason, warning_number)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        decoded.examSessionId,
        req.user.id,
        decoded.subjectId || null,
        decoded.quizConfigId || null,
        String(reason).slice(0, 200),
        nextWarningNumber
      ]
    );

    const shouldTerminate = nextWarningNumber >= MAX_CHEAT_WARNINGS;

    recordAuditEvent(shouldTerminate ? 'QUIZ_TERMINATED_CHEATING' : 'QUIZ_CHEAT_WARNING', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `${req.user.email} warning ${nextWarningNumber}/${MAX_CHEAT_WARNINGS} on "${decoded.quizTitle}": ${reason}`,
      metadata: {
        examSessionId: decoded.examSessionId,
        subjectId: decoded.subjectId || null,
        warningNumber: nextWarningNumber,
        reason
      }
    });

    return sendSuccess(
      res,
      200,
      shouldTerminate
        ? 'Maximum warnings reached. Quiz terminated automatically.'
        : `Warning ${nextWarningNumber} of ${MAX_CHEAT_WARNINGS} recorded.`,
      {
        warningCount: nextWarningNumber,
        maxWarnings: MAX_CHEAT_WARNINGS,
        shouldTerminate,
        reason
      }
    );
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/quizzes/submit
 * Evaluates a student's quiz submission strictly on the server after full completion
 * (or auto-terminates on 4 anti-cheating warnings).
 */
const submitQuiz = async (req, res, next) => {
  try {
    const { answers } = req.validatedBody;
    const { examSessionToken, terminatedForCheating = false } = req.body || {};
    const submittedAt = new Date();

    let sessionMeta = {
      subjectId: null,
      quizConfigId: null,
      quizTitle: 'Quiz',
      examSessionId: null,
      startedAt: null,
      durationMinutes: null,
      passPercentage: PASS_DEFAULT,
      timeTakenSeconds: null,
      totalSessionQuestions: null
    };

    let loggedViolations = [];

    if (examSessionToken) {
      let decoded;
      try {
        decoded = jwt.verify(examSessionToken, getJwtSecret());
      } catch (err) {
        recordAuditEvent('QUIZ_LATE_REJECTED', {
          actorId: req.user.id,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          message: `Expired or tampered exam session token rejected for ${req.user.email}`
        });
        throw new AppError(
          'Time limit exceeded or invalid exam session token. Late submission rejected.',
          400
        );
      }

      if (decoded.userId !== req.user.id) {
        throw new AppError('Exam session token does not belong to this student.', 403);
      }

      const alreadySubmitted = await Result.findOne({
        examSessionId: decoded.examSessionId
      }).lean();
      if (alreadySubmitted) {
        throw new AppError('This timed exam session has already been submitted.', 409);
      }

      const expiresAtMs = new Date(decoded.expiresAt).getTime();
      const startedAtDate = new Date(decoded.startedAt);
      if (!terminatedForCheating && submittedAt.getTime() > expiresAtMs) {
        recordAuditEvent('QUIZ_LATE_REJECTED', {
          actorId: req.user.id,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          message: `Late submission rejected for "${decoded.quizTitle}" by ${req.user.email}`,
          metadata: {
            examSessionId: decoded.examSessionId,
            expiresAt: decoded.expiresAt,
            submittedAt: submittedAt.toISOString()
          }
        });
        throw new AppError(
          'Exam time limit has expired! Server automatically rejected this late submission.',
          400
        );
      }

      if (Array.isArray(decoded.questionIds) && decoded.questionIds.length > 0) {
        const allowedSet = new Set(decoded.questionIds);
        const unauthorizedIds = answers
          .map((a) => a.questionId)
          .filter((id) => !allowedSet.has(id));
        if (unauthorizedIds.length > 0) {
          throw new AppError(
            'Submission contains questionIds not belonging to this exam session.',
            400
          );
        }
      }

      // Retrieve all logged anti-cheating violations for this session
      const db = await initializeSqlite();
      const violationRows = await db.all(
        `SELECT reason, warning_number AS warningNumber, created_at AS timestamp
         FROM exam_violations
         WHERE exam_session_id = ?
         ORDER BY warning_number ASC`,
        [decoded.examSessionId]
      );
      loggedViolations = violationRows.map((v) => ({
        reason: v.reason,
        warningNumber: v.warningNumber,
        timestamp: new Date(v.timestamp)
      }));

      sessionMeta = {
        subjectId: decoded.subjectId ?? null,
        quizConfigId: decoded.quizConfigId ?? null,
        quizTitle: decoded.quizTitle || 'Timed Exam',
        examSessionId: decoded.examSessionId,
        startedAt: startedAtDate,
        durationMinutes: decoded.durationMinutes ?? null,
        passPercentage: decoded.passPercentage ?? PASS_DEFAULT,
        marksPerQuestion: Number(decoded.marksPerQuestion || 1),
        totalSessionQuestions: Array.isArray(decoded.questionIds) ? decoded.questionIds.length : null,
        timeTakenSeconds: Math.max(
          0,
          Math.round((submittedAt.getTime() - startedAtDate.getTime()) / 1000)
        )
      };
    }

    const questionIds = answers.map((entry) => entry.questionId);
    const dbQuestions =
      questionIds.length > 0
        ? await Question.find({ _id: { $in: questionIds } }).lean()
        : [];
    const questionMap = new Map(dbQuestions.map((q) => [q._id.toString(), q]));

    const missingIds = questionIds.filter((id) => !questionMap.has(id));
    if (missingIds.length > 0) {
      throw new AppError(
        `One or more submitted questionIds do not exist: ${missingIds.join(', ')}`,
        404
      );
    }

    let score = 0;
    const evaluatedAnswers = answers.map((entry) => {
      const dbQuestion = questionMap.get(entry.questionId);
      const isCorrect = dbQuestion.correctAnswer === entry.selectedOption;
      if (isCorrect) {
        score += 1;
      }

      return {
        questionId: dbQuestion._id,
        selectedOption: entry.selectedOption,
        correctOption: dbQuestion.correctAnswer,
        isCorrect,
        subjectId: dbQuestion.subjectId,
        difficulty: dbQuestion.difficulty || 'medium'
      };
    });

    const isTerminated = Boolean(
      terminatedForCheating || loggedViolations.length >= MAX_CHEAT_WARNINGS
    );
    const marksPerQ = Number(sessionMeta.marksPerQuestion || 1);
    const totalQuestions = Math.max(
      1,
      sessionMeta.totalSessionQuestions || evaluatedAnswers.length || 1
    );
    const scaledScore = Number((score * marksPerQ).toFixed(2));
    const total = Number((totalQuestions * marksPerQ).toFixed(2));
    const resolvedSubjectId =
      sessionMeta.subjectId ||
      (evaluatedAnswers.length > 0 ? evaluatedAnswers[0].subjectId : null);
    const percentage = Number(((scaledScore / total) * 100).toFixed(2));
    const passed = !isTerminated && percentage >= sessionMeta.passPercentage;

    const previousAttempt = await Result.findOne({ userId: req.user.id })
      .sort({ date: -1 })
      .select('score total percentage date')
      .lean();

    const result = await Result.create({
      userId: req.user.id,
      subjectId: resolvedSubjectId,
      quizConfigId: sessionMeta.quizConfigId,
      quizTitle: sessionMeta.quizTitle,
      examSessionId: sessionMeta.examSessionId,
      score: scaledScore,
      total,
      percentage,
      passed,
      violationCount: loggedViolations.length,
      violations: loggedViolations,
      terminatedForCheating: isTerminated,
      isPublished: true,
      startedAt: sessionMeta.startedAt,
      submittedAt,
      durationMinutes: sessionMeta.durationMinutes,
      timeTakenSeconds: sessionMeta.timeTakenSeconds,
      answers: evaluatedAnswers,
      date: submittedAt
    });

    recordAuditEvent(isTerminated ? 'QUIZ_TERMINATED_CHEATING' : 'QUIZ_SUBMITTED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `${req.user.email} ${isTerminated ? 'TERMINATED (cheating)' : 'submitted'} "${sessionMeta.quizTitle}": ${score}/${total} (${percentage}%) | violations=${loggedViolations.length}`,
      metadata: {
        resultId: result._id.toString(),
        subjectId: resolvedSubjectId,
        score,
        total,
        percentage,
        passed,
        violationCount: loggedViolations.length,
        terminatedForCheating: isTerminated,
        timeTakenSeconds: sessionMeta.timeTakenSeconds
      }
    });

    const responsePayload = result.toObject();
    responsePayload.previousComparison = previousAttempt
      ? {
          previousPercentage: previousAttempt.percentage,
          deltaPercentage: Number((percentage - previousAttempt.percentage).toFixed(2)),
          previousDate: previousAttempt.date
        }
      : null;

    return sendSuccess(
      res,
      201,
      isTerminated
        ? 'Quiz terminated automatically due to 4 cheating warnings and evaluated.'
        : 'Quiz submitted and evaluated successfully.',
      responsePayload
    );
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getQuizConfigs,
  createQuizConfig,
  updateQuizConfig,
  deleteQuizConfig,
  getQuizQuestions,
  startTimedQuiz,
  recordViolation,
  submitQuiz
};
