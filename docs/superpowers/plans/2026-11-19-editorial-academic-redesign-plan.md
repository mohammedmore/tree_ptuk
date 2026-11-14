# Editorial Academic Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the PTUK Academic Planner from an AI-generated look into an authentic, human-crafted Editorial Academic platform with a collapsible sidebar, 7 curated themes, an interactive live Theme Studio color picker, and full Arabic/English bilingual support.

**Architecture:**

1. Consolidate and purify CSS tokens in `src/styles/tokens.css` and `src/styles/themes.css`, eliminating neon glows, glassmorphism, and conflicting color models while introducing 7 curated palettes and dynamic CSS variable injection.
2. Build `ThemeStudioModal.tsx` and extend `themeManager.ts` to support live per-component color picking, preset switching, and localStorage persistence.
3. Overhaul `src/App.tsx` to replace the cluttered 9-button topbar with a Notion/Linear-grade collapsible sidebar (260px expanded, 68px collapsed, drawer on mobile) and a 46px contextual top strip with flawless RTL/LTR bidirectional support.
4. Refine `CourseNode.tsx`, `PlanPage.tsx`, and `WeeklySchedulePage.tsx` with 1px micro-borders, calm academic status chips, and tabular typography.

**Tech Stack:** React 19, TypeScript 5.8, Tailwind CSS v4, Lucide React, Zustand 4.5, `@xyflow/react` 12.10, `node:test` + `tsx`.

**Spec:** [docs/superpowers/specs/2026-11-19-editorial-academic-redesign-design.md](file:///c:/Users/mohammed/Desktop/planner/docs/superpowers/specs/2026-11-19-editorial-academic-redesign-design.md)

---

## Global Constraints

- **Preserve 100% of existing business logic**: Do not alter `scheduleSolver.ts`, `appStorage.ts`, `courseProgress.ts`, or student profile syncing.
- **Test suite must remain 100% passing**: All 310 tests in `tests/*.test.ts` must pass after every task.
- **No AI-generated tropes**: Zero neon glows (`box-shadow: 0 0 14px ...`), zero unnecessary glassmorphism (`backdrop-blur-md` on normal cards), zero rainbow badge soup.
- **Full RTL/LTR bidirectional compliance**: Sidebar, typography, and controls must gracefully mirror when switching between Arabic (`dir="rtl"`) and English (`dir="ltr"`).
- **Accessibility & Contrast**: All 7 themes and custom user color overrides must maintain high legibility (WCAG 2.1 AA contrast).

---

## Review Focus

1. **RTL/LTR Directional Mirroring**: Switching language flips document direction; ensure sidebar stays on the correct inline-start side without broken absolute margins.
2. **Storage Persistence**: Theme selection and custom color variables must persist across page reloads without race conditions or flash of unstyled content (FOUC).
3. **Canvas Full-Width Utilization**: When the sidebar collapses, the ReactFlow canvas (`PlanPage`) and timetable grid (`WeeklySchedulePage`) must smoothly resize without visual layout jumps or scrollbar flickering.
4. **Custom Color Injection Safety**: User color inputs must validate hex formats and sanitize input before applying to `document.documentElement.style`.
5. **Interactive Node Contrast**: Course cards in Completed, Planned, Available, and Locked states must remain distinctly readable across all 7 themes.

---

## Task Decomposition

### Task 1: Unified Design System Tokens & 7 Curated Themes

**Files:**

- Modify: `src/styles/tokens.css`
- Modify: `src/styles/themes.css`
- Modify: `src/styles/index.css`
- Test: `tests/themeManager.test.ts` (or new test verifying token definitions)

**Steps:**

- [ ] 1.1: Clean out all legacy AI-style variables from `themes.css` (`--ambient-one`, `--ambient-two`, `--glass-blur`, `--glow-primary`, etc.).
- [ ] 1.2: Define the 7 curated themes in `tokens.css` / `themes.css`:
  - `ptuk-editorial` (Default: warm ivory `#F8F7F3`, ink `#191C1A`, PTUK olive `#2C4A21`).
  - `warm-espresso` (Warm charcoal `#161816`, cream text `#ECEBE4`, muted sage olive).
  - `monochrome-slate` (Clean paper `#FAFAFA`, crisp zinc `#18181B`, maximum contrast).
  - `nordic-pine` (Deep forest `#0F1813`, earthy pine accents `#4A7C59`).
  - `oxford-blue` (Deep navy `#0B132B`, calm academic slate accents `#4361EE`).
  - `warm-terracotta` (Warm parchment `#FAF6F0`, clay terracotta `#8C4A2F`).
  - `oled-pitch-black` (Pure `#000000`, crisp `#1F1F1F` borders, high-efficiency OLED).
- [ ] 1.3: Define dynamic token overrides for the custom theme mode (`data-theme="custom"`).
- [ ] 1.4: Run automated tests to verify zero regressions.

---

### Task 2: Theme Engine Extension & Interactive Theme Studio Modal

**Files:**

- Modify: `src/themeManager.ts`
- Create: `src/components/modals/ThemeStudioModal.tsx`
- Modify: `src/components/modals/GlobalModalsContainer.tsx`
- Modify: `src/components/modals/index.ts`
- Test: `tests/themeStudio.test.ts`

**Steps:**

- [ ] 2.1: Write failing test in `tests/themeStudio.test.ts` testing preset switching, custom token setting, localStorage persistence, and reset functionality.
- [ ] 2.2: Extend `ThemeManager` class in `src/themeManager.ts` to support the 7 presets + `custom` mode, storing custom tokens (`{ bg, surface, text, accent, line }`) in `localStorage` under `ptuk_custom_theme_tokens`.
- [ ] 2.3: Build `ThemeStudioModal.tsx` containing:
  - 7 preset preview cards with circular swatches.
  - Interactive color pickers (`<input type="color">` and hex input) for Background, Surface/Card, Text, Accent, and Line/Border.
  - Live instant DOM variable updates on input change.
  - Reset to PTUK Editorial button.
  - Copy/Export Theme JSON button.
- [ ] 2.4: Export and register `ThemeStudioModal` in `GlobalModalsContainer.tsx`.
- [ ] 2.5: Run tests and ensure all tests pass.

---

### Task 3: Collapsible Editorial Sidebar & Shell Overhaul

**Files:**

- Create: `src/components/common/AppSidebar.tsx`
- Modify: `src/App.tsx`
- Test: `tests/sidebarNavigation.test.ts`

**Steps:**

- [ ] 3.1: Build `src/components/common/AppSidebar.tsx`:
  - Desktop state: collapsible between 260px (expanded) and 68px (collapsed icon-only with fast tooltip).
  - Mobile state: smooth slide-in drawer with backdrop.
  - Top header: PTUK academic seal/insignia + collapse toggle.
  - Student card: Name, ID, major picker button, and sync indicator.
  - Navigation links: 6 primary routes with clean icons and active indicator bar.
  - Tools section: Academic Calendar, Export, Command Palette.
  - Footer actions: Theme Studio trigger, language toggle, and privacy mask toggle.
  - Persist collapsed state in `localStorage.getItem("planner_sidebar_collapsed")`.
- [ ] 3.2: Integrate `AppSidebar` into `src/App.tsx`:
  - Replace the bloated 52px topbar with a clean 46px contextual header strip.
  - Remove redundant icon buttons from the top bar.
  - Wire language toggle and `dir="rtl"` / `dir="ltr"` switching to automatically align sidebar on the inline-start side.
- [ ] 3.3: Verify responsiveness across desktop (1440px), tablet (1024px), and mobile (390px).
- [ ] 3.4: Run full test suite.

---

### Task 4: Course Node & Plan Page Visual Polish

**Files:**

- Modify: `src/components/planner/CourseNode.tsx`
- Modify: `src/pages/PlanPage.tsx`
- Test: `tests/graphLayout.test.ts` and `tests/standardsAudit.test.ts`

**Steps:**

- [ ] 4.1: Refactor `CourseNode.tsx`:
  - Remove all glowing shadows (`shadow-[0_0_14px_rgba(...)]`).
  - Implement 1px crisp borders, solid indicator strip, and tabular numerals (`font-mono tabular-nums`).
  - Clean status styles for Completed, Available, Planned, and Locked.
  - Solid, clean prerequisite/dependent connection highlights.
- [ ] 4.2: Polish `PlanPage.tsx`:
  - Refine the top statistical overview bar (`ساعات منجزة`, `المتبقي`, `نسبة الإنجاز`) with clean typography.
  - Modernize view switcher buttons (`الخريطة` / `القوائم`).
- [ ] 4.3: Run graph and planner tests to verify full functional compliance.

---

### Task 5: Weekly Timetable & Calendar Grid Polish

**Files:**

- Modify: `src/pages/WeeklySchedulePage.tsx`
- Test: `tests/scheduleSolver.test.ts`

**Steps:**

- [ ] 5.1: Modernize lecture blocks on the timetable grid with crisp 1px borders, subtle tone fills, and tabular time typography.
- [ ] 5.2: Ensure day columns and time axis adapt cleanly to both RTL (Sunday at right) and LTR (Sunday at left).
- [ ] 5.3: Ensure lecture block colors contrast cleanly across all 7 themes.
- [ ] 5.4: Run schedule tests to verify no logic regressions.

---

### Task 6: Semester Planning, Registration, and GPA Pages Styling Alignment

**Files:**

- Modify: `src/pages/SemesterPlanningPage.tsx`
- Modify: `src/pages/RegistrationPage.tsx`
- Modify: `src/pages/GPAPage.tsx`
- Modify: `src/pages/CoursesPage.tsx`

**Steps:**

- [ ] 6.1: Clean up hardcoded Tailwind indigo/purple utility classes, aligning buttons and badges to `--accent`, `--surface`, and `--line`.
- [ ] 6.2: Ensure tables and cards use clean 1px micro-borders without nested box clutter.
- [ ] 6.3: Verify all pages render harmoniously under all 7 themes.

---

### Task 7: Comprehensive Verification & Bilingual RTL/LTR Testing

**Files:**

- Test runner: `node --import tsx --test "tests/*.test.ts"`

**Steps:**

- [ ] 7.1: Run complete test suite and confirm all 310 tests pass with 0 errors.
- [ ] 7.2: Verify Arabic (RTL) and English (LTR) language switching across all pages and sidebar.
- [ ] 7.3: Verify all 7 preset themes and the interactive Theme Studio color picker.
- [ ] 7.4: Verify mobile drawer and desktop collapse behavior.
