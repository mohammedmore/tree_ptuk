/**
 * PTUK Academic Planner — Theme Engine
 * Supports 7 Curated Editorial Presets, Legacy Aliases, and Interactive Custom Mode.
 * Ensures 100% backward compatibility with personaValidation and existing consumers.
 */

export type CuratedThemeMode =
  | "ptuk-editorial"
  | "warm-espresso"
  | "monochrome-slate"
  | "nordic-pine"
  | "oxford-blue"
  | "warm-terracotta"
  | "oled-pitch-black";

export type LegacyThemeMode =
  "light" | "dark" | "oled" | "high-contrast" | "warm-sand" | "midnight-forest";

export type ThemeMode = CuratedThemeMode | "custom" | LegacyThemeMode;

export type ThemeName = ThemeMode | "system";
export type ThemeTokens = Record<string, string>;
export type SavedTheme = { id: string; name: string; tokens: ThemeTokens };

export type CustomTokenKey = "bg" | "surface" | "text" | "accent" | "line";
export type CustomTokens = Record<CustomTokenKey, string>;

export const THEME_STORAGE_KEY = "theme";
export const CUSTOM_TOKENS_STORAGE_KEY = "ptuk_custom_theme_tokens";

export const DEFAULT_CUSTOM_TOKENS: Record<CustomTokenKey, string> = {
  bg: "#F8F7F3",
  surface: "#FFFFFF",
  text: "#191C1A",
  accent: "#2C4A21",
  line: "#E1DDD5",
};

export const ALL_THEME_MODES: readonly ThemeMode[] = [
  "ptuk-editorial",
  "warm-espresso",
  "monochrome-slate",
  "nordic-pine",
  "oxford-blue",
  "warm-terracotta",
  "oled-pitch-black",
  "custom",
  "light",
  "dark",
  "oled",
  "high-contrast",
  "warm-sand",
  "midnight-forest",
] as const;

export interface ThemePreset {
  id: CuratedThemeMode;
  name: string;
  nameAr: string;
  description: string;
  colorScheme: "light" | "dark";
  preview: {
    bg: string;
    surface: string;
    text: string;
    accent: string;
    line: string;
  };
}

export const CURATED_THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: "ptuk-editorial",
    name: "Warm Sand (PTUK Editorial)",
    nameAr: "الرمل الدافئ (خضوري)",
    description: "ورق دافئ وحبر فحم وزيتوني ملكي",
    colorScheme: "light",
    preview: {
      bg: "#F8F7F3",
      surface: "#FFFFFF",
      text: "#191C1A",
      accent: "#2C4A21",
      line: "#E1DDD5",
    },
  },
  {
    id: "warm-espresso",
    name: "Warm Espresso",
    nameAr: "فحم دافئ",
    description: "أسود دافئ ناعم ونصوص عاجية وزيتوني هادئ",
    colorScheme: "dark",
    preview: {
      bg: "#161816",
      surface: "#202320",
      text: "#ECEBE4",
      accent: "#8FA876",
      line: "#2D312D",
    },
  },
  {
    id: "monochrome-slate",
    name: "Monochrome Slate",
    nameAr: "حبر وورق عالي التباين",
    description: "أبيض دقيق ورماديات حيادية وتباين فائق (WCAG AAA)",
    colorScheme: "light",
    preview: {
      bg: "#FAFAFA",
      surface: "#FFFFFF",
      text: "#000000",
      accent: "#0047AB",
      line: "#000000",
    },
  },
  {
    id: "nordic-pine",
    name: "Midnight Forest (Nordic Pine)",
    nameAr: "غابة منتصف الليل",
    description: "خلفية طبيعية داكنة وتفاصيل عشبية عميقة",
    colorScheme: "dark",
    preview: {
      bg: "#0F1813",
      surface: "#17241D",
      text: "#E6EFE9",
      accent: "#529468",
      line: "#23352B",
    },
  },
  {
    id: "oxford-blue",
    name: "Oxford Blue",
    nameAr: "الأزرق الأكاديمي",
    description: "كحلي داكن رصين ولمسات زرقاء مستوحاة من الجامعات العريقة",
    colorScheme: "dark",
    preview: {
      bg: "#0B132B",
      surface: "#131E3D",
      text: "#E5ECF6",
      accent: "#4872E8",
      line: "#1D2D56",
    },
  },
  {
    id: "warm-terracotta",
    name: "Warm Terracotta",
    nameAr: "الصلصال التحريري",
    description: "درجات الطين والأرض الدافئة مع بني ترابي راقٍ",
    colorScheme: "light",
    preview: {
      bg: "#FAF6F0",
      surface: "#FFFFFF",
      text: "#241C18",
      accent: "#8C4A2F",
      line: "#E6DED4",
    },
  },
  {
    id: "oled-pitch-black",
    name: "OLED Pitch Black",
    nameAr: "الأسود الخالص للشاشات",
    description: "أسود نقي 100% وحواف دقيقة لتوفير الطاقة وراحة العين",
    colorScheme: "dark",
    preview: {
      bg: "#000000",
      surface: "#0A0A0A",
      text: "#FFFFFF",
      accent: "#22C55E",
      line: "#1F1F1F",
    },
  },
] as const;

export const THEME_PRESETS = CURATED_THEME_PRESETS;

export function srgbToLinear(c: number): number {
  const norm = c / 255;
  return norm <= 0.03928 ? norm / 12.92 : Math.pow((norm + 0.055) / 1.055, 2.4);
}

export function calcRelativeLuminance(hex: string): number {
  if (!hex || typeof hex !== "string") return 0;
  let cleanHex = hex.trim().replace(/^#/, "");
  if (cleanHex.length === 3) {
    const c0 = cleanHex.charAt(0);
    const c1 = cleanHex.charAt(1);
    const c2 = cleanHex.charAt(2);
    cleanHex = c0 + c0 + c1 + c1 + c2 + c2;
  }
  if (cleanHex.length !== 6) return 0;
  const r = parseInt(cleanHex.slice(0, 2), 16);
  const g = parseInt(cleanHex.slice(2, 4), 16);
  const b = parseInt(cleanHex.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 0;
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

export function calcContrastRatio(hex1: string, hex2: string): number {
  const l1 = calcRelativeLuminance(hex1);
  const l2 = calcRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isWcagCompliant(
  foreground: string,
  background: string,
  level: "AA" | "AAA" = "AA",
): boolean {
  const ratio = calcContrastRatio(foreground, background);
  const threshold = level === "AAA" ? 7.0 : 4.5;
  return ratio >= threshold;
}

export function isColorDark(hexColor: string): boolean {
  const lum = calcRelativeLuminance(hexColor);
  return lum < 0.5;
}

export function getTokensForTheme(
  theme: ThemeMode,
  customTokens?: Record<string, string>,
): Record<string, string> {
  if (theme === "custom") {
    return customTokens || { ...DEFAULT_CUSTOM_TOKENS };
  }
  const preset = CURATED_THEME_PRESETS.find((p) => p.id === theme);
  if (preset) {
    return { ...preset.preview };
  }
  if (theme === "dark") {
    return {
      bg: "#161816",
      surface: "#202320",
      text: "#ECEBE4",
      accent: "#8FA876",
      line: "#2D312D",
    };
  }
  if (theme === "oled") {
    return {
      bg: "#000000",
      surface: "#0A0A0A",
      text: "#FFFFFF",
      accent: "#22C55E",
      line: "#1F1F1F",
    };
  }
  if (theme === "high-contrast") {
    return {
      bg: "#FAFAFA",
      surface: "#FFFFFF",
      text: "#000000",
      accent: "#0047AB",
      line: "#000000",
    };
  }
  return { ...DEFAULT_CUSTOM_TOKENS };
}

export class ThemeManager {
  private root: HTMLElement;
  private mediaQuery: MediaQueryList | null = null;
  private listeners: Array<() => void> = [];

  constructor(root?: HTMLElement) {
    this.root =
      root ||
      (typeof document !== "undefined"
        ? document.documentElement
        : (null as unknown as HTMLElement));
  }

  public initialize(): void {
    if (typeof window === "undefined") return;

    if (window.matchMedia) {
      this.mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      if (
        this.mediaQuery &&
        typeof this.mediaQuery.addEventListener === "function"
      ) {
        this.mediaQuery.addEventListener(
          "change",
          this.handleSystemThemeChange,
        );
      }
    }

    this.applyCurrent();
  }

  private handleSystemThemeChange = (): void => {
    if (this.isSystemTheme) {
      this.applyCurrent();
      this.notifyListeners();
    }
  };

  public get isSystemTheme(): boolean {
    if (typeof window === "undefined") return true;
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (!stored) return true;
      return !ALL_THEME_MODES.includes(stored as ThemeMode);
    } catch {
      return true;
    }
  }

  public get currentTheme(): ThemeMode {
    if (typeof window === "undefined") return "oled-pitch-black";
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored && ALL_THEME_MODES.includes(stored as ThemeMode)) {
        return stored as ThemeMode;
      }
    } catch {
      // Fallback on storage errors
    }

    return "oled-pitch-black";
  }

  public getTheme(): ThemeMode {
    return this.currentTheme;
  }

  public get isDarkMode(): boolean {
    const theme = this.currentTheme;
    if (
      theme === "dark" ||
      theme === "oled" ||
      theme === "oled-pitch-black" ||
      theme === "warm-espresso" ||
      theme === "nordic-pine" ||
      theme === "midnight-forest" ||
      theme === "oxford-blue"
    ) {
      return true;
    }
    if (theme === "custom") {
      const tokens = this.getCustomTokens();
      const bg = tokens["--bg"] || tokens["bg"] || DEFAULT_CUSTOM_TOKENS.bg;
      return isColorDark(bg);
    }
    return false;
  }

  public get isOled(): boolean {
    return (
      this.currentTheme === "oled" || this.currentTheme === "oled-pitch-black"
    );
  }

  public get isHighContrast(): boolean {
    return (
      this.currentTheme === "high-contrast" ||
      this.currentTheme === "monochrome-slate"
    );
  }

  public setTheme(theme: ThemeMode): void {
    if (typeof window === "undefined") return;
    const targetTheme = ALL_THEME_MODES.includes(theme)
      ? theme
      : "oled-pitch-black";
    try {
      localStorage.setItem(THEME_STORAGE_KEY, targetTheme);
    } catch (err) {
      console.warn("Failed to persist theme to localStorage:", err);
    }
    this.applyCurrent();
    this.notifyListeners();
  }

  public toggleTheme(): void {
    let nextTheme: ThemeMode = "ptuk-editorial";
    if (
      this.currentTheme === "light" ||
      this.currentTheme === "ptuk-editorial"
    ) {
      nextTheme = "warm-espresso";
    } else if (
      this.currentTheme === "dark" ||
      this.currentTheme === "warm-espresso"
    ) {
      nextTheme = "oled-pitch-black";
    } else if (
      this.currentTheme === "oled" ||
      this.currentTheme === "oled-pitch-black"
    ) {
      nextTheme = "monochrome-slate";
    } else {
      nextTheme = "ptuk-editorial";
    }

    this.setTheme(nextTheme);
  }

  public followSystem(): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } catch (err) {
      console.warn("Failed to remove theme from localStorage:", err);
    }
    this.applyCurrent();
    this.notifyListeners();
  }

  public getCustomTokens(): Record<string, string> {
    if (typeof window === "undefined") {
      return {};
    }
    try {
      const stored = localStorage.getItem(CUSTOM_TOKENS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === "object") {
          return { ...parsed };
        }
      }
    } catch (err) {
      console.warn("Failed to parse custom theme tokens:", err);
    }
    return {};
  }

  public setCustomToken(key: string, value: string): void {
    if (!key || !value) return;
    const tokens = this.getCustomTokens();
    tokens[key] = value.trim();
    this.setCustomTokens(tokens);
  }

  public setCustomTokens(tokens: Record<string, string>): void {
    const current = this.getCustomTokens();
    const updated: Record<string, string> = { ...current };

    for (const [key, val] of Object.entries(tokens)) {
      if (typeof val === "string" && val.trim().length > 0) {
        const rawKey = key.trim();
        const varKey = rawKey.startsWith("--") ? rawKey : `--${rawKey}`;
        const cleanKey = rawKey.replace(/^--/, "");
        updated[rawKey] = val.trim();
        updated[varKey] = val.trim();
        updated[cleanKey] = val.trim();
      }
    }

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          CUSTOM_TOKENS_STORAGE_KEY,
          JSON.stringify(updated),
        );
      } catch (err) {
        console.warn("Failed to save custom tokens to localStorage:", err);
      }
    }

    this.setTheme("custom");
  }

  public resetToDefault(): void {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(CUSTOM_TOKENS_STORAGE_KEY);
        localStorage.setItem(THEME_STORAGE_KEY, "oled-pitch-black");
      } catch (err) {
        console.warn(
          "Failed to reset custom theme tokens in localStorage:",
          err,
        );
      }
    }
    this.clearCustomTokenStyles();
    this.setTheme("oled-pitch-black");
  }

  public exportThemeJson(): string {
    const tokens =
      this.currentTheme === "custom"
        ? this.getCustomTokens()
        : getTokensForTheme(this.currentTheme);
    const payload = {
      name:
        this.currentTheme === "custom"
          ? "PTUK Custom Palette"
          : `PTUK ${this.currentTheme}`,
      version: "1.0",
      theme: this.currentTheme,
      exportedAt: new Date().toISOString(),
      tokens,
    };
    return JSON.stringify(payload, null, 2);
  }

  public importThemeJson(jsonString: string): boolean {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== "object") return false;
      const tokens = parsed.tokens || parsed;
      if (typeof tokens === "object" && tokens !== null) {
        this.setCustomTokens(tokens);
        this.setTheme("custom");
        return true;
      }
    } catch (err) {
      console.warn("Failed to import theme JSON:", err);
    }
    return false;
  }

  public applyCustomTokens(): void {
    if (typeof document === "undefined") return;
    if (!this.root && document.documentElement) {
      this.root = document.documentElement;
    }
    if (!this.root || !this.root.style) return;

    const tokens = this.getCustomTokens();
    const coreKeys: CustomTokenKey[] = [
      "bg",
      "surface",
      "text",
      "accent",
      "line",
    ];
    const extendedKeys: string[] = [
      "sunken",
      "text-2",
      "text-3",
      "text-on-accent",
      "line-control",
      "accent-hover",
      "accent-soft",
      "warn",
      "warn-soft",
      "danger",
      "danger-soft",
      "c1-bar",
      "c1-bg",
      "c2-bar",
      "c2-bg",
      "c3-bar",
      "c3-bg",
      "c4-bar",
      "c4-bg",
      "c5-bar",
      "c5-bg",
      "c6-bar",
      "c6-bg",
    ];

    for (const key of [...coreKeys, ...extendedKeys]) {
      const val = tokens[key] || tokens[`--${key}`];
      if (val && typeof val === "string") {
        this.root.style.setProperty(`--${key}`, val.trim());
      } else if (!coreKeys.includes(key as CustomTokenKey)) {
        this.root.style.removeProperty(`--${key}`);
      }
    }

    const bg = tokens.bg || tokens["--bg"] || DEFAULT_CUSTOM_TOKENS.bg;
    const accent =
      tokens.accent || tokens["--accent"] || DEFAULT_CUSTOM_TOKENS.accent;
    const isDark = isColorDark(bg);

    // Auto-select highest-contrast foreground for custom accent unless explicitly overridden
    const explicitOnAccent =
      tokens["text-on-accent"] || tokens["--text-on-accent"];
    if (!explicitOnAccent && accent) {
      const whiteContrast = calcContrastRatio("#FFFFFF", accent);
      const darkContrast = calcContrastRatio("#111311", accent);
      this.root.style.setProperty(
        "--text-on-accent",
        whiteContrast >= darkContrast ? "#FFFFFF" : "#111311",
      );
    }

    if (this.root.dataset) {
      this.root.dataset.colorScheme = isDark ? "dark" : "light";
    }
    if (this.root.classList) {
      this.root.classList.toggle("dark", isDark);
    }
  }

  public clearCustomTokenStyles(): void {
    if (typeof document === "undefined" || !this.root || !this.root.style)
      return;

    const allKnownKeys = [
      "bg",
      "surface",
      "text",
      "accent",
      "line",
      "sunken",
      "text-2",
      "text-3",
      "text-on-accent",
      "line-control",
      "accent-hover",
      "accent-soft",
      "warn",
      "warn-soft",
      "danger",
      "danger-soft",
      "c1-bar",
      "c1-bg",
      "c2-bar",
      "c2-bg",
      "c3-bar",
      "c3-bg",
      "c4-bar",
      "c4-bg",
      "c5-bar",
      "c5-bg",
      "c6-bar",
      "c6-bg",
    ];
    for (const key of allKnownKeys) {
      this.root.style.removeProperty(`--${key}`);
    }

    const tokens = this.getCustomTokens();
    for (const key of Object.keys(tokens)) {
      const varName = key.startsWith("--") ? key : `--${key}`;
      this.root.style.removeProperty(varName);
    }
  }

  public applyCurrent(): void {
    if (typeof document === "undefined") return;
    if (!this.root && document.documentElement) {
      this.root = document.documentElement;
    }
    if (!this.root) return;

    const theme = this.currentTheme;

    // 1. Set data-theme attribute
    const effectiveThemeAttr = theme === "oled" ? "oled-black" : theme;
    if (this.root.dataset) {
      this.root.dataset.theme = effectiveThemeAttr;
    }

    // 2. Manage classList for dark, oled-black, and high-contrast
    if (this.root.classList) {
      this.root.classList.toggle("dark", this.isDarkMode);
      this.root.classList.toggle(
        "oled-black",
        theme === "oled" || theme === "oled-pitch-black",
      );
      this.root.classList.toggle(
        "high-contrast",
        theme === "high-contrast" || theme === "monochrome-slate",
      );
    }

    // 3. Custom token injection vs cleanup
    if (theme === "custom") {
      this.applyCustomTokens();
    } else {
      this.clearCustomTokenStyles();
      if (this.root.dataset) {
        delete this.root.dataset.colorScheme;
      }
      if (typeof this.root.removeAttribute === "function") {
        this.root.removeAttribute("data-color-scheme");
      }
    }

    // 4. Update meta theme-color tag
    this.updateMetaThemeColor(theme);
  }

  private updateMetaThemeColor(theme: ThemeMode): void {
    if (typeof document === "undefined") return;
    const metaTheme = document.querySelector?.('meta[name="theme-color"]');
    if (!metaTheme) return;

    let color = "#000000";
    switch (theme) {
      case "oled":
      case "oled-pitch-black":
        color = "#000000";
        break;
      case "high-contrast":
      case "monochrome-slate":
        color = "#0047AB";
        break;
      case "dark":
        color = "#09090B";
        break;
      case "warm-espresso":
        color = "#161816";
        break;
      case "nordic-pine":
        color = "#0F1813";
        break;
      case "oxford-blue":
        color = "#0B132B";
        break;
      case "warm-terracotta":
        color = "#FAF6F0";
        break;
      case "custom": {
        const tokens = this.getCustomTokens();
        color = tokens.bg || tokens["--bg"] || "#000000";
        break;
      }
      case "ptuk-editorial":
        color = "#F8F7F3";
        break;
      case "light":
        color = "#F7F8FA";
        break;
      default:
        color = "#000000";
        break;
    }
    metaTheme.setAttribute("content", color);
  }

  public getToken(variableName: string): string {
    if (typeof window === "undefined" || !this.root) return "";
    if (typeof getComputedStyle === "undefined") return "";
    return getComputedStyle(this.root).getPropertyValue(variableName).trim();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach((listener) => listener());
  }

  public destroy(): void {
    if (
      this.mediaQuery &&
      typeof this.mediaQuery.removeEventListener === "function"
    ) {
      this.mediaQuery.removeEventListener(
        "change",
        this.handleSystemThemeChange,
      );
      this.mediaQuery = null;
    }
    this.listeners = [];
  }
}

export const themeManager = new ThemeManager();
