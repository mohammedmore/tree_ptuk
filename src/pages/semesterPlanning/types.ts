import type React from "react";
import type { Course } from "../../data";
import type {
  StudentSyncProfile,
  StudentSemesterCourse,
} from "../../services/studentService";

export interface TranscriptSemesterRecord {
  originalTitle: string;
  courses: StudentSemesterCourse[];
  totalCredits: number;
  passedCredits: number;
  registeredCredits: number;
  isCurrentOrInProgress: boolean;
  gpa: number | null;
}

export interface CoursePrereqStatus {
  ok: boolean;
  missingPrereqs: string[];
  missingPrereqNames: string[];
  creditThresholdViolated: boolean;
  minCreditsRequired?: number;
}

export interface CourseSeasonInfo {
  isMismatch: boolean;
  label: string;
  isSeasonal: boolean;
}

export interface SemesterPlanningPageProps {
  courses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  setPlannedCourses: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  currentPlanningSemester: string | null;
  setCurrentPlanningSemester: (semester: string | null) => void;
  onNavigateBackToPlan: () => void;
  hasHighGpa?: boolean;
  completedCreditsPerCategory?: Record<string, number>;
  categoryRequirements?: Record<string, number>;
  currentStudent?: StudentSyncProfile | null;
  onOpenRecordsModal?: () => void;
  onOpenCalendarModal?: () => void;
  courseGrades?: Record<string, number>;
  activeMajorId?: string;
  activeMajorName?: string;
}
