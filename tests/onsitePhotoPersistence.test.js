import test from "node:test";
import assert from "node:assert/strict";
import handler from "../base44/functions/roomOnsiteImages/entry.ts";
import { strictPhotoMock, validate } from "./helpers/strictPhotoMock.mjs";
import { createPickupForMark, retryPickupLink, linkProductionCard, saveSpotMark, spotKeyForMark, withLinkMark } from "../src/lib/onsitePhotoLinks.js";

// Fictional fixtures only. This suite imports the EXACT branch entry handler;
// the SDK is replaced by the fail-closed loader and every record is in memory.
const user = { id: "synthetic_user", full_name: "Fixture Operator", email: "operator@example.invalid", role: "admin" };
const project = { id: "synthetic_project", project_name: "Synthetic Photo Fixture", rooms: [{ room_name: "Mock Kitchen" }, { room_name: "Mock Laundry" }] };
const pen = { tool: "pen", points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }] };
const points = [{ x: 0.3, y: 0.4 }, { x: 0.6, y: 0.7 }];
const photo = { id: "synthetic_photo", project_id: project.id, project_name: project.project_name, room_name: "Mock Kitchen", file_uri: "mp/private/testappid/fixture/image.jpg", overlay: [pen], overlay_rev: 0 };
const legacy = { id: "synthetic_legacy", photo_id: photo.id, project_id: project.id, room_name: photo.room_name, kind: "note", text: "Existing whole-photo note", author_email: user.email };
const form = { title: "Synthetic hinge sample", type: "missing", priority: "medium", notes: "Fictional fixture only" };
const card = { id: "synthetic_card", project_id: project.id, project_name: project.project_name, room_name: photo.room_name, name: "Synthetic cabinet sample", type: "cabinet", stage: "cut" };
function fixture(hooks = {}, extra = {}) {
  const mock = strictPhotoMock({ user, employees: [], projects: [project], photos: [photo], annotations: [legacy], cards: [card], ...extra }, hooks);
  const call = (body) => mock.request(handler, body);
  const invoke = async (name, body) => {
    assert.equal(name, "roomOnsiteImages");
    const response = await call(body);
    if (response.status >= 400) throw Object.assign(new Error(response.body.error), { response: { status: response.status, data: response.body } });
    return { data: response.body };
  };
  return { ...mock, call, invoke };
}
const payload = (f) => ({ invoke: f.invoke, photoId: photo.id, overlay: [pen], rev: 0, points, form });

test("strict declared schemas accept legacy records and reject undeclared or oversized additions", () => {
  const f = fixture();
  validate(f.schemas.RoomOnsiteImage, photo);
  validate(f.schemas.RoomPhotoNoteTask, legacy);
  const target = f.schemas.RoomOnsiteImage.properties.overlay.items.properties.target;
  validate(target, { kind: "pickup", id: "synthetic_id" }, "target", false);
  for (const value of [{ kind: "missing", id: "x" }, { kind: "pickup", id: "x", title: "extra" }, { kind: "pickup", id: "x".repeat(81) }, { kind: "pickup" }]) assert.throws(() => validate(target, value, "target", false));
  assert.throws(() => validate(f.schemas.RoomPhotoNoteTask, { ...legacy, spot_id: "x".repeat(81) }));
  assert.throws(() => validate(f.schemas.RoomOnsiteImage, { ...photo, other_link_store: [] }));
});

test("actual create, save and read reopen the same Pickup id without changing existing notes or markup", async () => {
  const f = fixture();
  const saved = await createPickupForMark(payload(f));
  assert.equal(saved.error, undefined);
  const reopened = await f.call({ action: "photo_overlay", photo_id: photo.id });
  assert.equal(reopened.status, 200);
  assert.deepEqual(reopened.body.overlay[0], pen);
  const target = reopened.body.overlay[1].target;
  assert.deepEqual(target, { kind: "pickup", id: saved.pickup.id });
  assert.equal(reopened.body.links[0].id, saved.pickup.id);
  assert.equal(reopened.body.links[0].exists, true);
  const listed = await f.client.entities.PickupItem.filter({ project_id: project.id, room_name: photo.room_name }, { limit: 50 });
  const openedFromList = await f.client.entities.PickupItem.get(listed.items[0].id);
  assert.equal(openedFromList.id, target.id);
  assert.equal(f.data.PickupItem.length, 1);
  assert.deepEqual(f.data.RoomPhotoNoteTask, [legacy]);
  assert.equal(f.data.RoomOnsiteImage[0].file_uri, photo.file_uri);
  assert.ok(f.reads.filter((r) => r.entity === "RoomOnsiteImage" && r.op === "get").length >= 3);
});

test("actual production picker, pin and read resolve the existing card only", async () => {
  const f = fixture();
  const before = JSON.stringify(f.data.ProductionItem);
  const options = await f.call({ action: "production_card_options", photo_id: photo.id });
  const saved = await linkProductionCard({ ...payload(f), cardId: options.body.cards[0].id });
  const read = await f.call({ action: "photo_overlay", photo_id: photo.id });
  assert.equal(read.body.links[0].id, card.id);
  assert.equal(saved.overlay[1].target.id, options.body.cards[0].id);
  assert.equal(f.data.PickupItem.length, 0);
  assert.equal(JSON.stringify(f.data.ProductionItem), before);
});

test("area-only notes and tasks persist on separate spots and never create a Pickup", async () => {
  const f = fixture();
  const first = await saveSpotMark(payload(f));
  const second = await saveSpotMark({ ...payload(f), overlay: first.overlay, rev: first.rev, points: [{ x: 0.8, y: 0.2 }, { x: 0.8, y: 0.2 }] });
  const keyA = spotKeyForMark(second.overlay[1]);
  const keyB = spotKeyForMark(second.overlay[2]);
  for (const [action, key, text] of [["add_photo_note", keyA, "Area A note"], ["add_photo_task", keyA, "Area A task"], ["add_photo_note", keyB, "Area B note"]]) {
    const saved = await f.call({ action, photo_id: photo.id, spot_id: key, text });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.annotation.spot_id, key);
  }
  const read = await f.call({ action: "photo_notes", photo_id: photo.id });
  assert.deepEqual(read.body.annotations.filter((a) => a.spot_id === keyA).map((a) => a.text).sort(), ["Area A note", "Area A task"]);
  assert.deepEqual(read.body.annotations.filter((a) => a.spot_id === keyB).map((a) => a.text), ["Area B note"]);
  assert.deepEqual(read.body.annotations.filter((a) => !a.spot_id).map((a) => a.id), [legacy.id]);
  const task = read.body.annotations.find((a) => a.kind === "task");
  assert.equal((await f.call({ action: "toggle_photo_task", photo_id: photo.id, annotation_id: task.id, done: true })).status, 200);
  const detail = await f.call({ action: "update_photo_task", photo_id: photo.id, annotation_id: task.id, notes: "Synthetic detail" });
  assert.equal(detail.body.annotation.spot_id, keyA);
  assert.equal(f.data.PickupItem.length, 0);
  assert.equal(f.writes.some((w) => w.entity === "PickupItem"), false);
  assert.deepEqual(f.data.RoomPhotoNoteTask.find((a) => a.id === legacy.id), legacy);
});

test("a target echo is not proof of persistence; retry rereads and reuses the created Pickup", async () => {
  let strip = true;
  const f = fixture({ afterWrite: ({ name, mock }) => {
    if (name === "RoomOnsiteImage" && strip) mock.data.RoomOnsiteImage[0].overlay.forEach((mark) => delete mark.target);
  } });
  const first = await createPickupForMark(payload(f));
  assert.equal(first.needsLink, true);
  assert.match(first.error, /could not be verified/);
  assert.equal(f.data.PickupItem.length, 1);
  assert.deepEqual(form, { title: "Synthetic hinge sample", type: "missing", priority: "medium", notes: "Fictional fixture only" });
  strip = false;
  const retried = await retryPickupLink({ ...payload(f), pickupId: first.pickup.id });
  assert.equal(retried.rev, 2);
  assert.equal(retried.overlay.length, 2);
  assert.equal(retried.overlay[1].target.id, first.pickup.id);
  assert.equal(f.data.PickupItem.length, 1);
});

test("retry after a lost successful response adds neither a second Pickup nor a second pin", async () => {
  const f = fixture();
  const invoke = async (name, body) => {
    const result = await f.invoke(name, body);
    if (body.action === "save_photo_overlay") throw new Error("Synthetic lost response");
    return result;
  };
  const first = await createPickupForMark({ ...payload(f), invoke });
  assert.equal(first.needsLink, true);
  const writes = f.writes.length;
  const retry = await retryPickupLink({ ...payload(f), pickupId: first.pickup.id });
  assert.equal(retry.overlay[1].target.id, first.pickup.id);
  assert.equal(f.writes.length, writes);
  assert.equal(f.data.PickupItem.length, 1);
  assert.equal(f.data.RoomOnsiteImage[0].overlay.length, 2);
});

test("stale link retry preserves another editor's mark and the local drawing draft", async () => {
  const f = fixture();
  const other = { tool: "arrow", points: [{ x: 0.4, y: 0.2 }, { x: 0.5, y: 0.3 }] };
  const local = { tool: "pen", points: [{ x: 0.7, y: 0.7 }, { x: 0.8, y: 0.8 }] };
  await f.call({ action: "save_photo_overlay", photo_id: photo.id, rev: 0, overlay: [pen, other] });
  const first = await createPickupForMark({ ...payload(f), overlay: [pen, local] });
  assert.equal(first.needsLink, true);
  assert.match(first.error, /Someone else/);
  const retry = await retryPickupLink({ ...payload(f), overlay: [pen, local], pickupId: first.pickup.id });
  assert.deepEqual(retry.overlay.slice(0, 3), [pen, other, local]);
  assert.equal(retry.overlay[3].target.id, first.pickup.id);
  assert.equal(f.data.PickupItem.length, 1);
});

test("saved spot keeps its notes when upgraded to a linked area", async () => {
  const f = fixture();
  const spot = await saveSpotMark(payload(f));
  const key = spotKeyForMark(spot.overlay[1]);
  await f.call({ action: "add_photo_note", photo_id: photo.id, spot_id: key, text: "Keep this on the same area" });
  const linked = await linkProductionCard({ ...payload(f), overlay: spot.overlay, rev: spot.rev, cardId: card.id });
  assert.equal(linked.overlay.length, 2);
  assert.equal(spotKeyForMark(linked.overlay[1]), key);
  const notes = await f.call({ action: "photo_notes", photo_id: photo.id });
  assert.equal(notes.body.annotations.find((a) => a.spot_id === key).text, "Keep this on the same area");
  assert.deepEqual(withLinkMark(linked.overlay, linked.overlay[1]), linked.overlay);
});

test("reread detects lost spot_id and rolls back only the newly created synthetic entry", async () => {
  const f = fixture({ afterWrite: ({ name, op, echo, mock }) => {
    if (name === "RoomPhotoNoteTask" && op === "create") delete mock.data.RoomPhotoNoteTask.find((row) => row.id === echo.id).spot_id;
  } });
  const saved = await saveSpotMark(payload(f));
  const response = await f.call({ action: "add_photo_task", photo_id: photo.id, text: "Synthetic rollback", spot_id: spotKeyForMark(saved.overlay[1]) });
  assert.equal(response.status, 409);
  assert.deepEqual(f.data.RoomPhotoNoteTask, [legacy]);
  assert.equal(f.writes.filter((w) => w.op === "delete").length, 1);
  assert.notEqual(f.writes.find((w) => w.op === "delete").id, legacy.id);
  assert.equal(f.data.PickupItem.length, 0);
});

test("actual write handler rejects cross-room and cross-project targets before writing", async () => {
  for (const overrides of [{ room_name: "Mock Laundry" }, { project_id: "different_project" }, { stage: "missing" }, { is_merged: true }]) {
    const f = fixture({}, { cards: [{ ...card, ...overrides }] });
    await assert.rejects(linkProductionCard({ ...payload(f), cardId: card.id }));
    assert.equal(f.writes.length, 0);
  }
});

test("malformed target and spot values are refused without whole-photo fallback", async () => {
  const f = fixture();
  const mark = { tool: "box", points, target: { kind: "production", id: card.id, title: "Not authorized" } };
  assert.equal((await f.call({ action: "save_photo_overlay", photo_id: photo.id, rev: 0, overlay: [mark] })).status, 400);
  for (const spot_id of [123, {}, "b:0,0,1,1", "x".repeat(81)]) {
    assert.equal((await f.call({ action: "add_photo_note", photo_id: photo.id, spot_id, text: "Not saved" })).status, 400);
  }
  assert.equal(f.writes.length, 0);
});

test("unregistered callers cannot read or write the photo", async () => {
  const f = fixture({}, { user: null });
  for (const action of ["photo_overlay", "save_photo_overlay", "photo_notes", "add_photo_note"]) {
    assert.equal((await f.call({ action, photo_id: photo.id, text: "Synthetic", rev: 0, overlay: [] })).status, 401);
  }
  assert.equal(f.writes.length, 0);
});