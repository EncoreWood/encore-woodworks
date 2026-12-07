// Drawer box cutlist math for the Encore shop recipe: Salice Progressa 5/8 in
// runner (US/Smove) in a Mozaik-built box.
//
// Nothing is rounded to make a part fit. Inputs and every derived dimension are
// kept exact; a value that cannot be cut to a 1/16 is rejected with an
// explanation instead of being printed as a fraction it is not.

import { parseInches, formatInches } from "@/lib/sheetOptimizer/dimensions";

export const BOX_HEIGHT_PRESETS = [4, 6, 8, 10];

// Nominal slide lengths (= finished box depth for this recipe), in the shop's
// dropdown order. Nothing is preselected and no other value is accepted.
export const SLIDE_LENGTH_PRESETS = [21, 18, 15, 12];

// Salice Progressa Smove USA technical sheet p.2: 21 mm total vertical allowance.
export const MIN_VERTICAL_ALLOWANCE_MM = 21;
export const MM_PER_INCH = 25.4;
export const MIN_VERTICAL_ALLOWANCE_IN = MIN_VERTICAL_ALLOWANCE_MM / MM_PER_INCH;

// Shop allowances, editable in the UI. runnerDeduction and the 5/8 stock come
// from the Salice runner profile / shop standard; backDrop, bottomFrontOffset
// and bottomExtension are inferred Encore Mozaik shop settings, NOT Salice specs.
export const DEFAULT_ALLOWANCES = {
  runnerDeduction: "3/8",
  sideThickness: "5/8",
  bottomThickness: "1/4",
  backDrop: "3/4",
  bottomFrontOffset: "3/8",
  bottomExtension: "7/16",
};

export const ALLOWANCE_FIELDS = [
  {
    key: "runnerDeduction",
    label: "Runner profile deduction (total)",
    help: "3/8 in total off the clear opening width — Salice Progressa US 5/8 runner, Smove USA tech sheet p.2.",
  },
  {
    key: "sideThickness",
    label: "Side / subfront / back thickness",
    help: "Fixed 5/8 stock for the two sides, the subfront and the back.",
  },
  {
    key: "bottomThickness",
    label: "Bottom thickness",
    help: "Fixed 1/4 bottom.",
  },
  {
    key: "backDrop",
    label: "Back drop from box top",
    help: "Back height = box height − this. Inferred Encore Mozaik shop setting, not a Salice spec.",
  },
  {
    key: "bottomFrontOffset",
    label: "Bottom setback (front and back)",
    help: "Bottom depth = box depth − this. Inferred Encore Mozaik shop setting, not a Salice spec.",
  },
  {
    key: "bottomExtension",
    label: "Bottom length extension",
    help: "Bottom length = subfront length + this. Inferred Encore Mozaik shop setting, not a Salice spec.",
  },
];

const EPS = 1e-9;

/** True when a value lands on an exact 1/16 of an inch. */
export function onSixteenth(value) {
  return Math.abs(value * 16 - Math.round(value * 16)) < 1e-6;
}

/** Nearest 1/16 fraction, for allowances that are not exact inches (21 mm). */
export function approxInches(value) {
  if (!Number.isFinite(value)) return "—";
  return formatInches(Math.round(value * 16) / 16);
}

function parseField(errors, raw, field, label) {
  const result = parseInches(raw);
  if (result.empty) {
    errors.push({ field, message: `${label} is required.` });
    return null;
  }
  if (!result.ok) {
    errors.push({ field, message: `${label}: ${result.error}.` });
    return null;
  }
  return result.value;
}

export function emptyDrawer(id = "d1") {
  return {
    id,
    openingWidth: "",
    openingHeight: "",
    boxHeight: "",
    slideLength: "",
    qty: "1",
    reference: "",
  };
}

/** Stable signature of everything the calculator depends on — the export
 *  confirmation is reset whenever this changes. */
export function drawerSignature(drawers, allowances) {
  return JSON.stringify({
    drawers: (drawers || []).map((d) => [
      d.id,
      d.openingWidth,
      d.openingHeight,
      d.boxHeight,
      d.slideLength,
      d.qty,
      d.reference,
    ]),
    allowances: ALLOWANCE_FIELDS.map((f) => String(allowances?.[f.key] ?? "")),
  });
}

function row(key, part, qty, thickness, dims) {
  return { key, part, qty, thickness, dims };
}

/** "Height 4 × Depth 21" — both dimensions labeled and in inches. */
export function rowDimensionText(entry) {
  return entry.dims
    .map((d) => `${d.label} ${formatInches(d.value)}`)
    .join(" × ");
}

/**
 * computeDrawerBox(drawer, allowances) -> {
 *   ok, errors: [{field, message}], values, rows
 * }
 * Rows are already multiplied by the drawer quantity.
 */
export function computeDrawerBox(drawer, allowances) {
  const errors = [];
  const shop = {};
  for (const field of ALLOWANCE_FIELDS) {
    const value = parseField(errors, allowances?.[field.key], field.key, field.label);
    if (value !== null) shop[field.key] = value;
  }

  const openingWidth = parseField(errors, drawer?.openingWidth, "openingWidth", "Clear opening width");

  const boxHeight = Number(drawer?.boxHeight);
  if (!BOX_HEIGHT_PRESETS.includes(boxHeight)) {
    errors.push({ field: "boxHeight", message: "Choose a box height: 4, 6, 8 or 10 in." });
  }

  const slideLength = parseField(errors, drawer?.slideLength, "slideLength", "Slide length");
  if (slideLength !== null && !SLIDE_LENGTH_PRESETS.includes(slideLength)) {
    errors.push({
      field: "slideLength",
      message: `Slide length must be one of ${SLIDE_LENGTH_PRESETS.join(", ")} in — this shop workflow has no custom depths.`,
    });
  }

  const qtyText = String(drawer?.qty ?? "").trim();
  let qty = null;
  if (qtyText === "") errors.push({ field: "qty", message: "Quantity is required." });
  else if (!/^\d+$/.test(qtyText)) {
    errors.push({ field: "qty", message: "Quantity must be a whole number." });
  } else {
    qty = Number(qtyText);
    if (qty < 1) errors.push({ field: "qty", message: "Quantity must be at least 1." });
  }

  const heightInput = parseInches(drawer?.openingHeight);
  let openingHeight = null;
  if (!heightInput.empty && !heightInput.ok) {
    errors.push({ field: "openingHeight", message: `Clear opening height: ${heightInput.error}.` });
  } else if (heightInput.ok) {
    openingHeight = heightInput.value;
  }

  if (errors.length) return { ok: false, errors, values: null, rows: [] };

  const outsideWidth = openingWidth - shop.runnerDeduction;
  const subfrontLength = outsideWidth - 2 * shop.sideThickness;
  const backHeight = boxHeight - shop.backDrop;
  const bottomLength = subfrontLength + shop.bottomExtension;
  const bottomDepth = slideLength - shop.bottomFrontOffset;

  if (outsideWidth <= EPS) {
    errors.push({
      field: "openingWidth",
      message: `Outside box width comes out ${formatInches(outsideWidth)} in: the opening must be wider than the ${formatInches(shop.runnerDeduction)} runner deduction.`,
    });
  }
  if (subfrontLength <= EPS) {
    errors.push({
      field: "openingWidth",
      message: `Subfront and back length comes out ${formatInches(subfrontLength)} in: widen the clear opening so it can take two ${formatInches(shop.sideThickness)} sides after the runner deduction.`,
    });
  }
  if (backHeight <= EPS) {
    errors.push({
      field: "boxHeight",
      message: `Back height comes out ${formatInches(backHeight)} in: a ${formatInches(shop.backDrop)} back drop does not fit a ${boxHeight} in box.`,
    });
  }
  if (bottomDepth <= EPS) {
    errors.push({
      field: "slideLength",
      message: `Bottom depth comes out ${formatInches(bottomDepth)} in: the slide length must be longer than the ${formatInches(shop.bottomFrontOffset)} bottom setback.`,
    });
  }

  const derived = [
    ["Outside box width", outsideWidth, "openingWidth"],
    ["Subfront and back length", subfrontLength, "openingWidth"],
    ["Back height", backHeight, "backDrop"],
    ["Bottom length", bottomLength, "bottomExtension"],
    ["Bottom depth", bottomDepth, "bottomFrontOffset"],
  ];
  for (const [label, value, field] of derived) {
    if (!onSixteenth(value)) {
      errors.push({
        field,
        message: `${label} works out ${Number(value.toFixed(4))} in, which is finer than 1/16. Use a 1/16 fraction or decimal that lands on a 1/16 (e.g. 29 13/16) — this cutlist never rounds a size.`,
      });
    }
  }

  if (openingHeight !== null && boxHeight + MIN_VERTICAL_ALLOWANCE_IN > openingHeight + EPS) {
    const needed = boxHeight + MIN_VERTICAL_ALLOWANCE_IN;
    errors.push({
      field: "openingHeight",
      message: `Clear opening height ${formatInches(openingHeight)} in is too short for a ${boxHeight} in box. Salice Progressa needs about ${approxInches(needed)} in minimum (${boxHeight} box + 21 mm / ${MIN_VERTICAL_ALLOWANCE_MM} mm vertical allowance, ${approxInches(MIN_VERTICAL_ALLOWANCE_IN)} in). Raise the opening or choose a shorter box.`,
    });
  }

  if (errors.length) return { ok: false, errors, values: null, rows: [] };

  const values = {
    openingWidth,
    openingHeight,
    boxHeight,
    boxDepth: slideLength,
    slideLength,
    outsideWidth,
    subfrontLength,
    backHeight,
    bottomLength,
    bottomDepth,
    requiredOpeningHeight: boxHeight + MIN_VERTICAL_ALLOWANCE_IN,
    qty,
  };

  const rows = [
    row("side", "Side", 2 * qty, shop.sideThickness, [
      { label: "Height", value: boxHeight },
      { label: "Depth", value: slideLength },
    ]),
    row("subfront", "Subfront", qty, shop.sideThickness, [
      { label: "Height", value: boxHeight },
      { label: "Length", value: subfrontLength },
    ]),
    row("back", "Back", qty, shop.sideThickness, [
      { label: "Height", value: backHeight },
      { label: "Length", value: subfrontLength },
    ]),
    row("bottom", "Bottom", qty, shop.bottomThickness, [
      { label: "Length", value: bottomLength },
      { label: "Depth", value: bottomDepth },
    ]),
  ];

  return { ok: true, errors: [], values, rows };
}

// The two Encore/Mozaik reference openings, exactly as measured.
export const MOZAIK_EXAMPLE = [
  { ...emptyDrawer("ex1"), openingWidth: "29 13/16", slideLength: "21", boxHeight: 4, qty: "2", reference: "Mozaik example · 4 in box" },
  { ...emptyDrawer("ex2"), openingWidth: "29 13/16", slideLength: "21", boxHeight: 8, qty: "4", reference: "Mozaik example · 8 in box" },
];

export function drawerTitle(index, drawer) {
  const bits = [`Drawer ${index + 1}`];
  if (drawer?.boxHeight) bits.push(`${drawer.boxHeight} in box`);
  if (drawer?.reference) bits.push(drawer.reference);
  return bits.join(" · ");
}