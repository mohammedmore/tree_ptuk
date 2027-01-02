import React, { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Check, Pin } from "lucide-react";
import { cn } from "../../utils";
import { usePlannerNodeActions } from "./PlannerNodeActionsContext";

export interface CourseNodeData extends Record<string, unknown> {
  id: string;
  label: string;
  credits: number;
  isSelected?: boolean;
  isPinned?: boolean;
  isFocused?: boolean;
  isPrerequisite?: boolean;
  isDependent?: boolean;
  isInPath?: boolean;
  isCompleted?: boolean;
  isAvailable?: boolean;
  isPlanned?: boolean;
  isElective?: boolean;
  isCriticalPath?: boolean;
  isInActiveCriticalPath?: boolean;
  criticalPathsCount?: number;
  grade?: number;
  showGrades?: boolean;
  minCredits?: number;
  hasCoRequisite?: boolean;
  offeringSeason?: "first" | "second" | "both" | "summer";
  opacity?: number;
  isDimmed?: boolean;
  toggleCompleted?: () => void;
  showDetails?: () => void;
  togglePin?: () => void;
}

export type CourseFlowNode = Node<CourseNodeData, "courseNode">;

const CourseNodeComponent = ({
  data,
  isConnectable,
}: NodeProps<CourseFlowNode>) => {
  const {
    id,
    label,
    credits,
    isSelected,
    isPinned,
    isFocused,
    isPrerequisite,
    isDependent,
    isCompleted,
    isAvailable,
    isPlanned,
    isElective,
    isCriticalPath,
    isInActiveCriticalPath,
    criticalPathsCount,
    grade,
    showGrades,
    minCredits,
    hasCoRequisite,
    offeringSeason,
    toggleCompleted,
    showDetails,
    togglePin,
    opacity = 1,
  } = data;

  const actions = usePlannerNodeActions();

  const isDimmed = data.isDimmed || (opacity !== undefined && opacity < 0.8);
  const isLocked = !isCompleted && !isAvailable;

  const handleDetails = () => {
    if (actions) {
      actions.onSelectDetails(id);
    } else {
      showDetails?.();
    }
  };

  const handlePin = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (actions) {
      actions.onTogglePin(id);
    } else {
      togglePin?.();
    }
  };

  const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (isLocked) return;
    if (actions) {
      actions.onToggleComplete(id);
    } else {
      toggleCompleted?.();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (
      event.key === "ArrowUp" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight"
    ) {
      event.preventDefault();
      actions?.onNavigateCourse(id, event.key);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleDetails();
    }
  };

  const statusBar = isInActiveCriticalPath
    ? "bg-[var(--status-critical)]"
    : isCompleted
      ? "bg-[var(--status-completed)]"
      : isPrerequisite
        ? "bg-[var(--status-available)]"
        : isDependent
          ? "bg-[var(--status-completed)]"
          : isLocked
            ? "bg-[var(--status-locked)]"
            : "bg-[var(--status-available)]";

  const borderTone =
    isInActiveCriticalPath && !isCompleted
      ? "border-[var(--status-critical)] ring-2 ring-[var(--status-critical)]/60"
      : isPrerequisite
        ? "border-[var(--status-available)] ring-1 ring-[var(--status-available)]/45"
        : isDependent
          ? "border-[var(--status-completed)] ring-1 ring-[var(--status-completed)]/45"
          : "border-[var(--border-subtle)] hover:border-[var(--border-strong)]";

  const isHighlighted = isFocused || isPinned || isSelected;

  const statusLabel = isCompleted
    ? "منجز"
    : isPlanned
      ? "مخطط"
      : isAvailable
        ? "متاح للتسجيل"
        : "مغلق بمتطلب سابق";

  const hints: string[] = [];
  if (isElective) hints.push("اختياري");
  if (isCriticalPath) {
    hints.push(
      criticalPathsCount && criticalPathsCount > 1
        ? `ضمن ${criticalPathsCount} مسارات تخرج حرجة`
        : "ضمن المسار الحرج",
    );
  }
  if (isPrerequisite) hints.push("متطلب سابق للمادة المحددة");
  if (isDependent) hints.push("تفتحها المادة المحددة");
  if (offeringSeason === "first") hints.push("تطرح في الفصل الأول");
  if (offeringSeason === "second") hints.push("تطرح في الفصل الثاني");
  if (offeringSeason === "summer") hints.push("تطرح في الفصل الصيفي");
  if (minCredits && minCredits > 0) hints.push(`يشترط ${minCredits} ساعة`);
  if (hasCoRequisite) hints.push("يشترط مساقاً متزامناً");
  const fullTitle = hints.length > 0 ? `${label} — ${hints.join("، ")}` : label;

  return (
    <div
      dir="rtl"
      role="button"
      tabIndex={0}
      data-course-id={id}
      title={fullTitle}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space"
      aria-label={`مساق ${label}، رمز ${id}، ${credits} ساعات معتمدة، الحالة: ${statusLabel}`}
      onKeyDown={handleKeyDown}
      onFocus={() => {
        actions?.onFocusCourse(id);
      }}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(
            event.relatedTarget as globalThis.Node | null,
          )
        ) {
          actions?.onFocusCourse(null);
        }
      }}
      onClick={handleDetails}
      className={cn(
        "group relative flex flex-col justify-between gap-1 overflow-hidden select-none cursor-pointer box-border",
        "w-[220px] h-[78px] min-h-[70px] pt-[10px] pr-[15px] pb-[10px] pl-[12px]",
        "rounded-xl border shadow-[var(--shadow-card)]",
        isCompleted
          ? "bg-[var(--accent-soft)]/35 hover:bg-[var(--accent-soft)]/55"
          : "bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
        "transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]",
        borderTone,
        isElective && !isCompleted && "border-dashed",
        isHighlighted && "z-20 ring-2 ring-[var(--accent-primary)]",
        isLocked &&
          !isDimmed &&
          !isPrerequisite &&
          !isDependent &&
          "opacity-[0.72]",
        isDimmed && "opacity-30 grayscale-[35%]",
      )}
    >
      <div
        aria-hidden="true"
        className={cn("absolute right-0 top-0 bottom-0 w-[3.5px]", statusBar)}
      />

      <Handle
        type="target"
        position={Position.Right}
        isConnectable={isConnectable}
        className="w-1.5 h-1.5 opacity-0 pointer-events-none"
      />

      <span
        className={cn(
          "block text-[13.5px] font-semibold leading-snug line-clamp-2 text-right",
          isLocked
            ? "text-[var(--text-secondary)]"
            : "text-[var(--text-primary)]",
        )}
      >
        {label}
      </span>

      <div className="flex items-center justify-between gap-1.5 min-h-[20px]">
        <div className="flex items-center gap-1.5 min-w-0 tabular-nums">
          <bdi className="truncate text-[11px] text-[var(--text-muted)] tabular-nums">
            {id}
          </bdi>
          <span
            aria-hidden="true"
            className="text-[11px] text-[var(--text-muted)]"
          >
            ·
          </span>
          <span className="shrink-0 text-[11px] text-[var(--text-secondary)] tabular-nums">
            {credits} س
          </span>
          {isPlanned && !isCompleted && (
            <span className="shrink-0 text-[10.5px] font-medium text-[var(--status-available)]">
              مخطط
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {showGrades && typeof grade === "number" && (
            <span
              className={cn(
                "px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border text-[10px] font-semibold tabular-nums leading-none privacy-sensitive",
                grade >= 60 || grade === -1
                  ? "text-[var(--text-secondary)] border-[var(--border-subtle)]"
                  : "text-[var(--status-danger)] bg-[var(--danger-soft)] border-[var(--status-danger)]/40",
              )}
              title={
                grade === -1 ? "معفى / معادلة" : `العلامة المكتسبة: ${grade}`
              }
            >
              {grade === -1 ? "معفى" : grade}
            </span>
          )}

          <button
            type="button"
            onClick={handlePin}
            title={isPinned ? "إلغاء تثبيت المسار" : "تثبيت مسار هذه المادة"}
            aria-label={
              isPinned ? "إلغاء تثبيت المسار" : "تثبيت مسار هذه المادة"
            }
            aria-pressed={Boolean(isPinned)}
            className={cn(
              "w-5 h-5 rounded-md flex items-center justify-center transition-colors cursor-pointer",
              isPinned
                ? "text-[var(--accent-primary)] bg-[var(--accent-soft)]"
                : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]",
            )}
          >
            <Pin size={11} className={cn(isPinned && "fill-current")} />
          </button>

          <button
            type="button"
            disabled={isLocked}
            onClick={handleToggle}
            aria-label={
              isCompleted
                ? `إلغاء إنجاز ${label}`
                : isPlanned
                  ? `تحديد ${label} كمنجزة (مخططة)`
                  : `تحديد ${label} كمنجزة`
            }
            title={
              isCompleted
                ? "مادة منجزة - انقر للإلغاء"
                : isPlanned
                  ? "مادة مخططة - انقر للتحديد كمنجزة"
                  : isLocked
                    ? "مادة مغلقة - تشترط متطلبات سابقة"
                    : "تحديد كمنجزة"
            }
            className={cn(
              "w-5 h-5 rounded-md flex items-center justify-center transition-opacity cursor-pointer",
              isCompleted
                ? "text-[var(--status-completed)] bg-[var(--accent-soft)] hover:bg-[var(--bg-hover)]"
                : isLocked
                  ? "opacity-0 pointer-events-none"
                  : "border border-[var(--border-strong)] text-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 hover:text-[var(--status-completed)] hover:border-[var(--status-completed)]",
            )}
          >
            <Check size={12} strokeWidth={2.6} />
          </button>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Left}
        isConnectable={isConnectable}
        className="w-1.5 h-1.5 opacity-0 pointer-events-none"
      />
    </div>
  );
};

function areCourseNodePropsEqual(
  prevProps: NodeProps<CourseFlowNode>,
  nextProps: NodeProps<CourseFlowNode>,
): boolean {
  const p = prevProps.data;
  const n = nextProps.data;

  return (
    p.id === n.id &&
    p.label === n.label &&
    p.credits === n.credits &&
    p.isCompleted === n.isCompleted &&
    p.isAvailable === n.isAvailable &&
    p.isPlanned === n.isPlanned &&
    p.isSelected === n.isSelected &&
    p.isPinned === n.isPinned &&
    p.isFocused === n.isFocused &&
    p.isPrerequisite === n.isPrerequisite &&
    p.isDependent === n.isDependent &&
    p.isInPath === n.isInPath &&
    p.isElective === n.isElective &&
    p.opacity === n.opacity &&
    p.isDimmed === n.isDimmed &&
    p.isCriticalPath === n.isCriticalPath &&
    p.isInActiveCriticalPath === n.isInActiveCriticalPath &&
    p.criticalPathsCount === n.criticalPathsCount &&
    p.grade === n.grade &&
    p.showGrades === n.showGrades &&
    p.minCredits === n.minCredits &&
    p.hasCoRequisite === n.hasCoRequisite &&
    p.offeringSeason === n.offeringSeason &&
    prevProps.selected === nextProps.selected
  );
}

export const CourseNode = memo(CourseNodeComponent, areCourseNodePropsEqual);
export default CourseNode;
