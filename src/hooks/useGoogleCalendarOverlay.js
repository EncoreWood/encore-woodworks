import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  GOOGLE_CONNECTOR_ID,
  buildGoogleDayMap,
  isCurrentResponse,
  overlayCacheKey,
} from "@/lib/googleCalendarOverlay";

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

  // Connection probe (no Google API read) so the menu can say Connect or Manage.
  useEffect(() => {
    if (!user?.email) {
      setStatus("signed_out");
      return;
    }
    let cancelled = false;
    setStatus("unknown");
    base44.functions
      .invoke("googleCalendarOverlay", { check: true })
      .then((res) => {
        if (cancelled) return;
        const next = res?.data?.status || "unavailable";
        setStatus(next);
        if (next !== "connected") setEnabled(false);
      })
      .catch(() => {
        if (!cancelled) setStatus("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [user?.email]);

  const load = useCallback(async () => {
    if (!user?.email) return;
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
    const url = await base44.connectors.connectAppUser(GOOGLE_CONNECTOR_ID);
    // A handle is needed to notice when consent finishes; the URL is the
    // platform's own OAuth page, never user input.
    const popup = window.open(url, "_blank");
    if (!popup) return;
    const timer = setInterval(() => {
      if (!popup.closed) return;
      clearInterval(timer);
      loadedKey.current = "";
      base44.functions
        .invoke("googleCalendarOverlay", { check: true })
        .then((res) => setStatus(res?.data?.status || "unavailable"))
        .catch(() => setStatus("unavailable"));
    }, 500);
  }, []);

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
    status,
    events,
    dayMap,
    enabled: enabled && status === "connected",
    toggleEnabled,
    loading,
    connect,
    disconnect,
    refresh,
  };
}