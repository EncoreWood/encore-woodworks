import { toTesterEvent, federalHolidayEntries } from "@/lib/encoreCalendarRead";
import { matchesFilters } from "@/components/calendar/calendarFilters";
import { cleaningGridLabel } from "@/components/calendar/cleaningLabel";

// Adapter between the ordinary Calendar's own day events (src/pages/Calendar.jsx
// buildDayEvents: projects, installs, meetings, tasks, cleaning, time off,
// holidays, birthdays, manager rows, Google overlay) and the shared grids.
//
// It only reshapes what the Calendar already built for this viewer: no record is
// read here, no query runs, and nothing is written. The original event is kept
// on `source` so a click can open the Calendar's existing details and actions.

// The Google overlay keeps its own sky tone, the same colour its legend and day
// list already use, so it never reads as Encore data.
const GOOGLE_TONE = { accent: "#0284c7", tint: "#f0f9ff" };

export function toModernEvent(event, dateKey) {
  const shaped = toTesterEvent(event, dateKey);
  // Grid-only shortening for Bathroom Cleaning rows ("Cleaning · CH, JS").
  // `title` keeps the full names for the agenda, details, tooltips and the
  // accessible names; the grids fall back to it for every other kind.
  const displayTitle = cleaningGridLabel(event);
  const base = displayTitle ? { ...shaped, displayTitle } : shaped;
  if (event.kind === "google") {
    return {
      ...base,
      accent: GOOGLE_TONE.accent,
      tint: GOOGLE_TONE.tint,
      calendarLabel: "Google",
      source: event,
    };
  }
  return { ...base, source: event };
}

// The U.S. federal holiday layer: its own category, all day, and separate from
// the shop's CompanyHoliday rows (which stay the only thing that says closed or
// paid). Pure date arithmetic — no read, no storage.
export function federalModernEvents(dateKey, filters) {
  return federalHolidayEntries(dateKey)
    .filter((entry) => matchesFilters(entry, filters))
    .map((entry) => ({ ...toTesterEvent(entry, dateKey), source: entry }));
}