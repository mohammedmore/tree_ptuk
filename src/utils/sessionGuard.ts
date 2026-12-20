import {
  getStudentSessionToken,
  logoutStudent,
} from "../services/studentService";

/**
 * Enterprise Inactivity Guard
 * Protects students on shared university library and lab computers.
 * Automatically terminates session and invalidates tokens after 30 minutes of user inactivity.
 */
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  "mousedown",
  "keydown",
  "touchstart",
  "scroll",
];

let lastActivity = Date.now();
let checkInterval: ReturnType<typeof setInterval> | null = null;
let isInitialized = false;
let isLoggingOut = false;

function recordActivity(): void {
  lastActivity = Date.now();
}

export function destroySessionGuard(): void {
  if (typeof window !== "undefined") {
    ACTIVITY_EVENTS.forEach((evt) => {
      window.removeEventListener(evt, recordActivity);
    });
  }
  if (checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
  }
  isInitialized = false;
  isLoggingOut = false;
}

export function initSessionGuard(): () => void {
  if (typeof window === "undefined") return () => {};
  if (isInitialized) {
    return destroySessionGuard;
  }

  isInitialized = true;
  lastActivity = Date.now();

  ACTIVITY_EVENTS.forEach((evt) => {
    window.addEventListener(evt, recordActivity, { passive: true });
  });

  checkInterval = setInterval(() => {
    const token = getStudentSessionToken();
    if (!token) {
      lastActivity = Date.now();
      return;
    }

    if (!isLoggingOut && Date.now() - lastActivity > INACTIVITY_TIMEOUT_MS) {
      isLoggingOut = true;
      console.warn(
        "🔒 [SECURITY] Session timed out due to 30 minutes of inactivity on shared device.",
      );
      logoutStudent()
        .catch(() => {})
        .finally(() => {
          lastActivity = Date.now();
          isLoggingOut = false;
        });
    }
  }, 30 * 1000);

  return destroySessionGuard;
}
