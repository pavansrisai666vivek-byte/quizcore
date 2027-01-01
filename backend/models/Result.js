const mongoose = require('mongoose');

const answerEntrySchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true
    },
    selectedOption: {
      type: Number,
      required: true,
      min: 0,
      max: 3
    },
    correctOption: {
      type: Number,
      required: true,
      min: 0,
      max: 3
    },
    isCorrect: {
      type: Boolean,
      required: true
    },
    subjectId: {
      type: Number
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard']
    }
  },
  { _id: false }
);

const violationEntrySchema = new mongoose.Schema(
  {
    reason: { type: String, required: true },
    warningNumber: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: false }
);

const resultSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required.']
    },
    subjectId: {
      type: Number,
      default: null
    },
    quizConfigId: {
      type: Number,
      default: null
    },
    quizTitle: {
      type: String,
      default: 'Quiz'
    },
    examSessionId: {
      type: String,
      default: null
    },
    score: {
      type: Number,
      required: true,
      min: 0
    },
    total: {
      type: Number,
      required: true,
      min: 1
    },
    percentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    },
    passed: {
      type: Boolean,
      default: false
    },
    violationCount: {
      type: Number,
      default: 0
    },
    violations: {
      type: [violationEntrySchema],
      default: []
    },
    terminatedForCheating: {
      type: Boolean,
      default: false
    },
    isPublished: {
      type: Boolean,
      default: true
    },
    modifiedByAdmin: {
      type: Boolean,
      default: false
    },
    modifiedByEmail: {
      type: String,
      default: null
    },
    modifiedAt: {
      type: Date,
      default: null
    },
    adminRemark: {
      type: String,
      default: ''
    },
    startedAt: {
      type: Date,
      default: null
    },
    submittedAt: {
      type: Date,
      default: Date.now
    },
    durationMinutes: {
      type: Number,
      default: null
    },
    timeTakenSeconds: {
      type: Number,
      default: null
    },
    answers: {
      type: [answerEntrySchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr),
        message: 'Answers must be an array.'
      }
    },
    date: {
      type: Date,
      default: Date.now,
      required: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'results'
  }
);

resultSchema.index({ userId: 1, date: -1 });
resultSchema.index({ subjectId: 1, date: -1 });
resultSchema.index({ examSessionId: 1 }, { sparse: true });
resultSchema.index({ createdAt: -1 });
resultSchema.index({ date: -1 });

module.exports = mongoose.model('Result', resultSchema);
