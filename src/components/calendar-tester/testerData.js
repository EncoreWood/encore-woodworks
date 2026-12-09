import {
  addDays,
  addMonths,
  format,
  startOfWeek,
} from "date-fns";

// Calendars the tester can toggle. Muted, Encore-friendly accents (never Google's).
export const TESTER_CALENDARS = [
  { id: "shop", label: "Shop", accent: "#3b6fd4", tint: "#eaf1fd" },
  { id: "installs", label: "Installs", accent: "#b4663a", tint: "#fbeee6" },
  { id: "design", label: "Design", accent: "#2f8577", tint: "#e7f4f1" },
  { id: "tasks", label: "My tasks", accent: "#77609f", tint: "#f0ecf7" },
];

export const CALENDAR_BY_ID = TESTER_CALENDARS.reduce((map, cal) => {
  map[cal.id] = cal;
  return map;
}, {});

// Sample events resolve to their tester calendar. Current Encore events carry
// their own Encore tone, so the same grids can draw both.
export const eventTone = (item) => {
  if (item?.accent && item?.tint) {
    return { accent: item.accent, tint: item.tint, label: item.calendarLabel || "Encore" };
  }
  return CALENDAR_BY_ID[item?.calendar] || CALENDAR_BY_ID.shop;
};

export const HOUR_HEIGHT = 56;
export const PX_PER_MIN = HOUR_HEIGHT / 60;
export const DAY_MINUTES = 24 * 60;

/* ------------------------------- date helpers ------------------------------ */

export const toDateKey = (date) => format(date, "yyyy-MM-dd");

export const parseDateKey = (key) => {
  const [y, m, d] = String(key || "").split("-").map(Number);
  if (!y || !m || !d) return null;
  const parsed = new Date(y, m - 1, d);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const startOfWeekMonday = (date) => startOfWeek(date, { weekStartsOn: 1 });

export const weekDays = (date) =>
  Array.from({ length: 7 }, (_, i) => addDays(startOfWeekMonday(date), i));

/* ------------------------------- time helpers ------------------------------ */

export const minutesFromTime = (time) => {
  const [h, m] = String(time || "").split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
};

export const timeFromMinutes = (minutes) => {
  const clamped = Math.max(0, Math.min(DAY_MINUTES - 1, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

export const snapTo = (minutes, step = 15) => Math.round(minutes / step) * step;

export const formatTimeLabel = (time) => {
  const minutes = minutesFromTime(time);
  if (minutes == null) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export const formatTimeRange = (start, end) =>
  `${formatTimeLabel(start)} – ${formatTimeLabel(end)}`;

// Encore records carry a start time only, so a live event keeps its real label
// and never shows an invented end time.
export const displayTime = (item) =>
  item?.timeLabel || formatTimeLabel(item?.start) || "";

export const displayTimeRange = (item) =>
  item?.endKnown === false
    ? displayTime(item)
    : `${displayTime(item)} – ${formatTimeLabel(item?.end)}`;

export const eventDuration = (event) => {
  const start = minutesFromTime(event.start);
  const end = minutesFromTime(event.end);
  if (start == null || end == null) return 0;
  return Math.max(0, end - start);
};

export const sortDayEvents = (a, b) => {
  if (Boolean(a.allDay) !== Boolean(b.allDay)) return a.allDay ? -1 : 1;
  return (minutesFromTime(a.start) ?? 0) - (minutesFromTime(b.start) ?? 0);
};

/* --------------------------- overlap column layout -------------------------- */

// Places timed events side by side: overlapping events share a cluster and each
// gets its own column inside it.
export function layoutTimedEvents(events) {
  const items = events
    .map((event) => ({
      event,
      start: minutesFromTime(event.start),
      end: minutesFromTime(event.end),
    }))
    .filter((item) => item.start != null && item.end != null && item.end > item.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const positions = new Map();
  let cluster = [];
  let clusterEnd = -1;

  const flush = () => {
    const columnEnds = [];
    cluster.forEach((item) => {
      let column = columnEnds.findIndex((end) => end <= item.start);
      if (column === -1) {
        column = columnEnds.length;
        columnEnds.push(item.end);
      } else {
        columnEnds[column] = item.end;
      }
      positions.set(item.event.id, { col: column, cols: 1 });
    });
    const cols = Math.max(1, columnEnds.length);
    cluster.forEach((item) => {
      const current = positions.get(item.event.id);
      positions.set(item.event.id, { col: current.col, cols });
    });
    cluster = [];
    clusterEnd = -1;
  };

  items.forEach((item) => {
    if (cluster.length && item.start >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.end);
  });
  if (cluster.length) flush();

  return positions;
}

/* ------------------------------- view helpers ------------------------------ */

// Every viewport opens on Month. Day, Week and Schedule stay one tap away in the
// toolbar, and switching data source keeps whichever view and day are showing.
export const DEFAULT_TESTER_VIEW = "month";

export const shiftDate = (view, date, direction) => {
  if (view === "day") return addDays(date, direction);
  if (view === "month") return addMonths(date, direction);
  return addDays(date, direction * 7);
};

export function rangeTitle(view, date) {
  if (view === "day") return format(date, "EEEE, MMMM d");
  if (view === "month") return format(date, "MMMM yyyy");

  const start = startOfWeekMonday(date);
  const end = addDays(start, view === "week" ? 6 : 13);
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();

  if (sameMonth) return `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
  if (sameYear) return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
  return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
}

export function timezoneLabel() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const abbreviation = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    return abbreviation ? `Times in ${zone} (${abbreviation})` : `Times in ${zone}`;
  } catch {
    return "Times in your local zone";
  }
}

/* -------------------------------- fixtures -------------------------------- */

// Date-relative sample events: the current week plus two next-week entries so
// navigation and the Schedule view have something to show.
export function buildSampleEvents() {
  const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
  const day = (offset) => toDateKey(addDays(monday, offset));

  return [
    { id: "sample-1", calendar: "shop", title: "Morning standup", date: day(0), allDay: false, start: "08:00", end: "08:45", location: "Shop floor", notes: "Sample fixture." },
    { id: "sample-2", calendar: "shop", title: "Walkthrough — Maple Kitchen", date: day(1), allDay: false, start: "09:00", end: "10:30", location: "Maple St", notes: "" },
    { id: "sample-3", calendar: "tasks", title: "Order drawer slides", date: day(1), allDay: false, start: "13:00", end: "13:30", location: "Office", notes: "" },
    { id: "sample-4", calendar: "installs", title: "Cabinet install — Birch Ave", date: day(2), allDay: false, start: "07:00", end: "15:00", location: "214 Birch Ave", notes: "Crew of two." },
    { id: "sample-5", calendar: "design", title: "Finish review", date: day(2), allDay: false, start: "09:00", end: "10:30", location: "Design studio", notes: "" },
    { id: "sample-6", calendar: "shop", title: "Walkthrough — Oak Street", date: day(2), allDay: false, start: "09:30", end: "11:00", location: "Oak Street", notes: "" },
    { id: "sample-7", calendar: "tasks", title: "Drawer fronts due", date: day(3), allDay: true, start: null, end: null, location: "Shop floor", notes: "" },
    { id: "sample-8", calendar: "shop", title: "Install prep", date: day(3), allDay: false, start: "13:00", end: "14:30", location: "Shop floor", notes: "" },
    { id: "sample-9", calendar: "design", title: "Client selections", date: day(4), allDay: false, start: "10:00", end: "11:00", location: "Design studio", notes: "" },
    { id: "sample-10", calendar: "installs", title: "Punch list visit", date: day(5), allDay: false, start: "09:00", end: "12:00", location: "214 Birch Ave", notes: "" },
    { id: "sample-11", calendar: "installs", title: "Cabinet install — Cedar Loop", date: day(8), allDay: false, start: "08:00", end: "14:00", location: "Cedar Loop", notes: "" },
    { id: "sample-12", calendar: "design", title: "Finish review — Cedar Loop", date: day(9), allDay: false, start: "11:00", end: "12:00", location: "Design studio", notes: "" },
    { id: "sample-13", calendar: "tasks", title: "Drawer fronts due — Cedar Loop", date: day(11), allDay: true, start: null, end: null, location: "Shop floor", notes: "" },
  ];
}

/* ------------------------------- persistence ------------------------------- */

// Narrowly namespaced to this tester page, session-scoped, and never sent to Encore.
const STORAGE_KEY = "encore.calendarTester.sample.v1";

export function loadStoredEvents() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredEvents(events) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {
    // Storage can be unavailable (private mode); page state still works.
  }
}

export function clearStoredEvents() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}