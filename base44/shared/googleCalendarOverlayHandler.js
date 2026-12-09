import {
  isPilotEmail,
  loadCalendarList,
  loadGoogleOverlay,
  normalizeEmail,
} from "./googleCalendarGate.js";

// The whole request handler, kept out of the function file so the real seam
// (signed-in user -> gate -> Google -> shaped response) can be exercised by
// synthetic tests with a mocked connection and a mocked fetch.
//
// `user` is the platform-authenticated app user (null when signed out).
// `deps` is { getAccessToken(), fetchImpl }.
export async function handleGoogleOverlay({ user, body, deps }) {
  if (!user || !user.email) {
    return { http: 401, body: { status: "signed_out", events: [], calendars: [] } };
  }

  // Only the individual pilot account may read. Admin role grants nothing here,
  // and a client-supplied email is never consulted.
  const appEmail = normalizeEmail(user.email);
  if (!isPilotEmail(appEmail)) {
    return { http: 200, body: { status: "disabled", events: [], calendars: [] } };
  }

  const payload = body && typeof body === "object" ? body : {};

  // Lightweight connection probe: no Google API request, no event data.
  if (payload.check === true) {
    let connected = false;
    try {
      const connection = await deps.getAccessToken();
      connected = !!connection?.accessToken;
    } catch {
      connected = false;
    }
    return { http: 200, body: { status: connected ? "connected" : "not_connected", events: [], calendars: [] } };
  }

  // Calendar metadata only, behind the same identity gate. Read on demand when
  // the "Calendars to show" list is opened, never on page load.
  if (payload.calendars === true) {
    const list = await loadCalendarList({ appEmail, deps });
    return { http: 200, body: list };
  }

  // The only event inputs accepted from the browser: the visible window and the
  // calendars the person explicitly selected.
  const result = await loadGoogleOverlay({
    appEmail,
    start: payload.start,
    end: payload.end,
    calendarIds: payload.calendarIds,
    deps,
  });

  return { http: 200, body: result };
}