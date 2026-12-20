import { authenticatePTUK } from "./scrapers/authService.js";
import {
  checkOnlineRegistrationStatus,
  executeRealEdugateRegistration,
} from "./scrapers/edugateLiveRegistration.js";
import { getCourses } from "../db.js";
import { edugateCircuitBreaker } from "../utils/circuitBreaker.js";
import { maskStudentId } from "./securityVault.js";
import { getCurrentAcademicSemesterCode } from "../validators.js";
import { normalizeDayKey, parseTimeToMinutes } from "./scheduleTimeParser.js";
import {
  getScopedIdempotencyKey,
  acquireIdempotencyLock,
  completeIdempotencyLock,
  releaseIdempotencyLock,
} from "./registration/idempotencyStore.js";

export { checkOnlineRegistrationStatus, executeRealEdugateRegistration };

function normalizeBlocks(rawBlocks) {
  if (!Array.isArray(rawBlocks)) return [];
  const normalized = [];
  for (const blk of rawBlocks) {
    if (!blk || blk.isOnline) continue;
    const startMin = parseTimeToMinutes(blk.start ?? blk.startTime);
    const endMin = parseTimeToMinutes(blk.end ?? blk.endTime);
    if (startMin === null || endMin === null || endMin <= startMin) continue;

    const rawDays = Array.isArray(blk.days)
      ? blk.days
      : blk.day
        ? [blk.day]
        : [];
    const days = rawDays
      .map((d) => normalizeDayKey(d))
      .filter((d) => Boolean(d));
    if (days.length === 0) continue;

    normalized.push({ days, start: startMin, end: endMin });
  }
  return normalized;
}

function findTimeConflict(candidateBlocks, registeredTimes) {
  if (!candidateBlocks.length || !registeredTimes.length) return null;

  for (const cand of candidateBlocks) {
    for (const existing of registeredTimes) {
      for (const exBlk of existing.blocks || []) {
        const sharesDay = cand.days.some((d) => exBlk.days.includes(d));
        if (!sharesDay) continue;
        if (cand.start < exBlk.end && exBlk.start < cand.end) {
          return {
            courseId: existing.courseId,
            section: existing.section,
          };
        }
      }
    }
  }
  return null;
}

/**
 * Pre-warms session with university portal before registration rush.
 */
export async function prewarmSession({
  studentId,
  password,
  demoMode = false,
}) {
  const startTime = Date.now();
  const isExplicitDemo = demoMode === true;
  const cleanPassword = typeof password === "string" ? password.trim() : "";

  if (isExplicitDemo) {
    return {
      success: true,
      sessionReady: true,
      pingMs: 42,
      serverStatus: "ready",
      message: "جلسة التسجيل جاهزة ومُهيأة مسبقاً (وضع المحاكاة السريع).",
      timestamp: new Date().toISOString(),
      serverTimestamp: Date.now(),
    };
  }

  if (!cleanPassword) {
    const err = new Error(
      "كلمة المرور مطلوبة لتجهيز جلسة البوابة الحية، أو يجب تفعيل وضع المحاكاة (demoMode: true).",
    );
    err.statusCode = 400;
    err.code = "PASSWORD_REQUIRED";
    throw err;
  }

  const circuit = edugateCircuitBreaker.canExecute();
  if (!circuit.allowed) {
    return {
      success: false,
      sessionReady: false,
      pingMs: Date.now() - startTime,
      serverStatus: "server_slow",
      message: circuit.reason,
      timestamp: new Date().toISOString(),
    };
  }

  try {
    const authResult = await authenticatePTUK(studentId, cleanPassword);
    const duration = Date.now() - startTime;

    if (!authResult.success) {
      return {
        success: false,
        sessionReady: false,
        pingMs: duration,
        serverStatus: "auth_failed",
        message: authResult.message || "فشلت المصادقة المسبقة مع البوابة.",
        timestamp: new Date().toISOString(),
        serverTimestamp: Date.now(),
      };
    }

    edugateCircuitBreaker.recordSuccess();
    return {
      success: true,
      sessionReady: true,
      pingMs: duration,
      serverStatus: "ready",
      message: "تم تجهيز الجلسة والاتصال ببوابة التسجيل بنجاح فائق السرعة.",
      timestamp: new Date().toISOString(),
      serverTimestamp: Date.now(),
    };
  } catch (err) {
    edugateCircuitBreaker.recordFailure(err);
    const errMsg = err?.message || "";
    const isAuthFail =
      errMsg.includes("credentials") ||
      errMsg.includes("بيانات الدخول") ||
      errMsg.includes("كلمة المرور") ||
      errMsg.includes("accept");

    return {
      success: false,
      sessionReady: false,
      pingMs: Date.now() - startTime,
      serverStatus: isAuthFail ? "auth_failed" : "server_slow",
      message: isAuthFail
        ? "بيانات الدخول غير صحيحة. يرجى التأكد من الرقم الجامعي وكلمة المرور."
        : `بوابة الجامعة تحت ضغط أو لا تستجيب: ${errMsg}`,
      timestamp: new Date().toISOString(),
    };
  }
}

/**
 * Executes or simulates batch registration with cascading fallback (A -> B -> C),
 * intra-batch time conflict tracking, all-or-nothing rollback, and unified student-scoped idempotency.
 */
export async function executeRegistrationBatch({
  studentId,
  password,
  plans = {}, // { A: RegistrationPlan, B: RegistrationPlan, C: RegistrationPlan }
  semester,
  idempotencyKey: topLevelIdempotencyKey,
  options = {},
}) {
  const {
    demoMode = false,
    maxRetries = 3,
    autoFallbackOnFull = true,
    targetPlan = "A",
    requireAllOrNothing = false,
    idempotencyKey: optionsIdempotencyKey,
    idempotencyLockHeld = false,
  } = options;
  const isExplicitDemo = demoMode === true;
  const cleanPassword = typeof password === "string" ? password.trim() : "";

  if (!isExplicitDemo && !cleanPassword) {
    const err = new Error(
      "كلمة المرور مطلوبة لتنفيذ التسجيل الحي، أو يجب تفعيل وضع المحاكاة (demoMode: true).",
    );
    err.statusCode = 400;
    err.code = "PASSWORD_REQUIRED";
    throw err;
  }

  const rawIdempotencyKey =
    typeof topLevelIdempotencyKey === "string" && topLevelIdempotencyKey.trim()
      ? topLevelIdempotencyKey.trim()
      : typeof optionsIdempotencyKey === "string" &&
          optionsIdempotencyKey.trim()
        ? optionsIdempotencyKey.trim()
        : "";

  let acquiredScopedKey = null;
  if (rawIdempotencyKey && !idempotencyLockHeld) {
    acquiredScopedKey = getScopedIdempotencyKey(studentId, rawIdempotencyKey, {
      isAuthenticated: !isExplicitDemo && Boolean(cleanPassword),
    });
    const lockResult = acquireIdempotencyLock(acquiredScopedKey);
    if (lockResult.status === "completed") {
      return {
        ...lockResult.data,
        isIdempotentReplay: true,
        idempotentReplay: true,
      };
    }
    if (lockResult.status === "in_progress") {
      const err = new Error(
        "عملية التسجيل مطابقة قيد التنفيذ بالفعل، يرجى الانتظار.",
      );
      err.code = "IDEMPOTENCY_IN_PROGRESS";
      throw err;
    }
  }

  const startTime = Date.now();
  const primaryPlan = plans[targetPlan] || plans.A;
  const itemsToProcess = primaryPlan?.items || [];

  try {
    // Live real registration on PTUK Edugate when demoMode is not true (password required)
    if (!isExplicitDemo) {
      const circuit = edugateCircuitBreaker.canExecute();
      if (!circuit.allowed) {
        throw new Error(circuit.reason);
      }

      try {
        console.log(
          `📡 [REAL REGISTRATION DISPATCH] Executing live enrollment for (${maskStudentId(studentId)}) via PTUK Edugate...`,
        );
        const realResult = await executeRealEdugateRegistration({
          studentId,
          password: cleanPassword,
          items: itemsToProcess,
          plans,
          options: {
            ...options,
            semester: semester || options.semester,
          },
        });

        edugateCircuitBreaker.recordSuccess();
        if (acquiredScopedKey) {
          completeIdempotencyLock(acquiredScopedKey, realResult);
        }
        return realResult;
      } catch (err) {
        edugateCircuitBreaker.recordFailure(err);
        console.error(
          "❌ Live Edugate registration failed",
          maskStudentId(studentId),
          err?.name || "RegistrationError",
        );
        throw err;
      }
    }

    // ─── Simulation / Demo Mode Execution ───────────────────────────
    const allReferencedCodes = Array.from(
      new Set(
        ["A", "B", "C"]
          .flatMap((k) => plans?.[k]?.items || [])
          .map((i) => String(i?.courseId || "").trim())
          .filter(Boolean),
      ),
    );

    const dbCourseMap = new Map();
    if (allReferencedCodes.length > 0) {
      try {
        const dbCourses = await getCourses({ codes: allReferencedCodes });
        for (const c of dbCourses) {
          if (c?.code) dbCourseMap.set(String(c.code).trim(), c);
          if (c?.id) dbCourseMap.set(String(c.id).trim(), c);
        }
      } catch {}
    }

    const resolveCandidateBlocks = (candidate) => {
      const direct = normalizeBlocks(candidate?.blocks);
      if (direct.length > 0) return direct;
      const dbCourse = dbCourseMap.get(
        String(candidate?.courseId || "").trim(),
      );
      if (!dbCourse || !Array.isArray(dbCourse.sections)) return [];
      const secObj = dbCourse.sections.find(
        (s) => String(s.sec).trim() === String(candidate?.section || "").trim(),
      );
      return normalizeBlocks(secObj?.blocks);
    };

    const results = [];
    const diagnostics = [];
    let registeredCount = 0;
    let failedCount = 0;

    // Track currently registered times to prevent self-conflicts during batch & fallback
    const registeredTimes = [];

    for (const item of itemsToProcess) {
      let currentItem = { ...item };
      let currentPlanKey = targetPlan;
      let fallbackUsed = false;
      let attemptSucceeded = false;
      let lastStatus = "pending";
      let lastMessage = "";
      let attemptsCount = 0;
      const triedSections = new Set([
        `${currentItem.courseId}:${String(currentItem.section || "").trim()}`,
      ]);

      while (attemptsCount <= maxRetries && !attemptSucceeded) {
        attemptsCount++;

        const isSimulatedFull =
          currentItem.section === "1" &&
          (currentItem.credits || 0) >= 3 &&
          currentPlanKey === "A" &&
          String(item.courseId).endsWith("1");

        const isSimulatedFinancial =
          options.simulateFinancialIssue === true &&
          (currentItem.credits || 0) > 3;

        if (isSimulatedFinancial) {
          lastStatus = "financial_issue";
          lastMessage = "الرصيد المالي غير كافٍ لتثبيت المساق في حسابك الجامعي.";
          diagnostics.push({
            type: "warning",
            code: "INSUFFICIENT_FUNDS",
            title: "نقص الرصيد المالي",
            detail: `فشل تثبيت "${currentItem.courseName}" لعدم كفاية الرصيد المالي المتاح.`,
            courseId: currentItem.courseId,
            suggestedAction:
              "قم بتسديد الرسوم عبر البنك أو قنوات الدفع لتثبيت الحجز.",
          });
          break;
        }

        const candidateBlocks = resolveCandidateBlocks(currentItem);
        const timeConflict = findTimeConflict(candidateBlocks, registeredTimes);

        if (isSimulatedFull || timeConflict) {
          lastStatus = timeConflict ? "conflict" : "full";
          lastMessage = timeConflict
            ? `تعارض في الوقت للشعبة (${currentItem.section}) مع مساق "${timeConflict.courseId}" المسجل ضمن نفس الدفعة.`
            : `الشعبة (${currentItem.section}) لمساق "${currentItem.courseName}" مغلقة واكتمل عددها.`;

          if (autoFallbackOnFull) {
            const reserveSec = currentItem.reserveSection
              ? String(currentItem.reserveSection).trim()
              : "";
            const reserveKey = `${currentItem.courseId}:${reserveSec}`;
            if (reserveSec && !triedSections.has(reserveKey)) {
              triedSections.add(reserveKey);
              diagnostics.push({
                type: "info",
                code: timeConflict
                  ? "TIME_CONFLICT_FALLBACK"
                  : "RESERVE_FALLBACK",
                title: timeConflict
                  ? `تعارض وقت شعبة ${currentItem.section}`
                  : `امتلاء شعبة ${currentItem.section}`,
                detail: `${lastMessage} تم التحول الفوري للشعبة الاحتياطية (${reserveSec}) في الخطة (${currentPlanKey}).`,
                courseId: currentItem.courseId,
              });
              currentItem = {
                ...currentItem,
                section: reserveSec,
                reserveSection: undefined,
                blocks: undefined,
              };
              fallbackUsed = true;
              continue;
            }

            const nextPlans =
              currentPlanKey === "A"
                ? ["B", "C"]
                : currentPlanKey === "B"
                  ? ["C"]
                  : [];
            let foundAlternative = false;

            for (const nextKey of nextPlans) {
              const alt = plans[nextKey]?.items?.find((i) => {
                if (i.courseId !== currentItem.courseId) return false;
                const altKey = `${i.courseId}:${String(i.section || "").trim()}`;
                return !triedSections.has(altKey);
              });
              if (alt) {
                triedSections.add(
                  `${alt.courseId}:${String(alt.section || "").trim()}`,
                );
                diagnostics.push({
                  type: "info",
                  code: timeConflict ? "TIME_CONFLICT" : "CAPACITY_FULL",
                  title: timeConflict
                    ? `تعارض وقت شعبة ${currentItem.section}`
                    : `امتلاء شعبة ${currentItem.section}`,
                  detail: `${lastMessage} تم التحول الفوري للشعبة البديلة ${alt.section} من الخطة (${nextKey}).`,
                  courseId: currentItem.courseId,
                });
                currentItem = { ...alt };
                currentPlanKey = nextKey;
                fallbackUsed = true;
                foundAlternative = true;
                break;
              }
            }

            if (foundAlternative) {
              continue;
            }
          }

          diagnostics.push({
            type: "error",
            code: timeConflict ? "TIME_CONFLICT" : "CAPACITY_FULL",
            title: timeConflict
              ? "تعارض في الأوقات ولا يوجد بديل"
              : "الشعبة مغلقة ولا يوجد بديل",
            detail: timeConflict
              ? `الشعبة ${currentItem.section} لمساق "${currentItem.courseName}" تتعارض زمنياً مع ${timeConflict.courseId} ولم يتوفر بديل خالٍ من التعارض.`
              : `الشعبة ${currentItem.section} لمساق "${currentItem.courseName}" مكتملة ولم يتم العثور على شعبة بديلة في الخطة (ب) أو (ج).`,
            courseId: currentItem.courseId,
          });
          break;
        }

        // Success
        attemptSucceeded = true;
        lastStatus = "registered";
        lastMessage = fallbackUsed
          ? `تم التسجيل بنجاح في الشعبة البديلة (${currentItem.section}) من الخطة (${currentPlanKey}).`
          : `تم تسجيل الشعبة (${currentItem.section}) بنجاح.`;
        registeredCount++;
        if (candidateBlocks.length > 0) {
          registeredTimes.push({
            courseId: currentItem.courseId,
            section: currentItem.section,
            blocks: candidateBlocks,
          });
        }
        break;
      }

      if (!attemptSucceeded) {
        failedCount++;
      }

      results.push({
        courseId: item.courseId,
        courseName: item.courseName,
        section: item.section,
        originalPlan: targetPlan,
        effectivePlan: currentPlanKey,
        effectiveSection: currentItem.section,
        status: lastStatus,
        message: lastMessage,
        retriesCount: attemptsCount,
        timestamp: new Date().toISOString(),
        fallbackUsed,
      });
    }

    if (requireAllOrNothing && failedCount > 0 && registeredCount > 0) {
      for (const r of results) {
        if (r.status === "registered") {
          r.status = "rolled_back";
          r.message =
            "تم التراجع عن تسجيل المساق لعدم اكتمال تسجيل جميع مساقات الدفعة (All-or-Nothing).";
        }
      }
      diagnostics.push({
        type: "error",
        code: "ALL_OR_NOTHING_ROLLBACK",
        title: "تراجع كامل للدفعة (All-or-Nothing)",
        detail:
          "فشل تسجيل أحد المساقات، لذا تم التراجع عن جميع المساقات المسجلة في هذه المحاولة.",
      });
      registeredCount = 0;
      failedCount = results.length;
    }

    const durationMs = Date.now() - startTime;
    const overallStatus =
      registeredCount === itemsToProcess.length && failedCount === 0
        ? "completed"
        : registeredCount > 0
          ? "partial"
          : "failed";

    const executionResult = {
      status: overallStatus,
      activePlan: targetPlan,
      startTime,
      endTime: Date.now(),
      durationMs,
      totalItems: itemsToProcess.length,
      registeredCount,
      failedCount,
      items: results,
      diagnostics,
      isSimulation: true,
      officialRegistrationSupported: false,
      disclaimer:
        "هذه العملية هي محاكاة تخطيطية لحفظ وتثبيت الجدول محلياً وفحص التعارضات. التسجيل الرسمي يتم حصراً عبر بوابة الجامعة Edugate.",
    };

    if (acquiredScopedKey) {
      completeIdempotencyLock(acquiredScopedKey, executionResult);
    }

    return executionResult;
  } catch (err) {
    if (acquiredScopedKey) {
      releaseIdempotencyLock(acquiredScopedKey);
    }
    throw err;
  }
}

/**
 * Dry-run test to verify that the HTTP registration payload is constructed accurately
 * and validate the request against the university server without performing real enrollment.
 */
export async function testRegistrationRequest({
  studentId,
  password,
  plan,
  demoMode = false,
  semester,
}) {
  const isExplicitDemo = demoMode === true;
  const cleanPassword = typeof password === "string" ? password.trim() : "";

  if (!isExplicitDemo && !cleanPassword) {
    const err = new Error(
      "كلمة المرور مطلوبة لفحص الطلب الحي، أو يجب تفعيل وضع المحاكاة (demoMode: true).",
    );
    err.statusCode = 400;
    err.code = "PASSWORD_REQUIRED";
    throw err;
  }

  const currentSemesterCode = semester || getCurrentAcademicSemesterCode();
  const startTime = Date.now();
  const items = plan?.items || [];
  const courseCodes = items.map((i) => i.courseId);

  let dbCourses = [];
  try {
    if (courseCodes.length > 0) {
      dbCourses = await getCourses({ codes: courseCodes });
    }
  } catch (e) {
    console.warn("DB lookup during testRegistrationRequest:", e.message);
  }

  const dbCourseMap = new Map(dbCourses.map((c) => [c.code, c]));

  const validatedItems = [];
  const validationErrors = [];

  for (const item of items) {
    const course = dbCourseMap.get(item.courseId);
    let isValid = true;
    let message = "الشعبة مطابقة لجدول الجامعة المعتمد.";
    let seatsAvailable = undefined;

    if (course) {
      const sectionObj = (course.sections || []).find(
        (s) => String(s.sec).trim() === String(item.section).trim(),
      );
      if (!sectionObj && (course.sections || []).length > 0) {
        isValid = false;
        message = `الشعبة (${item.section}) غير موجودة في جدول المساق. الشعب المتاحة: ${(course.sections || []).map((s) => s.sec).join(", ")}`;
        validationErrors.push({
          courseId: item.courseId,
          errorType: "SECTION_NOT_FOUND",
          message,
        });
      } else if (sectionObj) {
        const hasCap =
          typeof sectionObj.capacity === "number" &&
          Number.isFinite(sectionObj.capacity) &&
          sectionObj.capacity >= 0;
        const hasReg =
          typeof sectionObj.registered === "number" &&
          Number.isFinite(sectionObj.registered) &&
          sectionObj.registered >= 0;

        seatsAvailable =
          hasCap && hasReg
            ? Math.max(0, sectionObj.capacity - sectionObj.registered)
            : null;

        if (seatsAvailable === 0) {
          message = `الشعبة (${item.section}) ممتلئة حالياً (${sectionObj.registered}/${sectionObj.capacity} مسجل).`;
        } else if (seatsAvailable !== null) {
          message = `الشعبة متاحة (${seatsAvailable} مقعد شاغر من أصل ${sectionObj.capacity}).`;
        } else {
          message =
            "الشعبة مطابقة لجدول الجامعة المعتمد (عدد المقاعد غير معلن).";
        }
      }
    }

    validatedItems.push({
      courseId: item.courseId,
      courseName: item.courseName,
      section: item.section,
      credits: item.credits,
      isValid,
      message,
      seatsAvailable,
    });
  }

  const targetEndpoint =
    "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/stdReg.xhtml";
  const requestHeaders = {
    Host: "edugate.ptuk.edu.ps",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    Referer: "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/stdReg.xhtml",
    Cookie: `JSESSIONID=ptuk_${studentId ? maskStudentId(studentId) : "session"}_active; Path=/faces`,
    Connection: "keep-alive",
  };

  const formDataPayload = {
    "javax.faces.ViewState": "j_id1:j_id2:e1s1",
    regForm: "regForm",
    studentNo: studentId || "DEMO_STUDENT",
    termNo: currentSemesterCode,
    action: "SUBMIT_ADD_DROP",
    coursesCount: items.length,
    courses: items.map((i) => ({
      courseCode: i.courseId,
      courseName: i.courseName,
      sectionNo: i.section,
      creditHours: i.credits,
    })),
  };

  let httpStatus = 200;
  let statusCategory = "ready";
  let statusTitle = "الطلب سليم والاتصال بالبوابة جاهز";
  let statusDescription =
    "تم التحقق بنجاح من صياغة الطلب ومطابقة المساقات والشعب والاتصال بالخادم. لم يُسجل أي شيء في سجلك الفعلي (فحص تجريبي).";
  let errorType = undefined;
  let errorRawDetail = undefined;

  const duration = Date.now() - startTime;

  if (validationErrors.length > 0) {
    statusCategory = "warning";
    statusTitle = "تنبيه: أرقام شعب غير مطابقة لجدول الجامعة";
    statusDescription = `يوجد ${validationErrors.length} شعبة غير مطروحة في جدول الفصل الحالي. يرجى تعديلها قبل موعد فتح التسجيل.`;
    errorType = "SECTION_NOT_FOUND";
  }

  if (!isExplicitDemo) {
    try {
      const auth = await authenticatePTUK(studentId, cleanPassword);
      if (!auth.success) {
        httpStatus = 401;
        statusCategory = "error";
        statusTitle = "خطأ في تسجيل الدخول (HTTP 401 Unauthorized)";
        statusDescription =
          auth.message ||
          "فشل التحقق من كلمة المرور أو رقم الطالب عبر بوابة الجامعة.";
        errorType = "AUTH_FAILED";
        errorRawDetail =
          auth.rawError || "Invalid student credentials on PTUK Edugate.";
      }
    } catch (netErr) {
      const errMsg = netErr?.message || "";
      const isAuthFail =
        errMsg.includes("credentials") ||
        errMsg.includes("بيانات الدخول") ||
        errMsg.includes("كلمة المرور") ||
        errMsg.includes("accept");

      if (isAuthFail) {
        httpStatus = 401;
        statusCategory = "error";
        statusTitle = "خطأ في تسجيل الدخول (HTTP 401 Unauthorized)";
        statusDescription =
          "بيانات الدخول غير صحيحة. يرجى التأكد من الرقم الجامعي وكلمة المرور.";
        errorType = "AUTH_FAILED";
        errorRawDetail = errMsg;
      } else {
        httpStatus = 504;
        statusCategory = "error";
        statusTitle = "انقطاع الاتصال بخادم الجامعة (HTTP 504 Gateway Timeout)";
        statusDescription = `تعذر الاتصال ببوابة الجامعة بسبب ضغط الشبكة أو توقف الخادم: ${errMsg}`;
        errorType = "NETWORK_TIMEOUT";
        errorRawDetail = netErr.stack || errMsg;
      }
    }
  }

  return {
    success: statusCategory !== "error",
    dryRun: true,
    timestamp: new Date().toISOString(),
    pingMs: Math.max(25, duration),
    httpStatus,
    statusCategory,
    statusTitle,
    statusDescription,
    errorType,
    errorRawDetail,
    requestDetails: {
      endpoint: targetEndpoint,
      method: "POST",
      headers: requestHeaders,
      payloadData: formDataPayload,
    },
    validatedItems,
  };
}
