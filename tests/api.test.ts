import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { db } from "../src/db/database";

const app = createApp();
let instructorToken = "", studentToken = "", otherInstructorToken = "";
let courseId = "", lessonId = "", lesson2Id = "";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  db.exec("DELETE FROM lesson_progress; DELETE FROM enrollments; DELETE FROM lessons; DELETE FROM courses; DELETE FROM users;");
});
afterAll(() => { db.close(); });

describe("health & docs", () => {
  it("GET /health returns ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
  it("GET /api/openapi.json serves the spec", async () => {
    const res = await request(app).get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.0.3");
    expect(res.body.paths["/api/courses"]).toBeTruthy();
  });
  it("unknown route returns 404 envelope", async () => {
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBeTruthy();
  });
});

describe("auth", () => {
  it("registers an instructor and returns a JWT", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ name: "Ivy Instructor", email: "ivy@test.local", password: "password-123", role: "INSTRUCTOR" });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("INSTRUCTOR");
    expect(res.body.user.passwordHash).toBeUndefined();
    instructorToken = res.body.token;
    expect(instructorToken).toBeTruthy();
  });
  it("registers a student (default role)", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ name: "Sam Student", email: "sam@test.local", password: "password-123" });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("STUDENT");
    studentToken = res.body.token;
  });
  it("rejects duplicate email with 409", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ name: "Sam Again", email: "sam@test.local", password: "password-123" });
    expect(res.status).toBe(409);
  });
  it("rejects invalid payload with 422", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ name: "X", email: "not-an-email", password: "short" });
    expect(res.status).toBe(422);
  });
  it("logs in with correct credentials", async () => {
    const res = await request(app).post("/api/auth/login")
      .send({ email: "sam@test.local", password: "password-123" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });
  it("rejects wrong password with 401", async () => {
    const res = await request(app).post("/api/auth/login")
      .send({ email: "sam@test.local", password: "wrong-password" });
    expect(res.status).toBe(401);
  });
  it("GET /api/auth/me requires a token", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    const res = await request(app).get("/api/auth/me").set(auth(studentToken));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("sam@test.local");
  });
});

describe("courses CRUD & roles", () => {
  it("student is forbidden from creating a course (403)", async () => {
    const res = await request(app).post("/api/courses").set(auth(studentToken))
      .send({ title: "Sneaky Course", description: "Students should not create this.", category: "Backend" });
    expect(res.status).toBe(403);
  });
  it("unauthenticated course creation is 401", async () => {
    const res = await request(app).post("/api/courses")
      .send({ title: "Anon Course", description: "No token, no course creation.", category: "Backend" });
    expect(res.status).toBe(401);
  });
  it("instructor creates a course", async () => {
    const res = await request(app).post("/api/courses").set(auth(instructorToken))
      .send({ title: "Express in Practice", description: "Hands-on Express APIs from routing to deployment.",
        category: "Backend", level: "BEGINNER", priceCents: 0 });
    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe("express-in-practice");
    courseId = res.body.data.id;
  });
  it("instructor adds lessons", async () => {
    const a = await request(app).post(`/api/courses/${courseId}/lessons`).set(auth(instructorToken))
      .send({ title: "Routing basics", content: "How Express routing works.", order: 1, durationMinutes: 12 });
    expect(a.status).toBe(201);
    lessonId = a.body.data.id;
    const b = await request(app).post(`/api/courses/${courseId}/lessons`).set(auth(instructorToken))
      .send({ title: "Middleware deep dive", content: "The middleware pipeline explained.", order: 2 });
    expect(b.status).toBe(201);
    lesson2Id = b.body.data.id;
  });
  it("lists courses with pagination metadata", async () => {
    const res = await request(app).get("/api/courses?page=1&limit=10");
    expect(res.status).toBe(200);
    expect(res.body.pagination).toMatchObject({ page: 1, limit: 10, total: 1 });
    expect(res.body.data[0]._count.lessons).toBe(2);
  });
  it("search + category filters work", async () => {
    expect((await request(app).get("/api/courses?search=Express")).body.pagination.total).toBe(1);
    expect((await request(app).get("/api/courses?category=Nope")).body.pagination.total).toBe(0);
  });
  it("gets course detail with ordered lessons by slug", async () => {
    const res = await request(app).get("/api/courses/express-in-practice");
    expect(res.status).toBe(200);
    expect(res.body.data.lessons.map((l: { order: number }) => l.order)).toEqual([1, 2]);
  });
  it("another instructor cannot edit someone else's course (403)", async () => {
    const reg = await request(app).post("/api/auth/register")
      .send({ name: "Ollie Other", email: "ollie@test.local", password: "password-123", role: "INSTRUCTOR" });
    otherInstructorToken = reg.body.token;
    const res = await request(app).patch(`/api/courses/${courseId}`).set(auth(otherInstructorToken))
      .send({ title: "Hijacked title" });
    expect(res.status).toBe(403);
  });
  it("owner instructor updates the course", async () => {
    const res = await request(app).patch(`/api/courses/${courseId}`).set(auth(instructorToken))
      .send({ level: "INTERMEDIATE" });
    expect(res.status).toBe(200);
    expect(res.body.data.level).toBe("INTERMEDIATE");
  });
});

describe("enrollment & progress", () => {
  it("progress before enrollment is forbidden (403)", async () => {
    const res = await request(app).post(`/api/lessons/${lessonId}/progress`).set(auth(studentToken))
      .send({ completed: true });
    expect(res.status).toBe(403);
  });
  it("student enrolls in the course", async () => {
    const res = await request(app).post(`/api/courses/${courseId}/enroll`).set(auth(studentToken));
    expect(res.status).toBe(201);
    expect(res.body.data.course.title).toBe("Express in Practice");
  });
  it("double enrollment conflicts (409)", async () => {
    const res = await request(app).post(`/api/courses/${courseId}/enroll`).set(auth(studentToken));
    expect(res.status).toBe(409);
  });
  it("instructor cannot enroll as a student (403)", async () => {
    const res = await request(app).post(`/api/courses/${courseId}/enroll`).set(auth(instructorToken));
    expect(res.status).toBe(403);
  });
  it("marks a lesson complete and reports 50% progress", async () => {
    const res = await request(app).post(`/api/lessons/${lessonId}/progress`).set(auth(studentToken))
      .send({ completed: true });
    expect(res.status).toBe(200);
    expect(res.body.data.completed).toBe(true);
    const prog = await request(app).get(`/api/courses/${courseId}/progress`).set(auth(studentToken));
    expect(prog.body.data).toMatchObject({ totalLessons: 2, completedCount: 1, progressPercent: 50 });
  });
  it("completing all lessons reaches 100%, unmarking drops back", async () => {
    await request(app).post(`/api/lessons/${lesson2Id}/progress`).set(auth(studentToken)).send({ completed: true });
    let prog = await request(app).get(`/api/courses/${courseId}/progress`).set(auth(studentToken));
    expect(prog.body.data.progressPercent).toBe(100);
    await request(app).post(`/api/lessons/${lesson2Id}/progress`).set(auth(studentToken)).send({ completed: false });
    prog = await request(app).get(`/api/courses/${courseId}/progress`).set(auth(studentToken));
    expect(prog.body.data.progressPercent).toBe(50);
  });
  it("my enrollments list carries progress percent", async () => {
    const res = await request(app).get("/api/me/enrollments").set(auth(studentToken));
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0].progressPercent).toBe(50);
  });
  it("unenroll works, then progress is forbidden again", async () => {
    expect((await request(app).delete(`/api/courses/${courseId}/enroll`).set(auth(studentToken))).status).toBe(204);
    const res = await request(app).post(`/api/lessons/${lessonId}/progress`).set(auth(studentToken))
      .send({ completed: true });
    expect(res.status).toBe(403);
  });
});

describe("course deletion", () => {
  it("owner deletes the course; detail then 404s", async () => {
    expect((await request(app).delete(`/api/courses/${courseId}`).set(auth(instructorToken))).status).toBe(204);
    expect((await request(app).get(`/api/courses/${courseId}`)).status).toBe(404);
  });
});
