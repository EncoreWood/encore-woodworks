import { eachDayOfInterval, format } from "date-fns";
import { parseDate } from "@/lib/parseDate";

// A holiday covers one day, or every day from `date` through `end_date` when a
// break is entered (e.g. a Christmas break running the 24th through the 26th).
export function holidayDates(holiday) {
  if (!holiday?.date) return [];
  const start = parseDate(holiday.date);
  const end = holiday.end_date ? parseDate(holiday.end_date) : start;
  const last = end < start ? start : end;
  return eachDayOfInterval({ start, end: last }).map((d) => format(d, "yyyy-MM-dd"));
}

export const holidayDayCount = (holiday) => holidayDates(holiday).length;

// paid_hours is the hours paid for each day of the break.
export const holidayDailyHours = (holiday) => (holiday?.is_paid === false ? 0 : holiday?.paid_hours ?? 10);

export const holidayTotalPaidHours = (holiday) => holidayDailyHours(holiday) * holidayDayCount(holiday);

// "3 days × 10 hrs = 30 paid hrs" for the holiday forms.
export function holidaySummary(holiday) {
  const days = holidayDayCount(holiday);
  if (days === 0) return "Pick a date to see the paid hours.";
  const perDay = parseFloat(holiday?.paid_hours) || 0;
  return `${days} day${days > 1 ? "s" : ""} × ${perDay} hrs = ${perDay * days} paid hrs`;
}

export function holidayRangeLabel(holiday) {
  const days = holidayDates(holiday);
  if (days.length === 0) return "";
  if (days.length === 1) return format(parseDate(days[0]), "EEEE, MMM d, yyyy");
  return `${format(parseDate(days[0]), "MMM d")} to ${format(parseDate(days[days.length - 1]), "MMM d, yyyy")} · ${days.length} days`;
}