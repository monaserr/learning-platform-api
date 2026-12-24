import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

/**
 * Typed SQLite layer (better-sqlite3).
 * Note: Prisma was the first choice, but its engine binaries could not be
 * downloaded in the build environment, so the data layer is hand-written
 * typed SQL instead — same schema, same service interfaces.
 */

export type Role = "INSTRUCTOR" | "STUDENT";
export type Level = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export interface UserRow {
  id: string; name: string; email: string; passwordHash: string; role: Role;
  createdAt: string; updatedAt: string;
}
export interface CourseRow {
  id: string; title: string; slug: string; description: string; category: string;
  level: Level; priceCents: number; published: number; instructorId: string;
  createdAt: string; updatedAt: string;
}
export interface LessonRow {
  id: string; courseId: string; title: string; content: string; videoUrl: string | null;
  order: number; durationMinutes: number; createdAt: string; updatedAt: string;
}
export interface EnrollmentRow { id: string; userId: string; courseId: string; createdAt: string }
export interface LessonProgressRow {
  id: string; userId: string; lessonId: string; completed: number;
  completedAt: string | null; updatedAt: string;
}

function resolveDbPath(): string {
  const url = process.env.DATABASE_URL ?? "file:./data/dev.db";
  const file = url.replace(/^file:/, "");
  if (file === ":memory:") return file;
  const resolved = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  return resolved;
}

export const db = new Database(resolveDbPath());
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  passwordHash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'STUDENT'
    CHECK (role IN ('INSTRUCTOR','STUDENT')),
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL, category TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'BEGINNER' CHECK (level IN ('BEGINNER','INTERMEDIATE','ADVANCED')),
  priceCents INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 1,
  instructorId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_courses_category ON courses(category);
CREATE INDEX IF NOT EXISTS idx_courses_published ON courses(published);
CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  courseId TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL, content TEXT NOT NULL, videoUrl TEXT,
  "order" INTEGER NOT NULL DEFAULT 1, durationMinutes INTEGER NOT NULL DEFAULT 10,
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lessons_course ON lessons(courseId, "order");
CREATE TABLE IF NOT EXISTS enrollments (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  courseId TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  createdAt TEXT NOT NULL,
  UNIQUE(userId, courseId)
);
CREATE TABLE IF NOT EXISTS lesson_progress (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lessonId TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed INTEGER NOT NULL DEFAULT 0, completedAt TEXT, updatedAt TEXT NOT NULL,
  UNIQUE(userId, lessonId)
);
`);

export const now = () => new Date().toISOString();
