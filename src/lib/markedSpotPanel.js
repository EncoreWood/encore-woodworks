// Geometry for the Marked Spot panel: where it opens, and how it stays inside the
// viewport while it is dragged. Pure functions so they can be checked without a
// browser; the panel itself only measures the real viewport and panel size.

export const PANEL_MARGIN = 8;

const clampNumber = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

/** Keep the panel's top-left corner inside the viewport, with a small margin. */
export function clampPanelPosition({ x, y, width, height, viewportWidth, viewportHeight, margin = PANEL_MARGIN }) {
  return {
    x: clampNumber(x, margin, viewportWidth - width - margin),
    y: clampNumber(y, margin, viewportHeight - height - margin),
  };
}

/**
 * The saved spot key ("b:x,y,x2,y2", 0-1 of the photo) read back as its centre.
 * A spot on the left half opens the panel on the right, and the other way round,
 * so the marked area is never covered when it can be avoided.
 */
export function spotCenter(spotKey) {
  const match = /^b:([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+)$/.exec(String(spotKey || ""));
  if (!match) return null;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
}

/** Which edge the panel should sit on: opposite the spot's side of the photo. */
export function panelSideForSpot(spotKey) {
  const center = spotCenter(spotKey);
  if (!center) return "right";
  return center.x < 0.5 ? "right" : "left";
}

/**
 * The panel's opening position. Phones (narrow) open against the bottom edge with
 * a full-width panel; wider screens sit on the side opposite the spot.
 */
export function initialPanelPosition({ side = "right", width, height, viewportWidth, viewportHeight, margin = PANEL_MARGIN }) {
  const narrow = viewportWidth < 640;
  if (narrow) {
    return clampPanelPosition({
      x: margin,
      y: viewportHeight - height - margin,
      width,
      height,
      viewportWidth,
      viewportHeight,
      margin,
    });
  }
  return clampPanelPosition({
    x: side === "left" ? margin : viewportWidth - width - margin,
    y: margin * 3,
    width,
    height,
    viewportWidth,
    viewportHeight,
    margin,
  });
}

/** Snap to a named edge of the viewport (used by the phone buttons and Side). */
export function snapPanelPosition({ edge, width, height, viewportWidth, viewportHeight, margin = PANEL_MARGIN }) {
  const x = edge === "left" ? margin : edge === "right" ? viewportWidth - width - margin : (viewportWidth - width) / 2;
  const y = edge === "top" ? margin : viewportHeight - height - margin;
  return clampPanelPosition({ x, y, width, height, viewportWidth, viewportHeight, margin });
}