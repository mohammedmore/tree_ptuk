import React from "react";
import { Bell, CheckCheck, Sparkles, Users, Volume2 } from "lucide-react";
import type { Course } from "../../data";
import type {
  CatalogCourse,
  CatalogSection,
} from "../../services/scheduleSolver";
import {
  isSectionClosed,
  getSectionCapacityDetails,
} from "../../core/seatTracker";
import { BaseModal } from "../../components/common/BaseModal";
import { cn } from "../../utils";

interface SeatTrackingModalProps {
  course: Course | null;
  onClose: () => void;
  catalogCourse: CatalogCourse | null;
  isLoadingSections: boolean;
  permissionWarning: string | null;
  onDismissPermissionWarning: () => void;
  isAllSectionsTracked: (courseCode: string) => boolean;
  isSpecificSectionTracked: (
    courseCode: string,
    sec: string | number,
  ) => boolean;
  onToggleAllClosedSections: (course: Course) => void;
  onToggleSpecificSection: (course: Course, section: CatalogSection) => void;
  onTestBrowserNotification: () => void;
}

export const SeatTrackingModal: React.FC<SeatTrackingModalProps> = ({
  course,
  onClose,
  catalogCourse,
  isLoadingSections,
  permissionWarning,
  onDismissPermissionWarning,
  isAllSectionsTracked,
  isSpecificSectionTracked,
  onToggleAllClosedSections,
  onToggleSpecificSection,
  onTestBrowserNotification,
}) => {
  return (
    <BaseModal
      isOpen={Boolean(course)}
      onClose={onClose}
      dir="rtl"
      maxWidth="max-w-lg"
      title={
        course ? (
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Bell
                size={18}
                aria-hidden="true"
                className="fill-amber-600 dark:fill-amber-400"
              />
            </div>
            <div>
              <span className="text-[15px] font-bold text-[var(--text)] block">
                تتبع الشعب المغلقة: {course.name}
              </span>
              <span className="text-[12px] text-[var(--text-2)] font-mono font-normal block">
                الرمز: {course.id} · التتبع مخصص للشعب المغلقة فقط
              </span>
            </div>
          </div>
        ) : undefined
      }
    >
      {course && (
        <>
          <div className="p-5 space-y-4">
            {permissionWarning && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-2"
              >
                <span className="font-bold">{permissionWarning}</span>
                <button
                  type="button"
                  onClick={onDismissPermissionWarning}
                  className="px-2 py-0.5 rounded bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            )}

            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-bold text-xs text-[var(--text)] flex items-center gap-1.5">
                  <Sparkles
                    size={14}
                    aria-hidden="true"
                    className="text-amber-700 dark:text-amber-400"
                  />
                  <span>تتبع تلقائي لجميع شعب المادة المغلقة</span>
                </div>
                <p className="text-[11px] text-[var(--text-2)] m-0">
                  ستصلك رسالة فورية عبر المتصفح فور فتح أي شعبة مغلقة لهذا
                  المساق.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onToggleAllClosedSections(course)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer",
                  isAllSectionsTracked(course.id)
                    ? "bg-amber-700 text-white shadow-2xs"
                    : "bg-[var(--surface)] border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10",
                )}
              >
                <Bell
                  size={13}
                  aria-hidden="true"
                  className={
                    isAllSectionsTracked(course.id) ? "fill-white" : ""
                  }
                />
                <span>
                  {isAllSectionsTracked(course.id)
                    ? "إلغاء تتبع الكل"
                    : "تتبع كل المغلقة"}
                </span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-2)] font-semibold px-1">
                <span>الشعب المسجلة في الجدول (حدد شعبة مغلقة لمتابعتها):</span>
                {isLoadingSections && (
                  <span className="text-[var(--text-2)]">جاري الفحص...</span>
                )}
              </div>

              {isLoadingSections ? (
                <div className="py-8 text-center text-xs text-[var(--text-2)]">
                  جاري تحميل شعب المساق من الكتالوج...
                </div>
              ) : catalogCourse?.sections &&
                catalogCourse.sections.length > 0 ? (
                <div className="space-y-2">
                  {catalogCourse.sections.map((sec) => {
                    const isClosed = isSectionClosed(sec.status);
                    const isTracked = isSpecificSectionTracked(
                      course.id,
                      sec.sec,
                    );
                    const capInfo = getSectionCapacityDetails(sec, course.id);
                    const daysText = sec.blocks
                      ?.map((b) => `${b.rawTime || ""}`)
                      .filter(Boolean)
                      .join(" | ");

                    return (
                      <div
                        key={sec.sec}
                        className={cn(
                          "p-3 rounded-xl border text-xs flex items-center justify-between gap-3 transition-colors",
                          isTracked
                            ? "border-amber-500/50 bg-amber-500/10 dark:bg-amber-950/25"
                            : isClosed
                              ? "border-[var(--line)] bg-[var(--sunken)]/30 hover:bg-[var(--sunken)]/60"
                              : "border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-950/10",
                        )}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[13px] text-[var(--text)]">
                              شعبة {sec.sec}
                            </span>
                            {isClosed ? (
                              <span className="text-[10px] px-1.5 py-0.2 rounded font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                                مغلقة
                              </span>
                            ) : (
                              <span className="text-[10px] px-1.5 py-0.2 rounded font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                                مفتوحة (بها مقاعد)
                              </span>
                            )}
                            <span className="text-[11px] text-[var(--text-2)]">
                              الدكتور: {sec.instructor || "غير محدد"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "text-[11px] px-2 py-0.5 rounded-md font-bold flex items-center gap-1.5 border",
                                isClosed
                                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                  : "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/20",
                              )}
                            >
                              <Users size={12} aria-hidden="true" />
                              <span>
                                العدد الحالي:{" "}
                                <strong>{capInfo.registered ?? "?"}</strong> /{" "}
                                {capInfo.capacity ?? "?"} طالب
                              </span>
                              <span className="text-[10px] font-normal">
                                (
                                {isClosed
                                  ? "ممتلئة بالكامل - لا مقاعد شاغرة"
                                  : `متبقي ${capInfo.available ?? "?"} مقاعد شاغرة`}
                                )
                              </span>
                            </span>
                          </div>

                          <div className="text-[11px] text-[var(--text-2)] flex items-center gap-2">
                            <span>القاعة: {sec.room || "غير محددة"}</span>
                            {daysText && <span>• {daysText}</span>}
                          </div>
                        </div>

                        {isClosed ? (
                          <button
                            type="button"
                            onClick={() => onToggleSpecificSection(course, sec)}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 flex items-center gap-1",
                              isTracked
                                ? "bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40"
                                : "bg-amber-700 hover:bg-amber-800 text-white shadow-2xs",
                            )}
                          >
                            {isTracked ? (
                              <>
                                <CheckCheck
                                  size={13}
                                  aria-hidden="true"
                                  className="text-amber-700 dark:text-amber-300"
                                />
                                <span>قيد المراقبة</span>
                              </>
                            ) : (
                              <>
                                <Bell size={13} aria-hidden="true" />
                                <span>تتبع هذه الشعبة</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-500/15 px-2.5 py-1 rounded-lg shrink-0">
                            مفتوحة للتسجيل المباشر
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-[var(--line)] text-center text-[12px] text-[var(--text-2)]">
                  <p className="m-0">
                    لا تتوفر شعب مسجلة لهذا المساق في الكتالوج الحالي.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-[11px] text-[var(--text-2)]">
              <span>تصلك التنبيهات من المتصفح مباشرة عند فتح أي مقعد</span>
              <button
                type="button"
                onClick={onTestBrowserNotification}
                className="font-bold text-blue-700 dark:text-blue-300 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Volume2 size={11} aria-hidden="true" />
                <span>اختبار وصول إشعار الآن</span>
              </button>
            </div>
          </div>

          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--sunken)] flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-[var(--r-control)] text-[12px] font-semibold bg-[var(--accent)] text-[var(--text-on-accent)] cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </>
      )}
    </BaseModal>
  );
};
