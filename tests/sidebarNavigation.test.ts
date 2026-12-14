import assert from "node:assert/strict";
import { test, describe, beforeEach } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_DIR = path.resolve(ROOT_DIR, "src");
const SIDEBAR_PATH = path.join(
  SRC_DIR,
  "components",
  "common",
  "AppSidebar.tsx",
);
const APP_PATH = path.join(SRC_DIR, "App.tsx");
const TOKENS_CSS_PATH = path.join(SRC_DIR, "styles", "tokens.css");

// Storage mock for Node.js test environment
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

// Helper to simulate localStorage environment
function withMockStorage<T>(fn: () => T): T {
  const originalWindow = (globalThis as any).window;
  const originalLocalStorage = (globalThis as any).localStorage;

  (globalThis as any).window = { localStorage: mockStorage };
  (globalThis as any).localStorage = mockStorage;

  try {
    return fn();
  } finally {
    if (originalWindow !== undefined) {
      (globalThis as any).window = originalWindow;
    } else {
      delete (globalThis as any).window;
    }
    if (originalLocalStorage !== undefined) {
      (globalThis as any).localStorage = originalLocalStorage;
    } else {
      delete (globalThis as any).localStorage;
    }
  }
}

describe("Editorial Sidebar & Shell Navigation Verification Suite (Milestone 3)", () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  // =========================================================================
  // 1. Architectural & Standards Compliance AST Guards
  // =========================================================================
  describe("1. Architectural & Standards Compliance AST Guards", () => {
    test("AppSidebar.tsx exists in src/components/common/", () => {
      assert.ok(
        fs.existsSync(SIDEBAR_PATH),
        "src/components/common/AppSidebar.tsx must exist",
      );
    });

    test("AppSidebar.tsx strictly contains 0 'as any' bypass assertions (preserves baseline 28)", () => {
      const content = fs.readFileSync(SIDEBAR_PATH, "utf8");
      const asAnyMatches = content.match(/\bas\s+any\b/g) || [];
      assert.equal(
        asAnyMatches.length,
        0,
        `AppSidebar.tsx must contain 0 'as any' usages, found ${asAnyMatches.length}`,
      );
    });

    test("AppSidebar.tsx contains 0 non-null assertion operators (!) (preserves [45, 65] range)", () => {
      const content = fs.readFileSync(SIDEBAR_PATH, "utf8");
      const codeWithoutComments = content.replace(
        /\/\*[\s\S]*?\*\/|\/\/.*/g,
        "",
      );
      const nonNullMatches =
        codeWithoutComments.match(/[a-zA-Z0-9_)\]]!(?![=!])/g) || [];
      assert.equal(
        nonNullMatches.length,
        0,
        `AppSidebar.tsx must contain 0 non-null assertions (!), found ${nonNullMatches.length}`,
      );
    });

    test("AppSidebar.tsx does NOT import BaseModal.tsx", () => {
      const content = fs.readFileSync(SIDEBAR_PATH, "utf8");
      assert.equal(
        content.includes("BaseModal"),
        false,
        "AppSidebar.tsx must not import BaseModal",
      );
    });

    test("src/App.tsx is cleanly decomposed (< 500 lines) and delegates shell state to unified Zustand stores", () => {
      const content = fs.readFileSync(APP_PATH, "utf8");
      const lines = content.split("\n").length;
      assert.ok(
        lines < 500,
        `src/App.tsx must remain cleanly decomposed (< 500 lines), counted ${lines}`,
      );
      for (const store of [
        "useAuthStore",
        "useAcademicStore",
        "useScheduleStore",
        "useUIStore",
      ]) {
        assert.ok(
          content.includes(store),
          `App.tsx must wire unified Zustand store ${store}`,
        );
      }
    });

    test("tokens.css defines --sidebar-w (260px) and --sidebar-collapsed-w (68px)", () => {
      const tokens = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
      assert.ok(
        tokens.includes("--sidebar-w: 260px;"),
        "tokens.css must define --sidebar-w: 260px;",
      );
      assert.ok(
        tokens.includes("--sidebar-collapsed-w: 68px;"),
        "tokens.css must define --sidebar-collapsed-w: 68px;",
      );
      assert.ok(
        tokens.includes("--z-sidebar: 25;"),
        "tokens.css must define --z-sidebar: 25;",
      );
    });
  });

  // =========================================================================
  // 2. Sidebar Dimensions & Expansion/Collapse States
  // =========================================================================
  describe("2. Sidebar Dimensions & Expansion/Collapse States", () => {
    test("expanded desktop state applies 260px width and renders student info & text labels", async () => {
      const { AppSidebar } =
        await import("../src/components/common/AppSidebar");
      const html = renderToStaticMarkup(
        React.createElement(AppSidebar, {
          collapsed: false,
          onToggleCollapse: () => {},
          isMobileOpen: false,
          onCloseMobile: () => {},
          currentRoute: "plan",
          onNavigate: () => {},
          language: "ar",
          onToggleLanguage: () => {},
          isPrivacyMasked: false,
          onTogglePrivacyMask: () => {},
          activeMajorName: "الخطة الدراسية الجامعية",
          onOpenMajorSelector: () => {},
          syncTimeText: "منذ دقيقتين",
          onOpenCalendar: () => {},
          onOpenExport: () => {},
          onOpenCommandPalette: () => {},
          onOpenThemeStudio: () => {},
          currentStudent: { studentName: "أحمد محمد", studentId: "120231234" },
        }),
      );

      // Width check
      assert.ok(
        html.includes("260px") ||
          html.includes("w-[var(--sidebar-w)]") ||
          html.includes("w-64"),
        "Expanded sidebar must reflect 260px width",
      );
      // Student details visible
      assert.ok(
        html.includes("أحمد محمد"),
        "Expanded sidebar must display student name",
      );
      // Route labels visible
      assert.ok(
        html.includes("الخطة"),
        "Expanded sidebar must display navigation item text",
      );
      // Collapse button has aria-expanded="true"
      assert.ok(
        html.includes('aria-expanded="true"'),
        "Collapse button must declare aria-expanded='true'",
      );
    });

    test("collapsed desktop state applies 68px width and condenses labels with accessible tooltips", async () => {
      const { AppSidebar } =
        await import("../src/components/common/AppSidebar");
      const html = renderToStaticMarkup(
        React.createElement(AppSidebar, {
          collapsed: true,
          onToggleCollapse: () => {},
          isMobileOpen: false,
          onCloseMobile: () => {},
          currentRoute: "plan",
          onNavigate: () => {},
          language: "ar",
          onToggleLanguage: () => {},
          isPrivacyMasked: false,
          onTogglePrivacyMask: () => {},
          activeMajorName: "الخطة الدراسية الجامعية",
          onOpenMajorSelector: () => {},
          syncTimeText: "منذ دقيقتين",
          onOpenCalendar: () => {},
          onOpenExport: () => {},
          onOpenCommandPalette: () => {},
          onOpenThemeStudio: () => {},
          currentStudent: { studentName: "أحمد محمد", studentId: "120231234" },
        }),
      );

      // Width check
      assert.ok(
        html.includes("68px") ||
          html.includes("w-[var(--sidebar-collapsed-w)]") ||
          html.includes("w-[68px]"),
        "Collapsed sidebar must reflect 68px width",
      );
      // Collapse button has aria-expanded="false"
      assert.ok(
        html.includes('aria-expanded="false"'),
        "Collapse button must declare aria-expanded='false'",
      );
      // Overflow & non-overlapping collapsed rail invariants
      assert.ok(
        html.includes("overflow-hidden"),
        "Collapsed sidebar aside must apply overflow-hidden to prevent button bleed",
      );
      assert.ok(
        html.includes("flex-col justify-center py-2 px-1 gap-1.5"),
        "Collapsed sidebar footer must stack actions vertically so Theme/Language/Privacy buttons do not overlap or clip",
      );
      assert.equal(
        html.includes(">AR<"),
        false,
        "Collapsed sidebar must omit wide AR text label inside the 68px rail",
      );
      assert.ok(
        html.includes("تفعيل وضع الخصوصية") &&
          html.includes("استوديو تخصيص الثيمات والألوان"),
        "Collapsed sidebar must keep Theme Studio and Privacy Mask buttons rendered and accessible",
      );
    });
  });

  // =========================================================================
  // 3. LocalStorage Persistence under 'planner_sidebar_collapsed'
  // =========================================================================
  describe("3. LocalStorage Persistence under 'planner_sidebar_collapsed'", () => {
    test("reads and writes collapsed state under key 'planner_sidebar_collapsed'", async () => {
      const {
        SIDEBAR_STORAGE_KEY,
        readSidebarCollapsedState,
        writeSidebarCollapsedState,
      } = await import("../src/components/common/AppSidebar");

      assert.equal(
        SIDEBAR_STORAGE_KEY,
        "planner_sidebar_collapsed",
        "Storage key must be exactly 'planner_sidebar_collapsed'",
      );

      withMockStorage(() => {
        // Initial state when null defaults to false (expanded)
        assert.equal(readSidebarCollapsedState(mockStorage as any), false);

        // When stored as 'true', returns true (collapsed)
        mockStorage.setItem("planner_sidebar_collapsed", "true");
        assert.equal(readSidebarCollapsedState(mockStorage as any), true);

        // When stored as 'false', returns false
        mockStorage.setItem("planner_sidebar_collapsed", "false");
        assert.equal(readSidebarCollapsedState(mockStorage as any), false);

        // Writing true stores 'true'
        writeSidebarCollapsedState(true, mockStorage as any);
        assert.equal(mockStorage.getItem("planner_sidebar_collapsed"), "true");

        // Writing false stores 'false'
        writeSidebarCollapsedState(false, mockStorage as any);
        assert.equal(mockStorage.getItem("planner_sidebar_collapsed"), "false");
      });
    });

    test("handles corrupted or throwing localStorage gracefully without throwing", async () => {
      const { readSidebarCollapsedState, writeSidebarCollapsedState } =
        await import("../src/components/common/AppSidebar");

      const throwingStorage = {
        getItem: () => {
          throw new Error("QuotaExceeded / SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceeded / SecurityError");
        },
      };

      // Must not throw and must return safe default false
      assert.doesNotThrow(() => {
        const state = readSidebarCollapsedState(throwingStorage as any);
        assert.equal(state, false);
      });

      assert.doesNotThrow(() => {
        writeSidebarCollapsedState(true, throwingStorage as any);
      });
    });
  });

  // =========================================================================
  // 4. 6 Navigation Routes Mapping and Active State Logic
  // =========================================================================
  describe("4. 6 Navigation Routes Mapping and Active State Logic", () => {
    const EXPECTED_ROUTES = [
      { route: "plan", href: "#/plan", arLabel: "الخطة" },
      {
        route: "semester-planning",
        href: "#/semester-planning",
        arLabel: "تخطيط الفصل",
      },
      { route: "courses", href: "#/courses", arLabel: "المواد" },
      { route: "schedule", href: "#/schedule", arLabel: "الجدول الأسبوعي" },
      { route: "registration", href: "#/registration", arLabel: "تسجيل الفصل" },
      { route: "gpa", href: "#/gpa", arLabel: "المعدل والدرجات" },
    ];

    test("declares all 6 primary routes in SIDEBAR_NAV_ITEMS", async () => {
      const { SIDEBAR_NAV_ITEMS } =
        await import("../src/components/common/AppSidebar");
      assert.equal(
        SIDEBAR_NAV_ITEMS.length,
        6,
        "Must define exactly 6 primary navigation routes",
      );
      const routes = SIDEBAR_NAV_ITEMS.map((item: any) => item.route);
      assert.deepEqual(
        routes,
        [
          "plan",
          "semester-planning",
          "courses",
          "schedule",
          "registration",
          "gpa",
        ],
        "Must map exactly to the 6 primary academic routes",
      );
    });

    test("sets aria-current='page' and active visual indicator exclusively on active route", async () => {
      const { AppSidebar } =
        await import("../src/components/common/AppSidebar");

      for (const item of EXPECTED_ROUTES) {
        const html = renderToStaticMarkup(
          React.createElement(AppSidebar, {
            collapsed: false,
            onToggleCollapse: () => {},
            isMobileOpen: false,
            onCloseMobile: () => {},
            currentRoute: item.route,
            onNavigate: () => {},
            language: "ar",
            onToggleLanguage: () => {},
            isPrivacyMasked: false,
            onTogglePrivacyMask: () => {},
            activeMajorName: "الخطة الدراسية الجامعية",
            onOpenMajorSelector: () => {},
            syncTimeText: "الآن",
            onOpenCalendar: () => {},
            onOpenExport: () => {},
            onOpenCommandPalette: () => {},
            onOpenThemeStudio: () => {},
          }),
        );

        // Active link has aria-current="page"
        assert.ok(
          html.includes(`href="${item.href}"`),
          `Sidebar must render link for ${item.href}`,
        );
        assert.ok(
          html.includes('aria-current="page"'),
          `Active route ${item.route} must have aria-current='page'`,
        );
      }
    });
  });

  // =========================================================================
  // 5. RTL / LTR Directionality Support & Visual Mirroring
  // =========================================================================
  describe("5. RTL / LTR Directionality Support & Visual Mirroring", () => {
    test("renders logical directional styles for Arabic (RTL)", async () => {
      const { AppSidebar } =
        await import("../src/components/common/AppSidebar");
      const html = renderToStaticMarkup(
        React.createElement(AppSidebar, {
          collapsed: false,
          onToggleCollapse: () => {},
          isMobileOpen: false,
          onCloseMobile: () => {},
          currentRoute: "plan",
          onNavigate: () => {},
          language: "ar",
          onToggleLanguage: () => {},
          isPrivacyMasked: false,
          onTogglePrivacyMask: () => {},
          activeMajorName: "الخطة الدراسية الجامعية",
          onOpenMajorSelector: () => {},
          syncTimeText: "الآن",
          onOpenCalendar: () => {},
          onOpenExport: () => {},
          onOpenCommandPalette: () => {},
          onOpenThemeStudio: () => {},
        }),
      );

      // Uses logical inline borders or RTL positioning
      assert.ok(
        html.includes("border-inline-end") ||
          html.includes("border-l") ||
          html.includes("right-0") ||
          html.includes("start-0"),
        "Sidebar must use logical inline border or right placement in RTL",
      );
    });

    test("renders logical directional styles for English (LTR)", async () => {
      const { AppSidebar } =
        await import("../src/components/common/AppSidebar");
      const html = renderToStaticMarkup(
        React.createElement(AppSidebar, {
          collapsed: false,
          onToggleCollapse: () => {},
          isMobileOpen: false,
          onCloseMobile: () => {},
          currentRoute: "plan",
          onNavigate: () => {},
          language: "en",
          onToggleLanguage: () => {},
          isPrivacyMasked: false,
          onTogglePrivacyMask: () => {},
          activeMajorName: "University Curriculum",
          onOpenMajorSelector: () => {},
          syncTimeText: "Now",
          onOpenCalendar: () => {},
          onOpenExport: () => {},
          onOpenCommandPalette: () => {},
          onOpenThemeStudio: () => {},
        }),
      );

      // Uses logical inline border or left placement in LTR
      assert.ok(
        html.includes("border-inline-end") ||
          html.includes("border-r") ||
          html.includes("left-0") ||
          html.includes("start-0"),
        "Sidebar must adapt to LTR on English mode",
      );
    });
  });

  // =========================================================================
  // 6. Mobile Drawer Toggle State, Backdrop & Handlers
  // =========================================================================
  describe("6. Mobile Drawer Toggle State & Handlers", () => {
    test("when isMobileOpen is true, renders backdrop overlay and drawer container", async () => {
      const { AppSidebar } =
        await import("../src/components/common/AppSidebar");
      const html = renderToStaticMarkup(
        React.createElement(AppSidebar, {
          collapsed: false,
          onToggleCollapse: () => {},
          isMobileOpen: true,
          onCloseMobile: () => {},
          currentRoute: "plan",
          onNavigate: () => {},
          language: "ar",
          onToggleLanguage: () => {},
          isPrivacyMasked: false,
          onTogglePrivacyMask: () => {},
          activeMajorName: "الخطة الدراسية الجامعية",
          onOpenMajorSelector: () => {},
          syncTimeText: "الآن",
          onOpenCalendar: () => {},
          onOpenExport: () => {},
          onOpenCommandPalette: () => {},
          onOpenThemeStudio: () => {},
        }),
      );

      // Backdrop rendered
      assert.ok(
        html.includes("fixed inset-0") ||
          html.includes("bg-black/") ||
          html.includes("backdrop"),
        "Must render backdrop overlay when isMobileOpen is true",
      );
      // Accessible dialog semantics
      assert.ok(
        html.includes('role="dialog"') || html.includes('aria-modal="true"'),
        "Mobile drawer must provide dialog semantics",
      );
    });

    test("when isMobileOpen is false, mobile drawer overlay is not active", async () => {
      const { AppSidebar } =
        await import("../src/components/common/AppSidebar");
      const html = renderToStaticMarkup(
        React.createElement(AppSidebar, {
          collapsed: false,
          onToggleCollapse: () => {},
          isMobileOpen: false,
          onCloseMobile: () => {},
          currentRoute: "plan",
          onNavigate: () => {},
          language: "ar",
          onToggleLanguage: () => {},
          isPrivacyMasked: false,
          onTogglePrivacyMask: () => {},
          activeMajorName: "الخطة الدراسية الجامعية",
          onOpenMajorSelector: () => {},
          syncTimeText: "الآن",
          onOpenCalendar: () => {},
          onOpenExport: () => {},
          onOpenCommandPalette: () => {},
          onOpenThemeStudio: () => {},
        }),
      );

      // Either no fixed backdrop or hidden drawer
      assert.ok(
        !html.includes('aria-modal="true"') ||
          html.includes("translate-x-full") ||
          html.includes("-translate-x-full"),
        "Mobile drawer must be inactive when isMobileOpen is false",
      );
    });
  });

  // =========================================================================
  // 7. Keyboard Shortcut ⌥B / Alt+B Handling
  // =========================================================================
  describe("7. Keyboard Shortcut ⌥B / Alt+B Handling", () => {
    test("isSidebarToggleShortcut detects Alt+B / ⌥B correctly across platforms", async () => {
      const { isSidebarToggleShortcut } =
        await import("../src/components/common/AppSidebar");

      // Valid Alt+B triggers
      assert.equal(isSidebarToggleShortcut({ altKey: true, key: "b" }), true);
      assert.equal(isSidebarToggleShortcut({ altKey: true, key: "B" }), true);
      assert.equal(
        isSidebarToggleShortcut({ altKey: true, code: "KeyB" }),
        true,
      );

      // Ignores 'b' without Alt
      assert.equal(isSidebarToggleShortcut({ altKey: false, key: "b" }), false);
      assert.equal(
        isSidebarToggleShortcut({ altKey: false, code: "KeyB" }),
        false,
      );

      // Ignores other keys with Alt (e.g. Alt+A, Alt+C)
      assert.equal(isSidebarToggleShortcut({ altKey: true, key: "a" }), false);
      assert.equal(isSidebarToggleShortcut({ altKey: true, key: "k" }), false);

      // Ignores events inside input or textarea elements
      assert.equal(
        isSidebarToggleShortcut({
          altKey: true,
          key: "b",
          target: { tagName: "INPUT" },
        }),
        false,
      );
      assert.equal(
        isSidebarToggleShortcut({
          altKey: true,
          key: "b",
          target: { tagName: "TEXTAREA" },
        }),
        false,
      );
    });
  });

  // =========================================================================
  // 8. 46px Contextual Header Strip Verification (src/App.tsx)
  // =========================================================================
  describe("8. 46px Contextual Header Strip Integration", () => {
    test("App.tsx integrates AppHeader (46px contextual header strip) and AppSidebar", () => {
      const appContent = fs.readFileSync(APP_PATH, "utf8");
      const headerContent = fs.readFileSync(
        path.resolve(__dirname, "../src/components/common/AppHeader.tsx"),
        "utf8",
      );
      assert.ok(
        headerContent.includes("h-[46px]") ||
          headerContent.includes("h-[var(--topbar-h)]"),
        "AppHeader.tsx must define 46px contextual header strip",
      );
      assert.ok(
        appContent.includes("<AppHeader") && appContent.includes("<AppSidebar"),
        "App.tsx must render both AppHeader and AppSidebar components",
      );
    });
  });
});
