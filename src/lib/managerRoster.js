import { findMyEmployee } from "@/lib/findMyEmployee";

// Encore's manager mapping, mirrored from base44/shared/managerSchedules.js:
// an active Employee card in the Management department. The backend function
// enforces the same rule, so this only decides whether the tab is offered.
export const MANAGER_DEPARTMENT = "management";

export const isManagerEmployee = (employee) =>
  !!employee && !employee.archived && (employee.department || "").trim().toLowerCase() === MANAGER_DEPARTMENT;

export function canViewManagerSchedules(user, employees = []) {
  if (!user) return false;
  if (user.role === "admin") return true;
  return isManagerEmployee(findMyEmployee(employees, user.email));
}