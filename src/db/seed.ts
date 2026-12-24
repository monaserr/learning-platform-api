import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { db, Level, now, Role } from "./database";
import { slugify } from "../utils/pagination";

const COURSES: { title: string; category: string; level: Level; priceCents: number; description: string; lessons: string[] }[] = [
  { title: "Node.js API Fundamentals", category: "Backend", level: "BEGINNER", priceCents: 0,
    description: "Build your first REST APIs with Node.js and Express: routing, middleware, validation and error handling.",
    lessons: ["What is a REST API?", "Routing and middleware in Express", "Validating input with zod", "Global error handling"] },
  { title: "TypeScript for Backend Developers", category: "Backend", level: "INTERMEDIATE", priceCents: 2900,
    description: "Type-safe server code: strict tsconfig, typed request/response layers, generics and discriminated unions in practice.",
    lessons: ["Strict mode and why it matters", "Typing Express handlers", "Generics in service layers", "From any to unknown"] },
  { title: "Databases with SQLite and Typed SQL", category: "Databases", level: "BEGINNER", priceCents: 0,
    description: "Model relations, enforce constraints and query safely with a typed SQL layer on SQLite, then move to Postgres.",
    lessons: ["Schema modelling basics", "Relations and cascades", "Queries, pagination and counts", "Seeding demo data"] },
  { title: "Authentication and Security Essentials", category: "Security", level: "INTERMEDIATE", priceCents: 3900,
    description: "JWT auth, password hashing, role-based access control, rate limiting and security headers done right.",
    lessons: ["Hashing passwords with bcrypt", "JWT access tokens", "Roles and ownership checks", "Helmet, CORS and rate limits"] },
  { title: "Testing APIs with Vitest and Supertest", category: "Testing", level: "INTERMEDIATE", priceCents: 1900,
    description: "Integration-test a real API end to end: auth flows, CRUD, forbidden paths and progress tracking.",
    lessons: ["Test database setup", "Supertest request flows", "Testing authorization failures", "Keeping tests deterministic"] },
  { title: "Advanced API Design Patterns", category: "Backend", level: "ADVANCED", priceCents: 4900,
    description: "Versioning, idempotency, consistent error envelopes, OpenAPI-first design and pagination strategies at scale.",
    lessons: ["Consistent response envelopes", "OpenAPI as a contract", "Idempotency keys", "Cursor vs offset pagination"] },
];

async function upsertUser(name: string, email: string, password: string, role: Role): Promise<string> {
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string } | undefined;
  if (existing) return existing.id;
  const id = randomUUID();
  db.prepare(`INSERT INTO users (id, name, email, passwordHash, role, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(id, name, email, await bcrypt.hash(password, 10), role, now(), now());
  return id;
}

async function main() {
  const instructorId = await upsertUser("Demo Instructor", "instructor@demo.local", "DemoInstructor123!", "INSTRUCTOR");
  const studentId = await upsertUser("Demo Student", "student@demo.local", "DemoStudent123!", "STUDENT");

  let firstCourseId = "", firstLessonId = "";
  for (const c of COURSES) {
    const slug = slugify(c.title);
    let course = db.prepare("SELECT id FROM courses WHERE slug = ?").get(slug) as { id: string } | undefined;
    if (!course) {
      const id = randomUUID();
      db.prepare(`INSERT INTO courses (id, title, slug, description, category, level, priceCents, published, instructorId, createdAt, updatedAt)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`)
        .run(id, c.title, slug, c.description, c.category, c.level, c.priceCents, instructorId, now(), now());
      course = { id };
    }
    const lessonCount = (db.prepare("SELECT COUNT(*) AS n FROM lessons WHERE courseId = ?").get(course.id) as { n: number }).n;
    if (lessonCount === 0) {
      const insert = db.prepare(`INSERT INTO lessons (id, courseId, title, content, videoUrl, "order", durationMinutes, createdAt, updatedAt)
                                 VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)`);
      c.lessons.forEach((title, i) => insert.run(randomUUID(), course!.id, title,
        `Lesson content for "${title}" — part of ${c.title}. Replace with real material in production.`,
        i + 1, 10 + i * 5, now(), now()));
    }
    if (!firstCourseId) {
      firstCourseId = course.id;
      firstLessonId = (db.prepare(`SELECT id FROM lessons WHERE courseId = ? ORDER BY "order" ASC LIMIT 1`)
        .get(course.id) as { id: string }).id;
    }
  }

  db.prepare("INSERT OR IGNORE INTO enrollments (id, userId, courseId, createdAt) VALUES (?, ?, ?, ?)")
    .run(randomUUID(), studentId, firstCourseId, now());
  db.prepare(`INSERT INTO lesson_progress (id, userId, lessonId, completed, completedAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)
              ON CONFLICT(userId, lessonId) DO UPDATE SET completed = 1, completedAt = excluded.completedAt`)
    .run(randomUUID(), studentId, firstLessonId, now(), now());

  const count = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
  console.log(`Seeded: ${count("users")} users, ${count("courses")} courses, ${count("lessons")} lessons`);
  console.log("Demo instructor: instructor@demo.local / DemoInstructor123!");
  console.log("Demo student:    student@demo.local / DemoStudent123!");
}

main().then(() => db.close());
