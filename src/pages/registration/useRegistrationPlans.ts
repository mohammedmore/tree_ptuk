import { useState, useEffect, useRef, useCallback } from "react";
import type { ScheduleEntry } from "../../data";
import {
  PlanKey,
  RegistrationPlan,
  loadRegistrationPlans,
  saveRegistrationPlans,
  recalculatePlanMetrics,
  movePlanItemPriority,
  importPlansFromShareCode,
  generateRegistrationCalendarICS,
  generateShareablePlanUrl,
  savePlanAutoSnapshot,
  loadPlanAutoSnapshot,
} from "../../core/semesterRegistration";
import {
  type RegistrationCourse,
  clearPersistedIdempotencyKey,
  formatEntryTimeText,
  scheduleEntryToRegistrationBlocks,
} from "./registrationHelpers";
import {
  buildRegistrationItemFromCourse,
  convertWeeklyScheduleToRegistrationItems,
  copyPlanItemsWithAlternativeSections,
  formatSectionBlocksText,
} from "./catalogMergeHelpers";

interface UseRegistrationPlansParams {
  selectedSemester: string;
  courses: RegistrationCourse[];
  courseMap: Map<string, RegistrationCourse>;
  currentWeeklySchedule: Record<string, ScheduleEntry>;
  passedCourseIds: ReadonlySet<string>;
  addAuditLog: (
    message: string,
    type?: "info" | "success" | "warning" | "error",
  ) => void;
  showToast: (msg: string) => void;
}

export function useRegistrationPlans({
  selectedSemester,
  courses,
  courseMap,
  currentWeeklySchedule,
  passedCourseIds,
  addAuditLog,
  showToast,
}: UseRegistrationPlansParams) {
  const [activeTab, setActiveTab] = useState<PlanKey>("A");
  const [plans, setPlans] = useState<Record<PlanKey, RegistrationPlan>>(() =>
    loadRegistrationPlans(selectedSemester),
  );
  const [lastSavedTime, setLastSavedTime] = useState<string>(() =>
    new Date().toLocaleTimeString("ar-EG"),
  );

  const historyRef = useRef<Array<Record<PlanKey, RegistrationPlan>>>([plans]);
  const historyIndexRef = useRef(0);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncHistoryState = () => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
  };

  const resetIdempotencyKey = useCallback(() => {
    clearPersistedIdempotencyKey();
  }, []);

  const updatePlans = useCallback(
    (
      updater: (
        prev: Record<PlanKey, RegistrationPlan>,
      ) => Record<PlanKey, RegistrationPlan>,
      isUndoRedoAction = false,
    ) => {
      resetIdempotencyKey();
      setPlans((prev) => {
        const next = updater(prev);
        saveRegistrationPlans(selectedSemester, next);
        savePlanAutoSnapshot(selectedSemester, next);
        setLastSavedTime(new Date().toLocaleTimeString("ar-EG"));

        if (!isUndoRedoAction) {
          const newHistory = historyRef.current.slice(
            0,
            historyIndexRef.current + 1,
          );
          newHistory.push(next);
          if (newHistory.length > 30) newHistory.shift();
          historyRef.current = newHistory;
          historyIndexRef.current = newHistory.length - 1;
          syncHistoryState();
        }
        return next;
      });
    },
    [selectedSemester, resetIdempotencyKey],
  );

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current > 0) {
      resetIdempotencyKey();
      historyIndexRef.current -= 1;
      const targetState = historyRef.current[historyIndexRef.current];
      if (!targetState) return;
      setPlans(targetState);
      saveRegistrationPlans(selectedSemester, targetState);
      syncHistoryState();
      showToast("تم التراجع خطوة إلى الوراء");
      addAuditLog("تراجع عن آخر تعديل في الخطة", "info");
    }
  }, [selectedSemester, showToast, addAuditLog, resetIdempotencyKey]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      resetIdempotencyKey();
      historyIndexRef.current += 1;
      const targetState = historyRef.current[historyIndexRef.current];
      if (!targetState) return;
      setPlans(targetState);
      saveRegistrationPlans(selectedSemester, targetState);
      syncHistoryState();
      showToast("تم إعادة تطبيق التعديل");
      addAuditLog("إعادة تطبيق التعديل في الخطة", "info");
    }
  }, [selectedSemester, showToast, addAuditLog, resetIdempotencyKey]);

  // Reload plans on semester change
  useEffect(() => {
    const loaded = loadRegistrationPlans(selectedSemester);
    setPlans(loaded);
    historyRef.current = [loaded];
    historyIndexRef.current = 0;
    syncHistoryState();
  }, [selectedSemester]);

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "z" &&
        !e.shiftKey
      ) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === "y" ||
          (e.shiftKey && e.key.toLowerCase() === "z"))
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo]);

  // Cross-tab plan synchronization
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key && e.key.includes("ptuk_registration_plans")) {
        const loaded = loadRegistrationPlans(selectedSemester);
        setPlans(loaded);
        addAuditLog("مزامنة فورية لتحديثات الخطة من نافذة أخرى", "info");
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [selectedSemester, addAuditLog]);

  // URL shareCode auto-import
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const urlParams = new URLSearchParams(
        window.location.search || window.location.hash.split("?")[1] || "",
      );
      const shareCode = urlParams.get("shareCode");
      if (shareCode) {
        const imported = importPlansFromShareCode(shareCode);
        if (imported) {
          resetIdempotencyKey();
          setPlans(imported);
          saveRegistrationPlans(selectedSemester, imported);
          showToast("تم استيراد الخطة بنجاح من الرابط المشترك!");
          addAuditLog("استيراد خطة من رابط خارجي مشترك", "success");
        }
      }
    } catch {
      // Ignore malformed URL params
    }
  }, [selectedSemester, showToast, addAuditLog, resetIdempotencyKey]);

  const currentPlan = plans[activeTab];

  const handleImportFromWeeklySchedule = () => {
    if (Object.keys(currentWeeklySchedule).length === 0) {
      showToast("لا يوجد مساقات مسجلة حالياً في جدول الفصل لاستيرادها.");
      return;
    }

    const importedItems = convertWeeklyScheduleToRegistrationItems(
      currentWeeklySchedule,
      courseMap,
      formatEntryTimeText,
      scheduleEntryToRegistrationBlocks,
    );

    updatePlans((prev) => ({
      ...prev,
      [activeTab]: recalculatePlanMetrics({
        ...prev[activeTab],
        items: importedItems,
      }),
    }));

    addAuditLog(
      `تم استيراد ${importedItems.length} مساقات من الجدول الأسبوعي إلى الخطة ${activeTab}`,
      "info",
    );
    showToast(`تم استيراد ${importedItems.length} مساقات بنجاح`);
  };

  const handleCopyPlan = (from: PlanKey, to: PlanKey) => {
    updatePlans((prev) => ({
      ...prev,
      [to]: recalculatePlanMetrics({
        ...prev[to],
        items: copyPlanItemsWithAlternativeSections(
          prev[from].items,
          courseMap,
        ),
      }),
    }));
    addAuditLog(`تم نسخ المساقات من الخطة (${from}) إلى الخطة (${to})`, "info");
    showToast(`تم نسخ المواد إلى الخطة ${to}`);
  };

  const handleRemoveItem = (courseId: string) => {
    updatePlans((prev) => ({
      ...prev,
      [activeTab]: recalculatePlanMetrics({
        ...prev[activeTab],
        items: prev[activeTab].items.filter((i) => i.courseId !== courseId),
      }),
    }));
  };

  const handleMovePriority = (courseId: string, direction: "up" | "down") => {
    updatePlans((prev) => ({
      ...prev,
      [activeTab]: recalculatePlanMetrics({
        ...prev[activeTab],
        items: movePlanItemPriority(prev[activeTab].items, courseId, direction),
      }),
    }));
    addAuditLog(`تم تعديل تسلسل إرسال وأولوية المساق (${courseId})`, "info");
  };

  const handleSetReserveSection = (
    courseId: string,
    reserveSection: string,
  ) => {
    updatePlans((prev) => ({
      ...prev,
      [activeTab]: {
        ...prev[activeTab],
        items: prev[activeTab].items.map((i) =>
          i.courseId === courseId
            ? {
                ...i,
                reserveSection: reserveSection
                  ? reserveSection.trim()
                  : undefined,
              }
            : i,
        ),
      },
    }));
    if (reserveSection) {
      addAuditLog(
        `تعيين شعبة احتياطية (${reserveSection}) للمساق (${courseId})`,
        "info",
      );
      showToast(
        `تم تعيين شعبة ${reserveSection} كشعبة بديلة في حال امتلاء الأساسية.`,
      );
    } else {
      addAuditLog(`إلغاء الشعبة الاحتياطية للمساق (${courseId})`, "info");
      showToast("تم إلغاء الشعبة الاحتياطية.");
    }
  };

  const handleExportICS = () => {
    if (currentPlan.items.length === 0) {
      showToast("الخطة فارغة، يرجى إضافة مواد أولاً لتصدير جدولها.");
      return;
    }
    const icsContent = generateRegistrationCalendarICS(
      currentPlan.items,
      currentPlan.title,
    );
    const blob = new Blob([icsContent], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `جدول_${currentPlan.title.replace(/\s+/g, "_")}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      "تم تنزيل ملف التقويم (.ics) لتثبيته في تقويم هاتفك مع تنبيهات مسبقة.",
    );
    addAuditLog(`تصدير جدول ${currentPlan.title} بصيغة تقويم .ics`, "success");
  };

  const handleCopyShareLink = () => {
    const url = generateShareablePlanUrl(plans);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        showToast("تم نسخ رابط الخطة المباشر إلى الحافظة بنجاح!");
        addAuditLog("تم نسخ رابط مشاركة الخطة للزملاء", "info");
      });
    } else {
      showToast(url);
    }
  };

  const handleSaveCustomPlanTitle = (trimmedTitle: string) => {
    if (!trimmedTitle) return;
    updatePlans((prev) => ({
      ...prev,
      [activeTab]: {
        ...prev[activeTab],
        title: trimmedTitle,
      },
    }));
    addAuditLog(`تحديث مسمى الخطة ${activeTab} إلى "${trimmedTitle}"`, "info");
    showToast(`تم حفظ اسم الخطة: ${trimmedTitle}`);
  };

  const handleClearPlanItems = () => {
    updatePlans((prev) => ({
      ...prev,
      [activeTab]: recalculatePlanMetrics({
        ...prev[activeTab],
        items: [],
      }),
    }));
    addAuditLog(`تم تفريغ كافة مواد ${currentPlan.title}`, "info");
    showToast(`تم تفريغ مواد ${currentPlan.title}`);
  };

  const handleRestoreAutoSnapshot = () => {
    const snap = loadPlanAutoSnapshot(selectedSemester);
    if (!snap || !snap.plans) {
      showToast("لا توجد نسخة احتياطية محفوظة حالياً لهذا الفصل.");
      return false;
    }
    resetIdempotencyKey();
    setPlans(snap.plans);
    saveRegistrationPlans(selectedSemester, snap.plans);
    showToast("تمت استعادة آخر نسخة احتياطية بنجاح!");
    addAuditLog("استعادة النسخة الاحتياطية التلقائية للخطة", "success");
    return true;
  };

  const handleRestoreRecommendedSemesterPlan = () => {
    const targetSemesterKey = selectedSemester.includes("ثاني")
      ? "second"
      : "first";
    const recommended = courses
      .filter((c) => {
        if (passedCourseIds.has(c.id)) return false;
        if (
          c.seasonal &&
          c.seasonal !== "both" &&
          c.seasonal !== targetSemesterKey
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 5);

    const newItems = recommended.map((c, idx) => {
      const item = buildRegistrationItemFromCourse(c);
      return { ...item, priority: idx + 1 };
    });

    updatePlans((prev) => ({
      ...prev,
      [activeTab]: recalculatePlanMetrics({
        ...prev[activeTab],
        items: newItems,
      }),
    }));
    addAuditLog(
      `تمت استعادة الخطة النموذجية لفصل (${selectedSemester}) في ${currentPlan.title}`,
      "success",
    );
    showToast("تم إدراج الخطة النموذجية لهذا الفصل بنجاح");
  };

  const handleAddCourseToPlan = (
    course: RegistrationCourse,
    sectionOverride?: string,
  ): boolean => {
    if (currentPlan.items.some((i) => i.courseId === course.id)) {
      showToast("المساق مضاف بالفعل إلى هذه الخطة.");
      return false;
    }

    const newItem = buildRegistrationItemFromCourse(course, sectionOverride);
    updatePlans((prev) => ({
      ...prev,
      [activeTab]: recalculatePlanMetrics({
        ...prev[activeTab],
        items: [...prev[activeTab].items, newItem],
      }),
    }));

    addAuditLog(
      `إضافة مساق "${course.name}" (شعبة ${newItem.section}) إلى الخطة ${activeTab}`,
      "info",
    );
    showToast(`تمت إضافة ${course.name} بنجاح`);
    return true;
  };

  const handleUpdateSection = (courseId: string, newSec: string) => {
    const course = courseMap.get(courseId);
    const secObj = course?.sections?.find(
      (s) => String(s.sec).trim() === String(newSec).trim(),
    );

    updatePlans((prev) => ({
      ...prev,
      [activeTab]: recalculatePlanMetrics({
        ...prev[activeTab],
        items: prev[activeTab].items.map((i) => {
          if (i.courseId !== courseId) return i;
          return {
            ...i,
            section: newSec,
            instructor: secObj?.instructor || i.instructor,
            timeText: secObj ? formatSectionBlocksText(secObj) : i.timeText,
            room: secObj?.room || i.room,
            isOnline: secObj?.isOnline ?? i.isOnline,
            blocks: secObj?.blocks
              ? secObj.blocks.map((b) => ({
                  days: b.days || [],
                  start: Number(b.start) || 0,
                  end: Number(b.end) || 0,
                  rawTime: b.rawTime,
                }))
              : i.blocks,
          };
        }),
      }),
    }));
  };

  return {
    activeTab,
    setActiveTab,
    plans,
    currentPlan,
    lastSavedTime,
    canUndo,
    canRedo,
    handleUndo,
    handleRedo,
    resetIdempotencyKey,
    handleImportFromWeeklySchedule,
    handleCopyPlan,
    handleRemoveItem,
    handleMovePriority,
    handleSetReserveSection,
    handleExportICS,
    handleCopyShareLink,
    handleSaveCustomPlanTitle,
    handleClearPlanItems,
    handleRestoreAutoSnapshot,
    handleRestoreRecommendedSemesterPlan,
    handleAddCourseToPlan,
    handleUpdateSection,
  };
}
