export const REMEDIAL_COURSE_CODES: Set<string>;

export function normalizeDigitsAndText(str: string): string;
export function parseSemesterWeight(title: string): number;
export function extractStudentCohortYear(id: string): string;
export function isRemedialCourseCode(
  code: string,
  name?: string,
  category?: string,
): boolean;

export function parseExemptionExamRows(scrapedExams: any[]): {
  exemptionExams: any[];
  passedCourseCodes: Set<string>;
};

export class TranscriptParser {
  parseTranscriptTables(params?: {
    semesterTables?: any[];
    parsedGpa?: number | null;
    scrapedExams?: any[];
    scrapedPlanCourses?: any[];
  }): {
    passedCourseIds: Set<string>;
    registeredCourseIds: Set<string>;
    failedCourseIds: Set<string>;
    courseGrades: Record<string, number>;
    structuredSemesters: any[];
    exemptionExams: any[];
    earnedCredits: number;
    gpa: number;
  };

  parseTranscriptHtml(html: string): {
    semesterTables: any[];
    parsedGpa: number | null;
  };

  parseExemptionHtml(html: string): {
    exemptionExams: any[];
    passedCourseCodes: Set<string>;
  };
}
