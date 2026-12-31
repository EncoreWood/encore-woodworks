// Server-side access rules for room onsite (jobsite) photos.
//
// Onsite photos show homeowners' property, so "signed in" is never enough. The
// authoritative internal check is the app's own staff roster and the page
// permission that gates Encore Shop Production, with portal clients excluded.
// Every rule fails closed and is pure, so each branch can be exercised by tests
// without a database.

export const PRODUCTION_PAGE = "ShopProduction";
export const MAX_LINKS = 40;

export const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

export const normalizeRoom = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").toLowerCase() : "";

// Who may touch a room's jobsite photos at all.
//   - admins already manage every record in the app
//   - everyone else must be on the Employee roster (the internal staff list),
//     not archived, and allowed the Shop Production page
//   - client portal accounts are refused even if a roster row shares the email
export function staffDecision({ user, employees = [], portalEmails = [] } = {}) {
  const email = normalizeEmail(user?.email);
  if (!user || !email) {
    return { allowed: false, status: 401, reason: "Sign in to open jobsite photos." };
  }
  if (user.role === "admin") return { allowed: true, isAdmin: true, reason: "" };

  const portalReason = "Client portal accounts cannot open jobsite photos.";
  if (user.role === "client") return { allowed: false, status: 403, reason: portalReason };
  if ((portalEmails || []).some((value) => normalizeEmail(value) === email)) {
    return { allowed: false, status: 403, reason: portalReason };
  }

  const card = (employees || []).find(
    (employee) =>
      normalizeEmail(employee?.user_email) === email || normalizeEmail(employee?.email) === email
  );
  if (!card) {
    return { allowed: false, status: 403, reason: "Shop staff access is required for jobsite photos." };
  }
  if (card.archived) {
    return { allowed: false, status: 403, reason: "This employee record is archived." };
  }
  const pages = Array.isArray(card.allowed_pages) ? card.allowed_pages : [];
  if (!pages.includes(PRODUCTION_PAGE)) {
    return { allowed: false, status: 403, reason: "Shop Production access is required for jobsite photos." };
  }
  return { allowed: true, isAdmin: false, employeeId: card.id, reason: "" };
}

// Who may edit a room scan's photos, notes and wall markers.
//   - every shop staff member may edit these on any scan, whoever created it
//   - client portal accounts may never, even though they sign in with the same
//     "user" role as staff — that is why this cannot be a plain role rule
//   - admins already manage every record in the app
// The roster is the app's own staff list; portal emails are the client portal's
// accounts. Unlike jobsite photos there is no page gate here, because every staff
// member who can open a scan should be able to annotate it.
export function scanStaffDecision({ user, employees = [], portalEmails = [] } = {}) {
  const email = normalizeEmail(user?.email);
  if (!user || !email) {
    return { allowed: false, status: 401, reason: "Sign in to edit this scan." };
  }
  if (user.role === "admin") return { allowed: true, isAdmin: true, reason: "" };

  const portalReason = "Client portal accounts cannot edit room scans.";
  if (user.role === "client") return { allowed: false, status: 403, reason: portalReason };
  if ((portalEmails || []).some((value) => normalizeEmail(value) === email)) {
    return { allowed: false, status: 403, reason: portalReason };
  }

  const card = (employees || []).find(
    (employee) =>
      normalizeEmail(employee?.user_email) === email || normalizeEmail(employee?.email) === email
  );
  if (!card) {
    return { allowed: false, status: 403, reason: "Shop staff access is required to edit room scans." };
  }
  if (card.archived) {
    return { allowed: false, status: 403, reason: "This employee record is archived." };
  }
  return { allowed: true, isAdmin: false, employeeId: card.id, reason: "" };
}

// A staff member who has a task assigned on a photo may open that photo even
// without Shop Production access: their own work must be reachable. This is the
// minimum read access only — the function still refuses every edit for them, and
// only for a photo that really holds one of their tasks.
// Returns the employee id that may view, or null.
export function assignedTaskAccess({ user, employees = [], portalEmails = [] } = {}) {
  const email = normalizeEmail(user?.email);
  if (!user || !email) return null;
  if (user.role === "admin" || user.role === "client") return null;
  if ((portalEmails || []).some((value) => normalizeEmail(value) === email)) return null;

  const card = (employees || []).find(
    (employee) =>
      normalizeEmail(employee?.user_email) === email || normalizeEmail(employee?.email) === email
  );
  if (!card || card.archived) return null;
  return card.id;
}

// The stored photo record is the only source of a file reference: a caller can
// never hand the server a URI to sign. Creation still has to prove the reference
// is a private upload of THIS app, so no public link, other app's file, or path
// escape can be attached to a room.
// The provider's private references are path-like, never URLs. Uploads made now
// come back as mp/private/<app>/<folder>/<hash>/<file>; older ones are
// mp/private/<app>/<hash>_<file>. Both are this app's own private files.
const LEGACY_PREFIX = /^[A-Za-z0-9]+_/;
const FOLDER_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const HASH_SEGMENT = /^[A-Za-z0-9]{8,64}$/;
// The provider generates the folder and hash; the last part is the person's own
// file name, so it keeps ordinary characters (spaces, brackets, apostrophes)
// while never being a path piece of its own.
const UNSAFE_LEAF = /[/\\:*?"<>|\u0000-\u001f\u007f]/;
const FILE_EXT = /\.[A-Za-z0-9]{2,5}$/;

function leafProblem(leaf) {
  if (!leaf || leaf.length > 200) return true;
  if (UNSAFE_LEAF.test(leaf)) return true;
  if (/^[.\s]/.test(leaf) || /[.\s]$/.test(leaf)) return true;
  return !FILE_EXT.test(leaf);
}

export function privateFileProblem(fileUri, appId) {
  if (typeof fileUri !== "string" || !fileUri.trim()) return "A photo file is required.";
  const uri = fileUri.trim();
  if (uri.length > 400) return "That file reference is too long.";
  if (/^[a-z][a-z0-9+.-]*:/i.test(uri) || uri.startsWith("//")) {
    return "Jobsite photos must be private uploads, not links.";
  }
  const id = typeof appId === "string" ? appId.trim() : "";
  if (!id) return "Photo storage is not configured.";
  const prefix = `mp/private/${id}/`;
  if (!uri.startsWith(prefix)) return "That file is not a private upload of this app.";

  const rest = uri.slice(prefix.length);
  if (/[\u0000-\u001f\u007f\\]/.test(uri) || rest.includes("..")) {
    return "That file reference is not valid.";
  }
  const parts = rest.split("/");
  if (leafProblem(parts[parts.length - 1])) return "That file reference is not valid.";
  if (parts.length === 1) {
    return LEGACY_PREFIX.test(rest) ? null : "That file reference is not valid.";
  }
  if (parts.length === 3 && FOLDER_SEGMENT.test(parts[0]) && HASH_SEGMENT.test(parts[1])) {
    return null;
  }
  return "That file reference is not valid.";
}

// A photo always needs a real project and a named room.
export function projectRoomProblem({ project, roomName } = {}) {
  if (!project) return "Project not found.";
  const room = typeof roomName === "string" ? roomName.trim() : "";
  if (!room) return "A room is required.";
  if (room.length > 120) return "That room name is too long.";
  return null;
}

// A room belongs to a project when the project lists it or a production card in
// that project already uses it.
export function roomBelongsToProject(project, roomName, cardRooms = []) {
  const room = normalizeRoom(roomName);
  if (!room) return false;
  const listed = (Array.isArray(project?.rooms) ? project.rooms : []).map((entry) =>
    normalizeRoom(entry?.room_name)
  );
  if (listed.includes(room)) return true;
  return (Array.isArray(cardRooms) ? cardRooms : []).some((name) => normalizeRoom(name) === room);
}

// A link may only point at an item of the same project AND the same room, so a
// photo can never be attached to another job's item.
export function linkProblem({ photo, item, source } = {}) {
  if (!photo) return "Photo not found.";
  if (!["pickup", "missing"].includes(source)) return "Unknown item type.";
  if (!item) return "That item no longer exists.";
  if ((item.project_id || "") !== (photo.project_id || "")) {
    return "That item belongs to a different project.";
  }
  if (normalizeRoom(item.room_name) !== normalizeRoom(photo.room_name)) {
    return "That item belongs to a different room.";
  }
  return null;
}

export function linkTitle(source, item) {
  const value =
    source === "pickup"
      ? item?.title
      : item?.production_item_name || item?.item_description || item?.pickup_type;
  return String(value || (source === "pickup" ? "Pickup item" : "Missing item")).trim().slice(0, 200);
}