const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('../utils/responseHandler');

/**
 * Resolves and validates JWT_SECRET from environment variables.
 * Never returns a hardcoded fallback in production.
 */
const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim() === '' || secret === 'YOUR_RANDOM_SECRET') {
    throw new AppError('Server authentication secret is not configured.', 500);
  }
  return secret;
};

/**
 * Authentication Middleware (Module 4 & Module 5).
 * Verifies the Bearer JWT from the Authorization header, loads the user from MongoDB
 * (excluding the password hash), and attaches req.user.
 */
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required. Please provide a Bearer token.', 401);
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      throw new AppError('Authentication token is missing.', 401);
    }

    const decoded = jwt.verify(token, getJwtSecret());

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      throw new AppError('The user belonging to this token no longer exists.', 401);
    }

    if (user.isActive === false) {
      throw new AppError(
        'Your account has been suspended or revoked by the Main Admin.',
        403
      );
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      assignedSubjects: Array.isArray(user.assignedSubjects) ? user.assignedSubjects : [],
      isActive: user.isActive !== false
    };

    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  protect,
  getJwtSecret
};
