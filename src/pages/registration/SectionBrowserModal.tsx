import React, { useId, useMemo, useRef, useState } from "react";
import { BookOpen, Check, Plus, Radio, Search } from "lucide-react";
import {
  PlanKey,
  RegistrationSectionItem,
  SeatWatcherItem,
  checkSectionTimeConflict,
  filterSectionsByMeetingPattern,
  isSectionClosed,
} from "../../core/semesterRegistration";
import { BaseModal } from "../../components/common/BaseModal";
import { cn } from "../../utils";
import {
  type CourseSectionInfo,
  type RegistrationCourse,
} from "./registrationHelpers";
import { formatSectionBlocksText } from "./catalogMergeHelpers";

export interface SectionBrowserModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: PlanKey;
  courses: RegistrationCourse[];
  currentPlanItems: RegistrationSectionItem[];
  seatWatchList: SeatWatcherItem[];
  isCatalogLoading: boolean;
  catalogError: string | null;
  onRefreshCatalog: () => void;
  onAddCourseToPlan: (
    course: RegistrationCourse,
    sectionOverride?: string,
  ) => void;
  onAddWatchedSection: (courseId: string, section: string) => void;
}

function formatSectionAvailabilityText(sec: CourseSectionInfo): string {
  const closed = isSectionClosed(
    sec.registered ?? undefined,
    sec.capacity ?? undefined,
    sec.status,
  );
  if (closed) return "مغلقة";
  if (
    typeof sec.capacity === "number" &&
    Number.isFinite(sec.capacity) &&
    typeof sec.registered === "number" &&
    Number.isFinite(sec.registered)
  ) {
    const avail = Math.max(0, sec.capacity - sec.registered);
    return `${avail} مقعد شاغر`;
  }
  return "متاحة";
}

export const SectionBrowserModal: React.FC<SectionBrowserModalProps> = ({
  isOpen,
  onClose,
  activeTab,
  courses,
  currentPlanItems,
  seatWatchList,
  isCatalogLoading,
  catalogError,
  onRefreshCatalog,
  onAddCourseToPlan,
  onAddWatchedSection,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [meetingPatternFilter, setMeetingPatternFilter] = useState<
    "all" | "2days" | "3days"
  >("all");
  const searchInputId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return courses.slice(0, 30);
    return courses
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [courses, searchQuery]);

  const handleClose = () => {
    setSearchQuery("");
    onClose();
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      maxWidth="max-w-lg"
      dir="rtl"
      initialFocusRef={searchInputRef}
      title={
        <span className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
          <BookOpen
            size={18}
            className="text-[var(--accent)]"
            aria-hidden="true"
          />
          <span>إضافة مساق إلى الخطة ({activeTab})</span>
        </span>
      }
      bodyClassName="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar"
    >
      {/* Search Field */}
      <div className="relative">
        <label htmlFor={searchInputId} className="sr-only">
          ابحث باسم المساق أو رقمه
        </label>
        <Search
          size={16}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--text-2)]"
          aria-hidden="true"
        />
        <input
          ref={searchInputRef}
          id={searchInputId}
          type="text"
          placeholder="ابحث باسم المساق أو رقمه..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full h-10 pr-10 pl-4 rounded-[var(--r-surface)] bg-[var(--sunken)] border border-[var(--line-control)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
        />
      </div>

      {/* Day Pattern Filter Tabs */}
      <div
        role="group"
        aria-label="تصفية حسب أيام الدوام"
        className="flex items-center gap-1.5 p-1 bg-[var(--sunken)] rounded-[var(--r-surface)] text-[11px] font-semibold border border-[var(--line)]"
      >
        <span className="text-[var(--text-2)] px-2">أيام الدوام:</span>
        {(
          [
            { key: "all", label: "جميع الأيام" },
            { key: "2days", label: "يومان (اثنين / أربعاء)" },
            { key: "3days", label: "3 أيام (أحد / ثلاثاء / خميس)" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={meetingPatternFilter === tab.key}
            onClick={() => setMeetingPatternFilter(tab.key)}
            className={cn(
              "flex-1 py-1 rounded-xl transition-all cursor-pointer text-center",
              meetingPatternFilter === tab.key
                ? "bg-[var(--surface)] text-[var(--accent)] font-bold"
                : "text-[var(--text-2)] hover:text-[var(--text)]",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isCatalogLoading && (
        <div
          role="status"
          aria-live="polite"
          className="p-2.5 rounded-xl bg-[var(--sunken)] border border-[var(--line)] text-[11px] text-[var(--text-2)]"
        >
          جاري مزامنة أحدث الشعب والأوقات من جدول الجامعة...
        </div>
      )}

      {catalogError && (
        <div
          role="alert"
          className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
        >
          <span>تعذر تحديث جدول الشعب: {catalogError}</span>
          <button
            type="button"
            onClick={onRefreshCatalog}
            className="font-bold underline cursor-pointer shrink-0"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Filtered Courses List */}
      <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-[var(--r-surface)] overflow-hidden max-h-80 overflow-y-auto">
        {filteredCourses.map((c) => {
          const alreadyInPlan = currentPlanItems.some(
            (i) => i.courseId === c.id,
          );
          const allSections = c.sections || [];
          const patternSections = filterSectionsByMeetingPattern(
            allSections,
            meetingPatternFilter,
          );
          const hasSections = allSections.length > 0;

          return (
            <div
              key={c.id}
              className="p-3.5 space-y-2.5 hover:bg-[var(--sunken)]/40 transition-colors text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[var(--text)] text-sm">
                      {c.name}
                    </span>
                    <span className="font-mono text-[var(--text-2)] text-xs">
                      ({c.id})
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-2)]">
                    {c.credits} ساعات معتمدة • {c.category || "متطلب تخصص"} •{" "}
                    {allSections.length} شعبة متوفرة
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onAddCourseToPlan(c);
                    handleClose();
                  }}
                  disabled={alreadyInPlan}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1",
                    alreadyInPlan
                      ? "bg-[var(--sunken)] text-[var(--text-2)] cursor-not-allowed"
                      : "bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90",
                  )}
                >
                  {alreadyInPlan ? (
                    <>
                      <Check size={13} aria-hidden="true" />
                      <span>مضاف للخطة</span>
                    </>
                  ) : (
                    <>
                      <Plus size={13} aria-hidden="true" />
                      <span>إضافة مباشرة</span>
                    </>
                  )}
                </button>
              </div>

              {hasSections && !alreadyInPlan && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-[var(--text-2)] flex items-center justify-between">
                    <span>الشعب المتاحة:</span>
                    {meetingPatternFilter !== "all" && (
                      <span className="text-[10px] text-[var(--accent)]">
                        ({patternSections.length} شعبة تطابق الفلتر)
                      </span>
                    )}
                  </div>

                  {patternSections.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-2)] italic py-1">
                      لا توجد شعب لهذا المساق تطابق نمط الدوام المختار (
                      {meetingPatternFilter === "2days" ? "ن/ر" : "ح/ث/خ"}).
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {patternSections.map((sec) => {
                        const closed = isSectionClosed(
                          sec.registered ?? undefined,
                          sec.capacity ?? undefined,
                          sec.status,
                        );
                        const isWatching = seatWatchList.some(
                          (w) =>
                            w.courseId === c.id &&
                            String(w.section) === String(sec.sec),
                        );
                        const conflict = checkSectionTimeConflict(
                          sec.blocks,
                          currentPlanItems,
                          c.id,
                        );
                        const timeLabel = formatSectionBlocksText(sec);

                        return (
                          <div
                            key={sec.sec}
                            className={cn(
                              "p-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 transition-all",
                              closed
                                ? "bg-rose-500/5 border-rose-500/25 dark:bg-rose-950/20"
                                : conflict.hasConflict
                                  ? "bg-amber-500/5 border-amber-500/25 dark:bg-amber-950/20"
                                  : "bg-[var(--surface)] border-[var(--line-control)] hover:border-[var(--accent)]",
                            )}
                          >
                            <div className="space-y-0.5 truncate">
                              <div className="flex items-center gap-1.5 font-bold">
                                <span>شعبة {sec.sec}</span>
                                <span
                                  className={cn(
                                    "px-1.5 py-0.5 rounded text-[10px] font-bold",
                                    closed
                                      ? "bg-rose-600 text-white"
                                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                                  )}
                                >
                                  {formatSectionAvailabilityText(sec)}
                                </span>
                                {conflict.hasConflict && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25">
                                    تعارض وقت
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[var(--text-2)] truncate">
                                {sec.instructor || "مدرس المساق"} • {timeLabel}
                              </div>
                              {conflict.hasConflict && (
                                <div className="text-[10px] text-amber-800 dark:text-amber-300 font-semibold truncate">
                                  يتعارض مع: {conflict.conflictingCourseName}
                                </div>
                              )}
                            </div>

                            {closed ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onAddWatchedSection(c.id, String(sec.sec))
                                }
                                disabled={isWatching}
                                className={cn(
                                  "px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1",
                                  isWatching
                                    ? "bg-[var(--sunken)] text-[var(--text-2)] cursor-not-allowed"
                                    : "bg-amber-600 text-white hover:bg-amber-700",
                                )}
                              >
                                <Radio size={11} aria-hidden="true" />
                                <span>
                                  {isWatching ? "مُراقبة" : "مراقبة المقعد"}
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onAddCourseToPlan(c, String(sec.sec));
                                  handleClose();
                                }}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 bg-[var(--sunken)] hover:bg-[var(--accent)] text-[var(--text)] hover:text-[var(--text-on-accent)] transition-all cursor-pointer"
                                title={`إضافة مساق ${c.name} بشعبة ${sec.sec} مباشرة للخطة`}
                              >
                                اختيار
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </BaseModal>
  );
};
