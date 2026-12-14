import test from "node:test";
import assert from "node:assert/strict";

import {
  spotKeyForMark,
  spotKeyProblem,
  spotKeysOnOverlay,
  publicAnnotation,
} from "../base44/shared/roomPhotoNotes.js";
import { spotKeyForMark as clientSpotKey, spotMark } from "../src/lib/onsitePhotoLinks.js";

const pin = (x, y) => ({ tool: "box", points: [{ x, y }, { x, y }] });
const area = (x, y, w, h) => ({
  tool: "box",
  points: [{ x, y }, { x: x + w, y: y + h }],
});

const overlay = [
  { tool: "pen", points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }] },
  pin(0.3, 0.4),
  area(0.5, 0.5, 0.2, 0.1),
];

test("a spot key comes from the mark's own geometry and never moves", () => {
  const key = spotKeyForMark(overlay[1]);
  assert.match(key, /^b:/);
  assert.equal(key, spotKeyForMark({ ...overlay[1] }));
  assert.notEqual(key, spotKeyForMark(overlay[2]));
});

test("only a box mark is a spot; pen and arrow marks are not", () => {
  assert.equal(spotKeyForMark(overlay[0]), "");
  assert.equal(spotKeyForMark({ tool: "arrow", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }), "");
  assert.equal(spotKeyForMark(null), "");
  assert.equal(spotKeyForMark({ tool: "box", points: [{ x: 0.1, y: 0.1 }] }), "");
});

test("the client and the server compute the same key", () => {
  for (const mark of overlay) {
    assert.equal(clientSpotKey(mark), spotKeyForMark(mark));
  }
});

test("a spot key must belong to the photo it is used on", () => {
  assert.equal(spotKeyProblem(spotKeyForMark(overlay[1]), overlay), null);
  // A key from a different photo's spot is refused, not quietly accepted.
  assert.match(spotKeyProblem(spotKeyForMark(area(0.9, 0.9, 0.05, 0.05)), overlay), /no longer on the photo/);
  // A spot that was unlinked is refused.
  assert.match(spotKeyProblem(spotKeyForMark(overlay[1]), [overlay[0]]), /no longer on the photo/);
});

test("a malformed or oversized spot reference is refused", () => {
  assert.match(spotKeyProblem(123, overlay), /not valid/);
  assert.match(spotKeyProblem("b:" + "9".repeat(200), overlay), /not valid/);
  assert.match(spotKeyProblem("   ", overlay), /not valid/);
});

test("no spot means the whole photo, which is always allowed", () => {
  assert.equal(spotKeyProblem("", overlay), null);
  assert.equal(spotKeyProblem(null, overlay), null);
  assert.equal(spotKeyProblem(undefined, overlay), null);
});

test("a saved spot mark round-trips through the geometry it is stored as", () => {
  const saved = spotMark({ points: [{ x: 0.41234, y: 0.22334 }, { x: 0.61234, y: 0.42334 }] });
  assert.equal(saved.tool, "box");
  assert.equal(saved.points.length, 2);
  assert.ok(spotKeysOnOverlay([saved]).includes(spotKeyForMark(saved)));
});

test("a tap is saved as a true pin, not a hairline box", () => {
  const saved = spotMark({ points: [{ x: 0.4, y: 0.6 }, { x: 0.4002, y: 0.6002 }] });
  assert.deepEqual(saved.points[0], saved.points[1]);
});

test("spot A and spot B never share entries", () => {
  const keyA = spotKeyForMark(overlay[1]);
  const keyB = spotKeyForMark(overlay[2]);
  const rows = [
    { id: "n1", kind: "note", text: "A", spot_id: keyA },
    { id: "n2", kind: "note", text: "B", spot_id: keyB },
    { id: "n3", kind: "note", text: "whole photo" },
  ];
  const forSpot = (key) => rows.filter((row) => (row.spot_id || "") === key).map((row) => row.id);
  assert.deepEqual(forSpot(keyA), ["n1"]);
  assert.deepEqual(forSpot(keyB), ["n2"]);
  // The whole-photo list is its own place and shows none of the spots' entries.
  assert.deepEqual(forSpot(""), ["n3"]);
});

test("the browser is told which spot an entry belongs to", () => {
  const note = publicAnnotation({ id: "n1", kind: "note", text: "A", spot_id: "b:0.3,0.4,0.3,0.4" });
  assert.equal(note.spot_id, "b:0.3,0.4,0.3,0.4");
  const whole = publicAnnotation({ id: "n2", kind: "note", text: "B" });
  assert.equal(whole.spot_id, "");
  const task = publicAnnotation({ id: "t1", kind: "task", text: "T", spot_id: "b:0.5,0.5,0.7,0.6" });
  assert.equal(task.spot_id, "b:0.5,0.5,0.7,0.6");
});