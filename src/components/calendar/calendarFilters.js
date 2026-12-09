// The calendar's single multi-select filter list. Every id maps to event types
// that already exist on the calendar — no invented categories.
export const CALENDAR_FILTERS = [
  { id: "projects", label: "Projects" },
  { id: "installs", label: "Installs" },
  { id: "deliveries", label: "Deliveries" },
  { id: "meetings", label: "Meetings" },
  { id: "tasks", label: "Tasks" },
  { id: "presenter", label: "Presenters" },
  { id: "cleaning", label: "Cleaning" },
  { id: "vacations", label: "Time off" },
  { id: "birthdays", label: "Birthdays" },
  { id: "holidays", label: "Holidays" },
];

export const filterLabel = (id) => CALENDAR_FILTERS.find((f) => f.id === id)?.label || id;

// An empty selection means "everything" — the same default the old single
// "All Events" filter had.
export const matchesFilters = (ev, active) =>
  !active || active.size === 0 || (ev.filterKeys || []).some((k) => active.has(k));

// The read-only Google overlay has its own on/off switch, and no entry in this
// list, so an Encore type filter must never hide it (and it never leaks into
// the Encore types).
export const matchesDayFilters = (ev, active) =>
  ev?.kind === "google" ? true : matchesFilters(ev, active);