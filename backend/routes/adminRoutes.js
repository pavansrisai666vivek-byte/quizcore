const express = require('express');
const os = require('os');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const {
  getRegisteredStudents,
  getAllResultsAdmin,
  getAdminAnalytics,
  getSystemMonitoring,
  getAuditLogs,
  getNativeStats,
  runNativeSmokeTest,
  exportQuestionsJson,
  listExportFiles,
  readExportFile,
  renameExportFile,
  deleteExportFile,
  importQuestionsJson,
  getLogs,
  getSyncVsAsyncDemo,
  getStreamsDemo,
  importQuestionsCsv,
  exportQuestionsCsv,
  exportResultsCsv
} = require('../controllers/adminController');
const {
  listSubjectAdmins,
  createSubjectAdmin,
  updateSubjectAdmin,
  toggleSubjectAdminStatus,
  deleteSubjectAdmin
} = require('../controllers/subjectAdminController');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const uploadsDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-uploads')
  : path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  dest: uploadsDir,
  limits: {
    fileSize: 5 * 1024 * 1024
  }
});

const router = express.Router();

router.use(protect, requireAdmin);

// Analytics, Monitoring & Audit Logs
router.get('/analytics', getAdminAnalytics);
router.get('/monitoring', getSystemMonitoring);
router.get('/audit-logs', getAuditLogs);

// User & Result management
router.get('/students', getRegisteredStudents);
router.get('/results', getAllResultsAdmin);

// Main Admin control over Subject Admins (grant/revoke, assign subjects)
router.get('/subject-admins', listSubjectAdmins);
router.post('/subject-admins', createSubjectAdmin);
router.put('/subject-admins/:id', updateSubjectAdmin);
router.patch('/subject-admins/:id/toggle', toggleSubjectAdminStatus);
router.delete('/subject-admins/:id', deleteSubjectAdmin);

// Native MongoDB Driver diagnostics (Module 8)
router.get('/native-stats', getNativeStats);
router.post('/native-smoke-test', runNativeSmokeTest);

// File Handling (Module 6)
router.post('/files/export-questions', exportQuestionsJson);
router.get('/files/exports', listExportFiles);
router.get('/files/exports/:fileName', readExportFile);
router.patch('/files/exports/:fileName', renameExportFile);
router.delete('/files/exports/:fileName', deleteExportFile);
router.post('/files/import-questions', upload.single('file'), importQuestionsJson);
router.get('/logs', getLogs);
router.get('/demos/file-sync-async', getSyncVsAsyncDemo);

// Streams & CSV Import/Export (Module 7)
router.get('/demos/streams', getStreamsDemo);
router.post('/csv/import-questions', upload.single('file'), importQuestionsCsv);
router.get('/csv/export-questions', exportQuestionsCsv);
router.get('/csv/export-results', exportResultsCsv);

module.exports = router;
