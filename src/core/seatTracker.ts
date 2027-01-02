export interface TrackedSeat {
  courseCode: string;
  courseName: string;
  sec: string; // Specific section like "1", "2" or "all" for all closed sections
  instructor?: string;
  room?: string;
  time?: string;
  lastKnownSeats?: number;
  registered?: number | null;
  capacity?: number | null;
  isFull: boolean;
  trackedAt: string;
}

export interface SectionCapacityDetails {
  registered: number | null;
  capacity: number | null;
  available: number | null;
  isFull: boolean;
  label: string; // e.g. "40 / 40 طالب" or "غير محدد"
}

export interface NotificationSettings {
  webPushEnabled: boolean;
}

const STORAGE_SEATS_KEY = "ptuk_tracked_seats_v1";
const STORAGE_NOTIF_KEY = "ptuk_notif_settings_v1";

/**
 * Checks whether a given section status indicates that it is closed or full.
 * In PTUK portal: 'مغلقة', 'مغلق', 'ممتلئة', etc.
 * Missing/empty status defaults to false (never flag unknown sections as closed).
 */
export function isSectionClosed(status?: string): boolean {
  if (!status || !status.trim()) return false;
  const s = status.trim().toLowerCase();
  if (
    s.includes("مفتوح") ||
    s.includes("متاح") ||
    s.includes("open") ||
    s.includes("شاغر") ||
    s === "available"
  ) {
    return false;
  }
  return (
    s.includes("مغلق") ||
    s.includes("ممتلئ") ||
    s.includes("closed") ||
    s.includes("full") ||
    s.includes("لا يوجد")
  );
}

/**
 * Computes or retrieves authentic student count and capacity for a section.
 * Never fabricates capacity (e.g. 40) when portal capacity data is unavailable.
 */
export function getSectionCapacityDetails(
  section: {
    sec?: string;
    status?: string;
    capacity?: number | null;
    registered?: number | null;
  },
  _courseCode?: string,
): SectionCapacityDetails {
  const knownCap =
    typeof section.capacity === "number" &&
    Number.isFinite(section.capacity) &&
    section.capacity > 0
      ? section.capacity
      : null;

  // 1. If status string explicitly contains ratio numbers like "38/40" or "40/40"
  if (section.status) {
    const match = section.status.match(/(\d+)\s*[/\\-]\s*(\d+)/);
    if (match && match[1] !== undefined && match[2] !== undefined) {
      const reg = parseInt(match[1], 10);
      const parsedCap = parseInt(match[2], 10);
      const cap = parsedCap > 0 ? parsedCap : knownCap;
      const available = cap !== null ? Math.max(0, cap - reg) : null;
      const isFull =
        (cap !== null && reg >= cap) || isSectionClosed(section.status);
      return {
        registered: reg,
        capacity: cap,
        available,
        isFull,
        label: cap !== null ? `${reg} / ${cap} طالب` : "غير محدد",
      };
    }
  }

  const closed = isSectionClosed(section.status);

  // 2. If registered count is explicitly provided
  if (
    typeof section.registered === "number" &&
    Number.isFinite(section.registered) &&
    section.registered >= 0
  ) {
    const reg = section.registered;
    if (knownCap !== null) {
      const available = Math.max(0, knownCap - reg);
      const isFull = reg >= knownCap || closed;
      return {
        registered: reg,
        capacity: knownCap,
        available,
        isFull,
        label: `${reg} / ${knownCap} طالب`,
      };
    }
    return {
      registered: reg,
      capacity: null,
      available: null,
      isFull: closed,
      label: closed ? "مغلقة (السعة غير محددة)" : "مفتوحة (السعة غير محددة)",
    };
  }

  // 3. If capacity is known without registered count
  if (knownCap !== null) {
    if (closed) {
      return {
        registered: knownCap,
        capacity: knownCap,
        available: 0,
        isFull: true,
        label: `${knownCap} / ${knownCap} طالب`,
      };
    }
    return {
      registered: 0,
      capacity: knownCap,
      available: knownCap,
      isFull: false,
      label: "مفتوحة (شواغر متاحة)",
    };
  }

  // 4. Capacity and registered count are both unknown: return null without fabricating 40
  return {
    registered: null,
    capacity: null,
    available: null,
    isFull: closed,
    label: closed ? "مغلقة (السعة غير محددة)" : "غير محدد",
  };
}

export function getTrackedSeats(): TrackedSeat[] {
  if (typeof window === "undefined" || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_SEATS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isSectionTracked(courseCode: string, sec: string): boolean {
  const current = getTrackedSeats();
  return current.some(
    (s) => s.courseCode === courseCode && (s.sec === sec || s.sec === "all"),
  );
}

export function isCourseTracked(courseCode: string): boolean {
  const current = getTrackedSeats();
  return current.some((s) => s.courseCode === courseCode);
}

export function getTrackedSectionsForCourse(courseCode: string): TrackedSeat[] {
  const current = getTrackedSeats();
  return current.filter((s) => s.courseCode === courseCode);
}

function safeSetStorage(key: string, value: string): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore quota exceeded or storage error
  }
}

export function toggleTrackSection(
  courseCode: string,
  courseName: string,
  sec: string,
  instructor?: string,
  room?: string,
  isFull = true,
  registered?: number | null,
  capacity?: number | null,
): boolean {
  const current = getTrackedSeats();
  const exists = current.some(
    (s) => s.courseCode === courseCode && s.sec === sec,
  );

  let next: TrackedSeat[];
  let isNowTracked: boolean;

  if (exists) {
    next = current.filter(
      (s) => !(s.courseCode === courseCode && s.sec === sec),
    );
    isNowTracked = false;
  } else {
    next = [
      ...current,
      {
        courseCode,
        courseName,
        sec,
        instructor,
        room,
        isFull,
        registered: registered ?? undefined,
        capacity: capacity ?? undefined,
        trackedAt: new Date().toISOString(),
      },
    ];
    isNowTracked = true;
  }

  safeSetStorage(STORAGE_SEATS_KEY, JSON.stringify(next));

  return isNowTracked;
}

export function removeTrackedSection(courseCode: string, sec: string): void {
  const current = getTrackedSeats();
  const next = current.filter(
    (s) => !(s.courseCode === courseCode && s.sec === sec),
  );
  safeSetStorage(STORAGE_SEATS_KEY, JSON.stringify(next));
}

export function trackMultipleSections(
  items: Array<{
    courseCode: string;
    courseName: string;
    sec: string;
    instructor?: string;
    room?: string;
    isFull?: boolean;
    registered?: number | null;
    capacity?: number | null;
  }>,
): number {
  const current = getTrackedSeats();
  const existingKeys = new Set(current.map((s) => `${s.courseCode}-${s.sec}`));
  const toAdd: TrackedSeat[] = [];

  for (const item of items) {
    const key = `${item.courseCode}-${item.sec}`;
    if (!existingKeys.has(key)) {
      toAdd.push({
        courseCode: item.courseCode,
        courseName: item.courseName,
        sec: item.sec,
        instructor: item.instructor,
        room: item.room,
        isFull: item.isFull ?? true,
        registered: item.registered ?? undefined,
        capacity: item.capacity ?? undefined,
        trackedAt: new Date().toISOString(),
      });
      existingKeys.add(key);
    }
  }

  if (toAdd.length > 0) {
    const next = [...current, ...toAdd];
    safeSetStorage(STORAGE_SEATS_KEY, JSON.stringify(next));
  }

  return toAdd.length;
}

export function getNotificationSettings(): NotificationSettings {
  if (typeof window === "undefined" || !window.localStorage) {
    return { webPushEnabled: false };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_NOTIF_KEY);
    return raw ? JSON.parse(raw) : { webPushEnabled: false };
  } catch {
    return { webPushEnabled: false };
  }
}

export function saveNotificationSettings(settings: NotificationSettings): void {
  safeSetStorage(STORAGE_NOTIF_KEY, JSON.stringify(settings));
}

export async function requestWebPushPermission(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  try {
    const permission = await Notification.requestPermission();
    return permission === "granted";
  } catch {
    return false;
  }
}

/**
 * Checks and actively prompts for browser notification permission if not yet granted.
 * Returns "granted", "denied", or "unsupported".
 */
export async function ensureNotificationPermission(): Promise<
  "granted" | "denied" | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") {
    return "granted";
  }
  if (Notification.permission === "default") {
    try {
      const res = await Notification.requestPermission();
      return res === "granted" ? "granted" : "denied";
    } catch {
      return "denied";
    }
  }
  return "denied";
}

export function playNotificationSound(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Audio autoplay might be suspended by browser policies until user interacts
  }
}

export function sendBrowserNotification(title: string, body: string): boolean {
  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      playNotificationSound();
      new Notification(title, {
        body,
        icon: "/favicon.svg",
        badge: "/favicon.svg",
        tag: `ptuk-seat-${Date.now()}`,
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export interface NewlyOpenedSeatAlert {
  courseCode: string;
  courseName: string;
  sec: string;
  instructor?: string;
}

/**
 * Compares locally tracked closed sections against freshly loaded catalog data.
 * Whenever a previously closed tracked section is now open, marks it as open
 * (to avoid duplicate alerts), fires a browser notification if permitted, and
 * returns the newly opened alerts for in-app display.
 */
export function checkTrackedSeatsAgainstCatalog(
  catalogCourses: Array<{
    id: string;
    name?: string;
    sections?: Array<{
      sec: string;
      status?: string;
      instructor?: string;
    }>;
  }>,
): NewlyOpenedSeatAlert[] {
  if (!Array.isArray(catalogCourses) || catalogCourses.length === 0) return [];
  const tracked = getTrackedSeats();
  if (tracked.length === 0) return [];

  const catalogById = new Map(catalogCourses.map((c) => [c.id, c]));
  const newlyOpened: NewlyOpenedSeatAlert[] = [];
  let changed = false;

  const updated = tracked.map((item) => {
    if (!item.isFull) return item;
    const course = catalogById.get(item.courseCode);
    if (!course || !Array.isArray(course.sections) || course.sections.length === 0) {
      return item;
    }

    if (item.sec === "all") {
      const openSec = course.sections.find((s) => !isSectionClosed(s.status));
      if (openSec) {
        changed = true;
        newlyOpened.push({
          courseCode: item.courseCode,
          courseName: item.courseName || course.name || item.courseCode,
          sec: openSec.sec,
          instructor: openSec.instructor,
        });
        return { ...item, isFull: false };
      }
      return item;
    }

    const targetSec = course.sections.find(
      (s) => String(s.sec) === String(item.sec),
    );
    if (targetSec && !isSectionClosed(targetSec.status)) {
      changed = true;
      newlyOpened.push({
        courseCode: item.courseCode,
        courseName: item.courseName || course.name || item.courseCode,
        sec: targetSec.sec,
        instructor: targetSec.instructor || item.instructor,
      });
      return { ...item, isFull: false };
    }

    return item;
  });

  if (changed && typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_SEATS_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage write error
    }
  }

  for (const alert of newlyOpened) {
    sendBrowserNotification(
      `مقعد متاح الآن: ${alert.courseName}`,
      `الشعبة ${alert.sec} لمادة ${alert.courseName} أصبحت مفتوحة في آخر تحديث للشعب!`,
    );
  }

  return newlyOpened;
}

export async function autoRequestAndNotify(
  courseName: string,
  sec: string,
): Promise<boolean> {
  const perm = await ensureNotificationPermission();
  if (perm === "granted") {
    saveNotificationSettings({
      ...getNotificationSettings(),
      webPushEnabled: true,
    });
    sendBrowserNotification(
      "تم حفظ تتبع الشعبة المغلقة",
      sec === "all"
        ? `سيتم تنبيهك تلقائياً عند أول تحديث للشعب يظهر فيه مقعد مفتوح لمادة ${courseName}.`
        : `سيتم تنبيهك تلقائياً عند أول تحديث للشعب يظهر فيه مقعد مفتوح في شعبة ${sec} لمادة ${courseName}.`,
    );
    return true;
  }
  return false;
}
