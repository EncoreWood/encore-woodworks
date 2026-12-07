// The printable cutlist is built from the same plan the preview shows. This
// module is pure: it turns a plan into page-ready data (no jsPDF here), so the
// numbers on paper and on screen can never disagree.

import { formatInches } from "./dimensions";
import { describeCut } from "./nest";

export const PDF_PAGE = { width: 612, height: 792, margin: 40 };
export const DIAGRAM_BOX = { x: PDF_PAGE.margin, w: 300, h: 340 };

/** Inches -> points inside a box, for the sheet diagram. */
export function diagramGeometry(plan, sheet, box) {
  const { sheetWidth, sheetLength, trim, kerf } = plan.settings;
  const scale = Math.min(box.w / sheetWidth, box.h / sheetLength);
  const drawW = sheetWidth * scale;
  const drawH = sheetLength * scale;
  const ox = box.x + (box.w - drawW) / 2;
  const oy = box.y + (box.h - drawH) / 2;
  const map = (x, y, w, h) => ({ x: ox + x * scale, y: oy + y * scale, w: w * scale, h: h * scale });

  return {
    scale,
    origin: { x: ox, y: oy },
    sheet: map(0, 0, sheetWidth, sheetLength),
    usable:
      trim > 0
        ? map(trim, trim, sheetWidth - 2 * trim, sheetLength - 2 * trim)
        : null,
    parts: sheet.placements.map((part) => ({
      number: part.number,
      rect: map(part.x, part.y, part.w, part.h),
      kerfRight: part.kerfRight ? map(part.x + part.w, part.y, kerf, part.h) : null,
      kerfBottom: part.kerfBottom
        ? map(part.x, part.y + part.h, part.w + (part.kerfRight ? kerf : 0), kerf)
        : null,
      rotated: part.rotated,
      widthLabel: part.widthLabel,
      lengthLabel: part.lengthLabel,
    })),
    offcuts: sheet.offcuts.map((offcut) => map(offcut.x, offcut.y, offcut.w, offcut.h)),
  };
}

export function buildPdfModel(plan) {
  const s = plan.settings;
  const grainText =
    s.grain === "none"
      ? "No grain — 90° rotation allowed"
      : "Grain locked to sheet length — no 90° rotation";

  const meta = [
    ["Material", s.material || "—"],
    ["Thickness", s.thickness || "—"],
    ["Stock sheet", `${formatInches(s.sheetWidth)} × ${formatInches(s.sheetLength)} in`],
    ["Usable after trim", `${formatInches(s.usableWidth)} × ${formatInches(s.usableLength)} in`],
    ["Blade kerf", `${formatInches(s.kerf)} in${s.kerfConfirmed ? " (confirmed against the blade)" : " (NOT confirmed)"}`],
    ["Edge trim", s.trim > 0 ? `${formatInches(s.trim)} in on each edge` : "None"],
    ["Grain", grainText],
    ["Sheets used", String(plan.sheets.length)],
    ["Parts placed", `${plan.totals.placed} of ${plan.totals.requested}`],
  ];

  const parts = plan.qty.map((entry) => ({
    ref: entry.ref,
    name: entry.name,
    size: `${entry.widthLabel} × ${entry.lengthLabel}`,
    qty: `${entry.placed}/${entry.requested}`,
    ok: entry.ok,
    note: entry.note,
  }));

  const unplaced = plan.unplaced.map((entry) => ({
    ref: entry.ref,
    name: entry.name,
    size: `${entry.widthLabel} × ${entry.lengthLabel}`,
    qty: entry.unplacedQty,
    message: entry.message,
  }));

  const sheets = plan.sheets.map((sheet) => ({
    number: sheet.index,
    total: plan.sheets.length,
    diagram: diagramGeometry(plan, sheet, { ...DIAGRAM_BOX, y: 0 }),
    legend: sheet.placements.map((part) => ({
      number: part.number,
      ref: part.ref,
      name: part.name,
      size: `${part.widthLabel} × ${part.lengthLabel}`,
      rotated: part.rotated,
      note: part.note,
    })),
    cuts: sheet.cuts.map((cut) => ({ step: cut.step, text: describeCut(cut) })),
    offcutCount: sheet.offcuts.length,
  }));

  const notices = [
    "Review dimensions and settings before cutting.",
    "All part sizes are cut sizes. Kerf and edge trim are already included in this layout.",
    "Each sheet is sequenced in the cut order listed: rip and cross-cut the pieces as numbered.",
    grainText,
  ];

  return {
    title: "Sheet Optimizer — proposed cutlist",
    subtitle: "Guillotine layout, not a claim of an optimal packing.",
    meta,
    parts,
    unplaced,
    sheets,
    notices,
    partial: plan.unplaced.length > 0,
    strategy: plan.strategy,
  };
}