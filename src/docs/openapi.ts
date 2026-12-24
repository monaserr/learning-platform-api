const ok = (description: string) => ({ description, content: { "application/json": { schema: { type: "object" } } } });
const err = (description: string) => ({ description, content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } });
const body = (schema: object) => ({ required: true, content: { "application/json": { schema } } });
const idParam = { name: "id", in: "path", required: true, schema: { type: "string" } };

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Learning Platform API",
    version: "1.0.0",
    description: "Courses, lessons, enrollments and lesson-progress tracking with JWT auth and instructor/student roles. Portfolio/practice backend by Mohamed Nasser — Powered by MNX (https://www.linkedin.com/in/mohamed-nasser-9588a533b).",
  },
  servers: [{ url: "http://localhost:4000", description: "Local dev" }],
  tags: [
    { name: "System" }, { name: "Auth" }, { name: "Courses" },
    { name: "Lessons" }, { name: "Enrollments & Progress" },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
    schemas: {
      Error: { type: "object", properties: { error: { type: "object", properties: {
        message: { type: "string" }, details: { type: "object" } } } } },
      Register: { type: "object", required: ["name", "email", "password"], properties: {
        name: { type: "string", example: "Sara Student" },
        email: { type: "string", format: "email", example: "sara@example.com" },
        password: { type: "string", minLength: 8, example: "demo-password-123" },
        role: { type: "string", enum: ["INSTRUCTOR", "STUDENT"], default: "STUDENT" } } },
      Login: { type: "object", required: ["email", "password"], properties: {
        email: { type: "string", format: "email", example: "student@demo.local" },
        password: { type: "string", example: "DemoStudent123!" } } },
      Course: { type: "object", required: ["title", "description", "category"], properties: {
        title: { type: "string", example: "Node.js API Fundamentals" },
        description: { type: "string" }, category: { type: "string", example: "Backend" },
        level: { type: "string", enum: ["BEGINNER", "INTERMEDIATE", "ADVANCED"] },
        priceCents: { type: "integer", minimum: 0, example: 0 },
        published: { type: "boolean", default: true } } },
      Lesson: { type: "object", required: ["title", "content"], properties: {
        title: { type: "string" }, content: { type: "string" },
        videoUrl: { type: "string", format: "uri" },
        order: { type: "integer", minimum: 1 }, durationMinutes: { type: "integer", minimum: 1 } } },
      Progress: { type: "object", required: ["completed"], properties: { completed: { type: "boolean" } } },
    },
  },
  paths: {
    "/health": { get: { tags: ["System"], summary: "Health check", responses: { 200: ok("Service is up") } } },
    "/api/auth/register": { post: { tags: ["Auth"], summary: "Register (instructor or student)",
      requestBody: body({ $ref: "#/components/schemas/Register" }),
      responses: { 201: ok("User + JWT"), 409: err("Email already registered"), 422: err("Validation failed") } } },
    "/api/auth/login": { post: { tags: ["Auth"], summary: "Login and get a JWT",
      requestBody: body({ $ref: "#/components/schemas/Login" }),
      responses: { 200: ok("User + JWT"), 401: err("Invalid credentials") } } },
    "/api/auth/me": { get: { tags: ["Auth"], summary: "Current user", security: [{ bearerAuth: [] }],
      responses: { 200: ok("Current user"), 401: err("Unauthorized") } } },
    "/api/courses": {
      get: { tags: ["Courses"], summary: "List published courses (paginated, searchable)",
        parameters: [
          { name: "page", in: "query", schema: { type: "integer", default: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", default: 10, maximum: 100 } },
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "category", in: "query", schema: { type: "string" } },
          { name: "level", in: "query", schema: { type: "string", enum: ["BEGINNER", "INTERMEDIATE", "ADVANCED"] } },
        ],
        responses: { 200: ok("Paginated courses") } },
      post: { tags: ["Courses"], summary: "Create a course (instructor only)", security: [{ bearerAuth: [] }],
        requestBody: body({ $ref: "#/components/schemas/Course" }),
        responses: { 201: ok("Created course"), 401: err("Unauthorized"), 403: err("Students cannot create courses") } },
    },
    "/api/courses/{id}": {
      get: { tags: ["Courses"], summary: "Course detail with lessons (by id or slug)", parameters: [idParam],
        responses: { 200: ok("Course"), 404: err("Not found") } },
      patch: { tags: ["Courses"], summary: "Update own course (instructor/owner)", security: [{ bearerAuth: [] }],
        parameters: [idParam], requestBody: body({ $ref: "#/components/schemas/Course" }),
        responses: { 200: ok("Updated course"), 403: err("Not the owner") } },
      delete: { tags: ["Courses"], summary: "Delete own course (instructor/owner)", security: [{ bearerAuth: [] }],
        parameters: [idParam], responses: { 204: { description: "Deleted" }, 403: err("Not the owner") } },
    },
    "/api/courses/{id}/lessons": { post: { tags: ["Lessons"], summary: "Add a lesson to own course",
      security: [{ bearerAuth: [] }], parameters: [idParam],
      requestBody: body({ $ref: "#/components/schemas/Lesson" }),
      responses: { 201: ok("Created lesson"), 403: err("Not the owner") } } },
    "/api/lessons/{id}": {
      patch: { tags: ["Lessons"], summary: "Update a lesson (instructor/owner)", security: [{ bearerAuth: [] }],
        parameters: [idParam], requestBody: body({ $ref: "#/components/schemas/Lesson" }),
        responses: { 200: ok("Updated lesson") } },
      delete: { tags: ["Lessons"], summary: "Delete a lesson (instructor/owner)", security: [{ bearerAuth: [] }],
        parameters: [idParam], responses: { 204: { description: "Deleted" } } },
    },
    "/api/courses/{id}/enroll": {
      post: { tags: ["Enrollments & Progress"], summary: "Enroll in a course (student)", security: [{ bearerAuth: [] }],
        parameters: [idParam], responses: { 201: ok("Enrollment"), 409: err("Already enrolled") } },
      delete: { tags: ["Enrollments & Progress"], summary: "Unenroll from a course (student)", security: [{ bearerAuth: [] }],
        parameters: [idParam], responses: { 204: { description: "Unenrolled" } } },
    },
    "/api/courses/{id}/progress": { get: { tags: ["Enrollments & Progress"],
      summary: "My progress in a course (percent + per-lesson state)", security: [{ bearerAuth: [] }],
      parameters: [idParam], responses: { 200: ok("Course progress") } } },
    "/api/me/enrollments": { get: { tags: ["Enrollments & Progress"],
      summary: "My enrollments with progress percent (paginated)", security: [{ bearerAuth: [] }],
      parameters: [
        { name: "page", in: "query", schema: { type: "integer", default: 1 } },
        { name: "limit", in: "query", schema: { type: "integer", default: 10, maximum: 100 } },
      ],
      responses: { 200: ok("Paginated enrollments") } } },
    "/api/lessons/{id}/progress": { post: { tags: ["Enrollments & Progress"],
      summary: "Mark a lesson complete/incomplete (enrolled student)", security: [{ bearerAuth: [] }],
      parameters: [idParam], requestBody: body({ $ref: "#/components/schemas/Progress" }),
      responses: { 200: ok("Lesson progress"), 403: err("Not enrolled in this course") } } },
  },
};
