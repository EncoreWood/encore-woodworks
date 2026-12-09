import { toTesterEvent, federalHolidayEntries } from "@/lib/encoreCalendarRead";
import { matchesFilters } from "@/components/calendar/calendarFilters";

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
  if (event.kind === "google") {
    return {
      ...shaped,
      accent: GOOGLE_TONE.accent,
      tint: GOOGLE_TONE.tint,
      calendarLabel: "Google",
      source: event,
    };
  }
  return { ...shaped, source: event };
}

// The U.S. federal holiday layer: its own category, all day, and separate from
// the shop's CompanyHoliday rows (which stay the only thing that says closed or
// paid). Pure date arithmetic — no read, no storage.
export function federalModernEvents(dateKey, filters) {
  return federalHolidayEntries(dateKey)
    .filter((entry) => matchesFilters(entry, filters))
    .map((entry) => ({ ...toTesterEvent(entry, dateKey), source: entry }));
}