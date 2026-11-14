import React, { useState, useEffect } from "react";
import {
  X,
  Check,
  RotateCcw,
  Copy,
  CheckCheck,
  Palette,
  Sparkles,
  Sliders,
} from "lucide-react";
import { useLanguageStore } from "../../i18n";
import { BaseModal } from "../common/BaseModal";
import {
  themeManager,
  CURATED_THEME_PRESETS,
  DEFAULT_CUSTOM_TOKENS,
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

function isValidHex(hex: string): boolean {
  return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(hex.trim());
}

function normalizeHex(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("#")) return trimmed;
  return "#" + trimmed;
}

export const ThemeStudioModal: React.FC<ThemeStudioModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language } = useLanguageStore();
  const isRtl = language === "ar";

  const [activeThemeId, setActiveThemeId] = useState<string>(() => {
    return themeManager.getTheme();
  });

  const [customTokens, setCustomTokens] = useState<CustomTokens>(() => {
    const stored = themeManager.getCustomTokens();
    return {
      bg: stored.bg || stored["--bg"] || DEFAULT_CUSTOM_TOKENS.bg,
      surface:
        stored.surface || stored["--surface"] || DEFAULT_CUSTOM_TOKENS.surface,
      text: stored.text || stored["--text"] || DEFAULT_CUSTOM_TOKENS.text,
      accent:
        stored.accent || stored["--accent"] || DEFAULT_CUSTOM_TOKENS.accent,
      line: stored.line || stored["--line"] || DEFAULT_CUSTOM_TOKENS.line,
    };
  });

  const [copied, setCopied] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"presets" | "custom">("presets");

  // Sync state with themeManager on modal open
  useEffect(() => {
    if (!isOpen) return;
    const current = themeManager.getTheme();
    setActiveThemeId(current);
    const stored = themeManager.getCustomTokens();
    setCustomTokens({
      bg: stored.bg || stored["--bg"] || DEFAULT_CUSTOM_TOKENS.bg,
      surface:
        stored.surface || stored["--surface"] || DEFAULT_CUSTOM_TOKENS.surface,
      text: stored.text || stored["--text"] || DEFAULT_CUSTOM_TOKENS.text,
      accent:
        stored.accent || stored["--accent"] || DEFAULT_CUSTOM_TOKENS.accent,
      line: stored.line || stored["--line"] || DEFAULT_CUSTOM_TOKENS.line,
    });
  }, [isOpen]);

  // Preset Selection Handler
  const handleSelectPreset = (preset: ThemePreset) => {
    setActiveThemeId(preset.id);
    setCustomTokens({ ...preset.preview });
    themeManager.setTheme(preset.id as ThemeMode);
  };

  // Live Token Change Handler
  const handleTokenChange = (key: CustomTokenKey, rawValue: string) => {
    const formatted = normalizeHex(rawValue);
    setCustomTokens((prev) => {
      const next = { ...prev, [key]: rawValue };
      if (isValidHex(formatted)) {
        themeManager.setCustomToken(key, formatted);
        themeManager.setTheme("custom");
        setActiveThemeId("custom");
      }
      return next;
    });
  };

  // Reset to PTUK Editorial Handler
  const handleReset = () => {
    themeManager.resetToDefault();
    setActiveThemeId("ptuk-editorial");
    setCustomTokens({ ...DEFAULT_CUSTOM_TOKENS });
  };

  // Export Theme JSON Handler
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
                className="text-base sm:text-lg font-bold"
              >
                {isRtl ? "استوديو المظهر والألوان" : "Theme Studio"}
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--line)]">
                PTUK Editorial
              </span>
            </div>
            <p className="text-xs text-[var(--text-3)] mt-0.5">
              {isRtl
                ? "تخصيص لوحة الألوان والسمات الأكاديمية لبوابة التخطيط"
                : "Customize color palettes and academic styles for PTUK Planner"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={isRtl ? "إغلاق" : "Close"}
          className="p-2 rounded-lg text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--sunken)] border border-transparent hover:border-[var(--line)] transition-all cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* View Switcher Tabs */}
      <div className="flex items-center px-4 sm:px-6 pt-3 border-b border-[var(--line)] bg-[var(--sunken)] gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab("presets")}
          className={cn(
            "px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-all cursor-pointer flex items-center gap-1.5",
            activeTab === "presets"
              ? "border-[var(--accent)] text-[var(--accent)] bg-[var(--surface)] border-t border-x border-b-transparent"
              : "border-transparent text-[var(--text-3)] hover:text-[var(--text)]",
          )}
        >
          <Sparkles size={14} />
          <span>{isRtl ? "السمات الجاهزة (7)" : "Curated Presets (7)"}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("custom")}
          className={cn(
            "px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-all cursor-pointer flex items-center gap-1.5",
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

      {/* Modal Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {activeTab === "presets" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">
                  {isRtl
                    ? "اختر سمة أكاديمية معتمدة"
                    : "Select an Academic Theme"}
                </h3>
                <p className="text-xs text-[var(--text-3)]">
                  {isRtl
                    ? "7 سمات تحريرية عالية التباين ومصممة بعناية لراحة العين والإنتاجية"
                    : "7 human-crafted high-contrast editorial themes for study and comfort"}
                </p>
              </div>

              {activeThemeId === "custom" && (
                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                  {isRtl ? "تخصيص حر مفعّل" : "Custom Mode Active"}
                </span>
              )}
            </div>

            {/* 7 Preset Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {CURATED_THEME_PRESETS.map((preset) => {
                const isSelected = activeThemeId === preset.id;
                return (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset)}
                    className={cn(
                      "relative text-start p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 group",
                      isSelected
                        ? "border-[var(--accent)] bg-[var(--surface)] ring-1 ring-[var(--accent)] shadow-sm"
                        : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-control)] hover:bg-[var(--sunken)]",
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

                    {/* 5 Circular Swatches */}
                    <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--line)] w-full">
                      <div
                        className="w-4 h-4 rounded-full border border-black/15 shadow-xs"
                        style={{ backgroundColor: preset.preview.bg }}
                        title={`Background: ${preset.preview.bg}`}
                      />
                      <div
                        className="w-4 h-4 rounded-full border border-black/15 shadow-xs"
                        style={{ backgroundColor: preset.preview.surface }}
                        title={`Surface: ${preset.preview.surface}`}
                      />
                      <div
                        className="w-4 h-4 rounded-full border border-black/15 shadow-xs"
                        style={{ backgroundColor: preset.preview.text }}
                        title={`Text: ${preset.preview.text}`}
                      />
                      <div
                        className="w-4 h-4 rounded-full border border-black/15 shadow-xs"
                        style={{ backgroundColor: preset.preview.accent }}
                        title={`Accent: ${preset.preview.accent}`}
                      />
                      <div
                        className="w-4 h-4 rounded-full border border-black/15 shadow-xs"
                        style={{ backgroundColor: preset.preview.line }}
                        title={`Line: ${preset.preview.line}`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "custom" && (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">
                {isRtl
                  ? "استوديو التخصيص الحر للألوان"
                  : "Custom Color Palette Builder"}
              </h3>
              <p className="text-xs text-[var(--text-3)]">
                {isRtl
                  ? "عدّل قيم الألوان عبر عجلة الألوان أو كود Hex لتطبيق مباشر وفوري في مساحة العمل"
                  : "Adjust color values via color picker or hex input for instant live updates across the app"}
              </p>
            </div>

            {/* 5 Color Inputs List */}
            <div className="space-y-2.5">
              {COLOR_TOKEN_FIELDS.map((field) => {
                const val = customTokens[field.key];
                const valid = isValidHex(val);

                return (
                  <div
                    key={field.key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border border-[var(--line)] bg-[var(--sunken)] gap-3"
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
                      {/* Native Color Picker */}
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

                      {/* Hex Text Input with Validation */}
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

            {/* Live Preview Card */}
            <div
              className="p-4 rounded-xl border transition-all duration-150"
              style={{
                backgroundColor: customTokens.bg,
                borderColor: customTokens.line,
              }}
            >
              <div className="text-[11px] font-mono text-[var(--text-3)] mb-2">
                {isRtl ? "معاينة حية فورية للبطاقات" : "Live Visual Preview"}
              </div>

              <div
                className="p-4 rounded-lg border shadow-xs transition-all duration-150 space-y-3"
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
                    className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                    style={{
                      backgroundColor: customTokens.accent,
                      color: customTokens.bg,
                    }}
                  >
                    {isRtl ? "3 ساعات" : "3 CH"}
                  </span>
                </div>

                <p className="text-xs opacity-75">
                  {isRtl
                    ? "مظهر تحريري أكاديمي عالي التباين متناسق مع الورق والحبر."
                    : "Editorial high-contrast academic appearance balanced with ink and paper."}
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
                      color: customTokens.bg,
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
          className="px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--line)] text-[var(--text)] hover:bg-[var(--sunken)] transition-all cursor-pointer flex items-center gap-1.5"
        >
          <RotateCcw size={14} />
          <span>
            {isRtl ? "استعادة ثيم خضوري الافتراضي" : "Reset to PTUK Editorial"}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--line)] bg-[var(--sunken)] text-[var(--text)] hover:bg-[var(--surface)] transition-all cursor-pointer flex items-center gap-1.5"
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
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90 transition-all cursor-pointer"
          >
            {isRtl ? "تم / إغلاق" : "Done / Close"}
          </button>
        </div>
      </div>
    </BaseModal>
  );
};

export default ThemeStudioModal;
