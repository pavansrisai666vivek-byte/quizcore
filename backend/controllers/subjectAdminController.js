const fs = require('fs');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Question = require('../models/Question');
const Result = require('../models/Result');
const { initializeSqlite, getSubjectMap } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');
const { isValidEmail, isValidObjectId } = require('../utils/validators');
const csvService = require('../services/csvService');
const { canAccessSubject } = require('../middleware/roleMiddleware');
const { recordAuditEvent } = require('../middleware/loggerMiddleware');

/**
 * Helper to validate an array of subject IDs against SQLite subjects table.
 */
const validateAssignedSubjects = async (subjectIds) => {
  if (!Array.isArray(subjectIds) || subjectIds.length === 0) {
    throw new AppError('At least one subject must be assigned to a Subject Admin.', 400);
  }

  const parsed = [...new Set(subjectIds.map(Number))];
  if (parsed.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new AppError('All assignedSubjects must be valid positive integers.', 400);
  }

  const subjectMap = await getSubjectMap();
  const missing = parsed.filter((id) => !subjectMap.has(id));
  if (missing.length > 0) {
    throw new AppError(
      `Invalid subject ID(s) not found in SQLite: ${missing.join(', ')}`,
      400
    );
  }

  return parsed;
};

/* ============================================================
 * MAIN ADMIN ENDPOINTS: Control who can be a Subject Admin
 * Mounted under /api/admin/subject-admins (protect + requireAdmin)
 * ============================================================ */

/**
 * GET /api/admin/subject-admins
 * Lists all Subject Admins along with assigned SQLite subject names & question counts.
 */
const listSubjectAdmins = async (req, res, next) => {
  try {
    const [admins, subjectMap, questionCounts] = await Promise.all([
      User.find({ role: 'subject_admin' })
        .select('-password')
        .sort({ createdAt: -1 })
        .lean(),
      getSubjectMap(),
      Question.aggregate([
        {
          $group: {
            _id: '$subjectId',
            total: { $sum: 1 },
            published: {
              $sum: { $cond: [{ $ne: ['$isActive', false] }, 1, 0] }
            }
          }
        }
      ])
    ]);

    const countMap = new Map(
      questionCounts.map((c) => [c._id, { total: c.total, published: c.published }])
    );

    const enriched = admins.map((adm) => {
      const assigned = (adm.assignedSubjects || []).map((id) => ({
        id,
        name: subjectMap.get(id) || `Subject #${id}`,
        questionCount: countMap.get(id)?.total || 0,
        publishedCount: countMap.get(id)?.published || 0
      }));

      return {
        ...adm,
        assignedSubjectDetails: assigned,
        totalManagedQuestions: assigned.reduce((sum, s) => sum + s.questionCount, 0)
      };
    });

    return sendSuccess(res, 200, 'Subject Admins retrieved successfully.', enriched);
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/admin/subject-admins
 * Main Admin creates a new Subject Admin and assigns SQLite subject(s).
 */
const createSubjectAdmin = async (req, res, next) => {
  try {
    const { name, email, password, assignedSubjects, isActive = true } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPassword = typeof password === 'string' ? password : '';

    if (!cleanName || cleanName.length < 2 || cleanName.length > 80) {
      throw new AppError('Name must be between 2 and 80 characters.', 400);
    }
    if (!isValidEmail(cleanEmail)) {
      throw new AppError('A valid email address is required.', 400);
    }
    if (!cleanPassword || cleanPassword.length < 6) {
      throw new AppError('Password must be at least 6 characters long.', 400);
    }

    const validatedSubjects = await validateAssignedSubjects(assignedSubjects);

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(cleanPassword, salt);

    const subjectAdmin = await User.create({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      role: 'subject_admin',
      assignedSubjects: validatedSubjects,
      isActive: Boolean(isActive)
    });

    recordAuditEvent('MAIN_ADMIN_CREATED_SUBJECT_ADMIN', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Main Admin created Subject Admin ${cleanEmail} for subject IDs [${validatedSubjects.join(', ')}]`,
      metadata: {
        subjectAdminId: subjectAdmin._id.toString(),
        assignedSubjects: validatedSubjects
      }
    });

    return sendSuccess(res, 201, 'Subject Admin created successfully.', {
      _id: subjectAdmin._id,
      name: subjectAdmin.name,
      email: subjectAdmin.email,
      role: subjectAdmin.role,
      assignedSubjects: subjectAdmin.assignedSubjects,
      isActive: subjectAdmin.isActive,
      createdAt: subjectAdmin.createdAt
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /api/admin/subject-admins/:id
 * Main Admin updates a Subject Admin's assigned subjects, name, active status, or password.
 */
const updateSubjectAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid Subject Admin ID.', 400);
    }

    const admin = await User.findOne({ _id: id, role: 'subject_admin' });
    if (!admin) {
      throw new AppError('Subject Admin not found.', 404);
    }

    if (req.body.name !== undefined) {
      const cleanName = String(req.body.name).trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        throw new AppError('Name must be between 2 and 80 characters.', 400);
      }
      admin.name = cleanName;
    }

    if (req.body.assignedSubjects !== undefined) {
      admin.assignedSubjects = await validateAssignedSubjects(req.body.assignedSubjects);
    }

    if (req.body.isActive !== undefined) {
      admin.isActive = Boolean(req.body.isActive);
    }

    if (req.body.password !== undefined && String(req.body.password).trim() !== '') {
      const nextPass = String(req.body.password);
      if (nextPass.length < 6) {
        throw new AppError('Password must be at least 6 characters long.', 400);
      }
      const salt = await bcrypt.genSalt(10);
      admin.password = await bcrypt.hash(nextPass, salt);
    }

    await admin.save();

    recordAuditEvent('MAIN_ADMIN_UPDATED_SUBJECT_ADMIN', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Main Admin updated Subject Admin ${admin.email} (active=${admin.isActive}, subjects=[${admin.assignedSubjects.join(', ')}])`,
      metadata: {
        subjectAdminId: admin._id.toString(),
        assignedSubjects: admin.assignedSubjects,
        isActive: admin.isActive
      }
    });

    return sendSuccess(res, 200, 'Subject Admin updated successfully.', {
      _id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      assignedSubjects: admin.assignedSubjects,
      isActive: admin.isActive
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/admin/subject-admins/:id/toggle
 * Main Admin quickly grants or revokes Subject Admin access.
 */
const toggleSubjectAdminStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid Subject Admin ID.', 400);
    }

    const admin = await User.findOne({ _id: id, role: 'subject_admin' });
    if (!admin) {
      throw new AppError('Subject Admin not found.', 404);
    }

    admin.isActive = !admin.isActive;
    await admin.save();

    recordAuditEvent(
      admin.isActive ? 'MAIN_ADMIN_ACTIVATED_SUBJECT_ADMIN' : 'MAIN_ADMIN_SUSPENDED_SUBJECT_ADMIN',
      {
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        message: `Main Admin ${admin.isActive ? 'activated' : 'suspended'} Subject Admin ${admin.email}`,
        metadata: { subjectAdminId: admin._id.toString(), isActive: admin.isActive }
      }
    );

    return sendSuccess(
      res,
      200,
      `Subject Admin ${admin.isActive ? 'activated' : 'suspended'} successfully.`,
      {
        _id: admin._id,
        email: admin.email,
        isActive: admin.isActive
      }
    );
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/admin/subject-admins/:id
 * Main Admin permanently removes a Subject Admin account.
 */
const deleteSubjectAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid Subject Admin ID.', 400);
    }

    const deleted = await User.findOneAndDelete({ _id: id, role: 'subject_admin' });
    if (!deleted) {
      throw new AppError('Subject Admin not found.', 404);
    }

    recordAuditEvent('MAIN_ADMIN_DELETED_SUBJECT_ADMIN', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `Main Admin deleted Subject Admin ${deleted.email}`,
      metadata: { subjectAdminId: deleted._id.toString() }
    });

    return sendSuccess(res, 200, 'Subject Admin removed successfully.', {
      id: deleted._id
    });
  } catch (err) {
    return next(err);
  }
};

/* ============================================================
 * SUBJECT ADMIN PORTAL ENDPOINTS (Strictly Isolated by Subject)
 * Mounted under /api/subject-admin (protect + requireAnyAdmin)
 * ============================================================ */

/**
 * Helper to resolve allowed subject IDs for the current user.
 * Main Admin -> all SQLite subject IDs (null means unrestricted).
 * Subject Admin -> their assignedSubjects array.
 */
const getAllowedSubjectIds = (user) => {
  if (user.role === 'admin') return null;
  return Array.isArray(user.assignedSubjects) ? user.assignedSubjects.map(Number) : [];
};

/**
 * GET /api/subject-admin/dashboard
 * Returns assigned subjects, their SQLite categories, and MongoDB question stats
 * strictly scoped to what this admin is permitted to access.
 */
const getSubjectAdminDashboard = async (req, res, next) => {
  try {
    const db = await initializeSqlite();
    const allowedIds = getAllowedSubjectIds(req.user);

    let subjects = [];
    let categories = [];

    if (allowedIds === null) {
      subjects = await db.all('SELECT id, name, description FROM subjects ORDER BY id ASC');
      categories = await db.all('SELECT id, subject_id, name, description FROM categories ORDER BY id ASC');
    } else if (allowedIds.length > 0) {
      const placeholders = allowedIds.map(() => '?').join(',');
      subjects = await db.all(
        `SELECT id, name, description FROM subjects WHERE id IN (${placeholders}) ORDER BY id ASC`,
        allowedIds
      );
      categories = await db.all(
        `SELECT id, subject_id, name, description FROM categories WHERE subject_id IN (${placeholders}) ORDER BY id ASC`,
        allowedIds
      );
    }

    const matchStage = allowedIds === null ? {} : { subjectId: { $in: allowedIds } };

    const [statsAgg, diffAgg] = await Promise.all([
      Question.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: '$subjectId',
            total: { $sum: 1 },
            published: {
              $sum: { $cond: [{ $ne: ['$isActive', false] }, 1, 0] }
            },
            hidden: {
              $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] }
            }
          }
        }
      ]),
      Question.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: { $ifNull: ['$difficulty', 'medium'] },
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const statsMap = new Map(statsAgg.map((s) => [s._id, s]));
    const assignedSubjectDetails = subjects.map((sub) => {
      const st = statsMap.get(sub.id) || { total: 0, published: 0, hidden: 0 };
      return {
        ...sub,
        totalQuestions: st.total,
        publishedQuestions: st.published,
        hiddenQuestions: st.hidden,
        categories: categories.filter((c) => c.subject_id === sub.id)
      };
    });

    const difficultyBreakdown = { easy: 0, medium: 0, hard: 0 };
    diffAgg.forEach((d) => {
      if (d._id in difficultyBreakdown) {
        difficultyBreakdown[d._id] = d.count;
      }
    });

    const totals = assignedSubjectDetails.reduce(
      (acc, s) => ({
        totalQuestions: acc.totalQuestions + s.totalQuestions,
        publishedQuestions: acc.publishedQuestions + s.publishedQuestions,
        hiddenQuestions: acc.hiddenQuestions + s.hiddenQuestions
      }),
      { totalQuestions: 0, publishedQuestions: 0, hiddenQuestions: 0 }
    );

    return sendSuccess(res, 200, 'Subject Admin dashboard data retrieved.', {
      role: req.user.role,
      totals,
      difficultyBreakdown,
      subjects: assignedSubjectDetails
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/subject-admin/csv/import-questions
 * Direct CSV upload into MongoDB via Node.js Streams.
 * Strictly enforces that Subject Admins can ONLY import questions for their assigned subjects!
 * Valid imported questions are immediately published (isActive: true) for Students.
 */
const importCsvQuestionsScoped = async (req, res, next) => {
  const uploadedPath = req.file ? req.file.path : null;
  try {
    if (!uploadedPath) {
      throw new AppError('Please select and upload a CSV file (field name: "file").', 400);
    }

    const allowedIds = getAllowedSubjectIds(req.user);
    const requestedSubjectId = Number(req.body.subjectId || req.query.subjectId || 0);
    const defaultCategoryId = Number(req.body.categoryId || req.query.categoryId || 0);
    const defaultDifficulty = String(req.body.difficulty || 'medium').toLowerCase();

    if (!Number.isInteger(requestedSubjectId) || requestedSubjectId <= 0) {
      throw new AppError('Please select a target subject before uploading your CSV.', 400);
    }

    if (!canAccessSubject(req.user, requestedSubjectId)) {
      throw new AppError(
        `Access denied. You are not assigned to subjectId (${requestedSubjectId}).`,
        403
      );
    }

    let resolvedCategoryId = defaultCategoryId;
    if (!Number.isInteger(resolvedCategoryId) || resolvedCategoryId <= 0) {
      const db = await initializeSqlite();
      let firstCat = await db.get(
        'SELECT id FROM categories WHERE subject_id = ? ORDER BY id ASC LIMIT 1',
        [requestedSubjectId]
      );
      if (!firstCat) {
        const ins = await db.run(
          'INSERT INTO categories (subject_id, name, description) VALUES (?, ?, ?)',
          [requestedSubjectId, 'General', 'Default topic for uploaded questions']
        );
        firstCat = { id: ins.lastID };
      }
      resolvedCategoryId = firstCat.id;
    }

    const report = await csvService.importQuestionsFromCsvStream(uploadedPath, {
      defaultSubjectId: requestedSubjectId,
      defaultCategoryId: resolvedCategoryId,
      defaultDifficulty,
      allowedSubjectIds: allowedIds
    });

    recordAuditEvent(
      req.user.role === 'subject_admin'
        ? 'SUBJECT_ADMIN_CSV_IMPORT'
        : 'ADMIN_BULK_CSV_IMPORT',
      {
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        message: `${req.user.email} uploaded CSV for subject #${requestedSubjectId}: ${report.importedCount} published for students, ${report.failedCount} invalid`,
        metadata: {
          subjectId: requestedSubjectId,
          categoryId: defaultCategoryId,
          totalRows: report.totalRows,
          importedCount: report.importedCount,
          failedCount: report.failedCount
        }
      }
    );

    return sendSuccess(
      res,
      201,
      `CSV upload complete: ${report.importedCount} questions published for students.`,
      report
    );
  } catch (err) {
    return next(err);
  } finally {
    if (uploadedPath) {
      await fs.promises.unlink(uploadedPath).catch(() => {});
    }
  }
};

/**
 * GET /api/subject-admin/csv/export-questions
 * Streams ONLY the current Subject Admin's assigned subjects' questions as CSV.
 */
const exportCsvQuestionsScoped = async (req, res, next) => {
  try {
    const allowedIds = getAllowedSubjectIds(req.user);
    const filter = {};

    if (req.query.subjectId) {
      const subId = Number(req.query.subjectId);
      if (!canAccessSubject(req.user, subId)) {
        throw new AppError(
          'Access denied. You cannot export questions from another subject admin\'s subject.',
          403
        );
      }
      filter.subjectId = subId;
    } else if (allowedIds !== null) {
      filter.subjectId = { $in: allowedIds };
    }

    if (req.query.difficulty && req.query.difficulty !== 'all') {
      filter.difficulty = String(req.query.difficulty).toLowerCase();
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="my-subject-questions.csv"'
    );

    await csvService.streamQuestionsToCsv(res, filter);
  } catch (err) {
    if (!res.headersSent) {
      return next(err);
    }
    res.destroy(err);
  }
};

/**
 * GET /api/subject-admin/csv/template
 * Downloads a CSV template pre-filled with the Subject Admin's assigned subject/category IDs.
 */
const downloadCsvTemplateScoped = async (req, res, next) => {
  try {
    const subjectId = req.query.subjectId
      ? Number(req.query.subjectId)
      : req.user.assignedSubjects?.[0] || 1;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : 1;

    if (!canAccessSubject(req.user, subjectId)) {
      throw new AppError('Access denied for requested subject template.', 403);
    }

    const csv =
      'question,optionA,optionB,optionC,optionD,correctAnswer,difficulty,subjectId,categoryId\n' +
      `"Sample Question 1: Explain what this topic achieves?",Option One,Option Two,Option Three,Option Four,1,easy,${subjectId},${categoryId}\n` +
      `"Sample Question 2: Which statement is most accurate?",Choice A,Choice B,Choice C,Choice D,2,medium,${subjectId},${categoryId}\n`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="subject_${subjectId}_questions_template.csv"`
    );
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/subject-admin/results
 * Returns student results and cheating violation counts strictly scoped to assigned subjects
 * (Main Admin sees all results across all subjects).
 */
const getScopedResults = async (req, res, next) => {
  try {
    const allowedIds = getAllowedSubjectIds(req.user);
    const filter = {};

    if (req.query.subjectId) {
      const subId = Number(req.query.subjectId);
      if (!canAccessSubject(req.user, subId)) {
        throw new AppError('Access denied for this subject results.', 403);
      }
      filter.$or = [{ subjectId: subId }, { 'answers.subjectId': subId }];
    } else if (allowedIds !== null) {
      if (allowedIds.length === 0) {
        return sendSuccess(res, 200, 'No subjects assigned.', []);
      }
      filter.$or = [
        { subjectId: { $in: allowedIds } },
        { 'answers.subjectId': { $in: allowedIds } }
      ];
    }

    if (req.query.onlyViolations === 'true') {
      filter.violationCount = { $gt: 0 };
    }

    const [results, subjectMap] = await Promise.all([
      Result.find(filter)
        .populate('userId', 'name email role')
        .sort({ date: -1 })
        .limit(100)
        .lean(),
      getSubjectMap()
    ]);

    const enriched = results.map((r) => {
      const subId = r.subjectId || r.answers?.[0]?.subjectId || null;
      return {
        ...r,
        subjectId: subId,
        subjectName: subId ? subjectMap.get(subId) || `Subject #${subId}` : 'General'
      };
    });

    return sendSuccess(res, 200, 'Results and violation logs retrieved.', enriched);
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/subject-admin/results/:id/marks
 * Allows Subject Admin (for assigned subjects only) or Main Admin to modify a student's marks
 * and re-publish them to the student's Gradebook.
 */
const modifyAndRepublishMarks = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid result ID.', 400);
    }

    const result = await Result.findById(id);
    if (!result) {
      throw new AppError('Student result not found.', 404);
    }

    const resultSubjectId = result.subjectId || result.answers?.[0]?.subjectId || null;
    if (resultSubjectId && !canAccessSubject(req.user, resultSubjectId)) {
      throw new AppError(
        'Access denied. You can only modify marks for students in your assigned subject.',
        403
      );
    }

    const { score, isPublished, adminRemark } = req.body || {};

    if (score !== undefined) {
      const parsedScore = Number(score);
      if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > result.total) {
        throw new AppError(`Marks must be between 0 and ${result.total}.`, 400);
      }
      result.score = parsedScore;
      result.percentage = Number(((parsedScore / result.total) * 100).toFixed(2));
      result.passed = !result.terminatedForCheating && result.percentage >= 40;
    }

    if (isPublished !== undefined) {
      result.isPublished = Boolean(isPublished);
    } else {
      result.isPublished = true;
    }

    if (adminRemark !== undefined) {
      result.adminRemark = String(adminRemark).trim().slice(0, 300);
    }

    result.modifiedByAdmin = true;
    result.modifiedByEmail = req.user.email;
    result.modifiedAt = new Date();
    await result.save();

    recordAuditEvent('ADMIN_MARKS_MODIFIED_REPUBLISHED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `${req.user.email} updated marks for result ${result._id} to ${result.score}/${result.total} (${result.percentage}%) | published=${result.isPublished}`,
      metadata: {
        resultId: result._id.toString(),
        newScore: result.score,
        total: result.total,
        isPublished: result.isPublished
      }
    });

    return sendSuccess(
      res,
      200,
      result.isPublished
        ? 'Marks updated and re-published to student Gradebook.'
        : 'Marks updated (unpublished draft).',
      result
    );
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  // Main Admin controls
  listSubjectAdmins,
  createSubjectAdmin,
  updateSubjectAdmin,
  toggleSubjectAdminStatus,
  deleteSubjectAdmin,
  // Subject Admin portal
  getSubjectAdminDashboard,
  importCsvQuestionsScoped,
  exportCsvQuestionsScoped,
  downloadCsvTemplateScoped,
  getScopedResults,
  modifyAndRepublishMarks
};
