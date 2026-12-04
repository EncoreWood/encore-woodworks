import { useCallback, useState } from "react";

const STORAGE_KEY = "productionStationStage";

/**
 * Station choice for the phone / tablet production queue. Remembered on this
 * device only — no new roles or database fields. "all" means the full board
 * (the option tablet leads get).
 */
export default function useStationStage(stageIds) {
  const read = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && (saved === "all" || stageIds.includes(saved))) return saved;
    } catch {}
    return stageIds[0];
  };

  const [stage, setStage] = useState(read);

  const select = useCallback((next) => {
    setStage(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch {}
  }, []);

  return [stage, select];
}