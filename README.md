# 🎓 PTUK Academic Planner & Schedule Solver

> نظام التخطيط الأكاديمي، شجرة المقررات، والمجدول الآلي لجامعة فلسطين التقنية - خضوري.

---

## 📌 نظرة عامة (Overview)

تطبيق ويب متكامل مصمم لمساعدة طلبة جامعة فلسطين التقنية (خضوري) في:

1. **تتبع شجرة المقررات التفاعلية**: استعراض المتطلبات السابقة والمتزامنة ونسب الإنجاز التراكمي لكل تخصص.
2. **المجدول الآلي الفوري (Automated Schedule Solver)**: توليد جداول دراسية أسبوعية خالية تماماً من التعارضات الزمنية وفق تفضيلات الطالب (أيام الفراغ، تفضيل المدرسين، أوقات المحاضرات).
3. **حاسبة المعدل التراكمي وسيناريوهات التحسين (GPA & What-If Calculator)**: حساب دقيق مع استثناء المساقات الاستدراكية وحالات ناجح/راسب.
4. **المزامنة الآمنة مع البوابة الأكاديمية**: استيراد السجل الأكاديمي والجدول الفصلي آلياً مع التخزين المؤقت المحلي.
5. **المشاركة السحابية متعددة الأجهزة**: توليد رموز QR وروابط سحابية مشفرة لمشاركة الخطط والجداول.

---

## 🏗️ المعمارية الهندسية (Architecture & Tech Stack)

- **الواجهة الأمامية (Frontend)**:
  - React 19 + TypeScript + Vite
  - Tailwind CSS 4 + CSS Variables (Theme System)
  - XYFlow (`@xyflow/react`) + Dagre للعرض الرسومي لشجرة المواد
  - Motion / Lucide Icons للرسوميات والتفاعلات السلسة
- **الخادم والخدمات الخلفية (Backend & Scrapers)**:
  - Node.js (ESM) + Express API
  - Playwright للأتمتة ومزامنة بيانات الشُعب والخطط من Edugate
  - محرك تخزين مزدوج (Local Atomic JSON Store + Supabase Postgres Database)
  - Rate Limiting و Helmet و CORS لحماية واجهات البرمجة
- **محرك الحلول والخوارزميات (Core Solvers)**:
  - خوارزمية حل القيود والتعارضات الزمنية (CSP Conflict Resolver)
  - خوارزمية حساب المسار الحرج والمتطلبات الأكاديمية متعددة الفصول

---

## 📂 الهيكل التنظيمي للمشروع (Project Structure)

```text
planner/
├── data/                       # قاعدة البيانات المحلية والمخزن الدائم النظيف
│   └── db.json
├── scripts/                    # سكريبتات الأتمتة والمزامنة الدورية
│   ├── autoSync.js             # مزامنة الشُعب عبر Playwright مع Supabase/Local DB
│   └── localAutoSync.js        # جدولة المزامنة اليومية محلياً
├── server/                     # خادم Express والـ API
│   ├── middleware/             # طبقات الحماية (Security, Rate Limiting)
│   ├── routes/                 # مسارات الـ API (courses, majors, student, sync)
│   ├── services/
│   │   ├── scrapers/           # أدوات الكشط والأتمتة (authService, ptukScraper)
│   │   ├── scheduler.js        # جدولة التحديثات الدورية للخادم
│   │   └── studentPortalService.js # معالجة بيانات وسجلات الطلبة
│   ├── app.js                  # إعداد وتكوين تطبيق Express
│   ├── db.js                   # محرك التخزين المحلي الآمن والربط مع Supabase
│   └── majorsData.js           # بيانات التخصصات والخطط المعتمدة
├── src/                        # واجهة المستخدم (React + TypeScript)
│   ├── assets/                 # الأيقونات والخطوط والموارد الثابتة
│   ├── components/             # المكونات المنظمة مع Barrels موحدة
│   │   ├── common/             # المكونات المشتركة (BaseModal, ErrorBoundary)
│   │   ├── modals/             # النوافذ المنبثقة (GPA, Support, Weekly, etc.)
│   │   ├── planner/            # مكونات التخطيط والعرض (PlannerView, ListView, CourseNode)
│   │   ├── dashboard/          # لوحات التحكم وبوابات الدخول (StatsDashboard, StudentLoginGate)
│   │   └── index.ts
│   ├── core/                   # المنطق الحسابي والأكاديمي الأساسي (Progress, Offerings, Solver)
│   │   ├── courseProgress.ts
│   │   ├── courseOfferings.ts
│   │   ├── courseExplanations.ts
│   │   ├── sharedSchedules.ts
│   │   ├── csv.ts
│   │   └── index.ts
│   ├── services/               # خدمات الاستهلاك والتخاطب مع الـ API
│   │   ├── courseService.ts
│   │   ├── studentService.ts
│   │   ├── majorService.ts
│   │   ├── syncService.ts
│   │   └── scheduleSolver.ts
│   ├── styles/                 # الأنماط والتنسيقات الموحدة (index.css, themes.css)
│   ├── types/                  # تعريفات TypeScript المركزية لكافة الكيانات
│   ├── appStorage.ts           # التخزين المحلي الآمن مع إصدارات المخطط
│   ├── constants.ts            # الثوابت الجامعية وأسماء الفصول والمتطلبات
│   ├── data.ts                 # الكتالوج المعتمد والبيانات الاحتياطية
│   ├── utils.ts                # الأدوات المساعدة والتخطيط الرسومي
│   ├── App.tsx                 # نقطة الدخول والمحرك الرئيسي للتطبيق
│   └── main.tsx
├── supabase/                   # ملفات الإعداد والهجرات لقاعدة بيانات Supabase
├── tests/                      # الاختبارات الآلية (206 اختبارات شاملة مع فاحص الأوهام الأكاديمية)
├── Dockerfile                  # بناء الإنتاج متعدد المراحل المحصن
├── docker-compose.yml          # تشغيل الحاوية مع فحص الصحة وقاعدة البيانات
├── .env.example                # نموذج المتغيرات البيئية
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 🚀 البدء والتشغيل (Quick Start)

### المتطلبات الأساسية

- Node.js (الإصدار 20 فما فوق)
- npm

### 1. تثبيت الحزم

```bash
npm install
```

### 2. إعداد المتغيرات البيئية (اختياري)

أنشئ ملف `.env` استناداً إلى `.env.example`:

```env
PORT=3001
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_key
```

### 3. تشغيل بيئة التطوير (Development)

- **تشغيل المنظومة كاملة بضغطة واحدة (Backend + Frontend):**
  ```bash
  npm run dev:all
  ```
- **أو تشغيل الواجهة الأمامية بشكل منفصل:**
  ```bash
  npm run dev
  ```
- **أو تشغيل خادم الـ Backend بشكل منفصل:**
  ```bash
  npm start
  ```

### 4. التشغيل عبر Docker

```bash
docker compose up -d
```

### 5. تشغيل فحص النزاهة الأكاديمية والاختبارات الآلية (Tests)

المشروع مغطى بـ **206 اختبارات آلية** وفاحص أوهام مدمج (`audit-illusions.js`) يفحص الكود تلقائياً ويمنع أي افتراضات غير دقيقة:

```bash
npm test
```

### 6. بناء الحزمة الإنتاجية (Production Build)

```bash
npm run build
```

### النشر على Vercel مع Backend منفصل

Vercel ينشر واجهة Vite الثابتة، ولا يشغّل خادم Express الموجود في `server/`.
شغّل الـ Backend على خدمة Node.js دائمة تدعم SQLite والمهام الخلفية، ثم عيّن
`VITE_API_BASE_URL` في إعدادات Vercel إلى أصل الخادم فقط (مثال:
`https://api.example.com`، من دون `/api`). يُضمّن المتغير أثناء البناء، وتُرسل
طلبات `/api/*` إليه. على الخادم، اضبط `FRONTEND_URL` على أصل الواجهة المنشورة
ليسمح CORS بطلباتها. اترك `VITE_API_BASE_URL` فارغاً فقط عند استخدام وكيل التطوير
المحلي أو عند تقديم الواجهة والـ Backend من الأصل نفسه.

تأكد أن `/manifest.json` و`/favicon.svg` متاحان للعامة. حماية معاينات Vercel قد
تعيد توجيه طلبات الملفات الثابتة إلى صفحة تسجيل الدخول؛ استخدم رابط الإنتاج العام
أو غيّر إعداد حماية المعاينة في Vercel للاختبار. هذا السلوك لا يُحلّ بتعديل CORS
في التطبيق.

---

## 🔒 الأمان والاستقرار (Security & Resilience)

1. **التعامل مع ملفات البيانات المؤقتة**: يتم التخزين بآلية كتابة ذرية آمنة (Atomic Write) مع تنظيف دوري للملفات المؤقتة لمنع تراكم المخلفات على القرص.
2. **عزل سكريبتات الكشط والأتمتة**: تم إخراج كافة مكتبات وبيئات الأتمتة (`Playwright`, `fs`) خارج نطاق حزمة الواجهة الأمامية لضمان بناء نظيف وخفيف وخالٍ من التعارضات.
3. **حماية بيانات الدخول**: حظر تتبع بيانات الاعتماد الحقيقية في نظام Git وتوفير وضع تجريبي آمن للطلبة (Demo Mode).
4. **التشغيل بدون اتصال (Offline-first Resilience)**: في حال تعذر الاتصال بالخادم، ينتقل التطبيق تلقائياً إلى الكتالوج الاحتياطي المحلي لتوفير تجربة استخدام لا تنقطع.

---

## 🧩 إضافة المتصفح لمزامنة Edugate (Chrome / Edge Extension)

لتجاوز حماية Cloudflare على بوابة الجامعة ولضمان عدم إدخال كلمة مرور الطالب على أي خادم، يتضمن المشروع إضافة متصفح (Manifest V3) داخل مجلد `extension/` وحزمة جاهزة للتحميل على المسار `/ptuk-edugate-extension.zip`:

1. حمّل `ptuk-edugate-extension.zip` من صفحة المزامنة وفك الضغط عنه.
2. افتح `chrome://extensions` (أو `edge://extensions`) وفعّل **Developer mode** ثم اختر **Load unpacked** وحدد المجلد المفكوك.
3. سجّل دخولك في `https://edugate.ptuk.edu.ps` بشكل طبيعي، ثم اضغط أيقونة الإضافة ← **مزامنة السجل والخطة الآن**.
4. ترسل الإضافة بيانات السجل والخطة إلى `POST /api/student/import-extension` وتفتح المخطط تلقائياً برمز مؤقت لمرة واحدة عبر `POST /api/student/exchange-import`.

---

## 📄 الترخيص (License)

هذا المشروع متاح للاستخدام الأكاديمي والطلابي.
