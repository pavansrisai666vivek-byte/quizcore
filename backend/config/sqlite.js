const os = require('os');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

const DB_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'quizcore-db')
  : path.join(__dirname, '..', 'database');
const DB_PATH = path.join(DB_DIR, 'quizcore.sqlite');

let dbInstance = null;

const getSqliteDb = async () => {
  if (dbInstance) {
    return dbInstance;
  }

  await fs.promises.mkdir(DB_DIR, { recursive: true });

  dbInstance = await open({
    filename: DB_PATH,
    driver: sqlite3.Database
  });

  await dbInstance.exec('PRAGMA foreign_keys = ON;');

  return dbInstance;
};

const initializeSqlite = async () => {
  const db = await getSqliteDb();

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

  // Safe migration for existing SQLite files missing subjects.code
  const subjectCols = await db.all('PRAGMA table_info(subjects)');
  if (!subjectCols.some((col) => col.name === 'code')) {
    await db.exec("ALTER TABLE subjects ADD COLUMN code TEXT NOT NULL DEFAULT ''");
  }

  // Safe migration for existing SQLite files missing quiz_configs.marks_per_question
  const quizCols = await db.all('PRAGMA table_info(quiz_configs)');
  if (!quizCols.some((col) => col.name === 'marks_per_question')) {
    await db.exec('ALTER TABLE quiz_configs ADD COLUMN marks_per_question REAL NOT NULL DEFAULT 1');
  }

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
  checkSqliteHealth,
  validateSubjectAndCategory,
  getSubjectMap,
  closeSqlite
};
