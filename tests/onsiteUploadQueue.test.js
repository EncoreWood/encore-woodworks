import test from "node:test";
import assert from "node:assert/strict";
import {
  DONE,
  FAILED,
  PENDING,
  UPLOADING,
  canCloseQueue,
  failedEntries,
  fileKey,
  mergeQueue,
  pendingEntries,
  queueSummary,
  resetFailed,
  setCaption,
  updateEntry,
} from "../src/lib/onsiteUploadQueue.js";

const f = (name, size = 1000, lastModified = 111) => ({ name, size, lastModified });
const entry = (name, overrides = {}) => ({
  key: fileKey(f(name)),
  file: f(name),
  previewUrl: `blob:${name}`,
  caption: "",
  status: PENDING,
  error: "",
  photoId: null,
  ...overrides,
});

test("several picked files queue up together", () => {
  const queue = mergeQueue([], [entry("a.HEIC"), entry("b.jpg"), entry("c.png")]);
  assert.equal(queue.length, 3);
  assert.deepEqual(queue.map((e) => e.file.name), ["a.HEIC", "b.jpg", "c.png"]);
  assert.deepEqual(queue.map((e) => e.status), [PENDING, PENDING, PENDING]);
});

test("picking the same file twice does not duplicate it", () => {
  const first = mergeQueue([], [entry("a.HEIC")]);
  const second = mergeQueue(first, [entry("a.HEIC"), entry("b.jpg")]);
  assert.equal(second.length, 2);
  assert.deepEqual(second.map((e) => e.file.name), ["a.HEIC", "b.jpg"]);
});

test("each file keeps its own caption", () => {
  let queue = mergeQueue([], [entry("a.HEIC"), entry("b.jpg")]);
  queue = setCaption(queue, fileKey(f("a.HEIC")), "Island back panel");
  queue = setCaption(queue, fileKey(f("b.jpg")), "Toe kick");
  assert.equal(queue[0].caption, "Island back panel");
  assert.equal(queue[1].caption, "Toe kick");
});

test("a failed file can be retried on its own", () => {
  let queue = mergeQueue([], [entry("a.HEIC"), entry("b.jpg"), entry("c.png")]);
  queue = updateEntry(queue, fileKey(f("a.HEIC")), { status: DONE, photoId: "photo-1" });
  queue = updateEntry(queue, fileKey(f("b.jpg")), { status: FAILED, error: "Could not save this photo." });

  assert.equal(pendingEntries(queue).length, 1); // only c.png is still waiting
  assert.deepEqual(failedEntries(queue).map((e) => e.file.name), ["b.jpg"]);

  queue = resetFailed(queue);
  const retryable = queue.filter((e) => e.status === PENDING);
  assert.deepEqual(retryable.map((e) => e.file.name), ["b.jpg", "c.png"]);
  // the one that already saved is never queued again
  assert.equal(retryable.some((e) => e.photoId), false);
  assert.equal(queue.find((e) => e.file.name === "a.HEIC").photoId, "photo-1");
});

test("retrying keeps the caption that was typed", () => {
  let queue = mergeQueue([], [entry("a.HEIC")]);
  queue = setCaption(queue, fileKey(f("a.HEIC")), "Drawer bank");
  queue = updateEntry(queue, fileKey(f("a.HEIC")), { status: FAILED, error: "nope" });
  queue = resetFailed(queue);
  assert.equal(queue[0].caption, "Drawer bank");
  assert.equal(queue[0].error, "");
});

test("progress counts what saved and what failed", () => {
  let queue = mergeQueue([], [entry("a.HEIC"), entry("b.jpg"), entry("c.png"), entry("d.webp")]);
  queue = updateEntry(queue, fileKey(f("a.HEIC")), { status: DONE });
  queue = updateEntry(queue, fileKey(f("b.jpg")), { status: DONE });
  queue = updateEntry(queue, fileKey(f("c.png")), { status: FAILED, error: "x" });
  queue = updateEntry(queue, fileKey(f("d.webp")), { status: UPLOADING });
  assert.deepEqual(queueSummary(queue), { total: 4, done: 2, failed: 1, uploading: 1, remaining: 1 });
});

test("the dialog cannot be closed mid-upload", () => {
  let queue = mergeQueue([], [entry("a.HEIC")]);
  assert.equal(canCloseQueue(queue), true);
  queue = updateEntry(queue, fileKey(f("a.HEIC")), { status: UPLOADING });
  assert.equal(canCloseQueue(queue), false);
  queue = updateEntry(queue, fileKey(f("a.HEIC")), { status: DONE });
  assert.equal(canCloseQueue(queue), true);
});