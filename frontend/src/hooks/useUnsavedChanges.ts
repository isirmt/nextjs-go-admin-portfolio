"use client";
import { useCallback, useEffect, useState } from "react";
import { retainUnsavedHistoryGuard } from "@/lib/unsavedHistoryGuard";

const message = "保存されていない変更があります。破棄しますか？";
export default function useUnsavedChanges(value: unknown, ready = true) {
  const snapshot = JSON.stringify(value);
  const [baseline, setBaseline] = useState<string | null>(
    ready ? snapshot : null,
  );
  if (ready && baseline === null) setBaseline(snapshot);
  const isDirty = ready && baseline !== null && baseline !== snapshot;
  const markSaved = useCallback((savedValue: unknown) => {
    setBaseline(JSON.stringify(savedValue));
  }, []);
  useEffect(() => {
    if (!isDirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      )
        return;
      const destination = new URL(link.href, window.location.href);
      if (
        destination.origin !== window.location.origin ||
        (destination.pathname === window.location.pathname &&
          destination.search === window.location.search)
      )
        return;
      if (!window.confirm(message)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const releaseHistoryGuard = retainUnsavedHistoryGuard(() =>
      window.confirm(message),
    );
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      releaseHistoryGuard();
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [isDirty]);
  return { isDirty, markSaved };
}
