import React from "react";
import {
  ChevronDown,
  ChevronUp,
  Bell,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Volume2,
  Calendar,
} from "lucide-react";
import type { Course } from "../../data";
import type { YearCourseGroup } from "./coursesUtils";
import type { VirtualItem } from "../../hooks/useVirtualizer";

interface CoursesCatalogTableProps {
  viewMode: "flat" | "grouped";
  statusFilter: string;
  permissionWarning: string | null;
  onDismissPermissionWarning: () => void;
  webPushNotice: string;
  isBrowserNotifActive: boolean;
  onEnableWebPush: () => void;
  onTestBrowserNotification: () => void;
  yearGroups: YearCourseGroup[];
  collapsedYears: Record<string, boolean>;
  onToggleYearCollapse: (yearId: string) => void;
  catalogTableRef: React.RefObject<HTMLDivElement | null>;
  filteredCourses: Course[];
  virtualItems: VirtualItem[];
  paddingTop: number;
  paddingBottom: number;
  renderRow: (c: Course) => React.ReactNode;
}

export const CoursesCatalogTable: React.FC<CoursesCatalogTableProps> = ({
  viewMode,
  statusFilter,
  permissionWarning,
  onDismissPermissionWarning,
  webPushNotice,
  isBrowserNotifActive,
  onEnableWebPush,
  onTestBrowserNotification,
  yearGroups,
  collapsedYears,
  onToggleYearCollapse,
  catalogTableRef,
  filteredCourses,
  virtualItems,
  paddingTop,
  paddingBottom,
  renderRow,
}) => {
  const renderTableHead = (bgClass: string) => (
    <thead>
      <tr
        className={`border-b border-[var(--line-control)] ${bgClass} text-[12px] font-semibold text-[var(--text-2)]`}
      >
        <th scope="col" className="py-2.5 px-4 w-12 text-center">
          #
        </th>
        <th scope="col" className="py-2.5 px-4 w-28">
          الرمز
        </th>
        <th scope="col" className="py-2.5 px-4 min-w-[240px]">
          اسم المقرر والشعب المتبوعة
        </th>
        <th scope="col" className="py-2.5 px-4 w-20 text-center">
          الساعات
        </th>
        <th scope="col" className="py-2.5 px-4 w-44">
          التصنيف
        </th>
        <th scope="col" className="py-2.5 px-4 min-w-[160px]">
          المتطلب السابق
        </th>
        <th scope="col" className="py-2.5 px-4 w-36">
          الحالة
        </th>
        <th scope="col" className="py-2.5 px-4 w-28 text-left">
          إجراء
        </th>
      </tr>
    </thead>
  );

  return (
    <div className="flex-1 p-4 sm:p-6 overflow-x-auto">
      {permissionWarning && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-[8px] border border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)] text-xs flex items-center justify-between gap-3 no-print"
        >
          <div className="flex items-center gap-2">
            <AlertCircle
              size={18}
              className="text-[var(--danger)] shrink-0"
              aria-hidden="true"
            />
            <span className="font-bold">{permissionWarning}</span>
          </div>
          <button
            type="button"
            onClick={onDismissPermissionWarning}
            className="px-2.5 py-1 rounded-[6px] bg-[var(--danger)] text-white font-bold text-xs hover:opacity-90 transition-colors shrink-0 cursor-pointer"
          >
            حسناً
          </button>
        </div>
      )}

      {statusFilter === "tracked" && (
        <div className="mb-4 p-3.5 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Smartphone size={16} aria-hidden="true" />
            </div>
            <div>
              <div className="font-bold text-[var(--text)] flex items-center gap-2">
                <span>إشعارات المتصفح للشعب المغلقة</span>
                {isBrowserNotifActive ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent)] font-bold flex items-center gap-1">
                    <CheckCircle2 size={11} aria-hidden="true" />
                    <span>مفعلة وتصلك فوراً</span>
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-[6px] bg-[var(--warn-soft)] text-[var(--warn)] font-bold flex items-center gap-1">
                    <AlertCircle size={11} aria-hidden="true" />
                    <span>تتطلب إذن المتصفح</span>
                  </span>
                )}
              </div>
              <p className="text-[var(--text-2)] text-[11px] mt-0.5 mb-0">
                التتبع مخصص للشعب المغلقة فقط. ستصلك رسالة فورية مع صوت تنبيه من
                المتصفح فور فتح أي مقعد شاغر.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isBrowserNotifActive ? (
              <button
                type="button"
                onClick={onTestBrowserNotification}
                className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
              >
                <Volume2 size={13} aria-hidden="true" />
                <span>اختبار إشعار المتصفح الآن</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnableWebPush}
                className="px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
              >
                <Bell size={13} aria-hidden="true" />
                <span>تفعيل إشعارات المتصفح الآن</span>
              </button>
            )}
          </div>
        </div>
      )}

      {webPushNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-3 p-2.5 rounded-[8px] bg-[var(--accent-soft)] border border-[var(--line)] text-[var(--accent)] text-xs font-bold flex items-center gap-2 no-print"
        >
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{webPushNotice}</span>
        </div>
      )}

      {viewMode === "grouped" ? (
        yearGroups.length === 0 ? (
          <div className="border border-[var(--line)] rounded-[var(--r-surface)] bg-[var(--surface)] py-12 px-4 text-center text-[15px] text-[var(--text-2)]">
            {statusFilter === "tracked"
              ? "لا تتابع أي شعب مغلقة حالياً. انقر على أيقونة الجرس بجانب أي مادة لمراقبة شعبها المغلقة."
              : "لا توجد مواد تطابق معايير التصفية المحددة."}
          </div>
        ) : (
          <div className="space-y-6">
            {yearGroups.map((group) => {
              const isCollapsed = Boolean(collapsedYears[group.id]);
              const pct =
                group.totalCredits > 0
                  ? Math.round(
                      (group.completedCredits / group.totalCredits) * 100,
                    )
                  : 0;

              return (
                <div
                  key={group.id}
                  className="border border-[var(--line)] rounded-[var(--r-surface)] overflow-hidden bg-[var(--surface)] shadow-xs"
                >
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => onToggleYearCollapse(group.id)}
                    className="w-full p-4 bg-[var(--sunken)] flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-control)] cursor-pointer select-none hover:bg-[var(--sunken)]/80 transition-colors text-right"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center font-bold text-sm">
                        <Calendar size={16} aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="font-bold text-[15px] text-[var(--text)] flex items-center gap-2 m-0">
                          <span>{group.title}</span>
                          <span className="text-xs text-[var(--text-2)] font-normal">
                            ({group.courses.length} مساقات)
                          </span>
                        </h3>
                        <div className="text-xs text-[var(--text-2)] flex items-center gap-2 mt-0.5">
                          <span>
                            {group.completedCredits} من أصل {group.totalCredits}{" "}
                            ساعة منجزة
                          </span>
                          <span>•</span>
                          <span
                            className={
                              pct === 100
                                ? "text-emerald-700 dark:text-emerald-300 font-bold"
                                : "font-medium"
                            }
                          >
                            {pct}% مكتمل
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="w-24 sm:w-36 h-2 rounded-full bg-[var(--line-control)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent)] rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[var(--text-2)] p-1">
                        {isCollapsed ? (
                          <ChevronDown size={18} aria-hidden="true" />
                        ) : (
                          <ChevronUp size={18} aria-hidden="true" />
                        )}
                      </span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <table className="w-full text-right border-collapse">
                      {renderTableHead("bg-[var(--surface)]")}
                      <tbody className="divide-y divide-[var(--line)]">
                        {group.courses.map((c) => renderRow(c))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div
          ref={catalogTableRef}
          className="border border-[var(--line)] rounded-[var(--r-surface)] overflow-hidden bg-[var(--surface)]"
        >
          <table className="w-full text-right border-collapse">
            {renderTableHead("bg-[var(--sunken)]")}
            <tbody className="divide-y divide-[var(--line)]">
              {filteredCourses.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-[15px] text-[var(--text-2)]"
                  >
                    {statusFilter === "tracked"
                      ? "لا تتابع أي شعب مغلقة حالياً. انقر على أيقونة الجرس بجانب أي مادة لمراقبة شعبها المغلقة."
                      : "لا توجد مواد تطابق معايير التصفية المحددة."}
                  </td>
                </tr>
              ) : (
                <>
                  {paddingTop > 0 && (
                    <tr
                      style={{ height: `${paddingTop}px` }}
                      aria-hidden="true"
                    >
                      <td
                        colSpan={8}
                        className="p-0 border-0 pointer-events-none"
                      />
                    </tr>
                  )}
                  {virtualItems.map(({ index }) => {
                    const c = filteredCourses[index];
                    if (!c) return null;
                    return renderRow(c);
                  })}
                  {paddingBottom > 0 && (
                    <tr
                      style={{ height: `${paddingBottom}px` }}
                      aria-hidden="true"
                    >
                      <td
                        colSpan={8}
                        className="p-0 border-0 pointer-events-none"
                      />
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
