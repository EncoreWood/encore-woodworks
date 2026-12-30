// Phone push to the shop's own staff, sent through Base44's built-in mobile push.
// Only someone with an active Employee record is ever notified, so a client
// portal login never receives a shop push.

const clean = (value) => (typeof value === "string" ? value.trim() : "");

export const normalizeEmail = (value) => clean(value).toLowerCase();

/** Lower-case email -> staff name, for every active employee. Both the roster
 *  email and the login email count, since the two are often spelled differently. */
export async function activeStaff(entities) {
  const employees = (await entities.Employee.list()) || [];
  const staff = new Map();
  for (const employee of employees) {
    if (!employee || employee.archived === true) continue;
    const name = clean(employee.full_name);
    for (const email of [employee.email, employee.user_email]) {
      const key = normalizeEmail(email);
      if (key && !staff.has(key)) staff.set(key, name);
    }
  }
  return staff;
}

/** Lower-case email -> the app user who signs in with it. */
export async function appUsersByEmail(entities) {
  const users = (await entities.User.list()) || [];
  const byEmail = new Map();
  for (const user of users) {
    const key = normalizeEmail(user?.email);
    if (key && !byEmail.has(key)) byEmail.set(key, user);
  }
  return byEmail;
}

/** The login email of the active staff member with this full name, or "". */
export async function emailForStaffName(entities, name) {
  const wanted = clean(name).toLowerCase();
  if (!wanted) return "";
  const staff = await activeStaff(entities);
  for (const [email, staffName] of staff) {
    if (clean(staffName).toLowerCase() === wanted) return email;
  }
  return "";
}

/** The email a record is assigned to: the stored email, else the person's name. */
export async function assigneeEmail(entities, { email, name }) {
  const stored = normalizeEmail(email);
  if (stored) return stored;
  return emailForStaffName(entities, name);
}

/** The pushable audience, read once so a batch of pushes never re-reads it per person. */
export async function pushAudience(entities) {
  const [staff, users] = await Promise.all([activeStaff(entities), appUsersByEmail(entities)]);
  return { staff, users };
}

/**
 * One push to one person. Returns false, sending nothing, when that person is
 * not active staff or signs in as a client portal user.
 */
export async function pushToPerson(audience, core, { email, title, content, actionUrl }) {
  const key = normalizeEmail(email);
  if (!key || !audience?.staff?.has(key)) return false;
  const user = audience?.users?.get(key);
  if (!user?.id || user.role === "client") return false;
  await core.SendPushNotification({
    user_id: user.id,
    title: clean(title).slice(0, 120) || "Encore Woodworks",
    content: clean(content).slice(0, 180) || "You have a new notification.",
    action_url: clean(actionUrl) || undefined,
  });
  return true;
}

/**
 * Send one push to each of these people. Anyone who is not active staff, any
 * client portal login, and the person who made the change are skipped.
 */
export async function sendStaffPush(entities, core, { emails = [], excludeEmail = "", title, content, actionUrl }) {
  const skip = normalizeEmail(excludeEmail);
  const wanted = [...new Set((emails || []).map(normalizeEmail).filter((email) => email && email !== skip))];
  if (wanted.length === 0) return { sent: 0, skipped: 0, errors: [] };

  const audience = await pushAudience(entities);
  const errors = [];
  let sent = 0;

  for (const email of wanted) {
    try {
      if (await pushToPerson(audience, core, { email, title, content, actionUrl })) sent += 1;
    } catch (error) {
      errors.push({ email, error: clean(error?.message) || "send failed" });
    }
  }

  return { sent, skipped: wanted.length - sent, errors };
}