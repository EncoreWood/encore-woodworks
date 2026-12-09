// Read-only Google Calendar overlay gate.
//
// Pure, injectable logic so the same rules can be exercised by synthetic tests
// without a real Google account: the caller passes the app-user connection
// getter and a fetch implementation.
//
// Rules enforced here (fail closed):
//  - only the verified individual pilot account may read anything
//  - the Google token must belong to the signed-in Encore user (verified_email)
//  - only the primary calendar, a bounded visible range, no deleted events
//  - only safe display fields leave this module

export const CONNECTOR_ID = "6b19c13f8a02ac124210e9f7";

// Ben's individual Encore account, confirmed by an existing app User record and
// the matching Employee record (ben@encorewood.com). Shared team/shop logins are
// deliberately excluded, and an admin role never bypasses this list.
export const PILOT_ALLOWLIST = ["ben@encorewood.com"];

const MAX_RANGE_DAYS = 400;
const MAX_PAGES = 6;
const MAX_EVENTS = 1500;
const USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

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

function eventsUrl(range, pageToken) {
  const params = new URLSearchParams({
    timeMin: range.startIso,
    timeMax: range.endIso,
    singleEvents: "true",
    showDeleted: "false",
    orderBy: "startTime",
    maxResults: "250",
  });
  if (pageToken) params.set("pageToken", pageToken);
  return `${EVENTS_URL}?${params.toString()}`;
}

const isAuthFailure = (res) => res.status === 401 || res.status === 403;

/**
 * Load the signed-in user's read-only overlay.
 * deps: { getAccessToken(): Promise<{accessToken}|null>, fetchImpl: fetch }
 * Returns { status, events } and never leaks tokens, upstream payloads or errors.
 */
export async function loadGoogleOverlay({ appEmail, start, end, deps }) {
  const email = normalizeEmail(appEmail);
  if (!isPilotEmail(email)) return { status: "disabled", events: [] };

  const range = parseVisibleRange(start, end);
  if (!range.ok) return { status: "invalid_range", events: [] };

  let accessToken = null;
  try {
    const connection = await deps.getAccessToken();
    accessToken = connection?.accessToken || null;
  } catch {
    return { status: "not_connected", events: [] };
  }
  if (!accessToken) return { status: "not_connected", events: [] };

  const authHeader = { Authorization: `Bearer ${accessToken}` };

  let infoRes;
  try {
    infoRes = await deps.fetchImpl(USERINFO_URL, {
      headers: authHeader,
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { status: "unavailable", events: [] };
  }
  if (isAuthFailure(infoRes)) return { status: "revoked", events: [] };
  if (!infoRes.ok) return { status: "unavailable", events: [] };

  const info = await infoRes.json().catch(() => null);
  const identity = checkGoogleIdentity(info, email);
  if (!identity.ok) return { status: identity.status, events: [] };

  const events = [];
  let pageToken = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    let res;
    try {
      res = await deps.fetchImpl(eventsUrl(range, pageToken), {
        headers: authHeader,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return { status: "unavailable", events: [] };
    }
    if (isAuthFailure(res)) return { status: "revoked", events: [] };
    if (!res.ok) return { status: "unavailable", events: [] };

    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.items)) return { status: "unavailable", events: [] };

    for (const raw of data.items) {
      const shaped = shapeGoogleEvent(raw);
      if (shaped) events.push(shaped);
      if (events.length >= MAX_EVENTS) break;
    }

    pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : null;
    if (!pageToken || events.length >= MAX_EVENTS) break;
  }

  return { status: "connected", events };
}