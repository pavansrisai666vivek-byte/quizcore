# Syllabus Mapping – Backend Development Fundamentals (Modules 1–10)

This document maps every topic from **Modules 1–10** and Course Outcomes (**CO1–CO5**) directly to its working source files, API endpoints, and verification methods in **QuizCore**.

---

## Course Outcomes (CO1–CO5) Alignment

| Course Outcome | Description | Key Modules | QuizCore Implementation |
| --- | --- | --- | --- |
| **CO1** | Understand Node.js runtime architecture, HTTP servers, Express.js routing, and modular backend design | Module 1, Module 6 | `backend/server.js`, `backend/app.js`, `backend/routes/*.js`, `backend/services/fileService.js` |
| **CO2** | Design and manipulate relational databases using SQLite, constraints, joins, and parameterized queries | Module 2 | `backend/config/sqlite.js`, `backend/controllers/subjectController.js`, `backend/controllers/categoryController.js` |
| **CO3** | Build, validate, and test RESTful APIs with authentication, RBAC middleware, and secure error handling | Module 3, Module 4, Module 5 | `backend/middleware/*.js`, `backend/utils/validators.js`, `backend/controllers/authController.js`, `postman/QuizCore_API_Collection.json` |
| **CO4** | Implement asynchronous file operations, buffers, and high-throughput Node.js streams for data processing | Module 6, Module 7 | `backend/services/fileService.js`, `backend/services/streamService.js`, `backend/services/csvService.js` |
| **CO5** | Integrate MongoDB Atlas with Native Driver and Mongoose for CRUD, querying, indexing, and end-to-end security | Module 8, Module 9, Module 10 | `backend/config/mongodb.js`, `backend/services/nativeMongoService.js`, `backend/models/*.js`, `backend/controllers/questionController.js`, `quizController.js`, `resultController.js` |

---

## Module-by-Module Topic Mapping

### Module 1 – Node.js and Express.js Fundamentals (CO1)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| Backend architecture & JS concepts | `backend/app.js`, `backend/controllers/*.js` | Modular MVC/service separation, async/await, destructuring, closures | All `/api/*` endpoints | Express HTTP tests & Postman |
| Node.js setup & NPM management | `backend/package.json` | Dependencies, start/dev/seed scripts | `npm run dev`, `npm run seed:subjects` | CLI execution |
| HTTP server creation | `backend/server.js` | Native `http.createServer(app)` with graceful `SIGINT`/`SIGTERM` shutdown | Server listening on `PORT` | `node server.js` |
| HTTP methods (GET, POST, PUT, PATCH, DELETE) | `backend/routes/*.js` | Full REST methods across questions, subjects, categories, exports | `GET/POST/PUT/PATCH/DELETE /api/questions` | Postman Collection Folders 3–5 |
| Request/response handling & status codes | `backend/utils/responseHandler.js` | Standardized JSON `{ success, message, data }` with 200, 201, 400, 401, 403, 404, 409, 500, 503 | `GET /api`, `GET /api/health`, `GET /api/health/database` | Postman Folder 1 |
| Express server & modular routing | `backend/app.js`, `backend/routes/*.js` | Separate routers for auth, subjects, categories, questions, quizzes, results, admin | `/api/auth`, `/api/subjects`, `/api/categories`, `/api/questions`, `/api/quizzes`, `/api/results`, `/api/admin` | Automated route check & Postman |
| Basic error handling | `backend/middleware/errorMiddleware.js` | Operational `AppError` and global error handler | Invalid JSON / unmatched routes | Postman & Node test |

### Module 2 – SQLite and Relational Database Operations (CO2)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| SQLite DB & table creation | `backend/config/sqlite.js` | Opens `database/quizcore.sqlite`, creates `subjects` & `categories` tables | Auto-initialized at startup & `seedSubjects.js` | SQLite DB Browser & `node scripts/seedSubjects.js` |
| Primary keys, foreign keys, UNIQUE, NOT NULL | `backend/config/sqlite.js` | `PRAGMA foreign_keys = ON`, `PRIMARY KEY AUTOINCREMENT`, `FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE`, `UNIQUE` | Duplicate subject -> `409`; invalid FK -> `404`/`400` | Node HTTP test & Postman Folders 3–4 |
| Parameterized SQL INSERT, SELECT, UPDATE, DELETE | `backend/controllers/subjectController.js`, `categoryController.js` | All queries use `?` parameter binding | `GET/POST/PUT/DELETE /api/subjects`, `/api/categories` | Postman Folders 3–4 |
| Basic SQL JOIN operations | `backend/controllers/subjectController.js`, `categoryController.js`, `config/sqlite.js` | `LEFT JOIN` for subjects+categories; `INNER JOIN` for categories+subject name and question taxonomy validation | `GET /api/subjects/:id/categories`, `GET /api/categories` | Postman Folders 3–4 & Admin Taxonomy UI |

### Module 3 – RESTful API Development and Validation (CO3)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| REST principles & resource endpoints | `backend/routes/questionRoutes.js` | Resource-oriented `/api/questions` endpoints | `GET/POST/PUT/PATCH/DELETE /api/questions` | Postman Folder 5 |
| Request, query & body parameters | `backend/controllers/questionController.js` | `req.params.id`, `req.query`, `req.body` | `GET /api/questions/:id`, `GET /api/questions?search=node` | Postman Folders 5–6 |
| Input validation (required, length, 4 options, 0–3 answer, ObjectId) | `backend/utils/validators.js`, `middleware/validationMiddleware.js` | Dedicated validators for questions, auth, quiz submissions, and ObjectIds | `validateCreateQuestion`, `validateObjectIdParam` | Unit check & Postman |
| Consistent JSON formatting & safe error responses | `backend/utils/responseHandler.js`, `middleware/errorMiddleware.js` | Never exposes stack traces or DB internals to clients | Standardized `{ success, message, data/errors }` | Postman |

### Module 4 – Authentication and User Management (CO3)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| Student registration & duplicate email check | `backend/controllers/authController.js` | Checks existing email (`409`), enforces `role: 'student'` on public signup | `POST /api/auth/register` | Postman Folder 2 |
| Password hashing (`bcryptjs`) | `backend/controllers/authController.js`, `scripts/createAdmin.js` | `bcrypt.genSalt(10)` + `bcrypt.hash`, `bcrypt.compare` | Never stores or returns plain-text passwords | Unit check & MongoDB Atlas inspection |
| Login & JWT generation (ID, role, `1d` expiry) | `backend/controllers/authController.js` | Signs `{ id, role }` with `expiresIn: '1d'` | `POST /api/auth/login` | Postman Folder 2 & unit check |
| Token verification & user profile | `backend/middleware/authMiddleware.js`, `authController.js` | Verifies Bearer token and loads user excluding password | `GET /api/auth/me` | Postman Folder 2 |
| Separate admin creation script | `backend/scripts/createAdmin.js` | CLI script to create/promote an admin account safely | `node scripts/createAdmin.js` | CLI execution |

### Module 5 – Middleware, Authorization and Error Handling (CO3)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| Authentication middleware | `backend/middleware/authMiddleware.js` | Returns `401 Unauthorized` for missing/invalid/expired tokens | Applied to protected routes | Postman Folder 12 |
| Admin & Student authorization middleware (RBAC) | `backend/middleware/roleMiddleware.js` | `requireAdmin`, `requireStudent`, `authorizeRoles(...)` returning `403 Forbidden` | Student calling `/api/admin/*` or `POST /api/questions` -> `403` | Postman Folder 12 & unit check |
| Request logging & file error logging | `backend/middleware/loggerMiddleware.js` | Logs every request to `logs/activity.log` and errors to `logs/error.log` via async `fs.promises` | `GET /api/admin/logs` | Admin Dashboard & `logs/` inspection |
| Validation, 404 & Global Error middleware | `backend/middleware/validationMiddleware.js`, `errorMiddleware.js` | Returns `400`, `401`, `403`, `404`, `409`, `500` cleanly | Middleware chain in `app.js` and `routes/*.js` | Postman Folder 12 |

### Module 6 – File Handling and Asynchronous Operations (CO4)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| Create, read, write, append, rename, delete files | `backend/services/fileService.js`, `loggerMiddleware.js` | JSON export/read/rename/delete in `exports/`, log append in `logs/` | `POST/GET/PATCH/DELETE /api/admin/files/exports*` | Postman Folder 10 & Node test |
| Callbacks, Promises, async/await, and Sync vs Async demo | `backend/services/fileService.js` | `runCallbackDemo`, `runPromiseChainDemo`, `runSyncVsAsyncDemo` (sync isolated to demo only) | `GET /api/admin/demos/file-sync-async` | Postman Folder 10 & Node test |
| Buffer management & async error handling | `backend/services/fileService.js` | `Buffer.from()`, `Buffer.byteLength()`, `.toString()`, `.subarray()`, `ENOENT`/`SyntaxError` handling | `POST /api/admin/files/import-questions`, missing file `404` | Postman Folder 10 & Node test |

### Module 7 – Streams and Data Processing (CO4)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| Readable, Writable, Duplex, Transform streams & `pipe()` | `backend/services/streamService.js` | `ArrayReadableStream`, `ByteAuditDuplexStream`, `LineSplitterTransform`, `BatchCollectorWritable`, `pipelineAsync` | `GET /api/admin/demos/streams` | Postman Folder 11 & Node test |
| CSV Question Import (`createReadStream` + `Transform` + `Writable`) | `backend/services/csvService.js` | Streams CSV chunks, validates each row & SQLite taxonomy, inserts batches into MongoDB | `POST /api/admin/csv/import-questions` | Postman Folder 11 & Admin UI |
| CSV Result Export with backpressure | `backend/services/csvService.js` | Streams `Result.find().cursor()` through CSV `Transform` straight into `res` | `GET /api/admin/csv/export-results` | Postman Folder 11 & Admin Results UI |

### Module 8 – MongoDB and Node.js Integration (CO5)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| MongoDB Atlas connection & fail-fast error handling | `backend/config/mongodb.js` | Connects to `quizcore` database; fails clearly if `MONGO_URI` is missing/unreachable | `GET /api/health/database`, startup check | `node server.js` |
| Native MongoDB Driver (`MongoClient`) | `backend/services/nativeMongoService.js` | Direct `connect`, `insertOne`, `findOne`, `find`, `countDocuments`, `deleteOne` | `GET /api/admin/native-stats`, `POST /api/admin/native-smoke-test` | Postman Folder 9 & Admin Dashboard |
| Mongoose schemas, models, validation & ObjectId refs | `backend/models/User.js`, `Question.js`, `Result.js` | Exactly 3 collections (`users`, `questions`, `results`) with indexes and validations | Schema validation & MongoDB Atlas | Node schema test & MongoDB Atlas |

### Module 9 – MongoDB CRUD APIs and Query Operations (CO5)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| Mongoose CRUD (`create`, `find`, `findById`, `findOne`, `findByIdAndUpdate`, `findByIdAndDelete`, `countDocuments`) | `backend/controllers/questionController.js`, `authController.js`, `quizController.js` | Full CRUD lifecycle across questions, users, and results | `/api/questions/*` | Postman Folder 5 |
| Filtering, case-insensitive search, sorting, pagination | `backend/controllers/questionController.js`, `adminController.js` | `?subjectId=`, `?categoryId=`, `?search=`, `?sort=`, `?page=&limit=`, `?userId=` | `GET /api/questions?...`, `GET /api/admin/results?...` | Postman Folders 6 & 8 |
| Safe query operators & query validation | `backend/app.js`, `questionController.js` | NoSQL key sanitizer (`$` / `.` stripped) + explicit sort whitelist and integer bounds | `GET /api/questions?sort=invalidField` -> `400` | Postman Folder 6 |

### Module 10 – Secure MongoDB APIs and Backend Integration (CO5)
| Syllabus Topic | Source File(s) | Implemented Feature | API / Practical Demonstration | Testing Method |
| --- | --- | --- | --- | --- |
| End-to-end quiz retrieval without correct answers | `backend/controllers/quizController.js`, `questionController.js` | `.select('-correctAnswer')` for student question & quiz responses | `GET /api/quizzes` | Postman Folder 7 & Student UI |
| Server-side score calculation & duplicate ID prevention | `backend/controllers/quizController.js`, `utils/validators.js` | Computes score from MongoDB `correctAnswer` using JWT `req.user.id`; rejects duplicate `questionId`s | `POST /api/quizzes/submit` | Postman Folder 7 & Take Quiz UI |
| Student vs Admin result isolation | `backend/controllers/resultController.js`, `adminController.js` | Students see only own results; admins view all results & export CSV | `GET /api/results/my`, `GET /api/results/:id`, `GET /api/admin/results` | Postman Folder 8 |
| Frontend & Postman end-to-end integration | `frontend/src/*`, `postman/QuizCore_API_Collection.json` | React + Vite UI consuming real Express APIs | Login, Register, Quiz, Admin CRUD & CSV | Vite build & Postman |
