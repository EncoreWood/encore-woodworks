import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  GOOGLE_CHAT_CLIENT_ID_ENV,
  GOOGLE_CHAT_SCOPES,
  REQUIRED_CHAT_SCOPES,
  isGoogleChatPilotEmail,
  isValidWebClientId,
} from '../../shared/googleChatPilot.ts';

// Pilot status endpoint.
//
// It answers one question for the page: is a public OAuth web client configured,
// and if so what is its client id? That is the only value it exposes. The Google
// token itself is obtained in the browser through Google Identity Services and
// stays in that tab's memory — this function never accepts, proxies or stores a
// token, a space or a message, and there is no shared/domain-wide credential.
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
    if (action !== 'status') {
      // Deliberate: there is no server-side Chat read or token exchange to call.
      return Response.json(
        { error: 'Unsupported action. Google Chat is read in the browser with the user\'s own token.' },
        { status: 400 },
      );
    }

    const rawClientId = String(Deno.env.get(GOOGLE_CHAT_CLIENT_ID_ENV) || '').trim();
    const configured = isValidWebClientId(rawClientId);

    return Response.json({
      pilot: true,
      state: configured ? 'ready' : 'setup_required',
      configured,
      client_id: configured ? rawClientId : null,
      session_email: user.email,
      scopes: GOOGLE_CHAT_SCOPES,
      required_scopes: REQUIRED_CHAT_SCOPES,
      token_model: 'google-identity-services',
      api_origin: 'https://chat.googleapis.com',
      identity_origin: 'https://openidconnect.googleapis.com',
      read_only: true,
      fetches_messages: false,
      stores_messages: false,
      message: configured
        ? 'A public OAuth web client is configured. Connect your own Google account to read your conversations in this page.'
        : `No public OAuth web client is configured. Set ${GOOGLE_CHAT_CLIENT_ID_ENV} to a Google "Web application" client id; until then Connect stays disabled and nothing is read.`,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Server error' }, { status: 500 });
  }
}