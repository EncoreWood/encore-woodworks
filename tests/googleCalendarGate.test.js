// Synthetic tests for the server-side Google overlay gate.
// No real Google account, token or event is touched: fetch and the connection
// getter are injected.
//
//   node tests/googleCalendarGate.test.js

import assert from "node:assert/strict";
import {
  PILOT_ALLOWLIST,
  checkGoogleIdentity,
  isPilotEmail,
  loadGoogleOverlay,
  normalizeEmail,
  parseVisibleRange,
  safeGoogleLink,
  shapeGoogleEvent,
} from "../base44/shared/googleCalendarGate.js";

const RANGE = { start: "2026-12-01T00:00:00-07:00", end: "2026-12-31T23:59:59-07:00" };
const PILOT = PILOT_ALLOWLIST[0];

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Counts every outbound request so we can prove no events API call happens
// before identity is verified.
function makeDeps({ token = "token-a", info = { email: PILOT, verified_email: true }, pages = [[]], infoStatus = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, auth: options?.headers?.Authorization });
    if (url.includes("/oauth2/v2/userinfo")) {
      if (infoStatus !== 200) return jsonResponse({ error: "nope" }, infoStatus);
      return jsonResponse(info);
    }
    const pageIndex = url.includes("pageToken=") ? Number(new URL(url).searchParams.get("pageToken")) : 0;
    const items = pages[pageIndex] || [];
    const nextPageToken = pageIndex + 1 < pages.length ? String(pageIndex + 1) : undefined;
    return jsonResponse({ items, ...(nextPageToken ? { nextPageToken } : {}) });
  };
  return {
    calls,
    deps: { getAccessToken: async () => ({ accessToken: token }), fetchImpl },
  };
}

const eventsCalls = (calls) => calls.filter((c) => c.url.includes("/calendar/v3/"));
const rawEvent = (id, day = "2026-12-09") => ({
  id,
  summary: "Shop walk",
  start: { dateTime: `${day}T09:00:00-07:00` },
  end: { dateTime: `${day}T10:00:00-07:00` },
  attendees: [{ email: "secret@example.com" }],
  location: "Private",
  description: "private notes",
  htmlLink: `https://www.google.com/calendar/event?eid=${id}`,
});

// --- identity + allowlist -------------------------------------------------
assert.equal(normalizeEmail("  Ben@EncoreWood.com "), "ben@encorewood.com");
assert.equal(isPilotEmail("BEN@encorewood.com"), true);
assert.equal(isPilotEmail("team@encorewood.com"), false);
assert.equal(isPilotEmail("shop@encorewood.com"), false);

assert.deepEqual(checkGoogleIdentity({ email: PILOT, verified_email: true }, PILOT), { ok: true, status: "connected" });
assert.equal(checkGoogleIdentity({ email: PILOT, verified_email: false }, PILOT).status, "unverified");
assert.equal(checkGoogleIdentity({ email: PILOT }, PILOT).status, "unverified");
assert.equal(checkGoogleIdentity(null, PILOT).status, "unverified");
assert.equal(checkGoogleIdentity({ email: "other@gmail.com", verified_email: true }, PILOT).status, "mismatch");

// --- no auth / non-pilot: zero Google requests ----------------------------
{
  const { calls, deps } = makeDeps();
  const result = await loadGoogleOverlay({ appEmail: "", start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "disabled");
  assert.equal(calls.length, 0);
}
{
  // An admin on a different account gets nothing: role is not part of this gate.
  const { calls, deps } = makeDeps();
  const result = await loadGoogleOverlay({ appEmail: "mitch@encorewood.com", start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "disabled");
  assert.equal(result.events.length, 0);
  assert.equal(calls.length, 0);
}
{
  const { calls, deps } = makeDeps();
  const result = await loadGoogleOverlay({ appEmail: "team@encorewood.com", start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "disabled");
  assert.equal(calls.length, 0);
}

// --- wrong Google email / unverified: zero EVENTS requests ---------------
{
  const { calls, deps } = makeDeps({ info: { email: "someone.else@gmail.com", verified_email: true }, pages: [[rawEvent("x")]] });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "mismatch");
  assert.equal(result.events.length, 0);
  assert.equal(eventsCalls(calls).length, 0, "no events API request on email mismatch");
  assert.equal(calls.length, 1, "only the userinfo probe ran");
}
{
  const { calls, deps } = makeDeps({ info: { email: PILOT, verified_email: false }, pages: [[rawEvent("x")]] });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "unverified");
  assert.equal(eventsCalls(calls).length, 0, "no events API request when unverified");
}
{
  // Empty/missing email on the Google profile is unverified, never a match.
  const { calls, deps } = makeDeps({ info: { verified_email: true }, pages: [[rawEvent("x")]] });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "unverified");
  assert.equal(eventsCalls(calls).length, 0);
}

// --- not connected / revoked / unavailable -------------------------------
{
  const result = await loadGoogleOverlay({
    appEmail: PILOT,
    start: RANGE.start,
    end: RANGE.end,
    deps: { getAccessToken: async () => { throw new Error("no connection"); }, fetchImpl: async () => jsonResponse({}) },
  });
  assert.equal(result.status, "not_connected");
}
{
  const result = await loadGoogleOverlay({
    appEmail: PILOT,
    start: RANGE.start,
    end: RANGE.end,
    deps: { getAccessToken: async () => null, fetchImpl: async () => jsonResponse({}) },
  });
  assert.equal(result.status, "not_connected");
}
{
  const { calls, deps } = makeDeps({ infoStatus: 401 });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "revoked");
  assert.equal(eventsCalls(calls).length, 0);
}
{
  const { deps } = makeDeps({ infoStatus: 503 });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "unavailable");
}
{
  const result = await loadGoogleOverlay({
    appEmail: PILOT,
    start: RANGE.start,
    end: RANGE.end,
    deps: { getAccessToken: async () => ({ accessToken: "t" }), fetchImpl: async () => { throw new Error("network"); } },
  });
  assert.equal(result.status, "unavailable");
}

// --- range validation ----------------------------------------------------
assert.equal(parseVisibleRange("nope", "also-nope").ok, false);
assert.equal(parseVisibleRange(RANGE.end, RANGE.start).ok, false);
assert.equal(parseVisibleRange("2026-01-01T00:00:00Z", "2028-01-01T00:00:00Z").ok, false);
assert.equal(parseVisibleRange(RANGE.start, RANGE.end).ok, true);
{
  const { calls, deps } = makeDeps();
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: "bogus", end: "bogus", deps });
  assert.equal(result.status, "invalid_range");
  assert.equal(calls.length, 0);
}

// --- pagination ----------------------------------------------------------
{
  const { calls, deps } = makeDeps({
    pages: [[rawEvent("a")], [rawEvent("b")], [rawEvent("c")]],
  });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps });
  assert.equal(result.status, "connected");
  assert.deepEqual(result.events.map((e) => e.id), ["a", "b", "c"]);
  const evCalls = eventsCalls(calls);
  assert.equal(evCalls.length, 3);
  const first = new URL(evCalls[0].url);
  assert.equal(first.searchParams.get("singleEvents"), "true");
  assert.equal(first.searchParams.get("showDeleted"), "false");
  assert.equal(first.searchParams.get("orderBy"), "startTime");
  assert.ok(first.searchParams.get("timeMin"));
  assert.ok(first.searchParams.get("timeMax"));
  assert.equal(first.searchParams.get("calendarId"), null);
  assert.ok(evCalls[0].url.includes("/calendars/primary/events"));
  assert.ok(evCalls[1].url.includes("pageToken=1"));
  assert.ok(evCalls[2].url.includes("pageToken=2"));
}

// --- two signed-in people are isolated -----------------------------------
{
  const a = makeDeps({ token: "token-a", pages: [[rawEvent("a1")]] });
  const b = makeDeps({ token: "token-b", pages: [[rawEvent("b1")]] });
  const [ra, rb] = await Promise.all([
    loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps: a.deps }),
    loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps: b.deps }),
  ]);
  assert.deepEqual(ra.events.map((e) => e.id), ["a1"]);
  assert.deepEqual(rb.events.map((e) => e.id), ["b1"]);
  assert.equal(a.calls[0].auth, "Bearer token-a");
  assert.equal(b.calls[0].auth, "Bearer token-b");
}

// --- safe display fields only -------------------------------------------
{
  const shaped = shapeGoogleEvent(rawEvent("safe"));
  assert.deepEqual(Object.keys(shaped).sort(), ["allDay", "end", "id", "link", "start", "title"]);
  assert.equal(JSON.stringify(shaped).includes("secret@example.com"), false);
  assert.equal(JSON.stringify(shaped).includes("Private"), false);
  assert.equal(JSON.stringify(shaped).includes("private notes"), false);
}
{
  // Only Google Calendar https links survive; anything else is dropped.
  assert.equal(safeGoogleLink("https://www.google.com/calendar/event?eid=1"), "https://www.google.com/calendar/event?eid=1");
  assert.equal(safeGoogleLink("https://calendar.google.com/calendar/event?eid=1"), "https://calendar.google.com/calendar/event?eid=1");
  assert.equal(safeGoogleLink("http://www.google.com/calendar/event?eid=1"), null);
  assert.equal(safeGoogleLink("https://evil.example.com/calendar/event?eid=1"), null);
  assert.equal(safeGoogleLink("javascript:alert(1)"), null);
  assert.equal(safeGoogleLink("https://www.google.com/search?q=x"), null);
  assert.equal(safeGoogleLink(undefined), null);
}

// --- shared vs eligible identity, end to end through the gate ------------
{
  // A shared login and a non-pilot admin are refused before any network call.
  for (const email of ["team@encorewood.com", "shop@encorewood.com", "mitch@encorewood.com"]) {
    const shared = makeDeps();
    const result = await loadGoogleOverlay({ appEmail: email, start: RANGE.start, end: RANGE.end, deps: shared.deps });
    assert.equal(result.status, "disabled");
    assert.deepEqual(result.events, []);
    assert.equal(shared.calls.length, 0, "no Google request for a shared or non-pilot identity");
  }
}
{
  // Eligible identity with a matching Google account reads only its own events.
  const ok = makeDeps({ info: { email: PILOT, verified_email: true }, pages: [[rawEvent("mine")]] });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps: ok.deps });
  assert.equal(result.status, "connected");
  assert.deepEqual(result.events.map((e) => e.id), ["mine"]);
}
{
  // Eligible identity with the wrong Google account: mismatch, zero event reads.
  const wrong = makeDeps({ info: { email: "someoneelse@gmail.com", verified_email: true } });
  const result = await loadGoogleOverlay({ appEmail: PILOT, start: RANGE.start, end: RANGE.end, deps: wrong.deps });
  assert.equal(result.status, "mismatch");
  assert.deepEqual(result.events, []);
  assert.equal(eventsCalls(wrong.calls).length, 0);
}

console.log("googleCalendarGate: all assertions passed");