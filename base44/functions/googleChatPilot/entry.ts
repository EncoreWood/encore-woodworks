import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  GOOGLE_CHAT_SCOPES,
  isGoogleChatPilotEmail,
} from '../../shared/googleChatPilot.ts';

// Per-user Google Chat connector id, supplied server-side by an Encore admin once
// a supported app-user connector exists for Google Chat. Deliberately empty: no
// connector is configured for this app, so the pilot stays in "setup required"
// and never fetches a space or a message.
const GOOGLE_CHAT_CONNECTOR_ID = '';

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Access is decided from the authenticated session email, never from the
    // request body or a client-supplied address.
    if (!isGoogleChatPilotEmail(user.email)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === 'string' ? body.action : 'status';
    const connectorConfigured = Boolean(GOOGLE_CHAT_CONNECTOR_ID);

    if (action === 'spaces' || action === 'messages') {
      if (!connectorConfigured) {
        return Response.json(
          { error: 'Google Chat is not connected', state: 'setup_required' },
          { status: 409 },
        );
      }
      // A per-user read would happen here once a supported connector is supplied.
      return Response.json(
        { error: 'Google Chat reading is not enabled in this build', state: 'setup_required' },
        { status: 501 },
      );
    }

    if (action === 'disconnect') {
      return Response.json(
        { error: 'Nothing is connected', state: connectorConfigured ? 'disconnected' : 'setup_required' },
        { status: 409 },
      );
    }

    return Response.json({
      pilot: true,
      state: connectorConfigured ? 'disconnected' : 'setup_required',
      session_email: user.email,
      connector_configured: connectorConfigured,
      scopes: GOOGLE_CHAT_SCOPES,
      read_only: true,
      fetches_messages: false,
      stores_messages: false,
      message: connectorConfigured
        ? 'A Google Chat connector is configured, but no Google account is connected for this user yet.'
        : 'A per-user Google Chat connector has not been configured for this app, so no spaces or messages are read.',
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Server error' }, { status: 500 });
  }
}