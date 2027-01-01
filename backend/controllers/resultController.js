const mongoose = require('mongoose');
const Result = require('../models/Result');
const User = require('../models/User');
const Question = require('../models/Question');
const { initializeSqlite, getSubjectMap } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');

const ALLOWED_SORT = [
  'date',
  '-date',
  'createdAt',
  '-createdAt',
  'score',
  '-score',
  'percentage',
  '-percentage'
];

/**
 * Computes subject-wise marks & accuracy breakdown for a single Result document.
 */
const buildSubjectBreakdown = (answers = [], subjectMap = new Map()) => {
  const bySubject = new Map();

  for (const ans of answers) {
    const subId = ans.subjectId || ans.questionId?.subjectId || null;
    if (!subId) continue;

    if (!bySubject.has(subId)) {
      bySubject.set(subId, {
        subjectId: subId,
        subjectName: subjectMap.get(subId) || `Subject #${subId}`,
        correct: 0,
        total: 0,
        accuracy: 0
      });
    }

    const bucket = bySubject.get(subId);
    bucket.total += 1;
    if (ans.isCorrect) bucket.correct += 1;
  }

  return Array.from(bySubject.values()).map((entry) => ({
    ...entry,
    accuracy: Number(((entry.correct / entry.total) * 100).toFixed(2))
  }));
};

/**
 * GET /api/results/my
 * Returns the authenticated student's result history with subject breakdown & previous attempt delta.
 */
const getMyResults = async (req, res, next) => {
  try {
    const { sort = '-date', page = '1', limit = '10' } = req.query;

    if (!ALLOWED_SORT.includes(sort)) {
      throw new AppError(`Invalid sort field. Allowed: ${ALLOWED_SORT.join(', ')}`, 400);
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
    const filter = { userId: req.user.id };

    const [results, total, subjectMap] = await Promise.all([
      Result.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .populate('answers.questionId', 'question options subjectId categoryId difficulty')
        .lean(),
      Result.countDocuments(filter),
      getSubjectMap()
    ]);

    const enriched = results.map((r, idx) => {
      const nextOlder = results[idx + 1];
      const deltaFromPrevious = nextOlder
        ? Number((r.percentage - nextOlder.percentage).toFixed(2))
        : null;

      return {
        ...r,
        subjectBreakdown: buildSubjectBreakdown(r.answers, subjectMap),
        deltaFromPrevious
      };
    });

    return sendSuccess(
      res,
      200,
      enriched.length > 0
        ? 'Personal quiz results retrieved successfully.'
        : 'You have not submitted any quizzes yet.',
      enriched,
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
 * GET /api/results/my/analytics
 * Personal performance analytics powered by MongoDB Aggregation Pipeline.
 */
const getMyAnalytics = async (req, res, next) => {
  try {
    const userObjectId = new mongoose.Types.ObjectId(req.user.id);

    const [summaryAgg, subjectAgg, trendAgg, subjectMap] = await Promise.all([
      Result.aggregate([
        { $match: { userId: userObjectId } },
        {
          $group: {
            _id: null,
            totalAttempts: { $sum: 1 },
            avgPercentage: { $avg: '$percentage' },
            bestPercentage: { $max: '$percentage' },
            totalCorrect: { $sum: '$score' },
            totalAnswered: { $sum: '$total' },
            passCount: {
              $sum: { $cond: [{ $eq: ['$passed', true] }, 1, 0] }
            }
          }
        }
      ]),
      Result.aggregate([
        { $match: { userId: userObjectId } },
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
            correct: { $sum: { $cond: ['$answers.isCorrect', 1, 0] } },
            total: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Result.find({ userId: userObjectId })
        .sort({ date: 1 })
        .select('quizTitle score total percentage passed timeTakenSeconds date')
        .limit(20)
        .lean(),
      getSubjectMap()
    ]);

    const summary = summaryAgg[0] || {
      totalAttempts: 0,
      avgPercentage: 0,
      bestPercentage: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      passCount: 0
    };

    const subjectPerformance = subjectAgg.map((row) => ({
      subjectId: row._id,
      subjectName: subjectMap.get(row._id) || `Subject #${row._id}`,
      correct: row.correct,
      total: row.total,
      accuracyPercentage: Number(((row.correct / row.total) * 100).toFixed(2))
    }));

    return sendSuccess(res, 200, 'Personal performance analytics retrieved.', {
      summary: {
        totalAttempts: summary.totalAttempts,
        avgPercentage: Number((summary.avgPercentage || 0).toFixed(2)),
        bestPercentage: Number((summary.bestPercentage || 0).toFixed(2)),
        overallAccuracy: summary.totalAnswered
          ? Number(((summary.totalCorrect / summary.totalAnswered) * 100).toFixed(2))
          : 0,
        passRate: summary.totalAttempts
          ? Number(((summary.passCount / summary.totalAttempts) * 100).toFixed(2))
          : 0
      },
      subjectPerformance,
      attemptTrend: trendAgg
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/results/:id
 * Detailed breakdown for a single result (owner student or admin).
 */
const getResultById = async (req, res, next) => {
  try {
    const [result, subjectMap] = await Promise.all([
      Result.findById(req.params.id)
        .populate('userId', 'name email role')
        .populate('answers.questionId', 'question options subjectId categoryId difficulty')
        .lean(),
      getSubjectMap()
    ]);

    if (!result) {
      throw new AppError('Quiz result not found.', 404);
    }

    const ownerId =
      result.userId && result.userId._id
        ? result.userId._id.toString()
        : String(result.userId);

    if (req.user.role !== 'admin' && ownerId !== req.user.id) {
      throw new AppError('Access denied. You can only view your own quiz results.', 403);
    }

    const previousAttempt = await Result.findOne({
      userId: ownerId,
      date: { $lt: result.date }
    })
      .sort({ date: -1 })
      .select('score total percentage date')
      .lean();

    const correctCount = result.answers.filter((a) => a.isCorrect).length;
    const incorrectCount = result.answers.length - correctCount;

    return sendSuccess(res, 200, 'Quiz result retrieved successfully.', {
      ...result,
      correctCount,
      incorrectCount,
      subjectBreakdown: buildSubjectBreakdown(result.answers, subjectMap),
      previousComparison: previousAttempt
        ? {
            previousPercentage: previousAttempt.percentage,
            deltaPercentage: Number(
              (result.percentage - previousAttempt.percentage).toFixed(2)
            ),
            previousDate: previousAttempt.date
          }
        : null
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/results/assessments
 * Returns Aurora-style Subject Assessment cards for the logged-in student:
 * - Each subject with code, name, assigned Subject Admin name
 * - Total quizzes, ongoing (unattempted), published results, and average percentage
 * - List of quizzes belonging to that subject with student attempt status
 */
const getAssessmentsOverview = async (req, res, next) => {
  try {
    const db = await initializeSqlite();
    const [subjects, quizConfigs, subjectAdmins, myResults, questionCounts] = await Promise.all([
      db.all('SELECT id, name, code, description, created_at FROM subjects ORDER BY id ASC'),
      db.all('SELECT * FROM quiz_configs WHERE is_active = 1 ORDER BY id ASC'),
      User.find({ role: 'subject_admin', isActive: { $ne: false } })
        .select('name email assignedSubjects')
        .lean(),
      Result.find({ userId: req.user.id }).sort({ date: -1 }).lean(),
      Question.aggregate([
        { $match: { isActive: { $ne: false } } },
        { $group: { _id: '$subjectId', count: { $sum: 1 } } }
      ])
    ]);

    const qCountMap = new Map(questionCounts.map((c) => [c._id, c.count]));
    const latestResultByConfig = new Map();
    for (const r of myResults) {
      if (r.quizConfigId && !latestResultByConfig.has(r.quizConfigId)) {
        latestResultByConfig.set(r.quizConfigId, r);
      }
    }

    const cards = subjects.map((sub) => {
      const assignedAdmin = subjectAdmins.find((a) =>
        (a.assignedSubjects || []).map(Number).includes(sub.id)
      );
      const subQuizzes = quizConfigs.filter((qc) => Number(qc.subject_id) === sub.id);

      let publishedCount = 0;
      let ongoingCount = 0;
      let sumPct = 0;
      let gradedCount = 0;

      const quizzes = subQuizzes.map((qc) => {
        const resDoc = latestResultByConfig.get(qc.id);
        const isPublished = resDoc ? resDoc.isPublished !== false : false;
        if (resDoc && isPublished) {
          publishedCount += 1;
          sumPct += Number(resDoc.percentage || 0);
          gradedCount += 1;
        } else if (!resDoc) {
          ongoingCount += 1;
        }
        return {
          id: qc.id,
          title: qc.title,
          difficulty: qc.difficulty,
          duration_minutes: qc.duration_minutes,
          question_limit: qc.question_limit,
          marks_per_question: Number(qc.marks_per_question || 1),
          total_marks: Number((qc.question_limit * Number(qc.marks_per_question || 1)).toFixed(2)),
          pass_percentage: qc.pass_percentage,
          status: resDoc ? (isPublished ? 'published' : 'pending') : 'pending_attempt',
          attempt: resDoc
            ? {
                resultId: resDoc._id,
                score: isPublished ? resDoc.score : null,
                total: resDoc.total,
                percentage: isPublished ? resDoc.percentage : null,
                passed: isPublished ? resDoc.passed : null,
                violationCount: resDoc.violationCount || 0,
                terminatedForCheating: Boolean(resDoc.terminatedForCheating),
                isPublished,
                adminRemark: resDoc.adminRemark || ''
              }
            : null
        };
      });

      const averagePercentage =
        gradedCount > 0 ? Number((sumPct / gradedCount).toFixed(1)) : 0;

      return {
        id: sub.id,
        code: sub.code || `SUB${sub.id}`,
        name: sub.name,
        description: sub.description,
        facultyName: assignedAdmin ? assignedAdmin.name : 'Unassigned',
        totalQuizzes: subQuizzes.length,
        ongoingCount,
        publishedCount,
        availableQuestions: qCountMap.get(sub.id) || 0,
        averagePercentage,
        quizzes
      };
    });

    return sendSuccess(res, 200, 'Assessments overview retrieved.', cards);
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/results/gradebook
 * Returns Aurora-style Gradebook matrix:
 * - Columns: unique quiz titles across active quiz_configs
 * - Rows: all subjects with marks obtained per quiz, totals, and detailed assessment list for drawer
 */
const getGradebook = async (req, res, next) => {
  try {
    const db = await initializeSqlite();
    const [subjects, quizConfigs, myResults] = await Promise.all([
      db.all('SELECT id, name, code, description FROM subjects ORDER BY id ASC'),
      db.all('SELECT * FROM quiz_configs ORDER BY id ASC'),
      Result.find({ userId: req.user.id, isPublished: { $ne: false } })
        .sort({ date: -1 })
        .lean()
    ]);

    // Map latest published result per (subjectId, quizConfigId)
    const bestByConfig = new Map();
    for (const r of myResults) {
      if (r.quizConfigId && !bestByConfig.has(r.quizConfigId)) {
        bestByConfig.set(r.quizConfigId, r);
      }
    }

    // Build unique column headers from quiz configs
    const columns = quizConfigs.map((qc) => ({
      id: qc.id,
      title: qc.title,
      subjectId: qc.subject_id,
      maxMarks: Number((qc.question_limit * Number(qc.marks_per_question || 1)).toFixed(2))
    }));

    const rows = subjects.map((sub) => {
      const subQuizzes = quizConfigs.filter((qc) => Number(qc.subject_id) === sub.id);
      let obtainedMarks = 0;
      let maxMarks = 0;
      let gradedCount = 0;

      const assessments = subQuizzes.map((qc) => {
        const resDoc = bestByConfig.get(qc.id);
        const configMax = Number((qc.question_limit * Number(qc.marks_per_question || 1)).toFixed(2));
        const max = resDoc ? resDoc.total : configMax;
        maxMarks += max;
        if (resDoc) {
          obtainedMarks += resDoc.score;
          gradedCount += 1;
        }
        return {
          quizConfigId: qc.id,
          title: qc.title,
          maxMarks: max,
          marks: resDoc ? resDoc.score : null,
          percentage: resDoc ? resDoc.percentage : null,
          passed: resDoc ? resDoc.passed : null,
          violationCount: resDoc ? resDoc.violationCount || 0 : 0,
          terminatedForCheating: resDoc ? Boolean(resDoc.terminatedForCheating) : false,
          modifiedByAdmin: resDoc ? Boolean(resDoc.modifiedByAdmin) : false,
          adminRemark: resDoc ? resDoc.adminRemark || '' : '',
          date: resDoc ? resDoc.date : null
        };
      });

      const marksByQuizId = {};
      assessments.forEach((a) => {
        marksByQuizId[a.quizConfigId] = a.marks;
      });

      return {
        subjectId: sub.id,
        code: sub.code || `SUB${sub.id}`,
        name: sub.name,
        description: sub.description,
        obtainedMarks,
        maxMarks,
        gradedCount,
        totalAssessments: subQuizzes.length,
        percentage: maxMarks > 0 ? Number(((obtainedMarks / maxMarks) * 100).toFixed(1)) : 0,
        marksByQuizId,
        assessments
      };
    });

    return sendSuccess(res, 200, 'Gradebook retrieved.', {
      subjectCount: subjects.length,
      columns,
      rows
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getMyResults,
  getMyAnalytics,
  getAssessmentsOverview,
  getGradebook,
  getResultById
};
