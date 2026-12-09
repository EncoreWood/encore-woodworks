import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  CONNECTOR_ID,
  isPilotEmail,
  loadGoogleOverlay,
  normalizeEmail,
} from '../../shared/googleCalendarGate.js';

// Never let the browser, a proxy or a shared device keep a copy of calendar data.
const NO_STORE = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

const reply = (body, status = 200) =>
  Response.json(body, { status, headers: NO_STORE });

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 ? null : Promise.reject(e)));

    if (!user) return reply({ status: 'signed_out', events: [] }, 401);

    // Only the individual pilot account may read. Admin role grants nothing here.
    const appEmail = normalizeEmail(user.email);
    if (!isPilotEmail(appEmail)) return reply({ status: 'disabled', events: [] });

    const body = await req.json().catch(() => ({}));

    // Lightweight connection probe: no Google API request, no event data.
    if (body && body.check === true) {
      let connected = false;
      try {
        const connection = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);
        connected = !!connection?.accessToken;
      } catch {
        connected = false;
      }
      return reply({ status: connected ? 'connected' : 'not_connected', events: [] });
    }

    // The only inputs accepted from the browser: the visible window.
    const result = await loadGoogleOverlay({
      appEmail,
      start: body?.start,
      end: body?.end,
      deps: {
        getAccessToken: () =>
          base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID),
        fetchImpl: fetch,
      },
    });

    return reply(result);
  } catch {
    // Nonfatal: the overlay stays empty and the Encore calendar keeps working.
    return reply({ status: 'unavailable', events: [] });
  }
}