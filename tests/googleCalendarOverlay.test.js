// Synthetic tests for the client-side Google overlay mapping.
// Run in the shop's timezone so DST and phantom-date behaviour is deterministic:
//
//   TZ=America/Denver node tests/googleCalendarOverlay.test.js

import assert from "node:assert/strict";
import { format } from "date-fns";
import {
  buildGoogleDayMap,
  expandGoogleEvent,
  googleEventBounds,
  isCurrentResponse,
  isPilotIdentity,
  overlayCacheKey,
  parseGoogleDateOnly,
  shouldShowGoogleControl,
  sortDayEvents,
  toCalendarEvent,
} from "../src/lib/googleCalendarOverlay.js";

// --- phantom dates --------------------------------------------------------
{
  const parsed = parseGoogleDateOnly("2026-12-09");
  assert.equal(format(parsed, "yyyy-MM-dd"), "2026-12-09");
  assert.equal(parsed.getHours(), 0);
}

// --- all-day end is exclusive --------------------------------------------
{
  const days = expandGoogleEvent({ id: "h1", allDay: true, start: "2026-12-24", end: "2026-12-27" });
  assert.deepEqual(days.map((d) => d.day), ["2026-12-24", "2026-12-25", "2026-12-26"]);
}
{
  // A single all-day event (end = start + 1) occupies exactly one day.
  const days = expandGoogleEvent({ id: "h2", allDay: true, start: "2026-12-09", end: "2026-12-10" });
  assert.deepEqual(days.map((d) => d.day), ["2026-12-09"]);
}
{
  // Malformed / missing end still shows on its start day, never nowhere.
  const days = expandGoogleEvent({ id: "h3", allDay: true, start: "2026-12-09", end: "2026-12-09" });
  assert.deepEqual(days.map((d) => d.day), ["2026-12-09"]);
}

// --- timed events: offsets, midnight, multi-day --------------------------
{
  const days = expandGoogleEvent({
    id: "t1",
    start: "2026-12-09T09:00:00-07:00",
    end: "2026-12-09T10:00:00-07:00",
  });
  assert.deepEqual(days.map((d) => d.day), ["2026-12-09"]);
  assert.equal(days[0].start.getHours(), 9);
}
{
  // Ending exactly at midnight does not claim the next day.
  const days = expandGoogleEvent({
    id: "t2",
    start: "2026-12-09T22:00:00-07:00",
    end: "2026-12-10T00:00:00-07:00",
  });
  assert.deepEqual(days.map((d) => d.day), ["2026-12-09"]);
}
{
  const days = expandGoogleEvent({
    id: "t3",
    start: "2026-12-09T22:00:00-07:00",
    end: "2026-12-10T01:00:00-07:00",
  });
  assert.deepEqual(days.map((d) => d.day), ["2026-12-09", "2026-12-10"]);
}

// --- DST crossings (America/Denver) --------------------------------------
{
  // Fall back: 2026-11-01. Both 01:30 offsets are the repeated hour, same local day.
  const mdt = googleEventBounds({ id: "d1", start: "2026-11-01T01:30:00-07:00", end: "2026-11-01T02:30:00-07:00" });
  const mst = googleEventBounds({ id: "d2", start: "2026-11-01T01:30:00-06:00", end: "2026-11-01T02:30:00-06:00" });
  assert.equal(format(mdt.start, "yyyy-MM-dd HH:mm"), "2026-11-01 01:30");
  assert.equal(format(mst.start, "yyyy-MM-dd HH:mm"), "2026-11-01 01:30");
  assert.deepEqual(expandGoogleEvent({ id: "d1", start: "2026-11-01T01:30:00-07:00", end: "2026-11-01T02:30:00-07:00" }).map((d) => d.day), ["2026-11-01"]);
}
{
  // Spring forward: 2026-03-08. A 09:00 MDT meeting stays on the 8th at 09:00.
  const days = expandGoogleEvent({ id: "d3", start: "2026-03-08T09:00:00-06:00", end: "2026-03-08T10:00:00-06:00" });
  assert.deepEqual(days.map((d) => d.day), ["2026-03-08"]);
  assert.equal(format(days[0].start, "HH:mm"), "09:00");
}
{
  // A UTC-stamped instance just after local midnight lands on the right local day.
  const days = expandGoogleEvent({ id: "d4", start: "2026-03-08T07:30:00Z", end: "2026-03-08T08:30:00Z" });
  assert.deepEqual(days.map((d) => d.day), ["2026-03-08"]);
  assert.equal(format(days[0].start, "HH:mm"), "00:30");
}

// --- recurring instances -------------------------------------------------
{
  // singleEvents=true returns each instance with its own id; both must survive.
  const map = buildGoogleDayMap([
    { id: "rec_20261201T170000Z", title: "Weekly", start: "2026-12-01T10:00:00-07:00", end: "2026-12-01T11:00:00-07:00", allDay: false },
    { id: "rec_20261208T170000Z", title: "Weekly", start: "2026-12-08T10:00:00-07:00", end: "2026-12-08T11:00:00-07:00", allDay: false },
  ]);
  assert.equal(map["2026-12-01"].length, 1);
  assert.equal(map["2026-12-08"].length, 1);
  assert.notEqual(map["2026-12-01"][0].id, map["2026-12-08"][0].id);
}

// --- calendar event shape + ordering -------------------------------------
{
  const map = buildGoogleDayMap([
    { id: "all", title: "Holiday", start: "2026-12-09", end: "2026-12-10", allDay: true },
    { id: "late", title: "Late", start: "2026-12-09T15:00:00-07:00", end: "2026-12-09T16:00:00-07:00", allDay: false, link: "https://www.google.com/calendar/event?eid=late" },
    { id: "early", title: "Early", start: "2026-12-09T08:00:00-07:00", end: "2026-12-09T09:00:00-07:00", allDay: false },
  ]);
  const events = map["2026-12-09"].map(toCalendarEvent).sort(sortDayEvents);
  assert.deepEqual(events.map((e) => e.title), ["Holiday", "Early", "Late"]);
  assert.equal(events[0].time, null);
  assert.equal(events[1].time, "8:00 AM");
  assert.equal(events[1].timeMinutes, 480);
  assert.equal(events[1].kind, "google");
  assert.deepEqual(events[1].filterKeys, ["google"]);
  assert.equal(events[1].category, "Google");
  assert.equal(events[2].google.link, "https://www.google.com/calendar/event?eid=late");
  // Keys are unique per event per day so grid and list never collide.
  assert.equal(new Set(events.map((e) => e.key)).size, 3);
}

// --- disconnect / empty payload -----------------------------------------
{
  assert.deepEqual(buildGoogleDayMap([]), {});
  assert.deepEqual(buildGoogleDayMap(null), {});
  assert.deepEqual(expandGoogleEvent({ id: "broken" }), []);
}

// --- in-memory keys + stale-response guard ------------------------------
{
  const a = overlayCacheKey("Ben@EncoreWood.com", "2026-12-01T07:00:00.000Z", "2026-12-31T07:00:00.000Z");
  const b = overlayCacheKey("ben@encorewood.com", "2026-12-01T07:00:00.000Z", "2026-12-31T07:00:00.000Z");
  assert.equal(a, b, "the same owner with different casing is one cache entry");

  const other = overlayCacheKey("mitch@encorewood.com", "2026-12-01T07:00:00.000Z", "2026-12-31T07:00:00.000Z");
  assert.notEqual(a, other, "a different signed-in person never reuses another's data");

  const nextMonth = overlayCacheKey("ben@encorewood.com", "2027-01-01T07:00:00.000Z", "2027-01-31T07:00:00.000Z");
  assert.notEqual(a, nextMonth, "a moved visible range refetches");

  // Disconnect / account switch clears the key, so the same window reloads.
  assert.equal(overlayCacheKey("", "", ""), "||");

  // Only the newest in-flight request may write state.
  assert.equal(isCurrentResponse(4, 4), true);
  assert.equal(isCurrentResponse(3, 4), false);
}

// --- identity gate for the UI (no role is ever consulted) ---------------
{
  assert.equal(isPilotIdentity("ben@encorewood.com"), true);
  assert.equal(isPilotIdentity("  Ben@EncoreWood.com "), true);
  assert.equal(isPilotIdentity("team@encorewood.com"), false);
  assert.equal(isPilotIdentity("shop@encorewood.com"), false);
  assert.equal(isPilotIdentity("mitch@encorewood.com"), false);
  assert.equal(isPilotIdentity("ben@encorewood.com.evil.com"), false);
  assert.equal(isPilotIdentity("ben@encorewood.co"), false);
  assert.equal(isPilotIdentity(""), false);
  assert.equal(isPilotIdentity(null), false);
  assert.equal(isPilotIdentity(undefined), false);
}

// --- when a Google control may be drawn --------------------------------
{
  // Shared logins and everyone else: never, whatever the server said.
  for (const status of ["connected", "not_connected", "unavailable", "unknown", "disabled"]) {
    assert.equal(shouldShowGoogleControl(false, status), false);
  }
  // Eligible identity: hidden while loading, and hidden if the server refuses.
  assert.equal(shouldShowGoogleControl(true, "unknown"), false);
  assert.equal(shouldShowGoogleControl(true, "disabled"), false);
  assert.equal(shouldShowGoogleControl(true, "signed_out"), false);
  // Eligible identity with a settled status.
  assert.equal(shouldShowGoogleControl(true, "connected"), true);
  assert.equal(shouldShowGoogleControl(true, "not_connected"), true);
  assert.equal(shouldShowGoogleControl(true, "revoked"), true);
  assert.equal(shouldShowGoogleControl(true, "unavailable"), true);
}

console.log("googleCalendarOverlay: all assertions passed");