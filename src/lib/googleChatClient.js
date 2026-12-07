// Read-only Google Chat API access with the user's own short-lived token.
// Every call goes to a fixed Google origin. No token is ever persisted, logged
// or sent anywhere but Google, and nothing here can write to Chat.
import {
  CHAT_API_BASE,
  REQUIRED_CHAT_SCOPES,
  USERINFO_URL,
  normalizeEmail,
} from "./googleChatPilot.js";

export class ChatError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = "ChatError";
    this.code = code;
  }
}

// ---------------------------------------------------------------- token checks

export function tokenFromResponse(response) {
  if (!response || typeof response !== "object") throw new ChatError("missing_token");
  if (response.error) throw new ChatError(String(response.error));
  const accessToken = response.access_token;
  if (!accessToken) throw new ChatError("missing_token");
  const expiresIn = Number(response.expires_in);
  return {
    accessToken,
    expiresInMs: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn * 1000 : 0,
  };
}

const scopeTail = (scope) => String(scope || "").split("/").pop();

export function grantedScopes(scope) {
  return String(scope || "")
    .split(/\s+/)
    .filter(Boolean)
    .map(scopeTail);
}

export function missingScopes(scope) {
  const granted = grantedScopes(scope);
  return REQUIRED_CHAT_SCOPES.filter((required) => !granted.includes(required));
}

export function emailsMatch(a, b) {
  return Boolean(normalizeEmail(a)) && normalizeEmail(a) === normalizeEmail(b);
}

// ------------------------------------------------------------- Google identity

async function readJson(response, code) {
  if (!response.ok) throw new ChatError(code || "request_failed", `HTTP ${response.status}`);
  return response.json();
}

export async function verifyIdentity({ accessToken, expectedEmail, fetchImpl = fetch, signal }) {
  const response = await fetchImpl(USERINFO_URL, {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  if (response.status === 401) throw new ChatError("unauthorized");
  const profile = await readJson(response, "userinfo_failed");
  const email = normalizeEmail(profile?.email);
  if (!profile?.email_verified || !email) throw new ChatError("email_unverified");
  if (!emailsMatch(email, expectedEmail)) throw new ChatError("email_mismatch");
  return { email };
}

// ------------------------------------------------------------------- Chat API

async function chatGet(url, accessToken, fetchImpl, signal) {
  const response = await fetchImpl(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  if (response.status === 401) throw new ChatError("unauthorized");
  if (response.status === 403) throw new ChatError("forbidden");
  if (response.status === 429) throw new ChatError("rate_limited");
  return readJson(response, "chat_request_failed");
}

export async function listSpaces({ accessToken, pageToken, pageSize = 50, fetchImpl = fetch, signal }) {
  const url = new URL(`${CHAT_API_BASE}/spaces`);
  url.searchParams.set("pageSize", String(pageSize));
  if (pageToken) url.searchParams.set("pageToken", pageToken);
  const data = await chatGet(url.toString(), accessToken, fetchImpl, signal);
  return {
    spaces: Array.isArray(data?.spaces) ? data.spaces : [],
    nextPageToken: data?.nextPageToken || null,
  };
}

export async function listMessages({
  accessToken,
  spaceName,
  pageToken,
  pageSize = 30,
  fetchImpl = fetch,
  signal,
}) {
  // Only a Chat resource name is ever accepted here, never a caller-built URL.
  if (!/^spaces\/[A-Za-z0-9_-]+$/.test(String(spaceName || ""))) throw new ChatError("bad_space");
  const url = new URL(`${CHAT_API_BASE}/${spaceName}/messages`);
  url.searchParams.set("pageSize", String(pageSize));
  if (pageToken) url.searchParams.set("pageToken", pageToken);
  const data = await chatGet(url.toString(), accessToken, fetchImpl, signal);
  return {
    messages: Array.isArray(data?.messages) ? data.messages : [],
    nextPageToken: data?.nextPageToken || null,
  };
}

// ------------------------------------------------------------------ view models

export function chatSpaceView(space) {
  const spaceType = space?.spaceType;
  const type = spaceType === "DIRECT_MESSAGE" ? "dm" : spaceType === "GROUP_CHAT" ? "group" : "space";
  const fallback = type === "dm" ? "Direct message" : type === "group" ? "Group chat" : "Space";
  const memberCount = Number(space?.memberCount);
  return {
    id: space?.name || "",
    name: space?.name || "",
    label: String(space?.displayName || fallback).trim(),
    type,
    memberCount: Number.isFinite(memberCount) && memberCount > 0 ? memberCount : null,
  };
}

// Chat `text` is rendered as plain text only — tags are stripped and no HTML,
// attachment preview or link is ever rendered.
export function plainText(value) {
  return String(value || "")
    .replace(/<users\/[^>]+>/g, "@member")
    .replace(/<[^>]*>/g, "")
    .trim();
}

export function chatMessageView(message) {
  return {
    id: message?.name || "",
    author: String(message?.sender?.displayName || "Unknown member").trim(),
    text: plainText(message?.text),
    time: message?.createTime || null,
  };
}