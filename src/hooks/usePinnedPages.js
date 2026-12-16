import { useState } from "react";

const STORAGE_KEY = "pinnedNavPages";
const DEFAULTS_KEY = "pinnedNavPagesDefaults";
// Bump this when a page is added to the defaults below so existing browsers pick it up once.
const DEFAULTS_VERSION = "v3";
const DEFAULT_PINNED = ["ShopProduction", "Kanban", "Calendar", "MyAssignments"];

function loadPinned() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_PINNED;
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return DEFAULT_PINNED;
    const list = parsed.filter((p) => typeof p === "string");

    // One-time: add pages that became defaults after this list was saved,
    // right after the page they belong next to. Later unpinning still sticks.
    if (localStorage.getItem(DEFAULTS_KEY) !== DEFAULTS_VERSION) {
      const next = [...list];
      DEFAULT_PINNED.forEach((page) => {
        if (next.includes(page)) return;
        const after = DEFAULT_PINNED[DEFAULT_PINNED.indexOf(page) - 1];
        const at = after ? next.indexOf(after) : -1;
        next.splice(at === -1 ? next.length : at + 1, 0, page);
      });
      localStorage.setItem(DEFAULTS_KEY, DEFAULTS_VERSION);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    }

    return list;
  } catch {
    return DEFAULT_PINNED;
  }
}

/**
 * Pages the user keeps at the top of the nav. Stored per browser.
 */
export function usePinnedPages() {
  const [pinnedPages, setPinnedPages] = useState(loadPinned);

  const togglePin = (page) => {
    setPinnedPages((prev) => {
      const next = prev.includes(page)
        ? prev.filter((p) => p !== page)
        : [...prev, page];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage failures */
      }
      return next;
    });
  };

  const isPinned = (page) => pinnedPages.includes(page);

  return { pinnedPages, togglePin, isPinned };
}