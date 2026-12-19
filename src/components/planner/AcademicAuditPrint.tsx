import React, { useMemo, useState } from "react";
import type { Course } from "../../data";
import {
  calculateDegreeCredits,
  calculateGPA,
} from "../../core/courseProgress";
import { parseSemesterWeight } from "../../utils/semesterUtils";
import {
  getStudentCreditLimits,
  hasStudentAcademicWarning,
} from "../../core/academicPolicy";
import type { StudentSyncProfile } from "../../services/studentService";
import { AuditPrintTables } from "./AuditPrintTables";

export interface AcademicAuditPrintProps {
  courses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  courseGrades?: Record<string, number>;
  activeMajorName?: string;
  studentName?: string;
  studentId?: string;
  totalCredits?: number;
  college?: string;
  currentStudent?: StudentSyncProfile | null;
  categoryRequirements?: Record<string, number>;
}

export const AcademicAuditPrint: React.FC<AcademicAuditPrintProps> = ({
  courses,
  completedCourses,
  plannedCourses,
  courseGrades = {},
  activeMajorName = "الخطة الدراسية الجامعية",
  studentName = "طالب جامعي",
  studentId = "—",
  totalCredits = 132,
  college = "عمادة القبول والتسجيل",
  currentStudent = null,
  categoryRequirements = {},
}) => {
  const earnedCredits = calculateDegreeCredits(courses, completedCourses);
  const effectiveTotalCredits = totalCredits >= 60 ? totalCredits : 132;
  const gpa = calculateGPA(courses, courseGrades, completedCourses);
  const completionPercentage = Math.round(
    (earnedCredits / effectiveTotalCredits) * 100,
  );

  const hasWarning = hasStudentAcademicWarning(currentStudent);
  const creditLimits = getStudentCreditLimits({
    student: currentStudent,
    isHighGpa: (currentStudent?.gpa ?? gpa) >= 80,
  });

  const [docNumber] = useState(() => Date.now().toString().slice(-6));
  const currentDate = new Date().toLocaleDateString("ar-EG", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const plannedSemestersData = useMemo(() => {
    const semMap = new Map<string, Course[]>();
    for (const [courseId, semName] of Object.entries(plannedCourses)) {
      if (!semName) continue;
      const c = courses.find((item) => item.id === courseId);
      if (!c) continue;
      if (!semMap.has(semName)) semMap.set(semName, []);
      semMap.get(semName)?.push(c);
    }

    const sortedSemesters = Array.from(semMap.keys()).sort(
      (a, b) => parseSemesterWeight(a) - parseSemesterWeight(b),
    );

    return sortedSemesters.map((semName) => {
      const semCourses = semMap.get(semName) || [];
      const totalSemCredits = semCourses.reduce(
        (sum, c) => sum + (c.credits || 0),
        0,
      );
      const isSummer = semName.includes("صيفي");
      const semLimit = isSummer
        ? creditLimits.maxCredits === 21
          ? 12
          : creditLimits.maxCredits === 14
            ? 6
            : 10
        : creditLimits.maxCredits;

      return {
        semesterName: semName,
        courses: semCourses,
        totalCredits: totalSemCredits,
        isSummer,
        creditLimit: semLimit,
        isOverLimit: totalSemCredits > semLimit,
      };
    });
  }, [plannedCourses, courses, creditLimits]);

  const totalPlannedCredits = useMemo(
    () => plannedSemestersData.reduce((acc, sem) => acc + sem.totalCredits, 0),
    [plannedSemestersData],
  );

  const remainingUnplannedCourses = useMemo(
    () =>
      courses.filter(
        (c) => !completedCourses.has(c.id) && !plannedCourses[c.id],
      ),
    [courses, completedCourses, plannedCourses],
  );

  const remainingUnplannedCredits = useMemo(
    () =>
      remainingUnplannedCourses.reduce((sum, c) => sum + (c.credits || 0), 0),
    [remainingUnplannedCourses],
  );

  const completedList = useMemo(
    () => courses.filter((c) => completedCourses.has(c.id)),
    [courses, completedCourses],
  );

  const categorySummary = useMemo(() => {
    const cats: Record<
      string,
      { required: number; completed: number; planned: number }
    > = {};

    for (const [catName, reqHours] of Object.entries(categoryRequirements)) {
      cats[catName] = { required: reqHours, completed: 0, planned: 0 };
    }

    courses.forEach((c) => {
      const cat = c.category || "متطلب أخرى";
      if (!cats[cat]) {
        cats[cat] = { required: 0, completed: 0, planned: 0 };
      }
      if (completedCourses.has(c.id)) {
        cats[cat].completed += c.credits || 0;
      } else if (plannedCourses[c.id]) {
        cats[cat].planned += c.credits || 0;
      }
    });

    return Object.entries(cats).filter(
      ([, data]) => data.required > 0 || data.completed > 0 || data.planned > 0,
    );
  }, [courses, completedCourses, plannedCourses, categoryRequirements]);

  return (
    <div
      id="academic-audit-print-document"
      className="hidden print:block text-black bg-white font-['IBM_Plex_Sans_Arabic',serif] p-6 max-w-[210mm] mx-auto text-right leading-normal text-[11px]"
      dir="rtl"
    >
      <div className="border-b-2 border-black pb-3 mb-3 flex items-center justify-between">
        <div className="space-y-0.5">
          <h1 className="text-[17px] font-bold text-black font-['Noto_Naskh_Arabic',serif]">
            جامعة فلسطين التقنية - خضوري
          </h1>
          <h2 className="text-[13px] font-semibold text-gray-800">
            عمادة القبول والتسجيل • {college}
          </h2>
          <p className="text-[11.5px] font-medium text-gray-700">
            وثيقة السجل الأكاديمي ومسار الخطة الدراسية المعتمدة
          </p>
        </div>

        <div className="text-left text-[10px] text-gray-700 font-mono space-y-0.5">
          <div>تاريخ الإصدار: {currentDate}</div>
          <div>رقم الوثيقة: PTUK-PLAN-{docNumber}</div>
          <div>الحالة: وثيقة رسمية معتمدة</div>
        </div>
      </div>

      <div className="border border-black rounded-md p-2.5 mb-3 bg-gray-50/70 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
        <div>
          <span className="text-gray-700 block text-[9.5px]">اسم الطالب:</span>
          <span className="font-bold text-black privacy-sensitive">
            {studentName}
          </span>
        </div>
        <div>
          <span className="text-gray-700 block text-[9.5px]">
            الرقم الجامعي:
          </span>
          <span className="font-mono font-bold text-black privacy-sensitive">
            {studentId}
          </span>
        </div>
        <div>
          <span className="text-gray-700 block text-[9.5px]">
            التخصص الأكاديمي:
          </span>
          <span className="font-bold text-black">{activeMajorName}</span>
        </div>
        <div>
          <span className="text-gray-700 block text-[9.5px]">
            المعدل التراكمي العام:
          </span>
          <span className="font-bold text-black privacy-sensitive">
            {typeof currentStudent?.gpa === "number"
              ? currentStudent.gpa.toFixed(2)
              : gpa.toFixed(2)}
            %
          </span>
        </div>
        <div>
          <span className="text-gray-700 block text-[9.5px]">
            الحالة الأكاديمية:
          </span>
          <span className="font-bold text-black">
            {hasWarning ? "تحت الملاحظة (إنذار)" : "منتظم (وضع سليم)"}
          </span>
        </div>
        <div>
          <span className="text-gray-700 block text-[9.5px]">
            سقف تسجيل الساعات:
          </span>
          <span className="font-bold text-black">
            {creditLimits.maxCredits}س{" "}
            {creditLimits.isHighGpaOrGraduating
              ? "(سقف المتفوقين تلقائي)"
              : hasWarning
                ? "(مقيد بالإنذار)"
                : "(طالب منتظم)"}
          </span>
        </div>
        <div>
          <span className="text-gray-700 block text-[9.5px]">
            ساعات التخرج المطلوبة:
          </span>
          <span className="font-mono font-bold text-black">
            {effectiveTotalCredits} ساعة
          </span>
        </div>
        <div>
          <span className="text-gray-700 block text-[9.5px]">
            نسبة الإنجاز الإجمالية:
          </span>
          <span className="font-mono font-bold text-black privacy-sensitive">
            {completionPercentage}%
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between border-y border-black/80 py-1.5 mb-3 text-[11px] font-semibold bg-gray-100/70 px-2">
        <div>
          المطلوبة للتخرج:{" "}
          <span className="font-mono font-bold">{effectiveTotalCredits}</span> س
        </div>
        <div>
          المنجزة بالسجل:{" "}
          <span className="font-mono font-bold text-black privacy-sensitive">
            {earnedCredits}
          </span>{" "}
          س
        </div>
        <div>
          المخططة مستقبلاً:{" "}
          <span className="font-mono font-bold text-black">
            {totalPlannedCredits}
          </span>{" "}
          س
        </div>
        <div>
          المتبقية بدون تخطيط:{" "}
          <span className="font-mono font-bold">
            {remainingUnplannedCredits}
          </span>{" "}
          س
        </div>
        <div>
          المجموع الكلي المنجز + المخطط:{" "}
          <span className="font-mono font-bold">
            {earnedCredits + totalPlannedCredits}
          </span>{" "}
          / {effectiveTotalCredits} س
        </div>
      </div>

      <AuditPrintTables
        plannedSemestersData={plannedSemestersData}
        plannedCoursesCount={Object.keys(plannedCourses).length}
        totalPlannedCredits={totalPlannedCredits}
        completedList={completedList}
        earnedCredits={earnedCredits}
        courseGrades={courseGrades}
        completedCourses={completedCourses}
        remainingUnplannedCourses={remainingUnplannedCourses}
        remainingUnplannedCredits={remainingUnplannedCredits}
        categorySummary={categorySummary}
      />

      <div className="mt-6 pt-3 border-t-2 border-black grid grid-cols-4 gap-4 text-center text-[11px] font-semibold page-break-inside-avoid">
        <div className="space-y-8">
          <div>توقيع الطالب</div>
          <div className="border-b border-dashed border-black w-28 mx-auto"></div>
        </div>

        <div className="space-y-8">
          <div>توقيع المرشد الأكاديمي</div>
          <div className="border-b border-dashed border-black w-28 mx-auto"></div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] text-gray-700 mb-1">
            خاتم عمادة القبول والتسجيل
          </div>
          <div className="w-16 h-16 border-2 border-dashed border-black rounded-full mx-auto flex items-center justify-center text-[9px] text-gray-700 font-bold">
            الختم الرسمي
          </div>
        </div>

        <div className="space-y-8">
          <div>توقيع عميد الكلية</div>
          <div className="border-b border-dashed border-black w-28 mx-auto"></div>
        </div>
      </div>
    </div>
  );
};
