import assert from "node:assert/strict";
import { test, describe, beforeEach } from "node:test";
import {
  ThemeManager,
  THEME_PRESETS,
  calcRelativeLuminance,
  calcContrastRatio,
  isWcagCompliant,
} from "../src/themeManager";

// Mock localStorage and DOM environment for Node.js test runner
const mockStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, val: string) => {
      store[key] = String(val);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

const mockDocument = {
  documentElement: {
    dataset: {} as Record<string, string>,
    style: {
      _styles: {} as Record<string, string>,
      setProperty(prop: string, val: string) {
        this._styles[prop] = val;
      },
      getPropertyValue(prop: string) {
        return this._styles[prop] || "";
      },
      removeProperty(prop: string) {
        delete this._styles[prop];
      },
    },
    classList: {
      _classes: new Set<string>(),
      add(c: string) {
        this._classes.add(c);
      },
      remove(c: string) {
        this._classes.delete(c);
      },
      toggle(c: string, force?: boolean) {
        if (force === true) {
          this._classes.add(c);
        } else if (force === false) {
          this._classes.delete(c);
        } else if (this._classes.has(c)) {
          this._classes.delete(c);
        } else {
          this._classes.add(c);
        }
      },
      contains(c: string) {
        return this._classes.has(c);
      },
    },
    removeAttribute(attr: string) {
      if (attr === "data-color-scheme") {
        delete this.dataset.colorScheme;
      }
    },
  },
  querySelector: (_sel: string) => ({
    setAttribute: (_attr: string, _val: string) => {},
  }),
};

const g = globalThis as unknown as Record<string, unknown>;
g.window = {
  localStorage: mockStorage,
  matchMedia: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
};
g.localStorage = mockStorage;
g.document = mockDocument;

describe("Theme Studio & ThemeManager Engine Verification (Milestone 2)", () => {
  let themeMgr: ThemeManager;

  beforeEach(() => {
    mockStorage.clear();
    mockDocument.documentElement.dataset = {};
    mockDocument.documentElement.style._styles = {};
    mockDocument.documentElement.classList._classes.clear();
    themeMgr = new ThemeManager(
      mockDocument.documentElement as unknown as HTMLElement,
    );
    themeMgr.initialize();
  });

  // 1. Preset switching across all 7 presets
  describe("1. Preset Switching Across All 7 Curated Presets", () => {
    test("declares all 7 curated presets in THEME_PRESETS array", () => {
      assert.equal(
        THEME_PRESETS.length,
        7,
        "Must declare exactly 7 curated presets",
      );
      const ids = THEME_PRESETS.map((p) => p.id);
      assert.deepEqual(ids, [
        "ptuk-editorial",
        "warm-espresso",
        "monochrome-slate",
        "nordic-pine",
        "oxford-blue",
        "warm-terracotta",
        "oled-pitch-black",
      ]);
    });

    test("switches between all 7 presets updating currentTheme, dataset, and classList", () => {
      for (const preset of THEME_PRESETS) {
        themeMgr.setTheme(preset.id);
        assert.equal(
          themeMgr.getTheme(),
          preset.id,
          `ThemeManager.getTheme() must return ${preset.id}`,
        );
        assert.equal(
          themeMgr.currentTheme,
          preset.id,
          `ThemeManager.currentTheme must return ${preset.id}`,
        );
        assert.equal(
          mockDocument.documentElement.dataset.theme,
          preset.id,
          `document.dataset.theme must be ${preset.id}`,
        );
        assert.equal(
          mockStorage.getItem("theme"),
          preset.id,
          `localStorage theme must be ${preset.id}`,
        );

        if (preset.colorScheme === "dark") {
          assert.equal(
            themeMgr.isDarkMode,
            true,
            `${preset.id} must report isDarkMode === true`,
          );
          assert.equal(
            mockDocument.documentElement.classList.contains("dark"),
            true,
          );
        } else {
          assert.equal(
            themeMgr.isDarkMode,
            false,
            `${preset.id} must report isDarkMode === false`,
          );
          assert.equal(
            mockDocument.documentElement.classList.contains("dark"),
            false,
          );
        }

        if (preset.id === "oled-pitch-black") {
          assert.equal(themeMgr.isOled, true);
          assert.equal(
            mockDocument.documentElement.classList.contains("oled-black"),
            true,
          );
        } else {
          assert.equal(themeMgr.isOled, false);
          assert.equal(
            mockDocument.documentElement.classList.contains("oled-black"),
            false,
          );
        }

        if (preset.id === "monochrome-slate") {
          assert.equal(themeMgr.isHighContrast, true);
          assert.equal(
            mockDocument.documentElement.classList.contains("high-contrast"),
            true,
          );
        } else {
          assert.equal(themeMgr.isHighContrast, false);
          assert.equal(
            mockDocument.documentElement.classList.contains("high-contrast"),
            false,
          );
        }
      }
    });

    test("backward compatibility: legacy theme names map accurately", () => {
      themeMgr.setTheme("light");
      assert.equal(themeMgr.isDarkMode, false);
      assert.equal(mockDocument.documentElement.dataset.theme, "light");

      themeMgr.setTheme("dark");
      assert.equal(themeMgr.isDarkMode, true);
      assert.equal(mockDocument.documentElement.dataset.theme, "dark");

      themeMgr.setTheme("oled");
      assert.equal(themeMgr.isOled, true);
      assert.equal(mockDocument.documentElement.dataset.theme, "oled-black");

      themeMgr.setTheme("high-contrast");
      assert.equal(themeMgr.isHighContrast, true);
      assert.equal(mockDocument.documentElement.dataset.theme, "high-contrast");
    });

    test("notifies subscribers whenever theme changes", () => {
      let callCount = 0;
      const unsubscribe = themeMgr.subscribe(() => {
        callCount++;
      });

      themeMgr.setTheme("warm-espresso");
      themeMgr.setTheme("oxford-blue");
      assert.equal(callCount, 2);

      unsubscribe();
      themeMgr.setTheme("nordic-pine");
      assert.equal(
        callCount,
        2,
        "Listener must not be called after unsubscribe",
      );
    });
  });

  // 2. Setting custom tokens and live DOM updates
  describe("2. Custom Token Setting & Live DOM Style Variable Updates", () => {
    test("injects custom CSS variables into DOM style and switches to custom mode", () => {
      const customTokens = {
        bg: "#181E24",
        surface: "#222B35",
        text: "#E2E8F0",
        accent: "#38BDF8",
        line: "#334155",
      };

      themeMgr.setCustomTokens(customTokens);

      assert.equal(themeMgr.currentTheme, "custom");
      assert.equal(mockDocument.documentElement.dataset.theme, "custom");

      const style = mockDocument.documentElement.style;
      assert.equal(style.getPropertyValue("--bg"), "#181E24");
      assert.equal(style.getPropertyValue("--surface"), "#222B35");
      assert.equal(style.getPropertyValue("--text"), "#E2E8F0");
      assert.equal(style.getPropertyValue("--accent"), "#38BDF8");
      assert.equal(style.getPropertyValue("--line"), "#334155");
    });

    test("supports tokens provided with -- prefixes", () => {
      themeMgr.setCustomTokens({
        "--bg": "#FAF8F5",
        "--surface": "#FFFFFF",
        "--text": "#111827",
        "--accent": "#059669",
        "--line": "#E5E7EB",
      });

      const style = mockDocument.documentElement.style;
      assert.equal(style.getPropertyValue("--bg"), "#FAF8F5");
      assert.equal(style.getPropertyValue("--accent"), "#059669");
      assert.equal(mockDocument.documentElement.dataset.colorScheme, "light");
      assert.equal(
        mockDocument.documentElement.classList.contains("dark"),
        false,
      );
    });

    test("automatically detects dark vs light background in custom mode", () => {
      // Dark custom background
      themeMgr.setCustomTokens({
        bg: "#0A0D14",
        surface: "#121722",
        text: "#FFFFFF",
        accent: "#818CF8",
        line: "#1E293B",
      });

      assert.equal(mockDocument.documentElement.dataset.colorScheme, "dark");
      assert.equal(
        mockDocument.documentElement.classList.contains("dark"),
        true,
      );
      assert.equal(themeMgr.isDarkMode, true);

      // Light custom background
      themeMgr.setCustomTokens({
        bg: "#F9FAF7",
        surface: "#FFFFFF",
        text: "#1E2922",
        accent: "#15803D",
        line: "#E2E8F0",
      });

      assert.equal(mockDocument.documentElement.dataset.colorScheme, "light");
      assert.equal(
        mockDocument.documentElement.classList.contains("dark"),
        false,
      );
      assert.equal(themeMgr.isDarkMode, false);
    });
  });

  // 3. LocalStorage persistence
  describe("3. LocalStorage Persistence", () => {
    test("persists custom tokens under ptuk_custom_theme_tokens and theme as custom", () => {
      const customTokens = {
        bg: "#121212",
        surface: "#1E1E1E",
        text: "#F5F5F5",
        accent: "#3B82F6",
        line: "#2E2E2E",
      };

      themeMgr.setCustomTokens(customTokens);

      assert.equal(mockStorage.getItem("theme"), "custom");
      const storedJson = mockStorage.getItem("ptuk_custom_theme_tokens");
      assert.ok(
        storedJson,
        "ptuk_custom_theme_tokens must exist in localStorage",
      );

      const parsed = JSON.parse(storedJson ?? "{}");
      assert.equal(parsed.bg || parsed["--bg"], "#121212");
      assert.equal(parsed.accent || parsed["--accent"], "#3B82F6");
    });

    test("re-hydrates custom theme and tokens on initialization", () => {
      mockStorage.setItem("theme", "custom");
      mockStorage.setItem(
        "ptuk_custom_theme_tokens",
        JSON.stringify({
          "--bg": "#0D1117",
          "--surface": "#161B22",
          "--text": "#C9D1D9",
          "--accent": "#58A6FF",
          "--line": "#30363D",
        }),
      );

      const freshMgr = new ThemeManager(
        mockDocument.documentElement as unknown as HTMLElement,
      );
      freshMgr.initialize();

      assert.equal(freshMgr.currentTheme, "custom");
      assert.equal(mockDocument.documentElement.dataset.theme, "custom");
      assert.equal(
        mockDocument.documentElement.style.getPropertyValue("--bg"),
        "#0D1117",
      );
      assert.equal(freshMgr.getCustomTokens()["--bg"], "#0D1117");
    });
  });

  // 4. Reset functionality
  describe("4. Reset Functionality", () => {
    test("initializes to oled-pitch-black by default when no theme is stored", () => {
      assert.equal(themeMgr.currentTheme, "oled-pitch-black");
      assert.equal(themeMgr.isDarkMode, true);
      assert.equal(themeMgr.isOled, true);
      assert.equal(
        mockDocument.documentElement.dataset.theme,
        "oled-pitch-black",
      );
      assert.equal(
        mockDocument.documentElement.classList.contains("dark"),
        true,
      );
      assert.equal(
        mockDocument.documentElement.classList.contains("oled-black"),
        true,
      );
    });

    test("resetToDefault() restores oled-pitch-black, clears custom overrides and storage", () => {
      themeMgr.setCustomTokens({
        bg: "#1A1A1A",
        surface: "#262626",
        text: "#FAFAFA",
        accent: "#F59E0B",
        line: "#404040",
      });

      assert.equal(themeMgr.currentTheme, "custom");
      assert.ok(mockStorage.getItem("ptuk_custom_theme_tokens"));

      themeMgr.resetToDefault();

      assert.equal(themeMgr.currentTheme, "oled-pitch-black");
      assert.equal(
        mockDocument.documentElement.dataset.theme,
        "oled-pitch-black",
      );
      assert.equal(
        mockStorage.getItem("ptuk_custom_theme_tokens"),
        null,
        "Custom tokens must be removed from localStorage",
      );
      assert.equal(mockStorage.getItem("theme"), "oled-pitch-black");

      // Verify DOM style property overrides are cleared
      const style = mockDocument.documentElement.style;
      assert.equal(style.getPropertyValue("--bg"), "");
      assert.equal(style.getPropertyValue("--surface"), "");
      assert.equal(style.getPropertyValue("--text"), "");
      assert.equal(style.getPropertyValue("--accent"), "");
      assert.equal(style.getPropertyValue("--line"), "");

      assert.equal(
        mockDocument.documentElement.classList.contains("dark"),
        true,
      );
      assert.equal(
        mockDocument.documentElement.classList.contains("oled-black"),
        true,
      );
      assert.deepEqual(themeMgr.getCustomTokens(), {});
    });
  });

  // 5. JSON export functionality
  describe("5. JSON Export Functionality & Parsing", () => {
    test("exports valid JSON for custom theme with all active color tokens", () => {
      themeMgr.setCustomTokens({
        bg: "#0F172A",
        surface: "#1E293B",
        text: "#F8FAFC",
        accent: "#38BDF8",
        line: "#334155",
      });

      const jsonStr = themeMgr.exportThemeJson();
      assert.ok(typeof jsonStr === "string" && jsonStr.length > 0);

      const parsed = JSON.parse(jsonStr);
      assert.equal(parsed.theme, "custom");
      assert.ok(parsed.tokens, "Exported JSON must contain tokens object");
      assert.equal(parsed.tokens["--bg"] || parsed.tokens["bg"], "#0F172A");
      assert.equal(
        parsed.tokens["--accent"] || parsed.tokens["accent"],
        "#38BDF8",
      );
    });

    test("exports valid JSON for preset themes", () => {
      themeMgr.setTheme("warm-terracotta");
      const jsonStr = themeMgr.exportThemeJson();
      const parsed = JSON.parse(jsonStr);

      assert.equal(parsed.theme, "warm-terracotta");
      assert.ok(parsed.tokens);
      assert.equal(parsed.tokens["--bg"] || parsed.tokens["bg"], "#FAF6F0");
      assert.equal(
        parsed.tokens["--accent"] || parsed.tokens["accent"],
        "#8C4A2F",
      );
    });
  });

  // 6. Contrast calculation utility
  describe("6. WCAG 2.1 Contrast Calculation Utility", () => {
    test("calculates relative luminance according to WCAG 2.1 sRGB formula", () => {
      assert.equal(calcRelativeLuminance("#000000"), 0);
      assert.equal(calcRelativeLuminance("#FFFFFF"), 1);

      const midGrey = calcRelativeLuminance("#808080");
      assert.ok(
        midGrey >= 0.21 && midGrey <= 0.22,
        `Mid grey luminance was ${midGrey}`,
      );
    });

    test("calculates exact contrast ratios and enforces symmetry", () => {
      const whiteBlack = calcContrastRatio("#FFFFFF", "#000000");
      const blackWhite = calcContrastRatio("#000000", "#FFFFFF");
      assert.equal(whiteBlack, 21);
      assert.equal(blackWhite, 21);

      // PTUK Editorial text on paper
      const ptukRatio = calcContrastRatio("#191C1A", "#F8F7F3");
      assert.ok(ptukRatio >= 14.0, `PTUK ratio was ${ptukRatio}`);

      // Failing contrast (slate-400 on white fails WCAG AA)
      const failingRatio = calcContrastRatio("#94A3B8", "#FFFFFF");
      assert.ok(failingRatio < 4.5, `Failing ratio was ${failingRatio}`);
      assert.equal(Math.round(failingRatio * 100) / 100, 2.56);
    });

    test("isWcagCompliant verifies AA (4.5:1) and AAA (7:1) thresholds", () => {
      assert.equal(isWcagCompliant("#191C1A", "#F8F7F3", "AAA"), true);
      assert.equal(isWcagCompliant("#0047AB", "#FFFFFF", "AAA"), true);
      assert.equal(isWcagCompliant("#94A3B8", "#FFFFFF", "AA"), false);
      assert.equal(isWcagCompliant("#94A3B8", "#FFFFFF", "AAA"), false);
    });

    test("handles edge cases: 3-character hex, missing hash, lowercase/uppercase", () => {
      assert.equal(calcContrastRatio("#fff", "#000"), 21);
      assert.equal(calcContrastRatio("ffffff", "000000"), 21);
      assert.equal(calcContrastRatio("#FFFFFF", "#ffffff"), 1);
    });
  });
});
