import React, { useRef, useState, useEffect } from "react";
import {
  Calendar,
  CheckCheck,
  ChevronDown,
  Code2,
  Copy,
  Eye,
  Link as LinkIcon,
  ListPlus,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
} from "lucide-react";
import type { ScheduleEntry } from "../../data";
import {
  PlanKey,
  RegistrationPlan,
  PlanDiagnostic,
  SeatWatcherItem,
} from "../../core/semesterRegistration";
import { hasStudentAcademicWarning } from "../../core/academicPolicy";
import type {
  EnrolledCourse,
  StudentSyncProfile,
} from "../../services/studentService";
import { PlanItemsTable } from "../../components/registration";
import { cn } from "../../utils";
import {
  getRegistrationCreditLimits,
  type RegistrationCourse,
} from "./registrationHelpers";
import { RegistrationDispatcher } from "./RegistrationDispatcher";
import { PlanDiagnosticsBanner } from "./PlanDiagnosticsBanner";

export interface PlanWorkbenchProps {
  activeTab: PlanKey;
  onSelectTab: (tab: PlanKey) => void;
  plans: Record<PlanKey, RegistrationPlan>;
  currentPlan: RegistrationPlan;
  totalGapHours: number;
  selectedSemester: string;
  cachedProfile: StudentSyncProfile | null;
  courseMap: Map<string, RegistrationCourse>;
  enrolledCoursesMap: Map<string, EnrolledCourse>;
  seatWatchList: SeatWatcherItem[];
  currentWeeklySchedule: Record<string, ScheduleEntry>;
  allDiagnostics: PlanDiagnostic[];
  isLiveMode: boolean;
  isExecuting: boolean;
  isTestingRequest: boolean;
  isSyncingEnrolled: boolean;
  isScheduled: boolean;
  scheduledTime: string;
  countdownText: string;
  autoFallback: boolean;
  showDevLog: boolean;
  onSetAutoFallback: (val: boolean) => void;
  onSetScheduledTime: (val: string) => void;
  onStartSchedule: () => void;
  onCancelSchedule: () => void;
  onExecuteNow: () => void;
  onTestRequest: () => void;
  onOpenAddModal: () => void;
  onImportWeeklySchedule: () => void;
  onCopyPlan: (from: PlanKey, to: PlanKey) => void;
  onOpenSeatWatcher: () => void;
  onOpenEditTitle: () => void;
  onExportICS: () => void;
  onCopyShareLink: () => void;
  onOpenCompareModal: () => void;
  onSyncEnrolledCourses: () => void;
  onOpenSuggestModal: () => void;
  onToggleDevLog: () => void;
  onOpenResetModal: () => void;
  onMovePriority: (courseId: string, direction: "up" | "down") => void;
  onUpdateSection: (courseId: string, newSection: string) => void;
  onSetReserveSection: (courseId: string, reserveSection: string) => void;
  onRemoveItem: (courseId: string) => void;
  onAddWatchedSection: (courseId: string, section: string) => void;
}

export const PlanWorkbench: React.FC<PlanWorkbenchProps> = ({
  activeTab,
  onSelectTab,
  plans,
  currentPlan,
  totalGapHours,
  selectedSemester,
  cachedProfile,
  courseMap,
  enrolledCoursesMap,
  seatWatchList,
  currentWeeklySchedule,
  allDiagnostics,
  isLiveMode,
  isExecuting,
  isTestingRequest,
  isSyncingEnrolled,
  isScheduled,
  scheduledTime,
  countdownText,
  autoFallback,
  showDevLog,
  onSetAutoFallback,
  onSetScheduledTime,
  onStartSchedule,
  onCancelSchedule,
  onExecuteNow,
  onTestRequest,
  onOpenAddModal,
  onImportWeeklySchedule,
  onCopyPlan,
  onOpenSeatWatcher,
  onOpenEditTitle,
  onExportICS,
  onCopyShareLink,
  onOpenCompareModal,
  onSyncEnrolledCourses,
  onOpenSuggestModal,
  onToggleDevLog,
  onOpenResetModal,
  onMovePriority,
  onUpdateSection,
  onSetReserveSection,
  onRemoveItem,
  onAddWatchedSection,
}) => {
  const [showToolsDropdown, setShowToolsDropdown] = useState(false);
  const toolsDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        toolsDropdownRef.current &&
        !toolsDropdownRef.current.contains(e.target as Node)
      ) {
        setShowToolsDropdown(false);
      }
    };
    if (showToolsDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showToolsDropdown]);

  const studentGPA = cachedProfile?.gpa ?? 0;
  const isHonorStudent = studentGPA >= 85;
  const hasAcademicWarning = hasStudentAcademicWarning(cachedProfile);
  const creditLimits = getRegistrationCreditLimits(
    cachedProfile,
    selectedSemester,
  );
  const minAllowedCredits = creditLimits.minCredits;
  const maxAllowedCredits = creditLimits.maxCredits;
  const isSummerSemester = creditLimits.isSummer;
  const isExceeded = currentPlan.totalCredits > maxAllowedCredits;
  const isOptimal =
    currentPlan.totalCredits >= minAllowedCredits && !isExceeded;

  return (
    <>
      <div
        role="tablist"
        aria-label="خطط التسجيل البديلة"
        className="flex items-center gap-2 p-1 bg-[var(--sunken)] rounded-[var(--r-surface)] border border-[var(--line)] text-xs"
      >
        {(["A", "B", "C"] as PlanKey[]).map((key) => {
          const plan = plans[key];
          const isSelected = activeTab === key;
          const label =
            key === "A"
              ? "الخطة الأساسية"
              : key === "B"
                ? "الخطة البديلة 1"
                : "الخطة البديلة 2";
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectTab(key)}
              className={cn(
                "flex-1 py-2 px-3 rounded-[var(--r-control)] transition-all font-semibold flex items-center justify-between cursor-pointer",
                isSelected
                  ? "bg-[var(--surface)] text-[var(--accent)] font-bold border border-[var(--line-control)]"
                  : "text-[var(--text-2)] hover:text-[var(--text)]",
              )}
            >
              <span>{label}</span>
              <span className="text-[11px] tabular-nums">
                {plan.items.length} مواد • {plan.totalCredits} س
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm sm:text-base text-[var(--text)]">
              {currentPlan.title}
            </span>
            <button
              type="button"
              onClick={onOpenEditTitle}
              aria-label="تعديل اسم الخطة"
              className="p-1 rounded-lg text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
              title="تعديل وتخصيص اسم الخطة (مثلاً: خطة الدوام الخفيف)"
            >
              <Pencil size={13} aria-hidden="true" />
            </button>
            <span className="text-xs text-[var(--text-2)]">
              ({currentPlan.totalCredits} ساعة معتمدة • {totalGapHours} ساعات
              انتظار أسبوعياً)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-28 h-1.5 rounded-full bg-[var(--sunken)] overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  isOptimal
                    ? "bg-emerald-600"
                    : isExceeded
                      ? "bg-rose-600"
                      : "bg-amber-600",
                )}
                style={{
                  width: `${Math.min(100, Math.round((currentPlan.totalCredits / maxAllowedCredits) * 100))}%`,
                }}
              />
            </div>
            <span className="text-[11px] text-[var(--text-2)] tabular-nums">
              {currentPlan.totalCredits} / {maxAllowedCredits} ساعة
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAddModal}
            className="px-3.5 py-2 rounded-[var(--r-control)] text-xs font-bold bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-95 transition-all cursor-pointer flex items-center gap-1.5"
          >
            <Plus size={14} aria-hidden="true" />
            <span>إضافة مادة</span>
          </button>

          {activeTab === "A" ? (
            <button
              type="button"
              onClick={onImportWeeklySchedule}
              className="px-3 py-2 rounded-[var(--r-control)] text-xs font-semibold bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Calendar size={14} aria-hidden="true" />
              <span>استيراد جدول الفصل</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onCopyPlan("A", activeTab)}
              className="px-3 py-2 rounded-[var(--r-control)] text-xs font-semibold bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Copy size={14} aria-hidden="true" />
              <span>نسخ من الخطة 1</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSeatWatcher}
            className={cn(
              "px-3 py-2 rounded-[var(--r-control)] text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5",
              seatWatchList.some((i) => i.isAvailable)
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-bold"
                : "bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] border-[var(--line-control)]",
            )}
            title="مراقبة المقاعد الشاغرة في الشعب الممتلئة"
          >
            <Radio
              size={14}
              className={
                seatWatchList.length > 0
                  ? "text-amber-700 dark:text-amber-400"
                  : ""
              }
              aria-hidden="true"
            />
            <span>مراقبة المقاعد</span>
            {seatWatchList.length > 0 && (
              <span className="w-5 h-5 rounded-[6px] bg-[var(--accent)] text-[var(--text-on-accent)] text-[10px] flex items-center justify-center font-bold">
                {seatWatchList.length}
              </span>
            )}
          </button>

          <div className="relative" ref={toolsDropdownRef}>
            <button
              type="button"
              aria-expanded={showToolsDropdown}
              aria-haspopup="menu"
              onClick={() => setShowToolsDropdown((prev) => !prev)}
              className={cn(
                "px-3.5 py-2 rounded-[8px] text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5",
                showToolsDropdown
                  ? "bg-[var(--sunken)] text-[var(--text)] border-[var(--line-control)]"
                  : "bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] border-[var(--line-control)]",
              )}
              title="أدوات وخيارات إضافية لتخصيص الخطة والرسوم والمزامنة"
            >
              <span>أدوات إضافية</span>
              <ChevronDown
                size={14}
                className={cn(
                  "transition-transform duration-200",
                  showToolsDropdown && "rotate-180",
                )}
                aria-hidden="true"
              />
            </button>

            {showToolsDropdown && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-2 w-64 rounded-[8px] bg-[var(--surface)] border border-[var(--line)] p-1.5 z-40 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onExportICS();
                    setShowToolsDropdown(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer text-right"
                >
                  <Calendar size={14} className="shrink-0" aria-hidden="true" />
                  <span>تصدير إلى تقويم الهاتف</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCopyShareLink();
                    setShowToolsDropdown(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer text-right"
                >
                  <LinkIcon size={14} className="shrink-0" aria-hidden="true" />
                  <span>نسخ رابط الخطة</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenCompareModal();
                    setShowToolsDropdown(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer text-right"
                >
                  <Eye size={14} className="shrink-0" aria-hidden="true" />
                  <span>مقارنة الخطط الثلاث</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSyncEnrolledCourses();
                    setShowToolsDropdown(false);
                  }}
                  disabled={isSyncingEnrolled}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer text-right"
                >
                  <CheckCheck
                    size={14}
                    className={
                      isSyncingEnrolled
                        ? "animate-spin text-emerald-700 dark:text-emerald-400 shrink-0"
                        : "text-emerald-700 dark:text-emerald-400 shrink-0"
                    }
                    aria-hidden="true"
                  />
                  <span>
                    {isSyncingEnrolled
                      ? "جاري المطابقة..."
                      : "مطابقة المواد المسجلة بالبوابة"}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenSuggestModal();
                    setShowToolsDropdown(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer text-right"
                >
                  <ListPlus
                    size={14}
                    className="text-amber-700 dark:text-amber-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>اقتراح مواد اختيارية</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleDevLog();
                    setShowToolsDropdown(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer text-right"
                >
                  <Code2
                    size={14}
                    className="text-violet-700 dark:text-violet-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {showDevLog ? "إخفاء سجل العمليات" : "عرض سجل العمليات"}
                  </span>
                </button>
                <div className="my-1 border-t border-[var(--line)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenResetModal();
                    setShowToolsDropdown(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer text-right"
                >
                  <RotateCcw
                    size={14}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                  <span>إعادة ضبط الخطة</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <PlanDiagnosticsBanner
        allDiagnostics={allDiagnostics}
        isHonorStudent={isHonorStudent}
        isSummerSemester={isSummerSemester}
        totalCredits={currentPlan.totalCredits}
        studentGPA={studentGPA}
        hasAcademicWarning={hasAcademicWarning}
      />

      <PlanItemsTable
        items={currentPlan.items}
        activeTab={activeTab}
        courseMap={courseMap}
        enrolledCoursesMap={enrolledCoursesMap}
        seatWatchList={seatWatchList}
        currentWeeklySchedule={currentWeeklySchedule}
        onMovePriority={onMovePriority}
        onUpdateSection={onUpdateSection}
        onSetReserveSection={onSetReserveSection}
        onRemoveItem={onRemoveItem}
        onOpenAddModal={onOpenAddModal}
        onImportWeeklySchedule={onImportWeeklySchedule}
        onAddWatchedSection={onAddWatchedSection}
      />

      <RegistrationDispatcher
        itemsCount={currentPlan.items.length}
        isLiveMode={isLiveMode}
        isExecuting={isExecuting}
        isTestingRequest={isTestingRequest}
        isScheduled={isScheduled}
        scheduledTime={scheduledTime}
        countdownText={countdownText}
        autoFallback={autoFallback}
        onSetAutoFallback={onSetAutoFallback}
        onSetScheduledTime={onSetScheduledTime}
        onStartSchedule={onStartSchedule}
        onCancelSchedule={onCancelSchedule}
        onExecuteNow={onExecuteNow}
        onTestRequest={onTestRequest}
      />
    </>
  );
};
