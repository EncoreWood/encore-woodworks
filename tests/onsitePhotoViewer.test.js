// Full-size onsite photo viewer + notes/tasks placement (Room Info → Onsite Images).
//
//   node --test tests/onsitePhotoViewer.test.js
//
// Layout fixture tests: the pane classes come from the one module the viewer and
// the panel both read, so what is asserted here is what renders — phone stacked,
// tablet/desktop side by side, photo uncropped, panel scrolling on its own. The
// remaining checks read the components' source: one mounted panel, one fetch per
// photo, and no write when the panel opens. No app, no database, no writes.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../src/components/production/room-workspace/onsiteViewerLayout.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const W = "src/components/production/room-workspace";
const viewer = read(`${W}/OnsiteImageViewer.jsx`);
const panel = read(`${W}/OnsitePhotoNotesTasksPanel.jsx`);
const notes = read(`${W}/OnsitePhotoNotesSection.jsx`);
const tasks = read(`${W}/OnsitePhotoTasksSection.jsx`);
const gallery = read(`${W}/RoomOnsiteImages.jsx`);
const blobHook = read(`${W}/useOnsitePhotoBlob.js`);
const notesHook = read(`${W}/useOnsitePhotoNotesTasks.js`);
const pickup = read("src/components/pickup/RoomPickupMissingPanel.jsx");

// ---- The photo ----------------------------------------------------------

test("the whole photo is shown, never cropped", () => {
  assert.match(L.PHOTO_IMG, /object-contain/);
  assert.doesNotMatch(L.PHOTO_IMG, /object-cover/);
  assert.match(L.PHOTO_IMG, /max-h-full/);
  assert.match(L.PHOTO_IMG, /max-w-full/);
  assert.ok(viewer.includes("className={PHOTO_IMG}"), "the viewer image uses it");
});

// ---- Where the panel sits ----------------------------------------------

test("tablet and desktop: photo left, notes in their own column to the right", () => {
  // stacked by default, side by side from md (768px) up
  assert.match(L.VIEWER_BODY, /flex-col/);
  assert.match(L.VIEWER_BODY, /md:flex-row/);

  assert.match(L.PHOTO_PANE, /flex-1/);
  assert.match(L.PHOTO_PANE, /min-w-0/);
  assert.match(L.NOTES_PANE, /md:w-\[340px\]/);
  assert.match(L.NOTES_PANE, /lg:w-\[380px\]/);
  assert.match(L.NOTES_PANE, /md:border-l/);
  assert.match(L.NOTES_PANE, /md:max-h-none/);

  // the two panes are siblings inside the body, so neither can sit over the other
  assert.ok(viewer.includes("className={VIEWER_BODY}"));
  assert.ok(viewer.includes("className={PHOTO_PANE}"));
  assert.ok(viewer.includes("className={NOTES_PANE}"));
});

test("the notes panel is not a second modal over the image", () => {
  assert.ok(!panel.includes("createPortal"), "the panel renders in place");
  assert.doesNotMatch(panel, /fixed inset-0/, "no full-screen overlay");
  assert.equal((viewer.match(/<OnsitePhotoNotesTasksPanel/g) || []).length, 1);
  assert.match(L.NOTES_PANE, /overflow-hidden/);
  assert.match(L.NOTES_PANE, /flex-shrink-0/);
});

test("each pane scrolls on its own", () => {
  assert.match(L.NOTES_SCROLL, /overflow-y-auto/);
  assert.match(L.NOTES_SCROLL, /min-h-0/);
  assert.match(L.NOTES_SCROLL, /flex-1/);
  assert.ok(panel.includes("className={NOTES_SCROLL}"), "the panel body uses it");

  // the photo side is height-bounded, so a tall picture cannot push the layout
  assert.match(L.PHOTO_STAGE, /min-h-0/);
  assert.match(L.PHOTO_STAGE, /flex-1/);
});

// ---- Phone --------------------------------------------------------------

test("narrow widths: panel below the photo, scrolling vertically, nothing sideways", () => {
  // below by default (no breakpoint prefix on the stacking), capped and shrink-proof
  assert.match(L.VIEWER_BODY, /^flex-1 min-h-0 flex flex-col/);
  assert.match(L.NOTES_PANE, /max-h-\[45vh\]/);
  assert.match(L.NOTES_PANE, /flex-shrink-0/);

  // long text wraps instead of widening the column
  assert.match(notes, /break-words/);
  assert.match(tasks, /break-words/);
  assert.match(notes, /w-full rounded-lg/);
  assert.match(tasks, /flex-1 min-w-0/);
  assert.match(panel, /truncate/);
});

test("portrait and landscape use the same width-driven layout, not orientation", () => {
  const all = [viewer, panel, notes, tasks].join("\n") + JSON.stringify(L);
  assert.doesNotMatch(all, /portrait:/);
  assert.doesNotMatch(all, /landscape:/);
  assert.doesNotMatch(all, /orientation:/);
  // the one breakpoint that splits the panes is md
  assert.match(L.VIEWER_BODY, /md:flex-row/);
});

// ---- One panel, one fetch ----------------------------------------------

test("the same mounted panel content is used, and it is fetched once", () => {
  assert.equal((panel.match(/useOnsitePhotoNotesTasks\(/g) || []).length, 1);
  assert.ok(!viewer.includes("useOnsitePhotoNotesTasks"), "the viewer never fetches notes itself");
  assert.ok(viewer.includes("<OnsitePhotoNotesTasksPanel"));

  // one signed link per photo, shared by the big picture and the panel thumbnail
  assert.match(blobHook, /queryKey: \["onsitePhotoBlob", photoId\]/);
  assert.match(notesHook, /queryKey: \["roomOnsitePhotoNotes", photoId\]/);

  // add note, add task and the checkboxes all live in the shared panel
  assert.ok(panel.includes("<OnsitePhotoNotesSection"));
  assert.ok(panel.includes("<OnsitePhotoTasksSection"));
  assert.ok(notes.includes("Add note"));
  assert.ok(tasks.includes("Add task"));
  assert.ok(tasks.includes("onToggle"));
});

test("opening the panel writes nothing", () => {
  assert.equal((panel.match(/base44\.functions\.invoke/g) || []).length, 1, "one write path");
  assert.ok(!panel.includes("useEffect"), "nothing runs on mount in the panel");

  const start = notes.indexOf("useEffect(() => {");
  const end = notes.indexOf("}, [focusRequest]);", start);
  assert.ok(start > -1 && end > start, "the focus effect is found");
  const focusEffect = notes.slice(start, end);
  assert.ok(focusEffect.includes("inputRef.current?.focus()"), "it only focuses");
  assert.doesNotMatch(focusEffect, /onAdd|invoke|run\(/);
});

// ---- The gallery button -------------------------------------------------

test("the gallery Notes & Tasks button opens the same viewer, with the form focused", () => {
  assert.ok(!gallery.includes("OnsitePhotoNotesTasksDialog"), "no second dialog from the gallery");
  assert.ok(gallery.includes("onClick={() => openViewer(img, true)}"), "the button opens it with focus");
  assert.ok(gallery.includes("onClick={() => openViewer(img)}"), "the photo opens it plainly");
  assert.ok(gallery.includes("showNotes"));
  assert.ok(gallery.includes("focusNotes={viewerNotesFocus}"));
  assert.ok(gallery.includes("onChanged={refresh}"));

  // the request travels viewer -> panel -> note field
  assert.ok(viewer.includes("focusRequest={focusRequest}"));
  assert.ok(panel.includes("focusRequest={focusRequest}"));
  assert.ok(notes.includes("[focusRequest]"));
});

// ---- Preserved behaviour ------------------------------------------------

test("close, Escape, actions and counters are all still there", () => {
  assert.ok(viewer.includes('"Escape"'));
  assert.ok(viewer.includes("aria-modal"));
  assert.ok(viewer.includes('aria-label="Close"'));
  assert.ok(viewer.includes("onClick={onClose}"), "the photo still closes the viewer");
  assert.ok(viewer.includes("onDelete"));
  assert.ok(viewer.includes("onLink"));
  assert.ok(viewer.includes("noteTotal"));

  assert.ok(panel.includes("Notes &amp; Tasks"));
  assert.ok(tasks.includes("open / {tasks.length}"));
  assert.ok(notes.includes("No notes on this photo yet."));
  assert.ok(tasks.includes("No tasks on this photo yet."));
});

test("the pickup modal's photo viewer is untouched", () => {
  assert.ok(pickup.includes("<OnsiteImageViewer"));
  assert.ok(pickup.includes("image={viewer}"));
  assert.ok(pickup.includes("onClose={() => setViewer(null)}"));
  // The job and room are handed over only so a marked spot can search that room's
  // own production cards; the viewer itself behaves exactly as before.
  assert.ok(pickup.includes("project={project}"));
  assert.ok(pickup.includes("roomName={roomName}"));
  assert.ok(!pickup.includes("showNotes"), "photo only there, as before");
});