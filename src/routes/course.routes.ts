import { Router } from "express";
import { z } from "zod";
import { validate } from "../middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { asyncHandler } from "../middleware/error";
import { paginate, paginationSchema } from "../utils/pagination";
import * as courses from "../services/course.service";

const courseSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(10).max(4000),
  category: z.string().min(2).max(60),
  level: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).optional(),
  priceCents: z.number().int().min(0).optional(),
  published: z.boolean().optional(),
});
const lessonSchema = z.object({
  title: z.string().min(3).max(160),
  content: z.string().min(1).max(20000),
  videoUrl: z.string().url().optional(),
  order: z.number().int().min(1).optional(),
  durationMinutes: z.number().int().min(1).max(600).optional(),
});
const listQuery = paginationSchema.extend({
  search: z.string().max(120).optional(),
  category: z.string().max(60).optional(),
  level: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).optional(),
});

export const courseRouter = Router();

courseRouter.get("/", asyncHandler(async (req, res) => {
  const q = listQuery.parse(req.query);
  const { items, total } = await courses.listCourses(q);
  res.json(paginate(items, total, q.page, q.limit));
}));

courseRouter.get("/:id", asyncHandler(async (req, res) => {
  res.json({ data: await courses.getCourse(req.params.id) });
}));

courseRouter.post("/", requireAuth, requireRole("INSTRUCTOR"), validate(courseSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await courses.createCourse(req.user!.id, req.body) });
}));

courseRouter.patch("/:id", requireAuth, requireRole("INSTRUCTOR"), validate(courseSchema.partial()), asyncHandler(async (req, res) => {
  res.json({ data: await courses.updateCourse(req.params.id, req.user!.id, req.body) });
}));

courseRouter.delete("/:id", requireAuth, requireRole("INSTRUCTOR"), asyncHandler(async (req, res) => {
  await courses.deleteCourse(req.params.id, req.user!.id);
  res.status(204).send();
}));

courseRouter.post("/:id/lessons", requireAuth, requireRole("INSTRUCTOR"), validate(lessonSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await courses.addLesson(req.params.id, req.user!.id, req.body) });
}));

export const lessonRouter = Router();

lessonRouter.patch("/:id", requireAuth, requireRole("INSTRUCTOR"), validate(lessonSchema.partial()), asyncHandler(async (req, res) => {
  res.json({ data: await courses.updateLesson(req.params.id, req.user!.id, req.body) });
}));

lessonRouter.delete("/:id", requireAuth, requireRole("INSTRUCTOR"), asyncHandler(async (req, res) => {
  await courses.deleteLesson(req.params.id, req.user!.id);
  res.status(204).send();
}));
