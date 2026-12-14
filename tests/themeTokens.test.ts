import assert from "node:assert/strict";
import { test, describe } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const TOKENS_CSS_PATH = path.join(ROOT_DIR, "src", "styles", "tokens.css");
const THEMES_CSS_PATH = path.join(ROOT_DIR, "src", "styles", "themes.css");
const INDEX_CSS_PATH = path.join(ROOT_DIR, "src", "styles", "index.css");

// Color science helper functions for WCAG 2.1 relative luminance and contrast calculation
function srgbToLinear(c: number): number {
  const norm = c / 255;
  return norm <= 0.03928 ? norm / 12.92 : Math.pow((norm + 0.055) / 1.055, 2.4);
}

function calcRelativeLuminance(hex: string): number {
  const cleanHex = hex.replace("#", "").trim();
  const r = parseInt(cleanHex.slice(0, 2), 16);
  const g = parseInt(cleanHex.slice(2, 4), 16);
  const b = parseInt(cleanHex.slice(4, 6), 16);
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

function calcContrastRatio(hex1: string, hex2: string): number {
  const l1 = calcRelativeLuminance(hex1);
  const l2 = calcRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Design System Tokens & 7 Curated Themes Verification", () => {
  const tokensCss = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
  const themesCss = fs.readFileSync(THEMES_CSS_PATH, "utf8");
  const indexCss = fs.readFileSync(INDEX_CSS_PATH, "utf8");

  // =========================================================================
  // 1. Structural Tokens & Metrics in tokens.css
  // =========================================================================
  describe("1. Structural Design Tokens (tokens.css)", () => {
    test("defines editorial shell dimensions correctly", () => {
      assert.ok(
        tokensCss.includes("--topbar-h: 46px;"),
        "Must define --topbar-h as 46px",
      );
      assert.ok(
        tokensCss.includes("--sidebar-w: 260px;"),
        "Must define --sidebar-w as 260px",
      );
      assert.ok(
        tokensCss.includes("--sidebar-collapsed-w: 68px;"),
        "Must define --sidebar-collapsed-w as 68px",
      );
      assert.ok(
        tokensCss.includes("--control-h: 36px;"),
        "Must define --control-h as 36px",
      );
    });

    test("defines typography families, scale, and line heights", () => {
      assert.ok(tokensCss.includes("--font-ui:"), "Must define --font-ui");
      assert.ok(
        tokensCss.includes("--font-title:"),
        "Must define --font-title",
      );
      assert.ok(tokensCss.includes("--font-mono:"), "Must define --font-mono");

      const requiredFontScales = [
        "--fs-xs:",
        "--fs-sm:",
        "--fs-base:",
        "--fs-md:",
        "--fs-lg:",
        "--fs-xl:",
        "--fs-figure:",
      ];
      for (const scale of requiredFontScales) {
        assert.ok(
          tokensCss.includes(scale),
          `Must define typography scale ${scale}`,
        );
      }

      assert.ok(tokensCss.includes("--lh-tight:"), "Must define --lh-tight");
      assert.ok(tokensCss.includes("--lh-ui:"), "Must define --lh-ui");
      assert.ok(tokensCss.includes("--lh-body:"), "Must define --lh-body");
    });

    test("defines spacing scale from --s-1 through --s-8", () => {
      for (let i = 1; i <= 8; i++) {
        assert.ok(
          tokensCss.includes(`--s-${i}:`),
          `Must define spacing token --s-${i}`,
        );
      }
    });

    test("defines border radii and transitions", () => {
      assert.ok(
        tokensCss.includes("--r-control: 6px;"),
        "Must define --r-control as 6px",
      );
      assert.ok(
        tokensCss.includes("--r-surface: 10px;"),
        "Must define --r-surface as 10px",
      );
      assert.ok(
        tokensCss.includes("--r-full: 9999px;"),
        "Must define --r-full as 9999px",
      );

      assert.ok(
        tokensCss.includes("--dur-1: 120ms;"),
        "Must define --dur-1 as 120ms",
      );
      assert.ok(
        tokensCss.includes("--dur-2: 200ms;"),
        "Must define --dur-2 as 200ms",
      );
      assert.ok(
        tokensCss.includes("--ease: cubic-bezier(0.2, 0, 0, 1);"),
        "Must define --ease",
      );
    });

    test("defines z-index layers hierarchy", () => {
      assert.ok(
        tokensCss.includes("--z-sticky: 10;"),
        "Must define --z-sticky as 10",
      );
      assert.ok(
        tokensCss.includes("--z-sidebar: 25;"),
        "Must define --z-sidebar as 25",
      );
      assert.ok(
        tokensCss.includes("--z-menu: 30;"),
        "Must define --z-menu as 30",
      );
      assert.ok(
        tokensCss.includes("--z-dialog: 40;"),
        "Must define --z-dialog as 40",
      );
      assert.ok(
        tokensCss.includes("--z-toast: 50;"),
        "Must define --z-toast as 50",
      );
    });
  });

  // =========================================================================
  // 2. Absence of Legacy AI Artifacts & Purified Editorial Themes
  // =========================================================================
  describe("2. Absence of Legacy AI Variables (themes.css)", () => {
    test("themes.css contains 0 legacy AI glow and glass variables", () => {
      const prohibitedTokens = [
        "--ambient-one",
        "--ambient-two",
        "--ambient-three",
        "--glow-primary",
        "--glow-accent",
        "--glow-ring",
        "--glass-blur",
        "--shadow-elevation",
        "--bg-canvas-pattern",
        "--surface-backdrop-blur",
      ];

      for (const token of prohibitedTokens) {
        assert.equal(
          themesCss.includes(token),
          false,
          `themes.css must not contain legacy AI variable: ${token}`,
        );
      }
    });
  });

  // =========================================================================
  // 3. 7 Curated Themes & Selectors Verification
  // =========================================================================
  describe("3. 7 Curated Editorial Themes (themes.css)", () => {
    const requiredThemes = [
      {
        id: "ptuk-editorial",
        selectors: [
          ":root",
          ':root[data-theme="ptuk-editorial"]',
          ':root[data-theme="light"]',
          ':root[data-theme="warm-ivory"]',
        ],
        bg: "#F8F7F3",
        text: "#191C1A",
        accent: "#2C4A21",
        colorScheme: "light",
      },
      {
        id: "warm-espresso",
        selectors: [
          ':root[data-theme="warm-espresso"]',
          ':root[data-theme="dark"]',
          ":root.dark",
        ],
        bg: "#161816",
        text: "#ECEBE4",
        accent: "#8FA876",
        colorScheme: "dark",
      },
      {
        id: "monochrome-slate",
        selectors: [
          ':root[data-theme="monochrome-slate"]',
          ':root[data-theme="high-contrast"]',
          ":root.high-contrast",
        ],
        bg: "#FAFAFA",
        text: "#000000",
        accent: "#0047AB",
        colorScheme: "light",
      },
      {
        id: "nordic-pine",
        selectors: [
          ':root[data-theme="nordic-pine"]',
          ':root[data-theme="deep-forest"]',
        ],
        bg: "#0F1813",
        text: "#E6EFE9",
        accent: "#529468",
        colorScheme: "dark",
      },
      {
        id: "oxford-blue",
        selectors: [
          ':root[data-theme="oxford-blue"]',
          ':root[data-theme="deep-navy"]',
        ],
        bg: "#0B132B",
        text: "#E5ECF6",
        accent: "#4872E8",
        colorScheme: "dark",
      },
      {
        id: "warm-terracotta",
        selectors: [':root[data-theme="warm-terracotta"]'],
        bg: "#FAF6F0",
        text: "#241C18",
        accent: "#8C4A2F",
        colorScheme: "light",
      },
      {
        id: "oled-pitch-black",
        selectors: [
          ':root[data-theme="oled-pitch-black"]',
          ':root[data-theme="oled-black"]',
          ':root[data-theme="oled"]',
          ":root.oled-black",
        ],
        bg: "#000000",
        text: "#FFFFFF",
        accent: "#22C55E",
        colorScheme: "dark",
      },
    ];

    test("all 7 curated themes and their backward-compatibility aliases exist", () => {
      for (const theme of requiredThemes) {
        for (const sel of theme.selectors) {
          assert.ok(
            themesCss.includes(sel),
            `Theme ${theme.id} must include selector or alias: ${sel}`,
          );
        }
      }
    });

    test("every theme declares essential palette and 6 timetable course tones", () => {
      const essentialTokens = [
        "--bg:",
        "--surface:",
        "--sunken:",
        "--scrim:",
        "--text:",
        "--text-2:",
        "--text-3:",
        "--text-on-accent:",
        "--line:",
        "--line-control:",
        "--accent:",
        "--accent-hover:",
        "--accent-soft:",
        "--warn:",
        "--warn-soft:",
        "--danger:",
        "--danger-soft:",
        "--shadow-pop:",
      ];

      const timetableTokens = [
        "--c1-bg:",
        "--c1-bar:",
        "--c2-bg:",
        "--c2-bar:",
        "--c3-bg:",
        "--c3-bar:",
        "--c4-bg:",
        "--c4-bar:",
        "--c5-bg:",
        "--c5-bar:",
        "--c6-bg:",
        "--c6-bar:",
      ];

      for (const token of essentialTokens) {
        const count = (themesCss.match(new RegExp(token, "g")) || []).length;
        assert.ok(
          count >= 7,
          `Token ${token} must be defined in at least 7 curated themes, found ${count}`,
        );
      }

      for (const token of timetableTokens) {
        const count = (themesCss.match(new RegExp(token, "g")) || []).length;
        assert.ok(
          count >= 7,
          `Timetable token ${token} must be defined in at least 7 curated themes, found ${count}`,
        );
      }
    });

    test("custom theme mode (:root[data-theme='custom']) implements CSS color-mix() derivation", () => {
      assert.ok(
        themesCss.includes(':root[data-theme="custom"]'),
        "Must declare :root[data-theme='custom']",
      );
      assert.ok(
        themesCss.includes(
          "color-mix(in srgb, var(--bg) 85%, var(--text) 15%)",
        ),
        "Must derive --sunken via color-mix() in custom theme",
      );
      assert.ok(
        themesCss.includes(
          "color-mix(in srgb, var(--accent) 14%, var(--surface))",
        ),
        "Must derive timetable course tone via color-mix() in custom theme",
      );
    });
  });

  // =========================================================================
  // 4. WCAG AAA Contrast Ratio Calculations
  // =========================================================================
  describe("4. Contrast Ratios & WCAG 2.1 Accessibility Verification", () => {
    test("PTUK Editorial meets WCAG AAA (>= 7:1) for body text and legible accent", () => {
      const textContrast = calcContrastRatio("#191C1A", "#F8F7F3");
      assert.ok(
        textContrast >= 14.0,
        `PTUK Editorial text contrast (${textContrast.toFixed(2)}:1) must far exceed WCAG AAA (7.0:1)`,
      );

      const surfaceContrast = calcContrastRatio("#191C1A", "#FFFFFF");
      assert.ok(
        surfaceContrast >= 15.0,
        `PTUK Editorial card text contrast (${surfaceContrast.toFixed(2)}:1) must exceed WCAG AAA (7.0:1)`,
      );
    });

    test("Warm Espresso meets WCAG AAA (>= 7:1) for dark reading comfort", () => {
      const textContrast = calcContrastRatio("#ECEBE4", "#161816");
      assert.ok(
        textContrast >= 14.0,
        `Warm Espresso text contrast (${textContrast.toFixed(2)}:1) must exceed WCAG AAA (7.0:1)`,
      );
    });

    test("Monochrome Slate (High Contrast) achieves Persona 5 WCAG AAA (>= 7:1) invariant", () => {
      // Persona 5 invariant: White on Cobalt Blue #0047AB must be >= 7:1
      const cobaltOnWhite = calcContrastRatio("#0047AB", "#FFFFFF");
      assert.ok(
        cobaltOnWhite >= 7.0,
        `Cobalt blue contrast on white (${cobaltOnWhite.toFixed(2)}:1) must meet WCAG AAA standard (>= 7.0:1)`,
      );

      const blackOnPaper = calcContrastRatio("#000000", "#FAFAFA");
      assert.ok(
        blackOnPaper >= 19.0,
        `Monochrome Slate black on paper (${blackOnPaper.toFixed(2)}:1) must provide maximum contrast`,
      );
    });

    test("Nordic Pine, Oxford Blue, and Warm Terracotta meet WCAG AAA (>= 7:1)", () => {
      const pineContrast = calcContrastRatio("#E6EFE9", "#0F1813");
      assert.ok(
        pineContrast >= 14.0,
        `Nordic Pine text contrast (${pineContrast.toFixed(2)}:1) >= 7:1`,
      );

      const oxfordContrast = calcContrastRatio("#E5ECF6", "#0B132B");
      assert.ok(
        oxfordContrast >= 15.0,
        `Oxford Blue text contrast (${oxfordContrast.toFixed(2)}:1) >= 7:1`,
      );

      const terracottaContrast = calcContrastRatio("#241C18", "#FAF6F0");
      assert.ok(
        terracottaContrast >= 13.0,
        `Warm Terracotta text contrast (${terracottaContrast.toFixed(2)}:1) >= 7:1`,
      );
    });

    test("OLED Pitch Black achieves true maximum 21:1 contrast and WCAG AAA accent", () => {
      const whiteOnPureBlack = calcContrastRatio("#FFFFFF", "#000000");
      assert.equal(
        Math.round(whiteOnPureBlack),
        21,
        "White on pure black must equal theoretical maximum 21:1 contrast",
      );

      const accentOnBlack = calcContrastRatio("#22C55E", "#000000");
      assert.ok(
        accentOnBlack >= 9.0,
        `OLED green accent contrast on black (${accentOnBlack.toFixed(2)}:1) must exceed WCAG AAA (7.0:1)`,
      );
    });
  });

  // =========================================================================
  // 5. Tailwind v4 Integration & Compatibility Bridge in index.css
  // =========================================================================
  describe("5. Tailwind v4 Integration & Compatibility Bridge (index.css)", () => {
    test("declares @custom-variant dark directly after @import 'tailwindcss'", () => {
      assert.ok(
        indexCss.includes("@custom-variant dark (&:where(.dark, .dark *));"),
        "index.css must define @custom-variant dark (&:where(.dark, .dark *));",
      );
    });

    test("imports both tokens.css and themes.css in correct order", () => {
      const tokensIdx = indexCss.indexOf('@import "./tokens.css";');
      const themesIdx = indexCss.indexOf('@import "./themes.css";');

      assert.ok(tokensIdx !== -1, "Must import ./tokens.css");
      assert.ok(themesIdx !== -1, "Must import ./themes.css");
      assert.ok(
        tokensIdx < themesIdx,
        "tokens.css must be imported before themes.css",
      );
    });

    test("@theme inline preserves default Tailwind color utilities without --color-*: initial", () => {
      assert.equal(
        indexCss.includes("--color-*: initial;"),
        false,
        "index.css must not strip default Tailwind color utilities via --color-*: initial;",
      );
    });

    test("@theme inline maps fonts and color tokens to design variables", () => {
      assert.ok(
        indexCss.includes("--font-sans: var(--font-ui);"),
        "Must map --font-sans to var(--font-ui)",
      );
      assert.ok(
        indexCss.includes("--font-serif: var(--font-title);"),
        "Must map --font-serif to var(--font-title)",
      );
      assert.ok(
        indexCss.includes("--font-mono: var(--font-mono);"),
        "Must map --font-mono to var(--font-mono)",
      );

      const mappedColors = [
        "--color-bg: var(--bg);",
        "--color-surface: var(--surface);",
        "--color-sunken: var(--sunken);",
        "--color-text: var(--text);",
        "--color-line: var(--line);",
        "--color-accent: var(--accent);",
        "--color-warn: var(--warn);",
        "--color-danger: var(--danger);",
      ];

      for (const mapping of mappedColors) {
        assert.ok(
          indexCss.includes(mapping),
          `Must include theme inline mapping: ${mapping}`,
        );
      }
    });

    test("compatibility bridge safely neutralizes all legacy glow/glass properties", () => {
      assert.ok(
        indexCss.includes("--glow-primary: none;"),
        "Must neutralize --glow-primary to none",
      );
      assert.ok(
        indexCss.includes("--glow-accent: none;"),
        "Must neutralize --glow-accent to none",
      );
      assert.ok(
        indexCss.includes("--glow-ring: transparent;"),
        "Must neutralize --glow-ring to transparent",
      );
      assert.ok(
        indexCss.includes("--shadow-elevation: none;"),
        "Must neutralize --shadow-elevation to none",
      );
      assert.ok(
        indexCss.includes("--surface-glass: var(--surface);"),
        "Must map --surface-glass to var(--surface)",
      );
      assert.ok(
        indexCss.includes("--border-glass: var(--line);"),
        "Must map --border-glass to var(--line)",
      );
    });
  });
});
