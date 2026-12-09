// Display-only label for Bathroom Cleaning rows in the calendar grids.
//
// The event keeps its real title (the assigned people's full names) for the
// day agenda, details, tooltips, search and screen readers. This module only
// shortens the chip text to "Cleaning · CH, JS".

// A token that is already initials, e.g. "CH" or "JS", is used as entered
// instead of being guessed at again.
const ALREADY_INITIALS = /^[A-Z]{1,3}$/;

export function nameInitials(name) {
  const value = String(name || "").trim();
  if (!value) return "";
  if (ALREADY_INITIALS.test(value)) return value;
  const parts = value.split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

// Initials in the order the people are assigned, e.g. "CH, JS".
export function cleaningInitials(names) {
  return (names || [])
    .map(nameInitials)
    .filter(Boolean)
    .join(", ");
}

// Only cleaning rows get a label; every other kind returns null and keeps its
// own title. A row with no names reads "Cleaning" on its own.
export function cleaningGridLabel(ev) {
  if (!ev || (ev.kind !== "cleaning" && ev.kind !== "cleaningWeek")) return null;
  const title = String(ev.title || "").trim();
  if (!title || title.toLowerCase() === "cleaning") return "Cleaning";
  const initials = cleaningInitials(title.split(","));
  return initials ? `Cleaning · ${initials}` : "Cleaning";
}