const os = require('os');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const mongoose = require('mongoose');

const DB_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-db')
  : path.join(__dirname, '..', 'database');
const DB_PATH = path.join(DB_DIR, 'quizcore.sqlite');

const SNAPSHOT_COLLECTION = 'sqlite_snapshots';
const SNAPSHOT_DOC_ID = 'quizcore-sqlite-snapshot';

let dbInstance = null;
let cloudSyncEnabled = false;
let restoredFromCloud = false;

/**
 * Persists the current SQLite file to MongoDB Atlas so Vercel serverless
 * instances and localhost share the exact same subjects, topics, quizzes,
 * syllabi, and anti-cheating violation logs permanently.
 */
const syncSqliteToCloud = async () => {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return;
    }
    const buf = await fs.promises.readFile(DB_PATH);
    await mongoose.connection.db.collection(SNAPSHOT_COLLECTION).updateOne(
      { _id: SNAPSHOT_DOC_ID },
      {
        $set: {
          data: buf,
          sizeBytes: buf.length,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
  } catch (err) {
    console.warn('[SQLite Sync] Cloud backup warning:', err.message);
  }
};

/**
 * Restores the SQLite file from MongoDB Atlas (used on Vercel cold starts
 * where /tmp is empty, or if local quizcore.sqlite does not exist).
 */
const restoreSqliteFromCloud = async ({ force = false } = {}) => {
  if (restoredFromCloud && !force) return false;

  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return false;
    }

    const shouldRestore = force || Boolean(process.env.VERCEL) || !fs.existsSync(DB_PATH);
    if (!shouldRestore) {
      restoredFromCloud = true;
      return false;
    }

    const doc = await mongoose.connection.db
      .collection(SNAPSHOT_COLLECTION)
      .findOne({ _id: SNAPSHOT_DOC_ID });

    if (doc && doc.data) {
      if (dbInstance) {
        await dbInstance.close().catch(() => {});
        dbInstance = null;
      }
      await fs.promises.mkdir(DB_DIR, { recursive: true });
      const rawBuf = Buffer.isBuffer(doc.data)
        ? doc.data
        : doc.data.buffer
          ? Buffer.from(doc.data.buffer)
          : Buffer.from(doc.data);
      await fs.promises.writeFile(DB_PATH, rawBuf);
      restoredFromCloud = true;
      console.log(`[SQLite Sync] Restored ${rawBuf.length} bytes from MongoDB Atlas.`);
      return true;
    }

    restoredFromCloud = true;
    return false;
  } catch (err) {
    console.warn('[SQLite Sync] Cloud restore warning:', err.message);
    return false;
  }
};

const getSqliteDb = async () => {
  if (dbInstance) {
    return dbInstance;
  }

  // On Vercel cold start, restore cloud snapshot BEFORE opening SQLite
  if (process.env.VERCEL && !restoredFromCloud && mongoose.connection.readyState === 1) {
    await restoreSqliteFromCloud();
  }

  await fs.promises.mkdir(DB_DIR, { recursive: true });

  const db = await open({
    filename: DB_PATH,
    driver: sqlite3.Database
  });

  await db.exec('PRAGMA foreign_keys = ON;');

  // Automatically sync every SQLite write (INSERT/UPDATE/DELETE) to MongoDB Atlas
  const originalRun = db.run.bind(db);
  db.run = async (...args) => {
    const result = await originalRun(...args);
    const sql = typeof args[0] === 'string' ? args[0].trim().toUpperCase() : '';
    if (
      cloudSyncEnabled &&
      (sql.startsWith('INSERT') || sql.startsWith('UPDATE') || sql.startsWith('DELETE'))
    ) {
      await syncSqliteToCloud();
    }
    return result;
  };

  dbInstance = db;
  return dbInstance;
};

const initializeSqlite = async () => {
  const db = await getSqliteDb();
  cloudSyncEnabled = false;

  await db.exec(`
    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
      UNIQUE (subject_id, name)
    );

    CREATE TABLE IF NOT EXISTS quiz_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subject_id INTEGER NULL,
      category_id INTEGER NULL,
      difficulty TEXT NOT NULL DEFAULT 'all',
      duration_minutes INTEGER NOT NULL DEFAULT 10,
      question_limit INTEGER NOT NULL DEFAULT 10,
      marks_per_question REAL NOT NULL DEFAULT 1,
      pass_percentage INTEGER NOT NULL DEFAULT 40,
      is_random INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      question_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS syllabi (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_violations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_session_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      subject_id INTEGER NULL,
      quiz_config_id INTEGER NULL,
      reason TEXT NOT NULL,
      warning_number INTEGER NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const subjectCols = await db.all('PRAGMA table_info(subjects)');
  if (!subjectCols.some((col) => col.name === 'code')) {
    await db.exec("ALTER TABLE subjects ADD COLUMN code TEXT NOT NULL DEFAULT ''");
  }

  const quizCols = await db.all('PRAGMA table_info(quiz_configs)');
  if (!quizCols.some((col) => col.name === 'marks_per_question')) {
    await db.exec('ALTER TABLE quiz_configs ADD COLUMN marks_per_question REAL NOT NULL DEFAULT 1');
  }

  cloudSyncEnabled = true;
  return db;
};

const checkSqliteHealth = async () => {
  const db = await getSqliteDb();
  const row = await db.get('SELECT 1 AS ok');
  return Boolean(row && row.ok === 1);
};

const validateSubjectAndCategory = async (subjectId, categoryId) => {
  const db = await initializeSqlite();
  const row = await db.get(
    `SELECT s.id AS subjectId, s.name AS subjectName,
            c.id AS categoryId, c.name AS categoryName
     FROM subjects s
     INNER JOIN categories c ON c.subject_id = s.id
     WHERE s.id = ? AND c.id = ?`,
    [Number(subjectId), Number(categoryId)]
  );
  return row || null;
};

const getSubjectMap = async () => {
  const db = await initializeSqlite();
  const rows = await db.all('SELECT id, name FROM subjects ORDER BY id ASC');
  return new Map(rows.map((r) => [r.id, r.name]));
};

const closeSqlite = async () => {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
  }
};

module.exports = {
  DB_PATH,
  getSqliteDb,
  initializeSqlite,
  syncSqliteToCloud,
  restoreSqliteFromCloud,
  checkSqliteHealth,
  validateSubjectAndCategory,
  getSubjectMap,
  closeSqlite
};
