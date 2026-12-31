/**
 * Turns whatever the native RoomPlan bridge (or an imported JSON file) hands us
 * into a RoomScan record: meters plus inches, feet-and-inches labels, and the
 * summary counts the scan list reads.
 */
import { METERS_TO_INCHES, estimateFloorAreaSqFt, planRotationDegrees, prettyCategory } from "@/lib/roomScanPlan";

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** 148.5 inches → 12' 4 1/2" */
export function formatFeetInches(inches) {
  if (!Number.isFinite(inches) || inches <= 0) return "—";
  const total = Math.round(inches * 16) / 16;
  let feet = Math.floor(total / 12);
  const rest = total - feet * 12;
  let whole = Math.floor(rest);
  let sixteenths = Math.round((rest - whole) * 16);
  if (sixteenths === 16) {
    whole += 1;
    sixteenths = 0;
  }
  if (whole === 12) {
    feet += 1;
    whole = 0;
  }
  let fraction = "";
  if (sixteenths > 0) {
    const g = gcd(sixteenths, 16);
    fraction = ` ${sixteenths / g}/${16 / g}`;
  }
  return `${feet}' ${whole}${fraction}"`;
}

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

function parseFraction(text) {
  if (!text) return 0;
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = text.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const n = Number(text.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Accepts `12' 4 1/2"`, `12-4.5`, `148.5` or `148` — always returns inches. */
export function parseLengthToInches(value) {
  if (value === "" || value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value).trim();
  if (!text) return null;

  const feetMatch = text.match(/^(\d+(?:\.\d+)?)\s*'\s*(.*)$/);
  if (feetMatch) {
    const feet = Number(feetMatch[1]);
    const rest = feetMatch[2].replace(/["”]/g, "").trim();
    return feet * 12 + parseFraction(rest);
  }
  const dashMatch = text.match(/^(\d+)\s*-\s*(\d+(?:\.\d+)?)$/);
  if (dashMatch) return Number(dashMatch[1]) * 12 + Number(dashMatch[2]);
  return parseFraction(text);
}

const toInches = (meters) => (num(meters) === null ? null : num(meters) * METERS_TO_INCHES);

/** ARKit's column-major 4x4, kept only when it is complete and numeric. */
function normalizeTransform(raw) {
  const m = raw?.transform;
  if (!Array.isArray(m) || m.length !== 16) return undefined;
  const values = m.map(Number);
  return values.every((value) => Number.isFinite(value)) ? values : undefined;
}

function normalizePosition(raw, transform) {
  const p = raw?.position;
  if (!p && transform) {
    // The matrix carries the item's position in its last column.
    return {
      x: num(transform[12]) ?? 0,
      y: num(transform[13]) ?? 0,
      z: num(transform[14]) ?? 0,
    };
  }
  const point = p || {};
  return {
    x: num(point.x) ?? 0,
    y: num(point.y) ?? 0,
    z: num(point.z) ?? 0,
  };
}

/** One bridge item, with every dimension expressed in meters, inches and feet-inches. */
function normalizeItem(raw, kind, index) {
  const widthMeters = num(raw?.widthMeters);
  const heightMeters = num(raw?.heightMeters);
  const depthMeters = num(raw?.depthMeters);

  const widthInches = num(raw?.widthInches) ?? toInches(widthMeters);
  const heightInches = num(raw?.heightInches) ?? toInches(heightMeters);
  const depthInches = num(raw?.depthInches) ?? toInches(depthMeters);

  // The phone reports rotationYDegrees with the opposite sign to the floor plan's
  // convention, so a scanned item takes its angle from the matrix instead.
  const transform = normalizeTransform(raw);

  const item = {
    id: String(raw?.id || `${kind}-${index + 1}`),
    category: raw?.category || (kind === "objects" ? "object" : kind.replace(/s$/, "")),
    confidence: raw?.confidence || "",
    widthMeters: widthMeters ?? undefined,
    heightMeters: heightMeters ?? undefined,
    widthInches: widthInches ?? undefined,
    heightInches: heightInches ?? undefined,
    widthFeetInches: raw?.widthFeetInches || (widthInches ? formatFeetInches(widthInches) : ""),
    heightFeetInches: raw?.heightFeetInches || (heightInches ? formatFeetInches(heightInches) : ""),
    transform,
    position: normalizePosition(raw, transform),
    rotationYDegrees: transform ? planRotationDegrees({ transform }) : num(raw?.rotationYDegrees) ?? 0,
    locked: !!raw?.locked,
    notes: raw?.notes || "",
  };

  if (kind === "objects") {
    item.depthMeters = depthMeters ?? undefined;
    item.depthInches = depthInches ?? undefined;
    item.depthFeetInches = raw?.depthFeetInches || (depthInches ? formatFeetInches(depthInches) : "");
  } else if (raw?.isOpen !== undefined) {
    item.isOpen = !!raw.isOpen;
  }

  return item;
}

const LISTS = [
  ["walls", "walls"],
  ["doors", "doors"],
  ["windows", "windows"],
  ["openings", "openings"],
  ["objects", "objects"],
];

/** The readable dimension line for one item. */
export function itemDimensions(kind, item) {
  if (!item) return "";
  if (kind === "objects") {
    const parts = [item.widthInches, item.depthInches, item.heightInches]
      .map((inches) => (inches ? formatFeetInches(inches) : "—"));
    return `${parts[0]} W × ${parts[1]} D × ${parts[2]} H`;
  }
  const width = item.widthInches ? formatFeetInches(item.widthInches) : "—";
  const height = item.heightInches ? formatFeetInches(item.heightInches) : "—";
  return `${width} × ${height}`;
}

export function itemTitle(kind, item, index) {
  if (kind === "objects") return `${prettyCategory(item?.category)} ${index + 1}`;
  const label = { walls: "Wall", doors: "Door", windows: "Window", openings: "Opening" }[kind] || "Item";
  return `${label} ${index + 1}`;
}

/**
 * Builds the stored record from a bridge / sample / imported scan.
 * `scan.scan` is unwrapped too, because the native event may deliver `{ scan }`.
 */
export function normalizeRoomScan(input, context = {}) {
  const scan = input?.scan || input || {};

  const lists = {};
  LISTS.forEach(([key]) => {
    lists[key] = (Array.isArray(scan[key]) ? scan[key] : []).map((raw, index) =>
      normalizeItem(raw, key, index)
    );
  });

  const summaryIn = scan.summary || {};
  const ceiling = num(summaryIn.ceilingHeightInches)
    ?? Math.max(0, ...lists.walls.map((w) => w.heightInches || 0));

  const summary = {
    wallCount: num(summaryIn.wallCount) ?? lists.walls.length,
    doorCount: num(summaryIn.doorCount) ?? lists.doors.length,
    windowCount: num(summaryIn.windowCount) ?? lists.windows.length,
    openingCount: num(summaryIn.openingCount) ?? lists.openings.length,
    objectCount: num(summaryIn.objectCount) ?? lists.objects.length,
    estimatedFloorAreaSqFt:
      num(summaryIn.estimatedFloorAreaSqFt)
      ?? Math.round(estimateFloorAreaSqFt(lists) * 10) / 10,
    ceilingHeightInches: Math.round(ceiling * 10) / 10,
  };

  const scannedAt = new Date(scan.scannedAt || scan.scanned_at || Date.now());

  return {
    job_id: context.jobId || scan.jobId || scan.job_id || "",
    room_id: context.roomId || scan.roomId || scan.room_id || "",
    job_name: context.jobName || scan.jobName || scan.job_name || "",
    room_name: context.roomName || scan.roomName || scan.room_name || "",
    name: context.name || scan.name || "",
    scanned_at: Number.isNaN(scannedAt.getTime()) ? new Date().toISOString() : scannedAt.toISOString(),
    summary,
    ...lists,
    notes: scan.notes || "",
  };
}