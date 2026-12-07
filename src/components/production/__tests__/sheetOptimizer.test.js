import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, buildPlan } from "@/lib/sheetOptimizer/nest";
import { formatInches, parseInches } from "@/lib/sheetOptimizer/dimensions";
import { buildPdfModel } from "@/lib/sheetOptimizer/pdfLayout";
import { planPdfBytes, planPdfFileName } from "@/lib/sheetOptimizer/pdf";

// Every case is synthetic and local: no entity reads, no uploads, no writes.

let seq = 0;
const row = (over = {}) => {
  seq += 1;
  return {
    id: `r${seq}`,
    name: "Part",
    qty: "1",
    width: "10",
    length: "10",
    ref: "",
    note: "",
    ...over,
  };
};

const settings = (over = {}) => ({ ...DEFAULT_SETTINGS, material: "Maple", ...over });

const make = (rows, over = {}) => buildPlan(settings(over), rows);

function assertSheetInvariants(plan) {
  const { trim, usableWidth, usableLength, kerf } = plan.settings;
  for (const sheet of plan.sheets) {
    const parts = sheet.placements;
    for (const part of parts) {
      assert.ok(part.x >= trim - 1e-9, "part starts left of the usable area");
      assert.ok(part.y >= trim - 1e-9, "part starts above the usable area");
      assert.ok(part.x + part.w <= trim + usableWidth + 1e-9, "part runs past the usable width");
      assert.ok(part.y + part.h <= trim + usableLength + 1e-9, "part runs past the usable length");
      assert.ok(part.w > 0 && part.h > 0);
    }
    for (let i = 0; i < parts.length; i += 1) {
      for (let j = i + 1; j < parts.length; j += 1) {
        const a = parts[i];
        const b = parts[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        assert.ok(!(overlapX > 1e-9 && overlapY > 1e-9), "two parts overlap");
        if (overlapY > 1e-9) {
          const gap = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
          assert.ok(gap >= kerf - 1e-9, `side-by-side kerf gap ${gap} is under ${kerf}`);
        }
        if (overlapX > 1e-9) {
          const gap = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
          assert.ok(gap >= kerf - 1e-9, `stacked kerf gap ${gap} is under ${kerf}`);
        }
      }
    }
  }
}

// ------------------------------------------------------------------ input

test("inches: whole, decimal, fraction and mixed fraction parse exactly", () => {
  assert.equal(parseInches("24").value, 24);
  assert.equal(parseInches("24.5").value, 24.5);
  assert.equal(parseInches(".5").value, 0.5);
  assert.equal(parseInches("1/2").value, 0.5);
  assert.equal(parseInches("24 1/2").value, 24.5);
  assert.equal(parseInches("24-1/2").value, 24.5);
  assert.equal(parseInches('24 1/2"').value, 24.5);
  assert.equal(parseInches(" 20 7/8 ").value, 20.875);
});

test("inches: bad input is rejected, never guessed", () => {
  for (const bad of ["abc", "1/0", "24 1/2 3/4", "-2", "0", "24..5", "1/2/3"]) {
    assert.equal(parseInches(bad).ok, false, `expected ${JSON.stringify(bad)} to fail`);
  }
  assert.equal(parseInches("0", { allowZero: true }).ok, true);
  assert.equal(parseInches("").empty, true);
});

test("inches: display keeps fractions, and never invents one", () => {
  assert.equal(formatInches(24.5), "24 1/2");
  assert.equal(formatInches(20.875), "20 7/8");
  assert.equal(formatInches(0.125), "1/8");
  assert.equal(formatInches(48), "48");
  assert.equal(formatInches(24.3), "24.3");
});

// ---------------------------------------------------------------- nesting

test("exact fit: a part the size of the sheet needs no clearance at the outside edge", () => {
  const result = make([row({ name: "Back panel", width: "48", length: "96" })], { kerf: "1/8" });
  assert.equal(result.ok, true);
  assert.equal(result.plan.sheets.length, 1);
  assert.equal(result.plan.totals.placed, 1);
  assert.equal(result.plan.sheets[0].offcuts.length, 0);
  assert.equal(result.plan.sheets[0].cuts.length, 0);
  assert.equal(result.plan.totals.kerfWasteArea, 0);
  assertSheetInvariants(result.plan);
});

test("insufficient kerf: two 48 × 48 parts fit one sheet only when the kerf is zero", () => {
  const rows = [row({ name: "Shelf", qty: "2", width: "48", length: "48" })];
  const withKerf = make(rows, { kerf: "1/8" });
  assert.equal(withKerf.plan.sheets.length, 2);
  assert.equal(withKerf.plan.totals.placed, 2);
  const noKerf = make(rows, { kerf: "0" });
  assert.equal(noKerf.plan.sheets.length, 1);
  assertSheetInvariants(withKerf.plan);
  assertSheetInvariants(noKerf.plan);
});

test("trim: the usable area shrinks on every edge and oversize stock is refused", () => {
  const exact = make([row({ name: "Panel", width: "47", length: "95" })], { trim: "1/2" });
  assert.equal(exact.plan.settings.usableWidth, 47);
  assert.equal(exact.plan.settings.usableLength, 95);
  assert.equal(exact.plan.sheets.length, 1);
  assert.equal(exact.plan.totals.kerfWasteArea, 0);

  const tooBig = make([row({ name: "Full sheet", width: "48", length: "96" })], { trim: "1/2" });
  assert.equal(tooBig.plan.sheets.length, 0);
  assert.equal(tooBig.plan.unplaced[0].reason, "oversize");
  assert.equal(tooBig.plan.unplaced[0].unplacedQty, 1);
});

test("24 1/2 × 104 does not fit 48 × 96 — rotation does not rescue it", () => {
  const rows = [row({ name: "Island end panel", width: "24 1/2", length: "104", ref: "IP-1" })];
  const locked = make(rows);
  assert.equal(locked.plan.sheets.length, 0);
  assert.equal(locked.plan.unplaced.length, 1);
  assert.equal(locked.plan.unplaced[0].reason, "oversize");
  assert.match(locked.plan.unplaced[0].message, /104/);
  assert.match(locked.plan.unplaced[0].message, /96/);

  const freeGrain = make(rows, { grain: "none" });
  assert.equal(freeGrain.plan.sheets.length, 0);
  assert.equal(freeGrain.plan.unplaced.length, 1);
  assert.match(freeGrain.plan.unplaced[0].message, /either orientation/);
});

test("90 in part is valid on a 96 in sheet with grain locked", () => {
  const result = make([row({ name: "Tall side", width: "20", length: "90" })]);
  assert.equal(result.plan.sheets.length, 1);
  assert.equal(result.plan.totals.placed, 1);
  assert.equal(result.plan.sheets[0].placements[0].rotated, false);
  assertSheetInvariants(result.plan);
});

test("grain lock refuses a 90° turn; ungrained stock allows it", () => {
  const rows = [row({ name: "Wide shelf", width: "90", length: "48" })];
  const locked = make(rows);
  assert.equal(locked.plan.totals.placed, 0);
  assert.equal(locked.plan.unplaced[0].reason, "oversize");
  assert.match(locked.plan.unplaced[0].message, /cannot be rotated/);

  const free = make(rows, { grain: "none" });
  assert.equal(free.plan.totals.placed, 1);
  const placement = free.plan.sheets[0].placements[0];
  assert.equal(placement.rotated, true);
  assert.equal(placement.w, 48);
  assert.equal(placement.h, 90);
  assert.equal(placement.widthLabel, "90");
  assertSheetInvariants(free.plan);
});

test("never rounds to fit: 48.01 in is unplaced, 47.99 in is placed", () => {
  const over = make([row({ name: "Just over", width: "48.01", length: "10" })]);
  assert.equal(over.plan.totals.placed, 0);
  assert.equal(over.plan.unplaced[0].reason, "oversize");
  const under = make([row({ name: "Just under", width: "47.99", length: "10" })]);
  assert.equal(under.plan.totals.placed, 1);
});

test("quantity conservation and no overlap across a mixed run", () => {
  const rows = [
    row({ name: "Base side", qty: "4", width: "24", length: "34 1/2", ref: "B1" }),
    row({ name: "Shelf", qty: "6", width: "23 1/4", length: "30", ref: "S1" }),
    row({ name: "Door front", qty: "5", width: "15 5/8", length: "24 13/16", ref: "D1" }),
    row({ name: "Toe kick", qty: "2", width: "48", length: "4 1/2", ref: "TK1" }),
  ];
  const result = make(rows, { kerf: "1/8", trim: "0" });
  assert.equal(result.ok, true);
  const { plan } = result;
  assert.equal(plan.unplaced.length, 0);
  assert.equal(plan.totals.placed, 4 + 6 + 5 + 2);
  for (const entry of plan.qty) {
    assert.equal(entry.placed, entry.requested, `${entry.name} quantity was not conserved`);
    assert.equal(entry.unplaced, 0);
    assert.equal(entry.ok, true);
  }
  const placedSum = plan.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0);
  assert.equal(placedSum, plan.totals.requested);
  assertSheetInvariants(plan);
});

test("tricky wider-than-tall parts still land inside the sheet", () => {
  const wide = make([row({ name: "Long rail", qty: "8", width: "40", length: "10" })], { kerf: "1/8" });
  assert.equal(wide.plan.sheets.length, 1);
  assert.equal(wide.plan.totals.placed, 8);
  assertSheetInvariants(wide.plan);

  const twoSheets = make([row({ name: "Drawer side", qty: "6", width: "30", length: "20" })], { kerf: "1/8" });
  assert.equal(twoSheets.plan.sheets.length, 2);
  assert.equal(twoSheets.plan.totals.placed, 6);
  assertSheetInvariants(twoSheets.plan);
});

test("cut sequence is real: every cut stays inside the piece it is made on", () => {
  const result = make(
    [
      row({ name: "Side", qty: "3", width: "24", length: "34 1/2" }),
      row({ name: "Shelf", qty: "4", width: "23 1/4", length: "30" }),
    ],
    { kerf: "1/8" },
  );
  for (const sheet of result.plan.sheets) {
    for (const cut of sheet.cuts) {
      assert.ok(cut.step >= 1);
      const distance = cut.axis === "rip" ? cut.at - cut.piece.x : cut.at - cut.piece.y;
      assert.ok(distance > 0, "cut sits on the piece edge");
      const extent = cut.axis === "rip" ? cut.piece.w : cut.piece.h;
      assert.ok(distance < extent + 1e-9, "cut runs past the piece it is made on");
    }
  }
});

// -------------------------------------------------------------------- pdf

test("printable PDF comes from the same plan, with fractions kept", () => {
  const rows = [
    row({ name: "Base side", qty: "2", width: "24 1/2", length: "34 1/2", ref: "B1", note: "Edge band front" }),
    row({ name: "Shelf", qty: "3", width: "23 1/4", length: "30", ref: "S1" }),
    row({ name: "Door front", qty: "4", width: "15 5/8", length: "24 13/16", ref: "D1" }),
    row({ name: "Toe kick", qty: "2", width: "48", length: "4 1/2", ref: "TK1" }),
  ];
  const result = make(rows, { kerf: "1/8", kerfConfirmed: true });
  assert.equal(result.ok, true);
  const { plan } = result;
  assert.ok(plan.sheets.length >= 2, "expected a multi-sheet layout");

  const model = buildPdfModel(plan);
  assert.equal(model.sheets.length, plan.sheets.length);
  assert.equal(model.partial, false);
  assert.ok(model.notices.includes("Review dimensions and settings before cutting."));

  const text = JSON.stringify(model);
  assert.ok(text.includes("24 1/2"));
  assert.ok(text.includes("15 5/8"));
  assert.ok(text.includes("24 13/16"));
  assert.ok(text.includes("1/8"), "kerf should print as a fraction");
  assert.ok(!text.includes("NaN"));

  for (const sheet of model.sheets) {
    const diagram = sheet.diagram;
    assert.ok(diagram.scale > 0);
    for (const part of diagram.parts) {
      assert.ok(Number.isFinite(part.rect.x) && Number.isFinite(part.rect.y));
      assert.ok(part.rect.x >= diagram.sheet.x - 1e-6);
      assert.ok(part.rect.y >= diagram.sheet.y - 1e-6);
      assert.ok(part.rect.x + part.rect.w <= diagram.sheet.x + diagram.sheet.w + 1e-6);
      assert.ok(part.rect.y + part.rect.h <= diagram.sheet.y + diagram.sheet.h + 1e-6);
    }
    assert.ok(sheet.legend.length === plan.sheets[sheet.number - 1].placements.length);
    assert.ok(sheet.cuts.length >= 0);
  }

  const bytes = planPdfBytes(plan);
  assert.ok(bytes.length > 2000, "PDF looks empty");
  assert.equal(String.fromCharCode(...bytes.slice(0, 5)), "%PDF-");

  const name = planPdfFileName(plan);
  assert.match(name, /^Cutlist/);
  assert.match(name, /\.pdf$/);
  assert.ok(!name.includes("/"), "file name must be safe to store");
});

test("a partial layout is labelled partial in the PDF model", () => {
  const result = make([
    row({ name: "Fine", width: "20", length: "20" }),
    row({ name: "Too long", width: "24 1/2", length: "104", ref: "IP-1" }),
  ]);
  const model = buildPdfModel(result.plan);
  assert.equal(model.partial, true);
  assert.equal(model.unplaced.length, 1);
  assert.match(model.unplaced[0].message, /104/);
});

// --------------------------------------------------------------- blocking

test("bad stock or a bad row returns no plan at all", () => {
  const noMaterial = buildPlan(settings({ material: "" }), [row({})]);
  assert.equal(noMaterial.ok, false);
  assert.ok(noMaterial.settingsErrors.material);

  const badFraction = make([row({ width: "24 1/2 3/4" })]);
  assert.equal(badFraction.ok, false);
  assert.ok(badFraction.rowErrors[0].width);

  const noParts = make([]);
  assert.equal(noParts.ok, false);
  assert.ok(noParts.formError);

  const trimTooBig = make([row({})], { trim: "24" });
  assert.equal(trimTooBig.ok, false);
  assert.ok(trimTooBig.settingsErrors.trim);
});