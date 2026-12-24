import { randomUUID } from "crypto";
import { CourseRow, db, LessonRow, Level, now } from "../db/database";
import { forbidden, notFound } from "../utils/errors";
import { slugify } from "../utils/pagination";

interface CourseJoined extends CourseRow {
  instructorName: string; instructorEmail: string; lessonCount: number; enrollmentCount: number;
}

const COURSE_SELECT = `
  SELECT c.*, u.name AS instructorName, u.email AS instructorEmail,
    (SELECT COUNT(*) FROM lessons l WHERE l.courseId = c.id) AS lessonCount,
    (SELECT COUNT(*) FROM enrollments e WHERE e.courseId = c.id) AS enrollmentCount
  FROM courses c JOIN users u ON u.id = c.instructorId`;

function shapeCourse(row: CourseJoined) {
  const { instructorName, instructorEmail, lessonCount, enrollmentCount, published, ...rest } = row;
  return {
    ...rest, published: Boolean(published),
    instructor: { id: row.instructorId, name: instructorName, email: instructorEmail },
    _count: { lessons: lessonCount, enrollments: enrollmentCount },
  };
}

export function listCourses(opts: { page: number; limit: number; search?: string; category?: string; level?: Level }) {
  const clauses = ["c.published = 1"];
  const params: Record<string, unknown> = {};
  if (opts.category) { clauses.push("c.category = @category"); params.category = opts.category; }
  if (opts.level) { clauses.push("c.level = @level"); params.level = opts.level; }
  if (opts.search) {
    clauses.push("(c.title LIKE @search OR c.description LIKE @search)");
    params.search = `%${opts.search}%`;
  }
  const where = clauses.join(" AND ");
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM courses c WHERE ${where}`).get(params) as { n: number }).n;
  const rows = db.prepare(`${COURSE_SELECT} WHERE ${where} ORDER BY c.createdAt DESC LIMIT @limit OFFSET @offset`)
    .all({ ...params, limit: opts.limit, offset: (opts.page - 1) * opts.limit }) as CourseJoined[];
  return { items: rows.map(shapeCourse), total };
}

export function getCourse(idOrSlug: string) {
  const row = db.prepare(`${COURSE_SELECT} WHERE c.id = ? OR c.slug = ?`).get(idOrSlug, idOrSlug) as CourseJoined | undefined;
  if (!row) throw notFound("Course not found");
  const lessons = db.prepare(`SELECT * FROM lessons WHERE courseId = ? ORDER BY "order" ASC`).all(row.id) as LessonRow[];
  return { ...shapeCourse(row), lessons };
}

function uniqueSlug(title: string): string {
  const base = slugify(title) || "course";
  let slug = base, n = 2;
  while (db.prepare("SELECT id FROM courses WHERE slug = ?").get(slug)) slug = `${base}-${n++}`;
  return slug;
}

export interface CourseInput { title: string; description: string; category: string; level?: Level; priceCents?: number; published?: boolean }

export function createCourse(instructorId: string, input: CourseInput) {
  const id = randomUUID();
  db.prepare(`INSERT INTO courses (id, title, slug, description, category, level, priceCents, published, instructorId, createdAt, updatedAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, input.title, uniqueSlug(input.title), input.description, input.category,
      input.level ?? "BEGINNER", input.priceCents ?? 0, input.published === false ? 0 : 1,
      instructorId, now(), now());
  return getCourse(id);
}

function ownedCourse(courseId: string, instructorId: string): CourseRow {
  const course = db.prepare("SELECT * FROM courses WHERE id = ?").get(courseId) as CourseRow | undefined;
  if (!course) throw notFound("Course not found");
  if (course.instructorId !== instructorId) throw forbidden("Only the course instructor can modify this course");
  return course;
}

export function updateCourse(courseId: string, instructorId: string, input: Partial<CourseInput>) {
  ownedCourse(courseId, instructorId);
  const fields: string[] = [], values: unknown[] = [];
  for (const key of ["title", "description", "category", "level", "priceCents"] as const) {
    if (input[key] !== undefined) { fields.push(`${key} = ?`); values.push(input[key]); }
  }
  if (input.published !== undefined) { fields.push("published = ?"); values.push(input.published ? 1 : 0); }
  if (fields.length) {
    db.prepare(`UPDATE courses SET ${fields.join(", ")}, updatedAt = ? WHERE id = ?`).run(...values, now(), courseId);
  }
  return getCourse(courseId);
}

export function deleteCourse(courseId: string, instructorId: string) {
  ownedCourse(courseId, instructorId);
  db.prepare("DELETE FROM courses WHERE id = ?").run(courseId);
}

export interface LessonInput { title: string; content: string; videoUrl?: string; order?: number; durationMinutes?: number }

export function addLesson(courseId: string, instructorId: string, input: LessonInput): LessonRow {
  ownedCourse(courseId, instructorId);
  const id = randomUUID();
  db.prepare(`INSERT INTO lessons (id, courseId, title, content, videoUrl, "order", durationMinutes, createdAt, updatedAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, courseId, input.title, input.content, input.videoUrl ?? null,
      input.order ?? 1, input.durationMinutes ?? 10, now(), now());
  return db.prepare("SELECT * FROM lessons WHERE id = ?").get(id) as LessonRow;
}

function ownedLesson(lessonId: string, instructorId: string): LessonRow {
  const lesson = db.prepare("SELECT * FROM lessons WHERE id = ?").get(lessonId) as LessonRow | undefined;
  if (!lesson) throw notFound("Lesson not found");
  ownedCourse(lesson.courseId, instructorId);
  return lesson;
}

export function updateLesson(lessonId: string, instructorId: string, input: Partial<LessonInput>): LessonRow {
  ownedLesson(lessonId, instructorId);
  const fields: string[] = [], values: unknown[] = [];
  for (const key of ["title", "content", "videoUrl", "durationMinutes"] as const) {
    if (input[key] !== undefined) { fields.push(`${key} = ?`); values.push(input[key]); }
  }
  if (input.order !== undefined) { fields.push('"order" = ?'); values.push(input.order); }
  if (fields.length) {
    db.prepare(`UPDATE lessons SET ${fields.join(", ")}, updatedAt = ? WHERE id = ?`).run(...values, now(), lessonId);
  }
  return db.prepare("SELECT * FROM lessons WHERE id = ?").get(lessonId) as LessonRow;
}

export function deleteLesson(lessonId: string, instructorId: string) {
  ownedLesson(lessonId, instructorId);
  db.prepare("DELETE FROM lessons WHERE id = ?").run(lessonId);
}
