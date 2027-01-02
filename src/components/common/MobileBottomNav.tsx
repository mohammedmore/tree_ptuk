import React from "react";
import {
  BookOpen,
  Calendar,
  Clock,
  GraduationCap,
  ClipboardList,
  Lock,
} from "lucide-react";
import { FEATURE_FLAGS } from "../../constants/featureFlags";
import { UI_COPY } from "../../constants/uiCopy";
import type { AppRoute } from "../../router";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";

interface MobileBottomNavProps {
  currentRoute: AppRoute;
}

const MOBILE_NAV_ITEMS = [
  {
    route: "plan" as const,
    label: UI_COPY.planPageTitle,
    icon: ClipboardList,
    description: UI_COPY.planPageDescription,
  },
  {
    route: "semester-planning" as const,
    label: "الفصل",
    icon: Calendar,
    description: "التخطيط الفصلي المقترح",
  },
  {
    route: "courses" as const,
    label: "المواد",
    icon: BookOpen,
    description: "دليل مساقات التخصص",
  },
  {
    route: "schedule" as const,
    label: "الجدول",
    icon: Clock,
    description: "الجدول الأسبوعي التفاعلي",
  },
  {
    route: "gpa" as const,
    label: "المعدل",
    icon: GraduationCap,
    description: "حاسبة ومحاكي المعدل التراكمي",
  },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentRoute,
}) => {
  return (
    <nav
      aria-label="التنقل الرئيسي للهاتف"
      className="md:hidden fixed bottom-0 inset-x-0 h-[calc(60px+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--line)] flex items-center justify-around px-1.5 z-[var(--z-sticky)]"
    >
      {MOBILE_NAV_ITEMS.map((item) => {
        const isLocked = item.route === "gpa" && FEATURE_FLAGS.gpaLocked;
        const isActive = !isLocked && currentRoute === item.route;
        const Icon = item.icon;
        if (isLocked) {
          return (
            <button
              key={item.route}
              type="button"
              disabled
              aria-disabled="true"
              title="المعدل والعلامات مغلق حالياً"
              aria-label={`${item.label} (مغلق حالياً)`}
              className="flex-1 min-h-[44px] min-w-[44px] h-full flex flex-col items-center justify-center py-1 rounded-xl text-[11px] text-[var(--text-3)] opacity-50 cursor-not-allowed select-none"
            >
              <div className="relative p-1 rounded-lg flex items-center justify-center">
                <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                <Lock
                  size={10}
                  className="absolute -top-0.5 -end-1 text-[var(--text-2)]"
                  aria-hidden="true"
                />
              </div>
              <span className="leading-tight mt-0.5">{item.label}</span>
            </button>
          );
        }
        return (
          <a
            key={item.route}
            href={`#/${item.route}`}
            onClick={() => triggerHaptic("selection")}
            title={item.description}
            aria-label={item.label}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "relative flex-1 min-h-[44px] min-w-[44px] h-full flex flex-col items-center justify-center py-1 rounded-xl transition-colors no-underline text-[11px] active:scale-95 select-none",
              isActive
                ? "text-[var(--accent)] font-bold"
                : "text-[var(--text-2)] hover:text-[var(--text)] font-medium",
            )}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-full bg-[var(--accent)]"
              />
            )}
            <div
              className={cn(
                "px-2.5 py-1 rounded-full transition-colors flex items-center justify-center",
                isActive && "bg-[var(--accent-soft)]",
              )}
            >
              <Icon
                size={17}
                strokeWidth={isActive ? 2.25 : 1.75}
                aria-hidden="true"
              />
            </div>
            <span className="leading-tight mt-0.5">{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
};

export default MobileBottomNav;
