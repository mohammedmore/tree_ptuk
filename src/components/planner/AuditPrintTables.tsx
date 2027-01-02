import React from "react";
import type { Course } from "../../data";
import {
  formatPrerequisiteRule,
  isPrerequisiteSatisfied,
} from "../../core/courseProgress";

interface PlannedSemesterSection {
  semesterName: string;
  courses: Course[];
  totalCredits: number;
  isSummer: boolean;
  creditLimit: number;
  isOverLimit: boolean;
}

interface AuditPrintTablesProps {
  plannedSemestersData: PlannedSemesterSection[];
  plannedCoursesCount: number;
  totalPlannedCredits: number;
  completedList: Course[];
  earnedCredits: number;
  courseGrades: Record<string, number>;
  completedCourses: Set<string>;
  remainingUnplannedCourses: Course[];
  remainingUnplannedCredits: number;
  categorySummary: Array<
    [string, { required: number; completed: number; planned: number }]
  >;
}

export const AuditPrintTables: React.FC<AuditPrintTablesProps> = ({
  plannedSemestersData,
  plannedCoursesCount,
  totalPlannedCredits,
  completedList,
  earnedCredits,
  courseGrades,
  completedCourses,
  remainingUnplannedCourses,
  remainingUnplannedCredits,
  categorySummary,
}) => {
  return (
    <>
      <div className="mb-4">
        <div className="flex items-center justify-between border-r-4 border-black pr-2 mb-2">
          <h2 className="text-[13px] font-bold text-black">
            أولاً: مسار الخطة الدراسية المخطط لها حسب الفصول (Roadmap)
          </h2>
          <span className="text-[10px] text-gray-800 font-medium">
            إجمالي المساقات المخططة: {plannedCoursesCount} مساقات (
            {totalPlannedCredits} ساعة معتمدة)
          </span>
        </div>

        {plannedSemestersData.length === 0 ? (
          <div className="border border-dashed border-gray-500 p-3 text-center text-gray-700 text-[11px] rounded mb-3">
            لم يتم بعد توزيع مساقات مستقبلية على الفصول الدراسية في المخطط.
          </div>
        ) : (
          <div className="space-y-3">
            {plannedSemestersData.map((sem, sIdx) => (
              <div
                key={sIdx}
                className="page-break-inside-avoid border border-black rounded-sm overflow-hidden mb-2"
              >
                <div className="bg-gray-200/80 px-2 py-1 flex items-center justify-between border-b border-black font-bold text-[11px]">
                  <div className="flex items-center gap-2">
                    <span>{sem.semesterName}</span>
                    {sem.isSummer && (
                      <span className="text-[9.5px] bg-amber-100 text-amber-900 border border-amber-300 px-1.5 rounded">
                        فصل صيفي
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[10.5px]">
                    <span>عدد المساقات: {sem.courses.length}</span>
                    <span>
                      إجمالي الساعات: <strong>{sem.totalCredits}</strong> /{" "}
                      {sem.creditLimit} س
                    </span>
                    {sem.isOverLimit && (
                      <span className="text-red-800 font-bold bg-red-100 px-1 rounded">
                        تجاوز السقف (+{sem.totalCredits - sem.creditLimit}س)
                      </span>
                    )}
                  </div>
                </div>

                <table className="w-full text-right border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-gray-100 border-b border-black font-bold">
                      <th className="py-1 px-2 border-l border-black w-24">
                        رمز المساق
                      </th>
                      <th className="py-1 px-2 border-l border-black">
                        اسم المقرر الدراسي
                      </th>
                      <th className="py-1 px-2 border-l border-black w-12 text-center">
                        الساعات
                      </th>
                      <th className="py-1 px-2 border-l border-black w-36">
                        التصنيف
                      </th>
                      <th className="py-1 px-2 border-l border-black">
                        المتطلب السابق
                      </th>
                      <th className="py-1 px-2 w-20 text-center">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-300">
                    {sem.courses.map((c) => {
                      const prereqs =
                        c.prerequisites && c.prerequisites.length > 0
                          ? c.prerequisites
                              .map((p) => {
                                const isPPassed = isPrerequisiteSatisfied(
                                  p,
                                  completedCourses,
                                );
                                return `${formatPrerequisiteRule(p)}${isPPassed ? " (مستوفى ✓)" : " (قيد الإنجاز)"}`;
                              })
                              .join("، ")
                          : "—";

                      return (
                        <tr key={c.id} className="border-b border-gray-200">
                          <td className="py-1 px-2 border-l border-black font-mono font-bold">
                            {c.id}
                          </td>
                          <td className="py-1 px-2 border-l border-black font-medium">
                            {c.name}
                          </td>
                          <td className="py-1 px-2 border-l border-black text-center font-mono font-bold">
                            {c.credits}
                          </td>
                          <td className="py-1 px-2 border-l border-black text-gray-800">
                            {c.category}
                          </td>
                          <td className="py-1 px-2 border-l border-black text-[9.5px] text-gray-700">
                            {prereqs}
                          </td>
                          <td className="py-1 px-2 text-center font-bold text-blue-900">
                            مخطط للتسجيل
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-4 page-break-inside-avoid">
        <div className="flex items-center justify-between border-r-4 border-black pr-2 mb-2">
          <h2 className="text-[13px] font-bold text-black">
            ثانياً: سجل المقررات المنجزة والمجتازة بنجاح (Completed Courses)
          </h2>
          <span className="text-[10px] text-gray-800 font-medium">
            عدد المقررات المنجزة: {completedList.length} مقررات ({earnedCredits}{" "}
            ساعة معتمدة)
          </span>
        </div>

        {completedList.length === 0 ? (
          <div className="border border-dashed border-gray-500 p-2 text-center text-gray-700 text-[10.5px] rounded mb-3">
            لا توجد مقررات مجتازة مسجلة في السجل الأكاديمي حالياً.
          </div>
        ) : (
          <table className="w-full text-right border-collapse text-[10px] border border-black mb-2">
            <thead>
              <tr className="bg-gray-100 border-b border-black font-bold">
                <th className="py-1 px-2 border-l border-black w-24">
                  رمز المساق
                </th>
                <th className="py-1 px-2 border-l border-black">
                  اسم المقرر الدراسي
                </th>
                <th className="py-1 px-2 border-l border-black w-12 text-center">
                  الساعات
                </th>
                <th className="py-1 px-2 border-l border-black w-40">
                  التصنيف
                </th>
                <th className="py-1 px-2 border-l border-black w-20 text-center">
                  النتيجة
                </th>
                <th className="py-1 px-2 w-16 text-center">العلامة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-300">
              {completedList.map((c) => {
                const grade = courseGrades[c.id];
                return (
                  <tr key={c.id} className="border-b border-gray-200">
                    <td className="py-0.5 px-2 border-l border-black font-mono font-bold">
                      {c.id}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black font-medium">
                      {c.name}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black text-center font-mono font-bold">
                      {c.credits}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black text-gray-800">
                      {c.category}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black text-center font-bold text-emerald-800">
                      ناجح
                    </td>
                    <td className="py-0.5 px-2 text-center font-mono font-bold privacy-sensitive">
                      {grade !== undefined && grade > 0
                        ? grade
                        : grade === -1
                          ? "معفى"
                          : "P"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {remainingUnplannedCourses.length > 0 && (
        <div className="mb-4 page-break-inside-avoid">
          <div className="flex items-center justify-between border-r-4 border-black pr-2 mb-2">
            <h2 className="text-[13px] font-bold text-black">
              ثالثاً: المقررات المتبقية بالخطة التي لم تُجدول بعد (Remaining
              Unplanned)
            </h2>
            <span className="text-[10px] text-gray-800 font-medium">
              المتبقي بدون جدولة: {remainingUnplannedCourses.length} مقررات (
              {remainingUnplannedCredits} ساعة معتمدة)
            </span>
          </div>

          <table className="w-full text-right border-collapse text-[10px] border border-black mb-2">
            <thead>
              <tr className="bg-gray-100 border-b border-black font-bold">
                <th className="py-1 px-2 border-l border-black w-24">
                  رمز المساق
                </th>
                <th className="py-1 px-2 border-l border-black">
                  اسم المقرر الدراسي
                </th>
                <th className="py-1 px-2 border-l border-black w-12 text-center">
                  الساعات
                </th>
                <th className="py-1 px-2 border-l border-black w-40">
                  التصنيف
                </th>
                <th className="py-1 px-2 w-48">المتطلب السابق</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-300">
              {remainingUnplannedCourses.map((c) => (
                <tr key={c.id} className="border-b border-gray-200">
                  <td className="py-0.5 px-2 border-l border-black font-mono font-bold">
                    {c.id}
                  </td>
                  <td className="py-0.5 px-2 border-l border-black font-medium">
                    {c.name}
                  </td>
                  <td className="py-0.5 px-2 border-l border-black text-center font-mono font-bold">
                    {c.credits}
                  </td>
                  <td className="py-0.5 px-2 border-l border-black text-gray-800">
                    {c.category}
                  </td>
                  <td className="py-0.5 px-2 text-[9.5px] text-gray-700">
                    {c.prerequisites && c.prerequisites.length > 0
                      ? c.prerequisites
                          .map((p) => formatPrerequisiteRule(p))
                          .join("، ")
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {categorySummary.length > 0 && (
        <div className="mb-4 page-break-inside-avoid">
          <h2 className="text-[13px] font-bold border-r-4 border-black pr-2 mb-2 text-black">
            رابعاً: تدقيق استيفاء متطلبات التخرج حسب الفئات
          </h2>
          <table className="w-full text-right border-collapse text-[10px] border border-black mb-2">
            <thead>
              <tr className="bg-gray-100 border-b border-black font-bold">
                <th className="py-1 px-2 border-l border-black">
                  فئة المتطلب الدراسي
                </th>
                <th className="py-1 px-2 border-l border-black text-center w-20">
                  الساعات المطلوبة
                </th>
                <th className="py-1 px-2 border-l border-black text-center w-20">
                  الساعات المنجزة
                </th>
                <th className="py-1 px-2 border-l border-black text-center w-20">
                  الساعات المخططة
                </th>
                <th className="py-1 px-2 border-l border-black text-center w-20">
                  المتبقي المطلوب
                </th>
                <th className="py-1 px-2 text-center w-24">حالة الاستيفاء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-300">
              {categorySummary.map(([catName, data], cIdx) => {
                const totalFulfilled = data.completed + data.planned;
                const remainingNeeded = Math.max(
                  0,
                  data.required - data.completed,
                );
                const isFulfilled = totalFulfilled >= data.required;

                return (
                  <tr key={cIdx} className="border-b border-gray-200">
                    <td className="py-0.5 px-2 border-l border-black font-medium">
                      {catName}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black text-center font-mono font-bold">
                      {data.required}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black text-center font-mono font-bold privacy-sensitive">
                      {data.completed}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black text-center font-mono font-bold">
                      {data.planned}
                    </td>
                    <td className="py-0.5 px-2 border-l border-black text-center font-mono font-bold">
                      {remainingNeeded}
                    </td>
                    <td className="py-0.5 px-2 text-center font-bold">
                      {isFulfilled ? (
                        <span className="text-emerald-800">
                          مستوفى بالخطة ✓
                        </span>
                      ) : (
                        <span className="text-amber-800">
                          ينقص {Math.max(0, data.required - totalFulfilled)}س
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};
