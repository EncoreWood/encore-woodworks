// Draws the printable cutlist. Every number comes from the plan through
// pdfLayout, so the PDF and the on-screen preview are the same layout.

import { jsPDF } from "jspdf";
import { buildPdfModel, diagramGeometry, PDF_PAGE } from "./pdfLayout";
import { formatInchesPlain } from "./dimensions";

const INK = [15, 23, 42];
const MUTED = [100, 116, 139];
const RED = [185, 28, 28];

function sanitize(text) {
  return String(text || "")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function planPdfFileName(plan) {
  const s = plan.settings;
  const size = `${formatInchesPlain(s.sheetWidth)}x${formatInchesPlain(s.sheetLength)}`;
  const sheets = `${plan.sheets.length} sheet${plan.sheets.length === 1 ? "" : "s"}`;
  return sanitize(["Cutlist", s.material, s.thickness, size, sheets].filter(Boolean).join(" ")) + ".pdf";
}

export function renderPlanPdf(plan) {
  const model = buildPdfModel(plan);
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const { width: pageW, height: pageH, margin } = PDF_PAGE;
  const bottom = pageH - margin;
  let y = margin;

  const ensure = (space) => {
    if (y + space > bottom) {
      doc.addPage();
      y = margin;
    }
  };

  const write = (text, { size = 10, bold = false, color = INK, indent = 0, gap = 4, maxWidth = pageW - margin * 2 } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(String(text), maxWidth - indent);
    for (const line of lines) {
      ensure(size + 4);
      doc.text(line, margin + indent, y + size);
      y += size + 2;
    }
    y += gap;
  };

  // ---- summary page -------------------------------------------------------
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(INK[0], INK[1], INK[2]);
  doc.text("Sheet Optimizer", margin, y + 18);
  y += 26;
  write(model.title, { size: 11, color: MUTED, gap: 2 });
  write(model.subtitle, { size: 9, color: MUTED, gap: 10 });

  for (const [label, value] of model.meta) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    ensure(14);
    doc.text(label, margin, y + 9);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.setFont("helvetica", "bold");
    doc.text(String(value), margin + 130, y + 9);
    y += 14;
  }
  y += 6;

  if (model.partial) {
    write("PARTIAL LAYOUT — some parts do not fit. This is not a shop-ready cutlist.", {
      size: 10,
      bold: true,
      color: RED,
      gap: 6,
    });
  }

  write("Parts (cut sizes)", { size: 11, bold: true, gap: 4 });
  doc.setFontSize(9);
  for (const part of model.parts) {
    ensure(13);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text(`#${part.ref || "-"}`, margin, y + 9);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text(doc.splitTextToSize(part.name, 200)[0], margin + 44, y + 9);
    doc.setFont("helvetica", "bold");
    doc.text(`${part.size} in`, margin + 250, y + 9);
    doc.text(`qty ${part.qty}${part.ok ? "" : "  !"}`, margin + 370, y + 9);
    y += 13;
    if (part.note) {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      ensure(12);
      doc.text(doc.splitTextToSize(part.note, 400), margin + 44, y + 8);
      y += 11;
    }
  }
  y += 6;

  if (model.unplaced.length) {
    write("Does not fit", { size: 11, bold: true, color: RED, gap: 3 });
    for (const entry of model.unplaced) {
      write(`#${entry.ref || "-"} ${entry.name} — ${entry.size} in × ${entry.qty}`, {
        size: 9,
        bold: true,
        color: RED,
        gap: 1,
      });
      write(entry.message, { size: 9, color: INK, indent: 10, gap: 5 });
    }
  }

  write(`Layout: ${model.strategy}`, { size: 8.5, color: MUTED, gap: 2 });
  for (const notice of model.notices) {
    write(notice, { size: 8.5, color: MUTED, gap: 1 });
  }

  // ---- one page per sheet -------------------------------------------------
  plan.sheets.forEach((sheetPlan, sheetIndex) => {
    const sheet = model.sheets[sheetIndex];
    doc.addPage();
    y = margin;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text(`Sheet ${sheet.number} of ${sheet.total}`, margin, y + 14);
    y += 20;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text(
      `${plan.settings.material || "—"} · ${plan.settings.thickness || "—"} · ${model.meta[2][1]} · kerf ${model.meta[4][1]} · ${model.meta[5][1]}`,
      margin,
      y + 9,
    );
    y += 18;

    // diagram on the left, legend beside it
    const box = { x: margin, y, w: 300, h: 340 };
    const diagramTop = y;
    const g = diagramGeometry(plan, sheetPlan, box);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.8);
    doc.setFillColor(248, 250, 252);
    doc.rect(g.sheet.x, g.sheet.y, g.sheet.w, g.sheet.h, "FD");

    if (g.usable) {
      doc.setLineWidth(0.4);
      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([2, 2], 0);
      doc.rect(g.usable.x, g.usable.y, g.usable.w, g.usable.h, "S");
      doc.setLineDashPattern([], 0);
    }

    // offcuts
    doc.setFillColor(226, 232, 240);
    doc.setDrawColor(203, 213, 225);
    for (const offcut of g.offcuts) {
      doc.rect(offcut.x, offcut.y, offcut.w, offcut.h, "FD");
    }

    // parts + kerf strips
    for (const part of g.parts) {
      doc.setFillColor(245, 158, 11);
      if (part.kerfRight) doc.rect(part.kerfRight.x, part.kerfRight.y, part.kerfRight.w, part.kerfRight.h, "F");
      if (part.kerfBottom) doc.rect(part.kerfBottom.x, part.kerfBottom.y, part.kerfBottom.w, part.kerfBottom.h, "F");
      doc.setFillColor(255, 251, 235);
      doc.setDrawColor(180, 83, 9);
      doc.setLineWidth(0.6);
      doc.rect(part.rect.x, part.rect.y, part.rect.w, part.rect.h, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(Math.max(6, Math.min(11, part.rect.w * 0.18)));
      doc.setTextColor(124, 45, 18);
      doc.text(
        String(part.number),
        part.rect.x + part.rect.w / 2,
        part.rect.y + part.rect.h / 2 + 2,
        { align: "center" },
      );
    }

    // grain arrow
    doc.setDrawColor(71, 85, 105);
    doc.setLineWidth(1);
    doc.line(g.sheet.x + g.sheet.w + 10, g.sheet.y + 4, g.sheet.x + g.sheet.w + 10, g.sheet.y + g.sheet.h - 4);
    doc.setFontSize(7);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text("grain", g.sheet.x + g.sheet.w + 7, g.sheet.y + g.sheet.h / 2, { angle: 90 });

    // legend beside the diagram
    let legendY = diagramTop + 10;
    const legendX = margin + 320;
    const legendWidth = pageW - margin - legendX;
    doc.setFontSize(8);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.setFont("helvetica", "bold");
    doc.text("Parts on this sheet", legendX, legendY);
    legendY += 12;
    doc.setFont("helvetica", "normal");
    for (const entry of sheet.legend) {
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(124, 45, 18);
      doc.text(`${entry.number}.`, legendX, legendY);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(INK[0], INK[1], INK[2]);
      const label = `${entry.ref ? `${entry.ref} · ` : ""}${entry.name}${entry.rotated ? " (rotated)" : ""}`;
      const lines = doc.splitTextToSize(label, legendWidth - 14);
      doc.text(lines[0], legendX + 14, legendY);
      legendY += 10;
      doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      doc.text(`${entry.size} in`, legendX + 14, legendY);
      legendY += 11;
      if (entry.note) {
        doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
        doc.text(doc.splitTextToSize(entry.note, legendWidth - 14)[0], legendX + 14, legendY);
        legendY += 10;
      }
      if (legendY > diagramTop + box.h) break;
    }

    y = diagramTop + box.h + 10;

    // cut order
    ensure(20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text(`Cut order (${sheet.cuts.length} straight cuts)`, margin, y + 9);
    y += 14;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    for (const cut of sheet.cuts) {
      const lines = doc.splitTextToSize(`${cut.step}. ${cut.text}`, pageW - margin * 2 - 8);
      for (const line of lines) {
        ensure(10);
        doc.setTextColor(INK[0], INK[1], INK[2]);
        doc.text(line, margin + 8, y + 8);
        y += 10;
      }
    }
    y += 6;
    ensure(12);
    doc.setFontSize(7.5);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text(
      "Amber = kerf · grey = leftover offcut · dashed = usable area after trim. Review dimensions and settings before cutting.",
      margin,
      y + 8,
    );
  });

  return doc;
}

export function planPdfBlob(plan) {
  return renderPlanPdf(plan).output("blob");
}

export function planPdfBytes(plan) {
  return new Uint8Array(renderPlanPdf(plan).output("arraybuffer"));
}

export function downloadPlanPdf(plan) {
  const blob = planPdfBlob(plan);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = planPdfFileName(plan);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}