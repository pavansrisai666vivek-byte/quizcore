const dotenv = require('dotenv');

dotenv.config();

const { connectMongoDB, disconnectMongoDB } = require('../config/mongodb');
const { initializeSqlite, closeSqlite, validateSubjectAndCategory } = require('../config/sqlite');
const Question = require('../models/Question');

const SAMPLE_QUESTIONS = [
  {
    question: 'What is Node.js primarily built on for executing JavaScript on the server?',
    options: [
      'Apache Tomcat',
      'Chrome V8 JavaScript Engine',
      'Java Virtual Machine',
      'Python Interpreter'
    ],
    correctAnswer: 1,
    difficulty: 'easy',
    subjectId: 1,
    categoryId: 1
  },
  {
    question: 'Which Express.js method mounts middleware or modular routers on a path prefix?',
    options: ['app.mount()', 'app.use()', 'app.routeOn()', 'app.attach()'],
    correctAnswer: 1,
    difficulty: 'easy',
    subjectId: 1,
    categoryId: 1
  },
  {
    question: 'Which HTTP status code should a REST API return when a new resource is successfully created?',
    options: ['200 OK', '201 Created', '204 No Content', '400 Bad Request'],
    correctAnswer: 1,
    difficulty: 'easy',
    subjectId: 1,
    categoryId: 1
  },
  {
    question: 'Why must parameterized SQL queries be used in SQLite instead of string concatenation?',
    options: [
      'They make column names optional',
      'They prevent SQL injection attacks and safely bind parameters',
      'They automatically encrypt the SQLite file',
      'They bypass foreign key checks'
    ],
    correctAnswer: 1,
    difficulty: 'medium',
    subjectId: 1,
    categoryId: 2
  },
  {
    question: 'Which Mongoose method retrieves a single document by its MongoDB _id?',
    options: ['findOneByKey()', 'findById()', 'getDocument()', 'selectId()'],
    correctAnswer: 1,
    difficulty: 'easy',
    subjectId: 1,
    categoryId: 3
  },
  {
    question: 'What is the main purpose of using bcryptjs before storing user passwords in MongoDB?',
    options: [
      'To compress the password string',
      'To produce a salted cryptographic one-way hash',
      'To store the password inside a JWT token',
      'To validate email syntax'
    ],
    correctAnswer: 1,
    difficulty: 'medium',
    subjectId: 2,
    categoryId: 4
  },
  {
    question: 'Which HTTP status code indicates an authenticated user lacks permission for an admin route?',
    options: ['401 Unauthorized', '403 Forbidden', '404 Not Found', '409 Conflict'],
    correctAnswer: 1,
    difficulty: 'medium',
    subjectId: 2,
    categoryId: 5
  },
  {
    question: 'In Node.js streams, what does pipe() handle automatically between a Readable and Writable stream?',
    options: [
      'SQL schema generation',
      'Backpressure and chunk flow control',
      'JWT signature verification',
      'MongoDB index creation'
    ],
    correctAnswer: 1,
    difficulty: 'hard',
    subjectId: 1,
    categoryId: 1
  }
];

const seedQuestions = async () => {
  try {
    const db = await initializeSqlite();
    const subjectCount = await db.get('SELECT COUNT(*) AS count FROM subjects');
    if (!subjectCount || subjectCount.count === 0) {
      throw new Error(
        'SQLite subjects are empty. Run "npm run seed:subjects" before seeding questions.'
      );
    }

    await connectMongoDB();

    let inserted = 0;
    for (const q of SAMPLE_QUESTIONS) {
      const validTaxonomy = await validateSubjectAndCategory(q.subjectId, q.categoryId);
      if (!validTaxonomy) {
        console.warn(`[Seed] Skipping question due to missing SQLite taxonomy: ${q.question}`);
        continue;
      }

      const exists = await Question.findOne({ question: q.question });
      if (!exists) {
        await Question.create(q);
        inserted += 1;
      } else {
        await Question.updateOne(
          { _id: exists._id },
          { $set: { difficulty: q.difficulty, isActive: true } }
        );
      }
    }

    console.log(`[Seed] Seeded ${inserted} new sample questions into MongoDB.`);
  } catch (err) {
    console.error('[Seed] Failed to seed questions:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectMongoDB();
    await closeSqlite();
  }
};

seedQuestions();
