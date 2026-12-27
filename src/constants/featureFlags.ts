/**
 * Temporary UI feature flags for planner sections.
 * Toggle these flags to re-enable hidden or locked sections without removing underlying code.
 */
export const FEATURE_FLAGS = {
  /** Whether the Edugate import CTA buttons are shown in the planner UI */
  edugateImportEnabled: false,
  /** Whether the GPA & Grades section is currently locked */
  gpaLocked: true,
} as const;
