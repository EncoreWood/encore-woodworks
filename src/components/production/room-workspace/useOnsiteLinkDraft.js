import { useState } from "react";

// Memory only: failed-link details never enter browser storage or another entity.
// Explicit dismissal preserves the record id for a later retry of the same area.
const drafts = new Map();
const empty = () => ({
  step: "choose",
  form: { title: "", type: "missing", priority: "medium", notes: "", files: [] },
  created: null,
});

export default function useOnsiteLinkDraft(photoId, points) {
  const key = JSON.stringify([photoId, points]);
  const [state, setState] = useState(() => ({ key, value: drafts.get(key) || empty() }));
  const value = state.key === key ? state.value : drafts.get(key) || empty();
  const set = (field) => (next) => setState((previous) => {
    const current = previous.key === key ? previous.value : drafts.get(key) || empty();
    const updated = { ...current, [field]: typeof next === "function" ? next(current[field]) : next };
    drafts.set(key, updated);
    return { key, value: updated };
  });
  const clearDraft = () => { drafts.delete(key); setState({ key, value: empty() }); };
  return { ...value, setStep: set("step"), setForm: set("form"), setCreated: set("created"), clearDraft };
}