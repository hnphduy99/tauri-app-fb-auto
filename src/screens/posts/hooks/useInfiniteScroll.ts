import { useEffect, useRef } from "react";

/**
 * Calls `onReach` whenever the returned sentinel element is (or becomes) visible.
 * The observer is recreated when `onReach` changes, so a sentinel that is still on
 * screen after a page loads (short list) triggers the next load as well.
 */
export function useInfiniteScroll(onReach: () => void, enabled: boolean) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!enabled || !el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onReach();
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onReach, enabled]);

  return sentinelRef;
}
