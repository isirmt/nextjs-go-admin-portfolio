import { useHeroDeck, useHeroScene } from "@/components/hero/deck";
import { useEffect, useState, type RefObject } from "react";

export function useRealtimeWorldVisibility(
  containerRef: RefObject<HTMLDivElement | null>,
) {
  const { isCurrent } = useHeroScene();
  const { isTransitioning } = useHeroDeck();
  const [isVisible, setIsVisible] = useState(true);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);

  useEffect(() => {
    const updateVisibility = () => setIsDocumentVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () =>
      document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new IntersectionObserver(([entry]) =>
      setIsVisible(entry.isIntersecting),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);

  return isVisible && isDocumentVisible && (isCurrent || isTransitioning);
}
