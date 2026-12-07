import test from "node:test";
import assert from "node:assert/strict";
import {
  buildActivityIndex,
  buildPickupIndex,
  describeProjectActivity,
  selectReadyForPickupProjects,
} from "../projectBoardActivity.js";

// Synthetic records only — no entity reads, no writes, no platform calls.

const project = (over = {}) => ({
  id: "p1",
  project_name: "Smith Kitchen",
  client_name: "Smith",
  status: "in_production",
  archived: false,
  base_amount: 40000,
  ...over,
});

const card = (over = {}) => ({
  id: "c1",
  project_id: "p1",
  room_name: "Kitchen",
  stage: "build",
  is_job_info: false,
  is_merged: false,
  ...over,
});

const install = (over = {}) => ({
  id: "a1",
  project_id: "p1",
  date: "2026-12-07",
  status: "in_progress",
  crew: ["Sam"],
  ...over,
});

const pickup = (over = {}) => ({
  id: "u1",
  project_id: "p1",
  room_name: "Kitchen",
  title: "Island panel",
  stage: "ready_at_shop",
  archived: false,
  ...over,
});

// ------------------------------------------------------------- overlap

test("overlap: In Production job with install in progress shows 'also installing'", () => {
  const index = buildActivityIndex([card()], [install()]);
  const activity = describeProjectActivity(project(), index);
  assert.equal(activity.productionActive, true);
  assert.equal(activity.installActive, true);
  assert.equal(activity.overlap, true);
  assert.equal(activity.alsoInstalling, true);
  assert.equal(activity.alsoInProduction, false);
  assert.equal(activity.showOverlap, true);
  assert.equal(activity.productionCards, 1);
});

test("overlap: Installing job with cards still in the shop shows 'also in production'", () => {
  const index = buildActivityIndex([card({ room_name: "Pantry" })], [install()]);
  const activity = describeProjectActivity(project({ status: "installing" }), index);
  assert.equal(activity.alsoInProduction, true);
  assert.equal(activity.alsoInstalling, false);
  assert.deepEqual(activity.productionRooms, ["Pantry"]);
});

test("overlap: other primary stages get no derived badge (Ready / On Hold stay themselves)", () => {
  const index = buildActivityIndex([card()], [install()]);
  for (const status of ["ready_for_install", "on_hold", "in_design"]) {
    const activity = describeProjectActivity(project({ status }), index);
    assert.equal(activity.showOverlap, false, status);
  }
});

test("overlap: jobs with no reliable activity stay unknown, not inferred", () => {
  const activity = describeProjectActivity(
    project({ status: "installing", install_start_date: "2026-12-07" }),
    buildActivityIndex([], [])
  );
  assert.equal(activity.installActive, false);
  assert.equal(activity.productionActive, false);
  assert.equal(activity.showOverlap, false);
});

// --------------------------------------------- scheduled vs active install

test("install: scheduled / completed / cancelled appointments are not active", () => {
  for (const status of ["scheduled", "completed", "cancelled", undefined, null]) {
    const index = buildActivityIndex([card()], [install({ status })]);
    const activity = describeProjectActivity(project(), index);
    assert.equal(activity.installActive, false, `status=${status}`);
    assert.equal(activity.showOverlap, false, `status=${status}`);
  }
});

test("install: a scheduled date or ready/complete project status never means active", () => {
  const index = buildActivityIndex([], []);
  const withDates = project({
    status: "ready_for_install",
    install_start_date: "2026-12-01",
    install_end_date: "2026-12-09",
    installation_complete: true,
  });
  assert.equal(describeProjectActivity(withDates, index).installActive, false);
});

// ------------------------------------------------- production card filters

test("production: only cut / face_frame / spray / build cards count", () => {
  const index = buildActivityIndex(
    [
      card({ id: "c1", stage: "cut" }),
      card({ id: "c2", stage: "face_frame" }),
      card({ id: "c3", stage: "spray" }),
      card({ id: "c4", stage: "build" }),
      card({ id: "c5", stage: "complete" }),
      card({ id: "c6", stage: "on_hold" }),
      card({ id: "c7", stage: "missing" }),
    ],
    []
  );
  const activity = describeProjectActivity(project(), index);
  assert.equal(activity.productionCards, 4);
});

test("production: job-info and merged cards, and cards with no project, are ignored", () => {
  const index = buildActivityIndex(
    [
      card({ id: "c1", is_job_info: true }),
      card({ id: "c2", is_merged: true }),
      card({ id: "c3", project_id: null }),
      card({ id: "c4" }),
    ],
    []
  );
  assert.equal(describeProjectActivity(project(), index).productionCards, 1);
});

test("production: cards do not leak between projects", () => {
  const index = buildActivityIndex([card({ id: "c1", project_id: "p2" })], []);
  assert.equal(describeProjectActivity(project({ id: "p1" }), index).productionActive, false);
  assert.equal(describeProjectActivity(project({ id: "p2" }), index).productionActive, true);
});

// --------------------------------------------------- inactive projects

test("on hold: an on-hold project shows no overlap and no pickup readiness", () => {
  const index = buildActivityIndex([card()], [install()]);
  const activity = describeProjectActivity(project({ status: "on_hold" }), index);
  assert.equal(activity.showOverlap, false);
  assert.equal(activity.productionActive, false);

  const ready = selectReadyForPickupProjects(
    [project({ status: "on_hold" })],
    buildPickupIndex([pickup()])
  );
  assert.equal(ready.length, 0);
});

test("completed and archived projects are excluded everywhere", () => {
  const index = buildActivityIndex([card()], [install()]);
  for (const over of [{ status: "completed" }, { archived: true }]) {
    const activity = describeProjectActivity(project(over), index);
    assert.equal(activity.showOverlap, false, JSON.stringify(over));
    assert.equal(activity.productionActive, false, JSON.stringify(over));
    const ready = selectReadyForPickupProjects([project(over)], buildPickupIndex([pickup()]));
    assert.equal(ready.length, 0, JSON.stringify(over));
  }
});

// ------------------------------------------- pending pickup vs collected

test("pickup: In Shop and Installers are pending; Resolved / archived are collected", () => {
  const items = [
    pickup({ id: "u1", stage: "ready_at_shop" }),
    pickup({ id: "u2", stage: "installers" }),
    pickup({ id: "u3", stage: "resolved" }),
    pickup({ id: "u4", stage: "ready_at_shop", archived: true }),
    pickup({ id: "u5", stage: "open" }),
    pickup({ id: "u6", stage: "in_progress" }),
    pickup({ id: "u7", stage: undefined }),
  ];
  const ready = selectReadyForPickupProjects([project()], buildPickupIndex(items));
  assert.equal(ready.length, 1);
  assert.equal(ready[0].readyCount, 2);
  assert.deepEqual(ready[0].items.map((i) => i.id), ["u1", "u2"]);
});

test("pickup: a project with no pickup records is not ready for pickup", () => {
  const ready = selectReadyForPickupProjects([project()], buildPickupIndex([]));
  assert.equal(ready.length, 0);
});

// --------------------------------------- single count / project uniqueness

test("uniqueness: several ready items give one lane entry with their rooms", () => {
  const items = [
    pickup({ id: "u1", room_name: "Kitchen" }),
    pickup({ id: "u2", room_name: "Kitchen" }),
    pickup({ id: "u3", room_name: "Pantry", stage: "installers" }),
  ];
  const ready = selectReadyForPickupProjects([project()], buildPickupIndex(items));
  assert.equal(ready.length, 1);
  assert.equal(ready[0].readyCount, 3);
  assert.deepEqual(ready[0].rooms, ["Kitchen", "Pantry"]);
});

test("uniqueness: duplicate project rows never double the lane", () => {
  const p = project();
  const ready = selectReadyForPickupProjects([p, p], buildPickupIndex([pickup()]));
  assert.equal(ready.length, 1);
});

test("single count: the lane only references existing board jobs, adds no dollars", () => {
  const board = [project(), project({ id: "p2", project_name: "Jones Bath" })];
  const ready = selectReadyForPickupProjects(
    board,
    buildPickupIndex([pickup({ project_id: "p1" }), pickup({ id: "u2", project_id: "p2" })])
  );
  assert.equal(ready.length, 2);
  assert.equal(new Set(ready.map((r) => r.project.id)).size, ready.length);
  const boardIds = new Set(board.map((p) => p.id));
  for (const row of ready) {
    assert.ok(boardIds.has(row.project.id));
    assert.equal("total" in row, false);
    assert.equal("amount" in row, false);
  }
  // Same job, same record: the lane row is the board project itself.
  assert.equal(ready[0].project, board[0]);
});