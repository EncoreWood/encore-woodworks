// Repeat-rule tests for the Calendar.
//
//   node --test tests/calendarRepeats.test.js
//
// Pure date arithmetic only — no app, no database, no writes. These are the
// same functions the Calendar page uses to expand a saved rule.

import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultRepeat,
  diffInDays,
  nextOccurrences,
  occurrenceFor,
  occursOn,
  repeatDatesInRange,
  repeatSummary,
  taskCompletedOn,
  toggledCompletionDates,
  validateRepeat,
  weekdayOf,
  withSkippedOccurrence,
} from "../src/lib/calendarRepeats.js";

const on = (rule, anchor, date) => occursOn(rule, anchor, date);

test("default: a record with no rule only appears on its own date", () => {
  const record = { date: "2026-12-09", title: "Walkthrough" };
  assert.deepEqual(occurrenceFor(record, "2026-12-09"), { rule: null, isAnchor: true });
  assert.equal(occurrenceFor(record, "2026-12-10"), null);
  assert.equal(occurrenceFor(record, "2027-12-09"), null);
});

test("weekly lands on the same weekday and nowhere else", () => {
  const rule = defaultRepeat("weekly", "2026-12-09"); // Wednesday
  assert.equal(weekdayOf("2026-12-09"), 3);
  assert.equal(on(rule, "2026-12-09", "2026-12-16"), true);
  assert.equal(on(rule, "2026-12-09", "2026-12-23"), true);
  assert.equal(on(rule, "2026-12-09", "2026-12-17"), false);
  assert.equal(on(rule, "2026-12-09", "2026-12-09"), true);
  assert.equal(on(rule, "2026-12-09", "2026-12-02"), false);
});

test("weekly on a chosen weekday ignores the anchor weekday", () => {
  const rule = { freq: "weekly", interval: 1, weekday: 1, ends: "never" }; // Monday
  assert.equal(on(rule, "2026-12-09", "2026-12-14"), true);
  assert.equal(on(rule, "2026-12-09", "2026-12-16"), false);
  // The entry's own date still shows.
  assert.equal(on(rule, "2026-12-09", "2026-12-09"), true);
});

test("weekdays skip Saturday and Sunday", () => {
  const rule = defaultRepeat("weekdays", "2026-12-11"); // Friday
  assert.equal(on(rule, "2026-12-11", "2026-12-12"), false); // Sat
  assert.equal(on(rule, "2026-12-11", "2026-12-13"), false); // Sun
  assert.equal(on(rule, "2026-12-11", "2026-12-14"), true); // Mon
  assert.equal(on(rule, "2026-12-11", "2026-12-18"), true); // Fri
});

test("monthly on the 31st skips months that have no 31st", () => {
  const rule = { freq: "monthly", interval: 1, month_day: 31, ends: "never" };
  assert.equal(on(rule, "2027-01-31", "2027-02-28"), false);
  assert.equal(on(rule, "2027-01-31", "2027-03-31"), true);
  assert.equal(on(rule, "2027-01-31", "2027-04-30"), false);
  assert.equal(on(rule, "2027-01-31", "2027-05-31"), true);
});

test("monthly with a custom interval", () => {
  const rule = { freq: "monthly", interval: 2, month_day: 15, ends: "never" };
  assert.equal(on(rule, "2027-01-15", "2027-02-15"), false);
  assert.equal(on(rule, "2027-01-15", "2027-03-15"), true);
  assert.equal(on(rule, "2027-01-15", "2027-04-15"), false);
  assert.equal(on(rule, "2027-01-15", "2027-05-15"), true);
});

test("daily with a custom interval", () => {
  const rule = { freq: "daily", interval: 3, ends: "never" };
  assert.equal(on(rule, "2026-12-09", "2026-12-10"), false);
  assert.equal(on(rule, "2026-12-09", "2026-12-12"), true);
  assert.equal(on(rule, "2026-12-09", "2026-12-15"), true);
});

test("yearly", () => {
  const rule = defaultRepeat("yearly", "2026-12-09");
  assert.equal(on(rule, "2026-12-09", "2027-12-09"), true);
  assert.equal(on(rule, "2026-12-09", "2027-12-10"), false);
  assert.equal(on(rule, "2026-12-09", "2028-12-09"), true);
});

test("ends on a date is inclusive", () => {
  const rule = { freq: "weekly", interval: 1, weekday: 3, ends: "on", until: "2026-12-31" };
  assert.equal(on(rule, "2026-12-09", "2026-12-30"), true);
  assert.equal(on(rule, "2026-12-09", "2027-01-06"), false);
});

test("ends after N occurrences", () => {
  const rule = { freq: "weekly", interval: 1, weekday: 3, ends: "after", count: 3 };
  assert.equal(on(rule, "2026-12-09", "2026-12-09"), true); // 1
  assert.equal(on(rule, "2026-12-09", "2026-12-16"), true); // 2
  assert.equal(on(rule, "2026-12-09", "2026-12-23"), true); // 3
  assert.equal(on(rule, "2026-12-09", "2026-12-30"), false); // 4
});

test("ends after N counts only real occurrences (monthly on the 31st)", () => {
  const rule = { freq: "monthly", interval: 1, month_day: 31, ends: "after", count: 2 };
  assert.equal(on(rule, "2027-01-31", "2027-02-28"), false);
  assert.equal(on(rule, "2027-01-31", "2027-03-31"), true); // 2nd occurrence
  assert.equal(on(rule, "2027-01-31", "2027-05-31"), false); // 4th
});

test("DST: a weekly rule keeps its weekday across both changes", () => {
  // U.S. DST 2027: starts Mar 14, ends Nov 7.
  const rule = defaultRepeat("weekly", "2027-03-03"); // Wednesday
  assert.equal(diffInDays("2027-03-03", "2027-03-17"), 14);
  assert.equal(on(rule, "2027-03-03", "2027-03-17"), true);
  assert.equal(on(rule, "2027-03-03", "2027-03-18"), false);

  const fall = defaultRepeat("weekly", "2027-10-27"); // Wednesday
  assert.equal(diffInDays("2027-10-27", "2027-11-10"), 14);
  assert.equal(on(fall, "2027-10-27", "2027-11-10"), true);
  assert.equal(on(fall, "2027-10-27", "2027-11-11"), false);

  // A daily rule crosses the change without losing a day.
  const daily = defaultRepeat("daily", "2027-11-06");
  assert.equal(on(daily, "2027-11-06", "2027-11-07"), true);
  assert.equal(on(daily, "2027-11-06", "2027-11-08"), true);
});

test("a skipped occurrence disappears but the series stays", () => {
  const record = {
    date: "2026-12-09",
    recurrence: { freq: "weekly", interval: 1, weekday: 3, ends: "never" },
  };
  const skipped = { ...record, repeat_exceptions: withSkippedOccurrence(record, "2026-12-16") };
  assert.equal(occurrenceFor(skipped, "2026-12-16"), null);
  assert.equal(occurrenceFor(skipped, "2026-12-23").isAnchor, false);
  // The entry's own date is never removed by a skip.
  assert.equal(occurrenceFor(skipped, "2026-12-09").isAnchor, true);
});

test("task completion is per occurrence", () => {
  const record = {
    date: "2026-12-09",
    completed: true,
    recurrence: { freq: "weekly", interval: 1, weekday: 3, ends: "never" },
  };
  assert.equal(taskCompletedOn(record, "2026-12-09"), true); // own date keeps `completed`
  assert.equal(taskCompletedOn(record, "2026-12-16"), false);

  const next = { ...record, repeat_completed_dates: toggledCompletionDates(record, "2026-12-16") };
  assert.equal(taskCompletedOn(next, "2026-12-16"), true);
  assert.equal(taskCompletedOn(next, "2026-12-23"), false);
  assert.equal(next.completed, true); // the record's own flag is untouched

  const undone = { ...next, repeat_completed_dates: toggledCompletionDates(next, "2026-12-16") };
  assert.equal(taskCompletedOn(undone, "2026-12-16"), false);
  assert.equal(taskCompletedOn(undone, "2026-12-09"), true);
});

test("a one-off task keeps its existing completed flag", () => {
  const record = { date: "2026-12-09", completed: false };
  assert.equal(taskCompletedOn(record, "2026-12-09"), false);
  assert.equal(taskCompletedOn({ ...record, completed: true }, "2026-12-09"), true);
});

test("assignee is not part of the rule and survives it", () => {
  const record = {
    date: "2026-12-09",
    task: "Order hinges",
    assignee: "Ben",
    recurrence: defaultRepeat("weekly", "2026-12-09"),
  };
  assert.equal(occurrenceFor(record, "2026-12-16").isAnchor, false);
  assert.equal(record.assignee, "Ben");
});

test("viewing a later month still expands the series", () => {
  const rule = defaultRepeat("weekly", "2026-12-09");
  const march = repeatDatesInRange(rule, "2026-12-09", "2027-03-01", "2027-03-31");
  assert.deepEqual(march, ["2027-03-03", "2027-03-10", "2027-03-17", "2027-03-24", "2027-03-31"]);
});

test("validation rejects impossible rules before a save", () => {
  assert.equal(validateRepeat(null, "2026-12-09").error, null); // does not repeat
  assert.match(validateRepeat({ freq: "weekly", ends: "on", until: "2026-12-01" }, "2026-12-09").error, /before the start/);
  assert.match(validateRepeat({ freq: "weekly", ends: "on" }, "2026-12-09").error, /date the repeat ends/);
  assert.match(validateRepeat({ freq: "weekly", ends: "after", count: 0 }, "2026-12-09").error, /1 to 500/);
  assert.match(validateRepeat({ freq: "daily", interval: 0, ends: "never" }, "2026-12-09").error, /1 to 52/);
  assert.match(validateRepeat({ freq: "weekly", ends: "never" }, "").error, /date first/);

  const ok = validateRepeat({ freq: "weekly", interval: 2, ends: "after", count: 5 }, "2026-12-09");
  assert.equal(ok.error, null);
  assert.deepEqual(ok.rule, { freq: "weekly", interval: 2, weekday: 3, ends: "after", count: 5 });
});

test("summary wording", () => {
  assert.equal(repeatSummary(defaultRepeat("weekly", "2026-12-09"), "2026-12-09"), "Weekly on Wednesday");
  assert.equal(repeatSummary(defaultRepeat("weekdays", "2026-12-09"), "2026-12-09"), "Every weekday (Mon-Fri)");
  assert.equal(
    repeatSummary({ freq: "monthly", interval: 2, month_day: 31, ends: "never" }, "2027-01-31"),
    "Every 2 months on day 31"
  );
  assert.equal(
    repeatSummary({ freq: "weekly", interval: 1, weekday: 3, ends: "on", until: "2026-12-31" }, "2026-12-09"),
    "Weekly on Wednesday · ends Dec 31, 2026"
  );
  assert.equal(
    repeatSummary({ freq: "weekly", interval: 1, weekday: 3, ends: "after", count: 3 }, "2026-12-09"),
    "Weekly on Wednesday · ends after 3 occurrences"
  );
});

test("preview stays bounded and starts after the anchor", () => {
  const rule = defaultRepeat("weekly", "2026-12-09");
  assert.deepEqual(nextOccurrences(rule, "2026-12-09", "2026-12-10", 3), [
    "2026-12-16",
    "2026-12-23",
    "2026-12-30",
  ]);
  // A yearly rule still finds the next date without scanning forever.
  assert.deepEqual(nextOccurrences(defaultRepeat("yearly", "2026-12-09"), "2026-12-09", "2026-12-10", 1), [
    "2027-12-09",
  ]);
});