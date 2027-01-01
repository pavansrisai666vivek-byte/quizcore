const express = require('express');
const os = require('os');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const {
  getSubjectAdminDashboard,
  importCsvQuestionsScoped,
  exportCsvQuestionsScoped,
  downloadCsvTemplateScoped,
  getScopedResults,
  modifyAndRepublishMarks
} = require('../controllers/subjectAdminController');
const { protect } = require('../middleware/authMiddleware');
const { requireAnyAdmin } = require('../middleware/roleMiddleware');

const uploadsDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-uploads')
  : path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  dest: uploadsDir,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5 MB max CSV size
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.csv' && !file.mimetype.includes('csv') && file.mimetype !== 'text/plain') {
      return cb(new Error('Only .csv files are allowed for question import.'));
    }
    return cb(null, true);
  }
});

const router = express.Router();

// Accessible to Subject Admins (strictly scoped to assignedSubjects) and Main Admin
router.use(protect, requireAnyAdmin);

router.get('/dashboard', getSubjectAdminDashboard);
router.post('/csv/import-questions', upload.single('file'), importCsvQuestionsScoped);
router.get('/csv/export-questions', exportCsvQuestionsScoped);
router.get('/csv/template', downloadCsvTemplateScoped);
router.get('/results', getScopedResults);
router.patch('/results/:id/marks', modifyAndRepublishMarks);

module.exports = router;
