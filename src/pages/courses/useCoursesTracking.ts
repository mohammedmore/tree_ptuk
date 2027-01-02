import { useState, useEffect, useMemo, useCallback } from "react";
import type { Course } from "../../data";
import {
  getTrackedSeats,
  toggleTrackSection,
  removeTrackedSection,
  requestWebPushPermission,
  sendBrowserNotification,
  ensureNotificationPermission,
  isSectionClosed,
  getSectionCapacityDetails,
  checkTrackedSeatsAgainstCatalog,
  type TrackedSeat,
} from "../../core/seatTracker";
import {
  fetchCourses,
  fetchCoursesByCodes,
} from "../../services/courseService";
import type {
  CatalogCourse,
  CatalogSection,
} from "../../services/scheduleSolver";

export function useCoursesTracking(expandedCourseId: string | null) {
  const [trackedList, setTrackedList] = useState<TrackedSeat[]>(() =>
    getTrackedSeats(),
  );
  const [selectedCourseForTracking, setSelectedCourseForTracking] =
    useState<Course | null>(null);
  const [catalogCourseForTracking, setCatalogCourseForTracking] =
    useState<CatalogCourse | null>(null);
  const [isLoadingSections, setIsLoadingSections] = useState(false);
  const [webPushNotice, setWebPushNotice] = useState("");
  const [permissionWarning, setPermissionWarning] = useState<string | null>(
    null,
  );
  const [catalogMap, setCatalogMap] = useState<Record<string, CatalogCourse>>(
    {},
  );

  const trackedMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    trackedList.forEach((s) => {
      map[s.courseCode] = true;
    });
    return map;
  }, [trackedList]);

  useEffect(() => {
    let cancelled = false;
    fetchCourses()
      .then((catalogCourses) => {
        if (cancelled) return;
        const map: Record<string, CatalogCourse> = {};
        for (const c of catalogCourses) {
          if (c && c.id) map[c.id] = c;
        }
        setCatalogMap(map);

        const newlyOpened = checkTrackedSeatsAgainstCatalog(catalogCourses);
        if (newlyOpened.length > 0) {
          setTrackedList(getTrackedSeats());
          const first = newlyOpened[0];
          setWebPushNotice(
            newlyOpened.length === 1 && first
              ? `مقعد متاح الآن: ${first.courseName} (شعبة ${first.sec}) أصبحت مفتوحة في آخر تحديث للشعب!`
              : `أصبحت ${newlyOpened.length} شعب كنت تتابعها مفتوحة الآن في آخر تحديث للشعب!`,
          );
          setTimeout(() => setWebPushNotice(""), 8000);
        }
      })
      .catch((err) => {
        console.warn("Could not load catalog courses:", err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!expandedCourseId || catalogMap[expandedCourseId]) return;
    let cancelled = false;
    fetchCoursesByCodes([expandedCourseId])
      .then((res) => {
        if (!cancelled && res.length > 0 && res[0]) {
          const loaded = res[0];
          setCatalogMap((prev) => ({ ...prev, [expandedCourseId]: loaded }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [expandedCourseId, catalogMap]);

  useEffect(() => {
    if (!selectedCourseForTracking) {
      setCatalogCourseForTracking(null);
      return;
    }
    let cancelled = false;
    setIsLoadingSections(true);
    fetchCoursesByCodes([selectedCourseForTracking.id])
      .then((res) => {
        if (!cancelled) {
          setCatalogCourseForTracking(res.length > 0 ? (res[0] ?? null) : null);
        }
      })
      .catch((err) => {
        console.error("Failed to load sections for tracking:", err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSections(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCourseForTracking]);

  const isAllSectionsTracked = useCallback(
    (courseCode: string) =>
      trackedList.some((s) => s.courseCode === courseCode && s.sec === "all"),
    [trackedList],
  );

  const isSpecificSectionTracked = useCallback(
    (courseCode: string, sec: string | number) =>
      trackedList.some(
        (s) =>
          s.courseCode === courseCode &&
          (String(s.sec) === String(sec) || s.sec === "all"),
      ),
    [trackedList],
  );

  const requestPermissionForTracking = async (
    courseName: string,
    secLabel: string,
  ): Promise<boolean> => {
    const perm = await ensureNotificationPermission();
    if (perm === "granted") {
      sendBrowserNotification(
        "تم حفظ تتبع الشعبة المغلقة",
        `سيتم تنبيهك تلقائياً عند أول تحديث للشعب يظهر فيه مقعد مفتوح في ${secLabel} لمادة ${courseName}.`,
      );
      setPermissionWarning(null);
      return true;
    }
    if (perm === "denied") {
      setPermissionWarning(
        "إشعارات المتصفح محظورة. لتصلك تنبيهات المقاعد المغلقة فور فتحها، يرجى النقر على إعدادات الموقع وتغيير 'الإشعارات' إلى 'سماح'.",
      );
      return false;
    }
    setPermissionWarning("متصفحك الحالي لا يدعم إشعارات الويب المباشرة.");
    return false;
  };

  const handleToggleAllClosedSections = async (c: Course) => {
    if (!isAllSectionsTracked(c.id)) {
      const sections = catalogCourseForTracking?.sections || [];
      const closedSecs = sections.filter((s) => isSectionClosed(s.status));
      if (sections.length > 0 && closedSecs.length === 0) {
        setWebPushNotice(
          "جميع شعب هذا المساق مفتوحة حالياً (لا توجد شعب مغلقة بحاجة للمراقبة)!",
        );
        setTimeout(() => setWebPushNotice(""), 4000);
        return;
      }
      await requestPermissionForTracking(c.name, "الشعب المغلقة");
      toggleTrackSection(
        c.id,
        c.name,
        "all",
        "جميع الشعب المغلقة",
        undefined,
        true,
      );
    } else {
      removeTrackedSection(c.id, "all");
    }
    setTrackedList(getTrackedSeats());
  };

  const handleToggleSpecificSection = async (
    c: Course,
    section: CatalogSection,
  ) => {
    if (!isSectionClosed(section.status)) {
      setWebPushNotice(
        "هذه الشعبة مفتوحة ومتاحة للتسجيل بالفعل (لا تحتاج لمراقبة المقاعد).",
      );
      setTimeout(() => setWebPushNotice(""), 3500);
      return;
    }
    if (!isSpecificSectionTracked(c.id, section.sec)) {
      await requestPermissionForTracking(c.name, `شعبة ${section.sec}`);
    }
    const capInfo = getSectionCapacityDetails(section, c.id);
    toggleTrackSection(
      c.id,
      c.name,
      section.sec,
      section.instructor || "غير محدد",
      section.room || "غير محددة",
      true,
      capInfo.registered,
      capInfo.capacity,
    );
    setTrackedList(getTrackedSeats());
  };

  const handleEnableWebPush = async () => {
    const granted = await requestWebPushPermission();
    if (granted) {
      sendBrowserNotification(
        "تم تفعيل تنبيهات المقاعد الفورية بنجاح!",
        "ستصلك إشعارات فورية على شاشتك عند فتح أي مقعد شاغر في الشعب المغلقة التي تتابعها.",
      );
      setWebPushNotice(
        "تم تفعيل إشعارات المتصفح بنجاح وتم إرسال إشعار تجريبي لشاشتك!",
      );
      setPermissionWarning(null);
    } else {
      setWebPushNotice(
        "تعذر تفعيل الإشعارات. يرجى السماح بالإشعارات من إعدادات المتصفح.",
      );
      setPermissionWarning(
        "إشعارات المتصفح محظورة. يرجى تغيير إعداد 'الإشعارات' في المتصفح إلى 'سماح'.",
      );
    }
    setTimeout(() => setWebPushNotice(""), 4500);
  };

  const handleTestBrowserNotification = async () => {
    const granted = await requestWebPushPermission();
    if (granted) {
      sendBrowserNotification(
        "تجربة إشعار المتصفح المباشر",
        "تنبيهات المتصفح تعمل بنجاح! هكذا سيصلك إشعار منبثق فوري عند توفر مقعد شاغر في أي شعبة مغلقة تتابعها.",
      );
      setWebPushNotice("تم إرسال إشعار تجريبي لشاشتك مع صوت التنبيه!");
      setPermissionWarning(null);
    } else {
      setPermissionWarning(
        "يرجى السماح بالإشعارات في المتصفح لتتمكن من تلقي التنبيهات المنبثقة على شاشتك.",
      );
    }
    setTimeout(() => setWebPushNotice(""), 4500);
  };

  return {
    trackedList,
    setTrackedList,
    trackedMap,
    selectedCourseForTracking,
    setSelectedCourseForTracking,
    catalogCourseForTracking,
    isLoadingSections,
    webPushNotice,
    permissionWarning,
    setPermissionWarning,
    catalogMap,
    isAllSectionsTracked,
    isSpecificSectionTracked,
    handleToggleAllClosedSections,
    handleToggleSpecificSection,
    handleEnableWebPush,
    handleTestBrowserNotification,
  };
}
