// Shop-local (America/Denver) clock helpers for the scheduled push reminders.
// Every wall clock goes through Intl or the shared day-start helper, so the
// reminders stay correct across the daylight-saving switch.

import { denverDayStart } from "./productionTodayPoints.js";

const SHOP_TIME_ZONE = "America/Denver";

/** The shop's current wall clock: date, hour, minute and minutes since midnight. */
export function shopNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: SHOP_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
  };
}

/** "09:30" -> { hour, minute, minutesOfDay }. Null when the record has no usable time. */
export function parseClock(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value == null ? "" : value).trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!(hour >= 0 && hour <= 23) || !(minute >= 0 && minute <= 59)) return null;
  return { hour, minute, minutesOfDay: hour * 60 + minute };
}

/** Epoch milliseconds of a shop-local day + time of day, DST-safe. */
export function shopInstant(day, minutesOfDay) {
  const midnight = denverDayStart(day);
  if (!midnight) return null;
  return midnight.getTime() + minutesOfDay * 60000;
}

/** 540 -> "9:00 AM". */
export function formatClock12(minutesOfDay) {
  const hour24 = Math.floor(minutesOfDay / 60);
  const minute = minutesOfDay % 60;
  const suffix = hour24 < 12 ? "AM" : "PM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

/** "2026-12-24" -> "Dec 24", read as a plain calendar day. */
export function shortDay(day) {
  const parsed = Date.parse(`${String(day || "").slice(0, 10)}T12:00:00.000Z`);
  if (!Number.isFinite(parsed)) return "";
  return new Date(parsed).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}