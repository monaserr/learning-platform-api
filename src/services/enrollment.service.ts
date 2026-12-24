import { randomUUID } from "crypto";
import { CourseRow, db, EnrollmentRow, LessonProgressRow, LessonRow, now } from "../db/database";
import { conflict, forbidden, notFound } from "../utils/errors";

export function enroll(userId: string, courseId: string) {
  const course = db.prepare("SELECT * FROM courses WHERE id = ? AND published = 1").get(courseId) as CourseRow | undefined;
  if (!course) throw notFound("Course not found");
  const existing = db.prepare("SELECT id FROM enrollments WHERE userId = ? AND courseId = ?").get(userId, courseId);
  if (existing) throw conflict("Already enrolled in this course");
  const enrollment: EnrollmentRow = { id: randomUUID(), userId, courseId, createdAt: now() };
  db.prepare("INSERT INTO enrollments (id, userId, courseId, createdAt) VALUES (@id, @userId, @courseId, @createdAt)")
    .run(enrollment);
  return { ...enrollment, course: { id: course.id, title: course.title, slug: course.slug } };
}

export function myEnrollments(userId: string, page: number, limit: number) {
  const total = (db.prepare("SELECT COUNT(*) AS n FROM enrollments WHERE userId = ?").get(userId) as { n: number }).n;
  const rows = db.prepare(`
    SELECT e.*, c.title AS courseTitle, c.slug AS courseSlug, c.category AS courseCategory, c.level AS courseLevel,
      (SELECT COUNT(*) FROM lessons l WHERE l.courseId = c.id) AS totalLessons,
      (SELECT COUNT(*) FROM lesson_progress p JOIN lessons l2 ON l2.id = p.lessonId
        WHERE p.userId = e.userId AND p.completed = 1 AND l2.courseId = c.id) AS completedLessons
    FROM enrollments e JOIN courses c ON c.id = e.courseId
    WHERE e.userId = ? ORDER BY e.createdAt DESC LIMIT ? OFFSET ?`)
    .all(userId, limit, (page - 1) * limit) as (EnrollmentRow & {
      courseTitle: string; courseSlug: string; courseCategory: string; courseLevel: string;
      totalLessons: number; completedLessons: number;
    })[];
  const items = rows.map((r) => ({
    id: r.id, userId: r.userId, courseId: r.courseId, createdAt: r.createdAt,
    course: { id: r.courseId, title: r.courseTitle, slug: r.courseSlug, category: r.courseCategory,
      level: r.courseLevel, _count: { lessons: r.totalLessons } },
    progressPercent: r.totalLessons ? Math.round((r.completedLessons / r.totalLessons) * 100) : 0,
  }));
  return { items, total };
}

export function unenroll(userId: string, courseId: string) {
  const result = db.prepare("DELETE FROM enrollments WHERE userId = ? AND courseId = ?").run(userId, courseId);
  if (result.changes === 0) throw notFound("Enrollment not found");
}

export function setLessonProgress(userId: string, lessonId: string, completed: boolean) {
  const lesson = db.prepare("SELECT * FROM lessons WHERE id = ?").get(lessonId) as LessonRow | undefined;
  if (!lesson) throw notFound("Lesson not found");
  const enrollment = db.prepare("SELECT id FROM enrollments WHERE userId = ? AND courseId = ?")
    .get(userId, lesson.courseId);
  if (!enrollment) throw forbidden("Enroll in the course before tracking progress");
  const completedAt = completed ? now() : null;
  db.prepare(`
    INSERT INTO lesson_progress (id, userId, lessonId, completed, completedAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(userId, lessonId) DO UPDATE SET completed = excluded.completed,
      completedAt = excluded.completedAt, updatedAt = excluded.updatedAt`)
    .run(randomUUID(), userId, lessonId, completed ? 1 : 0, completedAt, now());
  const row = db.prepare("SELECT * FROM lesson_progress WHERE userId = ? AND lessonId = ?")
    .get(userId, lessonId) as LessonProgressRow;
  return { ...row, completed: Boolean(row.completed) };
}

export function courseProgress(userId: string, courseId: string) {
  const course = db.prepare("SELECT id FROM courses WHERE id = ?").get(courseId);
  if (!course) throw notFound("Course not found");
  const lessons = db.prepare(`
    SELECT l.id AS lessonId, l.title, l."order",
      COALESCE(p.completed, 0) AS completed, p.completedAt
    FROM lessons l LEFT JOIN lesson_progress p ON p.lessonId = l.id AND p.userId = ?
    WHERE l.courseId = ? ORDER BY l."order" ASC`)
    .all(userId, courseId) as { lessonId: string; title: string; order: number; completed: number; completedAt: string | null }[];
  const shaped = lessons.map((l) => ({ ...l, completed: Boolean(l.completed) }));
  const completedCount = shaped.filter((l) => l.completed).length;
  return {
    courseId, totalLessons: shaped.length, completedCount,
    progressPercent: shaped.length ? Math.round((completedCount / shaped.length) * 100) : 0,
    lessons: shaped,
  };
}
