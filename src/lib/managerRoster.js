import { findMyEmployee } from "@/lib/findMyEmployee";

// Encore's manager mapping, mirrored from base44/shared/managerSchedules.js:
// an active Employee card in the Management department, plus the managers whose
// card sits in the department they actually work in (Jordan runs Production,
// Mitch runs Sales). The backend function enforces the same rule, so this only
// decides whether the tab and the "add to my schedule" action are offered.
export const MANAGER_DEPARTMENT = "management";

export const EXTRA_MANAGERS = [
  { name: "Mitch Ivie", emails: ["mitch@encorewood.com"] },
  { name: "Jordan Svedin", emails: ["jordan.svedin@encorewood.com"] },
  { name: "Dillon Croft", emails: ["dillon@encorewood.com"] },
];

const norm = (value) => (value || "").trim().toLowerCase();

const cardEmails = (employee) =>
  [employee?.email, employee?.user_email].filter(Boolean).map(norm);

const extraManagerFor = (employee) => {
  const emails = cardEmails(employee);
  if (emails.length === 0) return null;
  return EXTRA_MANAGERS.find((manager) => manager.emails.some((e) => emails.includes(norm(e)))) || null;
};

export const isManagerEmployee = (employee) =>
  !!employee &&
  !employee.archived &&
  (norm(employee.department) === MANAGER_DEPARTMENT || !!extraManagerFor(employee));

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
      const emails = cardEmails(employee);
      const extra = extraManagerFor(employee);
      const name = (extra?.name || (employee.full_name || "").trim()).trim();
      return {
        id: employee.id,
        name,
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
  const name = (extraManagerFor(card)?.name || card?.full_name || "").trim();
  if (!card || !name) return null;
  // assigned_to_email is the sign-in address: the Calendar's own task filter
  // compares it to the signed-in user, and Manager Schedules also matches on name.
  return { name, email: user.email.trim() || (card.email || "").trim() };
}