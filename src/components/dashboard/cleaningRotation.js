import { format, startOfWeek, addDays } from "date-fns";

export function getWeekMonday(date) {
  const d = startOfWeek(date, { weekStartsOn: 1 });
  return format(d, "yyyy-MM-dd");
}

export function getDateForDayName(weekStart, dayName) {
  const days = { Monday: 0, Tuesday: 1, Wednesday: 2, Thursday: 3, Friday: 4 };
  const offset = days[dayName] ?? 0;
  const base = new Date(weekStart + "T00:00:00");
  return format(addDays(base, offset), "MMM d");
}

const splitPeople = (value) =>
  (value || "").split(",").map((s) => s.trim()).filter(Boolean);

/**
 * Get the rotation pool from stored schedules.
 * Uses the latest rotation_pool field; falls back to building from rotating_person history.
 */
export function getRotationPool(schedules, archivedNames) {
  const sorted = [...schedules]
    .filter(s => s.week_start)
    .sort((a, b) => a.week_start.localeCompare(b.week_start));

  // Use rotation_pool from the latest record that has it
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].rotation_pool && sorted[i].rotation_pool.length > 0) {
      return sorted[i].rotation_pool.filter(p => !archivedNames.has(p));
    }
  }

  // Fallback: build from all rotating_person fields (legacy)
  const pool = [];
  sorted.forEach(cs => {
    if (cs.rotating_person) {
      cs.rotating_person.split(", ").map(s => s.trim()).filter(Boolean).forEach(p => {
        if (!pool.includes(p) && !archivedNames.has(p)) pool.push(p);
      });
    }
  });
  return pool;
}

/**
 * The pair that cleans after `pair`: the two people whose turn is next in the
 * queue. Walking the pool this way never gives anyone back-to-back cleaning
 * days and keeps every person's turns at the same interval the pool allows.
 */
export function pairAfter(pool, pair) {
  const clean = (pool || []).filter(Boolean);
  const n = clean.length;
  if (!n) return [];

  let last = pair && pair.length ? clean.indexOf(pair[pair.length - 1]) : -1;
  if (last < 0 && pair && pair.length) last = clean.indexOf(pair[0]);
  const start = last < 0 ? 0 : last + 1;

  const p1 = clean[start % n];
  const p2 = clean[(start + 1) % n];
  return p1 === p2 ? [p1] : [p1, p2];
}

/**
 * `count` cleaning slots in a row (day 1, day 2, next week's day 1, …), each
 * two people, taken in turn from the pool.
 */
export function rotationPairs(pool, count) {
  const out = [];
  let pair = [];
  for (let i = 0; i < count; i += 1) {
    pair = pairAfter(pool, pair);
    out.push(pair);
  }
  return out;
}

/**
 * Both cleaning pairs for a week.
 * - A saved week shows exactly what is stored for it.
 * - An unsaved week continues the rotation from the last saved week, so turns
 *   stay evenly spaced and nobody cleans two days running.
 */
export function computeWeekPairs(schedules, weekMonday, pool, archivedNames) {
  const clean = (pool || []).filter(Boolean);
  if (clean.length === 0) return { day1: [], day2: [] };

  const sorted = [...(schedules || [])]
    .filter((s) => s.week_start)
    .sort((a, b) => a.week_start.localeCompare(b.week_start));

  const live = (value) => splitPeople(value).filter((p) => !archivedNames.has(p));
  const storedPair = (value) => live(value).slice(0, 2);

  const exact = sorted.find((s) => s.week_start === weekMonday);
  if (exact) {
    const day1 = storedPair((exact.permanent_pair || []).join(", "));
    const day2 = storedPair(exact.rotating_person);
    return {
      day1: day1.length ? day1 : clean.slice(0, 2),
      day2: day2.length ? day2 : pairAfter(clean, day1),
    };
  }

  let ref = null;
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    if (sorted[i].week_start <= weekMonday) {
      ref = sorted[i];
      break;
    }
  }

  if (!ref) {
    const [first, second] = rotationPairs(clean, 2);
    return { day1: first, day2: second };
  }

  const refDay1 = storedPair((ref.permanent_pair || []).join(", "));
  let cursor = storedPair(ref.rotating_person);
  if (!cursor.length) cursor = pairAfter(clean, refDay1);

  const weeksAhead = Math.round(
    (new Date(`${weekMonday}T00:00:00`) - new Date(`${ref.week_start}T00:00:00`)) /
      (7 * 24 * 60 * 60 * 1000)
  );

  // Day 1 of the target week is the slot right after the reference week's day 2.
  let day1 = cursor;
  for (let i = 0; i < weeksAhead * 2 - 1; i += 1) day1 = pairAfter(clean, day1);
  const day2 = pairAfter(clean, day1);
  return { day1, day2 };
}

/**
 * The rotating pair shown for a week's second cleaning day.
 */
export function computeRotatingPair(schedules, weekMonday, pool, archivedNames) {
  return computeWeekPairs(schedules, weekMonday, pool, archivedNames).day2;
}