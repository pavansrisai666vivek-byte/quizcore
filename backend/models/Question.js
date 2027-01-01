const mongoose = require('mongoose');

/**
 * Question Schema & Model (Part 4 - Collection 2: questions)
 * References SQLite subjects (subjectId) and categories (categoryId).
 * Supports difficulty levels (easy, medium, hard) and admin publish control.
 */
const questionSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, 'Question text is required.'],
      trim: true,
      minlength: [3, 'Question text must be at least 3 characters.'],
      maxlength: [1000, 'Question text cannot exceed 1000 characters.']
    },
    options: {
      type: [String],
      required: [true, 'Four answer options are required.'],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) &&
          arr.length === 4 &&
          arr.every((opt) => typeof opt === 'string' && opt.trim().length > 0),
        message: 'Options must contain exactly 4 non-empty strings.'
      }
    },
    correctAnswer: {
      type: Number,
      required: [true, 'Correct answer index is required.'],
      min: [0, 'correctAnswer must be between 0 and 3.'],
      max: [3, 'correctAnswer must be between 0 and 3.'],
      validate: {
        validator: Number.isInteger,
        message: 'correctAnswer must be an integer (0, 1, 2, or 3).'
      }
    },
    difficulty: {
      type: String,
      enum: {
        values: ['easy', 'medium', 'hard'],
        message: 'Difficulty must be easy, medium, or hard.'
      },
      default: 'medium',
      required: true
    },
    isActive: {
      type: Boolean,
      default: true
    },
    subjectId: {
      type: Number,
      required: [true, 'subjectId referencing SQLite subjects is required.'],
      min: [1, 'subjectId must be a positive integer.'],
      validate: {
        validator: Number.isInteger,
        message: 'subjectId must be an integer.'
      }
    },
    categoryId: {
      type: Number,
      required: [true, 'categoryId referencing SQLite categories is required.'],
      min: [1, 'categoryId must be a positive integer.'],
      validate: {
        validator: Number.isInteger,
        message: 'categoryId must be an integer.'
      }
    }
  },
  {
    timestamps: true,
    collection: 'questions'
  }
);

questionSchema.index({ subjectId: 1, categoryId: 1, difficulty: 1 });
questionSchema.index({ isActive: 1, createdAt: -1 });
questionSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Question', questionSchema);
