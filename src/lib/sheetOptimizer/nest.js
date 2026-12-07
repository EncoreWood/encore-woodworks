// Deterministic guillotine nesting for the Sheet Optimizer.
//
// Every placement is cut free with full straight cuts (rip or cross-cut), so the
// plan is a real cut sequence, never a free-form packing. Several fixed orders and
// two split rules are tried and the best result wins: fewest sheets first, then
// fewest cuts. Nothing here claims to be an optimal packing.
//
// Units: inches. Part sizes are cut sizes. The kerf is only consumed where
// material continues beside a part, so a part that exactly fills the sheet (or a
// strip) needs no clearance at the outside edge.

import { formatInches, parseInches } from "./dimensions";

const EPS = 1e-9;
const MAX_SHEETS = 200;

export const GRAIN_LOCKED = "locked";
export const GRAIN_NONE = "none";

export const DEFAULT_SETTINGS = {
  material: "",
  thickness: "",
  sheetWidth: "48",
  sheetLength: "96",
  kerf: "1/8",
  trim: "0",
  grain: GRAIN_LOCKED,
  kerfConfirmed: false,
};

const ORDERS = ["area", "length", "width", "longest"];
const RULES = ["ripFirst", "crossFirst"];

export const STRATEGY_LABELS = {
  area: "largest area first",
  length: "longest first",
  width: "widest first",
  longest: "longest side first",
  ripFirst: "rip first",
  crossFirst: "cross-cut first",
};

// ------------------------------------------------------------------ settings

export function parseSettings(settings = {}) {
  const errors = {};
  const values = {
    material: String(settings.material ?? "").trim(),
    thickness: String(settings.thickness ?? "").trim(),
    grain: settings.grain === GRAIN_NONE ? GRAIN_NONE : GRAIN_LOCKED,
    kerfConfirmed: !!settings.kerfConfirmed,
  };
  if (!values.material) errors.material = "Name the material for this run.";

  const width = parseInches(settings.sheetWidth);
  if (!width.ok) errors.sheetWidth = width.empty ? "Enter the sheet width." : width.error;
  const length = parseInches(settings.sheetLength);
  if (!length.ok) errors.sheetLength = length.empty ? "Enter the sheet length." : length.error;
  const kerf = parseInches(settings.kerf, { allowZero: true });
  if (!kerf.ok) errors.kerf = kerf.empty ? "Enter the blade kerf (0 if none)." : kerf.error;
  const trim = parseInches(settings.trim, { allowZero: true });
  if (!trim.ok) errors.trim = trim.empty ? "Enter trim (0 if none)." : trim.error;

  values.kerf = kerf.ok ? kerf.value : 0;
  values.trim = trim.ok ? trim.value : 0;

  if (width.ok && length.ok) {
    values.sheetWidth = width.value;
    values.sheetLength = length.value;
    if (trim.ok && 2 * values.trim >= Math.min(values.sheetWidth, values.sheetLength)) {
      errors.trim = "Trim leaves no usable sheet.";
    }
    if (kerf.ok && values.kerf >= Math.min(values.sheetWidth, values.sheetLength)) {
      errors.kerf = "Kerf is as large as the sheet.";
    }
  }

  const ok = Object.keys(errors).length === 0;
  if (ok) {
    values.usableWidth = values.sheetWidth - 2 * values.trim;
    values.usableLength = values.sheetLength - 2 * values.trim;
  }
  return { ok, errors, values };
}

// ---------------------------------------------------------------------- parts

export function parsePartRow(row = {}) {
  const errors = {};
  const name = String(row.name ?? "").trim();
  if (!name) errors.name = "Name this part.";

  const qtyText = String(row.qty ?? "").trim();
  let qty = null;
  if (qtyText === "") errors.qty = "Enter a quantity.";
  else if (!/^\d+$/.test(qtyText)) errors.qty = "Whole number only.";
  else {
    qty = Number(qtyText);
    if (qty < 1) errors.qty = "At least 1.";
  }

  const width = parseInches(row.width);
  if (!width.ok) errors.width = width.empty ? "Enter a width." : width.error;
  const length = parseInches(row.length);
  if (!length.ok) errors.length = length.empty ? "Enter a length." : length.error;

  const part = {
    name,
    qty,
    width: width.value,
    length: length.value,
    widthLabel: width.ok ? formatInches(width.value) : "",
    lengthLabel: length.ok ? formatInches(length.value) : "",
    ref: String(row.ref ?? "").trim(),
    note: String(row.note ?? "").trim(),
  };
  return { ok: Object.keys(errors).length === 0, errors, part };
}

function fitsAnyOrientation(width, length, usableWidth, usableLength, grain) {
  if (width <= usableWidth + EPS && length <= usableLength + EPS) return true;
  if (grain === GRAIN_NONE && length <= usableWidth + EPS && width <= usableLength + EPS) return true;
  return false;
}

export function oversizeMessage({ width, length }, usableWidth, usableLength, grain) {
  const w = formatInches(width);
  const l = formatInches(length);
  const uw = formatInches(usableWidth);
  const ul = formatInches(usableLength);
  if (grain === GRAIN_LOCKED) {
    if (length > usableLength + EPS && width > usableWidth + EPS) {
      return `${w} × ${l} is larger than the usable sheet (${uw} × ${ul}). Use verified larger stock or correct the size.`;
    }
    if (length > usableLength + EPS) {
      return `${l} is longer than the usable sheet length (${ul}). Grain is locked, so it cannot be rotated. Use longer stock or correct the size.`;
    }
    return `${w} is wider than the usable sheet width (${uw}). Grain is locked, so it cannot be rotated. Use wider stock or correct the size.`;
  }
  return `${w} × ${l} does not fit the usable sheet (${uw} × ${ul}) in either orientation. Use verified larger stock or correct the size.`;
}

// ------------------------------------------------------------------- nesting

function orderUnits(units, order) {
  const keyed = units.map((unit, index) => ({ unit, index }));
  keyed.sort((a, b) => {
    const A = a.unit;
    const B = b.unit;
    let diff = 0;
    if (order === "area") diff = B.width * B.length - A.width * A.length;
    else if (order === "length") diff = B.length - A.length || B.width - A.width;
    else if (order === "width") diff = B.width - A.width || B.length - A.length;
    else {
      diff =
        Math.max(B.width, B.length) - Math.max(A.width, A.length) ||
        Math.min(B.width, B.length) - Math.min(A.width, A.length);
    }
    if (Math.abs(diff) > EPS) return diff > 0 ? 1 : -1;
    return a.index - b.index;
  });
  return keyed.map((entry) => entry.unit);
}

function makeNode(x, y, w, h, depth, part = null) {
  return { x, y, w, h, depth, cut: null, a: null, b: null, part };
}

function findFit(free, unit, allowRotate) {
  for (let index = 0; index < free.length; index += 1) {
    const leaf = free[index];
    if (unit.width <= leaf.w + EPS && unit.length <= leaf.h + EPS) {
      return { index, w: unit.width, h: unit.length, rotated: false };
    }
    if (allowRotate && unit.length <= leaf.w + EPS && unit.width <= leaf.h + EPS) {
      return { index, w: unit.length, h: unit.width, rotated: true };
    }
  }
  return null;
}

/**
 * Place one part at the top-left of a free leaf and cut the rest off it.
 * The kerf is added only on a side where usable material continues.
 */
function splitLeaf(leaf, width, height, kerf, rule, unit) {
  const hasRight = leaf.w - width > kerf + EPS;
  const hasBottom = leaf.h - height > kerf + EPS;
  const cellW = hasRight ? width + kerf : width;
  const cellH = hasBottom ? height + kerf : height;

  const placement = {
    ...unit,
    x: leaf.x,
    y: leaf.y,
    w: width,
    h: height,
    kerfRight: hasRight,
    kerfBottom: hasBottom,
  };
  const partNode = makeNode(leaf.x, leaf.y, width, height, leaf.depth + 1, placement);
  const free = [];

  if (rule === "crossFirst") {
    if (hasBottom) {
      const bottom = makeNode(leaf.x, leaf.y + cellH, leaf.w, leaf.h - cellH, leaf.depth + 2);
      if (hasRight) {
        const right = makeNode(leaf.x + cellW, leaf.y, leaf.w - cellW, cellH, leaf.depth + 2);
        const strip = makeNode(leaf.x, leaf.y, leaf.w, cellH, leaf.depth + 1);
        strip.cut = { axis: "rip", at: leaf.x + cellW };
        strip.a = partNode;
        strip.b = right;
        leaf.cut = { axis: "cross", at: leaf.y + cellH };
        leaf.a = strip;
        leaf.b = bottom;
        free.push(right, bottom);
      } else {
        leaf.cut = { axis: "cross", at: leaf.y + cellH };
        leaf.a = partNode;
        leaf.b = bottom;
        free.push(bottom);
      }
    } else if (hasRight) {
      const right = makeNode(leaf.x + cellW, leaf.y, leaf.w - cellW, height, leaf.depth + 1);
      leaf.cut = { axis: "rip", at: leaf.x + cellW };
      leaf.a = partNode;
      leaf.b = right;
      free.push(right);
    } else {
      leaf.a = partNode;
    }
  } else if (hasRight) {
    const right = makeNode(leaf.x + cellW, leaf.y, leaf.w - cellW, leaf.h, leaf.depth + 2);
    if (hasBottom) {
      const bottom = makeNode(leaf.x, leaf.y + cellH, cellW, leaf.h - cellH, leaf.depth + 2);
      const column = makeNode(leaf.x, leaf.y, cellW, leaf.h, leaf.depth + 1);
      column.cut = { axis: "cross", at: leaf.y + cellH };
      column.a = partNode;
      column.b = bottom;
      leaf.cut = { axis: "rip", at: leaf.x + cellW };
      leaf.a = column;
      leaf.b = right;
      free.push(bottom, right);
    } else {
      leaf.cut = { axis: "rip", at: leaf.x + cellW };
      leaf.a = partNode;
      leaf.b = right;
      free.push(right);
    }
  } else if (hasBottom) {
    const bottom = makeNode(leaf.x, leaf.y + cellH, width, leaf.h - cellH, leaf.depth + 1);
    leaf.cut = { axis: "cross", at: leaf.y + cellH };
    leaf.a = partNode;
    leaf.b = bottom;
    free.push(bottom);
  } else {
    leaf.a = partNode;
  }

  return { placement, free };
}

function collectLeaves(node, out = []) {
  if (!node) return out;
  if (!node.a) {
    out.push(node);
    return out;
  }
  collectLeaves(node.a, out);
  collectLeaves(node.b, out);
  return out;
}

function collectCuts(root) {
  const cuts = [];
  const walk = (node) => {
    if (!node || !node.cut) return;
    cuts.push({
      axis: node.cut.axis,
      at: node.cut.at,
      piece: { x: node.x, y: node.y, w: node.w, h: node.h },
    });
    walk(node.a);
    walk(node.b);
  };
  walk(root);
  return cuts.map((cut, index) => ({ ...cut, step: index + 1 }));
}

function nestUnits(units, cfg) {
  const { usableWidth, usableLength, trim, kerf, allowRotate, order, rule } = cfg;
  let pending = orderUnits(units, order);
  const sheets = [];
  const noRoom = [];

  while (pending.length && sheets.length < MAX_SHEETS) {
    const root = makeNode(trim, trim, usableWidth, usableLength, 0);
    const free = [root];
    const placements = [];
    const remaining = [];

    for (const unit of pending) {
      const fit = findFit(free, unit, allowRotate);
      if (!fit) {
        remaining.push(unit);
        continue;
      }
      const leaf = free[fit.index];
      free.splice(fit.index, 1);
      const result = splitLeaf(leaf, fit.w, fit.h, kerf, rule, { ...unit, rotated: fit.rotated });
      free.push(...result.free);
      placements.push(result.placement);
    }

    if (!placements.length) {
      noRoom.push(...remaining);
      break;
    }

    const sheet = {
      index: sheets.length + 1,
      root,
      placements,
      offcuts: collectLeaves(root).filter((leaf) => !leaf.part),
      cuts: collectCuts(root),
    };
    sheet.placements.forEach((placement, i) => {
      placement.number = i + 1;
    });
    sheet.usedArea = placements.reduce((sum, p) => sum + p.w * p.h, 0);
    sheet.offcutArea = sheet.offcuts.reduce((sum, o) => sum + o.w * o.h, 0);
    sheets.push(sheet);
    pending = remaining;
  }

  return { sheets, noRoom };
}

// ---------------------------------------------------------------------- plan

function mergeUnplaced(list) {
  const groups = new Map();
  for (const entry of list) {
    const key = `${entry.key}::${entry.reason}`;
    const existing = groups.get(key);
    if (existing) existing.unplacedQty += entry.unplacedQty;
    else groups.set(key, { ...entry });
  }
  return Array.from(groups.values());
}

/**
 * buildPlan(settings, rows) -> { ok, plan } or { ok: false, settingsErrors, rowErrors, formError }
 * The plan is plain data: sheets, placements, offcuts, cut sequence, qty checks.
 */
export function buildPlan(settings, rows) {
  const parsed = parseSettings(settings);
  if (!parsed.ok) return { ok: false, settingsErrors: parsed.errors, rowErrors: {} };

  const rowErrors = {};
  const parts = [];
  (rows || []).forEach((row, index) => {
    const result = parsePartRow(row);
    if (!result.ok) rowErrors[index] = result.errors;
    else parts.push({ ...result.part, key: row.id || `row-${index}`, rowIndex: index });
  });
  if (Object.keys(rowErrors).length) return { ok: false, settingsErrors: {}, rowErrors };
  if (!parts.length) return { ok: false, settingsErrors: {}, rowErrors: {}, formError: "Add at least one part." };

  const { usableWidth, usableLength, trim, kerf, grain } = parsed.values;
  const allowRotate = grain === GRAIN_NONE;

  const unplacedUnits = [];
  const units = [];
  for (const part of parts) {
    if (!fitsAnyOrientation(part.width, part.length, usableWidth, usableLength, grain)) {
      unplacedUnits.push({
        ...part,
        unplacedQty: part.qty,
        reason: "oversize",
        message: oversizeMessage(part, usableWidth, usableLength, grain),
      });
      continue;
    }
    for (let unit = 0; unit < part.qty; unit += 1) units.push({ ...part, unit: unit + 1 });
  }

  let best = null;
  let bestLabel = "";
  for (const order of ORDERS) {
    for (const rule of RULES) {
      const candidate = nestUnits(units, {
        ...parsed.values,
        allowRotate,
        order,
        rule,
      });
      const label = `${STRATEGY_LABELS[order]}, ${STRATEGY_LABELS[rule]}`;
      if (!best || isBetter(candidate, best, usableWidth * usableLength)) {
        best = candidate;
        bestLabel = label;
      }
    }
  }

  const sheets = best.sheets;
  for (const unit of best.noRoom) {
    unplacedUnits.push({
      ...unit,
      unplacedQty: 1,
      reason: "no-room",
      message: "No room left on the sheets this layout produced. Check the sizes and settings.",
    });
  }

  const qty = parts.map((part) => ({
    key: part.key,
    name: part.name,
    ref: part.ref,
    note: part.note,
    widthLabel: part.widthLabel,
    lengthLabel: part.lengthLabel,
    requested: part.qty,
    placed: 0,
    unplaced: 0,
  }));
  const byKey = new Map(qty.map((entry) => [entry.key, entry]));
  for (const sheet of sheets) {
    for (const placement of sheet.placements) {
      const entry = byKey.get(placement.key);
      if (entry) entry.placed += 1;
    }
  }
  for (const entry of unplacedUnits) {
    const row = byKey.get(entry.key);
    if (row) row.unplaced += entry.unplacedQty;
  }
  qty.forEach((entry) => {
    entry.ok = entry.unplaced === 0 && entry.placed === entry.requested;
  });

  const usedArea = sheets.reduce((sum, sheet) => sum + sheet.usedArea, 0);
  const usableArea = usableWidth * usableLength;
  const sheetArea = parsed.values.sheetWidth * parsed.values.sheetLength;
  const wasteArea = sheets.length * usableArea - usedArea;
  const offcutArea = sheets.reduce((sum, sheet) => sum + sheet.offcutArea, 0);
  const cutCount = sheets.reduce((sum, sheet) => sum + sheet.cuts.length, 0);

  const warnings = [];
  if (unplacedUnits.length) {
    warnings.push(
      `${unplacedUnits.reduce((sum, u) => sum + u.unplacedQty, 0)} part${unplacedUnits.reduce((sum, u) => sum + u.unplacedQty, 0) === 1 ? "" : "s"} do not fit — this layout is partial and cannot be added as a cutlist.`,
    );
  }
  if (!parsed.values.kerfConfirmed) warnings.push("Confirm the kerf matches the blade before cutting.");

  return {
    ok: true,
    plan: {
      settings: {
        ...parsed.values,
        usableWidth,
        usableLength,
      },
      sheets,
      unplaced: mergeUnplaced(unplacedUnits),
      qty,
      warnings,
      strategy: bestLabel,
      totals: {
        requested: parts.reduce((sum, part) => sum + part.qty, 0),
        placed: sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0),
        sheets: sheets.length,
        usedArea,
        offcutArea,
        wasteArea,
        kerfWasteArea: Math.max(0, wasteArea - offcutArea),
        trimWasteArea: sheets.length * (sheetArea - usableArea),
        cutCount,
        wastePercent: sheets.length ? (wasteArea / (sheets.length * usableArea)) * 100 : 0,
      },
    },
  };
}

// Fewest sheets first, then least waste, then fewest cuts. Ties keep the earlier
// strategy, so the same input always produces the same layout.
function isBetter(candidate, best, usableArea) {
  if (candidate.sheets.length !== best.sheets.length) return candidate.sheets.length < best.sheets.length;
  const wasteOf = (result) =>
    result.sheets.length * usableArea - result.sheets.reduce((sum, sheet) => sum + sheet.usedArea, 0);
  const wasteDiff = wasteOf(candidate) - wasteOf(best);
  if (Math.abs(wasteDiff) > 1e-6) return wasteDiff < 0;
  const candidateCuts = candidate.sheets.reduce((sum, sheet) => sum + sheet.cuts.length, 0);
  const bestCuts = best.sheets.reduce((sum, sheet) => sum + sheet.cuts.length, 0);
  if (candidateCuts !== bestCuts) return candidateCuts < bestCuts;
  return false;
}

/** Human wording for one cut, used by the preview and the PDF. */
export function describeCut(cut) {
  const distance = cut.axis === "rip" ? cut.at - cut.piece.x : cut.at - cut.piece.y;
  const piece = `${formatInches(cut.piece.w)} × ${formatInches(cut.piece.h)}`;
  return cut.axis === "rip"
    ? `Rip ${formatInches(distance)} from the left edge of a ${piece} piece`
    : `Cross-cut ${formatInches(distance)} from the top edge of a ${piece} piece`;
}