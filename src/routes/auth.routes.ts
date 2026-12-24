import { Router } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { validate } from "../middleware/validate";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../middleware/error";
import { login, register } from "../services/auth.service";
import { findUserById, publicUser } from "../services/auth.service";
import { unauthorized } from "../utils/errors";

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(["INSTRUCTOR", "STUDENT"]).default("STUDENT"),
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false,
  message: { error: { message: "Too many auth attempts, try again later" } } });

export const authRouter = Router();

authRouter.post("/register", authLimiter, validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  res.status(201).json(await register(name, email.toLowerCase(), password, role));
}));

authRouter.post("/login", authLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
  res.json(await login(req.body.email.toLowerCase(), req.body.password));
}));

authRouter.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = findUserById(req.user!.id);
  if (!user) throw unauthorized("User no longer exists");
  res.json({ user: publicUser(user) });
}));
