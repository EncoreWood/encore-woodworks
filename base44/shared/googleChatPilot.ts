// Server-side Google Chat pilot allowlist.
// Mirrors src/lib/googleChatPilot.js. Exact, lowercase-normalized emails only.
export const GOOGLE_CHAT_PILOT_EMAILS = [
  "ben@encorewood.com",
  "team@encorewood.com",
];

// Full OAuth scope strings requested through Google Identity Services.
// Only these four are ever asked for — nothing that can write, send or manage.
export const GOOGLE_CHAT_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/chat.spaces.readonly",
  "https://www.googleapis.com/auth/chat.messages.readonly",
];

// Matched by last path segment, because Google returns scopes in either the
// full-URL form or the short granular form.
export const REQUIRED_CHAT_SCOPES = [
  "chat.spaces.readonly",
  "chat.messages.readonly",
];

// Public OAuth *web* client id (never a client secret) supplied by an Encore admin.
export const GOOGLE_CHAT_CLIENT_ID_ENV = "GOOGLE_CHAT_OAUTH_CLIENT_ID";

const WEB_CLIENT_ID = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;

export function normalizeEmail(email: string) {
  return String(email || "").trim().toLowerCase();
}

export function isGoogleChatPilotEmail(email: string) {
  return GOOGLE_CHAT_PILOT_EMAILS.includes(normalizeEmail(email));
}

// A Google "Web application" client id looks like
// 123456789012-abcdefghijklmnop.apps.googleusercontent.com. Anything else
// (empty, an API key, a secret, a native client) is refused.
export function isValidWebClientId(value: string) {
  return WEB_CLIENT_ID.test(String(value || "").trim());
}