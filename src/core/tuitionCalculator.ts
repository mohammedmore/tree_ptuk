import { normalizeArabicText } from "../utils";

export interface MajorTuitionRate {
  hourlyRateJOD: number;
  faculty: string;
  notes?: string;
}

export const OFFICIAL_TUITION_RATES: Record<string, MajorTuitionRate> = {
  // Engineering & Technology (24 JOD/hr)
  "هندسة أنظمة الحاسوب": {
    hourlyRateJOD: 24,
    faculty: "كلية الهندسة والتكنولوجيا",
  },
  "الهندسة الكهربائية": {
    hourlyRateJOD: 24,
    faculty: "كلية الهندسة والتكنولوجيا",
  },
  "هندسة الميكاترونكس": {
    hourlyRateJOD: 24,
    faculty: "كلية الهندسة والتكنولوجيا",
  },
  "الهندسة الميكانيكية": {
    hourlyRateJOD: 24,
    faculty: "كلية الهندسة والتكنولوجيا",
  },
  "الهندسة المدنية": {
    hourlyRateJOD: 24,
    faculty: "كلية الهندسة والتكنولوجيا",
  },
  "هندسة العمارة": { hourlyRateJOD: 24, faculty: "كلية الهندسة والتكنولوجيا" },
  "هندسة الاتصالات": {
    hourlyRateJOD: 24,
    faculty: "كلية الهندسة والتكنولوجيا",
  },
  "الهندسة الصناعية": {
    hourlyRateJOD: 24,
    faculty: "كلية الهندسة والتكنولوجيا",
  },

  // IT & AI (20 - 26 JOD/hr)
  "الذكاء الاصطناعي": {
    hourlyRateJOD: 26,
    faculty: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
  },
  "هندسة البرمجيات": {
    hourlyRateJOD: 20,
    faculty: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
  },
  "علم الحاسوب": {
    hourlyRateJOD: 20,
    faculty: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
  },
  "أنظمة المعلومات الحاسوبية": {
    hourlyRateJOD: 20,
    faculty: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
  },
  "شبكات الحاسوب وأمن المعلومات": {
    hourlyRateJOD: 20,
    faculty: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
  },

  // Allied Medical Sciences (32 - 36 JOD/hr)
  "العلوم الطبية المخبرية": {
    hourlyRateJOD: 36,
    faculty: "كلية العلوم الطبية المساندة",
  },
  "التصوير الطبي": {
    hourlyRateJOD: 36,
    faculty: "كلية العلوم الطبية المساندة",
  },
  "العلاج الطبيعي": {
    hourlyRateJOD: 36,
    faculty: "كلية العلوم الطبية المساندة",
  },
  التمريض: { hourlyRateJOD: 32, faculty: "كلية العلوم الطبية المساندة" },

  // Business & Economics (20 JOD/hr)
  المحاسبة: { hourlyRateJOD: 20, faculty: "كلية الأعمال والاقتصاد" },
  "إدارة الأعمال": { hourlyRateJOD: 20, faculty: "كلية الأعمال والاقتصاد" },
  "العلوم المالية والمصرفية": {
    hourlyRateJOD: 20,
    faculty: "كلية الأعمال والاقتصاد",
  },
  "التسويق والتجارة الإلكترونية": {
    hourlyRateJOD: 20,
    faculty: "كلية الأعمال والاقتصاد",
  },
  "نظم المعلومات الإدارية": {
    hourlyRateJOD: 20,
    faculty: "كلية الأعمال والاقتصاد",
  },
  "اللوجستيات وسلاسل الإمداد": {
    hourlyRateJOD: 20,
    faculty: "كلية الأعمال والاقتصاد",
  },

  // Applied Sciences & Arts (18 - 24 JOD/hr)
  "الرياضيات التطبيقية": {
    hourlyRateJOD: 18,
    faculty: "كلية العلوم التطبيقية",
  },
  "الفيزياء التطبيقية": {
    hourlyRateJOD: 18,
    faculty: "كلية العلوم التطبيقية",
  },
  "الكيمياء التطبيقية": {
    hourlyRateJOD: 18,
    faculty: "كلية العلوم التطبيقية",
  },
  "التصميم الجرافيكي": {
    hourlyRateJOD: 24,
    faculty: "كلية الآداب والعلوم التربوية",
  },
  "الإعلام الرقمي": {
    hourlyRateJOD: 20,
    faculty: "كلية الآداب والعلوم التربوية",
  },
  "اللغة الإنجليزية التطبيقية": {
    hourlyRateJOD: 18,
    faculty: "كلية الآداب والعلوم التربوية",
  },
  "التربية الرياضية": {
    hourlyRateJOD: 18,
    faculty: "كلية التربية البدنية وعلوم الرياضة",
  },

  // Agricultural Engineering & Veterinary Medicine (20 - 30 JOD/hr)
  "الإنتاج النباتي والوقاية": {
    hourlyRateJOD: 20,
    faculty: "كلية الهندسة الزراعية والطب البيطري",
  },
  "الإنتاج الحيواني وصحة الحيوان": {
    hourlyRateJOD: 20,
    faculty: "كلية الهندسة الزراعية والطب البيطري",
  },
  "الطب البيطري": {
    hourlyRateJOD: 30,
    faculty: "كلية الهندسة الزراعية والطب البيطري",
  },

  // Intermediate Diploma (12 JOD/hr average)
  دبلوم: { hourlyRateJOD: 12, faculty: "كلية فلسطين التقنية" },
};

export const OFFICIAL_FIXED_FEES = {
  registrationFeeJOD: 25, // رسوم التسجيل الفصلية (طولكرم)
  studentUnionFeeJOD: 1, // رسوم مجلس الطلبة (طولكرم)
  universityCardFeeJOD: 2, // بطاقة جامعية (للمستجدين فقط)
  levelExamFeeJOD: 20, // امتحانات المستوى (للمستجدين فقط)
  defaultExchangeRateILS: 5.15, // متوسط سعر صرف الدينار الأردني بالشيكل
};

const NORMALIZED_RATES_MAP = new Map<string, MajorTuitionRate>(
  Object.entries(OFFICIAL_TUITION_RATES).map(([name, rate]) => [
    normalizeArabicText(name),
    rate,
  ]),
);

export interface SemesterTuitionCalculationResult {
  majorName: string;
  faculty: string;
  credits: number;
  hourlyRateJOD: number;
  creditsFeeJOD: number;
  fixedFees: {
    registrationFeeJOD: number;
    studentUnionFeeJOD: number;
    universityCardFeeJOD: number;
    levelExamFeeJOD: number;
    totalFixedFeesJOD: number;
  };
  totalJOD: number;
  totalILS: number;
  exchangeRate: number;
}

export interface DetailedTuitionConfig {
  hourlyRate: number; // in JOD
  fixedFees: number; // in JOD
  labInsurance?: number; // in JOD (optional lab insurance - Item 34)
  currency: "JOD" | "ILS";
  exchangeRate: number; // ILS per JOD, default 5.15
}

export interface DetailedTuitionCalculationResult {
  hourlyRate: number;
  fixedFees: number;
  labInsurance: number;
  creditsCostJOD: number;
  creditsCostILS: number;
  totalJOD: number;
  totalILS: number;
}

export class TuitionCalculator {
  public static readonly DEFAULT_DETAILED_HOURLY_RATE = 25;
  public static readonly OFFICIAL_FIXED_TOTAL_JOD =
    OFFICIAL_FIXED_FEES.registrationFeeJOD +
    OFFICIAL_FIXED_FEES.studentUnionFeeJOD; // 26 JOD

  public getOfficialRate(majorName = ""): MajorTuitionRate {
    if (!majorName) {
      return { hourlyRateJOD: 24, faculty: "كلية الهندسة والتكنولوجيا" };
    }

    const rawTrimmed = String(majorName).trim();
    const directRate = OFFICIAL_TUITION_RATES[rawTrimmed];
    if (Object.hasOwn(OFFICIAL_TUITION_RATES, rawTrimmed) && directRate) {
      return directRate;
    }

    const norm = normalizeArabicText(rawTrimmed);
    const directNorm = NORMALIZED_RATES_MAP.get(norm);
    if (directNorm) {
      return directNorm;
    }

    // Specific qualifiers MUST precede generic "هندسه"
    if (norm.includes("دبلوم") || norm.includes("مهني")) {
      return { hourlyRateJOD: 12, faculty: "كلية فلسطين التقنية" };
    }
    if (norm.includes("ذكاء") || /\bai\b/.test(norm)) {
      return (
        OFFICIAL_TUITION_RATES["الذكاء الاصطناعي"] ?? {
          hourlyRateJOD: 20,
          faculty: "كلية تكنولوجيا المعلومات",
        }
      );
    }
    if (
      norm.includes("برمجيات") ||
      norm.includes("علم الحاسوب") ||
      norm.includes("انظمه معلومات") ||
      norm.includes("انظمه المعلومات") ||
      norm.includes("تكنولوجيا المعلومات") ||
      /\bit\b/.test(norm)
    ) {
      return {
        hourlyRateJOD: 20,
        faculty: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
      };
    }
    if (norm.includes("بيطري")) {
      return {
        hourlyRateJOD: 30,
        faculty: "كلية الهندسة الزراعية والطب البيطري",
      };
    }
    if (
      norm.includes("زراعيه") ||
      norm.includes("زراعي") ||
      norm.includes("زراعه") ||
      norm.includes("نباتي") ||
      norm.includes("حيواني")
    ) {
      return {
        hourlyRateJOD: 20,
        faculty: "كلية الهندسة الزراعية والطب البيطري",
      };
    }
    if (
      norm.includes("طبيه") ||
      norm.includes("مخبريه") ||
      norm.includes("تصوير") ||
      norm.includes("علاج") ||
      /(?:^|\s)(?:ال)?طب(?:\s|$)/.test(norm)
    ) {
      return { hourlyRateJOD: 36, faculty: "كلية العلوم الطبية المساندة" };
    }
    if (norm.includes("تمريض")) {
      return { hourlyRateJOD: 32, faculty: "كلية العلوم الطبية المساندة" };
    }
    if (norm.includes("تصميم") || norm.includes("جرافيك")) {
      return { hourlyRateJOD: 24, faculty: "كلية الآداب والعلوم التربوية" };
    }
    if (norm.includes("اعلام")) {
      return { hourlyRateJOD: 20, faculty: "كلية الآداب والعلوم التربوية" };
    }
    if (
      norm.includes("رياضه") ||
      norm.includes("بدنيه") ||
      norm.includes("رياضيه")
    ) {
      return {
        hourlyRateJOD: 18,
        faculty: "كلية التربية البدنية وعلوم الرياضة",
      };
    }
    if (norm.includes("انجليزيه")) {
      return { hourlyRateJOD: 18, faculty: "كلية الآداب والعلوم التربوية" };
    }
    if (
      norm.includes("علوم") ||
      norm.includes("رياضيات") ||
      norm.includes("فيزياء") ||
      norm.includes("كيمياء")
    ) {
      return { hourlyRateJOD: 18, faculty: "كلية العلوم التطبيقية" };
    }
    if (
      norm.includes("محاسب") ||
      norm.includes("اداره") ||
      norm.includes("اقتصاد") ||
      norm.includes("ماليه") ||
      norm.includes("تسويق")
    ) {
      return { hourlyRateJOD: 20, faculty: "كلية الأعمال والاقتصاد" };
    }
    if (norm.includes("هندسه") || norm.includes("هندس")) {
      return { hourlyRateJOD: 24, faculty: "كلية الهندسة والتكنولوجيا" };
    }
    if (norm.includes("حاسوب") || norm.includes("شبكات")) {
      return {
        hourlyRateJOD: 20,
        faculty: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
      };
    }

    return { hourlyRateJOD: 22, faculty: "جامعة فلسطين التقنية - خضوري" };
  }

  public calculateSemester({
    majorName = "",
    credits = 18,
    isFreshman = false,
    customExchangeRate = null,
  }: {
    majorName?: string;
    credits?: number;
    isFreshman?: boolean;
    customExchangeRate?: number | null;
  }): SemesterTuitionCalculationResult {
    const safeCredits =
      typeof credits === "number" && Number.isFinite(credits)
        ? Math.max(0, credits)
        : 18;
    const rateInfo = this.getOfficialRate(majorName);
    const hourlyRateJOD = rateInfo.hourlyRateJOD;
    const creditsFeeJOD = safeCredits * hourlyRateJOD;

    const registrationFeeJOD = OFFICIAL_FIXED_FEES.registrationFeeJOD;
    const studentUnionFeeJOD = OFFICIAL_FIXED_FEES.studentUnionFeeJOD;
    const universityCardFeeJOD = isFreshman
      ? OFFICIAL_FIXED_FEES.universityCardFeeJOD
      : 0;
    const levelExamFeeJOD = isFreshman
      ? OFFICIAL_FIXED_FEES.levelExamFeeJOD
      : 0;

    const totalFixedFeesJOD =
      registrationFeeJOD +
      studentUnionFeeJOD +
      universityCardFeeJOD +
      levelExamFeeJOD;

    const totalJOD = creditsFeeJOD + totalFixedFeesJOD;
    const exchangeRate =
      typeof customExchangeRate === "number" &&
      Number.isFinite(customExchangeRate) &&
      customExchangeRate >= 0
        ? customExchangeRate
        : OFFICIAL_FIXED_FEES.defaultExchangeRateILS;
    const totalILS = Math.round(totalJOD * exchangeRate);

    return {
      majorName,
      faculty: rateInfo.faculty,
      credits: safeCredits,
      hourlyRateJOD,
      creditsFeeJOD,
      fixedFees: {
        registrationFeeJOD,
        studentUnionFeeJOD,
        universityCardFeeJOD,
        levelExamFeeJOD,
        totalFixedFeesJOD,
      },
      totalJOD,
      totalILS,
      exchangeRate,
    };
  }

  public calculateDetailed(
    credits: number,
    config?: Partial<DetailedTuitionConfig>,
  ): DetailedTuitionCalculationResult {
    const safeCredits =
      typeof credits === "number" && Number.isFinite(credits)
        ? Math.max(0, credits)
        : 0;
    const hourlyRate =
      typeof config?.hourlyRate === "number" &&
      Number.isFinite(config.hourlyRate)
        ? Math.max(0, config.hourlyRate)
        : TuitionCalculator.DEFAULT_DETAILED_HOURLY_RATE;
    const fixedFees =
      typeof config?.fixedFees === "number" && Number.isFinite(config.fixedFees)
        ? Math.max(0, config.fixedFees)
        : TuitionCalculator.OFFICIAL_FIXED_TOTAL_JOD;
    const labInsurance =
      typeof config?.labInsurance === "number" &&
      Number.isFinite(config.labInsurance)
        ? Math.max(0, config.labInsurance)
        : 0;
    const exchangeRate =
      typeof config?.exchangeRate === "number" &&
      Number.isFinite(config.exchangeRate) &&
      config.exchangeRate >= 0
        ? config.exchangeRate
        : OFFICIAL_FIXED_FEES.defaultExchangeRateILS;

    const creditsCostJOD = safeCredits * hourlyRate;
    const totalJOD = creditsCostJOD + fixedFees + labInsurance;
    const creditsCostILS = Math.round(creditsCostJOD * exchangeRate);
    const totalILS = Math.round(totalJOD * exchangeRate);

    return {
      hourlyRate,
      fixedFees,
      labInsurance,
      creditsCostJOD,
      creditsCostILS,
      totalJOD,
      totalILS,
    };
  }
}

export const defaultTuitionCalculator = new TuitionCalculator();

export function getOfficialTuitionRate(majorName = ""): MajorTuitionRate {
  return defaultTuitionCalculator.getOfficialRate(majorName);
}

export function calculateSemesterTuition(options: {
  majorName?: string;
  credits?: number;
  isFreshman?: boolean;
  customExchangeRate?: number | null;
}): SemesterTuitionCalculationResult {
  return defaultTuitionCalculator.calculateSemester(options);
}

export function calculateDetailedTuition(
  credits: number,
  config?: Partial<DetailedTuitionConfig>,
): DetailedTuitionCalculationResult {
  return defaultTuitionCalculator.calculateDetailed(credits, config);
}
