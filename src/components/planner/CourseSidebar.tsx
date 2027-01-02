import React, { useEffect, useRef, useState, useMemo } from "react";
import { X, Pin, Check, Share2 } from "lucide-react";
import type { Course } from "../../data";
import { UI_COPY } from "../../constants/uiCopy";
import { getCourseDetails } from "../../core/courseExplanations";
import { extractPrerequisiteIds } from "../../core/courseProgress";
import { cn, getCourseDeliveryType } from "../../utils";
import { getCachedStudentProfile } from "../../services/studentService";
import { CoursePersonalNotes } from "./CoursePersonalNotes";

interface CourseSidebarProps {
  course: Course | null;
  isOpen: boolean;
  onClose: () => void;
  isCompleted: boolean;
  isPlanned: boolean;
  isAvailable: boolean;
  isPinned?: boolean;
  onTogglePin?: (courseId: string) => void;
  onToggleComplete: (courseId: string) => void;
  onPlanCourse: (courseId: string) => void;
  onSelectCourse: (courseId: string) => void;
  onViewSections?: (courseId: string) => void;
  allCoursesMap: Map<string, Course>;
  unlockedCourses: string[];
  matchingCriticalPaths?: Array<{ id: string; name: string; length: number }>;
  activeMajorId?: string;
}

export const CourseSidebar: React.FC<CourseSidebarProps> = ({
  course,
  isOpen,
  onClose,
  isCompleted,
  isPlanned,
  isAvailable,
  isPinned,
  onTogglePin,
  onToggleComplete,
  onPlanCourse,
  onSelectCourse,
  onViewSections,
  allCoursesMap,
  unlockedCourses,
  matchingCriticalPaths = [],
  activeMajorId,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const isDrawerActive = isOpen && Boolean(course);
  const cachedStudent = isOpen ? getCachedStudentProfile() : null;
  const deliveryBadge = useMemo(
    () => (course ? getCourseDeliveryType(course.name) : null),
    [course],
  );
  const courseDetail = useMemo(
    () =>
      course
        ? getCourseDetails(
            course,
            Array.from(allCoursesMap.values()),
            isCompleted ? new Set([course.id]) : new Set(),
          )
        : null,
    [course, allCoursesMap, isCompleted],
  );

  useEffect(() => {
    if (!isDrawerActive || typeof document === "undefined") return;
    const previouslyFocused = document.activeElement;
    (closeBtnRef.current ?? dialogRef.current)?.focus();

    return () => {
      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused.isConnected
      ) {
        previouslyFocused.focus();
      }
    };
  }, [isDrawerActive]);

  useEffect(() => {
    if (!isDrawerActive || typeof document === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0);

      if (focusableElements.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (!firstElement || !lastElement) {
        e.preventDefault();
        dialog.focus();
        return;
      }

      if (
        e.shiftKey &&
        (document.activeElement === firstElement ||
          !dialog.contains(document.activeElement))
      ) {
        e.preventDefault();
        lastElement.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === lastElement ||
          !dialog.contains(document.activeElement))
      ) {
        e.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isDrawerActive, onClose]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [course?.id]);

  if (!isOpen || !course) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-[var(--scrim)]/65 backdrop-blur-[2px] md:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        ref={dialogRef}
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label={`تفاصيل مادة ${course.name}`}
        tabIndex={-1}
        className={cn(
          "bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] flex flex-col z-50 transition-all duration-[var(--dur-2)]",
          "md:w-[372px] md:h-full md:overflow-y-auto md:static",
          "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[85dvh] max-md:rounded-t-2xl max-md:border-t max-md:border-r-0 max-md:shadow-[var(--shadow-pop)] max-md:overflow-hidden",
        )}
      >
        <div className="w-10 h-1 bg-[var(--border-strong)] rounded-full mx-auto mt-2.5 mb-0.5 md:hidden shrink-0" />

        <div className="p-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm sticky top-0 z-10 flex items-start justify-between gap-3 shrink-0">
          <h2 className="text-[16.5px] font-bold text-[var(--text-primary)] leading-snug m-0">
            {course.name}
          </h2>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  const params = new URLSearchParams({ course: course.id });
                  if (activeMajorId) params.set("major", activeMajorId);
                  const shareUrl = `${window.location.origin}${window.location.pathname}#/plan?${params.toString()}`;
                  navigator.clipboard
                    ?.writeText(shareUrl)
                    .then(() => {
                      setCopiedShare(true);
                      setTimeout(() => setCopiedShare(false), 2000);
                    })
                    .catch(() => {});
                }
              }}
              aria-label="نسخ رابط المساق"
              title={copiedShare ? "تم نسخ الرابط!" : "نسخ رابط المساق"}
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
            >
              {copiedShare ? (
                <Check
                  size={16}
                  className="text-emerald-700 dark:text-emerald-300"
                />
              ) : (
                <Share2 size={16} />
              )}
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="إغلاق التفاصيل"
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3 text-[15px] border-b border-[var(--line)]">
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-[var(--text-2)]">الحالة</span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-md text-xs font-semibold border",
                isCompleted
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : isAvailable
                    ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                    : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)]",
              )}
            >
              {isCompleted
                ? "منجزة"
                : isPlanned
                  ? "مخططة"
                  : isAvailable
                    ? "متاحة للتسجيل"
                    : "مغلقة بمتطلب"}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-[var(--text-2)]">الرمز</span>
            <span className="tabular-nums font-medium text-[var(--text)]">
              {course.id}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-[var(--text-2)]">الساعات</span>
            <span className="tabular-nums font-medium text-[var(--text)]">
              {course.credits} ساعات
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-[var(--text-2)]">التصنيف</span>
            <span className="text-[var(--text)]">
              {course.category || "متطلب تخصص"}
            </span>
          </div>
          {course.electiveGroup && (
            <div className="flex justify-between items-center gap-2">
              <span className="text-[13px] text-[var(--text-2)] shrink-0">
                المجموعة
              </span>
              <span className="text-[13px] text-[var(--text)] text-left">
                {course.electiveGroup}
              </span>
            </div>
          )}
          {deliveryBadge && (
            <div className="flex justify-between items-center">
              <span className="text-[13px] text-[var(--text-2)]">
                طبيعة المساق
              </span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-xs font-bold border",
                  deliveryBadge.badgeClass,
                )}
              >
                {deliveryBadge.label}
              </span>
            </div>
          )}
          {course.seasonal && (
            <div className="flex justify-between items-center">
              <span className="text-[13px] text-[var(--text-2)]">
                موسم الطرح
              </span>
              <span className="text-[13px] font-medium text-[var(--accent)]">
                {course.seasonal === "first"
                  ? "الفصل الأول (خريف)"
                  : course.seasonal === "second"
                    ? "الفصل الثاني (ربيع)"
                    : course.seasonal === "summer"
                      ? "الفصل الصيفي"
                      : "كلا الفصلين الأول والثاني"}
              </span>
            </div>
          )}
          {course.minCredits && course.minCredits > 0 ? (
            <div className="flex justify-between items-center">
              <span className="text-[13px] text-[var(--text-2)]">
                الحد الأدنى للساعات
              </span>
              <span className="tabular-nums font-medium text-amber-700 dark:text-amber-300">
                {course.minCredits} ساعة منجزة
              </span>
            </div>
          ) : null}
        </div>

        <div ref={scrollRef} className="p-4 space-y-4 flex-1 overflow-y-auto">
          <div>
            <h3 className="text-[13px] font-medium text-[var(--text-2)] mb-1.5">
              وصف المساق
            </h3>
            <p className="text-[13px] text-[var(--text-2)] leading-relaxed m-0">
              {courseDetail?.description ?? UI_COPY.noOfficialDescription}
            </p>
          </div>

          {matchingCriticalPaths.length > 0 && (
            <div className="p-3 bg-[var(--warn-soft)] border border-[var(--warn)]/30 rounded-md space-y-1.5 text-[12px]">
              <div className="font-semibold text-[var(--warn)]">
                مساق يقع في المسار الحرج للتخرج ({matchingCriticalPaths.length})
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-[11.5px] text-[var(--text-primary)]">
                {matchingCriticalPaths.map((p) => (
                  <li key={p.id}>
                    <strong>{p.name}</strong> ({p.length} فصول متتالية)
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-[var(--text-secondary)] m-0 pt-0.5">
                تنبيه: التأخر في تسجيل هذا المساق يؤخر موعد التخرج فصلاً دراسياً
                على الأقل.
              </p>
            </div>
          )}

          <div>
            <h3 className="text-[13px] font-medium text-[var(--text-2)] mb-2">
              المتطلبات السابقة
            </h3>
            {course.prerequisites && course.prerequisites.length > 0 ? (
              <ul className="space-y-1.5 p-0 m-0 list-none">
                {course.prerequisites.map((prereqRule) => {
                  const alternatives = extractPrerequisiteIds(prereqRule);
                  return (
                    <li
                      key={prereqRule}
                      className="flex flex-wrap items-center gap-1"
                    >
                      {alternatives.map((prereqId, idx) => {
                        const prereq = allCoursesMap.get(prereqId);
                        return (
                          <React.Fragment key={prereqId}>
                            {idx > 0 && (
                              <span className="text-[12px] font-semibold text-[var(--accent)] px-1">
                                أو
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectCourse(prereqId)}
                              className="text-right text-[15px] text-[var(--text)] hover:text-[var(--accent)] hover:underline transition-colors cursor-pointer"
                            >
                              {prereq ? prereq.name : prereqId}{" "}
                              <span className="text-[13px] text-[var(--text-2)] tabular-nums">
                                ({prereqId})
                              </span>
                            </button>
                          </React.Fragment>
                        );
                      })}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[13px] text-[var(--text-2)] m-0">
                لا متطلب سابق لهذه المادة.
              </p>
            )}
          </div>

          {course.coPrerequisites && course.coPrerequisites.length > 0 && (
            <div>
              <h3 className="text-[13px] font-medium text-[var(--text-2)] mb-2">
                المتطلبات المتزامنة
              </h3>
              <ul className="space-y-1.5 p-0 m-0 list-none">
                {course.coPrerequisites.map((coId) => {
                  const coreq = allCoursesMap.get(coId);
                  return (
                    <li key={coId}>
                      <button
                        type="button"
                        onClick={() => onSelectCourse(coId)}
                        className="text-right text-[15px] text-[var(--text)] hover:text-[var(--accent)] hover:underline transition-colors cursor-pointer"
                      >
                        {coreq ? coreq.name : coId}{" "}
                        <span className="text-[13px] text-[var(--text-2)] tabular-nums">
                          ({coId})
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-[13px] font-medium text-[var(--text-2)] mb-2">
              تفتح المواد التالية
            </h3>
            {unlockedCourses.length > 0 ? (
              <ul className="space-y-1.5 p-0 m-0 list-none">
                {unlockedCourses.map((depId) => {
                  const dep = allCoursesMap.get(depId);
                  return (
                    <li key={depId}>
                      <button
                        type="button"
                        onClick={() => onSelectCourse(depId)}
                        className="text-right text-[15px] text-[var(--text)] hover:text-[var(--accent)] hover:underline transition-colors cursor-pointer"
                      >
                        {dep ? dep.name : depId}{" "}
                        <span className="text-[13px] text-[var(--text-2)] tabular-nums">
                          ({depId})
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[13px] text-[var(--text-2)] m-0">
                لا توجد مواد تعتمد عليها مباشرة.
              </p>
            )}
          </div>

          <CoursePersonalNotes
            courseId={course.id}
            isOpen={isOpen}
            cachedStudent={cachedStudent}
          />
        </div>

        <div className="p-3.5 max-md:pb-10 border-t border-[var(--border-subtle)] space-y-2 shrink-0 bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={() => onToggleComplete(course.id)}
            className="w-full h-9 px-4 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-contrast)] font-medium text-[13.5px] rounded-md transition-colors cursor-pointer flex items-center justify-center"
          >
            {isCompleted ? "إلغاء الإنجاز" : "تحديد كمنجزة"}
          </button>

          <div className="grid grid-cols-2 gap-2">
            {!isCompleted && (
              <button
                type="button"
                onClick={() => onPlanCourse(course.id)}
                className="h-8 px-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-[12.5px] font-medium transition-colors cursor-pointer flex items-center justify-center"
              >
                {isPlanned ? "إزالة من الفصل" : "إضافة للفصل"}
              </button>
            )}

            {onTogglePin && (
              <button
                type="button"
                onClick={() => onTogglePin(course.id)}
                className={cn(
                  "h-8 px-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[12.5px] transition-colors cursor-pointer flex items-center justify-center gap-1.5",
                  isCompleted && "col-span-2",
                )}
              >
                <Pin
                  size={13}
                  className={
                    isPinned ? "text-[var(--accent-primary)] fill-current" : ""
                  }
                />
                <span>{isPinned ? "إلغاء التثبيت" : "تثبيت المسار"}</span>
              </button>
            )}
          </div>

          {onViewSections && (
            <button
              type="button"
              onClick={() => onViewSections(course.id)}
              className="w-full h-8 px-3 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] text-[12.5px] transition-colors cursor-pointer flex items-center justify-center"
            >
              عرض الشعب والمواعيد
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
