const fs = require('fs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Question = require('../models/Question');
const Result = require('../models/Result');
const { checkSqliteHealth, getSubjectMap } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');
const { isValidObjectId } = require('../utils/validators');
const fileService = require('../services/fileService');
const streamService = require('../services/streamService');
const csvService = require('../services/csvService');
const nativeMongoService = require('../services/nativeMongoService');
const {
  recordAuditEvent,
  readAuditEvents,
  getApiMonitoringMetrics
} = require('../middleware/loggerMiddleware');

const ALLOWED_RESULT_SORTS = [
  'date',
  '-date',
  'createdAt',
  '-createdAt',
  'score',
  '-score',
  'percentage',
  '-percentage'
];

const getRegisteredStudents = async (req, res, next) => {
  try {
    const pageNum = Number(req.query.page || '1');
    const limitNum = Number(req.query.limit || '20');

    if (!Number.isInteger(pageNum) || pageNum < 1) {
      throw new AppError('page must be an integer >= 1.', 400);
    }
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {
      throw new AppError('limit must be an integer between 1 and 100.', 400);
    }

    const filter = { role: 'student' };
    const skip = (pageNum - 1) * limitNum;

    const [students, total] = await Promise.all([
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      User.countDocuments(filter)
    ]);

    return sendSuccess(res, 200, 'Registered students retrieved successfully.', students, {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: total === 0 ? 0 : Math.ceil(total / limitNum)
    });
  } catch (err) {
    return next(err);
  }
};

const getAllResultsAdmin = async (req, res, next) => {
  try {
    const { sort = '-date', userId, page = '1', limit = '20' } = req.query;

    if (!ALLOWED_RESULT_SORTS.includes(sort)) {
      throw new AppError(
        `Invalid sort field. Allowed values: ${ALLOWED_RESULT_SORTS.join(', ')}`,
        400
      );
    }

    const filter = {};
    if (userId !== undefined && userId !== '') {
      if (!isValidObjectId(String(userId))) {
        throw new AppError('Invalid userId query parameter: must be a valid ObjectId.', 400);
      }
      filter.userId = userId;
    }

    const pageNum = Number(page);
    const limitNum = Number(limit);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      throw new AppError('page must be an integer >= 1.', 400);
    }
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {
      throw new AppError('limit must be an integer between 1 and 100.', 400);
    }

    const skip = (pageNum - 1) * limitNum;

    const [results, total] = await Promise.all([
      Result.find(filter)
        .populate('userId', 'name email role')
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Result.countDocuments(filter)
    ]);

    return sendSuccess(
      res,
      200,
      results.length > 0
        ? 'All student quiz results retrieved successfully.'
        : 'No quiz results found for the given query.',
      results,
      {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: total === 0 ? 0 : Math.ceil(total / limitNum)
      }
    );
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/admin/analytics
 * Advanced Admin Analytics powered by MongoDB Aggregation Pipelines:
 * - Total students, questions, and quiz attempts
 * - Average marks, average percentage, and pass percentage
 * - Subject-wise performance
 * - Most difficult questions (lowest accuracy)
 * - Monthly activity reports
 * - Question difficulty distribution
 */
const getAdminAnalytics = async (req, res, next) => {
  try {
    const [
      totalStudents,
      totalQuestions,
      activeQuestions,
      overallAgg,
      subjectAgg,
      difficultQuestionsAgg,
      monthlyAgg,
      difficultyAgg,
      subjectMap
    ] = await Promise.all([
      User.countDocuments({ role: 'student' }),
      Question.countDocuments(),
      Question.countDocuments({ isActive: { $ne: false } }),
      Result.aggregate([
        {
          $group: {
            _id: null,
            totalAttempts: { $sum: 1 },
            averageMarks: { $avg: '$score' },
            averagePercentage: { $avg: '$percentage' },
            passCount: {
              $sum: { $cond: [{ $gte: ['$percentage', 40] }, 1, 0] }
            }
          }
        }
      ]),
      Result.aggregate([
        { $unwind: '$answers' },
        {
          $lookup: {
            from: 'questions',
            localField: 'answers.questionId',
            foreignField: '_id',
            as: 'qDoc'
          }
        },
        {
          $addFields: {
            resolvedSubjectId: {
              $ifNull: ['$answers.subjectId', { $arrayElemAt: ['$qDoc.subjectId', 0] }]
            }
          }
        },
        { $match: { resolvedSubjectId: { $ne: null } } },
        {
          $group: {
            _id: '$resolvedSubjectId',
            totalAnswered: { $sum: 1 },
            correctCount: { $sum: { $cond: ['$answers.isCorrect', 1, 0] } }
          }
        },
        {
          $addFields: {
            accuracyPercentage: {
              $round: [
                { $multiply: [{ $divide: ['$correctCount', '$totalAnswered'] }, 100] },
                2
              ]
            }
          }
        },
        { $sort: { accuracyPercentage: -1 } }
      ]),
      Result.aggregate([
        { $unwind: '$answers' },
        {
          $group: {
            _id: '$answers.questionId',
            attempts: { $sum: 1 },
            correctCount: { $sum: { $cond: ['$answers.isCorrect', 1, 0] } }
          }
        },
        {
          $addFields: {
            accuracyPercentage: {
              $round: [{ $multiply: [{ $divide: ['$correctCount', '$attempts'] }, 100] }, 2]
            }
          }
        },
        { $sort: { accuracyPercentage: 1, attempts: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'questions',
            localField: '_id',
            foreignField: '_id',
            as: 'questionDoc'
          }
        },
        { $unwind: { path: '$questionDoc', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            questionId: '$_id',
            question: { $ifNull: ['$questionDoc.question', 'Deleted Question'] },
            difficulty: { $ifNull: ['$questionDoc.difficulty', 'medium'] },
            subjectId: '$questionDoc.subjectId',
            attempts: 1,
            correctCount: 1,
            accuracyPercentage: 1
          }
        }
      ]),
      Result.aggregate([
        {
          $group: {
            _id: {
              year: { $year: '$date' },
              month: { $month: '$date' }
            },
            attempts: { $sum: 1 },
            avgPercentage: { $avg: '$percentage' },
            passCount: {
              $sum: { $cond: [{ $gte: ['$percentage', 40] }, 1, 0] }
            }
          }
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } },
        { $limit: 12 },
        {
          $project: {
            _id: 0,
            year: '$_id.year',
            month: '$_id.month',
            attempts: 1,
            avgPercentage: { $round: ['$avgPercentage', 2] },
            passPercentage: {
              $round: [{ $multiply: [{ $divide: ['$passCount', '$attempts'] }, 100] }, 2]
            }
          }
        }
      ]),
      Question.aggregate([
        {
          $group: {
            _id: { $ifNull: ['$difficulty', 'medium'] },
            count: { $sum: 1 }
          }
        }
      ]),
      getSubjectMap()
    ]);

    const summary = overallAgg[0] || {
      totalAttempts: 0,
      averageMarks: 0,
      averagePercentage: 0,
      passCount: 0
    };

    const passPercentage = summary.totalAttempts
      ? Number(((summary.passCount / summary.totalAttempts) * 100).toFixed(2))
      : 0;

    const subjectPerformance = subjectAgg.map((row) => ({
      subjectId: row._id,
      subjectName: subjectMap.get(row._id) || `Subject #${row._id}`,
      totalAnswered: row.totalAnswered,
      correctCount: row.correctCount,
      accuracyPercentage: row.accuracyPercentage
    }));

    const difficultyBreakdown = { easy: 0, medium: 0, hard: 0 };
    for (const d of difficultyAgg) {
      if (d._id in difficultyBreakdown) {
        difficultyBreakdown[d._id] = d.count;
      }
    }

    return sendSuccess(res, 200, 'Admin analytics retrieved via MongoDB aggregation.', {
      overview: {
        totalStudents,
        totalQuestions,
        activeQuestions,
        totalAttempts: summary.totalAttempts,
        averageMarks: Number((summary.averageMarks || 0).toFixed(2)),
        averagePercentage: Number((summary.averagePercentage || 0).toFixed(2)),
        passPercentage
      },
      subjectPerformance,
      difficultQuestions: difficultQuestionsAgg.map((q) => ({
        ...q,
        subjectName: q.subjectId ? subjectMap.get(q.subjectId) || `Subject #${q.subjectId}` : 'N/A'
      })),
      monthlyActivity: monthlyAgg,
      difficultyBreakdown
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/admin/monitoring
 * Real-time API monitoring, DB ping latencies, uptime, memory, and error tracking.
 */
const getSystemMonitoring = async (req, res, next) => {
  try {
    let mongoPingMs = null;
    let mongoStatus = 'disconnected';
    if (mongoose.connection.readyState === 1) {
      const t0 = process.hrtime.bigint();
      await mongoose.connection.db.admin().ping();
      mongoPingMs = Number((Number(process.hrtime.bigint() - t0) / 1e6).toFixed(2));
      mongoStatus = 'connected';
    }

    let sqliteLatencyMs = null;
    let sqliteStatus = 'unavailable';
    try {
      const t1 = process.hrtime.bigint();
      const ok = await checkSqliteHealth();
      sqliteLatencyMs = Number((Number(process.hrtime.bigint() - t1) / 1e6).toFixed(2));
      sqliteStatus = ok ? 'connected' : 'unavailable';
    } catch {
      sqliteStatus = 'error';
    }

    const mem = process.memoryUsage();
    const apiMetrics = getApiMonitoringMetrics();

    return sendSuccess(res, 200, 'API monitoring & health metrics retrieved.', {
      server: {
        status: 'UP',
        uptimeSeconds: Math.round(process.uptime()),
        nodeVersion: process.version,
        platform: process.platform,
        memoryMB: {
          rss: Math.round(mem.rss / 1024 / 1024),
          heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
          heapTotal: Math.round(mem.heapTotal / 1024 / 1024)
        }
      },
      databases: {
        mongodb: {
          status: mongoStatus,
          database: mongoose.connection.name || null,
          pingLatencyMs: mongoPingMs
        },
        sqlite: {
          status: sqliteStatus,
          queryLatencyMs: sqliteLatencyMs
        }
      },
      api: apiMetrics
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/admin/audit-logs
 * Reads structured audit events from logs/audit.log.
 */
const getAuditLogs = async (req, res, next) => {
  try {
    const eventType = req.query.eventType ? String(req.query.eventType).trim() : '';
    const limit = req.query.lines || req.query.limit || 60;
    const data = await readAuditEvents({ eventType, limit });
    return sendSuccess(res, 200, 'Structured audit logs retrieved.', data);
  } catch (err) {
    return next(err);
  }
};

const getNativeStats = async (req, res, next) => {
  try {
    const stats = await nativeMongoService.getNativeCollectionStats();
    return sendSuccess(res, 200, 'Native MongoDB Driver collection statistics retrieved.', stats);
  } catch (err) {
    return next(err);
  }
};

const runNativeSmokeTest = async (req, res, next) => {
  try {
    const report = await nativeMongoService.runNativeDriverSmokeTest();
    recordAuditEvent('DB_NATIVE_OPERATION', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: 'Executed Native MongoDB Driver insertOne/findOne/countDocuments/deleteOne smoke test',
      metadata: report
    });
    return sendSuccess(res, 200, 'Native MongoDB Driver smoke test passed.', report);
  } catch (err) {
    return next(err);
  }
};

const exportQuestionsJson = async (req, res, next) => {
  try {
    const filter = {};
    if (req.body && req.body.subjectId) {
      filter.subjectId = Number(req.body.subjectId);
    }

    const questions = await Question.find(filter)
      .select('question options correctAnswer difficulty isActive subjectId categoryId')
      .lean();

    const exportReport = await fileService.exportQuestionsToJson(
      questions,
      req.body && req.body.fileName ? req.body.fileName : null
    );

    recordAuditEvent('ADMIN_EXPORT_QUESTIONS', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Admin exported ${exportReport.count} questions to JSON (${exportReport.fileName})`
    });

    return sendSuccess(res, 201, 'Questions exported to JSON file successfully.', exportReport);
  } catch (err) {
    return next(err);
  }
};

const listExportFiles = async (req, res, next) => {
  try {
    const files = await fileService.listExportFiles();
    return sendSuccess(res, 200, 'Exported files listed successfully.', files);
  } catch (err) {
    return next(err);
  }
};

const readExportFile = async (req, res, next) => {
  try {
    const result = await fileService.readExportedJsonFile(req.params.fileName);
    return sendSuccess(res, 200, 'Exported JSON file read successfully.', result);
  } catch (err) {
    return next(err);
  }
};

const renameExportFile = async (req, res, next) => {
  try {
    const { newName } = req.body || {};
    const result = await fileService.renameExportFile(req.params.fileName, newName);
    return sendSuccess(res, 200, 'Export file renamed successfully.', result);
  } catch (err) {
    return next(err);
  }
};

const deleteExportFile = async (req, res, next) => {
  try {
    const result = await fileService.deleteExportFile(req.params.fileName);
    return sendSuccess(res, 200, 'Export file deleted successfully.', result);
  } catch (err) {
    return next(err);
  }
};

const importQuestionsJson = async (req, res, next) => {
  const uploadedPath = req.file ? req.file.path : null;
  try {
    if (!uploadedPath) {
      throw new AppError('Please upload a JSON file using field name "file".', 400);
    }

    const parsed = await fileService.parseAndValidateQuestionsJsonFile(uploadedPath);
    let insertedCount = 0;

    if (parsed.validQuestions.length > 0) {
      const inserted = await Question.insertMany(parsed.validQuestions, { ordered: true });
      insertedCount = inserted.length;
    }

    recordAuditEvent('ADMIN_BULK_JSON_IMPORT', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Admin JSON import: ${insertedCount} imported, ${parsed.invalidEntries.length} invalid`
    });

    return sendSuccess(res, 201, 'JSON question import processed.', {
      byteSize: parsed.byteSize,
      totalRecords: parsed.totalCount,
      importedCount: insertedCount,
      invalidCount: parsed.invalidEntries.length,
      invalidEntries: parsed.invalidEntries
    });
  } catch (err) {
    return next(err);
  } finally {
    if (uploadedPath) {
      await fs.promises.unlink(uploadedPath).catch(() => {});
    }
  }
};

const getLogs = async (req, res, next) => {
  try {
    const type = req.query.type === 'error' ? 'error' : 'activity';
    const lines = req.query.lines || 50;
    const logData = await fileService.readActivityLogs(type, lines);
    return sendSuccess(res, 200, 'Application logs retrieved successfully.', logData);
  } catch (err) {
    return next(err);
  }
};

const getSyncVsAsyncDemo = async (req, res, next) => {
  try {
    const demo = await fileService.runSyncVsAsyncDemo();
    return sendSuccess(res, 200, 'Module 6 Sync vs Async & Buffer demo executed.', demo);
  } catch (err) {
    return next(err);
  }
};

const getStreamsDemo = async (req, res, next) => {
  try {
    const demo = await streamService.runStreamPipelineDemo();
    return sendSuccess(
      res,
      200,
      'Module 7 Readable/Duplex/Transform/Writable stream demo executed.',
      demo
    );
  } catch (err) {
    return next(err);
  }
};

const importQuestionsCsv = async (req, res, next) => {
  const uploadedPath = req.file ? req.file.path : null;
  try {
    if (!uploadedPath) {
      throw new AppError('Please upload a CSV file using field name "file".', 400);
    }

    const defaultSubjectId = Number(req.body.subjectId || req.query.subjectId || 1);
    const defaultCategoryId = Number(req.body.categoryId || req.query.categoryId || 1);
    const defaultDifficulty = String(req.body.difficulty || 'medium').toLowerCase();

    const report = await csvService.importQuestionsFromCsvStream(uploadedPath, {
      defaultSubjectId,
      defaultCategoryId,
      defaultDifficulty
    });

    recordAuditEvent('ADMIN_BULK_CSV_IMPORT', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Admin CSV import: ${report.importedCount} imported, ${report.failedCount} invalid out of ${report.totalRows} rows`,
      metadata: { importedCount: report.importedCount, failedCount: report.failedCount }
    });

    return sendSuccess(res, 201, 'CSV question stream import completed.', report);
  } catch (err) {
    return next(err);
  } finally {
    if (uploadedPath) {
      await fs.promises.unlink(uploadedPath).catch(() => {});
    }
  }
};

const exportQuestionsCsv = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.subjectId) {
      filter.subjectId = Number(req.query.subjectId);
    }
    if (req.query.difficulty && req.query.difficulty !== 'all') {
      filter.difficulty = String(req.query.difficulty).toLowerCase();
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="quizcore-questions.csv"');

    recordAuditEvent('ADMIN_EXPORT_QUESTIONS', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: 'Admin streamed CSV export of questions bank'
    });

    await csvService.streamQuestionsToCsv(res, filter);
  } catch (err) {
    if (!res.headersSent) {
      return next(err);
    }
    res.destroy(err);
  }
};

const exportResultsCsv = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.userId) {
      if (!isValidObjectId(String(req.query.userId))) {
        throw new AppError('Invalid userId query parameter.', 400);
      }
      filter.userId = req.query.userId;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="quizcore-results.csv"');

    recordAuditEvent('ADMIN_EXPORT_RESULTS', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: 'Admin streamed CSV export of student results'
    });

    await csvService.streamResultsToCsv(res, filter);
  } catch (err) {
    if (!res.headersSent) {
      return next(err);
    }
    res.destroy(err);
  }
};

module.exports = {
  getRegisteredStudents,
  getAllResultsAdmin,
  getAdminAnalytics,
  getSystemMonitoring,
  getAuditLogs,
  getNativeStats,
  runNativeSmokeTest,
  exportQuestionsJson,
  listExportFiles,
  readExportFile,
  renameExportFile,
  deleteExportFile,
  importQuestionsJson,
  getLogs,
  getSyncVsAsyncDemo,
  getStreamsDemo,
  importQuestionsCsv,
  exportQuestionsCsv,
  exportResultsCsv
};
