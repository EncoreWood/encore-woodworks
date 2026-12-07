// Server-side Google Chat pilot allowlist.
// Mirrors src/lib/googleChatPilot.js. Exact, lowercase-normalized emails only.
export const GOOGLE_CHAT_PILOT_EMAILS = [
  "ben@encorewood.com",
  "team@encorewood.com",
];

export const GOOGLE_CHAT_SCOPES = [
  "chat.spaces.readonly",
  "chat.messages.readonly",
  "openid email",
];

export function normalizeEmail(email: string) {
  return String(email || "").trim().toLowerCase();
}

export function isGoogleChatPilotEmail(email: string) {
  return GOOGLE_CHAT_PILOT_EMAILS.includes(normalizeEmail(email));
}