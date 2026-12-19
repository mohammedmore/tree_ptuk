/**
 * Official PTUK Tuition & Fees Service (Frontend Facade)
 * Delegates to the unified TuitionCalculator in src/core/tuitionCalculator.ts.
 */

export {
  TuitionCalculator,
  OFFICIAL_TUITION_RATES,
  OFFICIAL_FIXED_FEES,
  getOfficialTuitionRate,
  calculateSemesterTuition,
  type MajorTuitionRate,
  type SemesterTuitionCalculationResult as TuitionCalculationResult,
} from "../core/tuitionCalculator";
