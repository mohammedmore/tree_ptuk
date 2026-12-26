/**
 * OpenAPI 3.1.0 Specification for PTUK Academic Planner & Schedule Solver API
 * Conforming to Google SRE, RFC 9110, and modern OpenAPI standards.
 */

import { openApiComponents } from "./openapi/components.js";
import { openApiPaths } from "./openapi/paths.js";

export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "PTUK Academic Planner & Schedule Solver API",
    version: "2.1.0",
    description:
      "Enterprise-grade university schedule scraper, database synchronizer, multi-year CSP graduation solver, and automated online registration engine for Palestine Technical University - Kadoorie (PTUK).",
    contact: {
      name: "PTUK Engineering Team",
      url: "https://edugate.ptuk.edu.ps",
    },
    license: {
      name: "MIT",
    },
  },
  servers: [
    {
      url: "/api",
      description: "Production / Local API Gateway",
    },
  ],
  tags: [
    {
      name: "System & Health",
      description:
        "Diagnostics, container liveness, readiness probes, and telemetry.",
    },
    {
      name: "Courses & Catalog",
      description:
        "Course discovery, section capacity, timetable blocks, and syllabi.",
    },
    {
      name: "Majors & Degree Plans",
      description:
        "Academic majors, compulsory and elective degree track hierarchies.",
    },
    {
      name: "Student Portal & Auth",
      description:
        "Edugate authentication, session tokens, and transcript synchronization.",
    },
    {
      name: "Registration & Real-Time SSE",
      description:
        "Automated batch registration, seat sniping, and live Server-Sent Events.",
    },
    {
      name: "Academic Calendar & Tuition",
      description:
        "University calendar milestones and official tuition calculators.",
    },
    {
      name: "Data Synchronization",
      description:
        "SQLite/Supabase dual-engine synchronization and catalog refresh triggers.",
    },
  ],
  components: openApiComponents,
  paths: openApiPaths,
};

/**
 * Generates a zero-dependency, ultra-fast interactive HTML developer portal
 * for exploring the OpenAPI 3.1 specification. Fully CSP-compliant.
 */
export function renderOpenApiHtml(spec = openApiSpec) {
  const specJsonEscaped = JSON.stringify(spec).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${spec.info.title} - توثيق واجهات البرمجة API</title>
  <style>
    :root {
      --bg-dark: #0a0f1d;
      --card-bg: #111827;
      --border-color: #1f2937;
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --accent: #10b981;
      --accent-glow: rgba(16, 185, 129, 0.2);
      --get-badge: #059669;
      --post-badge: #2563eb;
      --delete-badge: #dc2626;
      --font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg-dark);
      color: var(--text-main);
      font-family: var(--font-family);
      line-height: 1.5;
      padding: 1.5rem;
    }
    .header {
      max-width: 1200px;
      margin: 0 auto 2rem;
      padding: 1.5rem 2rem;
      background: var(--card-bg);
      border: 1px solid var(--border-color);
      border-radius: 1rem;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.3);
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .badge-bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .badge {
      display: inline-block;
      padding: 0.25rem 0.65rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .badge-primary { background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); }
    .badge-version { background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3); }
    .header h1 {
      font-size: 1.75rem;
      font-weight: 800;
      color: #ffffff;
      letter-spacing: -0.025em;
    }
    .header p {
      color: var(--text-muted);
      font-size: 0.95rem;
      line-height: 1.6;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-top: 0.5rem;
      flex-wrap: wrap;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.45rem 0.9rem;
      border-radius: 0.5rem;
      font-size: 0.85rem;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      transition: all 0.15s ease;
      border: 1px solid var(--border-color);
      background: #1e293b;
      color: #e2e8f0;
    }
    .btn:hover {
      background: #334155;
      color: #ffffff;
    }
    .btn-emerald {
      background: #065f46;
      border-color: #059669;
      color: #a7f3d0;
    }
    .btn-emerald:hover {
      background: #047857;
      color: #ffffff;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .search-box {
      width: 100%;
      padding: 0.85rem 1.25rem;
      border-radius: 0.75rem;
      border: 1px solid var(--border-color);
      background: var(--card-bg);
      color: var(--text-main);
      font-size: 1rem;
      outline: none;
      transition: border-color 0.2s ease;
    }
    .search-box:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-glow);
    }
    .tag-section {
      background: var(--card-bg);
      border: 1px solid var(--border-color);
      border-radius: 1rem;
      overflow: hidden;
    }
    .tag-header {
      padding: 1rem 1.5rem;
      background: rgba(255, 255, 255, 0.02);
      border-bottom: 1px solid var(--border-color);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .tag-title {
      font-size: 1.15rem;
      font-weight: 700;
      color: #f9fafb;
    }
    .tag-desc {
      font-size: 0.85rem;
      color: var(--text-muted);
    }
    .endpoint-list {
      display: flex;
      flex-direction: column;
    }
    .endpoint-card {
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      padding: 1rem 1.5rem;
      transition: background 0.15s ease;
      cursor: pointer;
    }
    .endpoint-card:last-child {
      border-bottom: none;
    }
    .endpoint-card:hover {
      background: rgba(255, 255, 255, 0.02);
    }
    .endpoint-summary {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .method-badge {
      padding: 0.2rem 0.55rem;
      border-radius: 0.35rem;
      font-size: 0.75rem;
      font-weight: 800;
      letter-spacing: 0.05em;
      min-width: 52px;
      text-align: center;
    }
    .method-get { background: var(--get-badge); color: #ecfdf5; }
    .method-post { background: var(--post-badge); color: #eff6ff; }
    .method-delete { background: var(--delete-badge); color: #fef2f2; }
    .endpoint-path {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.95rem;
      font-weight: 600;
      color: #e5e7eb;
      direction: ltr;
    }
    .endpoint-desc {
      color: var(--text-muted);
      font-size: 0.85rem;
      margin-inline-start: auto;
    }
    .endpoint-details {
      margin-top: 0.75rem;
      padding-top: 0.75rem;
      border-top: 1px dashed var(--border-color);
      display: none;
      font-size: 0.85rem;
    }
    .endpoint-card.open .endpoint-details {
      display: block;
    }
    .param-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 0.5rem;
      font-size: 0.8rem;
    }
    .param-table th, .param-table td {
      padding: 0.4rem 0.6rem;
      text-align: right;
      border: 1px solid var(--border-color);
    }
    .param-table th {
      background: rgba(255, 255, 255, 0.04);
      color: #9ca3af;
    }
    .code-pill {
      font-family: monospace;
      background: #1f2937;
      padding: 0.1rem 0.3rem;
      border-radius: 0.25rem;
      color: #67e8f9;
      direction: ltr;
      display: inline-block;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="badge-bar">
      <span class="badge badge-primary">OpenAPI ${spec.openapi}</span>
      <span class="badge badge-version">v${spec.info.version}</span>
      <span class="badge" style="background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3);">Google SRE & RFC 9110</span>
    </div>
    <h1>${spec.info.title}</h1>
    <p>${spec.info.description}</p>
    <div class="header-actions">
      <a class="btn btn-emerald" href="/api/docs/json" download="openapi.json">
        <span>تنزيل مواصفات JSON</span>
      </a>
      <a class="btn" href="/api/health" target="_blank">
        <span>فحص الصحة الحي (/api/health)</span>
      </a>
      <a class="btn" href="/api/courses" target="_blank">
        <span>الكتالوج الأكاديمي (/api/courses)</span>
      </a>
    </div>
  </div>

  <div class="container">
    <input type="text" id="apiSearch" class="search-box" placeholder="🔍 ابحث في المسارات والواجهات (مثال: courses, stream, execute, student)..." />

    <div id="apiContent"></div>
  </div>

  <script>
    const spec = ${specJsonEscaped};
    const container = document.getElementById("apiContent");
    const searchInput = document.getElementById("apiSearch");

    function renderSpec(filter = "") {
      const q = filter.trim().toLowerCase();
      let html = "";

      const tags = spec.tags || [{ name: "عام", description: "واجهات برمجية" }];

      for (const tag of tags) {
        let tagHtml = "";
        let matchCount = 0;

        for (const [pathKey, pathObj] of Object.entries(spec.paths || {})) {
          for (const [methodKey, opObj] of Object.entries(pathObj)) {
            const opTags = opObj.tags || [];
            if (!opTags.includes(tag.name)) continue;

            const summary = opObj.summary || "";
            const desc = opObj.description || "";
            const searchHaystack = (pathKey + " " + methodKey + " " + summary + " " + desc + " " + tag.name).toLowerCase();

            if (q && !searchHaystack.includes(q)) continue;
            matchCount++;

            const methodClass = "method-" + methodKey.toLowerCase();
            const params = opObj.parameters || [];
            let paramsHtml = "";

            if (params.length > 0) {
              paramsHtml = '<table class="param-table"><thead><tr><th>المعلمة</th><th>الموقع</th><th>النوع</th><th>الوصف</th></tr></thead><tbody>';
              for (const p of params) {
                paramsHtml += '<tr><td><span class="code-pill">' + p.name + '</span></td><td>' + p.in + '</td><td>' + (p.schema?.type || 'string') + '</td><td>' + (p.description || '-') + '</td></tr>';
              }
              paramsHtml += '</tbody></table>';
            }

            tagHtml += '<div class="endpoint-card" onclick="this.classList.toggle(\\'open\\')">' +
              '<div class="endpoint-summary">' +
                '<span class="method-badge ' + methodClass + '">' + methodKey.toUpperCase() + '</span>' +
                '<span class="endpoint-path">' + pathKey + '</span>' +
                '<span class="endpoint-desc">' + summary + '</span>' +
              '</div>' +
              '<div class="endpoint-details">' +
                (desc ? '<p style="color: #cbd5e1; margin-bottom: 0.5rem;">' + desc + '</p>' : '') +
                (paramsHtml ? '<div style="margin-top: 0.5rem;"><strong>المعاملات:</strong>' + paramsHtml + '</div>' : '') +
              '</div>' +
            '</div>';
          }
        }

        if (matchCount > 0) {
          html += '<div class="tag-section">' +
            '<div class="tag-header">' +
              '<div><div class="tag-title">' + tag.name + '</div><div class="tag-desc">' + (tag.description || '') + '</div></div>' +
              '<span class="badge badge-primary">' + matchCount + ' مسار</span>' +
            '</div>' +
            '<div class="endpoint-list">' + tagHtml + '</div>' +
          '</div>';
        }
      }

      container.innerHTML = html || '<div style="text-align:center; padding: 2rem; color: #9ca3af;">لم يتم العثور على واجهات برمجية مطابقة للبحث.</div>';
    }

    searchInput.addEventListener("input", (e) => {
      renderSpec(e.target.value);
    });

    renderSpec();
  </script>
</body>
</html>`;
}
