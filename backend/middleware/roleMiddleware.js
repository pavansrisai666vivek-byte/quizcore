const { AppError } = require('../utils/responseHandler');

/**
 * Role-Based Access Control (RBAC) Middleware (Module 5).
 * Demonstrates middleware chaining after protect().
 */
const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required before role authorization.', 401));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        403
      )
    );
  }

  return next();
};

/**
 * Main Admin authorization middleware (Module 5).
 */
const requireAdmin = authorizeRoles('admin');

/**
 * Allows either Main Admin or Subject Admin.
 */
const requireAnyAdmin = authorizeRoles('admin', 'subject_admin');

/**
 * Student authorization middleware (Module 5).
 */
const requireStudent = authorizeRoles('student');

/**
 * Checks whether the authenticated user has admin access to a specific SQLite subjectId.
 * - Main Admin ('admin'): access to ALL subjects.
 * - Subject Admin ('subject_admin'): access ONLY to their assignedSubjects.
 * - Others: false.
 */
const canAccessSubject = (user, subjectId) => {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'subject_admin') {
    const parsedId = Number(subjectId);
    return (
      Array.isArray(user.assignedSubjects) &&
      user.assignedSubjects.map(Number).includes(parsedId)
    );
  }
  return false;
};

module.exports = {
  authorizeRoles,
  requireAdmin,
  requireAnyAdmin,
  requireStudent,
  canAccessSubject
};
