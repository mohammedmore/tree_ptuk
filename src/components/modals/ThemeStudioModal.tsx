import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Check,
  RotateCcw,
  Copy,
  CheckCheck,
  Palette,
  Sliders,
  ChevronDown,
  Upload,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { useLanguageStore } from "../../i18n";
import { BaseModal } from "../common/BaseModal";
import {
  themeManager,
  CURATED_THEME_PRESETS,
  DEFAULT_CUSTOM_TOKENS,
  calcContrastRatio,
  type ThemeMode,
  type ThemePreset,
  type CustomTokenKey,
  type CustomTokens,
} from "../../themeManager";
import { cn } from "../../utils";

export interface ThemeStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ColorTokenField {
  key: CustomTokenKey;
  labelAr: string;
  labelEn: string;
  cssVar: string;
  descAr: string;
  descEn: string;
}

interface AdvancedColorField {
  key: string;
  labelAr: string;
  labelEn: string;
  cssVar: string;
  fallback: string;
  group: "semantic" | "timetable";
}

const COLOR_TOKEN_FIELDS: ColorTokenField[] = [
  {
    key: "bg",
    labelAr: "خلفية الشاشة",
    labelEn: "App Background",
    cssVar: "--bg",
    descAr: "اللون الأساسي لكامل مساحة العمل",
    descEn: "Base background color of the workspace",
  },
  {
    key: "surface",
    labelAr: "أسطح البطاقات",
    labelEn: "Cards & Surface",
    cssVar: "--surface",
    descAr: "خلفية البطاقات والنوافذ واللوحات",
    descEn: "Surface color for cards and dialogs",
  },
  {
    key: "text",
    labelAr: "النصوص والحبر",
    labelEn: "Text & Ink",
    cssVar: "--text",
    descAr: "لون العناوين والبيانات والقراءة",
    descEn: "Color for body text and typography",
  },
  {
    key: "accent",
    labelAr: "اللون المميز",
    labelEn: "Accent & Actions",
    cssVar: "--accent",
    descAr: "لون الأزرار النشطة ومؤشرات الحالة",
    descEn: "Action buttons, highlights, and active states",
  },
  {
    key: "line",
    labelAr: "الحدود والفواصل",
    labelEn: "Lines & Borders",
    cssVar: "--line",
    descAr: "حواف البطاقات والخطوط الفاصلة الدقيقة",
    descEn: "Subtle borders and divider lines",
  },
];

const ADVANCED_COLOR_FIELDS: AdvancedColorField[] = [
  {
    key: "sunken",
    labelAr: "الخلفيات الثانوية",
    labelEn: "Sunken Surface",
    cssVar: "--sunken",
    fallback: "#EFECE6",
    group: "semantic",
  },
  {
    key: "text-2",
    labelAr: "النص الثانوي",
    labelEn: "Secondary Text",
    cssVar: "--text-2",
    fallback: "#414942",
    group: "semantic",
  },
  {
    key: "text-on-accent",
    labelAr: "نص الأزرار المميزة",
    labelEn: "Text on Accent",
    cssVar: "--text-on-accent",
    fallback: "#FFFFFF",
    group: "semantic",
  },
  {
    key: "warn",
    labelAr: "لون التحذيرات",
    labelEn: "Warning Color",
    cssVar: "--warn",
    fallback: "#D97706",
    group: "semantic",
  },
  {
    key: "danger",
    labelAr: "لون الأخطاء والتعارض",
    labelEn: "Danger / Conflict",
    cssVar: "--danger",
    fallback: "#DC2626",
    group: "semantic",
  },
  {
    key: "c1-bar",
    labelAr: "مادة الجدول 1",
    labelEn: "Course Tone 1",
    cssVar: "--c1-bar",
    fallback: "#2C4A21",
    group: "timetable",
  },
  {
    key: "c2-bar",
    labelAr: "مادة الجدول 2",
    labelEn: "Course Tone 2",
    cssVar: "--c2-bar",
    fallback: "#2563EB",
    group: "timetable",
  },
  {
    key: "c3-bar",
    labelAr: "مادة الجدول 3",
    labelEn: "Course Tone 3",
    cssVar: "--c3-bar",
    fallback: "#10B981",
    group: "timetable",
  },
  {
    key: "c4-bar",
    labelAr: "مادة الجدول 4",
    labelEn: "Course Tone 4",
    cssVar: "--c4-bar",
    fallback: "#D97706",
    group: "timetable",
  },
  {
    key: "c5-bar",
    labelAr: "مادة الجدول 5",
    labelEn: "Course Tone 5",
    cssVar: "--c5-bar",
    fallback: "#7C3AED",
    group: "timetable",
  },
  {
    key: "c6-bar",
    labelAr: "مادة الجدول 6",
    labelEn: "Course Tone 6",
    cssVar: "--c6-bar",
    fallback: "#E11D48",
    group: "timetable",
  },
];

function isValidHex(hex: string): boolean {
  return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(hex.trim());
}

function normalizeHex(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("#")) return trimmed;
  return "#" + trimmed;
}

function readStoredCoreTokens(stored: Record<string, string>): CustomTokens {
  return {
    bg: stored.bg || stored["--bg"] || DEFAULT_CUSTOM_TOKENS.bg,
    surface:
      stored.surface || stored["--surface"] || DEFAULT_CUSTOM_TOKENS.surface,
    text: stored.text || stored["--text"] || DEFAULT_CUSTOM_TOKENS.text,
    accent: stored.accent || stored["--accent"] || DEFAULT_CUSTOM_TOKENS.accent,
    line: stored.line || stored["--line"] || DEFAULT_CUSTOM_TOKENS.line,
  };
}

function readStoredAdvancedTokens(
  stored: Record<string, string>,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const field of ADVANCED_COLOR_FIELDS) {
    const val = stored[field.key] || stored[field.cssVar];
    if (val) {
      next[field.key] = val;
    }
  }
  return next;
}

export const ThemeStudioModal: React.FC<ThemeStudioModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language } = useLanguageStore();
  const isRtl = language === "ar";

  const [activeThemeId, setActiveThemeId] = useState<string>(() =>
    themeManager.getTheme(),
  );
  const [customTokens, setCustomTokens] = useState<CustomTokens>(() =>
    readStoredCoreTokens(themeManager.getCustomTokens()),
  );
  const [advancedTokens, setAdvancedTokens] = useState<Record<string, string>>(
    () => readStoredAdvancedTokens(themeManager.getCustomTokens()),
  );
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [showImportBox, setShowImportBox] = useState<boolean>(false);
  const [importJsonText, setImportJsonText] = useState<string>("");
  const [importError, setImportError] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"presets" | "custom">("presets");

  useEffect(() => {
    if (!isOpen) return;
    const current = themeManager.getTheme();
    setActiveThemeId(current);
    const stored = themeManager.getCustomTokens();
    setCustomTokens(readStoredCoreTokens(stored));
    setAdvancedTokens(readStoredAdvancedTokens(stored));
    setImportError("");
  }, [isOpen]);

  const contrastRatio = useMemo(() => {
    if (!isValidHex(customTokens.text) || !isValidHex(customTokens.surface)) {
      return null;
    }
    return calcContrastRatio(customTokens.text, customTokens.surface);
  }, [customTokens.text, customTokens.surface]);

  const handleSelectPreset = (preset: ThemePreset) => {
    setActiveThemeId(preset.id);
    setCustomTokens({ ...preset.preview });
    setAdvancedTokens({});
    themeManager.setTheme(preset.id as ThemeMode);
  };

  const handleCustomizeFromPreset = (
    e: React.MouseEvent,
    preset: ThemePreset,
  ) => {
    e.stopPropagation();
    setCustomTokens({ ...preset.preview });
    setAdvancedTokens({});
    themeManager.setCustomTokens({ ...preset.preview });
    setActiveThemeId("custom");
    setActiveTab("custom");
  };

  const handleTokenChange = (key: CustomTokenKey, rawValue: string) => {
    const formatted = normalizeHex(rawValue);
    setCustomTokens((prev) => {
      const next = { ...prev, [key]: rawValue };
      if (isValidHex(formatted)) {
        themeManager.setCustomTokens({
          ...prev,
          ...advancedTokens,
          [key]: formatted,
        });
        setActiveThemeId("custom");
      }
      return next;
    });
  };

  const handleAdvancedTokenChange = (key: string, rawValue: string) => {
    const formatted = normalizeHex(rawValue);
    setAdvancedTokens((prev) => {
      const next = { ...prev, [key]: rawValue };
      if (isValidHex(formatted)) {
        themeManager.setCustomTokens({
          ...customTokens,
          ...prev,
          [key]: formatted,
        });
        setActiveThemeId("custom");
      }
      return next;
    });
  };

  const handleReset = () => {
    themeManager.resetToDefault();
    const resetTheme = themeManager.getTheme();
    setActiveThemeId(resetTheme);
    setCustomTokens({ ...DEFAULT_CUSTOM_TOKENS });
    setAdvancedTokens({});
  };

  const handleExportJson = () => {
    const payloadJson = themeManager.exportThemeJson();
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      navigator.clipboard.writeText(payloadJson).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const handleImportJson = () => {
    setImportError("");
    const ok = themeManager.importThemeJson(importJsonText.trim());
    if (!ok) {
      setImportError(
        isRtl
          ? "صيغة JSON غير صالحة. تأكد من لصق كود ثيم صحيح."
          : "Invalid JSON format. Please paste a valid theme JSON.",
      );
      return;
    }
    const stored = themeManager.getCustomTokens();
    setCustomTokens(readStoredCoreTokens(stored));
    setAdvancedTokens(readStoredAdvancedTokens(stored));
    setActiveThemeId("custom");
    setShowImportBox(false);
    setImportJsonText("");
    setActiveTab("custom");
  };

  const previewOnAccent = useMemo(() => {
    if (
      advancedTokens["text-on-accent"] &&
      isValidHex(advancedTokens["text-on-accent"])
    ) {
      return advancedTokens["text-on-accent"];
    }
    if (!isValidHex(customTokens.accent)) return "#FFFFFF";
    const whiteC = calcContrastRatio("#FFFFFF", customTokens.accent);
    const darkC = calcContrastRatio("#111311", customTokens.accent);
    return whiteC >= darkC ? "#FFFFFF" : "#111311";
  }, [advancedTokens, customTokens.accent]);

  const semanticFields = ADVANCED_COLOR_FIELDS.filter(
    (f) => f.group === "semantic",
  );
  const timetableFields = ADVANCED_COLOR_FIELDS.filter(
    (f) => f.group === "timetable",
  );

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="theme-studio-title"
      maxWidth="max-w-3xl"
      hideCloseButton
      dir={isRtl ? "rtl" : "ltr"}
      className="rounded-[var(--r-surface)]"
      bodyClassName="flex flex-col flex-1 min-h-0 overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 sm:p-5 border-b border-[var(--line)] bg-[var(--surface)] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--line)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Palette size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="theme-studio-title"
                className="text-base sm:text-lg font-bold text-[var(--text)]"
              >
                {isRtl ? "استوديو المظهر والألوان" : "Theme Studio"}
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--line)]">
                {isRtl ? "تخصيص كامل" : "Full Control"}
              </span>
            </div>
            <p className="text-xs text-[var(--text-3)] mt-0.5">
              {isRtl
                ? "اختر سمة جاهزة أو عدّل جميع ألوان الموقع والجدول بحرية تامة"
                : "Choose a curated theme or customize every color across the workspace"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={isRtl ? "إغلاق" : "Close"}
          className="p-2 rounded-lg text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--sunken)] border border-transparent hover:border-[var(--line)] transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* View Switcher Tabs */}
      <div className="flex items-center justify-between px-4 sm:px-6 pt-3 border-b border-[var(--line)] bg-[var(--sunken)]/60 gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("presets")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5",
              activeTab === "presets"
                ? "border-[var(--accent)] text-[var(--accent)] bg-[var(--surface)] border-t border-x border-b-transparent"
                : "border-transparent text-[var(--text-3)] hover:text-[var(--text)]",
            )}
          >
            <Palette size={14} />
            <span>{isRtl ? "السمات الجاهزة (7)" : "Curated Presets (7)"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("custom")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5",
              activeTab === "custom"
                ? "border-[var(--accent)] text-[var(--accent)] bg-[var(--surface)] border-t border-x border-b-transparent"
                : "border-transparent text-[var(--text-3)] hover:text-[var(--text)]",
            )}
          >
            <Sliders size={14} />
            <span>
              {isRtl ? "التخصيص الحر للألوان" : "Custom Palette Builder"}
            </span>
            {activeThemeId === "custom" && (
              <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowImportBox((v) => !v)}
          className="mb-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1"
        >
          <Upload size={12} />
          <span>{isRtl ? "استيراد JSON" : "Import JSON"}</span>
        </button>
      </div>

      {/* Optional JSON Import Bar */}
      {showImportBox && (
        <div className="px-4 sm:px-6 py-3 bg-[var(--sunken)] border-b border-[var(--line)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="theme-import-json"
              className="text-xs font-semibold text-[var(--text)]"
            >
              {isRtl
                ? "الصق كود الثيم (JSON) لتطبيقه فوراً:"
                : "Paste Theme JSON to apply immediately:"}
            </label>
            <button
              type="button"
              onClick={() => setShowImportBox(false)}
              className="text-[11px] text-[var(--text-3)] hover:text-[var(--text)] cursor-pointer"
            >
              {isRtl ? "إلغاء" : "Cancel"}
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              id="theme-import-json"
              rows={2}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='{"tokens":{"bg":"#F8F7F3","surface":"#FFFFFF","text":"#191C1A","accent":"#2C4A21","line":"#E1DDD5"}}'
              className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              dir="ltr"
            />
            <button
              type="button"
              onClick={handleImportJson}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90 transition-opacity cursor-pointer shrink-0 self-end sm:self-stretch"
            >
              {isRtl ? "تطبيق الألوان" : "Apply Theme"}
            </button>
          </div>
          {importError && (
            <p className="text-[11px] text-[var(--danger)]">{importError}</p>
          )}
        </div>
      )}

      {/* Modal Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {activeTab === "presets" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">
                  {isRtl
                    ? "اختر سمة أكاديمية معتمدة"
                    : "Select an Academic Theme"}
                </h3>
                <p className="text-xs text-[var(--text-3)]">
                  {isRtl
                    ? "7 سمات عالية التباين — يمكنك اختيار أي سمة ثم تعديل ألوانها بحرية"
                    : "7 high-contrast editorial themes — pick any preset and customize it freely"}
                </p>
              </div>

              {activeThemeId === "custom" && (
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--line)]">
                  {isRtl ? "تخصيص حر مفعّل" : "Custom Mode Active"}
                </span>
              )}
            </div>

            {/* 7 Preset Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {CURATED_THEME_PRESETS.map((preset) => {
                const isSelected = activeThemeId === preset.id;
                return (
                  <div
                    key={preset.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectPreset(preset)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectPreset(preset);
                      }
                    }}
                    className={cn(
                      "relative text-start p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 group",
                      isSelected
                        ? "border-[var(--accent)] bg-[var(--surface)] ring-1 ring-[var(--accent)]"
                        : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-control)] hover:bg-[var(--sunken)]/40",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-[var(--text)]">
                            {isRtl ? preset.nameAr : preset.name}
                          </span>
                          {isSelected && (
                            <Check size={14} className="text-[var(--accent)]" />
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-3)] line-clamp-1 mt-0.5">
                          {preset.description}
                        </p>
                      </div>

                      <span
                        className={cn(
                          "text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0",
                          preset.colorScheme === "dark"
                            ? "bg-stone-900 text-stone-200 border-stone-700"
                            : "bg-stone-100 text-stone-800 border-stone-300",
                        )}
                      >
                        {preset.colorScheme === "dark"
                          ? isRtl
                            ? "داكن"
                            : "Dark"
                          : isRtl
                            ? "فاتح"
                            : "Light"}
                      </span>
                    </div>

                    {/* 5 Circular Swatches + Quick Customize Action */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line)] w-full">
                      <div className="flex items-center gap-1.5">
                        {(
                          ["bg", "surface", "text", "accent", "line"] as const
                        ).map((tokenKey) => (
                          <div
                            key={tokenKey}
                            className="w-4 h-4 rounded-full border border-black/15"
                            style={{
                              backgroundColor: preset.preview[tokenKey],
                            }}
                            title={`${tokenKey}: ${preset.preview[tokenKey]}`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleCustomizeFromPreset(e, preset)}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {isRtl ? "تعديل ألوانها" : "Customize"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "custom" && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">
                  {isRtl
                    ? "استوديو التخصيص الحر للألوان"
                    : "Custom Color Palette Builder"}
                </h3>
                <p className="text-xs text-[var(--text-3)]">
                  {isRtl
                    ? "عدّل أي لون عبر عجلة الألوان أو كود Hex — يتحدث الموقع بالكامل فوراً"
                    : "Adjust any color via color picker or hex code for instant live updates"}
                </p>
              </div>

              {/* Live WCAG Contrast Indicator */}
              {contrastRatio !== null && (
                <div
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border tabular-nums",
                    contrastRatio >= 7
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--line)]"
                      : contrastRatio >= 4.5
                        ? "bg-[var(--sunken)] text-[var(--text)] border-[var(--line)]"
                        : "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/30",
                  )}
                  title={
                    isRtl
                      ? "نسبة تباين النص مع البطاقات (WCAG)"
                      : "Text-to-surface contrast ratio (WCAG)"
                  }
                >
                  {contrastRatio >= 4.5 ? (
                    <ShieldCheck size={13} />
                  ) : (
                    <AlertTriangle size={13} />
                  )}
                  <span>
                    {contrastRatio.toFixed(1)}:1{" "}
                    {contrastRatio >= 7
                      ? "AAA"
                      : contrastRatio >= 4.5
                        ? "AA"
                        : isRtl
                          ? "تباين منخفض"
                          : "Low Contrast"}
                  </span>
                </div>
              )}
            </div>

            {/* 5 Core Color Inputs List */}
            <div className="space-y-2.5">
              {COLOR_TOKEN_FIELDS.map((field) => {
                const val = customTokens[field.key];
                const valid = isValidHex(val);

                return (
                  <div
                    key={field.key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border border-[var(--line)] bg-[var(--sunken)]/60 gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`theme-picker-${field.key}`}
                          className="text-xs font-bold text-[var(--text)] cursor-pointer select-none"
                        >
                          {isRtl ? field.labelAr : field.labelEn}
                        </label>
                        <span className="text-[11px] font-mono text-[var(--text-3)]">
                          {field.cssVar}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-3)] mt-0.5">
                        {isRtl ? field.descAr : field.descEn}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <input
                        type="color"
                        id={`theme-picker-${field.key}`}
                        value={valid ? val : "#000000"}
                        onChange={(e) =>
                          handleTokenChange(field.key, e.target.value)
                        }
                        className="w-8 h-8 rounded-lg border border-[var(--line)] cursor-pointer bg-transparent p-0.5 shrink-0"
                        title={isRtl ? "اختيار اللون" : "Pick color"}
                      />

                      <label
                        htmlFor={`theme-hex-${field.key}`}
                        className="sr-only"
                      >
                        {isRtl
                          ? `${field.labelAr} (Hex)`
                          : `${field.labelEn} (Hex)`}
                      </label>
                      <input
                        type="text"
                        id={`theme-hex-${field.key}`}
                        value={val}
                        onChange={(e) =>
                          handleTokenChange(field.key, e.target.value)
                        }
                        maxLength={7}
                        dir="ltr"
                        className={cn(
                          "w-24 px-2 py-1 text-xs font-mono uppercase text-center rounded-lg border bg-[var(--surface)] text-[var(--text)] transition-colors focus:outline-none",
                          valid
                            ? "border-[var(--line)] focus:border-[var(--accent)]"
                            : "border-red-500 text-red-600 focus:border-red-600",
                        )}
                        placeholder="#000000"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Advanced Full-Control Colors Accordion */}
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
                className="w-full px-4 py-3 flex items-center justify-between text-start hover:bg-[var(--sunken)]/50 transition-colors cursor-pointer"
              >
                <div>
                  <span className="text-xs font-bold text-[var(--text)]">
                    {isRtl
                      ? "تخصيص الألوان المتقدمة وألوان مواد الجدول (11 لون إضافي)"
                      : "Advanced Semantic & Timetable Colors (11 extra tokens)"}
                  </span>
                  <p className="text-[11px] text-[var(--text-3)] mt-0.5">
                    {isRtl
                      ? "تحكّم بالخلفيات الثانوية، التحذيرات، الأخطاء، وألوان بطاقات الجدول الأسبوعي"
                      : "Fine-tune sunken surfaces, warnings, errors, and all 6 timetable course tones"}
                  </p>
                </div>
                <ChevronDown
                  size={16}
                  className={cn(
                    "text-[var(--text-3)] transition-transform shrink-0",
                    showAdvanced && "rotate-180",
                  )}
                />
              </button>

              {showAdvanced && (
                <div className="p-4 pt-2 border-t border-[var(--line)] space-y-4 bg-[var(--sunken)]/30">
                  {/* Semantic Extra Colors */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-[var(--text-2)]">
                      {isRtl
                        ? "ألوان الواجهة والحالات"
                        : "Surface & Status Colors"}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {semanticFields.map((field) => {
                        const val = advancedTokens[field.key] || field.fallback;
                        const valid = isValidHex(val);
                        return (
                          <div
                            key={field.key}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface)]"
                          >
                            <div className="min-w-0">
                              <label
                                htmlFor={`adv-picker-${field.key}`}
                                className="text-xs font-semibold text-[var(--text)] block truncate cursor-pointer"
                              >
                                {isRtl ? field.labelAr : field.labelEn}
                              </label>
                              <span className="text-[10px] font-mono text-[var(--text-3)]">
                                {field.cssVar}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="color"
                                id={`adv-picker-${field.key}`}
                                value={valid ? val : field.fallback}
                                onChange={(e) =>
                                  handleAdvancedTokenChange(
                                    field.key,
                                    e.target.value,
                                  )
                                }
                                className="w-7 h-7 rounded-md border border-[var(--line)] cursor-pointer bg-transparent p-0.5"
                              />
                              <input
                                type="text"
                                value={val}
                                onChange={(e) =>
                                  handleAdvancedTokenChange(
                                    field.key,
                                    e.target.value,
                                  )
                                }
                                maxLength={7}
                                dir="ltr"
                                aria-label={
                                  isRtl ? field.labelAr : field.labelEn
                                }
                                className="w-20 px-1.5 py-1 text-[11px] font-mono uppercase text-center rounded-md border border-[var(--line)] bg-[var(--sunken)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Timetable 6-Color Palette */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-[var(--text-2)]">
                      {isRtl
                        ? "ألوان مساقات الجدول الأسبوعي"
                        : "Weekly Timetable Course Tones"}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {timetableFields.map((field) => {
                        const val = advancedTokens[field.key] || field.fallback;
                        const valid = isValidHex(val);
                        return (
                          <div
                            key={field.key}
                            className="flex items-center justify-between gap-2 p-2 rounded-lg border border-[var(--line)] bg-[var(--surface)]"
                          >
                            <label
                              htmlFor={`adv-picker-${field.key}`}
                              className="text-[11px] font-semibold text-[var(--text)] truncate cursor-pointer"
                            >
                              {isRtl ? field.labelAr : field.labelEn}
                            </label>
                            <input
                              type="color"
                              id={`adv-picker-${field.key}`}
                              value={valid ? val : field.fallback}
                              onChange={(e) =>
                                handleAdvancedTokenChange(
                                  field.key,
                                  e.target.value,
                                )
                              }
                              className="w-7 h-7 rounded-md border border-[var(--line)] cursor-pointer bg-transparent p-0.5 shrink-0"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Live Preview Card */}
            <div
              className="p-4 rounded-xl border transition-colors duration-150"
              style={{
                backgroundColor: customTokens.bg,
                borderColor: customTokens.line,
              }}
            >
              <div className="text-[11px] font-mono text-[var(--text-3)] mb-2">
                {isRtl ? "معاينة حية فورية للبطاقات" : "Live Visual Preview"}
              </div>

              <div
                className="p-4 rounded-lg border transition-colors duration-150 space-y-3"
                style={{
                  backgroundColor: customTokens.surface,
                  borderColor: customTokens.line,
                  color: customTokens.text,
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">
                    {isRtl
                      ? "هندسة البرمجيات (120401)"
                      : "Software Engineering (120401)"}
                  </span>
                  <span
                    className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                    style={{
                      backgroundColor: customTokens.accent,
                      color: previewOnAccent,
                    }}
                  >
                    {isRtl ? "3 ساعات" : "3 CH"}
                  </span>
                </div>

                <p className="text-xs opacity-75">
                  {isRtl
                    ? "مظهر تحريري أكاديمي عالي التباين متناسق مع ألوانك المختارة."
                    : "Editorial high-contrast academic appearance harmonized with your chosen colors."}
                </p>

                <div
                  className="pt-2 border-t flex items-center justify-between text-xs"
                  style={{ borderColor: customTokens.line }}
                >
                  <span className="opacity-80">
                    {isRtl ? "الحالة: مسجل" : "Status: Registered"}
                  </span>
                  <button
                    type="button"
                    className="px-3 py-1 rounded-md text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                    style={{
                      backgroundColor: customTokens.accent,
                      color: previewOnAccent,
                    }}
                  >
                    {isRtl ? "زر تفاعلي" : "Active Button"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Footer */}
      <div className="p-4 sm:p-5 border-t border-[var(--line)] bg-[var(--surface)] flex items-center justify-between gap-3 flex-wrap shrink-0">
        <button
          type="button"
          onClick={handleReset}
          className="px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--line)] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <RotateCcw size={14} />
          <span>{isRtl ? "استعادة الألوان الافتراضية" : "Reset to Default"}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--line)] bg-[var(--sunken)] text-[var(--text)] hover:bg-[var(--surface)] transition-colors cursor-pointer flex items-center gap-1.5"
          >
            {copied ? (
              <>
                <CheckCheck
                  size={14}
                  className="text-emerald-600 dark:text-emerald-400"
                />
                <span className="text-emerald-600 dark:text-emerald-400">
                  {isRtl ? "تم نسخ JSON!" : "Copied JSON!"}
                </span>
              </>
            ) : (
              <>
                <Copy size={14} />
                <span>
                  {isRtl ? "تصدير كود الثيم (JSON)" : "Export Theme JSON"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90 transition-opacity cursor-pointer"
          >
            {isRtl ? "تم / إغلاق" : "Done / Close"}
          </button>
        </div>
      </div>
    </BaseModal>
  );
};

export default ThemeStudioModal;
