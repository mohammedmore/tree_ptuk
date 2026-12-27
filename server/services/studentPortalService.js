import {
  AI_CURRICULUM_COURSES,
  AI_CATEGORY_REQUIREMENTS,
} from "../majorsData.js";
import { closeSharedBrowser } from "./scrapers/edugateBrowserPool.js";
import {
  normalizeDigitsAndText,
  parseSemesterWeight,
  TranscriptParser,
} from "./portal/TranscriptParser.js";
import { parseExemptionExamRows } from "./exemptionExamParser.js";
import {
  applyTopologicalSemestersToCurriculum,
  inferMajorFromCourses,
  applyCurriculumPrerequisitesAndSemesters,
  CurriculumBuilder,
} from "./portal/CurriculumBuilder.js";
import { DemoProfileGenerator } from "./portal/DemoProfileGenerator.js";
import { EdugateClient } from "./portal/EdugateClient.js";
import { parseEdugatePasteOrHtml } from "./portal/EdugatePasteParser.js";
import {
  EDUGATE_PLAN_SOURCE,
  EDUGATE_LIVE_CURRICULUM_SOURCE,
  normalizeEdugateMajorPlan,
} from "./majorPlanParser.js";

const defaultClient = new EdugateClient();

/**
 * Authenticates against PTUK Edugate and synchronizes the student's academic record.
 *
 * @param {string} studentId
 * @param {string} [password]
 * @param {object} [options]
 */
export async function authenticateAndSyncStudent(
  studentId,
  password,
  options = {},
) {
  return defaultClient.authenticateAndSyncStudent(studentId, password, options);
}

/**
 * Imports and persists a verified student record from authenticated Edugate DOM
 * data extracted by the PTUK browser extension.
 *
 * @param {object} payload
 */
export async function importStudentFromExtension(payload = {}) {
  return defaultClient.importFromExtensionPayload(payload);
}

/**
 * Imports and persists a verified student record from text copied from Edugate
 * (Ctrl+A -> Ctrl+C on desktop or Select All -> Copy on mobile) or a saved HTML file.
 *
 * @param {string} content
 */
export async function importStudentFromPaste(content) {
  const parsedPayload = parseEdugatePasteOrHtml(content);
  return defaultClient.importFromExtensionPayload({
    ...parsedPayload,
    importSource: "edugate_paste",
  });
}

export {
  AI_CURRICULUM_COURSES,
  AI_CATEGORY_REQUIREMENTS,
  normalizeDigitsAndText,
  parseSemesterWeight,
  applyTopologicalSemestersToCurriculum,
  inferMajorFromCourses,
  applyCurriculumPrerequisitesAndSemesters,
  parseExemptionExamRows,
  closeSharedBrowser,
  TranscriptParser,
  CurriculumBuilder,
  DemoProfileGenerator,
  EdugateClient,
  EDUGATE_PLAN_SOURCE,
  EDUGATE_LIVE_CURRICULUM_SOURCE,
  normalizeEdugateMajorPlan,
};
