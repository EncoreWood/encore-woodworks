/**
 * Wall markers for a RoomScan: the things a LiDAR scanner cannot see — outlets,
 * switches, lights / junction boxes, water and drain stub-outs and gas lines.
 *
 * A marker never stores an x/z position. It stores the wall it belongs to plus a
 * distance along that wall and a height off the floor, so it is always drawn from
 * the wall's own geometry. When a wall's transform or yaw is corrected, the marker
 * moves with it instead of drifting off into the room.
 */
import { itemSegment, METERS_TO_INCHES } from "@/lib/roomScanPlan";

export const MARKER_TYPES = [
  { key: "outlet", label: "Outlet", color: "#dc2626", height: 16 },
  { key: "switch", label: "Switch", color: "#2563eb", height: 48 },
  { key: "light", label: "Light", color: "#f59e0b", height: 72 },
  { key: "water", label: "Water", color: "#0891b2", height: 20 },
  { key: "drain", label: "Drain", color: "#7c3aed", height: 18 },
  { key: "gas", label: "Gas", color: "#16a34a", height: 12 },
  { key: "other", label: "Other", color: "#64748b", height: 16 },
];

export function markerType(key) {
  return MARKER_TYPES.find((type) => type.key === key) || MARKER_TYPES[MARKER_TYPES.length - 1];
}

export function markerColor(key) {
  return markerType(key).color;
}

export function defaultMarkerHeight(key) {
  return markerType(key).height;
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/** The wall a marker belongs to, by id first and by stored index as a fallback. */
export function markerWall(scan, marker) {
  const walls = scan?.walls || [];
  const index = walls.findIndex((wall) => String(wall.id) === String(marker?.wall_id));
  if (index >= 0) return { wall: walls[index], index };
  const fallback = Number(marker?.wall_index);
  if (Number.isInteger(fallback) && fallback >= 0 && fallback < walls.length) {
    return { wall: walls[fallback], index: fallback };
  }
  return null;
}

/** Where a marker sits on the floor plan, derived from its wall. */
export function markerPoint(scan, marker) {
  const found = markerWall(scan, marker);
  if (!found) return null;
  const seg = itemSegment(found.wall);
  const width = Number(found.wall.widthMeters) || 0;
  const along = clamp((Number(marker.offset_in) || 0) / METERS_TO_INCHES, 0, width);
  return {
    x: seg.x1 + seg.dir.x * along,
    z: seg.z1 + seg.dir.z * along,
    seg,
    wall: found.wall,
    wallIndex: found.index,
  };
}

/**
 * Snaps a tapped floor-plan point onto the nearest wall segment, returning the
 * wall it belongs to and the distance from that wall's left end in inches.
 */
export function snapToWall(scan, point) {
  let best = null;
  (scan?.walls || []).forEach((wall, index) => {
    const width = Number(wall.widthMeters) || 0;
    if (width < 0.05) return;
    const seg = itemSegment(wall);
    const dx = point.x - seg.x1;
    const dz = point.z - seg.z1;
    const along = clamp(dx * seg.dir.x + dz * seg.dir.z, 0, width);
    const px = seg.x1 + seg.dir.x * along;
    const pz = seg.z1 + seg.dir.z * along;
    const distance = Math.hypot(point.x - px, point.z - pz);
    if (!best || distance < best.distance) best = { wall, index, distance, along };
  });
  if (!best) return null;
  return {
    wall_id: String(best.wall.id ?? ""),
    wall_index: best.index,
    offset_in: Math.round(best.along * METERS_TO_INCHES * 10) / 10,
  };
}

/** "Wall 3 · 24 in from left" for the marker form. */
export function markerWallLabel(scan, marker) {
  const found = markerWall(scan, marker);
  if (!found) return "Wall removed";
  const offset = Math.round(Number(marker.offset_in) || 0);
  return `Wall ${found.index + 1} · ${offset} in from left`;
}