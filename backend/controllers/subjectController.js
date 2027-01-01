const { initializeSqlite } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');

/**
 * GET /api/subjects
 * Retrieves all subjects ordered by id using parameterized/safe SQL SELECT.
 */
const getAllSubjects = async (req, res, next) => {
  try {
    const db = await initializeSqlite();
    const subjects = await db.all(
      `SELECT s.id, s.name, s.code, s.description, s.created_at,
              COUNT(c.id) AS categoryCount
       FROM subjects s
       LEFT JOIN categories c ON c.subject_id = s.id
       GROUP BY s.id
       ORDER BY s.id ASC`
    );

    return sendSuccess(res, 200, 'Subjects retrieved successfully.', subjects);
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/subjects
 * Creates a new subject using parameterized SQL INSERT.
 */
const createSubject = async (req, res, next) => {
  try {
    const { name, code = '', description = '' } = req.body;
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedCode = typeof code === 'string' ? code.trim().toUpperCase() : '';

    if (!trimmedName) {
      throw new AppError('Subject name is required.', 400);
    }
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      throw new AppError('Subject name must be between 2 and 100 characters.', 400);
    }

    const db = await initializeSqlite();
    const result = await db.run(
      'INSERT INTO subjects (name, code, description) VALUES (?, ?, ?)',
      [trimmedName, trimmedCode, String(description).trim()]
    );

    const created = await db.get(
      'SELECT id, name, code, description, created_at FROM subjects WHERE id = ?',
      [result.lastID]
    );

    return sendSuccess(res, 201, 'Subject created successfully.', created);
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /api/subjects/:id
 * Updates an existing subject using parameterized SQL UPDATE.
 */
const updateSubject = async (req, res, next) => {
  try {
    const subjectId = Number(req.params.id);
    if (!Number.isInteger(subjectId) || subjectId <= 0) {
      throw new AppError('Invalid subject ID.', 400);
    }

    const db = await initializeSqlite();
    const existing = await db.get('SELECT * FROM subjects WHERE id = ?', [subjectId]);
    if (!existing) {
      throw new AppError('Subject not found.', 404);
    }

    const nextName =
      req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
    const nextDescription =
      req.body.description !== undefined
        ? String(req.body.description).trim()
        : existing.description;

    if (!nextName || nextName.length < 2 || nextName.length > 100) {
      throw new AppError('Subject name must be between 2 and 100 characters.', 400);
    }

    await db.run(
      'UPDATE subjects SET name = ?, description = ? WHERE id = ?',
      [nextName, nextDescription, subjectId]
    );

    const updated = await db.get(
      'SELECT id, name, description, created_at FROM subjects WHERE id = ?',
      [subjectId]
    );

    return sendSuccess(res, 200, 'Subject updated successfully.', updated);
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/subjects/:id
 * Deletes a subject (and cascades to categories via FOREIGN KEY) using parameterized SQL DELETE.
 */
const deleteSubject = async (req, res, next) => {
  try {
    const subjectId = Number(req.params.id);
    if (!Number.isInteger(subjectId) || subjectId <= 0) {
      throw new AppError('Invalid subject ID.', 400);
    }

    const db = await initializeSqlite();
    const result = await db.run('DELETE FROM subjects WHERE id = ?', [subjectId]);

    if (result.changes === 0) {
      throw new AppError('Subject not found.', 404);
    }

    return sendSuccess(res, 200, 'Subject deleted successfully.', { id: subjectId });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/subjects/:id/categories
 * Uses an SQL LEFT JOIN to retrieve subject details along with all its categories (Module 2).
 */
const getSubjectWithCategories = async (req, res, next) => {
  try {
    const subjectId = Number(req.params.id);
    if (!Number.isInteger(subjectId) || subjectId <= 0) {
      throw new AppError('Invalid subject ID.', 400);
    }

    const db = await initializeSqlite();
    const rows = await db.all(
      `SELECT
         s.id AS subject_id,
         s.name AS subject_name,
         s.description AS subject_description,
         s.created_at AS subject_created_at,
         c.id AS category_id,
         c.name AS category_name,
         c.description AS category_description,
         c.created_at AS category_created_at
       FROM subjects s
       LEFT JOIN categories c ON c.subject_id = s.id
       WHERE s.id = ?
       ORDER BY c.id ASC`,
      [subjectId]
    );

    if (rows.length === 0) {
      throw new AppError('Subject not found.', 404);
    }

    const subjectData = {
      id: rows[0].subject_id,
      name: rows[0].subject_name,
      description: rows[0].subject_description,
      created_at: rows[0].subject_created_at,
      categories: rows
        .filter((row) => row.category_id !== null)
        .map((row) => ({
          id: row.category_id,
          subject_id: row.subject_id,
          name: row.category_name,
          description: row.category_description,
          created_at: row.category_created_at
        }))
    };

    return sendSuccess(
      res,
      200,
      'Subject and its categories retrieved successfully.',
      subjectData
    );
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getAllSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  getSubjectWithCategories
};
