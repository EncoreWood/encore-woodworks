// U.S. federal holidays, computed locally from the OPM schedule:
// https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/
//
// Pure calendar arithmetic: no feed, no API call, no storage and no writes. The
// dates follow OPM. A fixed holiday that falls on Saturday is observed the Friday
// before, one that falls on Sunday the Monday after, and an adjusted day is
// labelled "(observed)". Because New Year's Day can be observed on December 31 of
// the previous year, a lookup also checks the following year's list.

export const FEDERAL_HOLIDAY_TONE = { accent: "#312e81", tint: "#e9e9f7" };

const pad = (value) => String(value).padStart(2, "0");

const keyOf = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const dateOf = (year, month, day) => new Date(year, month - 1, day);

// nth weekday of a month (0 = Sunday … 6 = Saturday), counted from the 1st.
const nthWeekday = (year, month, weekday, n) => {
  const first = dateOf(year, month, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return dateOf(year, month, 1 + offset + (n - 1) * 7);
};

// The last weekday of a month.
const lastWeekday = (year, month, weekday) => {
  const lastDay = dateOf(year, month + 1, 0);
  const offset = (lastDay.getDay() - weekday + 7) % 7;
  return dateOf(year, month, lastDay.getDate() - offset);
};

// Saturday -> the Friday before; Sunday -> the Monday after.
const observedDay = (date) => {
  const day = date.getDay();
  if (day === 6) return dateOf(date.getFullYear(), date.getMonth() + 1, date.getDate() - 1);
  if (day === 0) return dateOf(date.getFullYear(), date.getMonth() + 1, date.getDate() + 1);
  return date;
};

// The eleven nationwide holidays OPM observes, on their official dates.
const holidaysOfYear = (year) => [
  { id: "new-years", name: "New Year's Day", date: dateOf(year, 1, 1) },
  { id: "mlk", name: "Martin Luther King Jr. Day", date: nthWeekday(year, 1, 1, 3) },
  { id: "washington", name: "Washington's Birthday", date: nthWeekday(year, 2, 1, 3) },
  { id: "memorial", name: "Memorial Day", date: lastWeekday(year, 5, 1) },
  { id: "juneteenth", name: "Juneteenth", date: dateOf(year, 6, 19) },
  { id: "independence", name: "Independence Day", date: dateOf(year, 7, 4) },
  { id: "labor", name: "Labor Day", date: nthWeekday(year, 9, 1, 1) },
  { id: "columbus", name: "Columbus Day", date: nthWeekday(year, 10, 1, 2) },
  { id: "veterans", name: "Veterans Day", date: dateOf(year, 11, 11) },
  { id: "thanksgiving", name: "Thanksgiving Day", date: nthWeekday(year, 11, 4, 4) },
  { id: "christmas", name: "Christmas Day", date: dateOf(year, 12, 25) },
];

const yearCache = new Map();

// Map<observed dateKey, [{ id, name, date, actual, observed }]> for one calendar
// year, keyed by the day OPM observes the holiday on.
export function federalHolidaysForYear(year) {
  if (yearCache.has(year)) return yearCache.get(year);

  const byDate = new Map();
  holidaysOfYear(year).forEach(({ id, name, date }) => {
    const observed = observedDay(date);
    const observedKey = keyOf(observed);
    const entry = {
      id,
      name,
      date: observedKey,
      actual: keyOf(date),
      observed: observedKey !== keyOf(date),
    };
    byDate.set(observedKey, [...(byDate.get(observedKey) || []), entry]);
  });

  yearCache.set(year, byDate);
  return byDate;
}

// Every federal holiday observed on one day, each exactly once. The next year is
// checked too, so December 31 carries New Year's Day when January 1 is a Saturday.
export function federalHolidaysOn(dateKey) {
  const year = Number(String(dateKey || "").slice(0, 4));
  if (!Number.isFinite(year)) return [];

  const found = [
    ...(federalHolidaysForYear(year).get(dateKey) || []),
    ...(federalHolidaysForYear(year + 1).get(dateKey) || []),
  ];

  const seen = new Set();
  return found.filter((holiday) => {
    const id = `${holiday.id}|${holiday.date}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export const federalHolidayLabel = (holiday) =>
  holiday.observed ? `${holiday.name} (observed)` : holiday.name;