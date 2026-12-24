import { Router } from "express";
import { z } from "zod";
import { validate } from "../middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { asyncHandler } from "../middleware/error";
import { paginate, paginationSchema } from "../utils/pagination";
import * as enrollments from "../services/enrollment.service";

export const enrollmentRouter = Router();

// Enroll / unenroll / progress for a course
enrollmentRouter.post("/courses/:id/enroll", requireAuth, requireRole("STUDENT"), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await enrollments.enroll(req.user!.id, req.params.id) });
}));

enrollmentRouter.delete("/courses/:id/enroll", requireAuth, requireRole("STUDENT"), asyncHandler(async (req, res) => {
  await enrollments.unenroll(req.user!.id, req.params.id);
  res.status(204).send();
}));

enrollmentRouter.get("/courses/:id/progress", requireAuth, asyncHandler(async (req, res) => {
  res.json({ data: await enrollments.courseProgress(req.user!.id, req.params.id) });
}));

enrollmentRouter.get("/me/enrollments", requireAuth, asyncHandler(async (req, res) => {
  const q = paginationSchema.parse(req.query);
  const { items, total } = await enrollments.myEnrollments(req.user!.id, q.page, q.limit);
  res.json(paginate(items, total, q.page, q.limit));
}));

const progressSchema = z.object({ completed: z.boolean() });

enrollmentRouter.post("/lessons/:id/progress", requireAuth, requireRole("STUDENT"),
  validate(progressSchema), asyncHandler(async (req, res) => {
    res.json({ data: await enrollments.setLessonProgress(req.user!.id, req.params.id, req.body.completed) });
  }));
