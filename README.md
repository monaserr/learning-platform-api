# Learning Platform API

A complete REST API for an online learning platform: courses, lessons, student
enrollments and per-lesson progress tracking, with JWT authentication and
instructor/student role-based access control.

> Portfolio / practice backend built by **Mohamed Nasser** to demonstrate
> production-style API engineering. It is a self-directed learning project —
> not a client product, and it makes no claims about real users or traffic.
>
> **Powered by MNX** — [Mohamed Nasser on LinkedIn](https://www.linkedin.com/in/mohamed-nasser-9588a533b)

![API explorer](mockup.png)

## Stack

| Layer | Choice |
|---|---|
| Runtime / language | Node.js 20+, TypeScript (strict) |
| HTTP framework | Express 4 |
| Database | SQLite via better-sqlite3, hand-written typed SQL layer (`src/db/database.ts`) |
| Auth | JWT (Bearer) + bcrypt password hashing |
| Validation | zod schemas on every write endpoint |
| Security | helmet headers, CORS allowlist, rate limiting (global + stricter on auth) |
| Docs | OpenAPI 3.0 + Swagger UI at `/api/docs` |
| Tests | Vitest + Supertest integration tests against a real test database |

## Architecture

```
src/
  app.ts                 Express app factory (middleware, routes, docs)
  server.ts              HTTP entry point
  config.ts              Environment configuration
  db/database.ts         SQLite schema + typed row interfaces (better-sqlite3)
  db/seed.ts             Demo users + 6 courses with lessons
  middleware/
    auth.ts              JWT verification + requireRole guard
    validate.ts          zod body validation
    error.ts             Global error handler + async wrapper
  routes/                Thin HTTP layer (parse → service → respond)
    auth.routes.ts  course.routes.ts  enrollment.routes.ts
  services/              Business logic + typed SQL queries
    auth.service.ts  course.service.ts  enrollment.service.ts
  docs/openapi.ts        OpenAPI 3.0 specification
  utils/                 ApiError helpers, pagination, slugify
tests/
  api.test.ts            End-to-end API tests (auth, CRUD, enrollment, progress)
```

Design notes:

- **Roles & ownership** — only `INSTRUCTOR`s create courses/lessons, and only
  the owning instructor can modify them; only `STUDENT`s enroll and track
  progress, and progress requires an active enrollment.
- **Consistent envelopes** — lists return `{ data, pagination }`, errors
  return `{ error: { message, details? } }` with proper HTTP status codes
  (401/403/404/409/422).
- **Pagination & filtering** — `page`/`limit` (max 100) on list endpoints,
  plus `search`, `category` and `level` filters on courses.

## Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | — | Health check |
| GET | `/api/docs` | — | Swagger UI |
| GET | `/api/openapi.json` | — | OpenAPI specification |
| POST | `/api/auth/register` | — | Register as instructor or student → JWT |
| POST | `/api/auth/login` | — | Login → JWT |
| GET | `/api/auth/me` | Bearer | Current user |
| GET | `/api/courses` | — | List published courses (paginated, searchable) |
| GET | `/api/courses/:id` | — | Course detail + lessons (id or slug) |
| POST | `/api/courses` | Instructor | Create a course |
| PATCH | `/api/courses/:id` | Instructor (owner) | Update a course |
| DELETE | `/api/courses/:id` | Instructor (owner) | Delete a course |
| POST | `/api/courses/:id/lessons` | Instructor (owner) | Add a lesson |
| PATCH | `/api/lessons/:id` | Instructor (owner) | Update a lesson |
| DELETE | `/api/lessons/:id` | Instructor (owner) | Delete a lesson |
| POST | `/api/courses/:id/enroll` | Student | Enroll in a course |
| DELETE | `/api/courses/:id/enroll` | Student | Unenroll |
| GET | `/api/me/enrollments` | Bearer | My enrollments + progress % (paginated) |
| POST | `/api/lessons/:id/progress` | Student (enrolled) | Mark lesson complete/incomplete |
| GET | `/api/courses/:id/progress` | Bearer | My progress in a course |

## Run locally

```bash
npm install
cp .env.example .env        # adjust values if needed
npm run db:setup            # create schema (auto) + seed demo data
npm run dev                 # http://localhost:4000  (docs at /api/docs)
```

Production build:

```bash
npm run build
npm start
```

Docker:

```bash
docker compose up --build   # http://localhost:4000
```

## Tests

```bash
npm test                    # uses a separate data/test.db, runs Vitest
```

Tests cover registration/login (including duplicate-email and validation
failures), role enforcement (student forbidden from instructor actions,
non-owner instructor forbidden), course/lesson CRUD, search + pagination,
enrollment conflicts, and progress percentages (50% → 100% → unmark).

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `DATABASE_URL` | `file:./data/dev.db` | SQLite file URL (relative to project root) |
| `JWT_SECRET` | — (dev fallback) | Secret used to sign JWTs — **set a long random value in production** |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173,http://localhost:3000` | Comma-separated CORS allowlist |
| `NODE_ENV` | `development` | `development` / `production` |

See `.env.example`. Never commit a real `.env`.

## Demo users (seed data only)

Created by `npm run db:seed` — **demo passwords for local practice only,
never use them anywhere real**:

| Role | Email | Demo password |
|---|---|---|
| Instructor | `instructor@demo.local` | `DemoInstructor123!` |
| Student | `student@demo.local` | `DemoStudent123!` |

The seed also creates 6 published courses (4 lessons each) across Backend,
Databases, Security and Testing, enrolls the demo student in the first
course, and marks its first lesson complete.

## License

MIT — free to use for learning.
