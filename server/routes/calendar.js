import express from "express";
import { saveAcademicCalendar, getAcademicCalendar } from "../db.js";
import { scrapeAcademicCalendar } from "../services/scrapers/academicCalendarScraper.js";
import {
  OFFICIAL_TUITION_RATES,
  OFFICIAL_FIXED_FEES,
  calculateSemesterTuition,
} from "../services/tuitionFeesService.js";
import { syncLimiter } from "../middleware/rateLimiters.js";
import {
  authenticateStudentSession,
  requireAdminAuth,
} from "../middleware/security.js";
import { validateQuery, tuitionFeesQuerySchema } from "../validators.js";

const router = express.Router();

/**
 * Formats a Date into YYYY-MM-DD in PTUK's local timezone (Asia/Hebron).
 * @param {Date} referenceDate
 * @returns {string}
 */
function formatPalestineDate(referenceDate = new Date()) {
  const safeDate =
    referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
      ? referenceDate
      : new Date();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hebron",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(safeDate);
}

/**
 * Computes active semester, current week, and upcoming milestones based on today's date in Asia/Hebron.
 * Deep-clones the input object so module-level fallback constants are never mutated.
 */
export function enrichCalendarWithActiveMilestones(
  calendarData,
  referenceDate = new Date(),
) {
  if (!calendarData || !Array.isArray(calendarData.semesters)) {
    return calendarData;
  }

  const clonedCalendar = structuredClone(calendarData);
  const todayStr = formatPalestineDate(referenceDate);
  const today = new Date(`${todayStr}T00:00:00Z`);

  let activeSemester = null;
  let nextUpcomingEvent = null;
  let minDaysDiff = Infinity;

  for (const sem of clonedCalendar.semesters) {
    const isOngoing =
      sem.startDate &&
      sem.endDate &&
      todayStr >= sem.startDate &&
      todayStr <= sem.endDate;

    sem.isCurrent = Boolean(isOngoing);

    if (isOngoing && !activeSemester) {
      activeSemester = sem;
    }

    // Scan events for upcoming milestones
    for (const event of sem.events || []) {
      if (!event.date || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)) {
        delete event.isToday;
        continue;
      }

      const eventDate = new Date(`${event.date}T00:00:00Z`);
      const diffTime = eventDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (event.date === todayStr) {
        event.isToday = true;
      } else {
        delete event.isToday;
      }

      if (diffDays >= 0 && diffDays < minDaysDiff && event.activity) {
        minDaysDiff = diffDays;
        nextUpcomingEvent = {
          ...event,
          semesterName: sem.termName,
          daysRemaining: diffDays,
          isToday: diffDays === 0,
        };
      }
    }
  }

  // Fallback: if today is between semesters, find nearest semester
  if (!activeSemester && clonedCalendar.semesters.length > 0) {
    const upcoming = clonedCalendar.semesters.find(
      (s) => s.startDate && s.startDate > todayStr,
    );
    activeSemester = upcoming || clonedCalendar.semesters[0];
  }

  // Current week detection in active semester
  let currentWeekName = "";
  if (activeSemester && Array.isArray(activeSemester.events)) {
    for (const ev of activeSemester.events) {
      if (ev.date && ev.date <= todayStr && ev.week) {
        currentWeekName = ev.week;
      }
    }
  }

  return {
    ...clonedCalendar,
    today: todayStr,
    activeSemesterId: activeSemester?.id || null,
    activeSemesterName: activeSemester?.termName || null,
    currentWeek: currentWeekName || "الأسبوع الجاري",
    nextUpcomingMilestone: nextUpcomingEvent,
  };
}

/**
 * GET /api/calendar
 * Returns academic calendar with real-time active semester milestones.
 */
router.get("/", async (req, res) => {
  try {
    let calendarData = await getAcademicCalendar();

    if (!calendarData) {
      console.log(
        "🌐 التقويم الأكاديمي غير مخزن، جاري سحبه حياً من موقع الجامعة...",
      );
      calendarData = await scrapeAcademicCalendar();
      await saveAcademicCalendar(calendarData);
    }

    const enriched = enrichCalendarWithActiveMilestones(calendarData);
    res.set("Cache-Control", "public, max-age=3600, stale-while-revalidate=300");
    return res.json({
      success: true,
      ...enriched,
    });
  } catch (err) {
    console.error("❌ خطأ في جلب التقويم الأكاديمي:", err.message);
    return res.status(500).json({
      success: false,
      error: "تعذر استرجاع التقويم الأكاديمي.",
      ...(process.env.NODE_ENV === "production"
        ? {}
        : { message: err.message }),
    });
  }
});

/**
 * POST /api/calendar/sync
 * Forces a fresh re-scrape of the academic calendar from PTUK official site.
 * Protected by sync rate limiter and admin authentication.
 */
router.post(
  "/sync",
  syncLimiter,
  authenticateStudentSession,
  requireAdminAuth,
  async (req, res) => {
    try {
      console.log("🔄 جاري تحديث التقويم الأكاديمي من موقع خضوري الرسمي...");
      const freshCalendar = await scrapeAcademicCalendar();
      await saveAcademicCalendar(freshCalendar);
      const enriched = enrichCalendarWithActiveMilestones(freshCalendar);

      return res.json({
        success: true,
        message: "تم تحديث التقويم الأكاديمي بنجاح من خضوري.",
        ...enriched,
      });
    } catch (err) {
      console.error("❌ فشل تحديث التقويم الأكاديمي:", err.message);
      return res.status(500).json({
        success: false,
        error: "فشل تحديث التقويم الأكاديمي من موقع الجامعة.",
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { message: err.message }),
      });
    }
  },
);

/**
 * GET /api/calendar/tuition-fees
 * Returns official university tuition rates and fee breakdown calculator.
 */
router.get(
  "/tuition-fees",
  validateQuery(tuitionFeesQuerySchema),
  (req, res) => {
    try {
      const { major, credits, freshman, exchangeRate } = req.query;

      const isFreshman = freshman === "true" || freshman === "1";

      const calculation = calculateSemesterTuition({
        majorName: major,
        credits,
        isFreshman,
        customExchangeRate: exchangeRate ?? null,
      });

      res.set(
        "Cache-Control",
        "public, max-age=3600, stale-while-revalidate=300",
      );
      return res.json({
        success: true,
        officialFixedFees: OFFICIAL_FIXED_FEES,
        ratesByMajor: OFFICIAL_TUITION_RATES,
        calculation,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: "تعذر حساب الرسوم الدراسية.",
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { message: err.message }),
      });
    }
  },
);

export default router;
