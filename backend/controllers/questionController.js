const Question = require('../models/Question');
const { validateSubjectAndCategory } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');
const { VALID_DIFFICULTIES } = require('../utils/validators');
const { recordAuditEvent } = require('../middleware/loggerMiddleware');
const { canAccessSubject } = require('../middleware/roleMiddleware');

const ALLOWED_SORT_FIELDS = [
  'createdAt',
  '-createdAt',
  'subjectId',
  '-subjectId',
  'question',
  '-question',
  'difficulty',
  '-difficulty'
];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/questions
 * - Main Admin: sees all questions across all subjects (including correctAnswer).
 * - Subject Admin: strictly isolated to ONLY their assignedSubjects (including correctAnswer).
 * - Student: sees all active questions across ALL subjects (correctAnswer excluded).
 */
const getAllQuestions = async (req, res, next) => {
  try {
    const {
      subjectId,
      categoryId,
      difficulty,
      isActive,
      search,
      random,
      sort = '-createdAt',
      page = '1',
      limit = '10'
    } = req.query;

    const filter = {};
    const isMainAdmin = req.user && req.user.role === 'admin';
    const isSubjectAdmin = req.user && req.user.role === 'subject_admin';
    const isAnyAdmin = isMainAdmin || isSubjectAdmin;

    // Students only see questions not hidden by Admin
    if (!isAnyAdmin) {
      filter.isActive = { $ne: false };
    } else if (isActive === 'true') {
      filter.isActive = { $ne: false };
    } else if (isActive === 'false') {
      filter.isActive = false;
    }

    // Strict subject isolation for Subject Admins
    if (isSubjectAdmin) {
      const assigned = (req.user.assignedSubjects || []).map(Number);
      if (subjectId !== undefined && subjectId !== '') {
        const parsedSubjectId = Number(subjectId);
        if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
          throw new AppError('Query parameter subjectId must be a positive integer.', 400);
        }
        if (!assigned.includes(parsedSubjectId)) {
          throw new AppError(
            'Access denied. You cannot view questions from another subject admin\'s subject.',
            403
          );
        }
        filter.subjectId = parsedSubjectId;
      } else {
        filter.subjectId = { $in: assigned };
      }
    } else if (subjectId !== undefined && subjectId !== '') {
      const parsedSubjectId = Number(subjectId);
      if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
        throw new AppError('Query parameter subjectId must be a positive integer.', 400);
      }
      filter.subjectId = parsedSubjectId;
    }

    if (categoryId !== undefined && categoryId !== '') {
      const parsedCategoryId = Number(categoryId);
      if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
        throw new AppError('Query parameter categoryId must be a positive integer.', 400);
      }
      filter.categoryId = parsedCategoryId;
    }

    if (difficulty !== undefined && difficulty !== '' && difficulty !== 'all') {
      const normDiff = String(difficulty).trim().toLowerCase();
      if (!VALID_DIFFICULTIES.includes(normDiff)) {
        throw new AppError('Query parameter difficulty must be easy, medium, or hard.', 400);
      }
      filter.difficulty = normDiff;
    }

    if (search !== undefined && String(search).trim() !== '') {
      const safePattern = escapeRegex(String(search).trim());
      const regex = new RegExp(safePattern, 'i');
      filter.$or = [{ question: regex }, { options: regex }];
    }

    if (!ALLOWED_SORT_FIELDS.includes(sort)) {
      throw new AppError(
        `Invalid sort field. Allowed values: ${ALLOWED_SORT_FIELDS.join(', ')}`,
        400
      );
    }

    const pageNum = Number(page);
    const limitNum = Number(limit);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      throw new AppError('Query parameter page must be an integer >= 1.', 400);
    }
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {
      throw new AppError('Query parameter limit must be an integer between 1 and 100.', 400);
    }

    if (random === 'true') {
      const pipeline = [{ $match: filter }, { $sample: { size: limitNum } }];
      if (!isAnyAdmin) {
        pipeline.push({ $project: { correctAnswer: 0, __v: 0 } });
      }
      const [sampled, total] = await Promise.all([
        Question.aggregate(pipeline),
        Question.countDocuments(filter)
      ]);

      return sendSuccess(res, 200, 'Random questions selected successfully.', sampled, {
        total,
        page: 1,
        limit: limitNum,
        totalPages: 1,
        random: true
      });
    }

    const skip = (pageNum - 1) * limitNum;
    const projection = isAnyAdmin ? '' : '-correctAnswer';

    const [questions, total] = await Promise.all([
      Question.find(filter)
        .select(projection)
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Question.countDocuments(filter)
    ]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / limitNum);

    return sendSuccess(
      res,
      200,
      questions.length > 0
        ? 'Questions retrieved successfully.'
        : 'No questions matched the given filters.',
      questions,
      {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages
      }
    );
  } catch (err) {
    return next(err);
  }
};

const getQuestionById = async (req, res, next) => {
  try {
    const isMainAdmin = req.user && req.user.role === 'admin';
    const isSubjectAdmin = req.user && req.user.role === 'subject_admin';
    const isAnyAdmin = isMainAdmin || isSubjectAdmin;
    const projection = isAnyAdmin ? '' : '-correctAnswer';

    const question = await Question.findById(req.params.id).select(projection).lean();
    if (!question || (!isAnyAdmin && question.isActive === false)) {
      throw new AppError('Question not found.', 404);
    }

    if (isSubjectAdmin && !canAccessSubject(req.user, question.subjectId)) {
      throw new AppError(
        'Access denied. This question belongs to another subject admin\'s subject.',
        403
      );
    }

    return sendSuccess(res, 200, 'Question retrieved successfully.', question);
  } catch (err) {
    return next(err);
  }
};

const createQuestion = async (req, res, next) => {
  try {
    const payload = req.validatedBody;

    if (!canAccessSubject(req.user, payload.subjectId)) {
      throw new AppError(
        `Access denied. You are not authorized to create questions for subjectId (${payload.subjectId}).`,
        403
      );
    }

    const taxonomy = await validateSubjectAndCategory(
      payload.subjectId,
      payload.categoryId
    );
    if (!taxonomy) {
      throw new AppError(
        `Invalid subjectId (${payload.subjectId}) or categoryId (${payload.categoryId}): category must belong to an existing SQLite subject.`,
        400
      );
    }

    const created = await Question.create(payload);

    recordAuditEvent(
      req.user.role === 'subject_admin'
        ? 'SUBJECT_ADMIN_QUESTION_CREATED'
        : 'ADMIN_QUESTION_CREATED',
      {
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        message: `${req.user.role} created question (${created._id}) for subject #${created.subjectId} [${created.difficulty}]`,
        metadata: {
          questionId: created._id.toString(),
          subjectId: created.subjectId,
          categoryId: created.categoryId,
          difficulty: created.difficulty
        }
      }
    );

    return sendSuccess(res, 201, 'Question created successfully.', created);
  } catch (err) {
    return next(err);
  }
};

const updateQuestion = async (req, res, next) => {
  try {
    const existing = await Question.findById(req.params.id);
    if (!existing) {
      throw new AppError('Question not found.', 404);
    }

    if (!canAccessSubject(req.user, existing.subjectId)) {
      throw new AppError(
        'Access denied. You cannot modify questions from another subject admin\'s subject.',
        403
      );
    }

    const updates = { ...req.validatedBody };
    const nextSubjectId =
      updates.subjectId !== undefined ? updates.subjectId : existing.subjectId;
    const nextCategoryId =
      updates.categoryId !== undefined ? updates.categoryId : existing.categoryId;

    if (!canAccessSubject(req.user, nextSubjectId)) {
      throw new AppError(
        `Access denied. You cannot move a question to unassigned subjectId (${nextSubjectId}).`,
        403
      );
    }

    const taxonomy = await validateSubjectAndCategory(nextSubjectId, nextCategoryId);
    if (!taxonomy) {
      throw new AppError(
        `Invalid subjectId (${nextSubjectId}) or categoryId (${nextCategoryId}) in SQLite.`,
        400
      );
    }

    const updated = await Question.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });

    recordAuditEvent(
      req.user.role === 'subject_admin'
        ? 'SUBJECT_ADMIN_QUESTION_UPDATED'
        : 'ADMIN_QUESTION_UPDATED',
      {
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        message: `${req.user.role} updated question (${updated._id})`,
        metadata: { questionId: updated._id.toString(), updatedFields: Object.keys(updates) }
      }
    );

    return sendSuccess(res, 200, 'Question updated successfully.', updated);
  } catch (err) {
    return next(err);
  }
};

const deleteQuestion = async (req, res, next) => {
  try {
    const existing = await Question.findById(req.params.id);
    if (!existing) {
      throw new AppError('Question not found.', 404);
    }

    if (!canAccessSubject(req.user, existing.subjectId)) {
      throw new AppError(
        'Access denied. You cannot delete questions from another subject admin\'s subject.',
        403
      );
    }

    const deleted = await Question.findByIdAndDelete(req.params.id);

    recordAuditEvent(
      req.user.role === 'subject_admin'
        ? 'SUBJECT_ADMIN_QUESTION_DELETED'
        : 'ADMIN_QUESTION_DELETED',
      {
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        message: `${req.user.role} deleted question (${deleted._id}) from subject #${deleted.subjectId}`,
        metadata: { questionId: deleted._id.toString(), question: deleted.question }
      }
    );

    return sendSuccess(res, 200, 'Question deleted successfully.', {
      id: deleted._id
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getAllQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  deleteQuestion
};
