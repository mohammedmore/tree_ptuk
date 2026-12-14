import React, { useState, useRef, useEffect } from "react";
import {
  Printer,
  Share2,
  LayoutGrid,
  Calendar,
  Image as ImageIcon,
  Plus,
  Copy,
  Edit2,
  Trash2,
  Check,
  Bookmark,
  Download,
  ChevronDown,
} from "lucide-react";
import { SEMESTERS } from "../../constants";
import type { ScheduleDraft } from "../../core/scheduleDrafts";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";

interface ScheduleHeaderProps {
  syncTimeText: string;
  scheduledCount: number;
  gapStats: { totalGaps: number; rating: string };
  selectedSemester: string;
  onChangeSemester: (sem: string) => void;
  onOpenSolver: () => void;
  isExportingPng: boolean;
  onExportPng: () => void;
  onExportICal: () => void;
  onPrint: () => void;
  onShareSchedule?: () => void;
  drafts: ScheduleDraft[];
  activeDraftId: string;
  onSelectDraft: (draftId: string) => void;
  onCreateNewDraft: () => void;
  onDuplicateDraft: (draftId: string) => void;
  onDeleteDraft: (draftId: string) => void;
  onRenameDraft: (draftId: string, newName: string) => void;
}

export const ScheduleHeader: React.FC<ScheduleHeaderProps> = ({
  syncTimeText,
  scheduledCount,
  gapStats,
  selectedSemester,
  onChangeSemester,
  onOpenSolver,
  isExportingPng,
  onExportPng,
  onExportICal,
  onPrint,
  onShareSchedule,
  drafts,
  activeDraftId,
  onSelectDraft,
  onCreateNewDraft,
  onDuplicateDraft,
  onDeleteDraft,
  onRenameDraft,
}) => {
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editDraftName, setEditDraftName] = useState("");
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingDraftId) {
      requestAnimationFrame(() => renameInputRef.current?.focus());
    }
  }, [editingDraftId]);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setIsExportMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const commitDraftRename = (draftId: string) => {
    if (editDraftName.trim()) {
      onRenameDraft(draftId, editDraftName);
    }
    setEditingDraftId(null);
  };

  return (
    <header className="px-4 sm:px-6 py-4 border-b border-[var(--line)] bg-[var(--bg)] shrink-0">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[var(--text)] font-['Noto_Naskh_Arabic',serif] leading-tight">
            الجدول الأسبوعي
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-[12.5px] text-[var(--text-2)]">
              آخر تحديث للشعب: {syncTimeText}
            </span>
            {scheduledCount > 0 && (
              <>
                <span className="text-[12px] text-[var(--text-2)]">•</span>
                <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--line)]">
                  {scheduledCount} أوقات محاضرات
                </span>
                <span
                  className={cn(
                    "text-[11.5px] px-2 py-0.5 rounded-full border font-medium",
                    gapStats.totalGaps === 0
                      ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/20"
                      : gapStats.totalGaps <= 3
                        ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20"
                        : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/20",
                  )}
                >
                  أوقات الفراغ: {gapStats.totalGaps} س • {gapStats.rating}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <select
            aria-label="اختر الفصل الدراسي"
            value={selectedSemester}
            onChange={(e) => onChangeSemester(e.target.value)}
            className="h-[var(--control-h)] px-3 text-[13px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
          >
            {SEMESTERS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <button
            type="button"
            id="smart-schedule-solver-btn"
            onClick={onOpenSolver}
            className="min-h-[var(--control-h)] px-3 text-[13px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] border border-[var(--accent)] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center gap-1.5"
            title="توليد وحل الجداول واختيار الشعب المفضلة"
          >
            <LayoutGrid size={14} aria-hidden="true" />
            <span>إنشاء جدول</span>
          </button>

          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              id="export-menu-btn"
              aria-expanded={isExportMenuOpen}
              aria-haspopup="menu"
              onClick={() => {
                triggerHaptic("selection");
                setIsExportMenuOpen((prev) => !prev);
              }}
              disabled={scheduledCount === 0}
              className="min-h-[var(--control-h)] px-3 text-[13px] font-medium text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              title="خيارات تصدير الجدول (صورة، تقويم، طباعة)"
            >
              <Download size={14} aria-hidden="true" />
              <span>تصدير الجدول</span>
              <ChevronDown
                size={13}
                aria-hidden="true"
                className={cn(
                  "transition-transform duration-150",
                  isExportMenuOpen && "rotate-180",
                )}
              />
            </button>

            {isExportMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1.5 w-52 bg-[var(--surface)] border border-[var(--line-control)] rounded-xl shadow-lg z-50 py-1 divide-y divide-[var(--line)] animate-in fade-in zoom-in-95 duration-100"
              >
                <div className="p-1 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    id="export-png-btn"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      onExportPng();
                    }}
                    disabled={isExportingPng}
                    className="w-full h-8 px-2.5 text-right text-[12px] text-[var(--text)] hover:bg-[var(--sunken)] rounded-lg transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>حفظ كصورة (PNG)</span>
                    <ImageIcon
                      size={14}
                      aria-hidden="true"
                      className="text-[var(--text-2)]"
                    />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    id="export-ical-btn"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      onExportICal();
                    }}
                    className="w-full h-8 px-2.5 text-right text-[12px] text-[var(--text)] hover:bg-[var(--sunken)] rounded-lg transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>تقويم الهاتف (.ics)</span>
                    <Calendar
                      size={14}
                      aria-hidden="true"
                      className="text-[var(--text-2)]"
                    />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    id="export-print-btn"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      onPrint();
                    }}
                    className="w-full h-8 px-2.5 text-right text-[12px] text-[var(--text)] hover:bg-[var(--sunken)] rounded-lg transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>طباعة الجدول / PDF</span>
                    <Printer
                      size={14}
                      aria-hidden="true"
                      className="text-[var(--text-2)]"
                    />
                  </button>
                </div>
              </div>
            )}
          </div>

          {onShareSchedule && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onShareSchedule();
              }}
              disabled={scheduledCount === 0}
              className="min-h-[var(--control-h)] px-3 text-[13px] font-medium text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              title="مشاركة الجدول مع زملائك برمز سحابي أو QR"
            >
              <Share2 size={14} aria-hidden="true" />
              <span>مشاركة</span>
            </button>
          )}
        </div>
      </div>

      {/* Drafts Toolbar Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--line)] mt-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <span className="text-xs font-bold text-[var(--text-2)] flex items-center gap-1.5 shrink-0 ml-1">
            <Bookmark
              size={13}
              aria-hidden="true"
              className="text-amber-700 dark:text-amber-400"
            />
            <span>مسودات الجدول:</span>
          </span>

          {drafts.map((d) => {
            const isActive = d.id === activeDraftId;
            const isEditing = editingDraftId === d.id;

            return (
              <div
                key={d.id}
                className={cn(
                  "h-8 px-2.5 rounded-lg border text-xs flex items-center gap-1.5 transition-all shrink-0",
                  isActive
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)] font-bold shadow-2xs"
                    : "bg-[var(--surface)] border-[var(--line-control)] text-[var(--text-2)] hover:text-[var(--text)]",
                )}
              >
                {isEditing ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    aria-label="اسم المسودة"
                    value={editDraftName}
                    onChange={(e) => setEditDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitDraftRename(d.id);
                      if (e.key === "Escape") setEditingDraftId(null);
                    }}
                    onBlur={() => commitDraftRename(d.id)}
                    className="w-24 h-6 px-1.5 rounded text-xs text-black bg-white outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectDraft(d.id)}
                    className="flex items-center gap-1.5 cursor-pointer"
                    title="التبديل إلى هذه المسودة"
                  >
                    <span>{d.name}</span>
                    {isActive && (
                      <Check size={12} strokeWidth={3} aria-hidden="true" />
                    )}
                  </button>
                )}

                <div className="flex items-center gap-0.5 border-r border-current/20 pr-1 mr-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic("selection");
                      setEditingDraftId(d.id);
                      setEditDraftName(d.name);
                    }}
                    className="min-w-[28px] min-h-[28px] flex items-center justify-center p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
                    title="إعادة تسمية المسودة"
                    aria-label={`إعادة تسمية ${d.name}`}
                  >
                    <Edit2 size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic("selection");
                      onDuplicateDraft(d.id);
                    }}
                    className="min-w-[28px] min-h-[28px] flex items-center justify-center p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
                    title="نسخ هذه المسودة"
                    aria-label={`نسخ ${d.name}`}
                  >
                    <Copy size={13} aria-hidden="true" />
                  </button>
                  {drafts.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic("warning");
                        onDeleteDraft(d.id);
                      }}
                      className={cn(
                        "min-w-[28px] min-h-[28px] flex items-center justify-center p-1 rounded-lg cursor-pointer transition-colors",
                        isActive
                          ? "hover:bg-black/15 text-current"
                          : "hover:bg-rose-500/20 text-rose-700 dark:text-rose-400",
                      )}
                      title="حذف هذه المسودة"
                      aria-label={`حذف ${d.name}`}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onCreateNewDraft}
            className="h-8 px-2.5 rounded-lg border border-dashed border-[var(--line-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] text-[var(--text-2)] hover:text-[var(--text)] font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            title="إنشاء مسودة جدول جديدة لهذا الفصل"
          >
            <Plus
              size={13}
              aria-hidden="true"
              className="text-[var(--accent)]"
            />
            <span>مسودة جديدة</span>
          </button>
        </div>

        <span className="text-[11px] text-[var(--text-2)] hidden md:inline">
          يمكنك حفظ عدة جداول بديلة (A / B / C) والتبديل بينها بنقرة واحدة
        </span>
      </div>
    </header>
  );
};
