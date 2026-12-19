import {
  sqliteRevokeToken,
  sqliteIsTokenRevoked,
  sqliteGetRevokedTokens,
  sqliteGetLockout,
  sqliteSetLockout,
  sqliteClearLockout,
  sqliteSaveAccountLockout,
  sqliteGetAccountLockouts,
  sqliteDeleteAccountLockout,
  sqlitePruneExpiredSecurityState,
} from "../sqliteDb.js";

export class SecurityStateRepository {
  revokeToken(signature, expiresAt) {
    sqliteRevokeToken(signature, expiresAt);
  }

  isTokenRevoked(signature) {
    return sqliteIsTokenRevoked(signature);
  }

  getRevokedTokens() {
    return sqliteGetRevokedTokens();
  }

  getLockout(studentId) {
    return sqliteGetLockout(studentId);
  }

  setLockout(studentId, lockoutData) {
    sqliteSetLockout(studentId, lockoutData);
  }

  saveAccountLockout(studentId, attempts, firstAttemptAt, lockedUntil) {
    sqliteSaveAccountLockout(studentId, attempts, firstAttemptAt, lockedUntil);
  }

  getAccountLockouts() {
    return sqliteGetAccountLockouts();
  }

  clearLockout(studentId) {
    sqliteClearLockout(studentId);
  }

  deleteAccountLockout(studentId) {
    sqliteDeleteAccountLockout(studentId);
  }

  pruneExpiredSecurityState() {
    sqlitePruneExpiredSecurityState();
  }
}
