import { useState, useCallback } from "react";
import {
  PlanKey,
  RegistrationExecutionSummary,
  RegistrationPlan,
  SeatWatcherItem,
  loadSeatWatchList,
  saveSeatWatchList,
} from "../../core/semesterRegistration";
import {
  checkSeatsAvailability,
  snipeCheck,
} from "../../services/registrationService";
import { useRealtimeRegistrationStream } from "../../hooks/useRealtimeRegistrationStream";
import {
  type RegistrationCourse,
  resolveSemesterCode,
} from "./registrationHelpers";
import { formatSectionBlocksText } from "./catalogMergeHelpers";

interface UseSeatWatcherParams {
  isOnline: boolean;
  studentId: string;
  isLiveMode: boolean;
  livePassword: string;
  selectedSemester: string;
  plans: Record<PlanKey, RegistrationPlan>;
  currentPlan: RegistrationPlan;
  courseMap: Map<string, RegistrationCourse>;
  addAuditLog: (
    message: string,
    type?: "info" | "success" | "warning" | "error",
  ) => void;
  showToast: (msg: string) => void;
  onRegistrationResult: (
    summary: RegistrationExecutionSummary,
    sourcePlans: Record<PlanKey, RegistrationPlan>,
    fallbackPlan: RegistrationPlan,
  ) => void;
  resetIdempotencyKey: () => void;
}

export function useSeatWatcher({
  isOnline,
  studentId,
  isLiveMode,
  livePassword,
  selectedSemester,
  plans,
  currentPlan,
  courseMap,
  addAuditLog,
  showToast,
  onRegistrationResult,
  resetIdempotencyKey,
}: UseSeatWatcherParams) {
  const [seatWatchList, setSeatWatchList] = useState<SeatWatcherItem[]>(() =>
    loadSeatWatchList(),
  );
  const [isCheckingSeats, setIsCheckingSeats] = useState(false);
  const [autoSnipeEnabled, setAutoSnipeEnabled] = useState(false);
  const [lastSeatAnnouncement, setLastSeatAnnouncement] = useState("");

  const notifySeatOpened = useCallback(
    (titleDetail?: string) => {
      const msg = titleDetail
        ? `تنبيه: شغر مقعد جديد في ${titleDetail}!`
        : "تنبيه: تم شغر مقعد جديد في إحدى الشعب المراقبة!";
      addAuditLog(msg, "success");
      showToast(msg);
      setLastSeatAnnouncement(msg);

      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification("جامعة فلسطين التقنية - خضوري", {
            body: `${msg} يمكنك التسجيل الآن.`,
            icon: "/favicon.ico",
          });
        } catch {
          // Ignore browser notification errors
        }
      }
    },
    [addAuditLog, showToast],
  );

  const {
    isConnected: isStreamConnected,
    errorCount: streamErrorCount,
    reconnect: reconnectStream,
  } = useRealtimeRegistrationStream({
    enabled: isOnline,
    onSeatUpdate: (data) => {
      const openedSeats = Array.isArray(data?.openedSeats)
        ? data.openedSeats
        : [];
      if (openedSeats.length === 0) return;

      let matchedOpen = false;
      let openedTitle = "";
      setSeatWatchList((prev) => {
        const next = prev.map((item) => {
          const match = openedSeats.find(
            (s: any) =>
              String(s.courseCode).trim() === item.courseId &&
              String(s.sec).trim() === String(item.section).trim(),
          );
          if (!match) return item;
          const isAvail =
            !match.isFull &&
            (typeof match.available === "number" ? match.available > 0 : true);
          if (isAvail && !item.isAvailable) {
            matchedOpen = true;
            openedTitle = `${item.courseName} (شعبة ${item.section})`;
          }
          return {
            ...item,
            capacity:
              typeof match.capacity === "number" ? match.capacity : undefined,
            registered:
              typeof match.registered === "number"
                ? match.registered
                : undefined,
            available:
              typeof match.available === "number" ? match.available : undefined,
            isAvailable: isAvail,
            lastChecked: new Date().toLocaleTimeString("ar-EG"),
          };
        });
        saveSeatWatchList(next);
        return next;
      });

      if (matchedOpen) {
        notifySeatOpened(openedTitle);
      }
    },
  });

  const ensureNotificationPermissionOnDemand = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "default") {
      try {
        const res = await Notification.requestPermission();
        if (res === "granted") {
          showToast("تم تفعيل إشعارات المقاعد لتنبيهك فوراً عند شغر مقعد.");
          addAuditLog(
            "تفعيل إشعارات المتصفح التلقائية لمراقبة المقاعد",
            "success",
          );
        }
      } catch {
        // Ignore permission error
      }
    }
  };

  const handleCheckWatchedSeats = async () => {
    if (seatWatchList.length === 0) return;
    await ensureNotificationPermissionOnDemand();
    setIsCheckingSeats(true);
    setLastSeatAnnouncement("جاري فحص سعة الشعب المراقبة...");

    try {
      const targetSeats = seatWatchList.map((i) => ({
        courseCode: i.courseId,
        sec: i.section,
        courseName: i.courseName,
      }));
      const semCode = resolveSemesterCode(selectedSemester);

      let seatOpened = false;
      let openedTitle = "";
      let updated: SeatWatcherItem[] = seatWatchList;

      try {
        const snipeRes = await snipeCheck({
          studentId: studentId || "demo-student",
          password: isLiveMode ? livePassword : undefined,
          targetSeats,
          autoExecute: autoSnipeEnabled,
          plan: currentPlan,
          semester: semCode,
          demoMode: !isLiveMode,
        });

        const snipeSeats = Array.isArray(snipeRes.seats)
          ? snipeRes.seats
          : Array.isArray(snipeRes.openedSeats)
            ? snipeRes.openedSeats
            : [];

        updated = seatWatchList.map((item) => {
          const match = snipeSeats.find(
            (s) =>
              String(s.courseCode).trim() === item.courseId &&
              String(s.sec).trim() === String(item.section).trim(),
          );
          if (!match) return item;
          const isAvail =
            !match.isFull &&
            (typeof match.available === "number" ? match.available > 0 : true);
          if (isAvail && !item.isAvailable) {
            seatOpened = true;
            openedTitle = `${item.courseName} (شعبة ${item.section})`;
          }
          return {
            ...item,
            capacity:
              typeof match.capacity === "number" ? match.capacity : undefined,
            registered:
              typeof match.registered === "number"
                ? match.registered
                : undefined,
            available:
              typeof match.available === "number" ? match.available : undefined,
            isAvailable: isAvail,
            lastChecked: new Date().toLocaleTimeString("ar-EG"),
          };
        });

        if (snipeRes.registrationResult) {
          if (
            String(snipeRes.registrationResult.status) === "completed" ||
            String(snipeRes.registrationResult.status) === "rolled_back"
          ) {
            resetIdempotencyKey();
          }
          onRegistrationResult(snipeRes.registrationResult, plans, currentPlan);
        }
      } catch {
        const courseCodes = Array.from(
          new Set(seatWatchList.map((i) => i.courseId)),
        );
        const results = await checkSeatsAvailability(courseCodes);
        const resultMap = new Map(results.map((r) => [r.code, r]));

        updated = seatWatchList.map((item) => {
          const course = resultMap.get(item.courseId);
          const sec = course?.sections.find(
            (s) => String(s.sec).trim() === String(item.section).trim(),
          );
          if (!sec) return item;
          const avail = typeof sec.available === "number" ? sec.available : 0;
          const isAvail = !sec.isFull && avail > 0;
          if (isAvail && !item.isAvailable) {
            seatOpened = true;
            openedTitle = `${item.courseName} (شعبة ${item.section})`;
          }
          return {
            ...item,
            capacity: sec.capacity,
            registered: sec.registered,
            available: sec.available,
            isAvailable: isAvail,
            lastChecked: new Date().toLocaleTimeString("ar-EG"),
          };
        });
      }

      setSeatWatchList(updated);
      saveSeatWatchList(updated);

      if (seatOpened) {
        notifySeatOpened(openedTitle);
      } else {
        const msg =
          "اكتمل فحص مقاعد المراقبة: لا توجد مقاعد شاغرة جديدة حالياً.";
        addAuditLog(msg, "info");
        setLastSeatAnnouncement(msg);
      }
    } finally {
      setIsCheckingSeats(false);
    }
  };

  const handleAddWatchedSection = (courseId: string, section: string) => {
    void ensureNotificationPermissionOnDemand();
    const course = courseMap.get(courseId);
    if (!course) return;

    const secObj = course.sections?.find(
      (s) => String(s.sec).trim() === String(section).trim(),
    );
    const hasCap =
      typeof secObj?.capacity === "number" &&
      Number.isFinite(secObj.capacity) &&
      typeof secObj?.registered === "number" &&
      Number.isFinite(secObj.registered);

    const cap = hasCap ? (secObj!.capacity as number) : undefined;
    const reg = hasCap ? (secObj!.registered as number) : undefined;
    const avail =
      cap !== undefined && reg !== undefined
        ? Math.max(0, cap - reg)
        : undefined;
    const isAvail = avail !== undefined ? avail > 0 : false;

    const existingIndex = seatWatchList.findIndex(
      (i) => i.courseId === courseId && i.section === section,
    );

    if (existingIndex >= 0) {
      const updatedList = [...seatWatchList];
      const current = updatedList[existingIndex];
      if (current) {
        updatedList[existingIndex] = {
          ...current,
          capacity: cap ?? current.capacity,
          registered: reg ?? current.registered,
          available: avail ?? current.available,
          isAvailable: avail !== undefined ? isAvail : current.isAvailable,
          lastChecked: new Date().toLocaleTimeString("ar-EG"),
        };
      }
      setSeatWatchList(updatedList);
      saveSeatWatchList(updatedList);
      showToast("تم تحديث بيانات الشعبة في قائمة المراقبة.");
      return;
    }

    const newItem: SeatWatcherItem = {
      courseId,
      courseName: course.name,
      section,
      instructor: secObj?.instructor,
      timeText: secObj ? formatSectionBlocksText(secObj) : undefined,
      capacity: cap,
      registered: reg,
      available: avail,
      isAvailable: isAvail,
      lastChecked: new Date().toLocaleTimeString("ar-EG"),
    };

    const nextList = [newItem, ...seatWatchList];
    setSeatWatchList(nextList);
    saveSeatWatchList(nextList);
    setLastSeatAnnouncement(
      `تمت إضافة ${course.name} شعبة ${section} إلى قائمة المراقبة.`,
    );
    showToast(`تمت إضافة شعبة ${section} لمساق ${course.name} إلى المراقبة`);
  };

  const handleRemoveWatchedSection = (courseId: string, section: string) => {
    const nextList = seatWatchList.filter(
      (i) => !(i.courseId === courseId && i.section === section),
    );
    setSeatWatchList(nextList);
    saveSeatWatchList(nextList);
    setLastSeatAnnouncement("تمت إزالة الشعبة من قائمة المراقبة.");
  };

  return {
    seatWatchList,
    isCheckingSeats,
    autoSnipeEnabled,
    setAutoSnipeEnabled,
    lastSeatAnnouncement,
    isStreamConnected,
    streamErrorCount,
    reconnectStream,
    handleCheckWatchedSeats,
    handleAddWatchedSection,
    handleRemoveWatchedSection,
  };
}
