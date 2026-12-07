// Google Chat pilot allowlist.
// Exact, lowercase-normalized app account emails only — no wildcards, no roles.
// The server enforces the same list in base44/shared/googleChatPilot.ts.
export const GOOGLE_CHAT_PILOT_EMAILS = [
  "ben@encorewood.com",
  "team@encorewood.com",
];

export const GOOGLE_CHAT_URL = "https://chat.google.com/";

// Read-only scopes the per-user connection would need, plus identity verification.
export const GOOGLE_CHAT_SCOPES = [
  {
    id: "chat.spaces.readonly",
    label: "See the spaces, DMs and group chats you belong to",
  },
  {
    id: "chat.messages.readonly",
    label: "Read messages in those conversations",
  },
  {
    id: "openid email",
    label: "Confirm the connected Google account is your Encore email",
  },
];

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function isGoogleChatPilotEmail(email) {
  return GOOGLE_CHAT_PILOT_EMAILS.includes(normalizeEmail(email));
}