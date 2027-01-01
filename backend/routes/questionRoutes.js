const express = require('express');
const {
  getAllQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  deleteQuestion
} = require('../controllers/questionController');
const { protect } = require('../middleware/authMiddleware');
const { requireAnyAdmin } = require('../middleware/roleMiddleware');
const {
  validateObjectIdParam,
  validateCreateQuestion,
  validateUpdateQuestion
} = require('../middleware/validationMiddleware');

const router = express.Router();

// Authenticated users can read questions (correctAnswer hidden for students; subject_admin sees only assigned subjects)
router.get('/', protect, getAllQuestions);
router.get('/:id', protect, validateObjectIdParam('id'), getQuestionById);

// Main Admin & Subject Admin question management (strict subject isolation enforced in controller)
router.post('/', protect, requireAnyAdmin, validateCreateQuestion, createQuestion);
router.put(
  '/:id',
  protect,
  requireAnyAdmin,
  validateObjectIdParam('id'),
  validateUpdateQuestion,
  updateQuestion
);
router.patch(
  '/:id',
  protect,
  requireAnyAdmin,
  validateObjectIdParam('id'),
  validateUpdateQuestion,
  updateQuestion
);
router.delete(
  '/:id',
  protect,
  requireAnyAdmin,
  validateObjectIdParam('id'),
  deleteQuestion
);

module.exports = router;
