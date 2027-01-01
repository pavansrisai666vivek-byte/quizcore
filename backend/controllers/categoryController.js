const { initializeSqlite } = require('../config/sqlite');
const { sendSuccess, AppError } = require('../utils/responseHandler');

/**
 * GET /api/categories
 * Retrieves all categories joined with their parent subject name.
 * Optionally filters by ?subjectId= using a parameterized query.
 */
const getAllCategories = async (req, res, next) => {
  try {
    const db = await initializeSqlite();
    const { subjectId } = req.query;

    if (subjectId !== undefined) {
      const parsedSubjectId = Number(subjectId);
      if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
        throw new AppError('Invalid subjectId query parameter.', 400);
      }

      const categories = await db.all(
        `SELECT c.id, c.subject_id, s.name AS subject_name,
                c.name, c.description, c.created_at
         FROM categories c
         INNER JOIN subjects s ON s.id = c.subject_id
         WHERE c.subject_id = ?
         ORDER BY c.id ASC`,
        [parsedSubjectId]
      );

      return sendSuccess(res, 200, 'Categories retrieved successfully.', categories);
    }

    const categories = await db.all(
      `SELECT c.id, c.subject_id, s.name AS subject_name,
              c.name, c.description, c.created_at
       FROM categories c
       INNER JOIN subjects s ON s.id = c.subject_id
       ORDER BY c.id ASC`
    );

    return sendSuccess(res, 200, 'Categories retrieved successfully.', categories);
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/categories
 * Creates a category referencing an existing subject via FOREIGN KEY.
 */
const createCategory = async (req, res, next) => {
  try {
    const { subject_id, subjectId, name, description = '' } = req.body;
    const rawSubjectId = subject_id !== undefined ? subject_id : subjectId;
    const parsedSubjectId = Number(rawSubjectId);
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
      throw new AppError('Valid subject_id is required.', 400);
    }
    if (!trimmedName || trimmedName.length < 2 || trimmedName.length > 100) {
      throw new AppError('Category name must be between 2 and 100 characters.', 400);
    }

    const db = await initializeSqlite();
    const subjectExists = await db.get('SELECT id FROM subjects WHERE id = ?', [
      parsedSubjectId
    ]);
    if (!subjectExists) {
      throw new AppError('Referenced subject does not exist.', 404);
    }

    const result = await db.run(
      'INSERT INTO categories (subject_id, name, description) VALUES (?, ?, ?)',
      [parsedSubjectId, trimmedName, String(description).trim()]
    );

    const created = await db.get(
      `SELECT c.id, c.subject_id, s.name AS subject_name,
              c.name, c.description, c.created_at
       FROM categories c
       INNER JOIN subjects s ON s.id = c.subject_id
       WHERE c.id = ?`,
      [result.lastID]
    );

    return sendSuccess(res, 201, 'Category created successfully.', created);
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /api/categories/:id
 * Updates a category using parameterized SQL UPDATE.
 */
const updateCategory = async (req, res, next) => {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new AppError('Invalid category ID.', 400);
    }

    const db = await initializeSqlite();
    const existing = await db.get('SELECT * FROM categories WHERE id = ?', [categoryId]);
    if (!existing) {
      throw new AppError('Category not found.', 404);
    }

    const rawSubjectId =
      req.body.subject_id !== undefined ? req.body.subject_id : req.body.subjectId;
    const nextSubjectId =
      rawSubjectId !== undefined ? Number(rawSubjectId) : existing.subject_id;
    const nextName =
      req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
    const nextDescription =
      req.body.description !== undefined
        ? String(req.body.description).trim()
        : existing.description;

    if (!Number.isInteger(nextSubjectId) || nextSubjectId <= 0) {
      throw new AppError('Valid subject_id is required.', 400);
    }
    if (!nextName || nextName.length < 2 || nextName.length > 100) {
      throw new AppError('Category name must be between 2 and 100 characters.', 400);
    }

    await db.run(
      'UPDATE categories SET subject_id = ?, name = ?, description = ? WHERE id = ?',
      [nextSubjectId, nextName, nextDescription, categoryId]
    );

    const updated = await db.get(
      `SELECT c.id, c.subject_id, s.name AS subject_name,
              c.name, c.description, c.created_at
       FROM categories c
       INNER JOIN subjects s ON s.id = c.subject_id
       WHERE c.id = ?`,
      [categoryId]
    );

    return sendSuccess(res, 200, 'Category updated successfully.', updated);
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/categories/:id
 * Deletes a category using parameterized SQL DELETE.
 */
const deleteCategory = async (req, res, next) => {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new AppError('Invalid category ID.', 400);
    }

    const db = await initializeSqlite();
    const result = await db.run('DELETE FROM categories WHERE id = ?', [categoryId]);

    if (result.changes === 0) {
      throw new AppError('Category not found.', 404);
    }

    return sendSuccess(res, 200, 'Category deleted successfully.', { id: categoryId });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory
};
