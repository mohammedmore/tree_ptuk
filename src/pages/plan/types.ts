import type React from "react";
import type { Course, ScheduleEntry } from "../../data";

export interface PlanPageProps {
  courses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  onToggleComplete: (courseId: string) => void;
  onPlanCourse: (courseId: string) => void;
  activeMajorName: string;
  activeMajorId?: string;
  onSelectMajor: () => void;
  onNavigateToSemesterPlanning: () => void;
  onAddCourse?: () => void;
  weeklySchedule?: Record<string, Record<string, ScheduleEntry>>;
  courseGrades?: Record<string, number>;
  failedCourseIds?: string[];
  selectedElectives?: Record<string, string>;
  setSelectedElectives?: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  setPlannedCourses?: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  categoryRequirements?: Record<string, number>;
  totalDegreeCredits?: number;
}

export interface ActivePathDetails {
  focusId: string;
  ancestors: Set<string>;
  descendants: Set<string>;
  allPathCourseIds: Set<string>;
  isPinned: boolean;
}

export interface MobileSemestersData {
  coursesByColumn: Record<number, Course[]>;
  columnHeaders: Array<{
    column: number;
    title: string;
    totalCredits: number;
    courseCount: number;
  }>;
}
