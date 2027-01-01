const fs = require('fs');
const os = require('os');
const path = require('path');
const { initializeSqlite } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');
const { canAccessSubject } = require('../middleware/roleMiddleware');
const { recordAuditEvent } = require('../middleware/loggerMiddleware');

const SYLLABUS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-uploads', 'syllabi')
  : path.join(__dirname, '..', 'uploads', 'syllabi');

const listSyllabi = async (req, res, next) => {
  try {
    const db = await initializeSqlite();
    const isSubjectAdmin = req.user.role === 'subject_admin';
    const filterSubjectId = req.query.subjectId ? Number(req.query.subjectId) : null;

    let rows;
    if (isSubjectAdmin) {
      const assigned = (req.user.assignedSubjects || []).map(Number);
      if (assigned.length === 0) {
        return sendSuccess(res, 200, 'Syllabi retrieved successfully.', []);
      }
      if (filterSubjectId && !assigned.includes(filterSubjectId)) {
        throw new AppError('Access denied for this subject syllabus.', 403);
      }
      const targetIds = filterSubjectId ? [filterSubjectId] : assigned;
      const placeholders = targetIds.map(() => '?').join(',');
      rows = await db.all(
        `SELECT sy.*, s.name AS subject_name, s.code AS subject_code
         FROM syllabi sy
         INNER JOIN subjects s ON s.id = sy.subject_id
         WHERE sy.subject_id IN (${placeholders})
         ORDER BY sy.created_at DESC`,
        targetIds
      );
    } else if (filterSubjectId) {
      rows = await db.all(
        `SELECT sy.*, s.name AS subject_name, s.code AS subject_code
         FROM syllabi sy
         INNER JOIN subjects s ON s.id = sy.subject_id
         WHERE sy.subject_id = ?
         ORDER BY sy.created_at DESC`,
        [filterSubjectId]
      );
    } else {
      rows = await db.all(
        `SELECT sy.*, s.name AS subject_name, s.code AS subject_code
         FROM syllabi sy
         INNER JOIN subjects s ON s.id = sy.subject_id
         ORDER BY sy.created_at DESC`
      );
    }

    return sendSuccess(res, 200, 'Syllabi retrieved successfully.', rows);
  } catch (err) {
    return next(err);
  }
};

const uploadSyllabus = async (req, res, next) => {
  const uploadedPath = req.file ? req.file.path : null;
  try {
    if (!uploadedPath) {
      throw new AppError('Please attach a PDF syllabus file.', 400);
    }

    const subjectId = Number(req.body.subjectId);
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';

    if (!Number.isInteger(subjectId) || subjectId <= 0) {
      throw new AppError('Please select a valid subject.', 400);
    }
    if (!canAccessSubject(req.user, subjectId)) {
      throw new AppError('Access denied. You can only upload syllabus for your assigned subject.', 403);
    }
    if (!title || title.length < 2 || title.length > 150) {
      throw new AppError('Syllabus title must be between 2 and 150 characters.', 400);
    }

    const db = await initializeSqlite();
    const subject = await db.get('SELECT id, name FROM subjects WHERE id = ?', [subjectId]);
    if (!subject) {
      throw new AppError('Selected subject does not exist.', 404);
    }

    const result = await db.run(
      `INSERT INTO syllabi (subject_id, title, original_filename, stored_filename, file_size, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        subjectId,
        title,
        req.file.originalname,
        path.basename(uploadedPath),
        req.file.size || 0,
        req.user.name || req.user.email
      ]
    );

    const created = await db.get(
      `SELECT sy.*, s.name AS subject_name, s.code AS subject_code
       FROM syllabi sy
       INNER JOIN subjects s ON s.id = sy.subject_id
       WHERE sy.id = ?`,
      [result.lastID]
    );

    recordAuditEvent('SYLLABUS_UPLOADED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `${req.user.email} uploaded syllabus "${title}" for ${subject.name}`
    });

    return sendSuccess(res, 201, 'Syllabus PDF uploaded successfully.', created);
  } catch (err) {
    if (uploadedPath) {
      await fs.promises.unlink(uploadedPath).catch(() => {});
    }
    return next(err);
  }
};

const downloadSyllabus = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid syllabus ID.', 400);
    }

    const db = await initializeSqlite();
    const row = await db.get('SELECT * FROM syllabi WHERE id = ?', [id]);
    if (!row) {
      throw new AppError('Syllabus not found.', 404);
    }

    const filePath = path.join(SYLLABUS_DIR, path.basename(row.stored_filename));
    try {
      await fs.promises.access(filePath, fs.constants.R_OK);
    } catch {
      throw new AppError('PDF file not found on server.', 404);
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${row.original_filename.replace(/"/g, '')}"`
    );
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    return next(err);
  }
};

const deleteSyllabus = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid syllabus ID.', 400);
    }

    const db = await initializeSqlite();
    const row = await db.get('SELECT * FROM syllabi WHERE id = ?', [id]);
    if (!row) {
      throw new AppError('Syllabus not found.', 404);
    }

    if (!canAccessSubject(req.user, row.subject_id)) {
      throw new AppError('Access denied. You cannot delete syllabus for another subject.', 403);
    }

    await db.run('DELETE FROM syllabi WHERE id = ?', [id]);
    const filePath = path.join(SYLLABUS_DIR, path.basename(row.stored_filename));
    await fs.promises.unlink(filePath).catch(() => {});

    recordAuditEvent('SYLLABUS_DELETED', {
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      message: `${req.user.email} deleted syllabus "${row.title}"`
    });

    return sendSuccess(res, 200, 'Syllabus deleted successfully.', { id });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  SYLLABUS_DIR,
  listSyllabi,
  uploadSyllabus,
  downloadSyllabus,
  deleteSyllabus
};
