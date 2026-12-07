import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWANCE_FIELDS,
  DEFAULT_ALLOWANCES,
  MIN_VERTICAL_ALLOWANCE_IN,
  MOZAIK_EXAMPLE,
  SLIDE_LENGTH_PRESETS,
  boxHeightGap,
  boxHeightRule,
  computeDrawerBox,
  drawerSignature,
  emptyDrawer,
  nextBoxHeight,
  rowDimensionText,
  suggestBoxHeight,
} from "@/lib/drawerBox/drawerBoxMath";
import { formatInches } from "@/lib/sheetOptimizer/dimensions";

// Synthetic only: no entity reads, no uploads, no writes.

const allowances = (over = {}) => ({ ...DEFAULT_ALLOWANCES, ...over });

const drawer = (over = {}) => ({
  ...emptyDrawer(),
  openingWidth: "29 13/16",
  slideLength: "21",
  boxHeight: 4,
  qty: "2",
  ...over,
});

const rowsByKey = (result) =>
  Object.fromEntries(result.rows.map((r) => [r.key, r]));

const shape = (r) => `${r.qty} @ ${rowDimensionText(r)}`;

const messages = (result) => result.errors.map((e) => e.message).join(" | ");

test("Mozaik fixture: 4 in box, qty 2, 29 13/16 opening, 21 slide", () => {
  const result = computeDrawerBox(drawer({ boxHeight: 4, qty: "2" }), allowances());
  assert.equal(result.ok, true, messages(result));

  const rows = rowsByKey(result);
  assert.equal(shape(rows.side), "4 @ Height 4 × Depth 21");
  assert.equal(shape(rows.subfront), "2 @ Height 4 × Length 28 3/16");
  assert.equal(shape(rows.back), "2 @ Height 3 1/4 × Length 28 3/16");
  assert.equal(shape(rows.bottom), "2 @ Length 28 5/8 × Depth 20 5/8");

  assert.equal(formatInches(result.values.outsideWidth), "29 7/16");
  assert.equal(formatInches(result.values.subfrontLength), "28 3/16");
  assert.equal(formatInches(result.values.bottomDepth), "20 5/8");
  assert.equal(rows.side.thickness, 0.625);
  assert.equal(rows.bottom.thickness, 0.25);
});

test("Mozaik fixture: 8 in box, qty 4, same opening and slide", () => {
  const result = computeDrawerBox(drawer({ boxHeight: 8, qty: "4" }), allowances());
  assert.equal(result.ok, true, messages(result));

  const rows = rowsByKey(result);
  assert.equal(shape(rows.side), "8 @ Height 8 × Depth 21");
  assert.equal(shape(rows.subfront), "4 @ Height 8 × Length 28 3/16");
  assert.equal(shape(rows.back), "4 @ Height 7 1/4 × Length 28 3/16");
  assert.equal(shape(rows.bottom), "4 @ Length 28 5/8 × Depth 20 5/8");
});

test("never exports a decorative drawer front row", () => {
  const result = computeDrawerBox(drawer(), allowances());
  assert.equal(result.ok, true);
  assert.deepEqual(result.rows.map((r) => r.part), ["Side", "Subfront", "Back", "Bottom"]);
  assert.ok(!result.rows.some((r) => /drawer front|^front$/i.test(r.part)), "no decorative drawer front row");
});

test("slide length is a fixed dropdown (21, 18, 15, 12) and drives the depth parts", () => {
  assert.deepEqual(SLIDE_LENGTH_PRESETS, [21, 18, 15, 12]);

  for (const [length, bottomDepth] of [
    [18, "17 5/8"],
    [15, "14 5/8"],
    [12, "11 5/8"],
  ]) {
    const result = computeDrawerBox(drawer({ slideLength: String(length) }), allowances());
    assert.equal(result.ok, true, messages(result));
    const rows = rowsByKey(result);
    assert.equal(result.values.boxDepth, length);
    assert.equal(shape(rows.side), `4 @ Height 4 × Depth ${length}`);
    assert.equal(shape(rows.bottom), `2 @ Length 28 5/8 × Depth ${bottomDepth}`);
    assert.equal(shape(rows.subfront), "2 @ Height 4 × Length 28 3/16");
    assert.equal(rows.bottom.dims[1].value, length - 0.375);
  }

  for (const unsupported of ["24", "20", "21.5", "10"]) {
    const result = computeDrawerBox(drawer({ slideLength: unsupported }), allowances());
    assert.equal(result.ok, false, `${unsupported} in must be rejected`);
    assert.match(messages(result), /must be one of 21, 18, 15, 12/);
  }
});

test("edits: decimal input matches the fraction, and shop allowances recompute", () => {
  const asFraction = computeDrawerBox(drawer(), allowances());
  const asDecimal = computeDrawerBox(drawer({ openingWidth: "29.8125" }), allowances());
  assert.equal(asDecimal.ok, true, messages(asDecimal));
  assert.equal(asDecimal.values.outsideWidth, asFraction.values.outsideWidth);
  assert.equal(rowDimensionText(rowsByKey(asDecimal).bottom), rowDimensionText(rowsByKey(asFraction).bottom));

  const edited = computeDrawerBox(
    drawer(),
    allowances({ runnerDeduction: "1/2", bottomExtension: "1/2", backDrop: "1" })
  );
  assert.equal(edited.ok, true, messages(edited));
  assert.equal(formatInches(edited.values.outsideWidth), "29 5/16");
  assert.equal(formatInches(edited.values.subfrontLength), "28 1/16");
  assert.equal(formatInches(edited.values.backHeight), "3");
  assert.equal(formatInches(edited.values.bottomLength), "28 9/16");
});

test("editing any input changes the signature (so export confirmation resets)", () => {
  const base = drawerSignature([drawer()], allowances());
  assert.equal(drawerSignature([drawer()], allowances()), base, "unchanged input keeps the signature");
  assert.notEqual(drawerSignature([drawer({ openingWidth: "30" })], allowances()), base);
  assert.notEqual(drawerSignature([drawer({ qty: "3" })], allowances()), base);
  assert.notEqual(drawerSignature([drawer({ boxHeight: 6 })], allowances()), base);
  assert.notEqual(drawerSignature([drawer({ slideLength: "18" })], allowances()), base);
  assert.notEqual(drawerSignature([drawer({ openingHeight: "6" })], allowances()), base);
  assert.notEqual(drawerSignature([drawer({ reference: "Kitchen" })], allowances()), base);
  assert.notEqual(drawerSignature([drawer()], allowances({ runnerDeduction: "1/2" })), base);
  assert.equal(ALLOWANCE_FIELDS.length, 6);
});

test("invalid dimensions are rejected with actionable text", () => {
  const blankWidth = computeDrawerBox(drawer({ openingWidth: "" }), allowances());
  assert.equal(blankWidth.ok, false);
  assert.match(messages(blankWidth), /Clear opening width is required/);

  const junk = computeDrawerBox(drawer({ openingWidth: "29 13/16 in wide" }), allowances());
  assert.equal(junk.ok, false);
  assert.match(messages(junk), /Clear opening width/);

  const zeroWidth = computeDrawerBox(drawer({ openingWidth: "0" }), allowances());
  assert.equal(zeroWidth.ok, false);
  assert.match(messages(zeroWidth), /greater than zero/i);

  const tooNarrow = computeDrawerBox(drawer({ openingWidth: "1/2" }), allowances());
  assert.equal(tooNarrow.ok, false);
  assert.match(messages(tooNarrow), /Outside box width comes out|Subfront and back length comes out/);

  const noHeight = computeDrawerBox(drawer({ boxHeight: "" }), allowances());
  assert.equal(noHeight.ok, false);
  assert.match(messages(noHeight), /Choose a box height/);

  const badHeight = computeDrawerBox(drawer({ boxHeight: 5 }), allowances());
  assert.equal(badHeight.ok, false);
  assert.match(messages(badHeight), /Choose a box height/);

  const noSlide = computeDrawerBox(drawer({ slideLength: "" }), allowances());
  assert.equal(noSlide.ok, false);
  assert.match(messages(noSlide), /Slide length is required/, "the length is never assumed");

  const zeroQty = computeDrawerBox(drawer({ qty: "0" }), allowances());
  assert.equal(zeroQty.ok, false);
  assert.match(messages(zeroQty), /at least 1/);

  const fractionQty = computeDrawerBox(drawer({ qty: "2.5" }), allowances());
  assert.equal(fractionQty.ok, false);
  assert.match(messages(fractionQty), /whole number/);

  const noQty = computeDrawerBox(drawer({ qty: "" }), allowances());
  assert.equal(noQty.ok, false);
  assert.match(messages(noQty), /Quantity is required/);
});

test("inputs finer than 1/16 are rejected instead of rounded", () => {
  const tooPrecise = computeDrawerBox(drawer({ openingWidth: "29.81" }), allowances());
  assert.equal(tooPrecise.ok, false);
  assert.match(messages(tooPrecise), /finer than 1\/16/);
  assert.match(messages(tooPrecise), /never rounds/);

  // a 1/16-exact decimal is accepted and stays exact
  const exact = computeDrawerBox(drawer({ openingWidth: "29.8125" }), allowances());
  assert.equal(exact.ok, true, messages(exact));
});

test("height clearance uses the exact 21 mm Salice allowance", () => {
  assert.ok(Math.abs(MIN_VERTICAL_ALLOWANCE_IN - 0.8267716535) < 1e-9);

  // 4 in box: 4 13/16 (4.8125) is NOT enough — 21 mm (0.8268) is more than 13/16
  const short = computeDrawerBox(drawer({ boxHeight: 4, openingHeight: "4 13/16" }), allowances());
  assert.equal(short.ok, false);
  assert.match(messages(short), /too short for a 4 in box/);
  assert.match(messages(short), /21 mm/);

  const justEnough = computeDrawerBox(drawer({ boxHeight: 4, openingHeight: "4 7/8" }), allowances());
  assert.equal(justEnough.ok, true, messages(justEnough));

  const eightShort = computeDrawerBox(drawer({ boxHeight: 8, openingHeight: "8 1/2" }), allowances());
  assert.equal(eightShort.ok, false);
  assert.match(messages(eightShort), /too short for a 8 in box/);

  const eightOk = computeDrawerBox(drawer({ boxHeight: 8, openingHeight: "8 7/8" }), allowances());
  assert.equal(eightOk.ok, true, messages(eightOk));

  // the shop height rule lives in the UI: computeDrawerBox never changes the chosen height
  const tall = computeDrawerBox(drawer({ boxHeight: 4, openingHeight: "12" }), allowances());
  assert.equal(tall.ok, true);
  assert.equal(tall.values.boxHeight, 4);

  // an unreadable height is still rejected
  const junkHeight = computeDrawerBox(drawer({ openingHeight: "tall" }), allowances());
  assert.equal(junkHeight.ok, false);
  assert.match(messages(junkHeight), /Clear opening height/);
});

test("shop height rule: exact endpoints, no float rounding", () => {
  assert.equal(suggestBoxHeight(6.5), 4, "6 1/2 -> 4");
  assert.equal(suggestBoxHeight(6.5625), null, "6 9/16 is past the 4 in rule");
  assert.equal(suggestBoxHeight(7), 6, "7 -> 6");
  assert.equal(suggestBoxHeight(8.9375), 6, "8 15/16 -> 6");
  assert.equal(suggestBoxHeight(9), 8, "9 -> 8");
  assert.equal(suggestBoxHeight(10.9375), 8, "10 15/16 -> 8");
  assert.equal(suggestBoxHeight(11), null, "11 and up has no rule");
  assert.equal(suggestBoxHeight(6), 4, "Mozaik 6 in opening");
  assert.equal(suggestBoxHeight(10.25), 8, "Mozaik 10 1/4 opening");

  // the same answers straight from typed text
  for (const [text, expected] of [
    ["6 1/2", 4],
    ["6 9/16", null],
    ["7", 6],
    ["8 15/16", 6],
    ["9", 8],
    ["10 15/16", 8],
    ["11", null],
    ["6", 4],
    ["10 1/4", 8],
  ]) {
    assert.equal(boxHeightRule(text).boxHeight, expected, `${text} in`);
  }

  assert.equal(boxHeightRule("").state, "empty");
  assert.equal(boxHeightRule("tall").state, "invalid");
  assert.equal(boxHeightRule("6 9/16").state, "gap");
  assert.equal(boxHeightRule("11").state, "gap");
  assert.equal(boxHeightRule("8 15/16").state, "suggested");

  assert.deepEqual(boxHeightGap(6.5625), { from: "6 1/2", to: "7" });
  assert.deepEqual(boxHeightGap(11), { from: "11", to: null });
  assert.equal(boxHeightGap(6.5), null);
  assert.equal(boxHeightGap(9), null);
});

test("auto selection, manual override, and reset on a new opening height", () => {
  const base = emptyDrawer("t");
  const at = (d, raw) => ({ ...d, openingHeight: raw, ...nextBoxHeight(d, raw) });

  const six = at(base, "6");
  assert.deepEqual([six.boxHeight, six.boxHeightSource], [4, "auto"]);

  const manual = { ...six, boxHeight: 10, boxHeightSource: "manual" };
  assert.deepEqual([manual.boxHeight, manual.boxHeightSource], [10, "manual"]);

  const reset = at(manual, "9");
  assert.deepEqual([reset.boxHeight, reset.boxHeightSource], [8, "auto"], "a new opening height resets the override");

  assert.deepEqual(nextBoxHeight(reset, "6 9/16"), { boxHeight: "", boxHeightSource: null });
  assert.deepEqual(nextBoxHeight(reset, "11"), { boxHeight: "", boxHeightSource: null });
  assert.deepEqual(nextBoxHeight(reset, "6 1/2"), { boxHeight: 4, boxHeightSource: "auto" });
  assert.deepEqual(nextBoxHeight(reset, "7"), { boxHeight: 6, boxHeightSource: "auto" });
  assert.deepEqual(nextBoxHeight(reset, "8 15/16"), { boxHeight: 6, boxHeightSource: "auto" });
  assert.deepEqual(nextBoxHeight(reset, "10 15/16"), { boxHeight: 8, boxHeightSource: "auto" });

  // clearing the height keeps the choice but stops calling it automatic
  assert.deepEqual(nextBoxHeight(reset, ""), { boxHeight: 8, boxHeightSource: "manual" });
  const manualNoHeight = { ...base, boxHeight: 6, boxHeightSource: "manual" };
  assert.deepEqual(nextBoxHeight(manualNoHeight, ""), { boxHeight: 6, boxHeightSource: "manual" });
  assert.deepEqual(nextBoxHeight(base, ""), { boxHeight: "", boxHeightSource: null });

  // unreadable text leaves the selection alone
  assert.deepEqual(nextBoxHeight(reset, "tall"), { boxHeight: 8, boxHeightSource: "auto" });

  // a manual choice with no opening height at all still exports
  const free = computeDrawerBox(drawer({ boxHeight: 10, boxHeightSource: "manual" }), allowances());
  assert.equal(free.ok, true, messages(free));
  assert.equal(free.values.boxHeight, 10);
});

test("the height rule never overrides the 21 mm fit check", () => {
  const tiny = { ...emptyDrawer("tiny"), openingWidth: "29 13/16", slideLength: "21", qty: "1", openingHeight: "4 1/2" };
  const auto = { ...tiny, ...nextBoxHeight(tiny, tiny.openingHeight) };
  assert.equal(auto.boxHeight, 4, "the rule still picks 4 in");

  const result = computeDrawerBox(auto, allowances());
  assert.equal(result.ok, false);
  assert.match(messages(result), /too short for a 4 in box/);
  assert.match(messages(result), /21 mm/);
});

test("a range with no rule asks for a box height instead of reusing one", () => {
  const gap = computeDrawerBox(drawer({ boxHeight: "", openingHeight: "6 9/16" }), allowances());
  assert.equal(gap.ok, false);
  assert.match(messages(gap), /Choose a box height/);
  assert.match(messages(gap), /between 6 1\/2 and 7 in/);

  const tall = computeDrawerBox(drawer({ boxHeight: "", openingHeight: "11" }), allowances());
  assert.equal(tall.ok, false);
  assert.match(messages(tall), /at 11 in and up/);

  const picked6 = computeDrawerBox(drawer({ boxHeight: 6, openingHeight: "6 9/16" }), allowances());
  assert.equal(picked6.ok, false, "a 6 in box plus 21 mm does not fit a 6 9/16 opening");
  assert.match(messages(picked6), /too short for a 6 in box/);

  const picked4 = computeDrawerBox(drawer({ boxHeight: 4, openingHeight: "6 9/16" }), allowances());
  assert.equal(picked4.ok, true, messages(picked4));
});

test("Mozaik examples carry their opening heights and the rule reproduces them", () => {
  assert.deepEqual(MOZAIK_EXAMPLE.map((d) => d.openingHeight), ["6", "10 1/4"]);
  assert.deepEqual(MOZAIK_EXAMPLE.map((d) => d.boxHeight), [4, 8]);

  for (const example of MOZAIK_EXAMPLE) {
    assert.equal(nextBoxHeight(example, example.openingHeight).boxHeight, example.boxHeight);
    const result = computeDrawerBox(example, allowances());
    assert.equal(result.ok, true, messages(result));
  }

  assert.deepEqual(SLIDE_LENGTH_PRESETS, [21, 18, 15, 12]);
});