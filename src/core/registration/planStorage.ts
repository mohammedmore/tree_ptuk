import type { PlanKey, RegistrationPlan, SeatWatcherItem } from "./types";

const STORAGE_PLANS_PREFIX = "ptuk_registration_plans_v1_";
const SEAT_WATCHER_STORAGE_KEY = "ptuk_seat_watcher_items_v1";
const PLAN_SNAPSHOT_PREFIX = "ptuk_reg_plan_snapshot_v1_";
export const DEFAULT_CREDIT_HOUR_COST = 25; // Standard bachelor credit cost in JOD

/**
 * Storage key for semester registration plans.
 */
export function getRegistrationPlansStorageKey(semester: string): string {
  return `${STORAGE_PLANS_PREFIX}${semester.replace(/\s+/g, "_")}`;
}

/**
 * Creates default empty 3-plan structure.
 */
export function createDefaultRegistrationPlans(): Record<
  PlanKey,
  RegistrationPlan
> {
  return {
    A: {
      id: "A",
      title: "الخطة (أ) - الخطة الأساسية",
      description: "الجدول المثالي المفضل بأفضل أوقات المحاضرات والدكاترة",
      items: [],
      totalCredits: 0,
      estimatedTuition: 0,
    },
    B: {
      id: "B",
      title: "الخطة (ب) - البديل الأول",
      description: "شعب ومواعيد بديلة في حال امتلاء إحدى شعب الخطة الأولى",
      items: [],
      totalCredits: 0,
      estimatedTuition: 0,
    },
    C: {
      id: "C",
      title: "الخطة (ج) - خطة الطوارئ",
      description:
        "خيارات احتياطية إضافية لضمان تثبيت الساعات المطلوبة بدون ضياع الفصل",
      items: [],
      totalCredits: 0,
      estimatedTuition: 0,
    },
  };
}

/**
 * Recalculates total credits and estimated tuition for a plan.
 */
export function recalculatePlanMetrics(
  plan: RegistrationPlan,
  hourlyRate = DEFAULT_CREDIT_HOUR_COST,
): RegistrationPlan {
  const safeRate =
    typeof hourlyRate === "number" &&
    Number.isFinite(hourlyRate) &&
    hourlyRate >= 0
      ? hourlyRate
      : DEFAULT_CREDIT_HOUR_COST;
  const items = Array.isArray(plan?.items) ? plan.items : [];
  const totalCredits = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item?.credits) || 0),
    0,
  );
  const estimatedTuition = totalCredits * safeRate;
  return {
    ...plan,
    items,
    totalCredits,
    estimatedTuition,
  };
}

/**
 * Loads registration plans from localStorage or returns default template.
 */
export function loadRegistrationPlans(
  semester: string,
): Record<PlanKey, RegistrationPlan> {
  const defaults = createDefaultRegistrationPlans();
  if (typeof window === "undefined" || !window.localStorage) {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(
      getRegistrationPlansStorageKey(semester),
    );
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return {
          A: recalculatePlanMetrics(parsed.A || defaults.A),
          B: recalculatePlanMetrics(parsed.B || defaults.B),
          C: recalculatePlanMetrics(parsed.C || defaults.C),
        };
      }
    }
  } catch (err) {
    console.error("Error reading registration plans from storage:", err);
  }

  return defaults;
}

/**
 * Persists registration plans to localStorage.
 */
export function saveRegistrationPlans(
  semester: string,
  plans: Partial<Record<PlanKey, RegistrationPlan>>,
): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const defaults = createDefaultRegistrationPlans();
    const prepared = {
      A: recalculatePlanMetrics(plans?.A || defaults.A),
      B: recalculatePlanMetrics(plans?.B || defaults.B),
      C: recalculatePlanMetrics(plans?.C || defaults.C),
    };
    window.localStorage.setItem(
      getRegistrationPlansStorageKey(semester),
      JSON.stringify(prepared),
    );
  } catch (err) {
    console.error("Error saving registration plans:", err);
  }
}

export function loadSeatWatchList(): SeatWatcherItem[] {
  if (typeof window === "undefined" || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SEAT_WATCHER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSeatWatchList(items: SeatWatcherItem[]): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      SEAT_WATCHER_STORAGE_KEY,
      JSON.stringify(items),
    );
  } catch (e) {
    console.error("Failed to save seat watcher list", e);
  }
}

/**
 * Saves an auto-snapshot of registration plans for emergency recovery.
 */
export function savePlanAutoSnapshot(
  semester: string,
  plans: Record<PlanKey, RegistrationPlan>,
): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const payload = {
      timestamp: Date.now(),
      plans,
    };
    window.localStorage.setItem(
      `${PLAN_SNAPSHOT_PREFIX}${semester}`,
      JSON.stringify(payload),
    );
  } catch {}
}

/**
 * Loads the latest auto-snapshot of registration plans.
 */
export function loadPlanAutoSnapshot(
  semester: string,
): { timestamp: number; plans: Record<PlanKey, RegistrationPlan> } | null {
  if (typeof window === "undefined" || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(
      `${PLAN_SNAPSHOT_PREFIX}${semester}`,
    );
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
