// Mock tests for the Google Chat pilot. Nothing here touches Google: every
// request is an injected fake, so these run with `node --test`.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  CHAT_SCOPES,
  REQUIRED_CHAT_SCOPES,
  isGoogleChatPilotEmail,
  isValidWebClientId,
} from "../googleChatPilot.js";
import { createGoogleChatSession, INITIAL_CHAT_STATE } from "../googleChatSession.js";
import { chatMessageView, chatSpaceView, missingScopes } from "../googleChatClient.js";

const APP_EMAIL = "ben@encorewood.com";
const CLIENT_ID = "123456789012-abcdefghijklmnopqrst.apps.googleusercontent.com";
const ALL_SCOPES = CHAT_SCOPES.join(" ");

const token = (scope = ALL_SCOPES) => ({
  access_token: "ya29.test-token",
  expires_in: 3600,
  scope,
});

const jsonResponse = (data, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data,
});

function createFetch({ userinfo, spaces, messages } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const href = String(url);
    calls.push({ url: href, init });
    if (href.includes("openidconnect.googleapis.com")) {
      return userinfo ? userinfo() : jsonResponse({ email: APP_EMAIL, email_verified: true });
    }
    if (href.includes("/messages")) {
      if (messages) return messages(href, init);
      return jsonResponse({ messages: [] });
    }
    if (href.includes("/spaces")) {
      if (spaces) return spaces(href, init);
      return jsonResponse({ spaces: [] });
    }
    throw new Error(`Unexpected request ${href}`);
  };
  return { fetchImpl, calls };
}

const chatCalls = (calls) => calls.filter((call) => call.url.includes("chat.googleapis.com"));

function build({ clientId = CLIENT_ID, requestToken, fetchImpl, ...rest } = {}) {
  const states = [];
  const session = createGoogleChatSession({
    clientId,
    expectedEmail: APP_EMAIL,
    requestToken: requestToken || (async () => token()),
    fetchImpl,
    onState: (state) => states.push(state),
    // Never leave a real expiry timer behind between tests.
    setTimeoutImpl: () => 0,
    clearTimeoutImpl: () => {},
    ...rest,
  });
  return { session, states };
}

// --------------------------------------------------------------- app access

test("refuses every app account outside the pilot", () => {
  assert.equal(isGoogleChatPilotEmail("ben@encorewood.com"), true);
  assert.equal(isGoogleChatPilotEmail(" TEAM@EncoreWood.com "), true);
  assert.equal(isGoogleChatPilotEmail("someone@encorewood.com"), false);
  assert.equal(isGoogleChatPilotEmail(""), false);
  assert.equal(isGoogleChatPilotEmail(null), false);
});

test("Connect is disabled and nothing is requested without configuration", async () => {
  let requested = false;
  const { session } = build({
    clientId: "",
    requestToken: async () => {
      requested = true;
      return token();
    },
    fetchImpl: createFetch().fetchImpl,
  });

  assert.equal(session.canConnect(), false);
  await session.connect();
  assert.equal(requested, false);
  assert.equal(session.getState().status, "unconfigured");
});

test("a client id must be a public web client id", () => {
  assert.equal(isValidWebClientId(CLIENT_ID), true);
  assert.equal(isValidWebClientId(""), false);
  assert.equal(isValidWebClientId("abcdefghijklmnop.apps.googleusercontent.com"), false);
  assert.equal(isValidWebClientId("GOCSPX-a-client-secret"), false);
  assert.equal(isValidWebClientId("AIzaSyNotAClientId"), false);
});

// ------------------------------------------------------------- no early reads

test("makes zero Google calls before an explicit Connect", async () => {
  const { fetchImpl, calls } = createFetch();
  const { session } = build({ fetchImpl });
  assert.equal(calls.length, 0);
  assert.equal(session.getState().status, INITIAL_CHAT_STATE.status);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(calls.length, 0);
});

test("denied consent reads nothing", async () => {
  const { fetchImpl, calls } = createFetch();
  const { session } = build({
    fetchImpl,
    requestToken: async () => ({ error: "access_denied" }),
  });
  await session.connect();
  assert.equal(session.getState().status, "denied");
  assert.equal(calls.length, 0);
});

test("missing read-only scopes stop before identity and Chat calls", async () => {
  const { fetchImpl, calls } = createFetch();
  const { session } = build({
    fetchImpl,
    requestToken: async () =>
      token("openid email https://www.googleapis.com/auth/chat.spaces.readonly"),
  });
  await session.connect();
  assert.equal(session.getState().status, "missing_scope");
  assert.equal(calls.length, 0);
  assert.deepEqual(missingScopes("https://www.googleapis.com/auth/chat.spaces.readonly"), [
    REQUIRED_CHAT_SCOPES[1],
  ]);
});

test("a Google account that is not the app account is refused before any Chat call", async () => {
  const { fetchImpl, calls } = createFetch({
    userinfo: () => jsonResponse({ email: "other@gmail.com", email_verified: true }),
  });
  const { session } = build({ fetchImpl });
  await session.connect();
  assert.equal(session.getState().status, "email_mismatch");
  assert.equal(chatCalls(calls).length, 0);
  assert.equal(session.getState().spaces.length, 0);
});

test("an unverified Google email is refused before any Chat call", async () => {
  const { fetchImpl, calls } = createFetch({
    userinfo: () => jsonResponse({ email: APP_EMAIL, email_verified: false }),
  });
  const { session } = build({ fetchImpl });
  await session.connect();
  assert.equal(session.getState().status, "error");
  assert.equal(session.getState().error, "email_unverified");
  assert.equal(chatCalls(calls).length, 0);
});

// ------------------------------------------------------------- reading chats

test("lists member conversations and reads messages as plain text", async () => {
  const { fetchImpl, calls } = createFetch({
    spaces: () =>
      jsonResponse({
        spaces: [
          { name: "spaces/AAA", displayName: "Shop Floor", spaceType: "SPACE", memberCount: 12 },
          { name: "spaces/BBB", spaceType: "DIRECT_MESSAGE" },
          { name: "spaces/CCC", displayName: "Install Crew", spaceType: "GROUP_CHAT" },
        ],
      }),
    messages: () =>
      jsonResponse({
        messages: [
          {
            name: "spaces/AAA/messages/1",
            text: "<users/123> door is hung",
            sender: { displayName: "Dana" },
            createTime: "2026-12-07T18:00:00Z",
          },
        ],
      }),
  });
  const { session } = build({ fetchImpl });

  await session.connect();
  const state = session.getState();
  assert.equal(state.status, "ready");
  assert.equal(state.email, APP_EMAIL);
  assert.deepEqual(
    state.spaces.map((space) => [space.label, space.type]),
    [
      ["Shop Floor", "space"],
      ["Direct message", "dm"],
      ["Install Crew", "group"],
    ],
  );
  assert.equal(state.spaces[0].memberCount, 12);

  await session.selectSpace(state.spaces[0]);
  const after = session.getState();
  assert.equal(after.selectedSpaceId, "spaces/AAA");
  assert.equal(after.messages.length, 1);
  assert.equal(after.messages[0].author, "Dana");
  assert.equal(after.messages[0].text, "@member door is hung");
  assert.ok(chatCalls(calls).some((call) => call.url.includes("/spaces/AAA/messages")));
});

test("pages through conversations and messages", async () => {
  const { fetchImpl, calls } = createFetch({
    spaces: (href) =>
      href.includes("pageToken=spaces-2")
        ? jsonResponse({ spaces: [{ name: "spaces/BBB", displayName: "Second" }] })
        : jsonResponse({
            spaces: [{ name: "spaces/AAA", displayName: "First" }],
            nextPageToken: "spaces-2",
          }),
    messages: (href) =>
      href.includes("pageToken=msg-2")
        ? jsonResponse({ messages: [{ name: "m2", text: "older", sender: { displayName: "Sam" } }] })
        : jsonResponse({
            messages: [{ name: "m1", text: "newer", sender: { displayName: "Sam" } }],
            nextPageToken: "msg-2",
          }),
  });
  const { session } = build({ fetchImpl });

  await session.connect();
  assert.equal(session.getState().nextSpacesToken, "spaces-2");
  await session.loadMoreSpaces();
  assert.deepEqual(
    session.getState().spaces.map((space) => space.label),
    ["First", "Second"],
  );

  await session.selectSpace({ name: "spaces/AAA" });
  assert.equal(session.getState().nextMessagesToken, "msg-2");
  await session.loadMoreMessages();
  assert.deepEqual(
    session.getState().messages.map((message) => message.text),
    ["newer", "older"],
  );
  assert.ok(calls.some((call) => call.url.includes("pageToken=msg-2")));
});

test("an expired token clears the token, conversations and messages", async () => {
  const timers = [];
  const { fetchImpl } = createFetch({
    spaces: () => jsonResponse({ spaces: [{ name: "spaces/AAA", displayName: "Shop" }] }),
    messages: () =>
      jsonResponse({ messages: [{ name: "m1", text: "hello", sender: { displayName: "Dana" } }] }),
  });
  const { session } = build({
    fetchImpl,
    setTimeoutImpl: (fn) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimeoutImpl: () => {},
  });

  await session.connect();
  await session.selectSpace({ name: "spaces/AAA" });
  assert.equal(session.getState().messages.length, 1);

  timers.forEach((fn) => fn());
  const state = session.getState();
  assert.equal(state.status, "expired");
  assert.equal(state.email, null);
  assert.deepEqual(state.spaces, []);
  assert.deepEqual(state.messages, []);
});

test("disconnect aborts in-flight reads, clears data and revokes the token", async () => {
  let messageSignal = null;
  let revoked = null;
  const fetchImpl = (url, init) => {
    const href = String(url);
    if (href.includes("openidconnect")) {
      return Promise.resolve(jsonResponse({ email: APP_EMAIL, email_verified: true }));
    }
    if (href.includes("/messages")) {
      messageSignal = init.signal;
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    }
    return Promise.resolve(jsonResponse({ spaces: [{ name: "spaces/AAA", displayName: "Shop" }] }));
  };

  const { session } = build({
    fetchImpl,
    revokeToken: (accessToken) => {
      revoked = accessToken;
    },
  });

  await session.connect();
  session.selectSpace({ name: "spaces/AAA" });
  await new Promise((resolve) => setTimeout(resolve, 0));

  session.disconnect();

  assert.equal(messageSignal.aborted, true);
  assert.equal(revoked, "ya29.test-token");
  const state = session.getState();
  assert.equal(state.status, "idle");
  assert.deepEqual(state.spaces, []);
  assert.deepEqual(state.messages, []);
});

test("view models strip markup and never keep HTML", () => {
  const space = chatSpaceView({ name: "spaces/AAA", spaceType: "SPACE" });
  assert.equal(space.label, "Space");
  assert.equal(space.memberCount, null);

  const message = chatMessageView({
    name: "m1",
    text: '<b>bold</b> <a href="https://evil.test">link</a> <users/9>',
    sender: {},
  });
  assert.equal(message.text, "bold link @member");
  assert.equal(message.author, "Unknown member");
});