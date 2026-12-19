import React, { ComponentType, LazyExoticComponent } from "react";

/**
 * Resilient dynamic import wrapper for React.lazy.
 * Automatically handles transient network hiccups, Vite dev server restarts,
 * and stale chunk hashes between deployments.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
  interval = 800,
): LazyExoticComponent<T> {
  return React.lazy(
    () =>
      new Promise<{ default: T }>((resolve, reject) => {
        const attempt = (retriesLeft: number) => {
          factory()
            .then((mod) => {
              if (typeof window !== "undefined") {
                try {
                  const storageKey = `retry_chunk_${window.location.pathname}_${window.location.hash}`;
                  window.sessionStorage.removeItem(storageKey);
                } catch {
                  // Ignore storage access restrictions
                }
              }
              resolve(mod);
            })
            .catch((error: unknown) => {
              const errorMsg =
                error instanceof Error ? error.message : String(error);
              const isChunkError =
                errorMsg.includes(
                  "Failed to fetch dynamically imported module",
                ) ||
                errorMsg.includes("Loading chunk") ||
                errorMsg.includes("dynamically imported") ||
                errorMsg.includes("Importing a module script failed") ||
                errorMsg.includes("ChunkLoadError");

              if (retriesLeft > 0) {
                setTimeout(() => attempt(retriesLeft - 1), interval);
                return;
              }

              // In browser environments: stale chunk hashes or dev server restarts can be recovered
              // with a single hard page reload before giving up to the ErrorBoundary.
              if (isChunkError && typeof window !== "undefined") {
                try {
                  const storageKey = `retry_chunk_${window.location.pathname}_${window.location.hash}`;
                  const hasAutoReloaded =
                    window.sessionStorage.getItem(storageKey);
                  if (!hasAutoReloaded) {
                    window.sessionStorage.setItem(storageKey, "true");
                    window.location.reload();
                    return;
                  }
                  window.sessionStorage.removeItem(storageKey);
                } catch {
                  // Ignore storage access restrictions
                }
              }

              reject(error);
            });
        };

        attempt(retries);
      }),
  );
}
