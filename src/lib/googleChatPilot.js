// Google Chat pilot allowlist and fixed Google endpoints.
// Exact, lowercase-normalized app account emails only — no wildcards, no roles.
// The server enforces the same list in base44/shared/googleChatPilot.ts.
export const GOOGLE_CHAT_PILOT_EMAILS = [
  "ben@encorewood.com",
  "team@encorewood.com",
];

// Optional secondary link only: the inbox below is the default experience.
export const GOOGLE_CHAT_URL = "https://chat.google.com/";

// Fixed Google origins. Nothing else is ever called from this feature.
export const GIS_SRC = "https://accounts.google.com/gsi/client";
export const CHAT_API_BASE = "https://chat.googleapis.com/v1";
export const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

// Read-only scopes, plus identity verification. Nothing that can send or manage.
export const CHAT_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/chat.spaces.readonly",
  "https://www.googleapis.com/auth/chat.messages.readonly",
];

// Verified against the scope Google actually granted, matched by last segment.
export const REQUIRED_CHAT_SCOPES = [
  "chat.spaces.readonly",
  "chat.messages.readonly",
];

export const CHAT_SCOPE_LABELS = [
  { id: "openid", label: "Confirm which Google account you are connecting" },
  { id: "email", label: "Read that account's email so it can be matched to your Encore email" },
  { id: "chat.spaces.readonly", label: "See the spaces, DMs and group chats you already belong to" },
  { id: "chat.messages.readonly", label: "Read messages in those conversations" },
];

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function isGoogleChatPilotEmail(email) {
  return GOOGLE_CHAT_PILOT_EMAILS.includes(normalizeEmail(email));
}

// A Google "Web application" client id, e.g.
// 123456789012-abcdefghijklmnop.apps.googleusercontent.com.
export function isValidWebClientId(value) {
  return /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(String(value || "").trim());
}