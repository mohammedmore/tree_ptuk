import React, { useState, useRef, useEffect, useMemo } from "react";
import { Search, ChevronDown, Check, X, User, Calendar } from "lucide-react";
import {
  cn,
  normalizeArabicText,
  matchDoctorName,
  wordsMatch,
} from "../../utils";

interface DoctorFilterComboboxProps {
  allInstructors: string[];
  doctorCourseCountMap: Record<string, number>;
  selectedInstructor: string;
  onSelectInstructor: (inst: string) => void;
  onOpenDoctorSchedule: (docName: string) => void;
}

const renderHighlightedDoctorName = (doc: string, query: string) => {
  const qClean = query.trim();
  if (!qClean) return doc;
  const qTokens = normalizeArabicText(qClean)
    .split(" ")
    .filter((t) => t.length > 0);
  if (qTokens.length === 0) return doc;

  const words = doc.split(" ");
  return words.map((word, idx) => {
    const isMatch = qTokens.some((t) => wordsMatch(word, t));
    return (
      <React.Fragment key={idx}>
        {idx > 0 && " "}
        {isMatch ? (
          <span className="font-bold text-[var(--accent)] underline">
            {word}
          </span>
        ) : (
          <span>{word}</span>
        )}
      </React.Fragment>
    );
  });
};

export const DoctorFilterCombobox: React.FC<DoctorFilterComboboxProps> = ({
  allInstructors,
  doctorCourseCountMap,
  selectedInstructor,
  onSelectInstructor,
  onOpenDoctorSchedule,
}) => {
  const [isDoctorDropdownOpen, setIsDoctorDropdownOpen] = useState(false);
  const [doctorSearchQuery, setDoctorSearchQuery] = useState("");
  const doctorDropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isDoctorDropdownOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [isDoctorDropdownOpen]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        doctorDropdownRef.current &&
        !doctorDropdownRef.current.contains(event.target as Node)
      ) {
        setIsDoctorDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredDoctors = useMemo(() => {
    const q = doctorSearchQuery.trim();
    if (!q) return allInstructors;
    return allInstructors
      .map((doc) => ({
        doc,
        ...matchDoctorName(doc, q),
      }))
      .filter((res) => res.matches)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.doc.localeCompare(b.doc, "ar");
      })
      .map((res) => res.doc);
  }, [allInstructors, doctorSearchQuery]);

  if (allInstructors.length === 0) return null;

  return (
    <div className="relative" ref={doctorDropdownRef}>
      <div
        className={cn(
          "h-[var(--control-h)] rounded-[8px] border transition-colors flex items-center max-w-[240px]",
          selectedInstructor !== "all"
            ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30"
            : "bg-[var(--surface)] text-[var(--text-2)] border-[var(--line-control)]",
        )}
      >
        <button
          type="button"
          aria-expanded={isDoctorDropdownOpen}
          aria-haspopup="listbox"
          onClick={() => setIsDoctorDropdownOpen((prev) => !prev)}
          className="h-full px-2.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-w-0 flex-1 hover:text-[var(--text)]"
          title="فلترة المواد حسب اسم الدكتور (انقر للبحث بالاسم)"
        >
          <User
            size={13}
            aria-hidden="true"
            className={
              selectedInstructor !== "all"
                ? "text-[var(--accent)] shrink-0"
                : "text-[var(--text-2)] shrink-0"
            }
          />
          <span className="truncate">
            {selectedInstructor !== "all"
              ? `د. ${selectedInstructor}`
              : "جميع الدكاترة"}
          </span>
          {selectedInstructor === "all" && (
            <ChevronDown
              size={12}
              aria-hidden="true"
              className="text-[var(--text-2)] shrink-0"
            />
          )}
        </button>

        {selectedInstructor !== "all" && (
          <div className="flex items-center gap-0.5 pl-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDoctorSchedule(selectedInstructor)}
              className="p-1 hover:bg-[var(--accent-soft)] rounded-[6px] cursor-pointer text-[var(--accent)]"
              title="عرض جدول هذا الدكتور الأسبوعي"
              aria-label={`عرض جدول د. ${selectedInstructor} الأسبوعي`}
            >
              <Calendar size={12} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectInstructor("all");
                setDoctorSearchQuery("");
              }}
              className="p-1 hover:bg-[var(--accent-soft)] rounded-[6px] cursor-pointer text-[var(--accent)]"
              title="إلغاء تصفية الدكتور"
              aria-label="إلغاء تصفية الدكتور"
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {isDoctorDropdownOpen && (
        <div className="absolute left-0 sm:right-0 sm:left-auto mt-1 w-64 bg-[var(--surface)] border border-[var(--line-control)] rounded-xl shadow-2xl z-40 p-2 text-xs animate-in fade-in zoom-in-95 duration-150">
          <div className="relative mb-2">
            <Search
              size={14}
              aria-hidden="true"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="ابحث باسم الدكتور"
              value={doctorSearchQuery}
              onChange={(e) => setDoctorSearchQuery(e.target.value)}
              placeholder="ابحث باسم الدكتور (مثلاً: سامر سعيد)..."
              className="w-full h-8 pr-8 pl-6 text-xs bg-[var(--sunken)] border border-[var(--line-control)] rounded-lg text-[var(--text)] placeholder:text-[var(--text-2)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
            {doctorSearchQuery && (
              <button
                type="button"
                onClick={() => setDoctorSearchQuery("")}
                aria-label="مسح بحث الدكتور"
                className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
              >
                <X size={12} aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="listbox"
            aria-label="قائمة الدكاترة"
            className="max-h-56 overflow-y-auto space-y-0.5 custom-scrollbar"
          >
            <button
              type="button"
              role="option"
              aria-selected={selectedInstructor === "all"}
              onClick={() => {
                onSelectInstructor("all");
                setIsDoctorDropdownOpen(false);
                setDoctorSearchQuery("");
              }}
              className={cn(
                "w-full px-2.5 py-1.5 rounded-lg text-right font-medium flex items-center justify-between transition-colors cursor-pointer",
                selectedInstructor === "all"
                  ? "bg-[var(--accent)]/15 text-[var(--accent)] font-bold"
                  : "hover:bg-[var(--sunken)] text-[var(--text)]",
              )}
            >
              <span>جميع الدكاترة ({allInstructors.length})</span>
              {selectedInstructor === "all" && (
                <Check size={13} aria-hidden="true" />
              )}
            </button>

            {filteredDoctors.length === 0 ? (
              <div className="py-4 px-2 text-center text-[11px] text-[var(--text-2)] leading-relaxed">
                لا يوجد دكتور بهذا الاسم.
                <br />
                <span className="text-[10px]">
                  نصيحة: جرب كتابة الاسم الأول واسم العائلة فقط (مثلاً: سامر
                  سعيد).
                </span>
              </div>
            ) : (
              filteredDoctors.map((doc) => {
                const count = doctorCourseCountMap[doc] || 0;
                const isSelected = selectedInstructor === doc;

                return (
                  <div
                    key={doc}
                    className={cn(
                      "w-full rounded-[8px] flex items-center justify-between gap-1 transition-colors",
                      isSelected
                        ? "bg-[var(--accent-soft)] text-[var(--accent)] font-bold"
                        : "hover:bg-[var(--sunken)] text-[var(--text)] font-medium",
                    )}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelectInstructor(doc);
                        setIsDoctorDropdownOpen(false);
                        setDoctorSearchQuery("");
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-right flex items-center justify-between gap-1.5 cursor-pointer"
                    >
                      <div className="truncate flex items-center gap-1.5">
                        <User
                          size={12}
                          aria-hidden="true"
                          className="text-[var(--text-2)] shrink-0"
                        />
                        <span className="truncate">
                          {renderHighlightedDoctorName(doc, doctorSearchQuery)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {count > 0 && (
                          <span className="text-[10px] text-[var(--text-2)] bg-[var(--sunken)] px-1.5 py-0.2 rounded font-mono">
                            {count} {count === 1 ? "مادة" : "مواد"}
                          </span>
                        )}
                        {isSelected && (
                          <Check
                            size={12}
                            aria-hidden="true"
                            className="text-[var(--accent)]"
                          />
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenDoctorSchedule(doc);
                        setIsDoctorDropdownOpen(false);
                      }}
                      className="p-1.5 ml-1 hover:bg-[var(--accent-soft)] text-[var(--accent)] rounded-[6px] cursor-pointer transition-colors shrink-0"
                      title={`عرض جدول د. ${doc} الأسبوعي`}
                      aria-label={`عرض جدول د. ${doc} الأسبوعي`}
                    >
                      <Calendar size={12} aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
