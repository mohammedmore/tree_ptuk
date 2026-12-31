# Chrome Web Store & Microsoft Edge Add-ons Listing — مزامنة مخطط خضوري — Edugate Sync

> Last Updated: 2026-12-27

## Store Listing

**Extension Name** [REQUIRED]
مزامنة مخطط خضوري — Edugate Sync

**Short Description** [REQUIRED]
استيراد السجل الأكاديمي والخطة الدراسية من بوابة خضوري Edugate إلى مخطط خضوري بضغطة زر دون إدخال كلمة المرور.

**Detailed Description** [REQUIRED]
Import your completed courses, grades, GPA, and official degree study plan from your open PTUK Edugate portal session into PTUK Academic Planner in one click — without ever typing your university password into a third-party site.

استورد سجلك الأكاديمي، المواد المجتازة والمسجلة، العلامات، المعدل التراكمي، والخطة الدراسية الرسمية لتخصصك ودفعتك من بوابة خضوري (Edugate) إلى مخطط خضوري بضغطة زر واحدة — دون إدخال كلمة مرورك في أي موقع خارجي.

FEATURES
• One-click import directly from your active PTUK Edugate student portal session
• Automatic detection of your major, cohort year, completed courses, current semester courses, grades, and cumulative GPA
• Imports your official degree plan and prerequisites so you can plan upcoming semesters and build conflict-free schedules
• Shows a quick summary of your latest sync inside the toolbar popup with a one-click option to clear it anytime
• Built specifically for Palestine Technical University – Kadoorie (PTUK) students (unofficial student-built planning helper)

HOW TO USE
1. Open the PTUK student portal (edugate.ptuk.edu.ps) and sign in normally in your browser.
2. Click the PTUK Sync toolbar icon.
3. Click "مزامنة السجل والخطة الآن" (Sync Record & Plan Now).
4. PTUK Academic Planner (tree-ptuk-red.vercel.app) opens automatically with your major, study plan, completed courses, and grades ready.

PRIVACY
Your Edugate password is never read, stored, or transmitted. The extension stays completely idle until you explicitly click the sync button on edugate.ptuk.edu.ps. Only the academic transcript and study plan tables shown in your active portal session are sent to PTUK Academic Planner to populate your planner. Data is never sold or shared with advertisers or third parties. Full policy: https://tree-ptuk-red.vercel.app/privacy

PERMISSIONS
• Access to edugate.ptuk.edu.ps — reads your academic transcript, exemption exams, and study plan tables only when you click Sync.
• Access to tree-ptuk-red.vercel.app — delivers your imported academic plan and opens or focuses your planner tab automatically.
• Active tab check — confirms whether you currently have edugate.ptuk.edu.ps open so the popup shows accurate status and opens the planner tab after sync.
• Local preferences — remembers only the short summary of your most recent sync on your own device (which you can clear with one click).

SUPPORT
Questions, bug reports, or feature requests: https://github.com/mohammedmore/tree_ptuk/issues

Version 1.0.0 — Initial public release for PTUK students.

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
Imports a PTUK student's academic transcript and degree study plan from their signed-in edugate.ptuk.edu.ps browser tab into PTUK Academic Planner (tree-ptuk-red.vercel.app) on manual click.

**Primary Language** [REQUIRED]
Arabic (with English descriptions and bilingual privacy policy)

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `store-assets/store-icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 PNG | ✅ Ready | `store-assets/screenshot-1-sync-popup.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `store-assets/screenshot-2-imported-plan.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 PNG | ✅ Ready | `store-assets/promo-tile-small-440x280.png` |
| Store Submission Package [REQUIRED] | Clean MV3 ZIP | ✅ Ready | `store-assets/ptuk-edugate-extension-v1.0.0.zip` |

### Screenshot Notes
- `screenshot-1-sync-popup.png`: Demonstrates the one-click sync popup with Arabic/English labels, connection badge for `edugate.ptuk.edu.ps`, primary sync action, last-sync summary, and privacy guarantee.
- `screenshot-2-imported-plan.png`: Demonstrates the resulting imported academic plan in PTUK Academic Planner with major detection, GPA, earned credits, and course status breakdown.
- `promo-tile-small-440x280.png`: Compact promotional tile highlighting one-click passwordless sync for PTUK students.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `tabs` | permissions | Used strictly to check whether the active browser tab is on `https://edugate.ptuk.edu.ps/` so the popup can enable or disable the Sync button accurately, and to open or reuse an existing `https://tree-ptuk-red.vercel.app` tab after a user-initiated import completes. |
| `scripting` | permissions | Used strictly when the user clicks the "Sync" button inside the popup to inject the bundled `extractor.js` script into the active `https://edugate.ptuk.edu.ps/` tab and read the student's academic transcript and study plan tables. No remote code is loaded or executed. |
| `storage` | permissions | Used strictly to save a small local summary of the student's most recent sync (major name, GPA, passed/plan course counts, timestamp) in `chrome.storage.local` so the popup displays the latest sync status. Includes a "Clear Summary" button for immediate deletion. |
| `https://edugate.ptuk.edu.ps/*` | host_permissions | Required to read the student's open PTUK Edugate portal pages (profile metadata, academic transcript, exemption exams, study plan, and optional transactions/financial summary) using the student's own authenticated session when they click Sync. |
| `https://tree-ptuk-red.vercel.app/*` | host_permissions | Required to send the extracted academic payload over HTTPS to `POST https://tree-ptuk-red.vercel.app/api/student/import-extension` and open the student's planner tab with a single-use handoff code that expires in 2 minutes. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes (strictly on manual user click, strictly for academic plan import)

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | Yes (Student ID & name shown on Edugate) | Yes (to `tree-ptuk-red.vercel.app`) | Identifies the student's imported academic profile in PTUK Academic Planner | No |
| Health info | No | No | N/A | No |
| Financial info | Yes (optional tuition balance/payment rows if present in student's Edugate financial tab) | Yes (to `tree-ptuk-red.vercel.app`) | Displays the student's own financial record inside their private Student Records modal | No |
| Authentication info | No (passwords and cookies are NEVER read, stored, or sent) | No | N/A | No |
| Personal communications | No | No | N/A | No |
| Location | No | No | N/A | No |
| Web history | No | No | N/A | No |
| User activity | No | No | N/A | No |
| Website content | Yes (academic transcript tables, course grades, exemption exams, and major study plan tables from `edugate.ptuk.edu.ps`) | Yes (to `tree-ptuk-red.vercel.app`) | Builds the student's interactive degree plan, GPA calculator, and semester schedule | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
https://tree-ptuk-red.vercel.app/privacy

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
PTUK Academic Planner (Mohammed More)

**Contact Email** [REQUIRED]
<!-- Fill in your monitored developer email in the Chrome Developer Dashboard / Edge Partner Center before clicking Submit -->
[Add your monitored developer email in Store Dashboard]

**Support URL / Email** [RECOMMENDED]
https://github.com/mohammedmore/tree_ptuk/issues

**Homepage URL** [RECOMMENDED]
https://tree-ptuk-red.vercel.app

## Quick Submission Guide

### Option A — Microsoft Edge Add-ons (Free — $0)
1. Go to https://partner.microsoft.com/dashboard/microsoftedge/overview and sign in with a Microsoft account (registration is free).
2. Click **Create new extension** and upload `store-assets/ptuk-edugate-extension-v1.0.0.zip`.
3. Copy **Extension Name**, **Short Description**, **Detailed Description**, **Single Purpose**, and **Privacy Policy URL** (`https://tree-ptuk-red.vercel.app/privacy`) from the sections above.
4. Upload `store-assets/store-icon-128.png`, `store-assets/screenshot-1-sync-popup.png`, `store-assets/screenshot-2-imported-plan.png`, and `store-assets/promo-tile-small-440x280.png`.
5. Paste the **Permissions Justification** entries above and click **Publish**.

### Option B — Chrome Web Store ($5 one-time registration — works on Chrome, Edge, Brave, Opera)
1. Go to https://chrome.google.com/webstore/devconsole and complete the one-time $5 developer registration.
2. Click **New Item** and upload `store-assets/ptuk-edugate-extension-v1.0.0.zip`.
3. Fill the **Store Listing** tab using the copy and assets in `store-assets/`.
4. Fill the **Privacy** tab using the **Single Purpose**, **Permissions Justification**, **Data Collection**, and **Privacy Policy URL** (`https://tree-ptuk-red.vercel.app/privacy`) sections above.
5. Submit for review (typically approved in 1–3 business days). Once live, replace the `.zip` download link in `src/pages/LoginPage.tsx` with your official Chrome Web Store / Edge Add-ons URL!

### Rebuilding the Store Package for Future Updates
1. Bump `"version"` in `extension/manifest.json`.
2. Run `npm run package:extension`.
3. Update the **Version History** table below and upload the newly generated `store-assets/ptuk-edugate-extension-v<version>.zip`.

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-27 | Initial store-ready Manifest V3 release with one-click Edugate transcript/plan import, local summary clearing, production-only host permissions, and live `/privacy` policy. | Ready to Submit |

## Review Notes

### Known Issues / Limitations
- Reviewers without a PTUK student account cannot sign into `edugate.ptuk.edu.ps` directly; the extension gracefully detects non-Edugate tabs and unauthenticated login pages without errors, and displays a clear Arabic prompt guiding students to sign in first.
- All JavaScript is bundled locally inside the ZIP package (zero remote code execution, zero obfuscation, zero third-party analytics).
