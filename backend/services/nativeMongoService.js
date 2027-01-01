const { MongoClient } = require('mongodb');
const { validateMongoUri, REQUIRED_DB_NAME } = require('../config/mongodb');

/**
 * Native MongoDB Driver Service (Module 8).
 * Demonstrates connecting, inserting, finding, and counting documents directly
 * using MongoClient without duplicating normal Mongoose application CRUD.
 */

/**
 * Opens a direct connection using the official MongoDB Native Driver.
 * @returns {Promise<{ client: MongoClient, db: import('mongodb').Db }>}
 */
const connectNativeClient = async () => {
  const uri = validateMongoUri();
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000
  });

  await client.connect();
  const db = client.db(REQUIRED_DB_NAME);
  return { client, db };
};

/**
 * Uses the native MongoDB driver to run countDocuments() and find()
 * across the three primary QuizCore collections (users, questions, results).
 */
const getNativeCollectionStats = async () => {
  const { client, db } = await connectNativeClient();

  try {
    const primaryCollections = ['users', 'questions', 'results'];
    const stats = {};

    for (const name of primaryCollections) {
      const collection = db.collection(name);
      const count = await collection.countDocuments();
      const sampleDocs = await collection
        .find({}, { projection: { password: 0 } })
        .sort({ createdAt: -1 })
        .limit(2)
        .toArray();

      stats[name] = {
        documentCount: count,
        recentSampleCount: sampleDocs.length
      };
    }

    return {
      driver: 'mongodb-native-driver',
      database: REQUIRED_DB_NAME,
      collections: stats
    };
  } finally {
    await client.close();
  }
};

/**
 * Demonstrates native MongoDB driver connect -> insertOne -> findOne -> countDocuments -> deleteOne
 * inside the existing "questions" collection (rolled back cleanly via deleteOne so no extra
 * collections or orphan documents remain).
 */
const runNativeDriverSmokeTest = async () => {
  const { client, db } = await connectNativeClient();

  try {
    const questionsCol = db.collection('questions');
    const probeDoc = {
      question: 'Native MongoDB Driver diagnostic probe question?',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctAnswer: 0,
      subjectId: 1,
      categoryId: 1,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const insertResult = await questionsCol.insertOne(probeDoc);
    const foundDoc = await questionsCol.findOne({ _id: insertResult.insertedId });
    const totalCount = await questionsCol.countDocuments();
    await questionsCol.deleteOne({ _id: insertResult.insertedId });

    return {
      insertedId: insertResult.insertedId.toString(),
      foundQuestion: foundDoc ? foundDoc.question : null,
      countDuringProbe: totalCount,
      cleanedUp: true
    };
  } finally {
    await client.close();
  }
};

module.exports = {
  connectNativeClient,
  getNativeCollectionStats,
  runNativeDriverSmokeTest
};
