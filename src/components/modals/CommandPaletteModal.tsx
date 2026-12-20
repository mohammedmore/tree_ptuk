import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { Search, Check, X } from "lucide-react";
import type { Course } from "../../data";
import type { AppRoute } from "../../router";
import { cn, normalizeArabicText } from "../../utils";
import { FALLBACK_MAJORS } from "../../services/majorService";
import { themeManager } from "../../themeManager";
import { triggerHaptic } from "../../utils/haptics";
import { togglePrivacyMask } from "../../services/privacyMaskStore";
import { BaseModal } from "../common/BaseModal";

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  courses: Course[];
  completedCourses: Set<string>;
  onNavigate: (route: AppRoute) => void;
  onSelectCourse?: (course: Course) => void;
  onOpenExport?: () => void;
  onOpenMajorSelector?: () => void;
  onSelectMajor?: (majorId: string) => void;
  onOpenComparison?: () => void;
  onOpenCalendar?: () => void;
  onOpenSystemHealth?: () => void;
  onOpenAdvisor?: () => void;
  onPrintTranscript?: () => void;
  activeMajorId?: string;
  isAdmin?: boolean;
}

type ActionCategory = "navigation" | "courses" | "majors" | "theme" | "actions";

interface PaletteAction {
  id: string;
  title: string;
  code?: string;
  subtitle?: string;
  category: ActionCategory;
  isCompleted?: boolean;
  perform: () => void;
  keywords?: string[];
}

const CATEGORY_LABELS: Record<ActionCategory, string> = {
  navigation: "صفحة",
  courses: "مساق",
  majors: "تخصص",
  theme: "مظهر",
  actions: "إجراء",
};

export const CommandPaletteModal: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  courses,
  completedCourses,
  onNavigate,
  onSelectCourse,
  onOpenExport,
  onOpenMajorSelector: _onOpenMajorSelector,
  onSelectMajor,
  onOpenComparison,
  onOpenCalendar,
  onOpenSystemHealth,
  onOpenAdvisor,
  onPrintTranscript,
  activeMajorId: _activeMajorId,
  isAdmin = false,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      triggerHaptic("light");
    }
  }, [isOpen]);

  const actions: PaletteAction[] = useMemo(() => {
    const list: PaletteAction[] = [
      {
        id: "nav-plan",
        title: "الخطة الدراسية وخريطة المتطلبات",
        subtitle: "عرض المتطلبات المسبقة ومسار التخرج",
        category: "navigation",
        perform: () => onNavigate("plan"),
        keywords: ["خطة", "خريطة", "شجرة", "مسار", "plan", "tree"],
      },
      {
        id: "nav-semester-planning",
        title: "تخطيط الفصل الدراسي",
        subtitle: "بناء خطة الفصول القادمة وتوزيع الساعات",
        category: "navigation",
        perform: () => onNavigate("semester-planning"),
        keywords: ["تخطيط", "فصل", "فصول", "semester", "planning"],
      },
      {
        id: "nav-courses",
        title: "المواد والشعب الدراسية",
        subtitle: "البحث في الشعب والمحاضرين والمقاعد",
        category: "navigation",
        perform: () => onNavigate("courses"),
        keywords: ["مواد", "شعب", "دليل", "courses", "sections"],
      },
      {
        id: "nav-schedule",
        title: "الجدول الأسبوعي ومولد التوافقات",
        subtitle: "حل التعارضات وتوزيع المحاضرات",
        category: "navigation",
        perform: () => onNavigate("schedule"),
        keywords: ["جدول", "أسبوعي", "تعارض", "schedule", "weekly"],
      },
      {
        id: "nav-gpa",
        title: "المعدل والدرجات",
        subtitle: "حساب المعدل الفصلي والتراكمي وسيناريوهات العلامات",
        category: "navigation",
        perform: () => onNavigate("gpa"),
        keywords: ["معدل", "تراكمي", "فصلي", "درجات", "gpa", "calculator"],
      },
      {
        id: "nav-registration",
        title: "تثبيت وتسجيل المواد",
        subtitle: "الربط مع البوابة وحجز الشعب",
        category: "navigation",
        perform: () => onNavigate("registration"),
        keywords: ["تسجيل", "تثبيت", "بوابة", "registration"],
      },
      {
        id: "action-calendar",
        title: "التقويم الأكاديمي المعتمد",
        subtitle:
          "مواعيد الامتحانات النصفية والنهائية والسحب والإضافة والعطل الرسمية",
        category: "actions",
        perform: () => {
          onOpenCalendar?.();
        },
        keywords: [
          "تقويم",
          "أكاديمي",
          "امتحانات",
          "نصفي",
          "نهائي",
          "سحب",
          "إضافة",
          "calendar",
          "dates",
        ],
      },
      ...(isAdmin
        ? [
            {
              id: "action-system-health",
              title: "مراقبة واستقرار النظام",
              subtitle:
                "تتبع زمن الاستجابة وحالة بوابة Edugate واستهلاك الذاكرة للمشرفين",
              category: "actions" as const,
              perform: () => {
                onOpenSystemHealth?.();
              },
              keywords: [
                "حالة",
                "النظام",
                "مراقبة",
                "أداء",
                "استقرار",
                "سيرفر",
                "health",
                "status",
                "latency",
                "observability",
                "metrics",
                "edugate",
                "admin",
              ],
            },
          ]
        : []),
      {
        id: "action-academic-advisor",
        title: "المرشد الأكاديمي والمسار الحرج",
        subtitle:
          "كشف المواد العنقودية ومحاكاة تأخير التخرج والتوصية بالفصل القادم",
        category: "actions",
        perform: () => {
          onOpenAdvisor?.();
        },
        keywords: [
          "مرشد",
          "أكاديمي",
          "مسار",
          "حرج",
          "اختناق",
          "تخرج",
          "معدل",
          "توصية",
          "advisor",
          "critical",
          "path",
          "gpa",
        ],
      },
      {
        id: "action-export",
        title: "تصدير الخطة والجدول",
        subtitle: "حفظ كملف PDF أو صورة أو تقويم iCal",
        category: "actions",
        perform: () => {
          onOpenExport?.();
        },
        keywords: ["تصدير", "pdf", "ical", "حفظ", "export"],
      },
      {
        id: "action-compare",
        title: "مقارنة مادتين اختياريتين جنباً إلى جنب",
        subtitle: "مقارنة الساعات والمتطلبات ومواعيد الشعب",
        category: "actions",
        perform: () => {
          onOpenComparison?.();
        },
        keywords: ["مقارنة", "اختياري", "مساقات", "compare"],
      },
      {
        id: "action-print-a4",
        title: "طباعة السجل الأكاديمي الورقي (A4)",
        subtitle: "إخراج وثيقة نظيفة معتمدة خالية من عناصر الواجهة",
        category: "actions",
        perform: () => {
          if (onPrintTranscript) {
            onPrintTranscript();
          } else {
            window.print();
          }
        },
        keywords: ["طباعة", "ورقي", "a4", "سجل", "print", "transcript"],
      },
      {
        id: "action-privacy-mask",
        title: "تبديل وضع حماية الخصوصية والتمويه",
        subtitle: "تمويه المعدل والدرجات تلقائياً في الأماكن العامة",
        category: "actions",
        perform: () => {
          togglePrivacyMask();
          triggerHaptic("selection");
        },
        keywords: [
          "خصوصية",
          "تمويه",
          "إخفاء",
          "علامات",
          "معدل",
          "privacy",
          "mask",
          "blur",
        ],
      },
      {
        id: "theme-light",
        title: "تفعيل المظهر الفاتح",
        subtitle: "المظهر الأكاديمي الافتراضي عالي التباين",
        category: "theme",
        perform: () => themeManager.setTheme("light"),
        keywords: ["فاتح", "مضيء", "نهاري", "light", "sun"],
      },
      {
        id: "theme-dark",
        title: "تفعيل المظهر الداكن",
        subtitle: "سطح داكن محايد مريح للإضاءة المنخفضة",
        category: "theme",
        perform: () => themeManager.setTheme("dark"),
        keywords: ["داكن", "ليلي", "dark", "night"],
      },
      {
        id: "theme-oled",
        title: "تفعيل وضع OLED الأسود الخالص",
        subtitle: "تباين أسود خالص لشاشات OLED",
        category: "theme",
        perform: () => themeManager.setTheme("oled"),
        keywords: ["oled", "اسود", "بطارية", "black"],
      },
      {
        id: "theme-contrast",
        title: "تفعيل نمط التباين العالي",
        subtitle: "وضوح معزز للقراءة تحت الإضاءة القوية",
        category: "theme",
        perform: () => themeManager.setTheme("high-contrast"),
        keywords: ["تباين", "عالي", "شمس", "contrast", "high-contrast"],
      },
    ];

    FALLBACK_MAJORS.forEach((m) => {
      list.push({
        id: `major-${m.id}`,
        title: `التبديل إلى تخصص: ${m.name}`,
        code: m.code,
        subtitle: m.college,
        category: "majors",
        perform: () => {
          onSelectMajor?.(m.id);
        },
        keywords: [m.name, m.code, m.college, "تخصص", "major"],
      });
    });

    courses.forEach((c) => {
      const isDone = completedCourses.has(c.id);
      list.push({
        id: `course-${c.id}`,
        title: c.name,
        code: c.id,
        subtitle: `${c.category} · ${c.credits} س`,
        category: "courses",
        isCompleted: isDone,
        perform: () => {
          if (onSelectCourse) {
            onSelectCourse(c);
          } else {
            onNavigate("courses");
          }
        },
        keywords: [c.id, c.name, c.category],
      });
    });

    return list;
  }, [
    courses,
    completedCourses,
    onNavigate,
    onSelectCourse,
    onOpenExport,
    onSelectMajor,
    onOpenComparison,
    onPrintTranscript,
    isAdmin,
    onOpenAdvisor,
    onOpenCalendar,
    onOpenSystemHealth,
  ]);

  const filteredActions = useMemo(() => {
    const raw = query.trim();
    const q = normalizeArabicText(raw);
    const qLower = raw.toLowerCase();
    if (!q) {
      return actions.filter(
        (a) =>
          a.category === "navigation" ||
          a.category === "actions" ||
          a.category === "theme",
      );
    }

    return actions
      .filter((action) => {
        const matchTitle = normalizeArabicText(action.title).includes(q);
        const matchCode = Boolean(
          action.code && action.code.toLowerCase().includes(qLower),
        );
        const matchSubtitle = Boolean(
          action.subtitle && normalizeArabicText(action.subtitle).includes(q),
        );
        const matchKeywords = Boolean(
          action.keywords?.some(
            (k) =>
              normalizeArabicText(k).includes(q) ||
              k.toLowerCase().includes(qLower),
          ),
        );
        return matchTitle || matchCode || matchSubtitle || matchKeywords;
      })
      .slice(0, 60);
  }, [actions, query]);

  const executeSelected = useCallback(
    (index: number) => {
      const action = filteredActions[index];
      if (action) {
        triggerHaptic("selection");
        action.perform();
        onClose();
      }
    },
    [filteredActions, onClose],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (filteredActions.length > 0) {
          setSelectedIndex((prev) =>
            prev + 1 < filteredActions.length ? prev + 1 : 0,
          );
          triggerHaptic("light");
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (filteredActions.length > 0) {
          setSelectedIndex((prev) =>
            prev - 1 >= 0 ? prev - 1 : filteredActions.length - 1,
          );
          triggerHaptic("light");
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (
          filteredActions.length > 0 &&
          selectedIndex >= 0 &&
          selectedIndex < filteredActions.length
        ) {
          executeSelected(selectedIndex);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, selectedIndex, filteredActions, executeSelected]);

  useEffect(() => {
    if (
      !listRef.current ||
      selectedIndex < 0 ||
      selectedIndex >= listRef.current.children.length
    )
      return;
    const activeEl = listRef.current.children[selectedIndex] as
      HTMLElement | undefined;
    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="البحث والأوامر السريعة"
      variant="top"
      maxWidth="max-w-xl"
      hideCloseButton
      initialFocusRef={inputRef}
      className="rounded-lg max-h-[75dvh]"
      bodyClassName="flex flex-col flex-1 min-h-0 overflow-hidden"
    >
      <div className="flex items-center gap-2.5 h-12 px-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <Search size={16} className="text-[var(--text-muted)] shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          placeholder="ابحث عن مادة بالاسم أو الرمز، تخصص، أو صفحة..."
          className="flex-1 bg-transparent border-0 outline-none text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedIndex(0);
              inputRef.current?.focus();
            }}
            aria-label="مسح البحث"
            className="w-6 h-6 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={14} />
          </button>
        )}
        <kbd
          dir="ltr"
          className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10.5px] font-sans bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
        >
          Esc
        </kbd>
      </div>

      <div
        ref={listRef}
        className="flex-1 overflow-y-auto p-1.5 space-y-0.5 bg-[var(--bg-surface)]"
      >
        {filteredActions.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--text-muted)]">
            لا توجد نتائج مطابقة لـ «{query}»
          </div>
        ) : (
          filteredActions.map((action, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                type="button"
                key={action.id}
                onClick={() => executeSelected(idx)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={cn(
                  "relative w-full text-right flex items-center justify-between gap-3 px-3 py-2 rounded-md cursor-pointer select-none transition-colors",
                  isSelected
                    ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] before:absolute before:right-0 before:top-1.5 before:bottom-1.5 before:w-[2.5px] before:rounded-full before:bg-[var(--accent-primary)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[13px] font-medium leading-snug truncate">
                      {action.title}
                    </span>
                    {action.code && (
                      <bdi className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                        {action.code}
                      </bdi>
                    )}
                  </div>
                  {action.subtitle && (
                    <div className="text-[11.5px] text-[var(--text-muted)] truncate mt-0.5 tabular-nums">
                      {action.subtitle}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {action.isCompleted ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--status-completed)]">
                      <Check size={12} strokeWidth={2.5} />
                      <span>منجزة</span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {CATEGORY_LABELS[action.category]}
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="px-3.5 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] text-[var(--text-muted)] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span>↑↓ للتنقل</span>
          <span>↵ للفتح</span>
          <span>Esc للإغلاق</span>
        </div>
        <span className="tabular-nums">
          {query.trim()
            ? `${filteredActions.length} نتيجة`
            : `${courses.length} مساق`}
        </span>
      </div>
    </BaseModal>
  );
};
