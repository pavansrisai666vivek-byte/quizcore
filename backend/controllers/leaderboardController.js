const Result = require('../models/Result');
const { getSubjectMap } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');

/**
 * GET /api/leaderboard
 * Computes Student Leaderboard using MongoDB Aggregation Pipelines.
 * Supports optional ?subjectId= for subject-wise rankings and ?limit=10.
 */
const getLeaderboard = async (req, res, next) => {
  try {
    const { subjectId, limit = '15' } = req.query;
    const limitNum = Math.min(Math.max(1, Number(limit) || 15), 50);
    const subjectMap = await getSubjectMap();

    if (subjectId !== undefined && subjectId !== '' && subjectId !== 'all') {
      const parsedSubjectId = Number(subjectId);
      if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
        throw new AppError('subjectId query parameter must be a positive integer.', 400);
      }

      const subjectRankings = await Result.aggregate([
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
        { $match: { resolvedSubjectId: parsedSubjectId } },
        {
          $group: {
            _id: { userId: '$userId', resultId: '$_id' },
            attemptCorrect: { $sum: { $cond: ['$answers.isCorrect', 1, 0] } },
            attemptTotal: { $sum: 1 },
            date: { $first: '$date' }
          }
        },
        {
          $addFields: {
            attemptAccuracy: {
              $multiply: [{ $divide: ['$attemptCorrect', '$attemptTotal'] }, 100]
            }
          }
        },
        {
          $group: {
            _id: '$_id.userId',
            bestPercentage: { $max: '$attemptAccuracy' },
            avgPercentage: { $avg: '$attemptAccuracy' },
            bestScore: { $max: '$attemptCorrect' },
            totalQuestionsAnswered: { $sum: '$attemptTotal' },
            totalAttempts: { $sum: 1 },
            lastAttemptDate: { $max: '$date' }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'student'
          }
        },
        { $unwind: '$student' },
        { $match: { 'student.role': 'student' } },
        { $sort: { bestPercentage: -1, avgPercentage: -1, totalAttempts: -1 } },
        { $limit: limitNum },
        {
          $project: {
            _id: 0,
            userId: '$_id',
            name: '$student.name',
            email: '$student.email',
            bestScore: 1,
            bestPercentage: { $round: ['$bestPercentage', 2] },
            avgPercentage: { $round: ['$avgPercentage', 2] },
            totalQuestionsAnswered: 1,
            totalAttempts: 1,
            lastAttemptDate: 1
          }
        }
      ]);

      return sendSuccess(res, 200, 'Subject-wise leaderboard retrieved.', {
        mode: 'subject',
        subjectId: parsedSubjectId,
        subjectName: subjectMap.get(parsedSubjectId) || `Subject #${parsedSubjectId}`,
        rankings: subjectRankings.map((row, idx) => ({ rank: idx + 1, ...row }))
      });
    }

    const overallRankings = await Result.aggregate([
      {
        $group: {
          _id: '$userId',
          bestScore: { $max: '$score' },
          bestPercentage: { $max: '$percentage' },
          avgPercentage: { $avg: '$percentage' },
          totalAttempts: { $sum: 1 },
          passCount: { $sum: { $cond: ['$passed', 1, 0] } },
          lastAttemptDate: { $max: '$date' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      { $match: { 'student.role': 'student' } },
      { $sort: { bestPercentage: -1, avgPercentage: -1, bestScore: -1 } },
      { $limit: limitNum },
      {
        $project: {
          _id: 0,
          userId: '$_id',
          name: '$student.name',
          email: '$student.email',
          bestScore: 1,
          bestPercentage: { $round: ['$bestPercentage', 2] },
          avgPercentage: { $round: ['$avgPercentage', 2] },
          totalAttempts: 1,
          passCount: 1,
          lastAttemptDate: 1
        }
      }
    ]);

    return sendSuccess(res, 200, 'Overall student leaderboard retrieved.', {
      mode: 'overall',
      rankings: overallRankings.map((row, idx) => ({ rank: idx + 1, ...row }))
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getLeaderboard
};
