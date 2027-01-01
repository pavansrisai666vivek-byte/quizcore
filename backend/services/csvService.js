const fs = require('fs');
const os = require('os');
const path = require('path');
const { Transform } = require('stream');
const Question = require('../models/Question');
const Result = require('../models/Result');
const { validateQuestionPayload } = require('../utils/validators');
const { validateSubjectAndCategory } = require('../config/sqlite');
const { AppError } = require('../utils/responseHandler');
const {
  pipelineAsync,
  LineSplitterTransform,
  BatchCollectorWritable
} = require('./streamService');

const EXPORTS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-exports')
  : path.join(__dirname, '..', 'exports');

const parseCsvLine = (line) => {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Unterminated quoted value in CSV row.');
  }

  fields.push(current.trim());
  return fields;
};

const escapeCsvCell = (value) => {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Streams a CSV file from disk through LineSplitterTransform -> QuestionValidatorTransform
 * -> BatchCollectorWritable into MongoDB (Module 7).
 * Supports optional difficulty (easy|medium|hard), subjectId, categoryId, isActive columns.
 */
/**
 * Normalizes correctAnswer from common teacher/Excel/AI CSV formats:
 * - 0, 1, 2, 3 (standard 0-based index)
 * - 4 (clamped to index 3 if 1-based sheet was used)
 * - A, B, C, D or optionA..optionD (case-insensitive)
 * - Exact text match against one of the 4 option values
 */
const normalizeCorrectAnswer = (rawValue, options = []) => {
  if (rawValue === undefined || rawValue === null) return NaN;
  const trimmed = String(rawValue).trim();
  if (trimmed === '') return NaN;

  // Numeric index (0..3 or 4)
  if (/^-?\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (num >= 0 && num <= 3) return num;
    if (num === 4) return 3;
    return num;
  }

  const lower = trimmed.toLowerCase().replace(/\s+/g, '');
  const letterMap = {
    a: 0,
    optiona: 0,
    opta: 0,
    b: 1,
    optionb: 1,
    optb: 1,
    c: 2,
    optionc: 2,
    optc: 2,
    d: 3,
    optiond: 3,
    optd: 3
  };
  if (lower in letterMap) {
    return letterMap[lower];
  }

  // Fallback: match against the actual option text
  const lowerTrimmed = trimmed.toLowerCase();
  const matchIdx = options.findIndex(
    (opt) => typeof opt === 'string' && opt.trim().toLowerCase() === lowerTrimmed
  );
  if (matchIdx !== -1) return matchIdx;

  return NaN;
};

/**
 * Normalizes difficulty aliases (easy/medium/hard).
 */
const normalizeDifficulty = (rawValue, fallback = 'medium') => {
  if (!rawValue) return fallback;
  const d = String(rawValue).trim().toLowerCase();
  if (d === 'easy' || d === 'medium' || d === 'hard') return d;
  if (d === 'beginner' || d === 'low' || d === 'simple') return 'easy';
  if (d === 'moderate' || d === 'intermediate' || d === 'med' || d === 'normal') return 'medium';
  if (d === 'difficult' || d === 'advanced' || d === 'high' || d === 'tough') return 'hard';
  return fallback;
};

const normalizeHeaderName = (h) =>
  String(h || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');

const importQuestionsFromCsvStream = async (
  csvFilePath,
  {
    defaultSubjectId = 1,
    defaultCategoryId = 1,
    defaultDifficulty = 'medium',
    allowedSubjectIds = null
  } = {}
) => {
  const allowedSet =
    Array.isArray(allowedSubjectIds) && allowedSubjectIds.length > 0
      ? new Set(allowedSubjectIds.map(Number))
      : Array.isArray(allowedSubjectIds)
        ? new Set()
        : null;

  try {
    await fs.promises.access(csvFilePath, fs.constants.R_OK);
  } catch (err) {
    throw new AppError('CSV file could not be accessed for streaming.', 404);
  }

  let headers = null;
  let totalRows = 0;
  let importedCount = 0;
  const failedRows = [];

  const validatorTransform = new Transform({
    objectMode: true,
    async transform(lineObj, encoding, callback) {
      try {
        const fields = parseCsvLine(lineObj.raw);

        if (!headers) {
          headers = fields.map(normalizeHeaderName);
          const hasQuestion = headers.some((h) => h === 'question' || h === 'q' || h === 'questiontext');
          const hasA = headers.some((h) => h === 'optiona' || h === 'a' || h === 'option1');
          const hasB = headers.some((h) => h === 'optionb' || h === 'b' || h === 'option2');
          const hasC = headers.some((h) => h === 'optionc' || h === 'c' || h === 'option3');
          const hasD = headers.some((h) => h === 'optiond' || h === 'd' || h === 'option4');
          const hasAns = headers.some((h) =>
            ['correctanswer', 'answer', 'ans', 'correct', 'correctoption'].includes(h)
          );

          const missing = [];
          if (!hasQuestion) missing.push('question');
          if (!hasA) missing.push('optionA');
          if (!hasB) missing.push('optionB');
          if (!hasC) missing.push('optionC');
          if (!hasD) missing.push('optionD');
          if (!hasAns) missing.push('correctAnswer');

          if (missing.length > 0) {
            return callback(
              new AppError(
                `Invalid CSV header. Missing columns: ${missing.join(', ')}`,
                400
              )
            );
          }
          return callback();
        }

        totalRows += 1;

        const rowMap = {};
        headers.forEach((headerName, idx) => {
          rowMap[headerName] = fields[idx] !== undefined ? fields[idx] : '';
        });

        const questionText = rowMap.question || rowMap.questiontext || rowMap.q || '';
        const options = [
          rowMap.optiona || rowMap.option1 || rowMap.a || '',
          rowMap.optionb || rowMap.option2 || rowMap.b || '',
          rowMap.optionc || rowMap.option3 || rowMap.c || '',
          rowMap.optiond || rowMap.option4 || rowMap.d || ''
        ];
        const rawAnswer =
          rowMap.correctanswer ?? rowMap.correctoption ?? rowMap.answer ?? rowMap.ans ?? rowMap.correct ?? '';

        const payload = {
          question: questionText,
          options,
          correctAnswer: normalizeCorrectAnswer(rawAnswer, options),
          difficulty: normalizeDifficulty(rowMap.difficulty, defaultDifficulty),
          isActive:
            rowMap.isactive !== undefined && rowMap.isactive !== ''
              ? String(rowMap.isactive).toLowerCase() !== 'false'
              : true,
          subjectId:
            rowMap.subjectid !== undefined && rowMap.subjectid !== ''
              ? Number(rowMap.subjectid)
              : Number(defaultSubjectId),
          categoryId:
            rowMap.categoryid !== undefined && rowMap.categoryid !== ''
              ? Number(rowMap.categoryid)
              : Number(defaultCategoryId)
        };

        const validation = validateQuestionPayload(payload, { partial: false });
        if (!validation.valid) {
          failedRows.push({
            lineNumber: lineObj.lineNumber,
            errors: validation.errors
          });
          return callback();
        }

        // Enforce strict subject isolation for Subject Admins
        if (allowedSet !== null && !allowedSet.has(Number(validation.sanitized.subjectId))) {
          failedRows.push({
            lineNumber: lineObj.lineNumber,
            errors: [
              `Access denied for subjectId (${validation.sanitized.subjectId}): you can only import questions for your assigned subject(s).`
            ]
          });
          return callback();
        }

        const taxonomy = await validateSubjectAndCategory(
          validation.sanitized.subjectId,
          validation.sanitized.categoryId
        );
        if (!taxonomy) {
          failedRows.push({
            lineNumber: lineObj.lineNumber,
            errors: [
              `SQLite subjectId (${validation.sanitized.subjectId}) and categoryId (${validation.sanitized.categoryId}) mismatch.`
            ]
          });
          return callback();
        }

        this.push(validation.sanitized);
        return callback();
      } catch (err) {
        failedRows.push({
          lineNumber: lineObj.lineNumber,
          errors: [err.message]
        });
        return callback();
      }
    }
  });

  const mongoWriter = new BatchCollectorWritable(
    async (batch) => {
      const inserted = await Question.insertMany(batch, { ordered: true });
      importedCount += inserted.length;
    },
    { batchSize: 20, highWaterMark: 16 }
  );

  const readStream = fs.createReadStream(csvFilePath, { highWaterMark: 16 * 1024 });
  const lineSplitter = new LineSplitterTransform();

  await pipelineAsync(readStream, lineSplitter, validatorTransform, mongoWriter);

  return {
    totalRows,
    importedCount,
    failedCount: failedRows.length,
    failedRows
  };
};

/**
 * Streams MongoDB quiz questions through a CSV Transform directly to an HTTP/file Writable stream.
 */
const streamQuestionsToCsv = async (writableOutputStream, filter = {}) => {
  let headerWritten = false;
  let exportedCount = 0;

  const cursor = Question.find(filter).sort({ createdAt: -1 }).lean().cursor();

  const csvTransform = new Transform({
    objectMode: true,
    transform(doc, encoding, callback) {
      try {
        if (!headerWritten) {
          this.push(
            'question,optionA,optionB,optionC,optionD,correctAnswer,difficulty,subjectId,categoryId,isActive\n'
          );
          headerWritten = true;
        }

        const opts = Array.isArray(doc.options) ? doc.options : ['', '', '', ''];
        const row = [
          escapeCsvCell(doc.question),
          escapeCsvCell(opts[0]),
          escapeCsvCell(opts[1]),
          escapeCsvCell(opts[2]),
          escapeCsvCell(opts[3]),
          escapeCsvCell(doc.correctAnswer),
          escapeCsvCell(doc.difficulty || 'medium'),
          escapeCsvCell(doc.subjectId),
          escapeCsvCell(doc.categoryId),
          escapeCsvCell(doc.isActive !== false)
        ].join(',');

        exportedCount += 1;
        callback(null, `${row}\n`);
      } catch (err) {
        callback(err);
      }
    },
    flush(callback) {
      if (!headerWritten) {
        this.push(
          'question,optionA,optionB,optionC,optionD,correctAnswer,difficulty,subjectId,categoryId,isActive\n'
        );
      }
      callback();
    }
  });

  await pipelineAsync(cursor, csvTransform, writableOutputStream);
  return { exportedCount };
};

/**
 * Streams quiz results from MongoDB using Mongoose .cursor() through a Transform stream.
 */
const streamResultsToCsv = async (writableOutputStream, filter = {}) => {
  let headerWritten = false;
  let exportedCount = 0;

  const cursor = Result.find(filter)
    .populate('userId', 'name email')
    .sort({ date: -1 })
    .lean()
    .cursor();

  const csvTransform = new Transform({
    objectMode: true,
    transform(doc, encoding, callback) {
      try {
        if (!headerWritten) {
          this.push(
            'resultId,studentName,studentEmail,quizTitle,score,total,percentage,passed,timeTakenSeconds,date\n'
          );
          headerWritten = true;
        }

        const studentName = doc.userId ? doc.userId.name : 'Unknown';
        const studentEmail = doc.userId ? doc.userId.email : 'Unknown';
        const isoDate = doc.date ? new Date(doc.date).toISOString() : '';

        const row = [
          escapeCsvCell(doc._id),
          escapeCsvCell(studentName),
          escapeCsvCell(studentEmail),
          escapeCsvCell(doc.quizTitle || 'Practice Quiz'),
          escapeCsvCell(doc.score),
          escapeCsvCell(doc.total),
          escapeCsvCell(doc.percentage),
          escapeCsvCell(Boolean(doc.passed)),
          escapeCsvCell(doc.timeTakenSeconds ?? ''),
          escapeCsvCell(isoDate)
        ].join(',');

        exportedCount += 1;
        callback(null, `${row}\n`);
      } catch (err) {
        callback(err);
      }
    },
    flush(callback) {
      if (!headerWritten) {
        this.push(
          'resultId,studentName,studentEmail,quizTitle,score,total,percentage,passed,timeTakenSeconds,date\n'
        );
      }
      callback();
    }
  });

  await pipelineAsync(cursor, csvTransform, writableOutputStream);
  return { exportedCount };
};

const exportResultsCsvToFile = async (filter = {}) => {
  await fs.promises.mkdir(EXPORTS_DIR, { recursive: true });
  const fileName = `results-export-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
  const filePath = path.join(EXPORTS_DIR, fileName);
  const fileWriteStream = fs.createWriteStream(filePath, { encoding: 'utf8' });
  const { exportedCount } = await streamResultsToCsv(fileWriteStream, filter);
  return { fileName, filePath, exportedCount };
};

module.exports = {
  parseCsvLine,
  escapeCsvCell,
  importQuestionsFromCsvStream,
  streamQuestionsToCsv,
  streamResultsToCsv,
  exportResultsCsvToFile
};
