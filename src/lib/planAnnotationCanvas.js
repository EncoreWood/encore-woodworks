// Paints one page's annotation canvas.
//
// Every shape arrives in the canonical storage frame (normalized 0–1, the
// viewer's historical 90° rotation) and is mapped into the frame the page is
// actually displayed in before being drawn. `delta` is that turn in degrees.

import { mapPoint, mapRect } from "@/lib/pdfOrientation";

function drawArrow(ctx, from, to, withHead) {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  if (withHead) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const hl = 14;
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - hl * Math.cos(angle - Math.PI / 6), to.y - hl * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - hl * Math.cos(angle + Math.PI / 6), to.y - hl * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }
}

export function paintPageCanvas({
  canvas,
  page,
  annotations = [],
  missingRects = {},
  size,
  delta = 0,
  drawing = {},
  highlightColors = [],
}) {
  if (!canvas) return;
  const W = size?.width ?? 0;
  const H = size?.height ?? 0;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const toPoint = mapPoint;
  const toRect = mapRect;

  annotations.filter((a) => a.page === page).forEach((ann) => {
    ctx.strokeStyle = ann.color;
    ctx.fillStyle = ann.color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (ann.type === "highlight") {
      const r = toRect(ann, delta);
      const ax = r.x * W, ay = r.y * H, aw = r.w * W, ah = r.h * H;
      const rr = parseInt(ann.color.slice(1, 3), 16);
      const g = parseInt(ann.color.slice(3, 5), 16);
      const b = parseInt(ann.color.slice(5, 7), 16);
      ctx.fillStyle = `rgba(${rr},${g},${b},0.35)`;
      ctx.strokeStyle = `rgba(${rr},${g},${b},0.7)`;
      ctx.lineWidth = 1.5;
      ctx.fillRect(ax, ay, aw, ah);
      ctx.strokeRect(ax, ay, aw, ah);
      const hlLabel = highlightColors.find((c) => c.color === ann.color)?.label;
      if (hlLabel) {
        ctx.font = "bold 10px sans-serif";
        ctx.fillStyle = `rgba(${rr},${g},${b},1)`;
        ctx.fillText(hlLabel, ax + 3, ay + 12);
      }
    } else if (ann.type === "pen") {
      ctx.beginPath();
      ann.points.forEach((pt, i) => {
        const d = toPoint(pt, delta);
        const px = d.x * W, py = d.y * H;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      });
      ctx.stroke();
    } else if (ann.type === "arrow" || ann.type === "line") {
      const s = toPoint(ann.start, delta);
      const e = toPoint(ann.end, delta);
      drawArrow(ctx, { x: s.x * W, y: s.y * H }, { x: e.x * W, y: e.y * H }, ann.type === "arrow");
    }
  });

  // Missing-item selection rects (transient — never saved with annotations)
  (missingRects[page] || []).forEach((rect) => {
    const r = toRect(rect, delta);
    const ax = r.x * W, ay = r.y * H, aw = r.w * W, ah = r.h * H;
    ctx.fillStyle = "rgba(220,38,38,0.22)";
    ctx.strokeStyle = "rgba(220,38,38,0.85)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(ax, ay, aw, ah);
    ctx.strokeRect(ax, ay, aw, ah);
  });

  // Live previews render only on the page being drawn
  if (!drawing.active) return;
  const { currentPath = [], currentLine = null, tool, color, highlightColor } = drawing;

  if (currentPath.length > 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    currentPath.forEach((pt, i) => {
      const d = toPoint(pt, delta);
      const px = d.x * W, py = d.y * H;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  if (currentLine && (tool === "arrow" || tool === "line")) {
    const s = toPoint(currentLine.start, delta);
    const e = toPoint(currentLine.end, delta);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    drawArrow(ctx, { x: s.x * W, y: s.y * H }, { x: e.x * W, y: e.y * H }, tool === "arrow");
  }

  if (currentLine && (tool === "highlight" || tool === "missing" || tool === "cut")) {
    const lc = tool === "missing" ? "#dc2626" : tool === "cut" ? "#ea580c" : highlightColor;
    const r = parseInt(lc.slice(1, 3), 16);
    const g = parseInt(lc.slice(3, 5), 16);
    const b = parseInt(lc.slice(5, 7), 16);
    const canon = {
      x: Math.min(currentLine.start.x, currentLine.end.x),
      y: Math.min(currentLine.start.y, currentLine.end.y),
      w: Math.abs(currentLine.end.x - currentLine.start.x),
      h: Math.abs(currentLine.end.y - currentLine.start.y),
    };
    const shown = toRect(canon, delta);
    ctx.fillStyle = `rgba(${r},${g},${b},0.35)`;
    ctx.strokeStyle = `rgba(${r},${g},${b},0.8)`;
    ctx.lineWidth = 1.5;
    ctx.fillRect(shown.x * W, shown.y * H, shown.w * W, shown.h * H);
    ctx.strokeRect(shown.x * W, shown.y * H, shown.w * W, shown.h * H);
  }
}