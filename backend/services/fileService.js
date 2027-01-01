const fs = require('fs');
const os = require('os');
const path = require('path');
const { AppError } = require('../utils/responseHandler');
const { validateQuestionPayload } = require('../utils/validators');
const { validateSubjectAndCategory } = require('../config/sqlite');

const EXPORTS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-exports')
  : path.join(__dirname, '..', 'exports');
const UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-uploads')
  : path.join(__dirname, '..', 'uploads');
const LOGS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-logs')
  : path.join(__dirname, '..', 'logs');

/**
 * Ensures a directory exists asynchronously.
 */
const ensureDir = async (dirPath) => {
  await fs.promises.mkdir(dirPath, { recursive: true });
};

/**
 * Prevents path traversal by resolving only the basename inside a safe root directory.
 */
const resolveSafePath = (rootDir, fileName) => {
  if (!fileName || typeof fileName !== 'string') {
    throw new AppError('A valid filename is required.', 400);
  }
  const safeName = path.basename(fileName.trim());
  if (!safeName || safeName !== fileName.trim()) {
    throw new AppError('Invalid filename: directory traversal is not allowed.', 400);
  }
  return path.join(rootDir, safeName);
};

/**
 * Exports questions array into a JSON file inside backend/exports/ using async/await and Buffer.
 */
const exportQuestionsToJson = async (questions, customName = null) => {
  await ensureDir(EXPORTS_DIR);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = customName
    ? `${path.basename(customName, '.json')}.json`
    : `questions-export-${timestamp}.json`;
  const filePath = resolveSafePath(EXPORTS_DIR, fileName);

  const jsonPayload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: questions.length,
      questions
    },
    null,
    2
  );

  // Module 6: Buffer management
  const buffer = Buffer.from(jsonPayload, 'utf8');
  await fs.promises.writeFile(filePath, buffer);

  return {
    fileName,
    byteSize: Buffer.byteLength(buffer),
    count: questions.length
  };
};

/**
 * Lists exported files inside backend/exports/.
 */
const listExportFiles = async () => {
  await ensureDir(EXPORTS_DIR);
  const entries = await fs.promises.readdir(EXPORTS_DIR, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.isFile() && entry.name !== '.gitkeep') {
      const fullPath = path.join(EXPORTS_DIR, entry.name);
      const stats = await fs.promises.stat(fullPath);
      files.push({
        fileName: entry.name,
        sizeBytes: stats.size,
        updatedAt: stats.mtime
      });
    }
  }

  return files;
};

/**
 * Reads an exported JSON file asynchronously and parses it safely.
 */
const readExportedJsonFile = async (fileName) => {
  const filePath = resolveSafePath(EXPORTS_DIR, fileName);
  try {
    const buffer = await fs.promises.readFile(filePath);
    const parsed = JSON.parse(buffer.toString('utf8'));
    return {
      fileName,
      byteSize: buffer.length,
      content: parsed
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new AppError(`Export file "${fileName}" was not found.`, 404);
    }
    if (err instanceof SyntaxError) {
      throw new AppError(`Export file "${fileName}" contains invalid JSON.`, 400);
    }
    throw err;
  }
};

/**
 * Renames an exported file inside backend/exports/ using fs.promises.rename.
 */
const renameExportFile = async (oldName, newName) => {
  const oldPath = resolveSafePath(EXPORTS_DIR, oldName);
  const newPath = resolveSafePath(EXPORTS_DIR, newName);

  try {
    await fs.promises.access(oldPath, fs.constants.F_OK);
    await fs.promises.rename(oldPath, newPath);
    return { oldName, newName: path.basename(newPath) };
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new AppError(`Source file "${oldName}" does not exist.`, 404);
    }
    throw err;
  }
};

/**
 * Deletes an exported file inside backend/exports/ using fs.promises.unlink.
 */
const deleteExportFile = async (fileName) => {
  const filePath = resolveSafePath(EXPORTS_DIR, fileName);
  try {
    await fs.promises.unlink(filePath);
    return { deletedFile: fileName };
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new AppError(`File "${fileName}" does not exist.`, 404);
    }
    throw err;
  }
};

/**
 * Reads and validates questions from an uploaded JSON file before MongoDB insertion.
 */
const parseAndValidateQuestionsJsonFile = async (filePath) => {
  let rawBuffer;
  try {
    rawBuffer = await fs.promises.readFile(filePath);
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new AppError('Uploaded JSON file could not be found.', 404);
    }
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawBuffer.toString('utf8'));
  } catch (err) {
    throw new AppError('Invalid JSON syntax in uploaded file.', 400);
  }

  const rawList = Array.isArray(parsed) ? parsed : parsed.questions;
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new AppError(
      'JSON file must contain a non-empty array of questions (or a "questions" array).',
      400
    );
  }

  const validQuestions = [];
  const invalidEntries = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i];
    const check = validateQuestionPayload(item, { partial: false });
    if (!check.valid) {
      invalidEntries.push({ index: i, errors: check.errors });
      continue;
    }

    const taxonomy = await validateSubjectAndCategory(
      check.sanitized.subjectId,
      check.sanitized.categoryId
    );
    if (!taxonomy) {
      invalidEntries.push({
        index: i,
        errors: [
          `Invalid subjectId (${check.sanitized.subjectId}) or categoryId (${check.sanitized.categoryId}) in SQLite.`
        ]
      });
      continue;
    }

    validQuestions.push(check.sanitized);
  }

  return {
    byteSize: rawBuffer.length,
    totalCount: rawList.length,
    validQuestions,
    invalidEntries
  };
};

/**
 * Reads recent lines from application activity.log or error.log asynchronously.
 */
const readActivityLogs = async (type = 'activity', tailLines = 50) => {
  const fileName = type === 'error' ? 'error.log' : 'activity.log';
  const logPath = path.join(LOGS_DIR, fileName);

  try {
    const content = await fs.promises.readFile(logPath, 'utf8');
    const lines = content.split(/\r?\n/).filter(Boolean);
    return {
      fileName,
      totalLines: lines.length,
      lines: lines.slice(-Math.min(Math.max(1, Number(tailLines) || 50), 200))
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { fileName, totalLines: 0, lines: [] };
    }
    throw err;
  }
};

/**
 * Module 6 Educational Demonstration:
 * 1) Callback-based fs operation (wrapped in a Promise only so callers can await the demo result)
 * 2) Promise-based (.then/.catch) fs operation
 * 3) Async/await fs operation + Buffer inspection
 * 4) Separate small synchronous demo (NEVER used in normal request handlers)
 */
const runCallbackDemo = (demoFilePath, text) =>
  new Promise((resolve, reject) => {
    fs.writeFile(demoFilePath, text, 'utf8', (writeErr) => {
      if (writeErr) return reject(writeErr);
      fs.appendFile(demoFilePath, '\nAppended via callback.', 'utf8', (appendErr) => {
        if (appendErr) return reject(appendErr);
        fs.readFile(demoFilePath, (readErr, bufferData) => {
          if (readErr) return reject(readErr);
          return resolve({
            mode: 'callback',
            byteLength: Buffer.byteLength(bufferData),
            preview: bufferData.toString('utf8')
          });
        });
      });
    });
  });

const runPromiseChainDemo = (demoFilePath) => {
  const renamedPath = `${demoFilePath}.renamed`;
  return fs.promises
    .readFile(demoFilePath)
    .then((buf) => ({
      utf8: buf.toString('utf8'),
      base64Snippet: buf.subarray(0, 16).toString('base64')
    }))
    .then((info) =>
      fs.promises.rename(demoFilePath, renamedPath).then(() => ({
        mode: 'promise-chain',
        renamedTo: path.basename(renamedPath),
        ...info
      }))
    )
    .then((result) =>
      fs.promises.unlink(renamedPath).then(() => ({
        ...result,
        deletedAfterDemo: true
      }))
    );
};

const runSyncVsAsyncDemo = async () => {
  await ensureDir(EXPORTS_DIR);
  const syncPath = path.join(EXPORTS_DIR, 'sync-demo-temp.txt');
  const asyncPath = path.join(EXPORTS_DIR, 'async-demo-temp.txt');
  const timeline = [];

  // Small synchronous demonstration (Module 6 syllabus requirement — isolated to this demo)
  timeline.push('1. Before writeFileSync (blocks thread briefly)');
  fs.writeFileSync(syncPath, Buffer.from('Sync demo content', 'utf8'));
  const syncRead = fs.readFileSync(syncPath, 'utf8');
  fs.unlinkSync(syncPath);
  timeline.push('2. After sync create/read/delete finished');

  // Asynchronous callback + promise + async/await demonstration (non-blocking)
  const callbackResult = await runCallbackDemo(asyncPath, 'Async callback initial line');
  const promiseResult = await runPromiseChainDemo(asyncPath);
  timeline.push('3. After async callback + promise chain (create, append, read, rename, delete)');

  return {
    timeline,
    syncSampleRead: syncRead,
    callbackResult,
    promiseResult
  };
};

module.exports = {
  EXPORTS_DIR,
  UPLOADS_DIR,
  LOGS_DIR,
  exportQuestionsToJson,
  listExportFiles,
  readExportedJsonFile,
  renameExportFile,
  deleteExportFile,
  parseAndValidateQuestionsJsonFile,
  readActivityLogs,
  runSyncVsAsyncDemo
};
