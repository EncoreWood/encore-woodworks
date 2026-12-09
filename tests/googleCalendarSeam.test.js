// Regression tests for the Google overlay at its real integration seam: the
// request handler that the function runs (signed-in user -> identity gate ->
// Google fetch -> shaped response), plus the client mapping that renders it.
// No real Google account, token or event is touched: the connection getter and
// fetch are injected.
//
//   TZ=America/Denver node tests/googleCalendarSeam.test.js

import assert from "node:assert/strict";
import { handleGoogleOverlay } from "../base44/shared/googleCalendarOverlayHandler.js";
import {
  buildGoogleDayMap,
  googleOverlaySummaryText,
  selectedCalendarIds,
  sortDayEvents,
  toCalendarEvent,
} from "../src/lib/googleCalendarOverlay.js";
import { matchesDayFilters } from "../src/components/calendar/calendarFilters.js";
import { EVENT_TONE } from "../src/components/calendar/calendarTones.js";

const PILOT = "ben@encorewood.com";
// Exactly the window the Calendar page asks for in Month view, December 2026,
// America/Denver (whole weeks, so leading/trailing cells are covered).
const DEC = { start: "2026-11-29T07:00:00.000Z", end: "2027-01-03T06:59:59.999Z" };
const SECONDARY = "family@group.calendar.google.com";

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const rawEvent = (id, day = "2026-12-09", summary = "Shop walk") => ({
  id,
  iCalUID: `${id}@google.com`,
  summary,
  start: { dateTime: `${day}T09:00:00-07:00` },
  end: { dateTime: `${day}T10:00:00-07:00` },
  attendees: [{ email: "secret@example.com" }],
  location: "Private",
  description: "private notes",
});

// A fake Google: userinfo, paginated calendarList, per-calendar event pages.
function makeWorld({
  info = { email: PILOT, verified_email: true },
  calendarPages = [[]],
  events = {},
  token = "token-a",
} = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, auth: options?.headers?.Authorization });

    if (url.includes("/oauth2/v2/userinfo")) return jsonResponse(info);

    if (url.includes("/users/me/calendarList")) {
      const page = url.includes("pageToken=") ? Number(new URL(url).searchParams.get("pageToken")) : 0;
      const items = calendarPages[page] || [];
      const next = page + 1 < calendarPages.length ? String(page + 1) : undefined;
      return jsonResponse({ items, ...(next ? { nextPageToken: next } : {}) });
    }

    const match = /\/calendars\/([^/]+)\/events/.exec(url);
    const id = decodeURIComponent(match ? match[1] : "");
    const spec = events[id];
    if (!spec) return jsonResponse({ items: [] });
    if (typeof spec === "function") return spec(url);
    if (spec.status) return jsonResponse({ error: "upstream" }, spec.status);
    return jsonResponse({ items: spec.items || [], ...(spec.nextPageToken ? { nextPageToken: spec.nextPageToken } : {}) });
  };
  const deps = { getAccessToken: async () => ({ accessToken: token }), fetchImpl };
  return { calls, deps };
}

const eventCalls = (calls) => calls.filter((c) => /\/calendars\/[^/]+\/events/.test(c.url));
const listCalls = (calls) => calls.filter((c) => c.url.includes("/users/me/calendarList"));
const calledCalendars = (calls) =>
  eventCalls(calls).map((c) => decodeURIComponent(/\/calendars\/([^/]+)\/events/.exec(c.url)[1]));

// --- signed out, shared login, wrong account ----------------------------
{
  const world = makeWorld();
  const res = await handleGoogleOverlay({ user: null, body: { ...DEC }, deps: world.deps });
  assert.equal(res.http, 401);
  assert.equal(res.body.status, "signed_out");
  assert.equal(world.calls.length, 0);
}
{
  // A shared/shop login is refused before any network call, and a client-supplied
  // email in the body never stands in for the signed-in identity.
  const world = makeWorld({ events: { primary: { items: [rawEvent("a")] } } });
  const res = await handleGoogleOverlay({
    user: { email: "team@encorewood.com" },
    body: { ...DEC, email: PILOT, appEmail: PILOT, calendarIds: ["primary"] },
    deps: world.deps,
  });
  assert.equal(res.body.status, "disabled");
  assert.deepEqual(res.body.events, []);
  assert.equal(world.calls.length, 0, "no Google request for a shared login");
}
{
  // The pilot's own login, but the connected Google account is someone else:
  // mismatch, and not one event request.
  const world = makeWorld({ info: { email: "someone.else@gmail.com", verified_email: true } });
  const res = await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC }, deps: world.deps });
  assert.equal(res.body.status, "mismatch");
  assert.equal(eventCalls(world.calls).length, 0);
}

// --- primary only by default, and it renders ------------------------------
{
  const world = makeWorld({
    calendarPages: [[{ id: PILOT, primary: true, accessRole: "owner", summary: PILOT }]],
    events: { primary: { items: [rawEvent("evt-primary")] }, [SECONDARY]: { items: [rawEvent("evt-secondary")] } },
  });

  const res = await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC }, deps: world.deps });
  assert.equal(res.body.status, "connected");
  assert.deepEqual(res.body.events.map((e) => e.id), ["evt-primary"]);
  assert.deepEqual(calledCalendars(world.calls), ["primary"], "only the primary calendar is read by default");
  assert.equal(listCalls(world.calls).length, 0, "no calendar list needed for the default selection");

  // What the grid does with it: one blue Google entry on December 9.
  const day = (buildGoogleDayMap(res.body.events)["2026-12-09"] || []).map(toCalendarEvent).sort(sortDayEvents);
  assert.equal(day.length, 1);
  assert.equal(day[0].kind, "google");
  assert.equal(day[0].title, "Shop walk");
  assert.equal(day[0].time, "9:00 AM");
  assert.equal(EVENT_TONE.google.dot, "bg-sky-500");
  // Nothing private from the upstream payload reaches the browser.
  assert.equal(JSON.stringify(res.body).includes("secret@example.com"), false);
  assert.equal(JSON.stringify(res.body).includes("private notes"), false);
}

// --- a second calendar is invisible until it is explicitly selected -------
{
  const world = makeWorld({
    calendarPages: [
      [
        { id: PILOT, primary: true, accessRole: "owner", summary: PILOT },
        { id: SECONDARY, accessRole: "reader", summary: "Family" },
      ],
    ],
    events: { primary: { items: [rawEvent("evt-primary")] }, [SECONDARY]: { items: [rawEvent("evt-secondary")] } },
  });

  const before = await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC }, deps: world.deps });
  assert.deepEqual(before.body.events.map((e) => e.id), ["evt-primary"]);
  assert.equal(calledCalendars(world.calls).includes(SECONDARY), false, "secondary never read on its own");

  const after = await handleGoogleOverlay({
    user: { email: PILOT },
    body: { ...DEC, calendarIds: ["primary", SECONDARY] },
    deps: world.deps,
  });
  assert.equal(after.body.status, "connected");
  assert.deepEqual(after.body.events.map((e) => e.id).sort(), ["evt-primary", "evt-secondary"]);
  const day = (buildGoogleDayMap(after.body.events)["2026-12-09"] || []).map(toCalendarEvent);
  assert.equal(day.length, 2, "the selected secondary now shows on the grid");
}

// --- an id the user cannot read is refused before its events are fetched --
{
  const world = makeWorld({
    calendarPages: [[{ id: PILOT, primary: true, accessRole: "owner", summary: PILOT }]],
    events: { "nope@group.calendar.google.com": { items: [rawEvent("leak")] } },
  });

  const res = await handleGoogleOverlay({
    user: { email: PILOT },
    body: { ...DEC, calendarIds: ["nope@group.calendar.google.com"] },
    deps: world.deps,
  });

  assert.equal(calledCalendars(world.calls).includes("nope@group.calendar.google.com"), false);
  assert.deepEqual(res.body.events, []);
  assert.deepEqual(res.body.calendars, [{ id: "nope@group.calendar.google.com", status: "unauthorized", count: 0 }]);
  assert.equal(res.body.status, "unavailable", "a refused read is never reported as success");
}
{
  // A hidden or free/busy-only calendar is not in the readable list either.
  const world = makeWorld({
    calendarPages: [
      [
        { id: PILOT, primary: true, accessRole: "owner", summary: PILOT },
        { id: "hidden@group.calendar.google.com", accessRole: "reader", hidden: true, summary: "Hidden" },
        { id: "busy@group.calendar.google.com", accessRole: "freeBusyReader", summary: "Busy only" },
      ],
    ],
    events: {
      "hidden@group.calendar.google.com": { items: [rawEvent("h")] },
      "busy@group.calendar.google.com": { items: [rawEvent("b")] },
    },
  });

  const res = await handleGoogleOverlay({
    user: { email: PILOT },
    body: { ...DEC, calendarIds: ["hidden@group.calendar.google.com", "busy@group.calendar.google.com"] },
    deps: world.deps,
  });

  assert.equal(eventCalls(world.calls).length, 0, "no events requested for unreadable calendars");
  assert.deepEqual(res.body.calendars.map((c) => c.status), ["unauthorized", "unauthorized"]);
}

// --- zero, failure and partial failure stay distinguishable ---------------
{
  const world = makeWorld({ events: { primary: { items: [] } } });
  const res = await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC }, deps: world.deps });
  assert.equal(res.body.status, "connected");
  assert.equal(res.body.events.length, 0);
  assert.deepEqual(res.body.calendars, [{ id: "primary", status: "ok", count: 0 }]);
  assert.equal(
    googleOverlaySummaryText({ state: "ok", count: 0, rangeLabel: "December 2026" }),
    "0 Google events for December 2026"
  );
}
{
  const world = makeWorld({ events: { primary: { status: 500 } } });
  const res = await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC }, deps: world.deps });
  assert.equal(res.body.status, "unavailable");
  assert.equal(res.body.events.length, 0);
  assert.equal(res.body.calendars[0].status, "unavailable");
  assert.match(
    googleOverlaySummaryText({ state: "error", count: 0, rangeLabel: "December 2026" }),
    /^Couldn't load Google events for December 2026\.$/
  );
}
{
  // One calendar reads, the other fails: a clean success is never claimed.
  const world = makeWorld({
    calendarPages: [
      [
        { id: PILOT, primary: true, accessRole: "owner", summary: PILOT },
        { id: SECONDARY, accessRole: "reader", summary: "Family" },
      ],
    ],
    events: { primary: { items: [rawEvent("evt-primary")] }, [SECONDARY]: { status: 500 } },
  });

  const res = await handleGoogleOverlay({
    user: { email: PILOT },
    body: { ...DEC, calendarIds: ["primary", SECONDARY] },
    deps: world.deps,
  });

  assert.equal(res.body.status, "connected");
  assert.deepEqual(res.body.events.map((e) => e.id), ["evt-primary"]);
  assert.deepEqual(res.body.calendars, [
    { id: "primary", status: "ok", count: 1 },
    { id: SECONDARY, status: "unavailable", count: 0 },
  ]);
  assert.match(
    googleOverlaySummaryText({ state: "ok", count: 1, rangeLabel: "December 2026", partial: true }),
    /some calendars couldn't be read/
  );
}
{
  // A later page failing keeps what already arrived and says "partial".
  const world = makeWorld({
    events: {
      primary: (url) =>
        url.includes("pageToken=1")
          ? jsonResponse({ error: "upstream" }, 500)
          : jsonResponse({ items: [rawEvent("page-one")], nextPageToken: "1" }),
    },
  });

  const res = await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC }, deps: world.deps });
  assert.equal(res.body.status, "partial");
  assert.deepEqual(res.body.events.map((e) => e.id), ["page-one"]);
}

// --- an explicit empty selection stays empty ------------------------------
{
  const world = makeWorld({ events: { primary: { items: [rawEvent("evt-primary")] } } });
  const res = await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC, calendarIds: [] }, deps: world.deps });
  assert.equal(res.body.status, "connected");
  assert.deepEqual(res.body.events, []);
  assert.deepEqual(res.body.calendars, []);
  assert.equal(eventCalls(world.calls).length, 0, "no calendar is silently repopulated");
  assert.deepEqual(selectedCalendarIds([]), [], "the client keeps an explicit none as none");
  assert.deepEqual(selectedCalendarIds(null), ["primary"], "untouched selection means primary");
}

// --- range changes and refresh use the current selection and range --------
{
  const world = makeWorld({
    calendarPages: [
      [
        { id: PILOT, primary: true, accessRole: "owner", summary: PILOT },
        { id: SECONDARY, accessRole: "reader", summary: "Family" },
      ],
    ],
    events: { primary: { items: [rawEvent("evt-primary")] }, [SECONDARY]: { items: [] } },
  });

  const january = { start: "2026-12-27T07:00:00.000Z", end: "2027-01-31T06:59:59.999Z" };
  const selection = ["primary", SECONDARY];

  await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC, calendarIds: selection }, deps: world.deps });
  await handleGoogleOverlay({ user: { email: PILOT }, body: { ...january, calendarIds: selection }, deps: world.deps });
  // A refresh is the same request again: current range, current calendars.
  await handleGoogleOverlay({ user: { email: PILOT }, body: { ...january, calendarIds: selection }, deps: world.deps });

  const primaryCalls = eventCalls(world.calls).filter((c) => c.url.includes("/calendars/primary/events"));
  assert.equal(primaryCalls.length, 3, "one fetch per load, refresh included");
  const ranges = primaryCalls.map((c) => new URL(c.url).searchParams.get("timeMin"));
  assert.deepEqual(ranges, [DEC.start, january.start, january.start]);
  assert.equal(
    primaryCalls.every((c) => calledCalendars([c]).length === 1),
    true,
    "every call targets exactly one encoded calendar"
  );
  assert.equal(
    eventCalls(world.calls).filter((c) => c.url.includes(encodeURIComponent(SECONDARY))).length,
    3,
    "the selected secondary is read on every refresh"
  );
}

// --- calendar list: metadata only, behind the same gate -------------------
{
  const world = makeWorld({
    calendarPages: [
      [
        { id: PILOT, primary: true, accessRole: "owner", summary: PILOT, backgroundColor: "#039be5" },
        { id: SECONDARY, accessRole: "reader", summary: "Family" },
        { id: "hidden@group.calendar.google.com", accessRole: "reader", hidden: true, summary: "Hidden" },
        { id: "gone@group.calendar.google.com", accessRole: "reader", deleted: true, summary: "Deleted" },
        { id: "busy@group.calendar.google.com", accessRole: "freeBusyReader", summary: "Busy only" },
        { id: "work@group.calendar.google.com", accessRole: "writer", summaryOverride: "Work" },
      ],
    ],
    events: { primary: { items: [rawEvent("never")] } },
  });

  const res = await handleGoogleOverlay({ user: { email: PILOT }, body: { calendars: true }, deps: world.deps });

  assert.equal(res.body.status, "connected");
  assert.deepEqual(res.body.calendars.map((c) => c.id), ["primary", SECONDARY, "work@group.calendar.google.com"]);
  assert.equal(res.body.calendars[0].primary, true);
  assert.equal(res.body.calendars[2].summary, "Work");
  assert.deepEqual(Object.keys(res.body.calendars[0]).sort(), ["accessRole", "backgroundColor", "id", "primary", "summary"]);
  assert.equal(eventCalls(world.calls).length, 0, "the list never reads events");
}
{
  // The calendar list is gated exactly like the events: no shared login, no
  // wrong Google account, no list.
  const shared = makeWorld();
  const denied = await handleGoogleOverlay({ user: { email: "team@encorewood.com" }, body: { calendars: true }, deps: shared.deps });
  assert.equal(denied.body.status, "disabled");
  assert.equal(shared.calls.length, 0);

  const wrong = makeWorld({ info: { email: "someone.else@gmail.com", verified_email: true } });
  const mismatch = await handleGoogleOverlay({ user: { email: PILOT }, body: { calendars: true }, deps: wrong.deps });
  assert.equal(mismatch.body.status, "mismatch");
  assert.equal(listCalls(wrong.calls).length, 0);
}

// --- duplicate instances collapse, distinct events never do --------------
{
  const sameEvent = {
    ...rawEvent("primary-instance"),
    iCalUID: "shared-event@google.com",
  };
  const sameEventOnSecondary = {
    ...rawEvent("secondary-instance"),
    iCalUID: "shared-event@google.com",
  };
  const otherWithSameTitle = { ...rawEvent("other-instance", "2026-12-09", "Shop walk"), iCalUID: "other@google.com" };

  const world = makeWorld({
    calendarPages: [
      [
        { id: PILOT, primary: true, accessRole: "owner", summary: PILOT },
        { id: SECONDARY, accessRole: "reader", summary: "Family" },
      ],
    ],
    events: {
      primary: { items: [sameEvent, otherWithSameTitle] },
      [SECONDARY]: { items: [sameEventOnSecondary] },
    },
  });

  const res = await handleGoogleOverlay({
    user: { email: PILOT },
    body: { ...DEC, calendarIds: ["primary", SECONDARY] },
    deps: world.deps,
  });

  assert.deepEqual(res.body.events.map((e) => e.id), ["primary-instance", "other-instance"]);
}

// --- Encore type filters never hide the overlay, or Encore entries --------
{
  const projects = new Set(["projects"]);
  assert.equal(matchesDayFilters({ kind: "google", filterKeys: ["google"] }, projects), true);
  assert.equal(matchesDayFilters({ kind: "project", filterKeys: ["projects"] }, projects), true);
  assert.equal(matchesDayFilters({ kind: "task", filterKeys: ["tasks"] }, projects), false);
  assert.equal(matchesDayFilters({ kind: "task", filterKeys: ["tasks"] }, new Set()), true);
}

// --- the selection is capped and ids stay one encoded path segment --------
{
  const many = Array.from({ length: 10 }, (_, i) => ({
    id: `cal${i}@group.calendar.google.com`,
    accessRole: "reader",
    summary: `Cal ${i}`,
  }));
  const world = makeWorld({
    calendarPages: [[{ id: PILOT, primary: true, accessRole: "owner", summary: PILOT }, ...many]],
    events: {},
  });

  const res = await handleGoogleOverlay({
    user: { email: PILOT },
    body: { ...DEC, calendarIds: many.map((c) => c.id) },
    deps: world.deps,
  });

  assert.equal(eventCalls(world.calls).length, 8, "at most eight calendars are ever read");
  assert.equal(res.body.calendars.length, 8);
}
{
  const weird = "en.usa#holiday@group.v.calendar.google.com";
  const world = makeWorld({
    calendarPages: [
      [
        { id: PILOT, primary: true, accessRole: "owner", summary: PILOT },
        { id: weird, accessRole: "reader", summary: "Holidays" },
      ],
    ],
    events: { [weird]: { items: [] } },
  });

  await handleGoogleOverlay({ user: { email: PILOT }, body: { ...DEC, calendarIds: [weird] }, deps: world.deps });

  const call = eventCalls(world.calls)[0];
  assert.ok(
    call.url.includes("en.usa%23holiday%40group.v.calendar.google.com"),
    "the calendar id is one encoded path segment"
  );
  assert.equal(call.url.split("?")[0].endsWith("/events"), true);
  assert.equal(call.url.startsWith("https://www.googleapis.com/calendar/v3/calendars/"), true);
}

// --- the compact status line says what actually happened ------------------
{
  assert.equal(
    googleOverlaySummaryText({ state: "ok", count: 3, rangeLabel: "December 2026" }),
    "3 Google events for December 2026"
  );
  assert.equal(googleOverlaySummaryText({ state: "idle" }), "Not loaded yet.");
  assert.match(googleOverlaySummaryText({ state: "loading", rangeLabel: "December 2026" }), /^Loading Google events for December 2026\.\.\.$/);
}

console.log("googleCalendarSeam: all assertions passed");