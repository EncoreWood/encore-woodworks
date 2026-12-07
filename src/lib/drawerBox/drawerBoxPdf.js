// Printable drawer box cutlist. Same rows and allowances as the on-screen
// preview, so the PDF never disagrees with what was reviewed.

import { jsPDF } from "jspdf";
import { formatInches } from "@/lib/sheetOptimizer/dimensions";
import {
  ALLOWANCE_FIELDS,
  MIN_VERTICAL_ALLOWANCE_IN,
  MIN_VERTICAL_ALLOWANCE_MM,
  approxInches,
  drawerTitle,
} from "./drawerBoxMath";

const INK = [15, 23, 42];
const MUTED = [100, 116, 139];
const AMBER = [180, 83, 9];
const PAGE = { width: 612, height: 792, margin: 40 };

const COLUMNS = [
  { key: "qty", label: "Qty", x: 40 },
  { key: "part", label: "Part", x: 78 },
  { key: "thickness", label: "Thick.", x: 210 },
  { key: "dim1", label: "Dimension 1", x: 265 },
  { key: "dim2", label: "Dimension 2", x: 430 },
];

function sanitize(text) {
  return String(text || "")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function drawerPdfFileName(groups) {
  const refs = groups
    .map((g) => sanitize(g.drawer?.reference))
    .filter(Boolean)
    .slice(0, 2);
  return sanitize(["Drawer Box Cutlist", ...refs].join(" ")) + ".pdf";
}

export function renderDrawerCutlistPdf(groups, allowances, { example = false } = {}) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const bottom = PAGE.height - PAGE.margin;
  let y = PAGE.margin;

  const ensure = (space) => {
    if (y + space > bottom) {
      doc.addPage();
      y = PAGE.margin;
    }
  };

  const text = (value, { x = PAGE.margin, size = 10, bold = false, color = INK, gap = 3, width = 532 } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(String(value), width);
    for (const line of lines) {
      ensure(size + 4);
      doc.text(line, x, y + size);
      y += size + 2;
    }
    y += gap;
  };

  text("Drawer Box Cutlist", { size: 18, bold: true, gap: 2 });
  text(
    `Encore Woodworks · Salice Progressa 5/8 in runner · ${new Date().toLocaleDateString()}`,
    { size: 9, color: MUTED, gap: 8 }
  );

  if (example) {
    text("EXAMPLE DATA — Mozaik reference openings, not a released job.", {
      size: 9,
      bold: true,
      color: AMBER,
      gap: 8,
    });
  }

  for (const [index, group] of groups.entries()) {
    const { drawer, result } = group;
    if (!result.ok) continue;

    ensure(70);
    text(drawerTitle(index, drawer), { size: 12, bold: true, gap: 3 });
    const meta = [
      drawer.reference ? `Reference: ${drawer.reference}` : null,
      `Clear opening width: ${formatInches(result.values.openingWidth)} in`,
      result.values.openingHeight
        ? `Clear opening height: ${formatInches(result.values.openingHeight)} in`
        : null,
      `Outside box: ${formatInches(result.values.outsideWidth)} W × ${formatInches(result.values.boxDepth)} D × ${formatInches(result.values.boxHeight)} H`,
      `Slide length (box depth): ${formatInches(result.values.slideLength)} in`,
      `Quantity: ${result.values.qty}`,
    ].filter(Boolean);
    for (const line of meta) text(line, { size: 9.5, color: MUTED, gap: 1 });
    y += 5;

    ensure(24);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    for (const column of COLUMNS) doc.text(column.label, column.x, y + 8);
    y += 12;
    doc.setDrawColor(203, 213, 225);
    doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y);
    y += 4;

    for (const row of result.rows) {
      ensure(18);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(INK[0], INK[1], INK[2]);
      const cells = {
        qty: String(row.qty),
        part: row.part,
        thickness: formatInches(row.thickness),
        dim1: `${row.dims[0].label} ${formatInches(row.dims[0].value)}`,
        dim2: `${row.dims[1].label} ${formatInches(row.dims[1].value)}`,
      };
      for (const column of COLUMNS) doc.text(cells[column.key], column.x, y + 9);
      y += 15;
      doc.setDrawColor(241, 245, 249);
      doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y);
    }
    y += 10;
  }

  ensure(90);
  text("Shop allowances", { size: 12, bold: true, gap: 3 });
  for (const field of ALLOWANCE_FIELDS) {
    const raw = Number(allowances?.[field.key]);
    const shown = Number.isFinite(raw) ? formatInches(raw) : String(allowances?.[field.key] ?? "—");
    text(`${field.label}: ${shown} in`, { size: 9.5, color: MUTED, gap: 1 });
  }
  y += 6;

  text("Notes", { size: 12, bold: true, gap: 3 });
  const notes = [
    "Runner: Salice Progressa US 5/8 in. Deduction is 3/8 in total off the clear opening width (Smove USA technical sheet p.2).",
    `Vertical allowance: ${MIN_VERTICAL_ALLOWANCE_MM} mm (about ${approxInches(MIN_VERTICAL_ALLOWANCE_IN)} in) minimum, calculated from the exact 21 mm.`,
    "Back drop and bottom setbacks are inferred Encore Mozaik shop settings, not Salice specifications.",
    "Check the actual cabinet depth for mounting the slide — it depends on the runner and installation. A 21 in slide does not automatically fit a 21 in cabinet.",
    "Clip/notch mounting requirements still need checking against the actual slide spec.",
    "Not calculated here: rear notch or hook holes, joinery, and bottom groove machining — follow the slide spec and the shop drawing.",
  ];
  for (const note of notes) text(`• ${note}`, { size: 9, color: MUTED, gap: 1 });

  return doc;
}

export function downloadDrawerCutlistPdf(groups, allowances, options) {
  const doc = renderDrawerCutlistPdf(groups, allowances, options);
  doc.save(drawerPdfFileName(groups));
  return drawerPdfFileName(groups);
}