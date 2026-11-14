import React from "react";
import type { YearProgressSummary } from "../../core/courseProgress";

interface PlanCategoryBreakdownProps {
  totalDegreeCredits: number;
  yearlyProgress: YearProgressSummary[];
  effectiveCategoryRequirements: Record<string, number>;
  completedCreditsPerCategory: Record<string, number>;
}

export const PlanCategoryBreakdown: React.FC<PlanCategoryBreakdownProps> = ({
  totalDegreeCredits,
  yearlyProgress,
  effectiveCategoryRequirements,
  completedCreditsPerCategory,
}) => {
  const yearNames = [
    "السنة الأولى",
    "السنة الثانية",
    "السنة الثالثة",
    "السنة الرابعة",
    "السنة الخامسة",
  ];

  return (
    <div className="p-3.5 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--r-control)] space-y-3.5 text-[12px]">
      <div>
        <div className="text-[11.5px] font-bold text-[var(--text-2)] mb-2 flex items-center justify-between">
          <span>
            التقدم حسب السنوات الدراسية (
            {totalDegreeCredits <= 80
              ? "سنتان"
              : totalDegreeCredits <= 140
                ? "4 سنوات"
                : "5 سنوات"}
            )
          </span>
          <span className="text-[10.5px] text-[var(--text-2)]">
            استناداً لترقيم خضوري الأكاديمي
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
          {yearlyProgress.map((yp) => {
            const name = yearNames[yp.year - 1] || `السنة ${yp.year}`;
            return (
              <div
                key={yp.year}
                className="p-2 rounded-lg bg-[var(--sunken)] border border-[var(--line-control)] space-y-1"
              >
                <div className="flex justify-between items-center text-[11px]">
                  <span className="font-semibold text-[var(--text)]">
                    {name}
                  </span>
                  <span className="tabular-nums font-bold text-[var(--text-2)] privacy-sensitive">
                    {yp.percentage}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[var(--line)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                    style={{ width: `${yp.percentage}%` }}
                  />
                </div>
                <div className="text-[10.5px] text-[var(--text-2)] text-left tabular-nums privacy-sensitive">
                  {yp.completedCredits} من {yp.totalCredits} س
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-2 border-t border-[var(--line-control)]">
        <div className="text-[11.5px] font-bold text-[var(--text-2)] mb-2">
          التقدم حسب نوع المتطلب الجامعي
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Object.entries(effectiveCategoryRequirements).map(
            ([cat, reqCredits]) => {
              const earned = completedCreditsPerCategory[cat] || 0;
              const pct =
                reqCredits > 0
                  ? Math.min(100, Math.round((earned / reqCredits) * 100))
                  : 0;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between text-[var(--text-2)]">
                    <span className="truncate" title={cat}>
                      {cat}
                    </span>
                    <span className="tabular-nums font-medium text-[var(--text)] privacy-sensitive">
                      {earned}/{reqCredits}
                    </span>
                  </div>
                  <div className="w-full h-[2px] bg-[var(--line)]">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            },
          )}
        </div>
      </div>
    </div>
  );
};
