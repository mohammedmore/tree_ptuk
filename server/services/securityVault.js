import crypto from "node:crypto";
import { promisify } from "node:util";
import {
  sqliteRevokeToken,
  sqliteGetRevokedTokens,
  sqliteSaveAccountLockout,
  sqliteGetAccountLockouts,
  sqliteDeleteAccountLockout,
  sqlitePruneExpiredSecurityState,
} from "../sqliteDb.js";

const scryptAsync = promisify(crypto.scrypt);

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96 bits for GCM
const TAG_LENGTH = 16;
const HKDF_SALT = Buffer.from("ptuk-secure-planner-salt-v1", "utf8");
const LEGACY_HKDF_INFO = Buffer.from("ptuk-vault-encryption-key", "utf8");
const SESSION_HKDF_INFO = Buffer.from("ptuk-session-signing-key-v1", "utf8");

// Ephemeral fallback key generated once at process start if no secret is configured
const EPHEMERAL_PROCESS_SECRET = crypto.randomBytes(32).toString("hex");
let warnedMissingVaultSecret = false;
let warnedMissingSessionSecret = false;

/**
 * Redacts student IDs for privacy compliance in logs and telemetry (e.g. 202110123 -> 20211****).
 * @param {string|number} id
 * @returns {string}
 */
export function maskStudentId(id) {
  if (!id) return "****";
  const str = String(id).trim();
  if (str.length <= 4) return "****";
  return str.slice(0, 5) + "*".repeat(Math.max(1, str.length - 5));
}

function normalizeKeyVersion(version = "v2") {
  const cleaned = String(version || "v2")
    .trim()
    .replace(/:+$/, "")
    .toLowerCase();
  return cleaned || "v2";
}

function getVaultSecret(normVersion) {
  const versionedSecret =
    normVersion === "v1"
      ? process.env.VAULT_KEY_V1
      : normVersion === "v2"
        ? process.env.VAULT_KEY_V2
        : process.env[`VAULT_KEY_${normVersion.toUpperCase()}`];

  const rawSecret =
    versionedSecret ||
    process.env.VAULT_KEY ||
    process.env.VAULT_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    EPHEMERAL_PROCESS_SECRET;

  if (
    !versionedSecret &&
    !process.env.VAULT_KEY &&
    !process.env.VAULT_ENCRYPTION_KEY &&
    !process.env.SESSION_SECRET &&
    process.env.NODE_ENV === "production" &&
    !warnedMissingVaultSecret
  ) {
    warnedMissingVaultSecret = true;
    console.warn(
      "⚠️ [SECURITY WARNING] VAULT_KEY/SESSION_SECRET is not set in production. Using ephemeral in-memory secret.",
    );
  }

  return rawSecret;
}

/**
 * Derives a cryptographically strong, version-scoped 32-byte AES key using HKDF (SHA-256).
 * @param {string} [version="v2"]
 * @returns {Buffer}
 */
export function getEncryptionKey(version = "v2") {
  const normVersion = normalizeKeyVersion(version);
  const rawSecret = getVaultSecret(normVersion);
  const info = Buffer.from(`ptuk-vault-encryption-key:${normVersion}`, "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", rawSecret, HKDF_SALT, info, 32));
}

function getLegacyEncryptionKey() {
  const rawSecret = getVaultSecret("v1");
  return Buffer.from(
    crypto.hkdfSync("sha256", rawSecret, HKDF_SALT, LEGACY_HKDF_INFO, 32),
  );
}

/**
 * Derives an isolated 32-byte HMAC signing key for student/admin session JWTs.
 * Strictly separated from vault encryption keys and SYNC_API_KEY.
 * @returns {Buffer}
 */
function getSessionSigningKey() {
  const rawSecret =
    process.env.STUDENT_AUTH_SECRET ||
    process.env.SESSION_SECRET ||
    EPHEMERAL_PROCESS_SECRET;

  if (
    !process.env.STUDENT_AUTH_SECRET &&
    !process.env.SESSION_SECRET &&
    process.env.NODE_ENV === "production" &&
    !warnedMissingSessionSecret
  ) {
    warnedMissingSessionSecret = true;
    console.warn(
      "⚠️ [SECURITY WARNING] STUDENT_AUTH_SECRET/SESSION_SECRET is not set in production. Using ephemeral session signing secret.",
    );
  }

  return Buffer.from(
    crypto.hkdfSync("sha256", rawSecret, HKDF_SALT, SESSION_HKDF_INFO, 32),
  );
}

/**
 * Constant-time string comparison to prevent timing attacks.
 * Uses SHA-256 hashing to guarantee equal buffer lengths.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function timingSafeEqualStrings(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const hashA = crypto
    .createHmac("sha256", EPHEMERAL_PROCESS_SECRET)
    .update(a)
    .digest();
  const hashB = crypto
    .createHmac("sha256", EPHEMERAL_PROCESS_SECRET)
    .update(b)
    .digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Hashes a student password securely with a random 16-byte salt for local fast authentication caching.
 * Uses async crypto.scrypt with 32 bytes derived key so the event loop is never blocked.
 * Format: "salt:hash"
 * @param {string} password
 * @returns {Promise<string>}
 */
export async function hashStudentPassword(password) {
  if (typeof password !== "string" || !password) return "";
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 32);
  return `${salt}:${Buffer.from(derived).toString("hex")}`;
}

/**
 * Verifies a student password against a stored hashed password asynchronously.
 * @param {string} password
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
export async function verifyStudentPassword(password, storedHash) {
  if (
    typeof password !== "string" ||
    !password ||
    typeof storedHash !== "string" ||
    !storedHash
  ) {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHash] = parts;
  if (!salt || !expectedHash) return false;
  try {
    const derived = await scryptAsync(password, salt, 32);
    const computedHash = Buffer.from(derived).toString("hex");
    return timingSafeEqualStrings(computedHash, expectedHash);
  } catch {
    return false;
  }
}

/**
 * Encrypts sensitive payload using AES-256-GCM.
 * Returns 3 colon-separated hex segments (iv:tag:ciphertext).
 * @param {string|object} data
 * @param {string} [version="v2"]
 * @returns {string} Hex encoded payload (iv:tag:ciphertext)
 */
export function encryptPayload(data, version = "v2") {
  if (data === undefined || data === null || data === "") return "";
  const text = typeof data === "object" ? JSON.stringify(data) : String(data);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(
    ALGORITHM,
    getEncryptionKey(version),
    iv,
  );

  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
}

function tryDecryptWithKey(key, iv, authTag, encryptedHex) {
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

/**
 * Decrypts AES-256-GCM payload.
 * Supports explicit "v1:"/"v2:" prefixes as well as unprefixed 3-part payloads across v2, v1, and legacy keys.
 * @param {string} encryptedString
 * @returns {string|null} Decrypted plaintext or null if compromised/invalid
 */
export function decryptPayload(encryptedString) {
  if (!encryptedString || typeof encryptedString !== "string") return null;
  let raw = encryptedString;
  let explicitVersion = null;
  if (raw.startsWith("v1:") || raw.startsWith("v2:")) {
    const colonIdx = raw.indexOf(":");
    explicitVersion = raw.slice(0, colonIdx);
    raw = raw.slice(colonIdx + 1);
  }
  const parts = raw.split(":");
  if (parts.length !== 3) return null;

  const [ivHex, tagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(tagHex, "hex");
  if (iv.length !== IV_LENGTH || authTag.length !== TAG_LENGTH) {
    return null;
  }

  const candidateKeys = explicitVersion
    ? explicitVersion === "v1"
      ? [getEncryptionKey("v1"), getLegacyEncryptionKey()]
      : [getEncryptionKey(explicitVersion)]
    : [
        getEncryptionKey("v2"),
        getEncryptionKey("v1"),
        getLegacyEncryptionKey(),
      ];

  for (const key of candidateKeys) {
    try {
      return tryDecryptWithKey(key, iv, authTag, encryptedHex);
    } catch {
      // Try next candidate version/key
    }
  }
  return null;
}

/**
 * Base64URL encoding helper
 */
function base64url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, "utf8");
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/**
 * Base64URL decoding helper
 */
function unbase64url(input) {
  let base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  return Buffer.from(base64, "base64").toString("utf8");
}

// ─── Token Revocation Blacklist (L1 In-Memory Cache + SQLite L2 Persistence) ──
const revokedTokens = new Map(); // signature -> expiry timestamp
const REVOCATION_CLEANUP_INTERVAL_MS = 60 * 1000;

// Hydrate revocation cache and lockouts from SQLite on startup
export function hydrateSecurityStateFromDb() {
  try {
    const activeTokens = sqliteGetRevokedTokens();
    for (const row of activeTokens) {
      revokedTokens.set(row.signature, row.expires_at);
    }
    const activeLockouts = sqliteGetAccountLockouts();
    for (const row of activeLockouts) {
      accountLockouts.set(row.student_id, {
        attempts: row.attempts,
        firstAttempt: row.first_attempt_at,
        lockedUntil: row.locked_until,
      });
    }
  } catch (_err) {
    // Graceful fallback during early migration/test setup
  }
}

hydrateSecurityStateFromDb();

const cleanupInterval = setInterval(() => {
  const now = Math.floor(Date.now() / 1000);
  for (const [sig, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(sig);
    }
  }
  sqlitePruneExpiredSecurityState();
}, REVOCATION_CLEANUP_INTERVAL_MS);
if (cleanupInterval.unref) {
  cleanupInterval.unref();
}

/**
 * Revokes a session token immediately across memory and persistent SQLite database.
 * @param {string} token
 * @returns {boolean}
 */
export function revokeSessionToken(token) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [, encodedPayload, signature] = parts;
  try {
    const payload = JSON.parse(unbase64url(encodedPayload));
    const exp = payload.exp || Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
    revokedTokens.set(signature, exp);
    try {
      sqliteRevokeToken(signature, exp);
    } catch {}
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks if a session token has been revoked.
 * @param {string} token
 * @returns {boolean}
 */
export function isSessionTokenRevoked(token) {
  if (!token || typeof token !== "string") return true;
  const parts = token.split(".");
  if (parts.length !== 3) return true;
  const signature = parts[2];
  return revokedTokens.has(signature);
}

// ─── Account-Based Brute Force Lockout Tracker (Dual-Key Security + SQLite) ───
const accountLockouts = new Map(); // studentId -> { attempts: number, firstAttempt: number, lockedUntil: number }
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes lockout

/**
 * Checks if an account is locked due to repeated failed logins.
 * @param {string} studentId
 * @returns {{ locked: boolean, remainingSeconds: number }}
 */
export function isAccountLocked(studentId) {
  if (!studentId) return { locked: false, remainingSeconds: 0 };
  const normId = String(studentId).trim().toLowerCase();
  const state = accountLockouts.get(normId);
  if (!state) return { locked: false, remainingSeconds: 0 };

  const now = Date.now();
  if (state.lockedUntil && state.lockedUntil > now) {
    const remainingSeconds = Math.ceil((state.lockedUntil - now) / 1000);
    return { locked: true, remainingSeconds };
  }

  // Lockout expired
  if (state.lockedUntil && state.lockedUntil <= now) {
    accountLockouts.delete(normId);
    try {
      sqliteDeleteAccountLockout(normId);
    } catch {}
  }

  return { locked: false, remainingSeconds: 0 };
}

/**
 * Records a failed login attempt for an account.
 * Triggers a 15-minute lockout if threshold is exceeded and writes through to SQLite.
 * @param {string} studentId
 */
export function recordFailedLogin(studentId) {
  if (!studentId) return;
  const normId = String(studentId).trim().toLowerCase();
  const now = Date.now();
  const state = accountLockouts.get(normId) || {
    attempts: 0,
    firstAttempt: now,
    lockedUntil: 0,
  };

  if (now - state.firstAttempt > ATTEMPT_WINDOW_MS) {
    state.attempts = 1;
    state.firstAttempt = now;
    state.lockedUntil = 0;
  } else {
    state.attempts += 1;
  }

  if (state.attempts >= MAX_FAILED_ATTEMPTS) {
    state.lockedUntil = now + LOCKOUT_DURATION_MS;
    console.warn(
      `🚨 [SECURITY LOCKOUT] Account (${maskStudentId(normId)}) locked for 15 minutes after ${state.attempts} failed login attempts.`,
    );
  }

  accountLockouts.set(normId, state);
  try {
    sqliteSaveAccountLockout(
      normId,
      state.attempts,
      state.firstAttempt,
      state.lockedUntil,
    );
  } catch {}
  return state;
}

/**
 * Resets failed attempts upon successful authentication.
 * @param {string} studentId
 */
export function recordSuccessfulLogin(studentId) {
  if (!studentId) return;
  const normId = String(studentId).trim().toLowerCase();
  accountLockouts.delete(normId);
  try {
    sqliteDeleteAccountLockout(normId);
  } catch {}
}

/**
 * Strips all credential hashes and sensitive internal metadata from a student record
 * before returning it in HTTP API responses.
 * Enforces OWASP API3:2023 (Broken Object Property Level Authorization) & NIST privacy rules.
 * @param {object} record
 * @returns {object}
 */
export function sanitizeStudentRecordForClient(record) {
  if (!record || typeof record !== "object") return record;
  const clientSafe = { ...record };
  delete clientSafe.authHash;
  delete clientSafe.password;
  delete clientSafe._encryptionVersion;
  return clientSafe;
}

/**
 * Signs a tamper-proof session token using HMAC-SHA256 with an anti-replay nonce (jti).
 * @param {object} payload
 * @param {number} [expiresInSeconds=604800] Default 7 days
 * @returns {string}
 */
export function signSessionToken(payload, expiresInSeconds = 7 * 24 * 3600) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    jti: crypto.randomUUID(),
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  };

  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(fullPayload));
  const message = `${encodedHeader}.${encodedPayload}`;

  const hmac = crypto.createHmac("sha256", getSessionSigningKey());
  hmac.update(message);
  const signature = base64url(hmac.digest());

  return `${message}.${signature}`;
}

/**
 * Verifies a signed session token.
 * Checks HMAC signature, expiration, and revocation status.
 * @param {string} token
 * @returns {object|null} Decoded payload or null if invalid/expired/revoked
 */
export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  if (isSessionTokenRevoked(token)) {
    return null; // Token was revoked
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  const message = `${encodedHeader}.${encodedPayload}`;

  const hmac = crypto.createHmac("sha256", getSessionSigningKey());
  hmac.update(message);
  const expectedSignature = base64url(hmac.digest());

  if (!timingSafeEqualStrings(signature, expectedSignature)) {
    return null;
  }

  try {
    const payload = JSON.parse(unbase64url(encodedPayload));
    const now = Math.floor(Date.now() / 1000);

    if (payload.exp && payload.exp < now) {
      return null; // Expired token
    }

    return payload;
  } catch {
    return null;
  }
}
