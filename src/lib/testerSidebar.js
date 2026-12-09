// The collapsed Event types row: one short summary instead of ten checkboxes.
// The choices themselves live in the page, so collapsing never clears them.
export function eventTypeSummary(filters) {
  const count = filters ? filters.size : 0;
  if (count === 0) return "All types";
  return `${count} selected`;
}