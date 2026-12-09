import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { CONNECTOR_ID } from '../../shared/googleCalendarGate.js';
import { handleGoogleOverlay } from '../../shared/googleCalendarOverlayHandler.js';

// Never let the browser, a proxy or a shared device keep a copy of calendar data.
const NO_STORE = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

const reply = (body, status = 200) => Response.json(body, { status, headers: NO_STORE });

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 ? null : Promise.reject(e)));

    const body = await req.json().catch(() => ({}));

    const { http, body: payload } = await handleGoogleOverlay({
      user,
      body,
      deps: {
        getAccessToken: () =>
          base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID),
        fetchImpl: fetch,
      },
    });

    return reply(payload, http);
  } catch {
    // Nonfatal: the overlay stays empty and the Encore calendar keeps working.
    return reply({ status: 'unavailable', events: [], calendars: [] });
  }
}