import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  GOOGLE_CONNECTOR_ID,
  MAX_SELECTED_CALENDARS,
  buildGoogleDayMap,
  isCurrentResponse,
  isPilotIdentity,
  overlayCacheKey,
  selectedCalendarIds,
} from "@/lib/googleCalendarOverlay";

const KNOWN_STATUSES = new Set([
  "connected",
  "partial",
  "not_connected",
  "revoked",
  "mismatch",
  "unverified",
  "unavailable",
  "disabled",
  "signed_out",
]);

// States that mean the *link* is gone or was never there, so the overlay must
// stop and offer Connect/Reconnect. Everything else (a failed read, a bad
// range) is a fetch problem: "connected" only ever means linked, not fetched.
const CONNECTION_LEVEL = new Set([
  "not_connected",
  "revoked",
  "mismatch",
  "unverified",
  "disabled",
  "signed_out",
]);

const IDLE_SUMMARY = { state: "idle", count: 0, partial: false };

// Read-only Google overlay state for the signed-in user.
//
// Nothing is persisted: events live in memory only, keyed by owner + visible
// range + selected calendars, and are dropped on disconnect, sign-out, account
// switch or a stale response. The only network call on mount is a connection
// probe that reads no Google data; the calendar list is only fetched when the
// "Calendars to show" section is opened.
export default function useGoogleCalendarOverlay({ user, startIso, endIso }) {
  const [status, setStatus] = useState("unknown");
  const [events, setEvents] = useState([]);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(IDLE_SUMMARY);
  // null = nothing chosen yet (the server reads the primary calendar only).
  // An array is an explicit choice, and an empty array means "show none".
  const [selection, setSelection] = useState(null);
  const [calendars, setCalendars] = useState(null);
  const [calendarsState, setCalendarsState] = useState("idle");

  const requestId = useRef(0);
  const probeId = useRef(0);
  const ownerRef = useRef(user?.email || null);
  const loadedKey = useRef("");

  const clear = useCallback(() => {
    requestId.current += 1;
    loadedKey.current = "";
    setEvents([]);
    setLoading(false);
    setSummary(IDLE_SUMMARY);
  }, []);

  // Account switch or sign-out drops every trace of the previous account's
  // data and choices.
  const resetOwner = useCallback(() => {
    clear();
    setEnabled(false);
    setSelection(null);
    setCalendars(null);
    setCalendarsState("idle");
  }, [clear]);

  useEffect(() => {
    const email = user?.email || null;
    if (ownerRef.current === email) return;
    ownerRef.current = email;
    resetOwner();
    setStatus(email ? "unknown" : "signed_out");
  }, [user?.email, resetOwner]);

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
      if (next !== "connected" && next !== "partial") setEnabled(false);
    } catch {
      if (probeId.current === id) setStatus("unavailable");
    }
  }, [user?.email]);

  useEffect(() => {
    probe();
  }, [probe]);

  const selectionKey = selection === null ? "default" : selectedCalendarIds(selection).slice().sort().join(",");
  const cacheKey = useCallback(
    () => `${overlayCacheKey(user?.email, startIso, endIso)}|${selectionKey}`,
    [user?.email, startIso, endIso, selectionKey]
  );

  const load = useCallback(async () => {
    if (!isPilotIdentity(user?.email)) return;
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setSummary((prev) => ({ ...prev, state: "loading" }));
    try {
      const payload = { start: startIso, end: endIso };
      // Only send a selection the person actually made, so an untouched overlay
      // keeps reading the primary calendar.
      if (selection !== null) payload.calendarIds = selectedCalendarIds(selection);

      const res = await base44.functions.invoke("googleCalendarOverlay", payload);
      if (!isCurrentResponse(id, requestId.current)) return;
      const data = res?.data || {};
      const nextStatus = KNOWN_STATUSES.has(data.status) ? data.status : "unavailable";
      const nextEvents = Array.isArray(data.events) ? data.events : [];
      const perCalendar = Array.isArray(data.calendars) ? data.calendars : [];

      if (CONNECTION_LEVEL.has(nextStatus)) {
        // The grant itself is gone or wrong: stop, and say so.
        setStatus(nextStatus);
        setEnabled(false);
        setEvents([]);
        setSummary({ state: "error", count: 0, partial: false });
        return;
      }

      if (nextStatus === "connected" || nextStatus === "partial") {
        const partial =
          nextStatus === "partial" || perCalendar.some((c) => c?.status && c.status !== "ok");
        setStatus(nextStatus);
        setEvents(nextEvents);
        setSummary({ state: "ok", count: nextEvents.length, partial });
        return;
      }

      // A read that failed stays a read failure: the account is still linked,
      // so the switch and the count line stay and only the read is retried.
      setStatus((prev) => (prev === "connected" || prev === "partial" ? prev : nextStatus));
      setEvents([]);
      setSummary({ state: "error", count: 0, partial: false });
    } catch {
      if (isCurrentResponse(id, requestId.current)) {
        setEvents([]);
        setSummary({ state: "error", count: 0, partial: false });
      }
    } finally {
      if (isCurrentResponse(id, requestId.current)) setLoading(false);
    }
  }, [user?.email, startIso, endIso, selection]);

  // One fetch per owner + visible range + selection, only while the toggle is on.
  useEffect(() => {
    if (!user?.email) return;
    if (!enabled) {
      clear();
      return;
    }
    const key = cacheKey();
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    load();
  }, [enabled, user?.email, cacheKey, load, clear]);

  const refresh = useCallback(() => {
    loadedKey.current = cacheKey();
    load();
  }, [load, cacheKey]);

  // Calendar metadata, behind the same server identity gate. Called only when
  // the "Calendars to show" section is opened.
  const loadCalendars = useCallback(async () => {
    if (!isPilotIdentity(user?.email)) return;
    setCalendarsState("loading");
    try {
      const res = await base44.functions.invoke("googleCalendarOverlay", { calendars: true });
      const data = res?.data || {};
      if (data.status !== "connected" || !Array.isArray(data.calendars)) {
        setCalendarsState("error");
        return;
      }
      const list = data.calendars.filter((c) => c && typeof c.id === "string");
      setCalendars(list);
      setCalendarsState("ready");
      // A calendar that is no longer readable leaves the selection, so the
      // overlay never keeps asking for something it can't have.
      setSelection((prev) => {
        if (prev === null) return prev;
        const allowed = new Set(list.map((c) => c.id));
        return prev.filter((id) => allowed.has(id));
      });
    } catch {
      setCalendarsState("error");
    }
  }, [user?.email]);

  const toggleCalendar = useCallback((id) => {
    if (typeof id !== "string" || !id) return;
    setSelection((prev) => {
      const current = prev === null ? ["primary"] : prev;
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= MAX_SELECTED_CALENDARS) return current;
      return [...current, id];
    });
  }, []);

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
    resetOwner();
    try {
      await base44.connectors.disconnectAppUser(GOOGLE_CONNECTOR_ID);
      setStatus("not_connected");
    } catch {
      // The grant is still there, so say so instead of pretending it's gone.
      setStatus("connected");
    }
  }, [resetOwner]);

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
    enabled: enabled && (status === "connected" || status === "partial"),
    toggleEnabled,
    loading,
    summary,
    connect,
    disconnect,
    refresh,
    retryStatus: probe,
    calendars,
    calendarsState,
    loadCalendars,
    selection: selectedCalendarIds(selection),
    hasChosenCalendars: selection !== null,
    toggleCalendar,
    maxCalendars: MAX_SELECTED_CALENDARS,
  };
}