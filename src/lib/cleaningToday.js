import { format } from "date-fns";
import { getWeekMonday, getRotationPool, computeWeekPairs } from "@/components/dashboard/cleaningRotation";

const DAY_OFFSET = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5 };

/**
 * Today's cleaning duty, resolved with the exact rotation the Calendar shows
 * (saved week if there is one, otherwise the projected week).
 * Returns null when today is not a cleaning day.
 */
export function getTodayCleaning(schedules, employees, date = new Date()) {
  const sorted = [...(schedules || [])]
    .filter((s) => s.week_start)
    .sort((a, b) => a.week_start.localeCompare(b.week_start));
  if (sorted.length === 0) return null;

  const archivedNames = new Set(
    (employees || []).filter((e) => e.archived).map((e) => e.full_name)
  );
  const weekMonday = getWeekMonday(date);
  const pool = getRotationPool(sorted, archivedNames);
  const exact = sorted.find((s) => s.week_start === weekMonday);

  let base = exact;
  if (!base) {
    for (let i = sorted.length - 1; i >= 0; i -= 1) {
      if (sorted[i].week_start <= weekMonday) {
        base = sorted[i];
        break;
      }
    }
  }
  if (!base) base = sorted[sorted.length - 1];

  const pairs = computeWeekPairs(sorted, weekMonday, pool, archivedNames);
  const week = {
    ...base,
    id: exact?.id || `virtual-${weekMonday}`,
    week_start: weekMonday,
    permanent_pair: pairs.day1,
    rotating_person: pairs.day2.join(", "),
    day1_sub: exact?.day1_sub || null,
    day1_sub_for: exact?.day1_sub_for || null,
    day2_sub: exact?.day2_sub || null,
    day2_sub_for: exact?.day2_sub_for || null,
    completed_day1: !!exact?.completed_day1,
    completed_day2: !!exact?.completed_day2,
  };

  const dateStr = format(date, "yyyy-MM-dd");
  const dayFor = (dayName) => {
    if (!dayName) return null;
    const d = new Date(`${weekMonday}T00:00:00`);
    d.setDate(d.getDate() + (DAY_OFFSET[dayName] || 0) - 1);
    return format(d, "yyyy-MM-dd");
  };

  let slot = null;
  if (dayFor(week.day1_of_week) === dateStr) slot = "day1";
  else if (dayFor(week.day2_of_week) === dateStr) slot = "day2";
  if (!slot) return null;

  const isDay1 = slot === "day1";
  const rotatingPair = (week.rotating_person || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const people = isDay1
    ? week.day1_sub
      ? [...(week.permanent_pair || []).filter((n) => n !== week.day1_sub_for), week.day1_sub]
      : week.permanent_pair || []
    : week.day2_sub
      ? [...rotatingPair.filter((n) => n !== week.day2_sub_for), week.day2_sub]
      : rotatingPair;

  return {
    slot,
    isSaved: !!exact,
    week,
    people,
    label: `Cleaning — ${isDay1 ? week.day1_of_week : week.day2_of_week}${
      isDay1 ? "" : " (rotating)"
    }`,
    completed: isDay1 ? week.completed_day1 : week.completed_day2,
  };
}

/**
 * The record to save when the cleaning task is checked off. A projected week
 * has no record yet, so one is created for it with the pairs it is showing.
 */
export function cleaningWeekPayload(cleaning, completed) {
  const week = cleaning.week;
  const payload = {
    week_start: week.week_start,
    permanent_pair: week.permanent_pair || [],
    rotating_person: week.rotating_person || "",
    rotation_pool: week.rotation_pool || [],
    day1_of_week: week.day1_of_week || null,
    day2_of_week: week.day2_of_week || null,
  };
  if (cleaning.slot === "day1") payload.completed_day1 = completed;
  else payload.completed_day2 = completed;
  return payload;
}