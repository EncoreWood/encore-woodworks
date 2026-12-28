/**
 * Exports a RoomScan as a Mozaik eTemplate EDF file, built from the same geometry
 * the floor plan viewer draws (so any corrected measurements are what goes out).
 *
 * Everything is written in inches on the plan's own coordinate system — X to the
 * right, Y up — so the room is not mirrored: plan X = scan X, plan Y = -scan Z.
 */
import { itemSegment, METERS_TO_INCHES } from "@/lib/roomScanPlan";

const IN = METERS_TO_INCHES;
const DEFAULT_THICKNESS_IN = 4;
const DEFAULT_WALL_HEIGHT_IN = 96;
const SNAP_IN = 2; // neighbouring endpoints closer than this become one point
const MATCH_IN = 12; // how far off a wall an opening may sit and still belong to it

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Never prints a negative zero. */
const fixed = (value, decimals) => {
  const threshold = 0.5 * 10 ** -decimals;
  const clean = Math.abs(value) < threshold ? 0 : value;
  return clean.toFixed(decimals);
};

const f6 = (value) => fixed(value, 6);
const f4 = (value) => fixed(value, 4);

/** A wall / opening as a plan-space segment in inches (Y up). */
function planSegment(item) {
  const segment = itemSegment(item);
  return {
    a: { x: segment.x1 * IN, y: -segment.z1 * IN },
    b: { x: segment.x2 * IN, y: -segment.z2 * IN },
  };
}

function heightInches(item, fallback) {
  const inches = num(item?.heightInches);
  if (inches && inches > 0) return inches;
  const meters = num(item?.heightMeters);
  if (meters && meters > 0) return meters * IN;
  return fallback;
}

function widthInches(item) {
  const inches = num(item?.widthInches);
  if (inches && inches > 0) return inches;
  return (num(item?.widthMeters) ?? 0) * IN;
}

function thicknessInches(wall) {
  const inches = num(wall?.thicknessInches);
  if (inches && inches > 0) return inches;
  const meters = num(wall?.thicknessMeters);
  if (meters && meters > 0) return meters * IN;
  const plain = num(wall?.thickness);
  if (plain && plain > 0) return plain;
  return DEFAULT_THICKNESS_IN;
}

const flip = (wall) => ({ ...wall, a: wall.b, b: wall.a });

/** Builds one connected run of walls, flipping each as needed. */
function chainWalls(walls) {
  const chains = [];
  const remaining = [...walls];

  while (remaining.length) {
    const chain = [remaining.shift()];
    let extended = true;
    while (extended) {
      extended = false;
      const end = chain[chain.length - 1].b;
      for (let i = 0; i < remaining.length; i += 1) {
        const candidate = remaining[i];
        if (dist(end, candidate.a) <= SNAP_IN) {
          chain.push(candidate);
        } else if (dist(end, candidate.b) <= SNAP_IN) {
          chain.push(flip(candidate));
        } else {
          continue;
        }
        remaining.splice(i, 1);
        extended = true;
        break;
      }
    }
    chains.push(chain);
  }

  return chains;
}

/** Shoelace area of a chain's corner points: negative when it runs clockwise. */
function chainArea(chain) {
  const points = chain.map((wall) => wall.a);
  let sum = 0;
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    sum += point.x * next.y - next.x * point.y;
  });
  return sum / 2;
}

/** Pulls neighbouring endpoints onto one shared point. */
function snapChain(chain) {
  for (let i = 0; i < chain.length - 1; i += 1) {
    const current = chain[i];
    const next = chain[i + 1];
    if (dist(current.b, next.a) <= SNAP_IN) {
      const shared = {
        x: (current.b.x + next.a.x) / 2,
        y: (current.b.y + next.a.y) / 2,
      };
      current.b = shared;
      next.a = shared;
    }
  }
  if (chain.length > 2) {
    const first = chain[0];
    const last = chain[chain.length - 1];
    if (dist(last.b, first.a) <= SNAP_IN) {
      const shared = {
        x: (last.b.x + first.a.x) / 2,
        y: (last.b.y + first.a.y) / 2,
      };
      last.b = shared;
      first.a = shared;
    }
  }
  return chain;
}

/** The EDF text: header, blank line, walls, then doors and windows. */
export function buildRoomScanEdf(scan) {
  const ceiling = num(scan?.summary?.ceilingHeightInches);
  const wallHeightFallback = ceiling && ceiling > 0 ? ceiling : DEFAULT_WALL_HEIGHT_IN;

  const walls = (scan?.walls || [])
    .map((wall) => ({
      ...planSegment(wall),
      height: heightInches(wall, wallHeightFallback),
      thickness: thicknessInches(wall),
    }))
    .filter((wall) => dist(wall.a, wall.b) > 0.5);

  const chains = chainWalls(walls);
  // The room itself runs clockwise around its interior; later chains keep their order.
  if (chains.length && chainArea(chains[0]) > 0) {
    chains[0] = chains[0].slice().reverse().map(flip);
  }
  const ordered = chains.flatMap(snapChain);

  const wallLines = ordered.map((wall, index) =>
    `Wall${index + 1} ${f6(wall.a.x)},${f6(wall.a.y)},${f6(wall.b.x)},${f6(wall.b.y)},${f6(wall.height)},${f6(wall.thickness)}`
  );

  const openings = [
    ...(scan?.doors || []).map((item) => ({ item, kind: "door" })),
    ...(scan?.windows || []).map((item) => ({ item, kind: "window" })),
    ...(scan?.openings || []).map((item) => ({ item, kind: "opening" })),
  ];

  const openingLines = [];
  openings.forEach(({ item, kind }) => {
    const width = widthInches(item);
    if (width <= 0.5) return;
    const height = heightInches(item, kind === "door" ? 80 : 48);
    const centerX = (num(item?.position?.x) ?? 0) * IN;
    const centerY = -(num(item?.position?.z) ?? 0) * IN;
    const centerHeight = (num(item?.position?.y) ?? height / 2 / IN) * IN;

    let match = null;
    ordered.forEach((wall, index) => {
      if (match) return;
      const dx = wall.b.x - wall.a.x;
      const dy = wall.b.y - wall.a.y;
      const length = Math.hypot(dx, dy);
      if (length < 0.5) return;
      const ux = dx / length;
      const uy = dy / length;
      const px = centerX - wall.a.x;
      const py = centerY - wall.a.y;
      const perpendicular = Math.abs(ux * py - uy * px);
      if (perpendicular > MATCH_IN) return;
      const along = px * ux + py * uy;
      if (along + width / 2 < -MATCH_IN || along - width / 2 > length + MATCH_IN) return;
      match = { index, length, along };
    });
    if (!match) return;

    // Distance from the wall's exported start point to the nearest opening edge
    const edge = Math.min(Math.max(match.along - width / 2, 0), Math.max(match.length - width, 0));
    const sill = Math.max(0, centerHeight - height / 2);

    // A cased opening is exported as a door at floor level, otherwise a window
    const asDoor = kind === "door" || (kind === "opening" && sill < 2);
    if (asDoor) {
      openingLines.push(`Door ${f4(width)},${f4(height)},${match.index + 1},${f4(edge)}`);
    } else {
      openingLines.push(`Window ${f4(width)},${f4(height)},${match.index + 1},${f4(edge)},${f4(sill)}`);
    }
  });

  const rows = ["ETemplate Design File", "", ...wallLines, ...openingLines];
  return `${rows.join("\r\n")}\r\n`;
}

/** "Ben Tester" + "kitchen" → Ben-Tester-kitchen.edf */
export function roomScanEdfFileName(scan) {
  const base = [scan?.job_name, scan?.room_name].filter(Boolean).join("-") || scan?.name || "Room-Scan";
  const safe = base
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${safe || "Room-Scan"}.edf`;
}

/** Saves the EDF through a temporary download link, returning the file name. */
export function downloadRoomScanEdf(scan) {
  const text = buildRoomScanEdf(scan);
  const fileName = roomScanEdfFileName(scan);
  const blob = new Blob([text], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}