import { useEffect, useState, useRef, useCallback } from "react";
import { getBaseApiUrl } from "../services/apiClient";

export interface StreamEvent {
  type: string;
  payload: any;
  timestamp: string;
}

export interface UseRealtimeRegistrationStreamOptions {
  enabled?: boolean;
  maxRetries?: number;
  onSeatUpdate?: (data: any) => void;
  onConnected?: (data: any) => void;
  onError?: (errorCount: number) => void;
}

/**
 * Resilient Server-Sent Events (SSE) hook.
 * Streams real-time section seat openings and status events from PTUK backend.
 */
export function useRealtimeRegistrationStream(
  options: UseRealtimeRegistrationStreamOptions = {},
) {
  const {
    enabled = true,
    maxRetries = 10,
    onSeatUpdate,
    onConnected,
    onError,
  } = options;
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<StreamEvent | null>(null);
  const [errorCount, setErrorCount] = useState(0);
  const [reconnectTrigger, setReconnectTrigger] = useState(0);

  const onSeatUpdateRef = useRef(onSeatUpdate);
  const onConnectedRef = useRef(onConnected);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onSeatUpdateRef.current = onSeatUpdate;
    onConnectedRef.current = onConnected;
    onErrorRef.current = onError;
  });

  const reconnect = useCallback(() => {
    setReconnectTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    if (
      !enabled ||
      typeof window === "undefined" ||
      !("EventSource" in window)
    ) {
      setIsConnected(false);
      return;
    }

    let isMounted = true;
    let es: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let currentErrors = 0;

    const cleanupSource = () => {
      if (es) {
        es.close();
        es = null;
      }
      if (reconnectTimeout !== null) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
      }
    };

    function connect() {
      if (!isMounted) return;
      cleanupSource();

      try {
        const base = getBaseApiUrl();
        const streamUrl = `${base}/api/registration/stream`;
        es = new EventSource(streamUrl);

        es.addEventListener("connected", (event) => {
          if (!isMounted) return;
          setIsConnected(true);
          setErrorCount(0);
          currentErrors = 0;
          try {
            const data = JSON.parse((event as MessageEvent).data);
            setLastEvent({
              type: "connected",
              payload: data,
              timestamp: new Date().toISOString(),
            });
            onConnectedRef.current?.(data);
          } catch {
            // Ignore malformed JSON payload
          }
        });

        es.addEventListener("seat_update", (event) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse((event as MessageEvent).data);
            setLastEvent({
              type: "seat_update",
              payload: data,
              timestamp: new Date().toISOString(),
            });
            onSeatUpdateRef.current?.(data);
          } catch {
            // Ignore malformed JSON payload
          }
        });

        es.addEventListener("shutdown", () => {
          if (!isMounted) return;
          setIsConnected(false);
          cleanupSource();
        });

        es.onerror = () => {
          if (!isMounted) return;
          setIsConnected(false);
          currentErrors += 1;
          setErrorCount(currentErrors);
          onErrorRef.current?.(currentErrors);
          cleanupSource();

          if (currentErrors <= maxRetries) {
            const delay = Math.min(
              30000,
              3000 * Math.pow(1.5, currentErrors - 1),
            );
            reconnectTimeout = setTimeout(connect, delay);
          }
        };
      } catch {
        if (isMounted) {
          setIsConnected(false);
        }
      }
    }

    connect();

    return () => {
      isMounted = false;
      cleanupSource();
      setIsConnected(false);
    };
  }, [enabled, maxRetries, reconnectTrigger]);

  return { isConnected, lastEvent, errorCount, reconnect };
}
