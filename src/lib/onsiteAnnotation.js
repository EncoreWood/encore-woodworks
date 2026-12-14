// Geometry for onsite photo markup.
//
// Every mark is stored in image-relative coordinates (0–1 of the photo's own
// rendered box), never in screen pixels, so the same stroke lands in the same
// place on a phone, an iPad and after the viewer is reopened or resized. The
// helpers are pure and take the image's real bounding rect, which is why the
// letterbox around an object-contain photo can never shift the drawing.

export const MARKUP_TOOLS = ["pen", "arrow", "box"];

/** Clamp any number into the 0–1 image space. */
export const clamp01 = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
};

/**
 * A pointer position as a fraction of the photo's rendered box.
 * `rect` is the image's own getBoundingClientRect(), not its container's.
 */
export function toNormalized(rect, clientX, clientY) {
  const width = rect?.width || 0;
  const height = rect?.height || 0;
  if (!width || !height) return { x: 0, y: 0 };
  return {
    x: clamp01((clientX - rect.left) / width),
    y: clamp01((clientY - rect.top) / height),
  };
}

/** A stored point back to pixels for the current rendered size. */
export function toPixels(point, width, height) {
  return {
    x: clamp01(point?.x) * (width || 0),
    y: clamp01(point?.y) * (height || 0),
  };
}

/** The two back corners of an arrow head at `to`, pointing away from `from`. */
export function arrowHead(from, to, size = 14) {
  const dx = (to?.x || 0) - (from?.x || 0);
  const dy = (to?.y || 0) - (from?.y || 0);
  const length = Math.hypot(dx, dy);
  if (length < 0.0001) return [];
  const ux = dx / length;
  const uy = dy / length;
  const back = { x: to.x - ux * size, y: to.y - uy * size };
  const nx = -uy;
  const ny = ux;
  return [
    { x: back.x + nx * size * 0.5, y: back.y + ny * size * 0.5 },
    { x: back.x - nx * size * 0.5, y: back.y - ny * size * 0.5 },
  ];
}

// Anything smaller than this fraction of the photo is a stray tap, not a mark.
export const MIN_MARK_SIZE = 0.01;

/** True when a finished stroke is worth keeping (a tap on the photo is not). */
export function isMeaningfulMark(mark) {
  const points = Array.isArray(mark?.points) ? mark.points : [];
  if (points.length < 2 || !MARKUP_TOOLS.includes(mark?.tool)) return false;
  const first = points[0];
  if (mark.tool === "pen") {
    return points.some(
      (point) =>
        Math.abs(point.x - first.x) > MIN_MARK_SIZE / 2 ||
        Math.abs(point.y - first.y) > MIN_MARK_SIZE / 2
    );
  }
  const last = points[points.length - 1];
  return (
    Math.abs(last.x - first.x) >= MIN_MARK_SIZE ||
    Math.abs(last.y - first.y) >= MIN_MARK_SIZE
  );
}