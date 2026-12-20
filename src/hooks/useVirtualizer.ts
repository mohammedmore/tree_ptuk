import { useState, useEffect, useRef, useMemo, useCallback } from "react";

export interface VirtualItem {
  index: number;
  offsetTop: number;
  size: number;
}

export interface UseVirtualizerOptions {
  count: number;
  estimateSize: (index: number) => number;
  overscan?: number;
  containerRef?: React.RefObject<HTMLElement | null>;
  useWindowScroll?: boolean;
}

export interface VirtualizerResult {
  virtualItems: VirtualItem[];
  totalHeight: number;
  startIndex: number;
  endIndex: number;
  paddingTop: number;
  paddingBottom: number;
  isScrolling: boolean;
}

/**
 * High-performance virtual scrolling hook designed to maintain 60 FPS
 * on mobile and desktop by rendering only visible DOM nodes.
 */
export function useVirtualizer({
  count,
  estimateSize,
  overscan = 5,
  containerRef,
  useWindowScroll = true,
}: UseVirtualizerOptions): VirtualizerResult {
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(
    typeof window !== "undefined" ? window.innerHeight : 800,
  );
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  const safeCount = Math.max(0, count);

  // Compute cumulative offset positions and item sizes
  const { offsets, sizes, totalHeight } = useMemo(() => {
    const offsets = new Array<number>(safeCount);
    const sizes = new Array<number>(safeCount);
    let currentOffset = 0;

    for (let i = 0; i < safeCount; i++) {
      offsets[i] = currentOffset;
      const rawSize = estimateSize(i);
      const size = Number.isFinite(rawSize) && rawSize > 0 ? rawSize : 0;
      sizes[i] = size;
      currentOffset += size;
    }

    return { offsets, sizes, totalHeight: currentOffset };
  }, [safeCount, estimateSize]);

  // Track container offset relative to page if using window scroll
  const getContainerOffsetTop = useCallback((): number => {
    if (!useWindowScroll || !containerRef?.current) return 0;
    const rect = containerRef.current.getBoundingClientRect();
    return window.scrollY + rect.top;
  }, [useWindowScroll, containerRef]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleScroll = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }

      rafRef.current = requestAnimationFrame(() => {
        setIsScrolling(true);
        if (scrollTimeoutRef.current) {
          clearTimeout(scrollTimeoutRef.current);
        }
        scrollTimeoutRef.current = setTimeout(() => {
          setIsScrolling(false);
        }, 150);

        if (useWindowScroll) {
          const containerOffset = getContainerOffsetTop();
          const relativeScroll = Math.max(0, window.scrollY - containerOffset);
          setScrollTop(relativeScroll);
          setViewportHeight(window.innerHeight);
        } else if (containerRef?.current) {
          setScrollTop(containerRef.current.scrollTop);
          setViewportHeight(containerRef.current.clientHeight);
        }
      });
    };

    const target: EventTarget = useWindowScroll
      ? window
      : containerRef?.current || window;
    target.addEventListener("scroll", handleScroll as EventListener, {
      passive: true,
    });
    window.addEventListener("resize", handleScroll, { passive: true });

    handleScroll();

    return () => {
      target.removeEventListener("scroll", handleScroll as EventListener);
      window.removeEventListener("resize", handleScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, [useWindowScroll, containerRef, getContainerOffsetTop]);

  // Binary search to find start index
  const startIndex = useMemo(() => {
    if (safeCount === 0) return 0;
    let low = 0;
    let high = safeCount - 1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const offset = offsets[mid] ?? 0;
      const size = sizes[mid] ?? 0;
      const endOffset = offset + size;

      if (endOffset >= scrollTop) {
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }

    return Math.max(0, Math.min(safeCount - 1, low - overscan));
  }, [safeCount, offsets, sizes, scrollTop, overscan]);

  // Find end index
  const endIndex = useMemo(() => {
    if (safeCount === 0) return 0;
    const bottomBound = scrollTop + viewportHeight;
    let idx = startIndex;

    while (idx < safeCount && (offsets[idx] ?? 0) < bottomBound) {
      idx++;
    }

    return Math.min(safeCount - 1, idx + overscan);
  }, [safeCount, offsets, scrollTop, viewportHeight, startIndex, overscan]);

  // Calculate virtual slice
  const virtualItems = useMemo(() => {
    if (safeCount === 0) return [];
    const items: VirtualItem[] = [];
    for (let i = startIndex; i <= endIndex; i++) {
      items.push({
        index: i,
        offsetTop: offsets[i] ?? 0,
        size: sizes[i] ?? 0,
      });
    }
    return items;
  }, [startIndex, endIndex, offsets, sizes, safeCount]);

  const firstItem = virtualItems[0];
  const lastItem = virtualItems[virtualItems.length - 1];

  const paddingTop = firstItem ? (offsets[firstItem.index] ?? 0) : 0;
  const paddingBottom = lastItem
    ? totalHeight -
      ((offsets[lastItem.index] ?? 0) + (sizes[lastItem.index] ?? 0))
    : 0;

  return {
    virtualItems,
    totalHeight,
    startIndex,
    endIndex,
    paddingTop: Math.max(0, paddingTop),
    paddingBottom: Math.max(0, paddingBottom),
    isScrolling,
  };
}
