// Google Identity Services token model adapter.
//
// Loads Google's own script from its fixed origin and asks for an access token
// only inside the explicit Connect click. The token never leaves this tab: it is
// handed straight to the in-memory session, and revoke() drops it at Google.
import { GIS_SRC } from "./googleChatPilot";

export class GisError extends Error {
  constructor(code) {
    super(code);
    this.name = "GisError";
    this.code = code;
  }
}

let loadPromise = null;

export function loadGis() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new GisError("gis_unavailable"));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) resolve();
      else reject(new GisError("gis_unavailable"));
    };
    script.onerror = () => reject(new GisError("gis_unavailable"));
    document.head.appendChild(script);
  }).catch((error) => {
    loadPromise = null;
    throw error;
  });

  return loadPromise;
}

// Resolves with Google's token response ({ access_token, expires_in, scope }) or
// { error: "access_denied" } when the popup was closed or declined. It never
// redirects the page: only Google's authorization popup is used.
export async function requestGoogleToken({ clientId, scopes }) {
  await loadGis();

  return new Promise((resolve, reject) => {
    let client;
    try {
      client = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: scopes.join(" "),
        callback: (response) => resolve(response || { error: "consent_failed" }),
        error_callback: (error) => {
          const type = error?.type || "consent_failed";
          if (type === "popup_closed") resolve({ error: "access_denied" });
          else reject(new GisError(type === "popup_failed_to_open" ? "popup_blocked" : type));
        },
      });
      client.requestAccessToken({ prompt: "consent" });
    } catch {
      reject(new GisError("gis_unavailable"));
    }
  });
}

export function revokeGoogleToken(accessToken) {
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken, () => {});
  } catch {
    // Best effort: the token is discarded from memory either way.
  }
}