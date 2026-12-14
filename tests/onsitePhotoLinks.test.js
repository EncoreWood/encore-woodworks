// Card hotspots on onsite photos — validation, geometry and the two ordered writes.
//
//   node --test tests/onsitePhotoLinks.test.js
//
// Pure rules and a mocked function handler only: no app, no database and no
// records are touched, so this runs against the branch without writing anything.

import test from "node:test";
import assert from "node:assert/strict";
import {
  linkAccessProblem,
  lostTargets,
  markTargetProblem,
  normalizeOverlay,
  overlayProblem,
  overlayTargets,
  targetKey,
} from "../base44/shared/roomPhotoNotes.js";
import {
  createPickupForMark,
  isPinMark,
  linkMark,
  linkProductionCard,
  markRegion,
  pinPoint,
  retryPickupLink,
  unlinkMark,
  withLinkMark,
  withoutMark,
} from "../src/lib/onsitePhotoLinks.js";

const PEN = { tool: "pen", points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }] };
const BOX = { tool: "box", points: [{ x: 0.3, y: 0.3 }, { x: 0.5, y: 0.6 }] };
const linkTarget = { kind: "pickup", id: "pick_1" };

// ---- Stored shape --------------------------------------------------------

test("a link survives the save shape, and nothing else does", () => {
  const incoming = [
    { ...BOX, target: linkTarget, title: "Door front", url: "https://example.com/x.jpg" },
  ];
  assert.equal(overlayProblem(incoming), null);
  const stored = normalizeOverlay(incoming);
  assert.deepEqual(stored, [
    { tool: "box", points: [{ x: 0.3, y: 0.3 }, { x: 0.5, y: 0.6 }], target: linkTarget },
  ]);
  // A title or a file link can never be smuggled onto the photo record.
  assert.equal(stored[0].title, undefined);
  assert.equal(stored[0].url, undefined);
});

test("only a typed id is a valid link", () => {
  assert.equal(markTargetProblem(null), null);
  assert.equal(markTargetProblem(linkTarget), null);
  assert.match(markTargetProblem({ kind: "job", id: "x" }), /supported type/);
  assert.match(markTargetProblem({ kind: "pickup", id: "../../etc/passwd" }), /not valid/);
  assert.match(markTargetProblem({ kind: "pickup" }), /not valid/);
  assert.match(markTargetProblem("pickup:1"), /not valid/);
});

test("old pen, arrow and box marks stay exactly as they were", () => {
  const stored = normalizeOverlay([PEN, BOX]);
  assert.deepEqual(stored, [PEN, BOX]);
  assert.equal(overlayProblem([PEN, BOX]), null);
});

test("targets are listed with the mark they sit on", () => {
  const overlay = [PEN, { ...BOX, target: linkTarget }, { ...BOX, target: { kind: "production", id: "card_9" } }];
  assert.deepEqual(overlayTargets(overlay), [
    { index: 1, kind: "pickup", id: "pick_1" },
    { index: 2, kind: "production", id: "card_9" },
  ]);
  assert.equal(targetKey({ kind: "pickup", id: "pick_1" }), "pickup:pick_1");
});

test("a link the record did not keep is reported as lost", () => {
  const incoming = [PEN, { ...BOX, target: linkTarget }];
  assert.equal(lostTargets(incoming, incoming).length, 0);
  const stripped = normalizeOverlay(incoming).map((mark) => {
    const copy = { ...mark };
    delete copy.target;
    return copy;
  });
  assert.equal(lostTargets(incoming, stripped).length, 1);
});

// ---- Who a link may point at --------------------------------------------

test("a card of another job or another room is refused", () => {
  const photo = { projectId: "proj_1", roomName: "Laundry" };
  const card = { project_id: "proj_1", room_name: "Laundry", stage: "cut" };
  assert.equal(linkAccessProblem({ kind: "production", record: card, ...photo }), null);
  assert.match(
    linkAccessProblem({ kind: "production", record: { ...card, project_id: "proj_2" }, ...photo }),
    /different job/
  );
  assert.match(
    linkAccessProblem({ kind: "production", record: { ...card, room_name: "Kitchen" }, ...photo }),
    /different room/
  );
  assert.match(linkAccessProblem({ kind: "pickup", record: null, ...photo }), /no longer exists/);
  assert.match(
    linkAccessProblem({ kind: "production", record: { ...card, is_merged: true }, ...photo }),
    /can't be linked/
  );
});

// ---- Geometry ------------------------------------------------------------

test("a tap is a pin and a drag is an area", () => {
  const pin = linkMark({ points: [{ x: 0.4, y: 0.4 }, { x: 0.4001, y: 0.4002 }], target: linkTarget });
  assert.equal(isPinMark(pin), true);
  assert.deepEqual(pinPoint(pin), { x: 0.4, y: 0.4 });
  assert.deepEqual(markRegion(pin), { x: 0.4, y: 0.4, w: 0, h: 0 });

  const area = linkMark({ points: [{ x: 0.6, y: 0.7 }, { x: 0.2, y: 0.3 }], target: linkTarget });
  assert.equal(isPinMark(area), false);
  const region = markRegion(area);
  assert.deepEqual({ x: region.x, y: region.y }, { x: 0.2, y: 0.3 });
  assert.ok(Math.abs(region.w - 0.4) < 1e-9 && Math.abs(region.h - 0.4) < 1e-9);
});

test("geometry is clamped into the photo and stored rounded", () => {
  const mark = linkMark({ points: [{ x: -3, y: 4 }, { x: 0.123456, y: 0.5 }], target: linkTarget });
  assert.deepEqual(mark.points, [{ x: 0, y: 1 }, { x: 0.1235, y: 0.5 }]);
});

test("adding and removing a hotspot leaves the other markup alone", () => {
  const mark = linkMark({ points: [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.6 }], target: linkTarget });
  const next = withLinkMark([PEN, BOX], mark);
  assert.equal(next.length, 3);
  assert.deepEqual(next[0], PEN);
  assert.deepEqual(withoutMark(next, 2), [PEN, BOX]);
});

// ---- The two ordered writes, against a mocked handler -------------------

function mockInvoke(handlers) {
  const calls = [];
  const invoke = async (name, payload) => {
    calls.push({ name, ...payload });
    const handler = handlers[payload.action];
    if (!handler) throw new Error(`unexpected action ${payload.action}`);
    return { data: await handler(payload) };
  };
  return { invoke, calls };
}

const FORM = { title: "Door front", type: "missing", priority: "high", notes: "Off by 1/8" };
const POINTS = [{ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.45 }];

test("create then link writes the pickup id onto the marked area", async () => {
  const { invoke, calls } = mockInvoke({
    create_pickup_from_photo: () => ({ pickup: { id: "pick_1", title: "Door front" } }),
    save_photo_overlay: (payload) => ({ overlay: payload.overlay, rev: payload.rev + 1 }),
  });

  const result = await createPickupForMark({
    invoke,
    photoId: "photo_1",
    overlay: [PEN],
    rev: 4,
    points: POINTS,
    form: FORM,
  });

  assert.equal(result.error, undefined);
  assert.equal(result.pickup.id, "pick_1");
  assert.equal(result.rev, 5);
  assert.equal(result.overlay.length, 2);
  assert.deepEqual(result.overlay[1].target, { kind: "pickup", id: "pick_1" });
  // The pen mark that was already there is still first and unchanged.
  assert.deepEqual(result.overlay[0], PEN);
  assert.deepEqual(calls.map((c) => c.action), ["create_pickup_from_photo", "save_photo_overlay"]);
});

test("a refused create writes no markup at all", async () => {
  const { invoke, calls } = mockInvoke({
    create_pickup_from_photo: () => {
      const error = new Error("Request failed");
      error.response = { status: 403, data: { error: "Shop staff access is required." } };
      throw error;
    },
  });

  const result = await createPickupForMark({
    invoke,
    photoId: "photo_1",
    overlay: [PEN],
    rev: 4,
    points: POINTS,
    form: FORM,
  });

  assert.equal(result.pickup, null);
  assert.match(result.error, /Shop staff access/);
  assert.deepEqual(calls.map((c) => c.action), ["create_pickup_from_photo"]);
});

test("a failed link keeps the created card and never creates a second one", async () => {
  let creates = 0;
  let saves = 0;
  const { invoke, calls } = mockInvoke({
    create_pickup_from_photo: () => {
      creates += 1;
      return { pickup: { id: "pick_7", title: "Door front" } };
    },
    photo_overlay: () => ({ overlay: [PEN], rev: 5 }),
    save_photo_overlay: (payload) => {
      saves += 1;
      if (saves === 1) {
        const error = new Error("Request failed");
        error.response = { status: 409, data: { error: "Someone else saved markup on this photo." } };
        throw error;
      }
      return { overlay: payload.overlay, rev: payload.rev + 1 };
    },
  });

  const first = await createPickupForMark({
    invoke,
    photoId: "photo_1",
    overlay: [PEN],
    rev: 4,
    points: POINTS,
    form: FORM,
  });
  assert.equal(first.pickup.id, "pick_7");
  assert.equal(first.needsLink, true);
  assert.match(first.error, /Someone else saved markup/);
  assert.equal(creates, 1);

  const retried = await retryPickupLink({
    invoke,
    photoId: "photo_1",
    overlay: [PEN],
    rev: 5,
    points: POINTS,
    pickupId: first.pickup.id,
  });

  assert.equal(retried.rev, 6);
  assert.deepEqual(retried.overlay[1].target, { kind: "pickup", id: "pick_7" });
  // Retry repeats only the link: one create for the whole flow.
  assert.equal(creates, 1);
  assert.equal(saves, 2);
  assert.deepEqual(calls.map((c) => c.action), [
    "create_pickup_from_photo",
    "save_photo_overlay",
    "photo_overlay",
    "save_photo_overlay",
  ]);
});

test("a storage that cannot keep the link is reported, not claimed", async () => {
  const { invoke } = mockInvoke({
    create_pickup_from_photo: () => ({ pickup: { id: "pick_2", title: "Door front" } }),
    save_photo_overlay: () => {
      const error = new Error("Request failed");
      error.response = {
        status: 409,
        data: { error: "This photo's saved markup could not keep the card link.", storage: "unsupported" },
      };
      throw error;
    },
  });

  const result = await createPickupForMark({
    invoke,
    photoId: "photo_1",
    overlay: [],
    rev: 0,
    points: POINTS,
    form: FORM,
  });

  assert.equal(result.pickup.id, "pick_2");
  assert.equal(result.needsLink, true);
  assert.match(result.error, /could not keep the card link/);
});

test("linking an existing production card never creates anything", async () => {
  const { invoke, calls } = mockInvoke({
    save_photo_overlay: (payload) => ({ overlay: payload.overlay, rev: payload.rev + 1 }),
  });

  const saved = await linkProductionCard({
    invoke,
    photoId: "photo_1",
    overlay: [PEN],
    rev: 2,
    points: POINTS,
    cardId: "card_9",
  });

  assert.deepEqual(saved.overlay[1].target, { kind: "production", id: "card_9" });
  assert.deepEqual(calls.map((c) => c.action), ["save_photo_overlay"]);
});

test("a card from another room is refused before any markup is written", async () => {
  const { invoke, calls } = mockInvoke({
    save_photo_overlay: () => {
      const error = new Error("Request failed");
      error.response = { status: 400, data: { error: "That card belongs to a different room." } };
      throw error;
    },
  });

  await assert.rejects(
    linkProductionCard({
      invoke,
      photoId: "photo_1",
      overlay: [PEN],
      rev: 2,
      points: POINTS,
      cardId: "card_9",
    }),
    /different room/
  );
  assert.equal(calls.length, 1);
});

test("unlinking removes one hotspot and nothing else", async () => {
  const { invoke } = mockInvoke({
    save_photo_overlay: (payload) => ({ overlay: payload.overlay, rev: payload.rev + 1 }),
  });
  const overlay = [PEN, { ...BOX, target: linkTarget }];

  const saved = await unlinkMark({
    invoke,
    photoId: "photo_1",
    overlay,
    rev: 3,
    index: 1,
  });

  assert.equal(saved.overlay.length, 1);
  assert.deepEqual(saved.overlay[0], PEN);
  assert.equal(saved.rev, 4);
});