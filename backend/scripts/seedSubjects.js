const { initializeSqlite, closeSqlite } = require('../config/sqlite');

const SEED_DATA = [
  {
    name: 'Backend Development',
    description: 'Node.js, Express.js, REST APIs, Databases, File Systems and Streams',
    categories: [
      { name: 'Node.js & Express', description: 'Event loop, HTTP servers, Express routing' },
      { name: 'SQLite & SQL', description: 'Relational tables, keys, joins and parameterized queries' },
      { name: 'MongoDB & Mongoose', description: 'NoSQL schemas, CRUD, indexing and aggregation' }
    ]
  },
  {
    name: 'Web Security',
    description: 'Authentication, JWT, hashing, RBAC and input validation',
    categories: [
      { name: 'Authentication & JWT', description: 'bcrypt hashing, JSON Web Tokens and sessions' },
      { name: 'API Security', description: 'CORS, Helmet, injection prevention and RBAC' }
    ]
  }
];

const seedSubjects = async () => {
  try {
    const db = await initializeSqlite();

    for (const subject of SEED_DATA) {
      await db.run(
        'INSERT OR IGNORE INTO subjects (name, description) VALUES (?, ?)',
        [subject.name, subject.description]
      );

      const subjectRow = await db.get(
        'SELECT id FROM subjects WHERE name = ?',
        [subject.name]
      );

      for (const category of subject.categories) {
        await db.run(
          'INSERT OR IGNORE INTO categories (subject_id, name, description) VALUES (?, ?, ?)',
          [subjectRow.id, category.name, category.description]
        );
      }
    }

    // Seed default timed quiz configurations if none exist
    const existingConfigs = await db.get('SELECT COUNT(*) AS count FROM quiz_configs');
    if (!existingConfigs || existingConfigs.count === 0) {
      await db.run(
        `INSERT INTO quiz_configs (title, subject_id, category_id, difficulty, duration_minutes, question_limit, pass_percentage, is_random, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['Backend Fundamentals Quick Assessment', 1, null, 'all', 10, 8, 40, 1, 1]
      );
      await db.run(
        `INSERT INTO quiz_configs (title, subject_id, category_id, difficulty, duration_minutes, question_limit, pass_percentage, is_random, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['Web Security & Auth Challenge', 2, null, 'all', 5, 5, 50, 1, 1]
      );
    }

    console.log('[Seed] SQLite subjects, categories, and quiz configs seeded successfully.');
  } catch (err) {
    console.error('[Seed] Failed to seed SQLite data:', err.message);
    process.exitCode = 1;
  } finally {
    await closeSqlite();
  }
};

seedSubjects();
