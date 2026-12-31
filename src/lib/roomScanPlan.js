/**
 * Geometry helpers for a RoomScan. Everything the bridge reports is in meters,
 * measured on the floor plane: x runs left/right, z runs depth, and
 * rotationYDegrees turns the item about the vertical axis. The floor plan draws
 * x → right and z → down.
 */

const RAD = Math.PI / 180;
export const SQ_M_TO_SQ_FT = 10.7639104;
export const METERS_TO_INCHES = 39.3700787;

/** Unit vector of an item's own width axis on the floor plane. */
export function direction(deg) {
  const r = (Number(deg) || 0) * RAD;
  return { x: Math.cos(r), z: Math.sin(r) };
}

/**
 * The angle, in degrees, whose `direction()` is the item's own width axis.
 *
 * A scan carries ARKit's column-major 4x4: column 0 is the width axis, so the
 * floor direction is (m[0], m[2]) = (cos t, -sin t). The matrix is trusted over
 * `rotationYDegrees` so a scan saved before the sign was corrected still draws
 * where it was really scanned. Items with no matrix (the sample, hand-edited
 * items) fall back to their stored `rotationYDegrees`.
 */
export function planRotationDegrees(item) {
  const m = item?.transform;
  if (Array.isArray(m) && m.length === 16 && m.every((v) => Number.isFinite(Number(v)))) {
    return (Math.atan2(Number(m[2]), Number(m[0])) * 180) / Math.PI;
  }
  return Number(item?.rotationYDegrees) || 0;
}

function centerOf(item) {
  const p = item?.position || {};
  return { x: Number(p.x) || 0, z: Number(p.z) || 0 };
}

/** A wall / door / window / opening as a floor-plane segment through its center. */
export function itemSegment(item) {
  const c = centerOf(item);
  const d = direction(planRotationDegrees(item));
  const half = (Number(item?.widthMeters) || 0) / 2;
  return {
    x1: c.x - d.x * half,
    z1: c.z - d.z * half,
    x2: c.x + d.x * half,
    z2: c.z + d.z * half,
    cx: c.x,
    cz: c.z,
    dir: d,
  };
}

/** The four floor corners of a boxed object, in plan order. */
export function objectCorners(item) {
  const c = centerOf(item);
  const d = direction(planRotationDegrees(item));
  const perp = { x: -d.z, z: d.x };
  const hw = (Number(item?.widthMeters) || 0) / 2;
  const hd = (Number(item?.depthMeters) || 0) / 2;
  return [
    { x: c.x - d.x * hw - perp.x * hd, z: c.z - d.z * hw - perp.z * hd },
    { x: c.x + d.x * hw - perp.x * hd, z: c.z + d.z * hw - perp.z * hd },
    { x: c.x + d.x * hw + perp.x * hd, z: c.z + d.z * hw + perp.z * hd },
    { x: c.x - d.x * hw + perp.x * hd, z: c.z - d.z * hw + perp.z * hd },
  ];
}

const PLAN_LISTS = ["walls", "doors", "windows", "openings", "objects"];

/** Every floor point the plan needs to fit on screen. */
export function planPoints(scan) {
  const points = [];
  (scan?.walls || []).forEach((w) => {
    const s = itemSegment(w);
    points.push({ x: s.x1, z: s.z1 }, { x: s.x2, z: s.z2 });
  });
  ["doors", "windows", "openings"].forEach((key) => {
    (scan?.[key] || []).forEach((item) => {
      const s = itemSegment(item);
      points.push({ x: s.x1, z: s.z1 }, { x: s.x2, z: s.z2 });
    });
  });
  (scan?.objects || []).forEach((item) => {
    objectCorners(item).forEach((p) => points.push(p));
  });
  return points;
}

/** Bounds of the whole plan in meters, with a little breathing room. */
export function planBounds(scan) {
  const points = planPoints(scan);
  if (points.length === 0) return { minX: -1, maxX: 1, minZ: -1, maxZ: 1, cx: 0, cz: 0, width: 2, height: 2 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  points.forEach((p) => {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  });
  const pad = 0.35;
  minX -= pad;
  maxX += pad;
  minZ -= pad;
  maxZ += pad;
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
    width: Math.max(maxX - minX, 0.5),
    height: Math.max(maxZ - minZ, 0.5),
  };
}

function cross(o, a, b) {
  return (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
}

/** Convex hull of the wall ends — the room's footprint, good enough for an area read. */
function convexHull(points) {
  const pts = [...points].sort((a, b) => (a.x === b.x ? a.z - b.z : a.x - b.x));
  if (pts.length < 3) return pts;
  const lower = [];
  pts.forEach((p) => {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  });
  const upper = [];
  [...pts].reverse().forEach((p) => {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  });
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Estimated floor area in square feet, from the scanned footprint. */
export function estimateFloorAreaSqFt(scan) {
  const points = planPoints(scan).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z));
  if (points.length < 3) return 0;
  const hull = convexHull(points);
  if (hull.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < hull.length; i += 1) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    area += a.x * b.z - b.x * a.z;
  }
  return Math.abs(area / 2) * SQ_M_TO_SQ_FT;
}

/** Hull polygon in plan coordinates, for shading the floor. */
export function floorPolygon(scan) {
  const hull = convexHull(planPoints(scan));
  return hull.length >= 3 ? hull : [];
}

/** Colour per detected fixture, so appliances read at a glance on the plan. */
const OBJECT_COLORS = {
  refrigerator: "#3b82f6",
  stove: "#ef4444",
  oven: "#ef4444",
  cooktop: "#ef4444",
  dishwasher: "#06b6d4",
  sink: "#0d9488",
  storage: "#a16207",
  cabinet: "#a16207",
  island: "#7c3aed",
  table: "#8b5cf6",
  chair: "#a78bfa",
  sofa: "#64748b",
  bed: "#0ea5e9",
  television: "#1e293b",
  washerDryer: "#0284c7",
  toilet: "#94a3b8",
  bathtub: "#94a3b8",
  shower: "#94a3b8",
  fireplace: "#b45309",
};

export function objectColor(category) {
  const key = String(category || "").toLowerCase().replace(/[\s_-]/g, "");
  if (OBJECT_COLORS[key]) return OBJECT_COLORS[key];
  const direct = OBJECT_COLORS[String(category || "").toLowerCase()];
  return direct || "#94a3b8";
}

/** "refrigerator" → "Refrigerator", "washerDryer" → "Washer Dryer" */
export function prettyCategory(category) {
  const text = String(category || "object").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const PLAN_LISTS_ORDER = PLAN_LISTS;