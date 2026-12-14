import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileCheck2,
} from "lucide-react";
import type { RegistrationTestResult } from "../../services/registrationService";
import type {
  PlanKey,
  RegistrationPlan,
} from "../../core/semesterRegistration";
import { comparePlansSideBySide } from "../../core/semesterRegistration";
import { BaseModal } from "../../components/common/BaseModal";
import { cn } from "../../utils";

export interface DryRunTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  testResult: RegistrationTestResult | null;
}

export const DryRunTestModal: React.FC<DryRunTestModalProps> = ({
  isOpen,
  onClose,
  testResult,
}) => {
  const [activeTestTab, setActiveTestTab] = useState<"summary" | "items">(
    "summary",
  );

  if (!testResult) return null;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-3xl"
      dir="rtl"
      title={
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[var(--r-surface)] bg-emerald-700 text-white flex items-center justify-center">
            <FileCheck2 size={20} aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-[var(--text)]">
                فحص المواد والشعب
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                فحص مسبق
              </span>
            </div>
            <p className="text-xs font-normal text-[var(--text-2)] mt-0.5">
              التحقق من توفر الشعب وعدم وجود تعارضات قبل إرسال التسجيل.
            </p>
          </div>
        </div>
      }
      bodyClassName="flex flex-col flex-1 overflow-hidden"
    >
      <div className="px-4 py-2 border-b border-[var(--line)] bg-[var(--sunken)]/60 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTestTab("summary")}
          className={cn(
            "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
            activeTestTab === "summary"
              ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--line)]"
              : "text-[var(--text-2)] hover:text-[var(--text)]",
          )}
        >
          ملخص الفحص
        </button>
        <button
          type="button"
          onClick={() => setActiveTestTab("items")}
          className={cn(
            "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
            activeTestTab === "items"
              ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--line)]"
              : "text-[var(--text-2)] hover:text-[var(--text)]",
          )}
        >
          حالة الشعب ({testResult.validatedItems.length})
        </button>
      </div>

      <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
        {activeTestTab === "summary" && (
          <div className="space-y-4">
            <div
              className={cn(
                "p-4 rounded-3xl border flex items-start gap-3",
                testResult.statusCategory === "ready"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
                  : testResult.statusCategory === "warning"
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200",
              )}
            >
              {testResult.statusCategory === "ready" ? (
                <CheckCircle2
                  size={22}
                  className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : testResult.statusCategory === "warning" ? (
                <AlertTriangle
                  size={22}
                  className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  size={22}
                  className="text-rose-700 dark:text-rose-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-1 flex-1">
                <span className="font-bold text-sm sm:text-base block">
                  {testResult.statusTitle}
                </span>
                <p className="text-xs leading-relaxed">
                  {testResult.statusDescription}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="p-3 bg-[var(--sunken)]/60 rounded-[var(--r-surface)] border border-[var(--line)]">
                <span className="text-[var(--text-2)] block">زمن الاتصال</span>
                <span className="font-bold text-[var(--text)] font-mono mt-0.5 block">
                  {testResult.pingMs} ms
                </span>
              </div>
              <div className="p-3 bg-[var(--sunken)]/60 rounded-[var(--r-surface)] border border-[var(--line)]">
                <span className="text-[var(--text-2)] block">
                  المواد المفحوصة
                </span>
                <span className="font-bold text-[var(--text)] font-mono mt-0.5 block">
                  {testResult.validatedItems.length} مواد
                </span>
              </div>
              <div className="p-3 bg-[var(--sunken)]/60 rounded-[var(--r-surface)] border border-[var(--line)]">
                <span className="text-[var(--text-2)] block">
                  الشعب المتاحة
                </span>
                <span
                  className={cn(
                    "font-bold mt-0.5 block",
                    testResult.validatedItems.every((i) => i.isValid)
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-800 dark:text-amber-400",
                  )}
                >
                  {testResult.validatedItems.filter((i) => i.isValid).length} /{" "}
                  {testResult.validatedItems.length}
                </span>
              </div>
            </div>
          </div>
        )}

        {activeTestTab === "items" && (
          <div className="space-y-3">
            <div className="text-xs text-[var(--text-2)]">
              مطابقة الشعب المحددة في خطتك مع جدول الجامعة:
            </div>

            <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-3xl overflow-hidden bg-[var(--surface)]">
              {testResult.validatedItems.map((item, idx) => (
                <div
                  key={`${item.courseId}-${idx}`}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {item.isValid ? (
                      <CheckCircle2
                        size={16}
                        className="text-emerald-700 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertCircle
                        size={16}
                        className="text-amber-700 dark:text-amber-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--text)]">
                          {item.courseName}
                        </span>
                        <span className="font-mono text-[var(--text-2)] text-[11px]">
                          ({item.courseId})
                        </span>
                        <span className="font-semibold text-[var(--text-2)]">
                          شعبة {item.section}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-2)] mt-0.5">
                        {item.message}
                      </p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      "px-2.5 py-0.5 rounded-full text-[11px] font-bold border self-end sm:self-auto",
                      item.isValid
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                        : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25",
                    )}
                  >
                    {item.isValid ? "متاحة" : "غير متاحة"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-[var(--line)] bg-[var(--sunken)]/40 flex items-center justify-between shrink-0">
        <span className="text-xs text-[var(--text-2)]">
          تم الفحص في:{" "}
          {new Date(testResult.timestamp).toLocaleTimeString("ar-EG")}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-[var(--r-surface)] text-xs font-bold bg-[var(--surface)] hover:bg-[var(--sunken)] text-[var(--text)] border border-[var(--line-control)] cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </BaseModal>
  );
};

export interface PlanCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  plans: Record<PlanKey, RegistrationPlan>;
}

export const PlanCompareModal: React.FC<PlanCompareModalProps> = ({
  isOpen,
  onClose,
  plans,
}) => {
  const planComparison = isOpen ? comparePlansSideBySide(plans) : null;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-4xl"
      dir="rtl"
      title={
        <span className="flex items-center gap-2.5 text-base font-bold text-[var(--text)]">
          <Eye
            size={20}
            className="text-indigo-700 dark:text-indigo-400"
            aria-hidden="true"
          />
          <span>مقارنة الخطط الثلاث جنباً إلى جنب</span>
        </span>
      }
      bodyClassName="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar"
    >
      {planComparison && (
        <>
          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            {(
              [
                { key: "A", title: "الخطة 1 (الأساسية)" },
                { key: "B", title: "الخطة 2 (بديلة)" },
                { key: "C", title: "الخطة 3 (احتياط)" },
              ] as const
            ).map(({ key, title }) => (
              <div
                key={key}
                className="p-3 bg-[var(--sunken)]/60 rounded-[var(--r-surface)] border border-[var(--line)]"
              >
                <span className="font-bold text-sm text-[var(--text)] block">
                  {title}
                </span>
                <span className="text-[var(--text-2)] block mt-1">
                  {planComparison.metrics[key].totalCredits} ساعة •{" "}
                  {planComparison.metrics[key].totalCourses} مواد
                </span>
                <span className="text-[11px] text-[var(--text-2)] block">
                  فراغ: {planComparison.metrics[key].totalGaps} س
                </span>
              </div>
            ))}
          </div>

          <div className="border border-[var(--line)] rounded-3xl overflow-hidden bg-[var(--surface)] text-xs">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[var(--sunken)]/60 border-b border-[var(--line)] text-[var(--text-2)] font-semibold">
                  <th scope="col" className="p-3">
                    المساق
                  </th>
                  <th scope="col" className="p-3 text-center">
                    الساعات
                  </th>
                  <th scope="col" className="p-3 text-center">
                    شعبة خطة 1
                  </th>
                  <th scope="col" className="p-3 text-center">
                    شعبة خطة 2
                  </th>
                  <th scope="col" className="p-3 text-center">
                    شعبة خطة 3
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {planComparison.courses.map((c) => (
                  <tr
                    key={c.courseId}
                    className="hover:bg-[var(--sunken)]/30 transition-colors"
                  >
                    <td className="p-3">
                      <span className="font-bold text-[var(--text)] block">
                        {c.courseName}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-2)]">
                        ({c.courseId})
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold">{c.credits}</td>
                    {(["sectionA", "sectionB", "sectionC"] as const).map(
                      (field) => (
                        <td key={field} className="p-3 text-center">
                          {c[field] ? (
                            <span className="px-2 py-0.5 rounded-[6px] bg-[var(--sunken)] text-[var(--text)] border border-[var(--line)] font-medium font-mono">
                              شعبة {c[field]}
                            </span>
                          ) : (
                            <span className="text-[var(--text-2)]">-</span>
                          )}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </BaseModal>
  );
};
