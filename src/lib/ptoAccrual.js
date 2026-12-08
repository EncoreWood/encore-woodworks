import { addMonths, eachDayOfInterval, format } from "date-fns";
import { parseDate } from "@/lib/parseDate";

// Vacation accrual: 10 vacation days (80 hours) per full-time year, earned per hour worked.
// 80 hours / 2080 hours (40 hrs × 52 weeks) = 0.03846 hrs of PTO per hour worked,
// so a full-time year lands exactly on 10 days and part-timers earn pro rata.
export const PTO_HOURS_PER_YEAR = 80;
export const FULL_TIME_HOURS_PER_YEAR = 2080;
export const PTO_ACCRUAL_RATE = Number((PTO_HOURS_PER_YEAR / FULL_TIME_HOURS_PER_YEAR).toFixed(5));

// New hires earn from day one but can't spend any of it until they've been here 2 months.
export const PTO_WAIT_MONTHS = 2;

// Date PTO unlocks for this employee (null when they have no hire date on file, i.e. long-tenured).
export function ptoEligibleDate(employee) {
  if (!employee?.hire_date) return null;
  const hire = parseDate(employee.hire_date);
  if (Number.isNaN(hire.getTime())) return null;
  return addMonths(hire, PTO_WAIT_MONTHS);
}

export function isPtoEligible(employee, today = new Date()) {
  const from = ptoEligibleDate(employee);
  if (!from) return true;
  return today >= from;
}

/**
 * PTO hours per calendar day, each day counted exactly once.
 * Logged PTO time entries are authoritative (they include days auto-created from an
 * approved vacation). An approved PTO-covered request only fills in its own days that
 * have no PTO hours logged yet, so the same day is never charged twice.
 * Returned newest day first.
 */
export function ptoDayBreakdown(employee, timeEntries = [], vacations = []) {
  if (!employee) return [];

  const byDate = new Map();
  // A saved leave entry is authoritative even when the admin sets its PTO to zero.
  const loggedLeaveDates = new Set(timeEntries.filter(e =>
    e.employee_id === employee.id && ["pto", "sick", "vacation"].includes(e.entry_type)
  ).map(e => e.date));

  // What a logged PTO day was for, read off the entry's own note.
  const labelFromNote = (notes = "") => {
    if (/sick/i.test(notes)) return "Sick day";
    if (/vacation/i.test(notes)) return "Vacation";
    return "PTO";
  };

  timeEntries
    .filter((e) => e.employee_id === employee.id && e.entry_type === "pto" && (e.hours_worked || 0) > 0)
    .forEach((e) => {
      const existing = byDate.get(e.date);
      byDate.set(e.date, {
        hours: (existing?.hours || 0) + e.hours_worked,
        label: existing?.label || labelFromNote(e.notes),
      });
    });

  (vacations || [])
    .filter((v) => v.employee_id === employee.id && v.status === "approved" && v.use_pto && (v.pto_hours_used || 0) > 0)
    .forEach((v) => {
      const start = parseDate(v.start_date);
      const end = parseDate(v.end_date || v.start_date);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return;
      const days = eachDayOfInterval({ start, end }).map((d) => format(d, "yyyy-MM-dd"));
      const perDay = v.pto_hours_used / days.length;
      days.forEach((date) => {
        if (!byDate.has(date) && !loggedLeaveDates.has(date)) {
          byDate.set(date, {
            hours: perDay,
            label: v.request_type === "sick" ? "Sick day" : "Vacation",
          });
        }
      });
    });

  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, { hours, label }]) => ({ date, hours, label }));
}

/**
 * Earned / used / available PTO hours for one employee.
 * Salaried employees don't clock hours, so they get the full year's 10 days.
 */
export function calcPto(employee, timeEntries = [], vacations = [], accrualRate = PTO_ACCRUAL_RATE) {
  if (!employee) return { earned: 0, used: 0, available: 0 };

  const mine = timeEntries.filter((e) => e.employee_id === employee.id);

  const hoursWorked = mine
    .filter((e) => e.entry_type === "work")
    .reduce((sum, e) => sum + (e.hours_worked || 0), 0);

  const earned = employee.pay_type === "salary" ? PTO_HOURS_PER_YEAR : hoursWorked * accrualRate;

  // One charge per day, so the total always equals the days listed on screen.
  const used = ptoDayBreakdown(employee, timeEntries, vacations).reduce((sum, d) => sum + d.hours, 0);

  const eligible = isPtoEligible(employee);
  const eligibleDate = ptoEligibleDate(employee);

  // Nothing spendable during the first 2 months — the hours still accrue.
  return {
    earned,
    used,
    available: eligible ? Math.max(0, earned - used) : 0,
    eligible,
    eligibleDate,
  };
}