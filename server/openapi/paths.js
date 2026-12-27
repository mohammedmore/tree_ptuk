export const openApiPaths = {
  "/health": {
    get: {
      tags: ["System & Health"],
      summary: "Granular server health & diagnostic metrics",
      responses: {
        200: {
          description:
            "System health, database engine status, and circuit breaker health",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/HealthResponse" },
            },
          },
        },
      },
    },
  },
  "/health/live": {
    get: {
      tags: ["System & Health"],
      summary: "Kubernetes / Docker container liveness probe",
      responses: {
        200: {
          description: "Process is live and receiving traffic",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  status: { type: "string", example: "ok" },
                  timestamp: { type: "string", format: "date-time" },
                },
              },
            },
          },
        },
      },
    },
  },
  "/health/ready": {
    get: {
      tags: ["System & Health"],
      summary:
        "Readiness probe verifying SQLite DB queryability and circuit breaker state",
      responses: {
        200: {
          description: "Process is fully ready to serve requests",
        },
        503: {
          description: "Process is degraded or database is unreachable",
        },
      },
    },
  },
  "/observability/stats": {
    get: {
      tags: ["System & Health"],
      summary:
        "Real-time performance metrics, percentile latencies, and circuit status (Admin)",
      security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
      responses: {
        200: {
          description: "Live observability telemetry payload",
        },
        401: { description: "Missing or invalid authorization" },
        403: { description: "Forbidden - Administrator privileges required" },
      },
    },
  },
  "/courses": {
    get: {
      tags: ["Courses & Catalog"],
      summary:
        "List catalog courses with sections, capacity, and schedule blocks",
      parameters: [
        {
          name: "codes",
          in: "query",
          schema: { type: "string" },
          description: "Comma-separated list of course codes (max 50)",
          example: "15200101,15200211",
        },
        {
          name: "search",
          in: "query",
          schema: { type: "string" },
          description: "Search query filtering course title or code",
          example: "برمجة",
        },
        {
          name: "limit",
          in: "query",
          schema: { type: "integer", default: 500 },
          description: "Maximum number of courses to return",
        },
        {
          name: "offset",
          in: "query",
          schema: { type: "integer", default: 0 },
          description: "Pagination offset",
        },
        {
          name: "compact",
          in: "query",
          schema: { type: "string", enum: ["true", "false", "1", "0"] },
          description:
            "Minify JSON response payload for mobile low-bandwidth clients",
        },
        {
          name: "fields",
          in: "query",
          schema: { type: "string" },
          description: "Comma-separated list of projection fields",
          example: "code,name,credits,sections",
        },
      ],
      responses: {
        200: {
          description: "Array of courses matching the query criteria",
          content: {
            "application/json": {
              schema: {
                type: "array",
                items: { $ref: "#/components/schemas/Course" },
              },
            },
          },
        },
      },
    },
  },
  "/courses/{code}": {
    get: {
      tags: ["Courses & Catalog"],
      summary: "Get single course by course code",
      parameters: [
        {
          name: "code",
          in: "path",
          required: true,
          schema: { type: "string" },
          description: "Unique course code (e.g. 15200101)",
        },
      ],
      responses: {
        200: {
          description: "Course details",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Course" },
            },
          },
        },
        404: { description: "Course not found" },
      },
    },
  },
  "/majors": {
    get: {
      tags: ["Majors & Degree Plans"],
      summary: "Get available academic majors and degree study plans",
      responses: {
        200: {
          description: "List of academic majors and graduation plan structures",
        },
      },
    },
  },
  "/student/sync": {
    post: {
      tags: ["Student Portal & Auth"],
      summary: "Student authentication & Edugate portal synchronization",
      description:
        "Authenticates student credentials against Edugate, synchronizes degree plan and passed courses, and issues a tamper-proof signed session token.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["studentId", "password"],
              properties: {
                studentId: { type: "string", example: "202110123" },
                password: { type: "string", example: "********" },
                demoMode: { type: "boolean", default: false },
                forceLive: { type: "boolean", default: false },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Signed session token and student academic profile",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: { type: "string" },
                  token: { type: "string" },
                  data: { type: "object" },
                },
              },
            },
          },
        },
        401: { description: "Invalid student credentials" },
        429: {
          description:
            "Rate limit reached or account locked due to excessive failed attempts",
        },
      },
    },
  },
  "/student/logout": {
    post: {
      tags: ["Student Portal & Auth"],
      summary:
        "Revoke session token and invalidate immediately across server cluster",
      security: [{ BearerAuth: [] }],
      responses: {
        200: {
          description: "Session successfully invalidated",
        },
      },
    },
  },
  "/student/import-extension": {
    post: {
      tags: ["Student Portal & Auth"],
      summary:
        "Import student transcript and study plan from authenticated PTUK Edugate browser extension",
      responses: {
        200: {
          description:
            "Imported profile persisted and single-use handoff code returned",
        },
        422: {
          description: "Payload did not contain transcript or study plan data",
        },
      },
    },
  },
  "/student/exchange-import": {
    post: {
      tags: ["Student Portal & Auth"],
      summary:
        "Consume a single-use browser extension handoff code to issue a signed student JWT session",
      responses: {
        200: {
          description: "Sanitized imported student profile and session JWT",
        },
        404: {
          description: "Invalid or expired handoff code",
        },
      },
    },
  },
  "/student/import-paste": {
    post: {
      tags: ["Student Portal & Auth"],
      summary:
        "Import student transcript and study plan from copied Edugate text (desktop/mobile) or saved HTML",
      responses: {
        200: {
          description: "Sanitized imported student profile and session JWT",
        },
        422: {
          description: "Input did not contain recognizable transcript or study plan data",
        },
      },
    },
  },
  "/student/{studentId}": {
    get: {
      tags: ["Student Portal & Auth"],
      summary:
        "Get cached student academic record (Protected against OWASP BOLA/IDOR)",
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "studentId",
          in: "path",
          required: true,
          schema: { type: "string" },
          description: "University Student ID",
        },
      ],
      responses: {
        200: { description: "Sanitized student academic record" },
        403: {
          description: "Forbidden - Cannot access another student's record",
        },
        404: { description: "Student record not found" },
      },
    },
  },
  "/calendar": {
    get: {
      tags: ["Academic Calendar & Tuition"],
      summary:
        "Get official university academic calendar enriched with active milestones",
      responses: {
        200: {
          description:
            "Academic calendar milestones, current semester, and next deadline",
        },
      },
    },
  },
  "/calendar/sync": {
    post: {
      tags: ["Academic Calendar & Tuition"],
      summary:
        "Force fresh re-scrape of the academic calendar from official PTUK site",
      responses: {
        200: { description: "Refreshed academic calendar" },
      },
    },
  },
  "/calendar/tuition-fees": {
    get: {
      tags: ["Academic Calendar & Tuition"],
      summary:
        "Calculate official tuition fees and fixed semester charges by major and credits",
      parameters: [
        {
          name: "major",
          in: "query",
          schema: { type: "string" },
          description: "Major name or code",
          example: "هندسة أنظمة الحاسوب",
        },
        {
          name: "credits",
          in: "query",
          schema: { type: "integer", default: 18 },
          description: "Registered credit hours",
        },
        {
          name: "freshman",
          in: "query",
          schema: { type: "string", enum: ["true", "false"] },
          description:
            "Whether the student is a new freshman (adds one-time admission fees)",
        },
      ],
      responses: {
        200: {
          description: "Itemized breakdown of tuition and university fees",
        },
      },
    },
  },
  "/sync/status": {
    get: {
      tags: ["Data Synchronization"],
      summary:
        "Get current SQLite/Supabase synchronization status, timestamps, and catalog counts",
      responses: {
        200: { description: "Synchronization health and status" },
      },
    },
  },
  "/sync/trigger": {
    post: {
      tags: ["Data Synchronization"],
      summary:
        "Manually trigger background synchronization of courses catalog (Admin)",
      security: [{ ApiKeyAuth: [] }],
      responses: {
        200: { description: "Sync cycle initiated or completed" },
        401: { description: "Unauthorized - API Key required" },
      },
    },
  },
};
