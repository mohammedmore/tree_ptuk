export const openApiComponents = {
  securitySchemes: {
    BearerAuth: {
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT/SignedToken",
      description: "Student session token obtained from POST /api/student/sync",
    },
    ApiKeyAuth: {
      type: "apiKey",
      in: "header",
      name: "x-api-key",
      description:
        "Administrative API key for manual sync triggers and telemetry.",
    },
  },
  schemas: {
    ScheduleBlock: {
      type: "object",
      properties: {
        day: { type: "string", example: "U" },
        dayName: { type: "string", example: "الأحد" },
        startTime: { type: "string", example: "08:00" },
        endTime: { type: "string", example: "09:30" },
        startMinutes: { type: "integer", example: 480 },
        endMinutes: { type: "integer", example: 570 },
        room: { type: "string", example: "C-201" },
      },
    },
    Section: {
      type: "object",
      properties: {
        sec: { type: "string", example: "1" },
        activity: { type: "string", example: "نظري" },
        instructor: { type: "string", example: "د. سامر أحمد" },
        room: { type: "string", example: "C-201" },
        capacity: { type: "integer", example: 40 },
        registered: { type: "integer", example: 38 },
        available: { type: "integer", example: 2 },
        isFull: { type: "boolean", example: false },
        times: {
          type: "array",
          items: { $ref: "#/components/schemas/ScheduleBlock" },
        },
      },
    },
    Course: {
      type: "object",
      required: ["code", "name", "credits"],
      properties: {
        code: { type: "string", example: "15200101" },
        name: { type: "string", example: "مقدمة في علم الحاسوب" },
        credits: { type: "integer", example: 3 },
        college: { type: "string", example: "الهندسة والتكنولوجيا" },
        department: { type: "string", example: "علم الحاسوب" },
        type: { type: "string", example: "إجباري تخصص" },
        prerequisites: {
          type: "array",
          items: { type: "string" },
          example: [],
        },
        sections: {
          type: "array",
          items: { $ref: "#/components/schemas/Section" },
        },
      },
    },
    RegistrationPlanItem: {
      type: "object",
      required: ["courseCode", "section"],
      properties: {
        courseCode: { type: "string", example: "15200211" },
        courseName: { type: "string", example: "تراكيب البيانات" },
        section: { type: "string", example: "1" },
        credits: { type: "integer", example: 3 },
        priority: { type: "integer", example: 1 },
        fallbackSections: {
          type: "array",
          items: { type: "string" },
          example: ["2", "3"],
        },
      },
    },
    HealthResponse: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["healthy", "degraded"],
          example: "healthy",
        },
        timestamp: { type: "string", format: "date-time" },
        database: {
          type: "object",
          properties: {
            engine: {
              type: "string",
              example: "SQLite (better-sqlite3) + Supabase",
            },
            sqliteHealthy: { type: "boolean", example: true },
            metrics: { type: "object" },
          },
        },
        circuitBreaker: {
          type: "object",
          properties: {
            edugate: {
              type: "object",
              properties: {
                state: { type: "string", example: "CLOSED" },
                failures: { type: "integer", example: 0 },
              },
            },
          },
        },
      },
    },
  },
};
