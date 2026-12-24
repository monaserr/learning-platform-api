import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { config } from "./config";
import { authRouter } from "./routes/auth.routes";
import { courseRouter, lessonRouter } from "./routes/course.routes";
import { enrollmentRouter } from "./routes/enrollment.routes";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { openApiSpec } from "./docs/openapi";

export function createApp() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false })); // CSP off so Swagger UI assets load
  app.use(cors({
    origin: (origin, cb) => {
      if (!origin || config.corsOrigins.includes(origin)) return cb(null, true);
      cb(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  }));
  app.use(express.json({ limit: "100kb" }));
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false,
    message: { error: { message: "Too many requests, try again later" } } }));

  app.get("/health", (_req, res) => res.json({ status: "ok", service: "learning-platform-api", timestamp: new Date().toISOString() }));
  app.get("/api/openapi.json", (_req, res) => res.json(openApiSpec));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: "Learning Platform API — Docs" }));

  app.use("/api/auth", authRouter);
  app.use("/api/courses", courseRouter);
  app.use("/api/lessons", lessonRouter);
  app.use("/api", enrollmentRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
