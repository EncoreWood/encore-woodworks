// Framework-free Google Chat session controller.
//
// Holds the user's short-lived access token in memory only (never storage, URL,
// logs or the server), verifies the granted scopes and the Google account email
// against the server-verified app session, and reads conversations read-only.
// Every async step is abortable so a disconnect or account change cannot land.
import {
  chatMessageView,
  chatSpaceView,
  listMessages,
  listSpaces,
  missingScopes,
  tokenFromResponse,
  verifyIdentity,
} from "./googleChatClient.js";
import { CHAT_SCOPES } from "./googleChatPilot.js";

export const INITIAL_CHAT_STATE = {
  status: "idle", // idle | consent | connecting | ready | denied | missing_scope | email_mismatch | expired | unavailable | unconfigured | error
  error: null,
  email: null,
  spaces: [],
  spacesLoading: false,
  nextSpacesToken: null,
  selectedSpaceId: null,
  messages: [],
  messagesLoading: false,
  nextMessagesToken: null,
};

const isAbort = (error) => error?.name === "AbortError" || error?.code === "aborted";

export function createGoogleChatSession(options = {}) {
  const {
    clientId = "",
    expectedEmail = "",
    requestToken = null,
    revokeToken = null,
    fetchImpl = globalThis.fetch,
    onState = () => {},
    setTimeoutImpl = (fn, ms) => setTimeout(fn, ms),
    clearTimeoutImpl = (id) => clearTimeout(id),
  } = options;

  let state = { ...INITIAL_CHAT_STATE };
  let token = null;
  let expiryTimer = null;
  let controller = null;
  let generation = 0;
  let destroyed = false;

  const emit = (patch) => {
    state = { ...state, ...patch };
    if (!destroyed) onState(state);
  };

  const abortInFlight = () => {
    if (controller) {
      controller.abort();
      controller = null;
    }
  };

  const clearToken = () => {
    if (expiryTimer) {
      clearTimeoutImpl(expiryTimer);
      expiryTimer = null;
    }
    token = null;
  };

  const emptyData = () => ({
    email: null,
    spaces: [],
    spacesLoading: false,
    nextSpacesToken: null,
    selectedSpaceId: null,
    messages: [],
    messagesLoading: false,
    nextMessagesToken: null,
  });

  const expire = () => {
    abortInFlight();
    clearToken();
    generation += 1;
    emit({ ...emptyData(), status: "expired", error: null });
  };

  const handleApiError = (error) => {
    if (isAbort(error)) return;
    if (error?.code === "unauthorized") {
      expire();
      return;
    }
    abortInFlight();
    emit({
      status: "error",
      error: error?.code || "request_failed",
      spacesLoading: false,
      messagesLoading: false,
    });
  };

  const scheduleExpiry = (expiresInMs) => {
    if (!expiresInMs || expiresInMs <= 0) return;
    expiryTimer = setTimeoutImpl(() => expire(), expiresInMs);
  };

  async function loadSpaces() {
    if (!token) return;
    const gen = generation;
    abortInFlight();
    controller = new AbortController();
    emit({ spacesLoading: true, error: null });
    try {
      const page = await listSpaces({
        accessToken: token,
        fetchImpl,
        signal: controller.signal,
      });
      if (gen !== generation) return;
      emit({
        spaces: page.spaces.map(chatSpaceView),
        nextSpacesToken: page.nextPageToken,
        spacesLoading: false,
        status: "ready",
      });
    } catch (error) {
      if (gen !== generation) return;
      emit({ spacesLoading: false });
      handleApiError(error);
    }
  }

  async function acceptToken(response, gen) {
    if (response?.error) {
      emit({
        status: response.error === "access_denied" ? "denied" : "error",
        error: String(response.error),
      });
      return;
    }

    let parsed;
    try {
      parsed = tokenFromResponse(response);
    } catch (error) {
      emit({ status: "error", error: error?.code || "missing_token" });
      return;
    }

    const missing = missingScopes(response?.scope);
    if (missing.length > 0) {
      emit({ status: "missing_scope", error: missing.join(", ") });
      return;
    }

    token = parsed.accessToken;
    emit({ status: "connecting", error: null });
    controller = new AbortController();

    let identity;
    try {
      identity = await verifyIdentity({
        accessToken: token,
        expectedEmail,
        fetchImpl,
        signal: controller.signal,
      });
    } catch (error) {
      clearToken();
      if (gen !== generation || isAbort(error)) return;
      if (error?.code === "email_mismatch") {
        emit({ ...emptyData(), status: "email_mismatch", error: error.code });
        return;
      }
      if (error?.code === "unauthorized") {
        emit({ ...emptyData(), status: "expired", error: error.code });
        return;
      }
      emit({ status: "error", error: error?.code || "identity_failed" });
      return;
    }

    if (gen !== generation) return;
    scheduleExpiry(parsed.expiresInMs);
    emit({ status: "ready", email: identity.email });
    await loadSpaces();
  }

  async function connect() {
    if (!clientId) {
      emit({ status: "unconfigured", error: null });
      return;
    }
    if (typeof requestToken !== "function") {
      emit({ status: "unavailable", error: "gis_unavailable" });
      return;
    }
    abortInFlight();
    clearToken();
    generation += 1;
    const gen = generation;
    emit({ status: "consent", error: null });

    let response;
    try {
      response = await requestToken({ clientId, scopes: CHAT_SCOPES });
    } catch (error) {
      if (gen !== generation) return;
      const code = error?.code || "consent_failed";
      emit({
        status: code === "gis_unavailable" || code === "popup_blocked" ? "unavailable" : "error",
        error: code,
      });
      return;
    }
    if (gen !== generation) return;
    await acceptToken(response, gen);
  }

  async function loadMoreSpaces() {
    if (!token || !state.nextSpacesToken || state.spacesLoading) return;
    const gen = generation;
    const pageToken = state.nextSpacesToken;
    controller = new AbortController();
    emit({ spacesLoading: true });
    try {
      const page = await listSpaces({
        accessToken: token,
        pageToken,
        fetchImpl,
        signal: controller.signal,
      });
      if (gen !== generation) return;
      const seen = new Set(state.spaces.map((space) => space.id));
      const more = page.spaces
        .map(chatSpaceView)
        .filter((space) => space.id && !seen.has(space.id));
      emit({
        spaces: [...state.spaces, ...more],
        nextSpacesToken: page.nextPageToken,
        spacesLoading: false,
      });
    } catch (error) {
      if (gen !== generation) return;
      emit({ spacesLoading: false });
      handleApiError(error);
    }
  }

  async function selectSpace(space) {
    if (!token || !space?.name) return;
    const gen = generation;
    abortInFlight();
    controller = new AbortController();
    emit({
      selectedSpaceId: space.name,
      messages: [],
      nextMessagesToken: null,
      messagesLoading: true,
      error: null,
    });
    try {
      const page = await listMessages({
        accessToken: token,
        spaceName: space.name,
        fetchImpl,
        signal: controller.signal,
      });
      if (gen !== generation) return;
      emit({
        messages: page.messages.map(chatMessageView),
        nextMessagesToken: page.nextPageToken,
        messagesLoading: false,
      });
    } catch (error) {
      if (gen !== generation) return;
      emit({ messagesLoading: false });
      handleApiError(error);
    }
  }

  async function loadMoreMessages() {
    if (!token || !state.selectedSpaceId || !state.nextMessagesToken || state.messagesLoading) return;
    const gen = generation;
    const pageToken = state.nextMessagesToken;
    const spaceName = state.selectedSpaceId;
    controller = new AbortController();
    emit({ messagesLoading: true });
    try {
      const page = await listMessages({
        accessToken: token,
        spaceName,
        pageToken,
        fetchImpl,
        signal: controller.signal,
      });
      if (gen !== generation) return;
      emit({
        messages: [...state.messages, ...page.messages.map(chatMessageView)],
        nextMessagesToken: page.nextPageToken,
        messagesLoading: false,
      });
    } catch (error) {
      if (gen !== generation) return;
      emit({ messagesLoading: false });
      handleApiError(error);
    }
  }

  function clearSpace() {
    abortInFlight();
    emit({ selectedSpaceId: null, messages: [], nextMessagesToken: null, messagesLoading: false });
  }

  function disconnect() {
    const current = token;
    generation += 1;
    abortInFlight();
    clearToken();
    emit({ ...INITIAL_CHAT_STATE });
    if (current && typeof revokeToken === "function") {
      try {
        revokeToken(current);
      } catch {
        // Revoking is best effort; the token is already gone from memory.
      }
    }
  }

  function destroy() {
    destroyed = true;
    generation += 1;
    abortInFlight();
    clearToken();
  }

  return {
    connect,
    disconnect,
    destroy,
    selectSpace,
    clearSpace,
    loadMoreSpaces,
    loadMoreMessages,
    getState: () => state,
    canConnect: () => Boolean(clientId) && typeof requestToken === "function",
  };
}