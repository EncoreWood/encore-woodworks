import { addDays, format, startOfDay } from "date-fns";

// Client-side mapping for the read-only Google overlay. Display only: every
// Google event becomes the same normalized object the calendar already renders,
// plus a small `google` payload for the read-only detail dialog.
export const GOOGLE_CONNECTOR_ID = "6b19c13f8a02ac124210e9f7";

// Local midnight for a bare YYYY-MM-DD, so an all-day event never lands on the
// previous day in a timezone behind UTC ("phantom" date).
export function parseGoogleDateOnly(value) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

// RFC3339 dateTime carries its own offset, so the instant (and therefore the
// local day) is correct across DST changes.
export function parseGoogleDateTime(value) {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function googleEventBounds(event) {
  if (!event) return null;
  if (event.allDay) {
    const start = parseGoogleDateOnly(event.start);
    if (!start) return null;
    const end = parseGoogleDateOnly(event.end) || addDays(start, 1);
    return { allDay: true, start, endExclusive: end > start ? end : addDays(start, 1) };
  }
  const start = parseGoogleDateTime(event.start);
  if (!start) return null;
  const end = parseGoogleDateTime(event.end) || start;
  return { allDay: false, start, end };
}

// Which days of the grid an event occupies. All-day end is exclusive; a timed
// event ending exactly at midnight does not claim the next day.
export function expandGoogleEvent(event, maxDays = 14) {
  const bounds = googleEventBounds(event);
  if (!bounds) return [];
  const days = [];

  if (bounds.allDay) {
    let day = startOfDay(bounds.start);
    let guard = 0;
    while (day < bounds.endExclusive && guard < maxDays) {
      days.push({ day: format(day, "yyyy-MM-dd"), allDay: true });
      day = addDays(day, 1);
      guard += 1;
    }
    if (days.length === 0) {
      days.push({ day: format(startOfDay(bounds.start), "yyyy-MM-dd"), allDay: true });
    }
    return days;
  }

  const effectiveEnd = bounds.end > bounds.start ? new Date(bounds.end.getTime() - 1000) : bounds.end;
  let day = startOfDay(bounds.start);
  const lastDay = startOfDay(effectiveEnd);
  let guard = 0;
  while (day <= lastDay && guard < maxDays) {
    days.push({ day: format(day, "yyyy-MM-dd"), allDay: false, start: bounds.start, end: bounds.end });
    day = addDays(day, 1);
    guard += 1;
  }
  return days;
}

// day key -> overlay events for that day
export function buildGoogleDayMap(events) {
  const map = {};
  for (const event of events || []) {
    for (const occurrence of expandGoogleEvent(event)) {
      if (!map[occurrence.day]) map[occurrence.day] = [];
      map[occurrence.day].push({ ...event, ...occurrence });
    }
  }
  return map;
}

export function toCalendarEvent(event) {
  const allDay = !!event.allDay;
  const start = event.start instanceof Date ? event.start : parseGoogleDateTime(event.start);
  const end = event.end instanceof Date ? event.end : parseGoogleDateTime(event.end);
  return {
    key: `google-${event.id}-${event.day}`,
    kind: "google",
    filterKeys: ["google"],
    category: "Google",
    title: event.title || "Busy",
    time: allDay || !start ? null : format(start, "h:mm a"),
    timeMinutes: allDay || !start ? null : start.getHours() * 60 + start.getMinutes(),
    google: {
      start: allDay ? parseGoogleDateOnly(event.start) : start,
      end: allDay ? parseGoogleDateOnly(event.end) : end,
      allDay,
      link: event.link || null,
    },
  };
}

// UI-only allowlist. The server holds the authoritative copy and re-checks every
// call, so this only decides whether a Google control is drawn at all. No admin
// bypass: a role is never consulted.
export const PILOT_ALLOWLIST = ["ben@encorewood.com"];

export const normalizeIdentity = (email) => String(email || "").trim().toLowerCase();

export function isPilotIdentity(email) {
  const id = normalizeIdentity(email);
  return id !== "" && PILOT_ALLOWLIST.includes(id);
}

// A Google control is drawn only for the pilot identity, and only once the
// status has settled. Loading/unknown, disabled and signed-out stay hidden.
export function shouldShowGoogleControl(eligible, status) {
  if (!eligible) return false;
  return status !== "unknown" && status !== "disabled" && status !== "signed_out";
}

// In-memory fetch key: owner + visible window. A different person or a moved
// range must refetch; the same pair must not.
export function overlayCacheKey(email, startIso, endIso) {
  return `${String(email || "").trim().toLowerCase()}|${startIso}|${endIso}`;
}

// A response only lands if it belongs to the request still on screen.
export function isCurrentResponse(responseId, currentId) {
  return responseId === currentId;
}

// The server enforces the same cap; the menu stops at it so a checked box
// always means "its events were actually requested".
export const MAX_SELECTED_CALENDARS = 8;

// What the menu counts as selected: nothing chosen yet means the primary
// calendar, exactly what the server reads by default.
export function selectedCalendarIds(selection) {
  if (!Array.isArray(selection)) return ["primary"];
  return selection.filter((id) => typeof id === "string" && id !== "");
}

// Compact overlay status. "Connected" only means the Google account is linked;
// this line is the one that says whether anything was actually fetched.
export function googleOverlaySummaryText({ state, count, rangeLabel, partial }) {
  const range = rangeLabel ? ` for ${rangeLabel}` : "";
  if (state === "loading") return `Loading Google events${range}...`;
  if (state === "error") return `Couldn't load Google events${range}.`;
  if (state === "ok") {
    const total = Number.isFinite(count) ? count : 0;
    const base = `${total} Google event${total === 1 ? "" : "s"}${range}`;
    return partial ? `${base} · some calendars couldn't be read` : base;
  }
  return "Not loaded yet.";
}

// All-day entries first, then timed entries in chronological order.
export function sortDayEvents(a, b) {
  const at = a.timeMinutes ?? null;
  const bt = b.timeMinutes ?? null;
  if (at === null && bt === null) return 0;
  if (at === null) return -1;
  if (bt === null) return 1;
  return at - bt;
}