import React from "react";
import {
  ArrowRight,
  ChevronDown,
  Columns,
  AlertTriangle,
  Plus,
  Sparkles,
  CheckCircle2,
  Check,
  Sun,
  Layers,
  Printer,
  GitFork,
  Clock,
} from "lucide-react";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";
import type { PlanScenario } from "../../core/planScenarios";
import type { TranscriptSemesterRecord } from "./types";

interface PlanningHeaderProps {
  onNavigateBackToPlan: () => void;
  isTranscriptSemester: boolean;
  activeTranscriptRecord?: TranscriptSemesterRecord;
  hasAcademicWarning: boolean;
  isAutoHighGpaEligible: boolean;
  localHighGpa: boolean;
  setLocalHighGpa: React.Dispatch<React.SetStateAction<boolean>>;
  creditLimit: number;
  activeSemester: string;
  setCurrentPlanningSemester: (sem: string | null) => void;
  scopedSemesters: string[];
  transcriptSemestersMap: Map<string, TranscriptSemesterRecord>;
  upcomingPlanningSemester: string;
  layoutView: "single" | "multi";
  setLayoutView: (view: "single" | "multi") => void;
  autoPlanMenuRef: React.RefObject<HTMLDivElement | null>;
  showAutoPlanDropdown: boolean;
  setShowAutoPlanDropdown: React.Dispatch<React.SetStateAction<boolean>>;
  handleAutoPlanToGraduation: (includeSummer: boolean) => void;
  moreActionsRef: React.RefObject<HTMLDivElement | null>;
  showMoreActions: boolean;
  setShowMoreActions: React.Dispatch<React.SetStateAction<boolean>>;
  scenarios: PlanScenario[];
  activeScenarioId: string;
  handleSwitchScenario: (id: string) => void;
  handleSaveNewScenario: () => void;
}

export const PlanningHeader: React.FC<PlanningHeaderProps> = ({
  onNavigateBackToPlan,
  isTranscriptSemester,
  activeTranscriptRecord,
  hasAcademicWarning,
  isAutoHighGpaEligible,
  localHighGpa,
  setLocalHighGpa,
  creditLimit,
  activeSemester,
  setCurrentPlanningSemester,
  scopedSemesters,
  transcriptSemestersMap,
  upcomingPlanningSemester,
  layoutView,
  setLayoutView,
  autoPlanMenuRef,
  showAutoPlanDropdown,
  setShowAutoPlanDropdown,
  handleAutoPlanToGraduation,
  moreActionsRef,
  showMoreActions,
  setShowMoreActions,
  scenarios,
  activeScenarioId,
  handleSwitchScenario,
  handleSaveNewScenario,
}) => {
  const transcriptOptions = scopedSemesters.filter((s) =>
    transcriptSemestersMap.has(s),
  );
  const planningOptions = scopedSemesters.filter(
    (s) => !transcriptSemestersMap.has(s),
  );

  return (
    <header className="px-3 sm:px-6 py-2.5 sm:py-3 border-b border-[var(--line)] bg-[var(--bg)] shrink-0">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onNavigateBackToPlan}
            aria-label="رجوع إلى الخريطة"
            className="p-1.5 -mr-1 text-[var(--text-2)] hover:text-[var(--text)] rounded-[var(--r-control)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1 text-[13px] sm:text-[14px] shrink-0"
          >
            <ArrowRight size={17} />
            <span>الخريطة</span>
          </button>
          <span className="text-[var(--text-3)]" aria-hidden="true">
            /
          </span>
          <h1 className="text-[16px] sm:text-[19px] font-bold text-[var(--text)] font-['Noto_Naskh_Arabic',serif] flex items-center gap-2 min-w-0">
            <span>تخطيط الفصول</span>
            {isTranscriptSemester ? (
              <span
                className={cn(
                  "text-[11px] font-bold px-2.5 py-0.5 rounded-full border hidden sm:inline-flex items-center gap-1 shrink-0 whitespace-nowrap",
                  activeTranscriptRecord?.isCurrentOrInProgress
                    ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
                )}
              >
                {activeTranscriptRecord?.isCurrentOrInProgress ? (
                  <Clock size={11} />
                ) : (
                  <CheckCircle2 size={11} />
                )}
                <span>
                  {activeTranscriptRecord?.isCurrentOrInProgress
                    ? "الفصل الحالي (قيد الدراسة)"
                    : "معتمد بالسجل الأكاديمي"}
                </span>
              </span>
            ) : hasAcademicWarning ? (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                <AlertTriangle size={11} className="shrink-0" />
                <span>تحت الملاحظة ({creditLimit}س)</span>
              </span>
            ) : isAutoHighGpaEligible && localHighGpa ? (
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25 inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                title="سقف 21س مفعّل تلقائياً وفق أنظمة خضوري (المعدل التراكمي ≥ 80% أو متوقع تخرجه)"
              >
                <Sparkles size={11} className="shrink-0" />
                <span>سقف المتفوقين ({creditLimit}س)</span>
              </span>
            ) : null}
          </h1>
        </div>

        <div className="flex items-center gap-2 justify-between sm:justify-end flex-wrap sm:flex-nowrap">
          {/* 1. Dynamic Major-Scoped Semester Selector */}
          <div className="flex items-center gap-1.5 shrink-0">
            <label
              htmlFor="semester-select"
              className="text-[12px] text-[var(--text-2)] hidden lg:inline"
            >
              الفصل:
            </label>
            <select
              id="semester-select"
              value={activeSemester}
              onChange={(e) => setCurrentPlanningSemester(e.target.value)}
              className="h-[34px] sm:h-[var(--control-h)] px-2.5 text-[12px] sm:text-[13px] font-medium bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer max-w-[190px] sm:max-w-[260px]"
            >
              {transcriptOptions.length > 0 && (
                <optgroup label="── الفصول السابقة والمعتمدة بالسجل ──">
                  {transcriptOptions.map((s) => {
                    const transRecord = transcriptSemestersMap.get(s);
                    const icon = transRecord?.isCurrentOrInProgress
                      ? "⏳"
                      : "✓";
                    const statusSuffix = transRecord?.isCurrentOrInProgress
                      ? " (قيد الدراسة)"
                      : "";
                    return (
                      <option key={s} value={s}>
                        {icon} {s} ({transRecord?.originalTitle || s})
                        {statusSuffix}
                      </option>
                    );
                  })}
                </optgroup>
              )}

              <optgroup label="── فصول التخطيط القادمة ──">
                {planningOptions.map((s) => {
                  const isUp = s === upcomingPlanningSemester;
                  return (
                    <option key={s} value={s}>
                      {isUp ? `★ ${s} (فصل التخطيط القادم)` : s}
                    </option>
                  );
                })}
              </optgroup>
            </select>
          </div>

          {/* 2. View Mode Switcher */}
          <div className="flex items-center border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] overflow-hidden text-[11px] sm:text-[12px] h-[34px] sm:h-[var(--control-h)] shrink-0">
            <button
              type="button"
              onClick={() => setLayoutView("single")}
              className={cn(
                "px-2.5 sm:px-3 h-full transition-colors cursor-pointer flex items-center gap-1",
                layoutView === "single"
                  ? "bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold"
                  : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
              )}
            >
              <span>فصل محدد</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutView("multi")}
              className={cn(
                "px-2.5 sm:px-3 h-full transition-colors cursor-pointer flex items-center gap-1",
                layoutView === "multi"
                  ? "bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold"
                  : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
              )}
            >
              <Columns size={13} />
              <span>المخطط الشامل</span>
            </button>
          </div>

          {/* 3. Auto-Plan To Graduation with Summer Dropdown */}
          <div
            className="relative flex items-center shrink-0"
            ref={autoPlanMenuRef}
          >
            <div className="flex items-center bg-[var(--surface)] text-[var(--accent)] border border-[var(--accent)]/40 rounded-[var(--r-control)] overflow-hidden h-[34px] sm:h-[var(--control-h)]">
              <button
                type="button"
                onClick={() => handleAutoPlanToGraduation(false)}
                className="h-full px-2.5 text-[11px] sm:text-[12px] font-medium hover:bg-[var(--accent-soft)] transition-colors cursor-pointer flex items-center gap-1.5"
                title="توزيع المساقات المتبقية بتوازن ذكي حتى التخرج وفق مواسم الطرح والمتطلبات"
              >
                <Sparkles size={13} className="text-[var(--accent)]" />
                <span className="hidden sm:inline">توزيع ذكي</span>
                <span className="sm:hidden">توزيع</span>
              </button>
              <div className="w-[1px] h-4 bg-[var(--accent)]/30" />
              <button
                type="button"
                onClick={() => setShowAutoPlanDropdown((prev) => !prev)}
                className="h-full px-1.5 hover:bg-[var(--accent-soft)] transition-colors cursor-pointer flex items-center justify-center text-[var(--accent)]"
                title="خيارات التوزيع (مع/بدون صيفي)"
                aria-label="خيارات التوزيع التلقائي"
                aria-expanded={showAutoPlanDropdown}
              >
                <ChevronDown
                  size={12}
                  className={cn(
                    "transition-transform",
                    showAutoPlanDropdown && "rotate-180",
                  )}
                />
              </button>
            </div>

            {showAutoPlanDropdown && (
              <div
                dir="rtl"
                className="absolute top-full mt-1.5 right-0 min-w-[240px] sm:min-w-[270px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] z-50 py-1 text-right"
              >
                <div className="px-3 py-1.5 text-[11px] font-bold text-[var(--text-2)] border-b border-[var(--line-control)] mb-1 flex items-center justify-between">
                  <span>خيارات التوزيع الذكي</span>
                  <Sparkles size={12} className="text-[var(--accent)]" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAutoPlanDropdown(false);
                    handleAutoPlanToGraduation(false);
                  }}
                  className="w-full px-3 py-2 text-[12px] text-right hover:bg-[var(--sunken)] transition-colors cursor-pointer flex flex-col gap-0.5"
                >
                  <span className="font-semibold text-[var(--text)]">
                    توزيع حتى التخرج (فصول عادية)
                  </span>
                  <span className="text-[11px] text-[var(--text-2)]">
                    توزيع المساقات على الفصول الأولى والثانية فقط (بدون صيفي)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAutoPlanDropdown(false);
                    handleAutoPlanToGraduation(true);
                  }}
                  className="w-full px-3 py-2 text-[12px] text-right hover:bg-[var(--sunken)] transition-colors cursor-pointer flex flex-col gap-0.5 border-t border-[var(--line-control)]"
                >
                  <span className="font-semibold text-[var(--accent)] flex items-center gap-1.5">
                    <Sun
                      size={13}
                      className="text-amber-700 dark:text-amber-300 shrink-0"
                    />
                    <span>توزيع حتى التخرج مع الصيفي</span>
                  </span>
                  <span className="text-[11px] text-[var(--text-2)]">
                    استغلال الفصول الصيفية بالسقف النظامي لتسريع التخرج
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* 4. Consolidated Plan Options Dropdown */}
          <div className="relative shrink-0" ref={moreActionsRef}>
            <button
              type="button"
              onClick={() => setShowMoreActions((prev) => !prev)}
              aria-expanded={showMoreActions}
              className={cn(
                "h-[34px] sm:h-[var(--control-h)] px-2.5 text-[11px] sm:text-[12px] font-medium rounded-[var(--r-control)] bg-[var(--surface)] border border-[var(--line-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1.5",
                showMoreActions &&
                  "border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]",
              )}
              title="خيارات إضافية: سيناريوهات الخطط، الطباعة، ورفع السقف"
            >
              <Layers size={13} className="text-[var(--text-2)]" />
              <span className="hidden sm:inline">خيارات الخطة</span>
              <ChevronDown
                size={11}
                className={cn(
                  "text-[var(--text-2)] transition-transform",
                  showMoreActions && "rotate-180",
                )}
              />
            </button>

            {showMoreActions && (
              <div
                dir="rtl"
                className="absolute top-full mt-1.5 left-0 min-w-[240px] max-w-[280px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] z-50 py-1.5 text-right"
              >
                <div className="px-3 py-1.5 text-[11px] font-bold text-[var(--text-2)] border-b border-[var(--line-control)] mb-1 flex items-center justify-between">
                  <span>الخطط البديلة والسيناريوهات</span>
                  <GitFork size={12} />
                </div>
                <div className="max-h-[140px] overflow-y-auto custom-scrollbar px-1">
                  {scenarios.map((sc) => {
                    const isSelected = sc.id === activeScenarioId;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          handleSwitchScenario(sc.id);
                          setShowMoreActions(false);
                        }}
                        className={cn(
                          "w-full px-2.5 py-1.5 text-[11.5px] rounded-[var(--r-control)] text-right flex items-center justify-between gap-2 transition-colors cursor-pointer",
                          isSelected
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                            : "text-[var(--text)] hover:bg-[var(--sunken)]",
                        )}
                      >
                        <span className="truncate">{sc.name}</span>
                        {isSelected && (
                          <Check
                            size={12}
                            className="text-[var(--accent)] shrink-0"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="px-1.5 pt-1 border-t border-[var(--line-control)] mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      handleSaveNewScenario();
                    }}
                    className="w-full px-2 py-1.5 text-[11.5px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] rounded-[var(--r-control)] flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>حفظ كسيناريو جديد...</span>
                  </button>
                </div>

                <div className="border-t border-[var(--line-control)] mt-1 pt-1 px-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      window.print();
                    }}
                    className="w-full px-2 py-1.5 text-[11.5px] text-[var(--text)] hover:bg-[var(--sunken)] rounded-[var(--r-control)] flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer size={13} className="text-[var(--text-2)]" />
                    <span>طباعة الخطة / تصدير PDF</span>
                  </button>
                </div>

                {!hasAcademicWarning && isAutoHighGpaEligible && (
                  <div className="border-t border-[var(--line-control)] mt-1 pt-1 px-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setLocalHighGpa((prev) => !prev);
                        triggerHaptic("selection");
                      }}
                      className={cn(
                        "w-full px-2 py-1.5 text-[11.5px] rounded-[var(--r-control)] flex items-center justify-between gap-2 transition-colors cursor-pointer",
                        localHighGpa
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                          : "text-[var(--text)] hover:bg-[var(--sunken)]",
                      )}
                      title="سقف المتفوقين متاح وفق شروط تعليمات خضوري"
                    >
                      <div className="flex items-center gap-2">
                        <Sparkles
                          size={13}
                          className={
                            localHighGpa
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-2)]"
                          }
                        />
                        <div className="flex flex-col text-right">
                          <span>سقف 21س للمتفوقين</span>
                          <span className="text-[10px] text-[var(--text-2)] font-normal">
                            مفعّل وفق شروط تعليمات خضوري
                          </span>
                        </div>
                      </div>
                      {localHighGpa && (
                        <Check
                          size={12}
                          className="text-[var(--accent)] shrink-0"
                        />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
