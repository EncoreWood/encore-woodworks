// Marked Spot panel: placement, clamping and the card shown inside it.
//
//   node --test tests/markedSpotPanel.test.js
//
// The geometry checks call the same pure module the panel uses. The source checks
// assert the parts a browser would otherwise be needed for: the panel is not a
// modal with a backdrop, the photo behind it stays interactive, the header drags
// with pointer capture, Escape closes the top interaction only, and a production
// spot renders the real Shop Production card component instead of a copy.
// No app, no database, no writes.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PANEL_MARGIN,
  clampPanelPosition,
  initialPanelPosition,
  panelSideForSpot,
  snapPanelPosition,
  spotCenter,
} from "../src/lib/markedSpotPanel.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const W = "src/components/production/room-workspace";
const panel = read(`${W}/OnsiteSpotDialog.jsx`);
const panelHook = read(`${W}/useMarkedSpotPanel.js`);
const viewer = read(`${W}/OnsiteImageViewer.jsx`);
const spotCard = read("src/components/production/spot/SpotProductionCard.jsx");

const viewport = { viewportWidth: 1024, viewportHeight: 768 };
const panelSize = { width: 400, height: 600 };

// ---- Geometry ------------------------------------------------------------

test("the panel is always clamped inside the viewport", () => {
  const far = clampPanelPosition({ x: 5000, y: 5000, ...panelSize, ...viewport });
  assert.equal(far.x, 1024 - 400 - PANEL_MARGIN);
  assert.equal(far.y, 768 - 600 - PANEL_MARGIN);

  const negative = clampPanelPosition({ x: -300, y: -300, ...panelSize, ...viewport });
  assert.equal(negative.x, PANEL_MARGIN);
  assert.equal(negative.y, PANEL_MARGIN);
});

test("a panel larger than the viewport still keeps its top-left corner visible", () => {
  const out = clampPanelPosition({
    x: 40,
    y: 40,
    width: 900,
    height: 700,
    viewportWidth: 400,
    viewportHeight: 500,
  });
  assert.equal(out.x, PANEL_MARGIN);
  assert.equal(out.y, PANEL_MARGIN);
});

test("the saved spot key is read back as its centre", () => {
  assert.deepEqual(spotCenter("b:0,0,0.5,1"), { x: 0.25, y: 0.5 });
  assert.equal(spotCenter("pen:0,0"), null);
  assert.equal(spotCenter(""), null);
});

test("the panel opens on the edge opposite the spot", () => {
  assert.equal(panelSideForSpot("b:0,0,0.4,0.4"), "right");
  assert.equal(panelSideForSpot("b:0.6,0.6,1,1"), "left");
  // No usable geometry falls back to the right edge rather than covering the photo centre.
  assert.equal(panelSideForSpot(null), "right");
});

test("desktop opens at the side, phones open full width against the bottom", () => {
  const desktop = initialPanelPosition({ side: "right", ...panelSize, ...viewport });
  assert.equal(desktop.x, 1024 - 400 - PANEL_MARGIN);
  assert.equal(desktop.y, PANEL_MARGIN * 3);

  const phone = initialPanelPosition({
    side: "right",
    width: 344,
    height: 500,
    viewportWidth: 360,
    viewportHeight: 780,
  });
  assert.equal(phone.x, PANEL_MARGIN);
  assert.equal(phone.y, 780 - 500 - PANEL_MARGIN);
});

test("snapping moves the panel to a named edge and stays clamped", () => {
  assert.equal(snapPanelPosition({ edge: "left", ...panelSize, ...viewport }).x, PANEL_MARGIN);
  assert.equal(snapPanelPosition({ edge: "right", ...panelSize, ...viewport }).x, 1024 - 400 - PANEL_MARGIN);
  assert.equal(snapPanelPosition({ edge: "top", ...panelSize, ...viewport }).y, PANEL_MARGIN);
  assert.equal(snapPanelPosition({ edge: "bottom", ...panelSize, ...viewport }).y, 768 - 600 - PANEL_MARGIN);
});

// ---- The panel is not a modal -------------------------------------------

test("the panel has no backdrop and leaves the photo interactive", () => {
  assert.match(panel, /pointer-events-none fixed inset-0/);
  assert.match(panel, /pointer-events-auto/);
  assert.doesNotMatch(panel, /bg-slate-950\/80/);
  // No full-screen click target: the only close click is the header's button.
  assert.doesNotMatch(panel, /inset-0[^"]*"\s+onClick/);
  // The photo no longer closes while a spot is open.
  assert.match(viewer, /onClick=\{annotating \|\| spotView \? undefined : onClose\}/);
});

test("the header drags with pointer capture and ignores its own controls", () => {
  assert.match(panelHook, /setPointerCapture/);
  assert.match(panelHook, /releasePointerCapture/);
  assert.match(panelHook, /pointermove/);
  assert.match(panelHook, /pointerup/);
  assert.match(panelHook, /closest\?\.\("button, a, input, textarea, select, \[data-no-drag\]"\)/);
  // Moving the panel never touches the saved markup.
  assert.doesNotMatch(panelHook, /overlay|annotation|spot_id/);
});

test("the panel is movable from the keyboard and by explicit commands", () => {
  assert.match(panelHook, /ArrowLeft/);
  assert.match(panelHook, /Home/);
  assert.match(panel, /role="button"/);
  assert.match(panel, /aria-label="Move the marked spot panel/);
  assert.match(panel, /aria-label="Reset the panel position"/);
  assert.match(panel, /aria-label="Move the panel to the other side"/);
  assert.match(panel, /snapTo\("top"\)/);
  assert.match(panel, /snapTo\("bottom"\)/);
});

test("the body scrolls inside the viewport and the title and close stay visible", () => {
  assert.match(panel, /maxHeight: "min\(78vh, 760px\)"/);
  assert.match(panel, /overflow-y-auto overscroll-contain/);
  assert.match(panel, /flex-shrink-0/);
  assert.match(panel, /aria-label="Close"/);
  assert.match(panel, />Marked spot</);
});

test("Escape closes the panel only while no card dialog is open above it", () => {
  assert.match(panel, /querySelector\('\[role="dialog"\]\[data-state="open"\]'\)/);
  assert.match(panel, /event\.stopPropagation\(\)/);
  assert.match(viewer, /if \(spotView \|\| openLink \|\| showCards \|\| openCardId\) return;/);
});

test("focus returns to the hotspot that opened the panel", () => {
  assert.match(viewer, /hotspotOpenerRef\.current = document\.activeElement/);
  assert.match(viewer, /hotspotOpenerRef\.current\?\.focus\?\.\(\)/);
  assert.match(viewer, /onClose=\{closeSpotPanel\}/);
});

// ---- The card inside the spot -------------------------------------------

test("a production spot shows the real Shop Production card, not a replica", () => {
  assert.match(panel, /import SpotProductionCard from "@\/components\/production\/spot\/SpotProductionCard"/);
  assert.match(panel, /<SpotProductionCard key=\{link\.id\} cardId=\{link\.id\}/);
  assert.match(spotCard, /import SafeProductionCard from "@\/components\/production\/SafeProductionCard"/);
  // The same shared action modules and dialogs the board uses.
  assert.match(spotCard, /persistProductionMove, \{ productionMovePatch \}/);
  assert.match(spotCard, /QuickReportMissingDialog/);
  assert.match(spotCard, /MissingItemCardViewerDialog/);
  assert.match(spotCard, /ProductionItemForm/);
  // Read through the normal authorized entity path, by the same card id.
  assert.match(spotCard, /base44\.entities\.ProductionItem\.get\(cardId\)/);
  // Nothing is written when the panel opens.
  assert.doesNotMatch(spotCard, /useEffect\([^)]*base44\.entities[^)]*\.(create|update|delete)/);
});

test("the spot's own notes and tasks are still mounted", () => {
  assert.match(panel, /<OnsitePhotoNotesTasksPanel/);
  assert.match(panel, /spotKey=\{spotKey\}/);
});

test("an unavailable card shows a plain state with no actions", () => {
  assert.match(spotCard, /if \(!exists\)/);
  assert.match(spotCard, /no longer available/);
  assert.match(spotCard, /if \(cardQuery\.isError \|\| !card\)/);
  // The unavailable states return before the card and its dialogs are mounted.
  const unavailable = spotCard.slice(spotCard.indexOf("if (!exists)"), spotCard.indexOf("return (\n    <div className=\"space-y-2\">"));
  assert.doesNotMatch(unavailable, /QuickReportMissingDialog|onDelete/);
});