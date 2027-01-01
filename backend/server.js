const http = require('http');
const dotenv = require('dotenv');

dotenv.config();

const app = require('./app');

const PORT = Number(process.env.PORT) || 5000;

/**
 * Starts the QuizCore backend server using Node's native http.createServer (Module 1).
 * Initializes SQLite and requires a valid MongoDB Atlas connection (Part 9).
 */
const startServer = async () => {
  try {
    // Initialize SQLite relational database (Module 2)
    try {
      const { initializeSqlite } = require('./config/sqlite');
      await initializeSqlite();
      console.log('[SQLite] Database initialized successfully.');
    } catch (err) {
      if (err.code !== 'MODULE_NOT_FOUND') {
        throw err;
      }
    }

    // Connect to MongoDB Atlas (Module 8, Part 9)
    // Fails clearly if MONGO_URI is missing or connection fails — never uses mock data.
    const { connectMongoDB } = require('./config/mongodb');
    await connectMongoDB();

    const server = http.createServer(app);

    server.listen(PORT, () => {
      console.log(`[QuizCore] HTTP Server listening on http://localhost:${PORT}`);
      console.log(`[QuizCore] Environment: ${process.env.NODE_ENV || 'development'}`);
    });

    // Graceful shutdown handling
    const shutdown = (signal) => {
      console.log(`\n[QuizCore] Received ${signal}. Shutting down gracefully...`);
      server.close(() => {
        console.log('[QuizCore] HTTP server closed.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('[QuizCore] Startup failed:', error.message);
    process.exit(1);
  }
};

startServer();
