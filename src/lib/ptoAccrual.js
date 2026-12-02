// Vacation accrual: 10 vacation days (80 hours) per full-time year, earned per hour worked.
// 80 hours / 2080 hours (40 hrs × 52 weeks) = 0.03846 hrs of PTO per hour worked,
// so a full-time year lands exactly on 10 days and part-timers earn pro rata.
export const PTO_HOURS_PER_YEAR = 80;
export const FULL_TIME_HOURS_PER_YEAR = 2080;
export const PTO_ACCRUAL_RATE = Number((PTO_HOURS_PER_YEAR / FULL_TIME_HOURS_PER_YEAR).toFixed(5));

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

  // PTO days auto-created when a vacation was approved (notes "Vacation <id>") are already
  // counted through the vacation's own pto_hours_used — counting them again double-charges.
  const usedFromEntries = mine
    .filter((e) => e.entry_type === "pto" && !(e.notes || "").startsWith("Vacation "))
    .reduce((sum, e) => sum + (e.hours_worked || 0), 0);

  const usedFromVacations = (vacations || [])
    .filter((v) => v.employee_id === employee.id && v.status === "approved" && v.use_pto)
    .reduce((sum, v) => sum + (v.pto_hours_used || 0), 0);

  const used = usedFromEntries + usedFromVacations;

  return { earned, used, available: Math.max(0, earned - used) };
}