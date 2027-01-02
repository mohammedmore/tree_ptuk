/**
 * 1-Command Admin Sections Sync (Cloudflare-Compatible)
 *
 * Usage:
 *   npm run sync:sections
 *   npm run sync:sections -- --branch=1
 *
 * Opens a real visible Chromium window to Edugate so you log in normally
 * (passing Cloudflare as a human user — zero copy-paste). Once signed in,
 * this script automatically reads all offered course sections inside your
 * authenticated browser session and uploads them directly to Supabase
 * along with the exact `catalog_metadata.last_synced_at` timestamp.
 */

import "dotenv/config";
import { chromium } from "playwright";
import {
  extractViewState,
  getUpdateContent,
  extractRowsFromXml,
  addTableRows,
} from "../server/services/scrapers/ptukScraper.js";
import { uploadCatalogToSupabase } from "./autoSync.js";

const LOGIN_URL = "https://edugate.ptuk.edu.ps/faces/ui/login.xhtml";
const SCHEDULE_URL =
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/scheduleCourses/index.xhtml";
const PAGE_SIZE = 15;
const MAX_PAGES = 200;
const PAGE_DELAY_MS = 900;

function parseArg(name, fallback) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() || fallback : fallback;
}

async function runBrowserSectionsSync() {
  const branch = parseArg("branch", "1");
  const semesterLabel = parseArg("semester", "") || null;

  console.log("🚀 جاري فتح المتصفح لبوابة خضوري (Edugate)...");
  console.log(
    "👉 يرجى تسجيل الدخول بشكل طبيعي داخل نافذة المتصفح (سيقوم السكربت بالباقي تلقائياً فور دخولك).",
  );

  const browser = await chromium.launch({
    headless: false,
    args: ["--disable-blink-features=AutomationControlled"],
  });

  try {
    const context = await browser.newContext({
      locale: "ar-PS",
      viewport: { width: 1280, height: 860 },
    });
    const page = await context.newPage();

    await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 60000 });

    // Wait up to 5 minutes for the admin to pass Cloudflare & log in
    await page.waitForFunction(
      () => {
        const href = window.location.href;
        return (
          href.startsWith("https://edugate.ptuk.edu.ps/") &&
          !href.includes("/login.xhtml")
        );
      },
      { timeout: 5 * 60 * 1000 },
    );

    console.log("✅ تم تسجيل الدخول بنجاح! جاري فتح صفحة الجدول الدراسي (الشعب المطروحة)...");
    await page.goto(SCHEDULE_URL, {
      waitUntil: "networkidle",
      timeout: 60000,
    });

    const initialViewState = await page.evaluate(() => {
      const input = document.querySelector('input[name="javax.faces.ViewState"]');
      return input ? input.getAttribute("value") || "" : "";
    });

    if (!initialViewState) {
      throw new Error(
        "لم يتم العثور على ViewState في صفحة الشعب المطروحة. تأكد أن صفحة الجدول الدراسي مفتوحة.",
      );
    }

    const coursesByCode = new Map();
    let currentViewState = initialViewState.trim();

    for (let pageIdx = 0; pageIdx < MAX_PAGES; pageIdx += 1) {
      if (pageIdx > 0) {
        await page.waitForTimeout(PAGE_DELAY_MS);
      }

      const firstOffset = pageIdx * PAGE_SIZE;
      const bodyParams = [
        ["javax.faces.partial.ajax", "true"],
        ["javax.faces.source", "contents:scheduleDtl"],
        [
          "javax.faces.partial.execute",
          pageIdx === 0 ? "@all" : "contents:scheduleDtl",
        ],
        ["javax.faces.partial.render", "contents:scheduleDtl contents:msgs"],
        ["javax.faces.behavior.event", "page"],
        ["javax.faces.partial.event", "page"],
        ["javax.faces.ViewState", currentViewState],
        ["contents:j_idt117_input", branch],
        ["contents:scheduleDtl_pagination", "true"],
        ["contents:scheduleDtl_first", String(firstOffset)],
        ["contents:scheduleDtl_rows", String(PAGE_SIZE)],
        ["contents:scheduleDtl_rppDD", String(PAGE_SIZE)],
      ];
      if (pageIdx > 0) {
        bodyParams.push(["contents", "contents"]);
        bodyParams.push(["contents:scheduleDtl_skipChildren", "true"]);
        bodyParams.push(["contents:scheduleDtl_encodeFeature", "true"]);
      }

      const xml = await page.evaluate(
        async ({ url, entries }) => {
          const params = new URLSearchParams();
          for (const [k, v] of entries) params.append(k, v);
          const res = await fetch(url, {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type":
                "application/x-www-form-urlencoded; charset=UTF-8",
              "Faces-Request": "partial/ajax",
              "X-Requested-With": "XMLHttpRequest",
            },
            body: params.toString(),
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status} while fetching page`);
          }
          return res.text();
        },
        { url: SCHEDULE_URL, entries: bodyParams },
      );

      if (/^[\uFEFF\s]*<!DOCTYPE\s+html\b/i.test(xml)) {
        throw new Error(
          "انتهت الجلسة أثناء سحب الشعب. أعد تشغيل السكربت وسجل الدخول مجدداً.",
        );
      }

      const nextVs = extractViewState(xml);
      if (nextVs?.trim()) currentViewState = nextVs.trim();

      const tableHtml = getUpdateContent(xml, "contents:scheduleDtl");
      if (tableHtml === null) break;

      const rows = extractRowsFromXml(tableHtml);
      const added = addTableRows(rows, coursesByCode);
      const totalSections = [...coursesByCode.values()].reduce(
        (sum, c) => sum + c.sections.length,
        0,
      );
      console.log(
        `📄 الصفحة ${pageIdx + 1}: ${rows.length} شعبة (الإجمالي: ${totalSections} شعبة / ${coursesByCode.size} مساق)`,
      );
      if (added === 0) break;
    }

    const catalog = [...coursesByCode.values()];
    if (catalog.length === 0) {
      throw new Error("لم يتم استخراج أي شعب من الصفحة.");
    }

    console.log("☁️ جاري رفع الشعب وتحديث وقت التزامن على Supabase...");
    const result = await uploadCatalogToSupabase(catalog, {
      semesterLabel,
      syncedBy: "admin-browser",
    });

    console.log(
      `🎉 تم التحديث بنجاح! (${result.totalCourses} مساق، ${result.totalSections} شعبة، ${result.totalBlocks} موعد) — آخر تحديث: ${result.syncedAt}`,
    );
  } finally {
    await browser.close();
  }
}

runBrowserSectionsSync().catch((err) => {
  console.error(
    "❌ فشل تحديث الشعب:",
    err instanceof Error ? err.message : String(err),
  );
  process.exitCode = 1;
});
