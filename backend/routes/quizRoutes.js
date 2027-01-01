const express = require('express');
const {
  getQuizConfigs,
  createQuizConfig,
  updateQuizConfig,
  deleteQuizConfig,
  getQuizQuestions,
  startTimedQuiz,
  recordViolation,
  submitQuiz
} = require('../controllers/quizController');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin, requireStudent } = require('../middleware/roleMiddleware');
const { validateQuizSubmission } = require('../middleware/validationMiddleware');

const router = express.Router();

// Main Admin quiz configurations
router.get('/configs', protect, getQuizConfigs);
router.post('/configs', protect, requireAdmin, createQuizConfig);
router.put('/configs/:id', protect, requireAdmin, updateQuizConfig);
router.delete('/configs/:id', protect, requireAdmin, deleteQuizConfig);

// Quiz retrieval, server-timed start & anti-cheating violation logging
router.get('/', protect, getQuizQuestions);
router.post('/start', protect, startTimedQuiz);
router.post('/violation', protect, requireStudent, recordViolation);

// Student-only quiz submission with server-side timer & score enforcement
router.post('/submit', protect, requireStudent, validateQuizSubmission, submitQuiz);

module.exports = router;
