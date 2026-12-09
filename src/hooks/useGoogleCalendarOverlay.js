import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  GOOGLE_CONNECTOR_ID,
  buildGoogleDayMap,
  isCurrentResponse,
  isPilotIdentity,
  overlayCacheKey,
} from "@/lib/googleCalendarOverlay";

const KNOWN_STATUSES = new Set([
  "connected",
  "not_connected",
  "revoked",
  "mismatch",
  "unverified",
  "unavailable",
  "disabled",
  "signed_out",
]);

// Read-only Google overlay state for the signed-in user.
//
// Nothing is persisted: events live in memory only, keyed by owner + visible
// range, and are dropped on disconnect, sign-out, account switch or a stale
// response. The only network call on mount is a connection probe that reads no
// Google data.
export default function useGoogleCalendarOverlay({ user, startIso, endIso }) {
  const [status, setStatus] = useState("unknown");
  const [events, setEvents] = useState([]);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);

  const requestId = useRef(0);
  const probeId = useRef(0);
  const ownerRef = useRef(user?.email || null);
  const loadedKey = useRef("");

  const clear = useCallback(() => {
    requestId.current += 1;
    loadedKey.current = "";
    setEvents([]);
    setLoading(false);
  }, []);

  // Account switch or sign-out drops every trace of the previous account's data.
  useEffect(() => {
    const email = user?.email || null;
    if (ownerRef.current === email) return;
    ownerRef.current = email;
    clear();
    setEnabled(false);
    setStatus(email ? "unknown" : "signed_out");
  }, [user?.email, clear]);

  // UI gate, from the signed-in identity only. A shared login, a client, an
  // admin who isn't the pilot, and a signed-out visitor are all "disabled"
  // here without a single network call.
  const eligible = isPilotIdentity(user?.email);

  // Connection probe (no Google API read). Only an eligible identity asks; the
  // server still re-checks the same allowlist and stays authoritative.
  const probe = useCallback(async () => {
    if (!user?.email) {
      setStatus("signed_out");
      return;
    }
    if (!isPilotIdentity(user.email)) {
      setStatus("disabled");
      return;
    }
    const id = probeId.current + 1;
    probeId.current = id;
    setStatus("unknown");
    try {
      const res = await base44.functions.invoke("googleCalendarOverlay", { check: true });
      if (probeId.current !== id) return;
      const next = res?.data?.status;
      setStatus(KNOWN_STATUSES.has(next) ? next : "unavailable");
      if (next !== "connected") setEnabled(false);
    } catch {
      if (probeId.current === id) setStatus("unavailable");
    }
  }, [user?.email]);

  useEffect(() => {
    probe();
  }, [probe]);

  const load = useCallback(async () => {
    if (!isPilotIdentity(user?.email)) return;
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    try {
      const res = await base44.functions.invoke("googleCalendarOverlay", {
        start: startIso,
        end: endIso,
      });
      if (!isCurrentResponse(id, requestId.current)) return;
      const data = res?.data || {};
      setStatus(data.status || "unavailable");
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch {
      if (isCurrentResponse(id, requestId.current)) {
        setStatus("unavailable");
        setEvents([]);
      }
    } finally {
      if (isCurrentResponse(id, requestId.current)) setLoading(false);
    }
  }, [user?.email, startIso, endIso]);

  // One fetch per owner + visible range, only while the toggle is on.
  useEffect(() => {
    if (!user?.email) return;
    if (!enabled) {
      clear();
      return;
    }
    const key = overlayCacheKey(user.email, startIso, endIso);
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    load();
  }, [enabled, user?.email, startIso, endIso, load, clear]);

  const refresh = useCallback(() => {
    loadedKey.current = overlayCacheKey(user?.email, startIso, endIso);
    load();
  }, [load, user?.email, startIso, endIso]);

  const connect = useCallback(async () => {
    // OAuth is only ever reached from an eligible identity with a missing grant.
    if (!isPilotIdentity(user?.email)) return;
    const url = await base44.connectors.connectAppUser(GOOGLE_CONNECTOR_ID);
    // A handle is needed to notice when consent finishes; the URL is the
    // platform's own OAuth page, never user input.
    const popup = window.open(url, "_blank");
    if (!popup) return;
    const timer = setInterval(() => {
      if (!popup.closed) return;
      clearInterval(timer);
      loadedKey.current = "";
      probe();
    }, 500);
  }, [probe, user?.email]);

  const disconnect = useCallback(async () => {
    clear();
    setEnabled(false);
    try {
      await base44.connectors.disconnectAppUser(GOOGLE_CONNECTOR_ID);
      setStatus("not_connected");
    } catch {
      // The grant is still there, so say so instead of pretending it's gone.
      setStatus("connected");
    }
  }, [clear]);

  const toggleEnabled = useCallback(
    (next) => {
      if (!next) {
        clear();
        setEnabled(false);
        return;
      }
      setEnabled(true);
    },
    [clear]
  );

  const dayMap = useMemo(() => buildGoogleDayMap(events), [events]);

  return {
    eligible,
    status,
    events,
    dayMap,
    enabled: enabled && status === "connected",
    toggleEnabled,
    loading,
    connect,
    disconnect,
    refresh,
    retryStatus: probe,
  };
}