// Atomic student-scoped idempotency store with automatic background pruning
const idempotencyStore = new Map();
export const IDEMPOTENCY_TTL_MS = 2 * 60 * 1000;

const idempotencyPruneTimer = setInterval(() => {
  cleanupIdempotencyStore();
}, 60 * 1000);
if (idempotencyPruneTimer.unref) idempotencyPruneTimer.unref();

function cleanupIdempotencyStore() {
  const now = Date.now();
  for (const [key, val] of idempotencyStore.entries()) {
    const refTime = val.timestamp || val.startedAt || 0;
    if (now - refTime > IDEMPOTENCY_TTL_MS) {
      idempotencyStore.delete(key);
    }
  }
}

export function clearRegistrationIdempotencyStore() {
  idempotencyStore.clear();
}

export function getScopedIdempotencyKey(studentId, key, options = {}) {
  const isAuthenticated =
    typeof options === "boolean" ? options : (options?.isAuthenticated ?? true);
  const cleanId = String(studentId || "").trim();
  const cleanKey = String(key || "").trim();
  if (!cleanKey) return "";

  if (!isAuthenticated) {
    if (cleanKey.startsWith(`anon-demo:${cleanId}:`)) {
      return cleanKey;
    }
    return `anon-demo:${cleanId}:${cleanKey}`;
  }

  let normalizedKey = cleanKey;
  if (normalizedKey.startsWith(`anon-demo:${cleanId}:`)) {
    normalizedKey = normalizedKey.slice(`anon-demo:${cleanId}:`.length);
  } else if (normalizedKey.startsWith(`${cleanId}:anon-demo:${cleanId}:`)) {
    normalizedKey = normalizedKey.slice(
      `${cleanId}:anon-demo:${cleanId}:`.length,
    );
  } else if (normalizedKey.startsWith(`${cleanId}:anon-demo:`)) {
    normalizedKey = normalizedKey.slice(`${cleanId}:anon-demo:`.length);
  } else if (normalizedKey.startsWith(`${cleanId}:`)) {
    return normalizedKey;
  } else if (normalizedKey.startsWith("anon-demo:")) {
    normalizedKey = normalizedKey.slice("anon-demo:".length);
  }

  if (!normalizedKey) return "";
  return `${cleanId}:${normalizedKey}`;
}

export function getIdempotencyEntry(scopedKey) {
  cleanupIdempotencyStore();
  return idempotencyStore.get(scopedKey) || null;
}

export function acquireIdempotencyLock(scopedKey) {
  cleanupIdempotencyStore();
  const existing = idempotencyStore.get(scopedKey);
  if (existing) {
    if (existing.status === "completed") {
      return { status: "completed", data: existing.data };
    }
    if (existing.status === "in_progress") {
      return { status: "in_progress", startedAt: existing.startedAt };
    }
  }
  const now = Date.now();
  idempotencyStore.set(scopedKey, {
    status: "in_progress",
    startedAt: now,
    timestamp: now,
  });
  return { status: "acquired" };
}

export function completeIdempotencyLock(scopedKey, data) {
  idempotencyStore.set(scopedKey, {
    status: "completed",
    data,
    timestamp: Date.now(),
  });
}

export function releaseIdempotencyLock(scopedKey) {
  idempotencyStore.delete(scopedKey);
}
