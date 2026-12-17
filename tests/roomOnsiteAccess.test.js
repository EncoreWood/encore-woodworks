import test from "node:test";
import assert from "node:assert/strict";
import {
  assignedTaskAccess,
  staffDecision,
  privateFileProblem,
  projectRoomProblem,
  roomBelongsToProject,
  linkProblem,
  linkTitle,
  normalizeRoom,
  MAX_LINKS,
} from "../base44/shared/roomOnsiteAccess.js";

const APP_ID = "6984bc8fae105e5a06a39d65";
const staff = (over = {}) => ({
  full_name: "Caleb Ward",
  email: "caleb@encorewood.com",
  user_email: "caleb@encorewood.com",
  archived: false,
  allowed_pages: ["ShopProduction", "Calendar", "Kanban"],
  ...over,
});

const photo = { id: "p1", project_id: "proj1", room_name: "Eves Kitchen" };

test("permitted staff is allowed", () => {
  const decision = staffDecision({
    user: { email: "Caleb@Encorewood.com", role: "user" },
    employees: [staff()],
    portalEmails: ["kathryn@christensenhomes.com"],
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.isAdmin, false);
});

test("admin is allowed without a roster card", () => {
  const decision = staffDecision({ user: { email: "ben@encorewood.com", role: "admin" }, employees: [] });
  assert.equal(decision.allowed, true);
  assert.equal(decision.isAdmin, true);
});

test("anonymous is refused", () => {
  assert.equal(staffDecision({ user: null }).status, 401);
  assert.equal(staffDecision({ user: { role: "user", email: "  " } }).allowed, false);
});

test("signed-in user with no employee record is refused", () => {
  const decision = staffDecision({
    user: { email: "stranger@gmail.com", role: "user" },
    employees: [staff()],
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.status, 403);
});

test("portal clients are refused even with a roster row", () => {
  const asRole = staffDecision({
    user: { email: "kathryn@christensenhomes.com", role: "client" },
    employees: [],
  });
  assert.equal(asRole.allowed, false);

  const invited = staffDecision({
    user: { email: "kathryn@christensenhomes.com", role: "user" },
    employees: [staff({ email: "kathryn@christensenhomes.com", user_email: "kathryn@christensenhomes.com" })],
    portalEmails: ["Kathryn@ChristensenHomes.com"],
  });
  assert.equal(invited.allowed, false);
  assert.match(invited.reason, /portal/i);
});

test("archived employee and missing page permission are refused", () => {
  const archived = staffDecision({
    user: { email: "victor@encorewood.com", role: "user" },
    employees: [staff({ email: "victor@encorewood.com", user_email: "victor@encorewood.com", archived: true })],
  });
  assert.equal(archived.allowed, false);

  const wrongPages = staffDecision({
    user: { email: "caleb@encorewood.com", role: "user" },
    employees: [staff({ allowed_pages: ["TimeSheet", "Calendar"] })],
  });
  assert.equal(wrongPages.allowed, false);

  const noPages = staffDecision({
    user: { email: "caleb@encorewood.com", role: "user" },
    employees: [staff({ allowed_pages: undefined })],
  });
  assert.equal(noPages.allowed, false);
});

// Exactly the structure the provider returns today: app / folder / hash / file.
const CURRENT_URI = `mp/private/${APP_ID}/documents/6168b53fa1a2b3c4d5e6f708/6168b53fa1a2b3c4d5e6f7089a_Kitchen Island.jpg`;
// Uploads stored before that layout used a single hash_name file.
const LEGACY_URI = `mp/private/${APP_ID}/6168b53fa_image.jpg`;

test("both real private upload layouts of this app are accepted", () => {
  assert.equal(CURRENT_URI.split("/").length, 6);
  assert.equal(privateFileProblem(CURRENT_URI, APP_ID), null);
  assert.equal(privateFileProblem(LEGACY_URI, APP_ID), null);
  // A leading/trailing space from a form field is trimmed, not rejected.
  assert.equal(privateFileProblem(`  ${CURRENT_URI}  `, APP_ID), null);
  // Ordinary camera file names keep their brackets, apostrophes and spaces.
  assert.equal(
    privateFileProblem(`mp/private/${APP_ID}/documents/6168b53fa1a2b3c4d5e6f708/6168b53fa1_Kitchen Island (1).jpg`, APP_ID),
    null
  );
  assert.equal(privateFileProblem(`mp/private/${APP_ID}/6168b53fa_Eve's Kitchen.JPG`, APP_ID), null);
});

test("public links, other apps, traversal and junk are refused", () => {
  const bad = [
    "https://example.com/homeowner.jpg",
    "http://example.com/homeowner.jpg",
    "//example.com/homeowner.jpg",
    "mp/private/000000000000000000000000/6168b53fa_image.jpg",
    `mp/private/${APP_ID}/../../secret.jpg`,
    `mp/private/${APP_ID}/documents/../6168b53fa_image.jpg`,
    `mp/private/${APP_ID}/`,
    `mp/private/${APP_ID}/documents`,
    `mp/private/${APP_ID}/documents/`,
    `mp/private/${APP_ID}/documents//file.jpg`,
    `mp/private/${APP_ID}/documents/hash/file.jpg/extra`,
    `mp/private/${APP_ID}/a/b/c/d/e.jpg`,
    `mp/private/${APP_ID}/documents/6168b53fa/file`,
    `mp/private/${APP_ID}/documents/6168b53fa/ file.jpg`,
    `mp/private/${APP_ID}/documents/6168b53fa/file.jpg\\..\\x.jpg`,
    `mp/private/${APP_ID}/documents/6168b53fa/file\u0000.jpg`,
    `mp/private/${APP_ID}/${"a".repeat(420)}.jpg`,
    "",
    null,
  ];
  for (const uri of bad) {
    assert.ok(privateFileProblem(uri, APP_ID), `expected refusal for ${uri}`);
  }
  // No app id means storage is not configured: fail closed.
  assert.ok(privateFileProblem(CURRENT_URI, ""));
  assert.ok(privateFileProblem(CURRENT_URI, "   "));
});

test("project and room must exist", () => {
  assert.equal(projectRoomProblem({ project: null, roomName: "Kitchen" }), "Project not found.");
  assert.equal(projectRoomProblem({ project: { id: "proj1" }, roomName: "   " }), "A room is required.");
  assert.equal(projectRoomProblem({ project: { id: "proj1" }, roomName: "Kitchen" }), null);
});

test("a room belongs to the project only when listed or used by a card", () => {
  const project = { id: "proj1", rooms: [{ room_name: "Eves Kitchen" }, { room_name: "Bath 1" }] };
  assert.equal(roomBelongsToProject(project, " eves   kitchen "), true);
  assert.equal(roomBelongsToProject(project, "Bath 2"), false);
  assert.equal(roomBelongsToProject(project, "Bath 2", ["bath 2"]), true);
  assert.equal(roomBelongsToProject(project, ""), false);
});

test("links must stay inside the photo's project and room", () => {
  assert.equal(linkProblem({ photo, item: { project_id: "proj1", room_name: " eves kitchen" }, source: "pickup" }), null);
  assert.match(
    linkProblem({ photo, item: { project_id: "proj2", room_name: "Eves Kitchen" }, source: "pickup" }),
    /different project/
  );
  assert.match(
    linkProblem({ photo, item: { project_id: "proj1", room_name: "Bathroom" }, source: "missing" }),
    /different room/
  );
  assert.match(linkProblem({ photo, item: null, source: "pickup" }), /no longer exists/);
  assert.match(linkProblem({ photo, item: {}, source: "other" }), /Unknown item type/);
});

// A staff member without the Shop Production page may still be given a task on a
// picture: they are recognized by their roster card, and only their own work.
test("an assignee without Shop Production access is recognized", () => {
  const id = assignedTaskAccess({
    user: { email: "Dillon@Encorewood.com", role: "user" },
    employees: [staff({ id: "emp1", user_email: "dillon@encorewood.com", allowed_pages: ["MyAssignments"] })],
  });
  assert.equal(id, "emp1");
});

test("the assignee exception never widens to admins, clients or strangers", () => {
  const roster = [staff({ id: "emp1", user_email: "dillon@encorewood.com", allowed_pages: [] })];
  assert.equal(assignedTaskAccess({ user: { email: "ben@encorewood.com", role: "admin" }, employees: roster }), null);
  assert.equal(assignedTaskAccess({ user: { email: "dillon@encorewood.com", role: "client" }, employees: roster }), null);
  assert.equal(assignedTaskAccess({ user: { email: "dillon@encorewood.com", role: "user" }, employees: roster, portalEmails: ["dillon@encorewood.com"] }), null);
  assert.equal(assignedTaskAccess({ user: { email: "nobody@encorewood.com", role: "user" }, employees: roster }), null);
  assert.equal(assignedTaskAccess({ user: { email: "dillon@encorewood.com", role: "user" }, employees: [staff({ id: "emp1", user_email: "dillon@encorewood.com", archived: true })] }), null);
});

test("link titles come from the record, never the caller", () => {
  assert.equal(linkTitle("pickup", { title: "Door front" }), "Door front");
  assert.equal(linkTitle("missing", { production_item_name: "Island panel" }), "Island panel");
  assert.equal(linkTitle("missing", {}), "Missing item");
  assert.equal(normalizeRoom("  Eves   Kitchen "), "eves kitchen");
  assert.equal(MAX_LINKS, 40);
});