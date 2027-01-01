# QuizCore – Secure Online Quiz Management System

## 1. Project Introduction
**QuizCore** is a backend-focused full-stack web application built to practically demonstrate all 10 modules of the **Backend Development Fundamentals** university syllabus. It combines a relational SQLite taxonomy store (subjects and quiz categories) with a NoSQL MongoDB Atlas primary datastore (users, questions, and server-evaluated quiz results), wrapped in a modular Express.js REST API secured with `bcryptjs`, JSON Web Tokens (JWT), role-based access control (RBAC), Helmet, CORS restrictions, and input validation.

## 2. Problem Statement
Online assessment platforms must prevent tampering with quiz answers, enforce strict role separation between instructors (admins) and students, validate structured inputs cleanly, manage relational taxonomies alongside flexible document records, and process bulk imports/exports without exhausting server memory. QuizCore solves these challenges using a layered Node.js and Express.js backend architecture.

## 3. Project Objectives
- Implement a clean, modular Express.js server with standardized JSON responses and HTTP status codes.
- Integrate SQLite with primary keys, foreign keys, `UNIQUE`/`NOT NULL` constraints, parameterized SQL queries, and `JOIN` operations.
- Integrate MongoDB Atlas using both **Mongoose** (primary ODM) and the **Native MongoDB Driver** (`MongoClient`).
- Secure authentication and authorization using `bcryptjs`, JWT (`1d` expiry), and RBAC middleware (`admin` and `student` roles).
- Demonstrate real Node.js file system operations (`fs`, callbacks, Promises, `async/await`, `Buffer`, sync vs. async isolation) and Streams (`Readable`, `Writable`, `Duplex`, `Transform`, `pipe()`/`pipeline`, backpressure) for JSON/CSV import and export.
- Provide a minimal React + Vite demonstration client and a complete Postman API collection.

## 4. Technology Stack
- **Backend:** Node.js, Express.js, JavaScript (CommonJS), NPM
- **Databases:** MongoDB Atlas (`mongodb` Native Driver + `mongoose` ODM), SQLite (`sqlite3` + `sqlite`)
- **Security & Auth:** `jsonwebtoken` (JWT), `bcryptjs`, `helmet`, `cors`, `dotenv`, custom NoSQL injection sanitizer
- **File & Stream Processing:** Node.js `fs`, `Buffer`, `stream` (`Readable`, `Writable`, `Duplex`, `Transform`, `pipeline`), `multer`
- **Frontend (20% Demo):** React.js, Vite, Axios, React Router, CSS
- **Testing:** Postman, MongoDB Atlas, SQLite Database Browser

## 5. Backend Architecture
Requests flow sequentially through security, sanitization, logging, routing, authentication/authorization, validation, controller logic, service/database layers, and centralized error handling:
1. `server.js` initializes SQLite (`config/sqlite.js`), connects to MongoDB Atlas (`config/mongodb.js`), and binds `app` to Node's native `http.createServer`.
2. `app.js` applies `helmet()`, `cors()`, `express.json()`, recursive NoSQL sanitization (`$` and `.` key stripping), and `requestLogger` (`middleware/loggerMiddleware.js`).
3. Modular routers (`routes/*.js`) apply `protect` (`middleware/authMiddleware.js`), `requireAdmin` / `requireStudent` (`middleware/roleMiddleware.js`), and validation middleware (`middleware/validationMiddleware.js`).
4. Controllers (`controllers/*.js`) delegate database operations to Mongoose models (`models/*.js`), parameterized SQLite queries, or `services/*.js` (`fileService.js`, `streamService.js`, `csvService.js`, `nativeMongoService.js`).
5. Unmatched routes hit `notFoundMiddleware` (`404`); thrown errors route to `errorHandlerMiddleware` (`middleware/errorMiddleware.js`), which logs stack traces asynchronously to `logs/error.log` and returns safe JSON messages.

## 6. Folder Structure
```text
backend/
  config/         # mongodb.js (Atlas), sqlite.js (SQLite schema & connection)
  controllers/    # auth, subject, category, question, quiz, result, admin
  database/       # quizcore.sqlite (generated at runtime / seed)
  exports/        # JSON and CSV export files
  logs/           # activity.log and error.log
  middleware/     # auth, role, validation, logger, error
  models/         # User.js, Question.js, Result.js
  routes/         # modular Express routers
  scripts/        # createAdmin.js, seedSubjects.js, seedQuestions.js
  services/       # fileService.js, streamService.js, csvService.js, nativeMongoService.js
  uploads/        # temporary multipart upload staging
  utils/          # responseHandler.js, validators.js
  app.js
  server.js
  .env.example
frontend/
  src/
    components/
    context/
    layouts/
    pages/
    services/
    App.jsx
    main.jsx
postman/
  QuizCore_API_Collection.json
  sample_questions.csv
  sample_questions.json
README.md
SYLLABUS_MAPPING.md
```

## 7. SQLite Database Design
Configured in `backend/config/sqlite.js` with `PRAGMA foreign_keys = ON;`:
- **`subjects`**
  - `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
  - `name` (`TEXT NOT NULL UNIQUE`)
  - `description` (`TEXT NOT NULL DEFAULT ''`)
  - `created_at` (`DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP`)
- **`categories`**
  - `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
  - `subject_id` (`INTEGER NOT NULL`, `FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE`)
  - `name` (`TEXT NOT NULL`, `UNIQUE (subject_id, name)`)
  - `description` (`TEXT NOT NULL DEFAULT ''`)
  - `created_at` (`DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP`)

## 8. MongoDB Database Design (`quizcore` database)
Exactly **three** primary collections:
1. **`users`** (`models/User.js`): `name`, `email` (unique, lowercase, indexed), `password` (bcrypt hash, `select: false`), `role` (`student` | `admin`), `createdAt`, `updatedAt`.
2. **`questions`** (`models/Question.js`): `question` (10–1000 chars), `options` (array of 4 non-empty strings), `correctAnswer` (integer `0..3`), `subjectId` & `categoryId` (validated against SQLite), `createdAt`, `updatedAt`. Indexed on `{ subjectId: 1, categoryId: 1 }` and `{ createdAt: -1 }`.
3. **`results`** (`models/Result.js`): `userId` (ObjectId ref `User`), `score`, `total`, `percentage`, `answers` (`[{ questionId, selectedOption, correctOption, isCorrect }]`), `date`, `createdAt`. Indexed on `{ userId: 1, date: -1 }`, `{ createdAt: -1 }`, and `{ date: -1 }`.

## 9. API Documentation
### Health & Overview
- `GET /api` – API summary and mounted routes
- `GET /api/health` – Server uptime, Node version, and status
- `GET /api/health/database` – Live MongoDB and SQLite connectivity check (`200` or `503`)

### Authentication (`/api/auth`)
- `POST /api/auth/register` – Public student registration (`role` forced to `student`)
- `POST /api/auth/login` – Email/password login returning `1d` JWT
- `GET /api/auth/me` – Authenticated user profile (requires Bearer token)

### SQLite Subjects & Categories (`/api/subjects`, `/api/categories`)
- `GET /api/subjects` – List all subjects with category counts (`LEFT JOIN`)
- `GET /api/subjects/:id/categories` – Retrieve subject + nested categories via SQL `LEFT JOIN`
- `POST /api/subjects`, `PUT /api/subjects/:id`, `DELETE /api/subjects/:id` – Admin-only
- `GET /api/categories` (supports `?subjectId=`) – List categories joined with subject name
- `POST /api/categories`, `PUT /api/categories/:id`, `DELETE /api/categories/:id` – Admin-only

### Questions (`/api/questions`)
- `GET /api/questions` – Supports `?subjectId=`, `?categoryId=`, `?search=`, `?sort=`, `?page=`, `?limit=`. Students receive questions without `correctAnswer`.
- `GET /api/questions/:id` – Single question lookup (students do not receive `correctAnswer`)
- `POST /api/questions`, `PUT /api/questions/:id`, `PATCH /api/questions/:id`, `DELETE /api/questions/:id` – Admin-only

### Quiz & Results (`/api/quizzes`, `/api/results`)
- `GET /api/quizzes` – Returns quiz questions strictly excluding `correctAnswer`
- `POST /api/quizzes/submit` – Student-only; validates unique `questionId`s, computes score on server, saves `Result`
- `GET /api/results/my` – Student's own paginated result history
- `GET /api/results/:id` – Single result (accessible to owning student or admin)

### Admin, File Handling, Streams & Native Driver (`/api/admin`, Admin-only)
- `GET /api/admin/students` – Paginated list of registered students
- `GET /api/admin/results` – All results with `?sort=` and `?userId=` filtering
- `GET /api/admin/native-stats` & `POST /api/admin/native-smoke-test` – Native `MongoClient` stats & insert/find/count/delete smoke test
- `POST /api/admin/files/export-questions`, `GET /api/admin/files/exports`, `GET /api/admin/files/exports/:fileName`, `PATCH /api/admin/files/exports/:fileName`, `DELETE /api/admin/files/exports/:fileName`
- `POST /api/admin/files/import-questions` – Upload & validate JSON questions file
- `GET /api/admin/logs?type=activity|error&lines=50` – View async server logs
- `GET /api/admin/demos/file-sync-async` – Run Module 6 callback/promise/async/sync & Buffer demo
- `GET /api/admin/demos/streams` – Run Module 7 `Readable`/`Duplex`/`Transform`/`Writable` pipeline demo
- `POST /api/admin/csv/import-questions` – Stream-import CSV questions into MongoDB
- `GET /api/admin/csv/export-results` – Stream-export results as `text/csv`

## 10. Authentication & Authorization Workflow
1. Student registers via `POST /api/auth/register` (`validateRegister` checks fields and `confirmPassword`, `bcryptjs` hashes password, `User.create` saves with `role: 'student'`).
2. Admins are provisioned exclusively via `node backend/scripts/createAdmin.js "<Name>" "<Email>" "<Password>"`.
3. `POST /api/auth/login` verifies credentials with `bcrypt.compare` and issues a `1d` JWT containing `{ id, role }`.
4. Protected routes run `protect` (`401` on missing/invalid/expired token) followed by `requireAdmin` or `requireStudent` (`403` on wrong role).

## 11. File Handling, Streams, Native Driver & Mongoose Implementation
- **File Handling (`backend/services/fileService.js`):** Async `fs.promises` for JSON exports/imports, file listing, renaming, deletion, and log reading; `Buffer` sizing/encoding; and an isolated `runSyncVsAsyncDemo()` demonstrating callbacks, `.then/.catch`, `async/await`, and synchronous `fs` APIs without blocking request paths.
- **Streams (`backend/services/streamService.js`, `csvService.js`):** Implements `ArrayReadableStream` (`Readable`), `ByteAuditDuplexStream` (`Duplex`), `LineSplitterTransform` (`Transform`), and `BatchCollectorWritable` (`Writable`) using `stream.pipeline` for automatic backpressure and error cleanup. CSV imports stream from `fs.createReadStream()`, validate every row, and batch-insert into MongoDB; CSV exports stream `Result.find().cursor()` through a CSV `Transform` straight into `res`.
- **Native MongoDB Driver (`backend/services/nativeMongoService.js`):** Uses `MongoClient` for `countDocuments()`, `find()`, `insertOne()`, `findOne()`, and `deleteOne()`.
- **Mongoose (`backend/config/mongodb.js`, `models/*.js`):** Powers schemas, validation, indexes, `create()`, `find()`, `findById()`, `findOne()`, `findByIdAndUpdate()`, `findByIdAndDelete()`, and `countDocuments()`.

## 12. Installation, Configuration & Running Instructions
1. **Configure Backend Environment:**
   Copy `backend/.env.example` to `backend/.env` and provide your real values:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGO_URI=YOUR_MONGODB_ATLAS_URI
   JWT_SECRET=YOUR_RANDOM_SECRET
   CLIENT_URL=http://localhost:5173
   ```
   > **Note:** The server intentionally fails startup if `MONGO_URI` is missing or unreachable instead of falling back to mock data.

2. **Install Dependencies:**
   ```bash
   cd backend
   npm install
   cd ../frontend
   npm install
   ```

3. **Initialize Seed Data (once `MONGO_URI` is configured in `backend/.env`):**
   ```bash
   cd backend
   npm run seed:subjects
   node scripts/createAdmin.js "QuizCore Admin" "admin@quizcore.edu" "AdminPass123!"
   npm run seed:questions
   ```

4. **Run Backend & Frontend:**
   ```bash
   # Terminal 1 (Backend on port 5000)
   cd backend
   npm run dev

   # Terminal 2 (Frontend on port 5173)
   cd frontend
   npm run dev
   ```

## 13. Postman Testing Instructions
1. Open Postman and import `postman/QuizCore_API_Collection.json`.
2. Ensure `baseUrl` collection variable is `http://localhost:5000/api` and your backend server is running with MongoDB Atlas connected.
3. Run folders **1 through 12** in order. Login/Register/Create requests automatically populate collection variables (`studentToken`, `adminToken`, `questionId`, `resultId`, `exportFileName`).
4. For file/CSV upload requests in folders **10** and **11**, attach `postman/sample_questions.json` and `postman/sample_questions.csv` in the `form-data` `file` field.
