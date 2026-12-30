"use client";

const historyKey = "__consoleUnsavedGuard";
let users = 0;
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;
let entryId: string | null = null;
let restoring = false;
let leaving = false;
let confirmLeave: (() => boolean) | null = null;

function onPopState(event: PopStateEvent) {
  if (restoring) {
    restoring = false;
    event.stopImmediatePropagation();
    return;
  }
  if (leaving || !entryId || event.state?.[historyKey] === entryId) return;

  event.stopImmediatePropagation();
  if (confirmLeave?.()) {
    leaving = true;
    window.history.back();
  } else {
    restoring = true;
    window.history.forward();
  }
}

export function retainUnsavedHistoryGuard(confirm: () => boolean) {
  users += 1;
  if (cleanupTimer !== null) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }
  if (users === 1 && entryId === null) {
    entryId = crypto.randomUUID();
    restoring = false;
    leaving = false;
    confirmLeave = confirm;
    window.history.pushState(
      { ...window.history.state, [historyKey]: entryId },
      "",
      window.location.href,
    );
    window.addEventListener("popstate", onPopState, true);
  }
  return () => {
    users -= 1;
    if (users !== 0) return;
    cleanupTimer = setTimeout(() => {
      cleanupTimer = null;
      if (users !== 0) return;
      window.removeEventListener("popstate", onPopState, true);
      if (!leaving && window.history.state?.[historyKey] === entryId) {
        window.history.back();
      }
      entryId = null;
      confirmLeave = null;
      restoring = false;
      leaving = false;
    }, 0);
  };
}
