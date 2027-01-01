const express = require('express');
const {
  getMyResults,
  getMyAnalytics,
  getAssessmentsOverview,
  getGradebook,
  getResultById
} = require('../controllers/resultController');
const { protect } = require('../middleware/authMiddleware');
const { validateObjectIdParam } = require('../middleware/validationMiddleware');

const router = express.Router();

router.get('/my', protect, getMyResults);
router.get('/my/analytics', protect, getMyAnalytics);
router.get('/assessments', protect, getAssessmentsOverview);
router.get('/gradebook', protect, getGradebook);
router.get('/:id', protect, validateObjectIdParam('id'), getResultById);

module.exports = router;