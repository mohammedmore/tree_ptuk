import React from "react";
import {
  Check,
  Lock,
  Bell,
  BellRing,
  Circle,
  CheckCircle2,
  Calculator,
  GraduationCap,
} from "lucide-react";
import type { Course } from "../../data";
import { isDegreeCreditBearing } from "../../core/courseProgress";
import type { TrackedSeat } from "../../core/seatTracker";
import { cn } from "../../utils";
import { FEATURE_FLAGS } from "../../constants/featureFlags";
import { triggerHaptic } from "../../utils/haptics";

interface CourseStatusAndActionsProps {
  course: Course;
  statusFilter: string;
  isEquivalent: boolean;
  isCompleted: boolean;
  isPlanned: boolean;
  isLocked: boolean;
  isCategoryFulfilled: boolean;
  plannedSemester?: string;
  lockExplanation: string;
  courseTrackedItems: TrackedSeat[];
  hasAllTracked: boolean;
  isCourseTracked: boolean;
  onToggleComplete: (courseId: string) => void;
  onToggleEquivalent?: (courseId: string) => void;
  onOpenGpaModal: (c: Course) => void;
  onOpenTrackingModal: (c: Course) => void;
  onTogglePlanWithNotice: (c: Course) => void;
}

export const CourseStatusCell: React.FC<
  Pick<
    CourseStatusAndActionsProps,
    | "course"
    | "statusFilter"
    | "isEquivalent"
    | "isCompleted"
    | "isPlanned"
    | "isLocked"
    | "isCategoryFulfilled"
    | "plannedSemester"
    | "lockExplanation"
    | "courseTrackedItems"
    | "hasAllTracked"
  >
> = ({
  statusFilter,
  isEquivalent,
  isCompleted,
  isPlanned,
  isLocked,
  isCategoryFulfilled,
  plannedSemester,
  lockExplanation,
  courseTrackedItems,
  hasAllTracked,
}) => (
  <td className="py-2 px-4 text-[13px]">
    {statusFilter === "tracked" && courseTrackedItems.length > 0 ? (
      <div className="space-y-0.5">
        <span className="font-bold text-[var(--warn)] text-[12px] flex items-center gap-1">
          <BellRing size={12} aria-hidden="true" />
          {hasAllTracked
            ? "مراقبة كل المغلقة"
            : `مراقبة (${courseTrackedItems.length}) شعب`}
        </span>
        <div className="text-[11px] text-[var(--text-2)] font-medium">
          {hasAllTracked
            ? "أي مقعد يفتح"
            : courseTrackedItems.map((s) => `شعبة ${s.sec}`).join("، ")}
        </div>
      </div>
    ) : isEquivalent ? (
      <span className="font-bold text-[var(--text)] text-[12px] flex items-center gap-1">
        <GraduationCap size={12} aria-hidden="true" />
        <span>معادل</span>
      </span>
    ) : isCompleted ? (
      <span className="font-bold text-[var(--accent)] text-[12px] flex items-center gap-1">
        <Check size={12} strokeWidth={3} aria-hidden="true" />
        <span>منجزة</span>
      </span>
    ) : isPlanned ? (
      <div className="space-y-0.5">
        <span className="font-bold text-[var(--accent)] text-[12px] flex items-center gap-1">
          <Circle
            size={10}
            strokeWidth={2.5}
            aria-hidden="true"
            className="fill-current text-[var(--accent)]"
          />
          <span>مخطط لها</span>
        </span>
        <span
          className="text-[10px] text-[var(--text-2)] block font-medium truncate max-w-[130px]"
          title={plannedSemester}
        >
          {plannedSemester || "في الخطة والجدول"}
        </span>
      </div>
    ) : isLocked ? (
      <div className="space-y-0.5" title={lockExplanation}>
        <span className="font-semibold text-[var(--text-2)] text-[12px] flex items-center gap-1">
          <Lock size={11} aria-hidden="true" />
          <span>مقفلة</span>
        </span>
        <span className="text-[10px] text-[var(--text-2)] block truncate max-w-[130px]">
          {lockExplanation}
        </span>
      </div>
    ) : isCategoryFulfilled ? (
      <div
        className="space-y-0.5"
        title="تم استيفاء الساعات المطلوبة لهذا التصنيف؛ هذا المساق اختياري إضافي وغير مقفل"
      >
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 font-bold text-[11px]">
          <CheckCircle2 size={11} aria-hidden="true" />
          <span>تصنيف مكتمل</span>
        </span>
        <span className="text-[10px] text-[var(--text-2)] block truncate max-w-[130px]">
          اختياري إضافي (غير مطلوب)
        </span>
      </div>
    ) : (
      <span className="font-medium text-[var(--text-2)] text-[12px]">
        متاحة
      </span>
    )}
  </td>
);

export const CourseActionsCell: React.FC<
  Pick<
    CourseStatusAndActionsProps,
    | "course"
    | "isEquivalent"
    | "isCompleted"
    | "isPlanned"
    | "courseTrackedItems"
    | "hasAllTracked"
    | "isCourseTracked"
    | "onToggleComplete"
    | "onToggleEquivalent"
    | "onOpenGpaModal"
    | "onOpenTrackingModal"
    | "onTogglePlanWithNotice"
  >
> = ({
  course: c,
  isEquivalent,
  isCompleted,
  isPlanned,
  courseTrackedItems,
  hasAllTracked,
  isCourseTracked,
  onToggleComplete,
  onToggleEquivalent,
  onOpenGpaModal,
  onOpenTrackingModal,
  onTogglePlanWithNotice,
}) => (
  <td className="py-2 px-4 text-left">
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => {
          triggerHaptic("selection");
          if (onToggleEquivalent) {
            onToggleEquivalent(c.id);
          } else {
            onToggleComplete(c.id);
          }
        }}
        className={cn(
          "min-w-[34px] min-h-[34px] flex items-center justify-center p-1.5 rounded-[8px] transition-colors cursor-pointer",
          isEquivalent
            ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30"
            : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
        )}
        title={
          isEquivalent
            ? "إلغاء معادلة المساق (معادل حالياً)"
            : "معادلة المساق كمساق محول (ناجح/راسب)"
        }
        aria-label={
          isEquivalent ? `إلغاء معادلة مساق ${c.name}` : `معادلة مساق ${c.name}`
        }
      >
        <GraduationCap size={15} aria-hidden="true" />
      </button>

      {!FEATURE_FLAGS.gpaLocked &&
        !isCompleted &&
        !isEquivalent &&
        isDegreeCreditBearing(c) && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onOpenGpaModal(c);
          }}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center p-1.5 rounded-[8px] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
          title="حساب الأثر المباشر لهذه المادة على معدلك التراكمي"
          aria-label={`حساب تأثير المعدل لمساق ${c.name}`}
        >
          <Calculator size={15} aria-hidden="true" />
        </button>
      )}

      <div className="relative inline-block">
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onOpenTrackingModal(c);
          }}
          className={cn(
            "min-w-[34px] min-h-[34px] flex items-center justify-center p-1.5 rounded-xl active:scale-95 transition-all cursor-pointer",
            isCourseTracked
              ? "text-amber-700 dark:text-amber-300 bg-amber-500/15 hover:bg-amber-500/25"
              : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
          )}
          title={
            isCourseTracked
              ? hasAllTracked
                ? "تتابع جميع الشعب المغلقة للمادة (انقر للتعديل)"
                : `تتابع (${courseTrackedItems.length}) شعب مغلقة`
              : "تتبع الشعب المغلقة لهذه المادة"
          }
          aria-label={`تتبع الشعب المغلقة لمساق ${c.name}`}
        >
          <Bell
            size={15}
            aria-hidden="true"
            className={
              isCourseTracked
                ? "fill-amber-600 text-amber-700 dark:fill-amber-400 dark:text-amber-300"
                : ""
            }
          />
        </button>
        {courseTrackedItems.length > 0 && !hasAllTracked && (
          <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-700 dark:bg-amber-500 text-white dark:text-black rounded-full text-[9px] font-black flex items-center justify-center pointer-events-none">
            {courseTrackedItems.length}
          </span>
        )}
      </div>

      {!isCompleted && !isEquivalent && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onTogglePlanWithNotice(c);
          }}
          className={cn(
            "min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 active:scale-95 flex items-center gap-1",
            isPlanned
              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 border border-rose-500/25"
              : "bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 border border-[var(--accent)]/30",
          )}
        >
          {isPlanned ? "إزالة من الخطة" : "+ إضافة للخطة"}
        </button>
      )}
    </div>
  </td>
);
