const express = require('express');
const {
  getAllSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  getSubjectWithCategories
} = require('../controllers/subjectController');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const router = express.Router();

// Read routes for subjects and SQL JOIN categories
router.get('/', getAllSubjects);
router.get('/:id/categories', getSubjectWithCategories);

// Admin-only management routes (Module 5 & Part 5)
router.post('/', protect, requireAdmin, createSubject);
router.put('/:id', protect, requireAdmin, updateSubject);
router.delete('/:id', protect, requireAdmin, deleteSubject);

module.exports = router;
