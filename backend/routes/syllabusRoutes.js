const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const {
  SYLLABUS_DIR,
  listSyllabi,
  uploadSyllabus,
  downloadSyllabus,
  deleteSyllabus
} = require('../controllers/syllabusController');
const { protect } = require('../middleware/authMiddleware');
const { requireAnyAdmin } = require('../middleware/roleMiddleware');

fs.mkdirSync(SYLLABUS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, SYLLABUS_DIR),
  filename: (req, file, cb) => {
    const safeExt = path.extname(file.originalname || '.pdf').toLowerCase() || '.pdf';
    cb(null, `syllabus-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.pdf' && file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF files are allowed for syllabus upload.'));
    }
    return cb(null, true);
  }
});

const router = express.Router();

router.use(protect);

router.get('/', listSyllabi);
router.get('/:id/download', downloadSyllabus);
router.post('/', requireAnyAdmin, upload.single('file'), uploadSyllabus);
router.delete('/:id', requireAnyAdmin, deleteSyllabus);

module.exports = router;
