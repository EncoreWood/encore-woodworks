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

// The current managers as { id, name, email }, for the owner picker an admin
// uses when assigning a task to another manager. Mirrors managerRoster() in
// base44/shared/managerSchedules.js, which builds the same list server-side.
export function managerRoster(employees = []) {
  return (employees || [])
    .filter(isManagerEmployee)
    .map((employee) => {
      const emails = [employee.email, employee.user_email]
        .filter(Boolean)
        .map((email) => email.trim().toLowerCase());
      return {
        id: employee.id,
        name: (employee.full_name || "").trim(),
        email: emails[0] || "",
      };
    })
    .filter((manager) => manager.name);
}

// The signed-in manager's own identity, resolved from their Employee card by
// account email (never by job-title text). Null when the caller is not a
// manager, so "add to my schedule" is only offered to a real owner.
export function myManagerIdentity(user, employees = []) {
  if (!user) return null;
  const email = (user.email || "").trim().toLowerCase();
  if (!email) return null;
  const card = (employees || []).find(
    (employee) =>
      isManagerEmployee(employee) &&
      ((employee.user_email || "").trim().toLowerCase() === email ||
        (employee.email || "").trim().toLowerCase() === email)
  );
  const name = (card?.full_name || "").trim();
  if (!card || !name) return null;
  // assigned_to_email is the sign-in address: the Calendar's own task filter
  // compares it to the signed-in user, and Manager Schedules also matches on name.
  return { name, email: user.email.trim() || (card.email || "").trim() };
}