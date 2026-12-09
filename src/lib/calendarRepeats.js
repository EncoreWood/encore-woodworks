// Repeat rules for calendar entries.
//
// A rule is stored on the entry's OWN record (GeneralMeeting.recurrence,
// MeetingTask.recurrence) and expanded only while a calendar window is being
// drawn. Nothing is copied, no future row is created and no notice is sent for a
// generated date — the record stays the single source of truth.
//
// Every calculation below is civil-date arithmetic in the viewer's own
// timezone: a weekly rule keeps its weekday across a DST change, and a monthly
// rule on the 31st simply has no occurrence in a shorter month instead of
// sliding onto the 30th.

export const REPEAT_FREQS = ["daily", "weekdays", "weekly", "monthly", "yearly"];

export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MAX_INTERVAL = 52;
const MAX_COUNT = 500;

const pad2 = (value) => String(value).padStart(2, "0");

/* ------------------------------ date keys ------------------------------- */

export function isDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return (
    date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
  );
}

export function keyFromDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

// Local midnight for a civil date, so weekday/month arithmetic follows the
// calendar the viewer is looking at.
export function dateFromKey(key) {
  if (!isDateKey(key)) return null;
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Day difference on civil dates (UTC-normalised, so DST never shifts a day).
const utcOf = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

export function diffInDays(fromKey, toKey) {
  if (!isDateKey(fromKey) || !isDateKey(toKey)) return null;
  return Math.round((utcOf(toKey) - utcOf(fromKey)) / 86400000);
}

export function shiftKey(key, days) {
  const date = dateFromKey(key);
  if (!date) return key;
  date.setDate(date.getDate() + days);
  return keyFromDate(date);
}

export const weekdayOf = (key) => {
  const date = dateFromKey(key);
  return date ? date.getDay() : null;
};

const dayOfMonth = (key) => Number(key.slice(8, 10));
const monthOf = (key) => Number(key.slice(5, 7));
const yearOf = (key) => Number(key.slice(0, 4));

const clampInt = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
};

export function formatKeyLabel(key) {
  const date = dateFromKey(key);
  if (!date) return "";
  return `${MONTH_NAMES[date.getMonth()].slice(0, 3)} ${date.getDate()}, ${date.getFullYear()}`;
}

/* ------------------------------ the rule -------------------------------- */

// A clean, fully-populated rule. Defaults that depend on the entry's own date
// (weekly weekday, monthly day) come from `anchorKey`, so a rule created on a
// Tuesday repeats on Tuesdays unless the owner picks another day.
export function normalizeRepeat(raw, anchorKey = null) {
  if (!raw || typeof raw !== "object") return null;
  const freq = REPEAT_FREQS.includes(raw.freq) ? raw.freq : null;
  if (!freq) return null;

  const anchor = isDateKey(anchorKey) ? anchorKey : null;
  const rule = {
    freq,
    interval: freq === "weekdays" ? 1 : clampInt(raw.interval, 1, MAX_INTERVAL, 1),
  };

  if (freq === "weekly") {
    const weekday = Number(raw.weekday);
    rule.weekday =
      Number.isInteger(weekday) && weekday >= 0 && weekday <= 6
        ? weekday
        : anchor
          ? weekdayOf(anchor)
          : 0;
  }
  if (freq === "monthly") {
    const monthDay = Number(raw.month_day);
    rule.month_day =
      Number.isInteger(monthDay) && monthDay >= 1 && monthDay <= 31
        ? monthDay
        : anchor
          ? dayOfMonth(anchor)
          : 1;
  }

  rule.ends = ["never", "on", "after"].includes(raw.ends) ? raw.ends : "never";
  if (rule.ends === "on" && isDateKey(raw.until)) rule.until = raw.until;
  if (rule.ends === "after") rule.count = clampInt(raw.count, 1, MAX_COUNT, 1);

  return rule;
}

export function defaultRepeat(freq, anchorKey = null) {
  if (!REPEAT_FREQS.includes(freq)) return null;
  return normalizeRepeat({ freq, interval: 1, ends: "never" }, anchorKey);
}

// Checked before anything is written, so an impossible rule never reaches a
// record. Returns the clean rule to store (or null for "does not repeat").
export function validateRepeat(raw, anchorKey) {
  if (!raw || !raw.freq || raw.freq === "none") return { rule: null, error: null };
  if (!REPEAT_FREQS.includes(raw.freq)) {
    return { rule: null, error: "Choose how often this repeats." };
  }
  if (!isDateKey(anchorKey)) {
    return { rule: null, error: "Pick the date first." };
  }

  if (raw.freq !== "weekdays") {
    const rawInterval = raw.interval;
    const interval =
      rawInterval === undefined || rawInterval === null || rawInterval === ""
        ? 1
        : Number(rawInterval);
    if (!Number.isFinite(interval) || interval < 1 || interval > MAX_INTERVAL) {
      return { rule: null, error: `Repeat every 1 to ${MAX_INTERVAL} periods.` };
    }
  }

  const rule = normalizeRepeat(raw, anchorKey);

  if (rule.ends === "on") {
    if (!isDateKey(raw.until)) {
      return { rule: null, error: "Choose the date the repeat ends." };
    }
    if (raw.until < anchorKey) {
      return { rule: null, error: "The end date cannot be before the start date." };
    }
  }
  if (rule.ends === "after") {
    const count = Number(raw.count);
    if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) {
      return { rule: null, error: `End after 1 to ${MAX_COUNT} occurrences.` };
    }
  }

  return { rule, error: null };
}

/* ----------------------------- expansion -------------------------------- */

const daysInMonth = (year, month) => new Date(year, month, 0).getDate();

// How many times a monthly rule has actually occurred up to `dateKey`. Months
// without the chosen day are not occurrences, so they are not counted — this is
// what makes "ends after 3" mean three real dates on the 31st.
function monthlyOccurrenceIndex(rule, anchorKey, dateKey) {
  const months =
    (yearOf(dateKey) - yearOf(anchorKey)) * 12 + (monthOf(dateKey) - monthOf(anchorKey));
  let index = 0;
  for (let step = 0; step <= months; step += rule.interval) {
    const year = yearOf(anchorKey) + Math.floor((monthOf(anchorKey) - 1 + step) / 12);
    const month = ((monthOf(anchorKey) - 1 + step) % 12) + 1;
    if (daysInMonth(year, month) >= rule.month_day) index += 1;
  }
  return index;
}

// Same idea for a yearly rule: Feb 29 only exists in leap years.
function yearlyOccurrenceIndex(rule, anchorKey, dateKey) {
  const years = yearOf(dateKey) - yearOf(anchorKey);
  let index = 0;
  for (let step = 0; step <= years; step += rule.interval) {
    const year = yearOf(anchorKey) + step;
    if (daysInMonth(year, monthOf(anchorKey)) >= dayOfMonth(anchorKey)) index += 1;
  }
  return index;
}

// Weekdays (Mon-Fri) between two civil dates, inclusive.
function countWeekdays(fromKey, toKey) {
  const total = diffInDays(fromKey, toKey) + 1;
  if (total <= 0) return 0;
  const fullWeeks = Math.floor(total / 7);
  let count = fullWeeks * 5;
  let cursor = shiftKey(fromKey, fullWeeks * 7);
  for (let index = 0; index < total % 7; index += 1) {
    const weekday = weekdayOf(cursor);
    if (weekday !== 0 && weekday !== 6) count += 1;
    cursor = shiftKey(cursor, 1);
  }
  return count;
}

// Does this rule land on `dateKey`? O(1) per day, no scanning.
export function occursOn(rawRule, anchorKey, dateKey) {
  if (!isDateKey(anchorKey) || !isDateKey(dateKey)) return false;
  if (dateKey < anchorKey) return false;
  // The entry's own date is always its first occurrence.
  if (dateKey === anchorKey) return true;

  const rule = normalizeRepeat(rawRule, anchorKey);
  if (!rule) return false;

  const distance = diffInDays(anchorKey, dateKey);
  let occurrenceIndex = null;

  switch (rule.freq) {
    case "daily":
      if (distance % rule.interval === 0) occurrenceIndex = distance / rule.interval + 1;
      break;
    case "weekdays": {
      const weekday = weekdayOf(dateKey);
      if (weekday !== 0 && weekday !== 6) {
        occurrenceIndex = countWeekdays(anchorKey, dateKey);
      }
      break;
    }
    case "weekly": {
      if (weekdayOf(dateKey) !== rule.weekday) break;
      // The series starts on the first chosen weekday on or after the entry's
      // own date, so picking a different weekday never silently becomes one-off.
      const firstKey = shiftKey(anchorKey, (rule.weekday - weekdayOf(anchorKey) + 7) % 7);
      if (dateKey < firstKey) break;
      const sinceFirst = diffInDays(firstKey, dateKey);
      if (sinceFirst % (7 * rule.interval) === 0) {
        occurrenceIndex = sinceFirst / (7 * rule.interval) + 1;
      }
      break;
    }
    case "monthly": {
      const months =
        (yearOf(dateKey) - yearOf(anchorKey)) * 12 +
        (monthOf(dateKey) - monthOf(anchorKey));
      // A month without this day (the 31st in a 30-day month) has no occurrence.
      if (dayOfMonth(dateKey) === rule.month_day && months >= 0 && months % rule.interval === 0) {
        occurrenceIndex = monthlyOccurrenceIndex(rule, anchorKey, dateKey);
      }
      break;
    }
    case "yearly": {
      const years = yearOf(dateKey) - yearOf(anchorKey);
      if (
        monthOf(dateKey) === monthOf(anchorKey) &&
        dayOfMonth(dateKey) === dayOfMonth(anchorKey) &&
        years >= 0 &&
        years % rule.interval === 0
      ) {
        occurrenceIndex = yearlyOccurrenceIndex(rule, anchorKey, dateKey);
      }
      break;
    }
    default:
      break;
  }

  if (occurrenceIndex === null) return false;
  if (rule.ends === "on") return !rule.until || dateKey <= rule.until;
  if (rule.ends === "after") return occurrenceIndex <= rule.count;
  return true;
}

// The record's own date always shows. A repeat rule adds later dates, minus the
// ones the owner skipped. Returns null when this record does not appear on that
// day at all.
export function occurrenceFor(record, dateKey) {
  const anchorKey = record?.date;
  if (!isDateKey(anchorKey) || !isDateKey(dateKey)) return null;

  const rule = normalizeRepeat(record?.recurrence, anchorKey);
  if (dateKey === anchorKey) return { rule, isAnchor: true };
  if (!rule) return null;
  if (!occursOn(rule, anchorKey, dateKey)) return null;
  if ((record.repeat_exceptions || []).includes(dateKey)) return null;

  return { rule, isAnchor: false };
}

export function isRepeating(record) {
  return !!normalizeRepeat(record?.recurrence, record?.date);
}

// Bounded list for previews and tests: never scans forever.
export function repeatDatesInRange(rawRule, anchorKey, startKey, endKey, limit = 120) {
  const rule = normalizeRepeat(rawRule, anchorKey);
  if (!rule || !isDateKey(anchorKey) || !isDateKey(startKey) || !isDateKey(endKey)) return [];
  const dates = [];
  let cursor = anchorKey > startKey ? anchorKey : startKey;
  let guard = 0;
  while (cursor <= endKey && dates.length < limit && guard < 4000) {
    if (occursOn(rule, anchorKey, cursor)) dates.push(cursor);
    cursor = shiftKey(cursor, 1);
    guard += 1;
  }
  return dates;
}

export function nextOccurrences(rawRule, anchorKey, fromKey, limit = 3) {
  const rule = normalizeRepeat(rawRule, anchorKey);
  if (!rule || !isDateKey(anchorKey)) return [];
  const start = isDateKey(fromKey) && fromKey > anchorKey ? fromKey : anchorKey;
  const dates = [];
  let cursor = start;
  for (let index = 0; index < 800 && dates.length < limit; index += 1) {
    if (occursOn(rule, anchorKey, cursor)) dates.push(cursor);
    cursor = shiftKey(cursor, 1);
  }
  return dates;
}

/* ------------------------------ wording --------------------------------- */

export function repeatSummary(rawRule, anchorKey) {
  const rule = normalizeRepeat(rawRule, anchorKey);
  if (!rule) return "";

  const interval = rule.interval;
  let text;
  switch (rule.freq) {
    case "daily":
      text = interval === 1 ? "Every day" : `Every ${interval} days`;
      break;
    case "weekdays":
      text = "Every weekday (Mon-Fri)";
      break;
    case "weekly":
      text =
        interval === 1
          ? `Weekly on ${WEEKDAY_NAMES[rule.weekday]}`
          : `Every ${interval} weeks on ${WEEKDAY_NAMES[rule.weekday]}`;
      break;
    case "monthly":
      text =
        interval === 1
          ? `Monthly on day ${rule.month_day}`
          : `Every ${interval} months on day ${rule.month_day}`;
      break;
    case "yearly": {
      const anchorDate = dateFromKey(anchorKey);
      const label = anchorDate
        ? `${MONTH_NAMES[anchorDate.getMonth()]} ${anchorDate.getDate()}`
        : "the same date";
      text = interval === 1 ? `Yearly on ${label}` : `Every ${interval} years on ${label}`;
      break;
    }
    default:
      text = "";
  }

  if (rule.ends === "on" && rule.until) text += ` · ends ${formatKeyLabel(rule.until)}`;
  if (rule.ends === "after") {
    text += ` · ends after ${rule.count} ${rule.count === 1 ? "occurrence" : "occurrences"}`;
  }
  return text;
}

/* --------------------------- task completion ---------------------------- */

// A repeating task's check belongs to one date. The task's own date keeps using
// the record's existing `completed` flag (so every other surface that reads it
// stays right); later occurrences each have their own entry.
export function taskCompletedOn(record, dateKey) {
  if (!record) return false;
  if (!normalizeRepeat(record.recurrence, record.date)) return !!record.completed;
  if (dateKey === record.date) return !!record.completed;
  return (record.repeat_completed_dates || []).includes(dateKey);
}

export function toggledCompletionDates(record, dateKey) {
  const current = Array.isArray(record?.repeat_completed_dates)
    ? record.repeat_completed_dates
    : [];
  return current.includes(dateKey)
    ? current.filter((date) => date !== dateKey)
    : [...current, dateKey];
}

export function withSkippedOccurrence(record, dateKey) {
  const current = Array.isArray(record?.repeat_exceptions) ? record.repeat_exceptions : [];
  if (current.includes(dateKey)) return current;
  return [...current, dateKey];
}