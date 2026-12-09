// Read-only Google Calendar overlay gate.
//
// Pure, injectable logic so the same rules can be exercised by synthetic tests
// without a real Google account: the caller passes the app-user connection
// getter and a fetch implementation.
//
// Rules enforced here (fail closed):
//  - only the verified individual pilot account may read anything
//  - the Google token must belong to the signed-in Encore user (verified_email)
//  - the primary calendar by default; any other calendar only when it is in
//    that same user's own paginated calendarList (never from client input)
//  - a bounded visible range, no deleted events, no free/busy-only calendars
//  - only safe display fields leave this module

export const CONNECTOR_ID = "6b19c13f8a02ac124210e9f7";

// Ben's individual Encore account, confirmed by an existing app User record and
// the matching Employee record (ben@encorewood.com). Shared team/shop logins are
// deliberately excluded, and an admin role never bypasses this list.
export const PILOT_ALLOWLIST = ["ben@encorewood.com"];

const MAX_RANGE_DAYS = 400;
const MAX_PAGES = 6;
const MAX_EVENTS = 1500;
const MAX_SELECTED_CALENDARS = 8;
const MAX_CALENDARS = 1200;
const MAX_CALENDAR_PAGES = 4;

const USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const CALENDAR_LIST_URL = "https://www.googleapis.com/calendar/v3/users/me/calendarList";
// Fixed base URL only; the id is encoded as a single path segment.
const eventsUrlFor = (calendarId) =>
  `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;

export const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

export const isPilotEmail = (email) => PILOT_ALLOWLIST.includes(normalizeEmail(email));

// RFC3339 window, validated and bounded. Rejects anything unparseable or huge.
export function parseVisibleRange(start, end) {
  if (typeof start !== "string" || typeof end !== "string") return { ok: false };
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return { ok: false };
  if (endDate <= startDate) return { ok: false };
  const span = endDate.getTime() - startDate.getTime();
  if (span > MAX_RANGE_DAYS * 24 * 60 * 60 * 1000) return { ok: false };
  return { ok: true, startIso: startDate.toISOString(), endIso: endDate.toISOString() };
}

// Google's userinfo must be verified AND match the authenticated Encore email.
export function checkGoogleIdentity(info, appEmail) {
  const email = normalizeEmail(appEmail);
  if (!email) return { ok: false, status: "unverified" };
  if (!info || typeof info !== "object") return { ok: false, status: "unverified" };
  if (info.verified_email !== true) return { ok: false, status: "unverified" };
  const googleEmail = normalizeEmail(info.email);
  if (!googleEmail) return { ok: false, status: "unverified" };
  if (googleEmail !== email) return { ok: false, status: "mismatch" };
  return { ok: true, status: "connected" };
}

// Only a Google Calendar event URL may reach the browser as a link.
export function safeGoogleLink(url) {
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "www.google.com" && parsed.hostname !== "calendar.google.com") return null;
    if (!parsed.pathname.startsWith("/calendar/")) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

// Display-only projection: no attendees, description, location or organizer.
export function shapeGoogleEvent(raw) {
  if (!raw || typeof raw !== "object") return null;
  const start = raw.start || {};
  const end = raw.end || {};
  const allDay = typeof start.date === "string";
  const startValue = allDay ? start.date : start.dateTime;
  const endValue = allDay ? end.date || start.date : end.dateTime || start.dateTime;
  if (typeof startValue !== "string") return null;
  return {
    id: String(raw.id || `${startValue}-${raw.summary || ""}`).slice(0, 200),
    title: String(raw.summary || "Busy").slice(0, 300),
    start: startValue,
    end: typeof endValue === "string" ? endValue : startValue,
    allDay,
    link: safeGoogleLink(raw.htmlLink),
  };
}

// A calendar id is used as one encoded path segment, so it must be a plain,
// bounded string with no control characters.
export function isValidCalendarId(id) {
  if (typeof id !== "string") return false;
  const value = id.trim();
  if (!value || value.length > 1024) return false;
  return !/[\u0000-\u001f\u007f]/.test(value);
}

// Metadata only: no events, no members, nothing the client can't already see in
// Google's own calendar list. Hidden, deleted and free/busy-only calendars are
// never offered because they carry no readable event titles.
export function shapeCalendar(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.deleted === true || raw.hidden === true) return null;
  const accessRole = typeof raw.accessRole === "string" ? raw.accessRole : "";
  if (accessRole !== "reader" && accessRole !== "writer" && accessRole !== "owner") return null;
  if (!isValidCalendarId(raw.id)) return null;
  // "primary" is the alias the events API accepts, so the list uses it too.
  const id = raw.primary === true ? "primary" : raw.id.trim();
  const summary = String(raw.summaryOverride || raw.summary || "Untitled calendar").trim().slice(0, 200);
  const color = typeof raw.backgroundColor === "string" && /^#[0-9a-f]{6}$/i.test(raw.backgroundColor)
    ? raw.backgroundColor
    : null;
  return {
    id,
    primary: raw.primary === true,
    summary: summary || "Untitled calendar",
    accessRole,
    backgroundColor: color,
  };
}

// The selection the caller asked for. Absent input means "primary only" (the
// pilot's original behaviour); an explicit empty list means "show none" and is
// never repopulated.
export function resolveSelection(calendarIds) {
  if (!Array.isArray(calendarIds)) return ["primary"];
  const seen = new Set();
  const list = [];
  for (const raw of calendarIds) {
    if (!isValidCalendarId(raw)) continue;
    const id = raw.trim();
    if (seen.has(id)) continue;
    seen.add(id);
    list.push(id);
    if (list.length >= MAX_SELECTED_CALENDARS) break;
  }
  return list;
}

const isAuthFailure = (res) => res.status === 401 || res.status === 403;

// Same identity gate for every read: allowlist, app-user token, then Google's
// own verified email for that token. Nothing is fetched before this passes.
async function openGate({ appEmail, deps }) {
  const email = normalizeEmail(appEmail);
  if (!isPilotEmail(email)) return { ok: false, status: "disabled" };

  let accessToken = null;
  try {
    const connection = await deps.getAccessToken();
    accessToken = connection?.accessToken || null;
  } catch {
    return { ok: false, status: "not_connected" };
  }
  if (!accessToken) return { ok: false, status: "not_connected" };

  const authHeader = { Authorization: `Bearer ${accessToken}` };

  let infoRes;
  try {
    infoRes = await deps.fetchImpl(USERINFO_URL, {
      headers: authHeader,
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, status: "unavailable" };
  }
  if (isAuthFailure(infoRes)) return { ok: false, status: "revoked" };
  if (!infoRes.ok) return { ok: false, status: "unavailable" };

  const info = await infoRes.json().catch(() => null);
  const identity = checkGoogleIdentity(info, email);
  if (!identity.ok) return { ok: false, status: identity.status };

  return { ok: true, status: "connected", authHeader };
}

// That user's own calendar list, paginated and bounded.
async function fetchCalendarList({ authHeader, fetchImpl }) {
  const calendars = [];
  let pageToken = null;

  for (let page = 0; page < MAX_CALENDAR_PAGES; page++) {
    const params = new URLSearchParams({ maxResults: "250", minAccessRole: "reader" });
    if (pageToken) params.set("pageToken", pageToken);

    let res;
    try {
      res = await fetchImpl(`${CALENDAR_LIST_URL}?${params.toString()}`, {
        headers: authHeader,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return { ok: false, calendars: [] };
    }
    if (isAuthFailure(res)) return { ok: false, revoked: true, calendars: [] };
    if (!res.ok) return { ok: false, calendars: [] };

    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.items)) return { ok: false, calendars: [] };

    for (const raw of data.items) {
      const calendar = shapeCalendar(raw);
      if (calendar && !calendars.some((c) => c.id === calendar.id)) calendars.push(calendar);
      if (calendars.length >= MAX_CALENDARS) break;
    }

    pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : null;
    if (!pageToken || calendars.length >= MAX_CALENDARS) break;
  }

  calendars.sort((a, b) => (a.primary === b.primary ? 0 : a.primary ? -1 : 1) || a.summary.localeCompare(b.summary));
  return { ok: true, calendars };
}

function eventsUrl(range, calendarId, pageToken) {
  const params = new URLSearchParams({
    timeMin: range.startIso,
    timeMax: range.endIso,
    singleEvents: "true",
    showDeleted: "false",
    orderBy: "startTime",
    maxResults: "250",
  });
  if (pageToken) params.set("pageToken", pageToken);
  return `${eventsUrlFor(calendarId)}?${params.toString()}`;
}

// Raw events for one calendar. A page that fails after the first keeps what
// already arrived and reports "partial" instead of pretending it was empty.
async function fetchEventsForCalendar({ calendarId, range, authHeader, fetchImpl }) {
  const events = [];
  let pageToken = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    let res;
    try {
      res = await fetchImpl(eventsUrl(range, calendarId, pageToken), {
        headers: authHeader,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      if (page === 0) return { status: "unavailable", revoked: false, events: [] };
      return { status: "partial", revoked: false, events };
    }
    if (isAuthFailure(res)) return { status: "revoked", revoked: true, events: [] };
    if (!res.ok) {
      if (page === 0) return { status: "unavailable", revoked: false, events: [] };
      return { status: "partial", revoked: false, events };
    }

    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.items)) {
      if (page === 0) return { status: "unavailable", revoked: false, events: [] };
      return { status: "partial", revoked: false, events };
    }

    for (const raw of data.items) events.push(raw);

    pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : null;
    if (!pageToken || events.length >= MAX_EVENTS) break;
  }

  return { status: "ok", revoked: false, events };
}

// Only true duplicates collapse: the same event (same iCalUID) at the same
// start. Two different events that share a title never merge.
function dedupeKey(raw) {
  const uid = typeof raw?.iCalUID === "string" ? raw.iCalUID : "";
  const startValue = raw?.start?.dateTime || raw?.start?.date || "";
  return uid ? `uid:${uid}|${startValue}` : `id:${raw?.id || ""}|${startValue}`;
}

/**
 * The signed-in user's readable calendars — metadata only, no events.
 * deps: { getAccessToken(): Promise<{accessToken}|null>, fetchImpl: fetch }
 */
export async function loadCalendarList({ appEmail, deps }) {
  const gate = await openGate({ appEmail, deps });
  if (!gate.ok) return { status: gate.status, calendars: [] };

  const list = await fetchCalendarList({ authHeader: gate.authHeader, fetchImpl: deps.fetchImpl });
  if (!list.ok) return { status: list.revoked ? "revoked" : "unavailable", calendars: [] };
  return { status: "connected", calendars: list.calendars };
}

/**
 * Load the signed-in user's read-only overlay.
 * deps: { getAccessToken(): Promise<{accessToken}|null>, fetchImpl: fetch }
 * Returns { status, events, calendars } and never leaks tokens, upstream
 * payloads or errors. `calendars` is the per-calendar outcome so a partial
 * failure can never pass as a clean success.
 */
export async function loadGoogleOverlay({ appEmail, start, end, calendarIds, deps }) {
  const email = normalizeEmail(appEmail);
  if (!isPilotEmail(email)) return { status: "disabled", events: [], calendars: [] };

  const range = parseVisibleRange(start, end);
  if (!range.ok) return { status: "invalid_range", events: [], calendars: [] };

  const gate = await openGate({ appEmail: email, deps });
  if (!gate.ok) return { status: gate.status, events: [], calendars: [] };

  const selection = resolveSelection(calendarIds);
  // Something was asked for but nothing usable came through: that is a refused
  // read, never a silent zero.
  if (Array.isArray(calendarIds) && calendarIds.length > 0 && selection.length === 0) {
    return { status: "unavailable", events: [], calendars: [] };
  }
  // An explicit empty selection means "show none": no event request at all.
  if (selection.length === 0) return { status: "connected", events: [], calendars: [] };

  // Any calendar other than primary must be in this user's own calendar list,
  // checked before a single event request for it is made.
  let membership = null;
  if (selection.some((id) => id !== "primary")) {
    const list = await fetchCalendarList({ authHeader: gate.authHeader, fetchImpl: deps.fetchImpl });
    if (!list.ok) {
      return { status: list.revoked ? "revoked" : "unavailable", events: [], calendars: [] };
    }
    membership = new Set(list.calendars.map((c) => c.id));
  }

  const calendars = [];
  const rawEvents = [];
  let anyOk = false;
  let anyPartial = false;
  let anyRevoked = false;

  for (const id of selection) {
    if (id !== "primary" && !membership?.has(id)) {
      calendars.push({ id, status: "unauthorized", count: 0 });
      continue;
    }

    const page = await fetchEventsForCalendar({
      calendarId: id,
      range,
      authHeader: gate.authHeader,
      fetchImpl: deps.fetchImpl,
    });

    if (page.revoked) anyRevoked = true;
    if (page.status === "ok") anyOk = true;
    if (page.status === "partial") anyPartial = true;

    calendars.push({ id, status: page.status, count: page.events.length });
    for (const raw of page.events) rawEvents.push(raw);
    if (rawEvents.length >= MAX_EVENTS) break;
  }

  const events = [];
  const seen = new Set();
  for (const raw of rawEvents) {
    const key = dedupeKey(raw);
    if (seen.has(key)) continue;
    seen.add(key);
    const shaped = shapeGoogleEvent(raw);
    if (!shaped) continue;
    events.push(shaped);
    if (events.length >= MAX_EVENTS) break;
  }

  const status = anyOk ? "connected" : anyPartial ? "partial" : anyRevoked ? "revoked" : "unavailable";
  return { status, events, calendars };
}