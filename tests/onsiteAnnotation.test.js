// Markup geometry for onsite photos.
//
//   node --test tests/onsiteAnnotation.test.js
//
// Pure maths only — no app, no photo storage, no writes. These are the same
// helpers the Annotate mode draws with, so a mark made at one size is proven to
// land in the same spot after a resize or when the photo is reopened.

import test from "node:test";
import assert from "node:assert/strict";
import {
  arrowHead,
  clamp01,
  isMeaningfulMark,
  toNormalized,
  toPixels,
} from "../src/lib/onsiteAnnotation.js";

// A 800x600 photo drawn inside a 1000x700 stage: the image box, not the stage.
const rect = { left: 100, top: 50, width: 800, height: 600 };

test("a pointer maps to image-relative coordinates, ignoring the stage padding", () => {
  assert.deepEqual(toNormalized(rect, 100, 50), { x: 0, y: 0 });
  assert.deepEqual(toNormalized(rect, 900, 650), { x: 1, y: 1 });
  const middle = toNormalized(rect, 500, 350);
  assert.equal(middle.x, 0.5);
  assert.equal(middle.y, 0.5);
});

test("a point outside the photo is clamped into it", () => {
  const outside = toNormalized(rect, -400, 4000);
  assert.deepEqual(outside, { x: 0, y: 1 });
  assert.equal(clamp01(-3), 0);
  assert.equal(clamp01(12), 1);
  assert.equal(clamp01("nope"), 0);
});

test("the same stored mark lands on the same part of the photo after a resize", () => {
  const saved = toNormalized(rect, 300, 200); // 25% across, 25% down
  const phone = toPixels(saved, 320, 240);
  const ipad = toPixels(saved, 1600, 1200);
  assert.deepEqual(phone, { x: 80, y: 60 });
  assert.deepEqual(ipad, { x: 400, y: 300 });
  assert.equal(phone.x / 320, ipad.x / 1600);
  assert.equal(phone.y / 240, ipad.y / 1200);
});

test("an arrow head points back along the line it was drawn on", () => {
  const head = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
  assert.equal(head.length, 2);
  head.forEach((point) => {
    assert.ok(point.x < 100, "the head sits behind the tip");
    assert.equal(Math.abs(point.y), 5, "the two corners straddle the line");
  });
  assert.deepEqual(
    head.map((point) => Math.sign(point.y)).sort(),
    [-1, 1]
  );
  assert.deepEqual(arrowHead({ x: 5, y: 5 }, { x: 5, y: 5 }), []);
});

test("a stray tap is not kept, a real stroke is", () => {
  assert.equal(isMeaningfulMark({ tool: "pen", points: [{ x: 0.4, y: 0.4 }, { x: 0.401, y: 0.401 }] }), false);
  assert.equal(isMeaningfulMark({ tool: "pen", points: [{ x: 0.1, y: 0.1 }, { x: 0.4, y: 0.2 }] }), true);
  assert.equal(isMeaningfulMark({ tool: "box", points: [{ x: 0.1, y: 0.1 }, { x: 0.101, y: 0.102 }] }), false);
  assert.equal(isMeaningfulMark({ tool: "box", points: [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.35 }] }), true);
  assert.equal(isMeaningfulMark({ tool: "arrow", points: [{ x: 0.2, y: 0.2 }, { x: 0.21, y: 0.5 }] }), true);
  assert.equal(isMeaningfulMark({ tool: "eraser", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }), false);
  assert.equal(isMeaningfulMark({ tool: "pen", points: [{ x: 0.5, y: 0.5 }] }), false);
});