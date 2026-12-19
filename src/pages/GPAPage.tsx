import React, { useState, useMemo, useRef } from "react";
import { usePrivacyMask } from "../hooks/usePrivacyMask";
import type { Course } from "../data";
import { getCachedStudentProfile } from "../services/studentService";
import {
  calculateGPA,
  calculateDegreeCredits,
  calculateTargetGPAAnalysis,
  getTopRetakeRecommendations,
  getAcademicStandingInfo,
} from "../core/courseProgress";
import {
  computeEffectiveTotalCredits,
  computeGradedAttemptedCredits,
  computeDistinctionInfo,
  computeProbationRecoveryAnalysis,
  groupAndFilterSimulatorCourses,
} from "./gpa/gpaUtils";
import { GpaHeaderAndStanding } from "./gpa/GpaHeaderAndStanding";
import { GpaToolsAndSummary } from "./gpa/GpaToolsAndSummary";
import { WhatIfCoursePickerModal } from "./gpa/WhatIfCoursePickerModal";
import { WhatIfSimulatorSection } from "./gpa/WhatIfSimulatorSection";
import { OfficialRecordTable } from "./gpa/OfficialRecordTable";

interface GPAPageProps {
  courses: Course[];
  completedCourses: Set<string>;
  courseGrades: Record<string, number>;
  setCourseGrades: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  failedCourseIds: Set<string>;
  setFailedCourseIds: (ids: Set<string>) => void;
  activeMajorName?: string;
  onSelectMajor?: () => void;
  categoryRequirements?: Record<string, number>;
  totalDegreeCredits?: number;
}

export const GPAPage: React.FC<GPAPageProps> = ({
  courses,
  completedCourses,
  courseGrades,
  setCourseGrades,
  failedCourseIds,
  activeMajorName,
  onSelectMajor,
  categoryRequirements,
  totalDegreeCredits,
}) => {
  const [whatIfGrades, setWhatIfGrades] = useState<Record<string, number>>({});
  const [targetGPAInput, setTargetGPAInput] = useState("80");
  const [probationPlannedCredits, setProbationPlannedCredits] =
    useState<number>(14);
  const [isEditingOfficialRecord, setIsEditingOfficialRecord] = useState(false);
  const [showGradingGuide, setShowGradingGuide] = useState(false);
  const { isPrivacyMasked, togglePrivacyMask } = usePrivacyMask();
  const [isAddPickerOpen, setIsAddPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);
  const initialGradesRef = useRef<Record<string, number>>({ ...courseGrades });

  const filteredGroupedCourses = useMemo(
    () =>
      groupAndFilterSimulatorCourses(
        courses,
        whatIfGrades,
        courseGrades,
        searchQuery,
      ),
    [courses, whatIfGrades, courseGrades, searchQuery],
  );

  const handleAddWhatIfCourse = (courseId: string, defaultGrade = 75) => {
    if (!courseId) return;
    setWhatIfGrades((prev) => ({
      ...prev,
      [courseId]: defaultGrade,
    }));
  };

  const handleRemoveWhatIfCourse = (courseId: string) => {
    setWhatIfGrades((prev) => {
      const next = { ...prev };
      delete next[courseId];
      return next;
    });
  };

  const handleResetWhatIf = () => {
    setWhatIfGrades({});
  };

  // Restore academic record grades back to original synced official grades (preserving 0 and transfer grade === -1)
  const handleRestoreOriginalGrades = () => {
    const profile = getCachedStudentProfile();
    const restoredGrades: Record<string, number> = {};

    if (profile) {
      if (
        profile.courseGrades &&
        Object.keys(profile.courseGrades).length > 0
      ) {
        for (const [code, grade] of Object.entries(profile.courseGrades)) {
          if (
            typeof grade === "number" &&
            Number.isFinite(grade) &&
            (grade === 0 || grade > 0 || grade === -1)
          ) {
            restoredGrades[code] = grade;
          }
        }
      }
      if (profile.semesters && profile.semesters.length > 0) {
        for (const sem of profile.semesters) {
          for (const c of sem.courses) {
            if (
              typeof c.grade === "number" &&
              Number.isFinite(c.grade) &&
              (c.grade === 0 || c.grade > 0 || c.grade === -1)
            ) {
              restoredGrades[c.code] = c.grade;
            }
          }
        }
      }
      if (profile.planCourses && profile.planCourses.length > 0) {
        for (const c of profile.planCourses) {
          const cId = c.id || c.code;
          if (
            cId &&
            typeof c.grade === "number" &&
            Number.isFinite(c.grade) &&
            (c.grade === 0 || c.grade > 0 || c.grade === -1)
          ) {
            restoredGrades[cId] = c.grade;
          }
        }
      }
    }

    if (Object.keys(restoredGrades).length > 0) {
      setCourseGrades(restoredGrades);
      setResetFeedback("تمت استعادة درجاتك الأصلية من البوابة");
    } else if (Object.keys(initialGradesRef.current).length > 0) {
      setCourseGrades({ ...initialGradesRef.current });
      setResetFeedback("تمت استعادة العلامات الابتدائية");
    } else {
      setCourseGrades({});
      setResetFeedback("تمت إعادة ضبط العلامات");
    }

    setTimeout(() => {
      setResetFeedback(null);
    }, 2500);
  };

  const handleGradeChange = (
    courseId: string,
    value: string,
    isWhatIf: boolean,
  ) => {
    if (value === "") {
      if (isWhatIf) {
        setWhatIfGrades((prev) => {
          const next = { ...prev };
          delete next[courseId];
          return next;
        });
      } else {
        setCourseGrades((prev) => {
          const next = { ...prev };
          delete next[courseId];
          return next;
        });
      }
      return;
    }

    const num = Math.min(100, Math.max(0, parseFloat(value)));
    if (!Number.isFinite(num)) return;

    if (isWhatIf) {
      setWhatIfGrades((prev) => ({ ...prev, [courseId]: num }));
    } else {
      setCourseGrades((prev) => ({ ...prev, [courseId]: num }));
    }
  };

  const whatIfCourses = useMemo(
    () =>
      courses.filter((c) =>
        Object.prototype.hasOwnProperty.call(whatIfGrades, c.id),
      ),
    [courses, whatIfGrades],
  );

  const existingCourses = useMemo(
    () =>
      courses.filter(
        (c) =>
          completedCourses.has(c.id) ||
          failedCourseIds.has(c.id) ||
          (courseGrades[c.id] !== undefined && courseGrades[c.id] !== null),
      ),
    [courses, completedCourses, failedCourseIds, courseGrades],
  );

  const cumulativeGPA = useMemo(
    () =>
      calculateGPA(courses, courseGrades, completedCourses, failedCourseIds),
    [courses, courseGrades, completedCourses, failedCourseIds],
  );

  const { mergedCompleted, mergedFailed } = useMemo(() => {
    const nextCompleted = new Set(completedCourses);
    const nextFailed = new Set(failedCourseIds);
    for (const [courseId, grade] of Object.entries(whatIfGrades)) {
      if (typeof grade === "number" && Number.isFinite(grade)) {
        if (grade >= 50) {
          nextCompleted.add(courseId);
          nextFailed.delete(courseId);
        } else if (!completedCourses.has(courseId)) {
          nextFailed.add(courseId);
        }
      }
    }
    return { mergedCompleted: nextCompleted, mergedFailed: nextFailed };
  }, [completedCourses, failedCourseIds, whatIfGrades]);

  const projectedGPA = useMemo(() => {
    const mergedGrades = { ...courseGrades, ...whatIfGrades };
    return calculateGPA(courses, mergedGrades, mergedCompleted, mergedFailed);
  }, [courses, courseGrades, mergedCompleted, mergedFailed, whatIfGrades]);

  const earnedCredits = useMemo(
    () => calculateDegreeCredits(courses, completedCourses),
    [courses, completedCourses],
  );

  const effectiveTotalCredits = useMemo(
    () =>
      computeEffectiveTotalCredits(totalDegreeCredits, categoryRequirements),
    [totalDegreeCredits, categoryRequirements],
  );

  const remainingCredits = useMemo(
    () => Math.max(0, effectiveTotalCredits - earnedCredits),
    [effectiveTotalCredits, earnedCredits],
  );

  const projectedCredits = useMemo(
    () => calculateDegreeCredits(courses, mergedCompleted),
    [courses, mergedCompleted],
  );

  const standingInfo = useMemo(
    () =>
      getAcademicStandingInfo(
        cumulativeGPA,
        earnedCredits,
        effectiveTotalCredits,
      ),
    [cumulativeGPA, earnedCredits, effectiveTotalCredits],
  );

  const gradedCredits = useMemo(
    () =>
      computeGradedAttemptedCredits(
        existingCourses,
        courseGrades,
        failedCourseIds,
      ),
    [existingCourses, courseGrades, failedCourseIds],
  );

  const targetAnalysis = useMemo(
    () =>
      calculateTargetGPAAnalysis(
        cumulativeGPA,
        gradedCredits,
        Math.min(
          95,
          Math.max(60, Number(targetGPAInput.replace(",", ".")) || 60),
        ),
        remainingCredits,
      ),
    [cumulativeGPA, gradedCredits, targetGPAInput, remainingCredits],
  );

  const retakeRecommendations = useMemo(
    () =>
      getTopRetakeRecommendations(
        courses,
        courseGrades,
        completedCourses,
        failedCourseIds,
        85,
        undefined,
        0.1,
      ),
    [courses, courseGrades, completedCourses, failedCourseIds],
  );

  const distinctionInfo = useMemo(
    () =>
      computeDistinctionInfo(
        cumulativeGPA,
        gradedCredits,
        failedCourseIds,
        existingCourses,
        courseGrades,
      ),
    [
      cumulativeGPA,
      gradedCredits,
      failedCourseIds,
      existingCourses,
      courseGrades,
    ],
  );

  const probationRecoveryAnalysis = useMemo(
    () =>
      computeProbationRecoveryAnalysis(
        cumulativeGPA,
        standingInfo.isWarning,
        probationPlannedCredits,
        existingCourses,
        courseGrades,
        failedCourseIds,
        gradedCredits,
      ),
    [
      cumulativeGPA,
      standingInfo.isWarning,
      probationPlannedCredits,
      existingCourses,
      courseGrades,
      failedCourseIds,
      gradedCredits,
    ],
  );

  return (
    <main
      dir="rtl"
      className="w-full max-w-[1200px] mx-auto p-4 sm:p-6 space-y-[var(--s-6)] text-[var(--text)]"
    >
      <div data-feature-tour="gpa-standing gpa-privacy">
        <GpaHeaderAndStanding
          activeMajorName={activeMajorName}
          onSelectMajor={onSelectMajor}
          showGradingGuide={showGradingGuide}
          onToggleGradingGuide={() => setShowGradingGuide((prev) => !prev)}
          isPrivacyMasked={isPrivacyMasked}
          onTogglePrivacyMask={togglePrivacyMask}
          standingInfo={standingInfo}
          distinctionInfo={distinctionInfo}
        />
      </div>

      <div data-feature-tour="gpa-target gpa-retakes gpa-summary">
        <GpaToolsAndSummary
          probationRecoveryAnalysis={probationRecoveryAnalysis}
          probationPlannedCredits={probationPlannedCredits}
          onChangeProbationCredits={setProbationPlannedCredits}
          retakeRecommendations={retakeRecommendations}
          onAddWhatIfCourse={handleAddWhatIfCourse}
          targetGPAInput={targetGPAInput}
          onChangeTargetGPAInput={setTargetGPAInput}
          onBlurTargetGPAInput={() => {
            const parsed = Number(targetGPAInput.replace(",", "."));
            setTargetGPAInput(
              String(
                targetGPAInput.trim() !== "" && Number.isFinite(parsed)
                  ? Math.min(95, Math.max(60, parsed))
                  : 80,
              ),
            );
          }}
          targetAnalysis={targetAnalysis}
          remainingCredits={remainingCredits}
          gradedCredits={gradedCredits}
          cumulativeGPA={cumulativeGPA}
          projectedGPA={projectedGPA}
          earnedCredits={earnedCredits}
          projectedCredits={projectedCredits}
          effectiveTotalCredits={effectiveTotalCredits}
        />
      </div>

      <div data-feature-tour="gpa-simulator">
        <WhatIfSimulatorSection
          whatIfCourses={whatIfCourses}
          whatIfGrades={whatIfGrades}
          existingCourses={existingCourses}
          courseGrades={courseGrades}
          failedCourseIds={failedCourseIds}
          onOpenAddPicker={() => {
            setIsAddPickerOpen(true);
            setSearchQuery("");
          }}
          onResetWhatIf={handleResetWhatIf}
          onGradeChange={(courseId, val) =>
            handleGradeChange(courseId, val, true)
          }
          onRemoveWhatIfCourse={handleRemoveWhatIfCourse}
        />
      </div>

      <WhatIfCoursePickerModal
        isOpen={isAddPickerOpen}
        onClose={() => {
          setIsAddPickerOpen(false);
          setSearchQuery("");
        }}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
        groupedCourses={filteredGroupedCourses}
        completedCourses={completedCourses}
        failedCourseIds={failedCourseIds}
        courseGrades={courseGrades}
        onSelectCourse={handleAddWhatIfCourse}
      />

      <div data-feature-tour="gpa-record">
        <OfficialRecordTable
          existingCourses={existingCourses}
          courseGrades={courseGrades}
          failedCourseIds={failedCourseIds}
          isEditingOfficialRecord={isEditingOfficialRecord}
          onToggleEditOfficialRecord={() =>
            setIsEditingOfficialRecord((prev) => !prev)
          }
          onRestoreOriginalGrades={handleRestoreOriginalGrades}
          resetFeedback={resetFeedback}
          onGradeChange={(courseId, val) =>
            handleGradeChange(courseId, val, false)
          }
          onSimulateRetake={handleAddWhatIfCourse}
          earnedCredits={earnedCredits}
          effectiveTotalCredits={effectiveTotalCredits}
          cumulativeGPA={cumulativeGPA}
        />
      </div>
    </main>
  );
};

export default GPAPage;
