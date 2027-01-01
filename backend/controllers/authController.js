const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendSuccess, AppError } = require('../utils/responseHandler');
const { getJwtSecret } = require('../middleware/authMiddleware');
const { recordAuditEvent } = require('../middleware/loggerMiddleware');

const generateAuthToken = (user) => {
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: '1d' }
  );
};

const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.validatedBody;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      name,
      email,
      password: hashedPassword,
      role: 'student'
    });

    const token = generateAuthToken(newUser);

    recordAuditEvent('STUDENT_REGISTERED', {
      actorId: newUser._id.toString(),
      actorEmail: newUser.email,
      actorRole: newUser.role,
      message: `New student registered: ${newUser.email}`
    });

    return sendSuccess(res, 201, 'Student registered successfully.', {
      token,
      expiresIn: '1d',
      user: {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        createdAt: newUser.createdAt
      }
    });
  } catch (err) {
    return next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.validatedBody;

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      recordAuditEvent('LOGIN_FAILED', {
        actorEmail: email,
        message: `Failed login attempt for unknown email: ${email}`,
        metadata: { ip: req.ip }
      });
      throw new AppError('Invalid email or password.', 401);
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      recordAuditEvent('LOGIN_FAILED', {
        actorId: user._id.toString(),
        actorEmail: user.email,
        actorRole: user.role,
        message: `Failed login attempt (wrong password) for ${user.email}`,
        metadata: { ip: req.ip }
      });
      throw new AppError('Invalid email or password.', 401);
    }

    if (user.isActive === false) {
      recordAuditEvent('LOGIN_BLOCKED_SUSPENDED', {
        actorId: user._id.toString(),
        actorEmail: user.email,
        actorRole: user.role,
        message: `Suspended account attempted login: ${user.email}`,
        metadata: { ip: req.ip }
      });
      throw new AppError(
        'Your account has been suspended by the Main Admin. Please contact the administrator.',
        403
      );
    }

    const token = generateAuthToken(user);

    const eventMap = {
      admin: 'ADMIN_LOGIN_SUCCESS',
      subject_admin: 'SUBJECT_ADMIN_LOGIN_SUCCESS',
      student: 'STUDENT_LOGIN_SUCCESS'
    };

    recordAuditEvent(eventMap[user.role] || 'USER_LOGIN_SUCCESS', {
      actorId: user._id.toString(),
      actorEmail: user.email,
      actorRole: user.role,
      message: `${user.role} logged in: ${user.email}`,
      metadata: { ip: req.ip }
    });

    return sendSuccess(res, 200, 'Login successful.', {
      token,
      expiresIn: '1d',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        assignedSubjects: Array.isArray(user.assignedSubjects) ? user.assignedSubjects : [],
        isActive: user.isActive !== false,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    return next(err);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    return sendSuccess(res, 200, 'Authenticated user profile retrieved.', user);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  register,
  login,
  getMe,
  generateAuthToken
};
