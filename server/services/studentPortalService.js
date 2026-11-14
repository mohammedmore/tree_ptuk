import {
  AI_CURRICULUM_COURSES,
  AI_CATEGORY_REQUIREMENTS,
} from "../majorsData.js";
import { closeSharedBrowser } from "./scrapers/edugateBrowserPool.js";
import {
  normalizeDigitsAndText,
  parseSemesterWeight,
  parseExemptionExamRows,
  TranscriptParser,
} from "./portal/TranscriptParser.js";
import {
  applyTopologicalSemestersToCurriculum,
  inferMajorFromCourses,
  applyCurriculumPrerequisitesAndSemesters,
  CurriculumBuilder,
} from "./portal/CurriculumBuilder.js";
import { DemoProfileGenerator } from "./portal/DemoProfileGenerator.js";
import { EdugateClient } from "./portal/EdugateClient.js";

const defaultClient = new EdugateClient();

/**
 * Authenticates against PTUK Edugate and synchronizes student's complete academic record.
 * Preserves 100% backward-compatible facade exports over the decomposed portal modules.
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
};
