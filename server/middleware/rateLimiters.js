import rateLimit, { ipKeyGenerator } from "express-rate-limit";

// Global limiter: campus-NAT friendly — keys by studentId when authenticated,
// otherwise by IP with a generous ceiling so shared university Wi-Fi doesn't trigger false 429s.
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 600 : 1500,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    if (req.clientStudentId) {
      return `student:${req.clientStudentId}`;
    }
    return ipKeyGenerator(req);
  },
  message: {
    error: "تم تجاوز الحد الأقصى للطلبات المسموح بها. يرجى المحاولة لاحقاً.",
  },
  skip: (req) => {
    if (process.env.NODE_ENV !== "production") {
      const ip = req.ip || "";
      return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
    }
    return false;
  },
});

// Auth-specific limiter: 15 requests per 15 minutes per (IP + student ID) dual-key
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 15 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = ipKeyGenerator(req);
    return req.clientStudentId ? `${ip}:${req.clientStudentId}` : ip;
  },
  message: {
    error: "تم تجاوز عدد محاولات الدخول المسموح بها. يرجى الانتظار 15 دقيقة.",
  },
  skip: (req) => {
    if (process.env.NODE_ENV !== "production") {
      const ip = req.ip || "";
      if (
        ip === "127.0.0.1" ||
        ip === "::1" ||
        ip === "::ffff:127.0.0.1" ||
        req.body?.demoMode
      ) {
        return true;
      }
    }
    return false;
  },
});

// Sync-specific limiter: 5 requests per 5 minutes per IP
export const syncLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 5 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "تم تجاوز الحد المسموح لعمليات المزامنة. يرجى الانتظار 5 دقائق.",
  },
});
