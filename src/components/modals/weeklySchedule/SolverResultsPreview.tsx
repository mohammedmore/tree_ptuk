import React from "react";
import {
  AlertTriangle,
  Bell,
  Bookmark,
  Calendar,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Plus,
  Smartphone,
  CalendarRange,
} from "lucide-react";
import type { Course } from "../../../data";
import type {
  ConflictAutoFix,
  ConflictExplanation,
  GeneratedScheduleCourse,
  ScheduleQualityIndex,
  ScheduleStats,
} from "../../../services/scheduleSolver";
import { cn } from "../../../utils";
import { triggerHaptic } from "../../../utils/haptics";
import { ScheduleComparisonPanel } from "./ScheduleComparisonPanel";
import { SchedulePreviewGrid } from "./SchedulePreviewGrid";

interface SolverResultsPreviewProps {
  conflictExplanation: ConflictExplanation | null;
  onApplyAutoFix: (fix: ConflictAutoFix) => void;
  isComparing: boolean;
  setIsComparing: (open: boolean) => void;
  generatedSchedules: GeneratedScheduleCourse[][];
  compareScheduleIndexA: number;
  setCompareScheduleIndexA: React.Dispatch<React.SetStateAction<number>>;
  compareScheduleIndexB: number;
  setCompareScheduleIndexB: React.Dispatch<React.SetStateAction<number>>;
  activeScheduleIndex: number;
  setActiveScheduleIndex: React.Dispatch<React.SetStateAction<number>>;
  activeSchedule: GeneratedScheduleCourse[];
  activeScheduleStats: ScheduleStats | null;
  scheduleQuality: ScheduleQualityIndex | null;
  selectionReady: boolean;
  isSelectionLoading: boolean;
  isSolvingWorker: boolean;
  selectedCourseCodes: string[];
  adoptedFeedback: boolean;
  trackedFeedback: string | null;
  onAdoptSchedule: (schedule: GeneratedScheduleCourse[]) => void;
  onAdoptAsDraft: (schedule: GeneratedScheduleCourse[]) => void;
  onTrackScheduleSections: () => void;
  scheduleViewMode: "daily" | "weekly";
  setScheduleViewMode: (mode: "daily" | "weekly") => void;
  selectedDayKey: string;
  setSelectedDayKey: (dayKey: string) => void;
  courses: Course[];
  completedCourses?: Set<string>;
  onAddCourse: (courseId: string) => void;
  onToggleExcludedSection: (courseCode: string, section: string) => void;
}

export const SolverResultsPreview: React.FC<SolverResultsPreviewProps> = ({
  conflictExplanation,
  onApplyAutoFix,
  isComparing,
  setIsComparing,
  generatedSchedules,
  compareScheduleIndexA,
  setCompareScheduleIndexA,
  compareScheduleIndexB,
  setCompareScheduleIndexB,
  activeScheduleIndex,
  setActiveScheduleIndex,
  activeSchedule,
  activeScheduleStats,
  scheduleQuality,
  selectionReady,
  isSelectionLoading,
  isSolvingWorker,
  selectedCourseCodes,
  adoptedFeedback,
  trackedFeedback,
  onAdoptSchedule,
  onAdoptAsDraft,
  onTrackScheduleSections,
  scheduleViewMode,
  setScheduleViewMode,
  selectedDayKey,
  setSelectedDayKey,
  courses,
  completedCourses,
  onAddCourse,
  onToggleExcludedSection,
}) => {
  return (
    <>
      {/* Smart Conflict Explainer Banner with Auto-Fixes */}
      {conflictExplanation?.hasConflict && (
        <div
          role="alert"
          className="mt-4 rounded-[var(--r-surface)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-4 text-xs space-y-2.5"
        >
          <div className="flex items-center gap-2 text-[var(--danger)] font-bold text-sm">
            <AlertTriangle className="h-5 w-5 text-[var(--danger)] shrink-0" />
            <span>{conflictExplanation.summary}</span>
          </div>

          <ul className="list-disc list-inside space-y-1 text-[var(--danger)] font-medium">
            {conflictExplanation.details.map((detail, idx) => (
              <li key={idx}>{detail}</li>
            ))}
          </ul>

          {conflictExplanation.autoFixes.length > 0 && (
            <div className="pt-2 border-t border-[var(--danger)]/20 flex flex-wrap items-center gap-2">
              <span className="font-bold text-[var(--danger)] text-xs">
                حلول مقترحة لحل التعارض فوراً:
              </span>
              {conflictExplanation.autoFixes.map((fix, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onApplyAutoFix(fix)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--danger)] hover:opacity-90 text-[var(--text-on-accent)] font-bold text-xs transition-opacity cursor-pointer shadow-2xs"
                >
                  {fix.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Side-by-Side Comparison Mode */}
      {isComparing && generatedSchedules.length > 1 && (
        <ScheduleComparisonPanel
          generatedSchedules={generatedSchedules}
          compareScheduleIndexA={compareScheduleIndexA}
          setCompareScheduleIndexA={setCompareScheduleIndexA}
          compareScheduleIndexB={compareScheduleIndexB}
          setCompareScheduleIndexB={setCompareScheduleIndexB}
          activeScheduleIndex={activeScheduleIndex}
          selectedCourseCodes={selectedCourseCodes}
          setIsComparing={setIsComparing}
          onAdoptSchedule={onAdoptSchedule}
        />
      )}

      {/* Navigation & Adoption Control Bar */}
      <nav
        aria-label="التنقل بين الجداول المقترحة"
        className="sticky top-0 z-20 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-1.5 sm:gap-2.5 rounded-xl border border-[var(--line)] p-2 sm:p-2.5 bg-[var(--surface)] shadow-xs transition-all"
      >
        <div className="text-xs font-bold text-[var(--text)] flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 flex-wrap">
          <span className="text-[11px] sm:text-xs">
            {generatedSchedules.length
              ? `الاحتمال ${activeScheduleIndex + 1} من أصل ${generatedSchedules.length}`
              : !selectionReady || isSelectionLoading || isSolvingWorker
                ? "جارٍ معالجة التوافقات..."
                : selectedCourseCodes.length
                  ? "لا يوجد توافق خالي من التعارض"
                  : "اختر مواد لتوليد الجداول فوراً"}
          </span>

          {activeScheduleStats && generatedSchedules.length > 0 && (
            <div className="inline-flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 rounded-lg bg-[var(--sunken)] border border-[var(--line)] text-[10px] sm:text-[11px] font-mono text-[var(--text-2)]">
              <span className="font-bold text-[var(--text)]">
                {activeScheduleStats.usedDays.length} أيام
              </span>
              <span>•</span>
              <span className="text-[var(--text)] font-bold">
                فراغ {activeScheduleStats.totalGap}س
                {activeScheduleStats.maxGap > 0 && (
                  <span className="text-[10px] text-[var(--text-2)] font-normal mr-0.5 hidden xs:inline">
                    (أقصى {activeScheduleStats.maxGap}س)
                  </span>
                )}
              </span>
            </div>
          )}

          {scheduleQuality && generatedSchedules.length > 0 && (
            <span
              className={cn(
                "text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 shadow-2xs",
                scheduleQuality.tier === "excellent" ||
                  scheduleQuality.tier === "good"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30"
                  : scheduleQuality.tier === "fair"
                    ? "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/30"
                    : "bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/30",
              )}
              title={`تفصيل التقييم: أيام الدوام ${scheduleQuality.breakdown.daysScore}/40 • الفراغات ${scheduleQuality.breakdown.gapsScore}/40 • أوقات المحاضرات ${scheduleQuality.breakdown.timingScore}/20`}
            >
              <span>{scheduleQuality.badge}</span>
              <span className="opacity-85 font-mono">
                ({scheduleQuality.score}%)
              </span>
            </span>
          )}

          {adoptedFeedback && (
            <span
              role="status"
              aria-live="polite"
              className="text-[var(--accent)] font-bold flex items-center gap-1 text-[11px]"
            >
              <CheckCheck size={13} />
              <span>تم الاعتماد!</span>
            </span>
          )}

          {trackedFeedback && (
            <span
              role="status"
              aria-live="polite"
              className="text-[var(--warn)] font-bold flex items-center gap-1 text-[11px]"
            >
              <Bell
                size={13}
                className="fill-[var(--warn)] text-[var(--warn)]"
              />
              <span>{trackedFeedback}</span>
            </span>
          )}
        </div>

        {generatedSchedules.length > 0 && (
          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 w-full md:w-auto">
            <div className="inline-flex items-center rounded-lg border border-[var(--line-control)] bg-[var(--sunken)] p-0.5 shadow-2xs shrink-0">
              <button
                type="button"
                disabled={activeScheduleIndex <= 0}
                onClick={() => {
                  setActiveScheduleIndex((index) => index - 1);
                  triggerHaptic("selection");
                }}
                className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-md font-bold text-[11px] sm:text-xs text-[var(--text)] hover:bg-[var(--surface)] disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors flex items-center gap-0.5 sm:gap-1"
                title="الجدول السابق"
              >
                <ChevronRight size={13} />
                <span className="hidden xs:inline">السابق</span>
              </button>

              <div className="px-1.5 sm:px-2 h-6 sm:h-7 text-[11px] sm:text-xs font-black text-[var(--text)] flex items-center gap-1 border-x border-[var(--line)]">
                <input
                  type="number"
                  min={1}
                  max={generatedSchedules.length}
                  value={activeScheduleIndex + 1}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (
                      !isNaN(val) &&
                      val >= 1 &&
                      val <= generatedSchedules.length
                    ) {
                      setActiveScheduleIndex(val - 1);
                    }
                  }}
                  aria-label="رقم الجدول المقترح"
                  className="w-8 sm:w-10 text-center font-mono font-bold text-[11px] sm:text-xs bg-[var(--surface)] border border-[var(--line-control)] rounded py-0.5 text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  title="انتقل لرقم جدول محدد مباشرة"
                />
                <span className="text-[10px] sm:text-[11px] font-mono text-[var(--text-2)]">
                  / {generatedSchedules.length}
                </span>
              </div>

              <button
                type="button"
                disabled={activeScheduleIndex >= generatedSchedules.length - 1}
                onClick={() => {
                  setActiveScheduleIndex((index) => index + 1);
                  triggerHaptic("selection");
                }}
                className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-md font-bold text-[11px] sm:text-xs text-[var(--text)] hover:bg-[var(--surface)] disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors flex items-center gap-0.5 sm:gap-1"
                title="الجدول التالي"
              >
                <span className="hidden xs:inline">التالي</span>
                <ChevronLeft size={13} />
              </button>
            </div>

            <button
              type="button"
              id="adopt-schedule-btn"
              disabled={generatedSchedules.length === 0}
              onClick={() => onAdoptSchedule(activeSchedule)}
              className="h-7 sm:h-8 rounded-lg bg-[var(--accent)] hover:opacity-90 text-[var(--text-on-accent)] px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-bold transition-opacity disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 shadow-2xs shrink-0"
              title="حفظ واعتماد هذا التوزيع كجدول أسبوعي أساسي لهذا الفصل"
            >
              <Check size={13} />
              <span>اعتماد الجدول</span>
            </button>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                id="adopt-as-draft-btn"
                disabled={generatedSchedules.length === 0}
                onClick={() => onAdoptAsDraft(activeSchedule)}
                className="h-7 sm:h-8 rounded-lg bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] px-2 sm:px-2.5 text-[10px] sm:text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-1"
                title="حفظ واعتماد هذا الجدول كمسودة بديلة جديدة (A/B/C) للمقارنة بها دون استبدال مسودتك الحالية"
              >
                <Bookmark size={12} className="text-[var(--accent)]" />
                <span className="hidden xs:inline">مسودة بديلة</span>
              </button>

              <button
                type="button"
                id="track-schedule-sections-btn"
                disabled={generatedSchedules.length === 0}
                onClick={onTrackScheduleSections}
                className="h-7 sm:h-8 rounded-lg bg-[var(--warn-soft)] hover:opacity-90 border border-[var(--warn)]/30 text-[var(--warn)] px-2 sm:px-2.5 text-[10px] sm:text-xs font-bold transition-opacity disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-1"
                title="تتبع الشعب المغلقة فقط في هذا الجدول لتلقي إشعار فور توفر مقعد شاغر"
              >
                <Bell size={12} className="text-[var(--warn)]" />
                <span className="hidden xs:inline">تتبع المغلقة</span>
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Dual Mode Switcher */}
      <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
        <div className="flex items-center gap-1 p-0.5 bg-[var(--sunken)] rounded-xl border border-[var(--line)] shadow-2xs">
          <button
            type="button"
            onClick={() => {
              setScheduleViewMode("daily");
              triggerHaptic("selection");
            }}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
              scheduleViewMode === "daily"
                ? "bg-[var(--surface)] text-[var(--accent)] shadow-2xs border border-[var(--line)]"
                : "text-[var(--text-2)] hover:text-[var(--text)]",
            )}
            title="عرض يومي مخصص لشاشات الجوال ببطاقات واسعة ومقروءة"
          >
            <Smartphone size={14} className="text-[var(--accent)]" />
            <span>عرض يومي (للجوال)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setScheduleViewMode("weekly");
              triggerHaptic("selection");
            }}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
              scheduleViewMode === "weekly"
                ? "bg-[var(--surface)] text-[var(--accent)] shadow-2xs border border-[var(--line)]"
                : "text-[var(--text-2)] hover:text-[var(--text)]",
            )}
            title="الشبكة الأسبوعية البانورامية الكاملة لجميع أيام الأسبوع"
          >
            <Calendar size={14} />
            <span>شبكة أسبوعية كاملة</span>
          </button>
        </div>

        <div className="text-[11px] font-bold text-[var(--text-2)] hidden sm:block">
          {scheduleViewMode === "daily"
            ? "تصفح محاضرات كل يوم على حدة بوضوح وسلاسة"
            : "يمكنك التمرير أفقياً لرؤية جميع أيام الأسبوع"}
        </div>
      </div>

      {selectedCourseCodes.length === 0 && (
        <div className="p-6 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] text-center space-y-3 my-2 shadow-xs animate-in fade-in duration-200">
          <div className="w-12 h-12 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] flex items-center justify-center mx-auto">
            <CalendarRange size={24} />
          </div>
          <h4 className="text-[15px] font-bold text-[var(--text)]">
            لم تقم باختيار مساقات لتوليد الجدول بعد
          </h4>
          <p className="text-xs text-[var(--text-2)] max-w-md mx-auto leading-relaxed">
            اختر مساقات من الخطة أدناه بنقرة واحدة، أو استخدم مربع البحث أعلاه
            لاختيار أي مساق في الجامعة لبدء توليد الجداول الخالية من التعارضات
            فوراً:
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {(() => {
              const dynamicSuggestions = courses
                .filter((c) => !completedCourses?.has(c.id))
                .slice(0, 5)
                .map((c) => ({ code: c.id, name: c.name }));

              const suggestions =
                dynamicSuggestions.length >= 3
                  ? dynamicSuggestions
                  : [
                      { code: "15200106", name: "اللغة الإنجليزية (1)" },
                      { code: "13010006", name: "مهارات الحاسوب وتطبيقاته" },
                      { code: "14010101", name: "اللغة العربية" },
                      { code: "14010102", name: "الدراسات الفلسطينية" },
                      { code: "15200099", name: "إنجليزي استدراكي" },
                    ];

              return suggestions.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => onAddCourse(sample.code)}
                  className="px-3 py-1.5 rounded-xl border border-[var(--line-control)] bg-[var(--sunken)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)] text-xs font-medium text-[var(--text)] hover:text-[var(--accent)] transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <Plus size={13} className="text-[var(--accent)]" />
                  <span>{sample.name}</span>
                </button>
              ));
            })()}
          </div>
        </div>
      )}

      <SchedulePreviewGrid
        activeSchedule={activeSchedule}
        selectedCourseCodes={selectedCourseCodes}
        scheduleViewMode={scheduleViewMode}
        selectedDayKey={selectedDayKey}
        setSelectedDayKey={setSelectedDayKey}
        onToggleExcludedSection={onToggleExcludedSection}
      />
    </>
  );
};
