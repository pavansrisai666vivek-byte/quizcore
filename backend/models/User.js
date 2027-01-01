const mongoose = require('mongoose');

/**
 * User Schema & Model (Part 4 - Collection 1: users)
 * Stores registered students and admin accounts with bcrypt-hashed passwords.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [80, 'Name cannot exceed 80 characters.']
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address.']
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [6, 'Password must be at least 6 characters.'],
      select: false
    },
    role: {
      type: String,
      enum: {
        values: ['student', 'subject_admin', 'admin'],
        message: 'Role must be student, subject_admin, or admin.'
      },
      default: 'student',
      required: true
    },
    assignedSubjects: {
      type: [Number],
      default: []
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    collection: 'users'
  }
);

// Note: unique: true on email above automatically creates the unique index on { email: 1 }.

// Ensure password hash is never serialized in JSON responses
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('User', userSchema);
