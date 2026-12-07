// Per-page PDF orientation for the in-app plan viewer.
//
// Two separate concerns live here, both pure (no DOM, no network, no OCR):
//
//  1. Which way is this page's content meant to be read? PDF.js gives us the
//     text-item transforms in PDF user space; composing them with the page's
//     intrinsic viewport (which already applies /Rotate exactly once) tells us
//     the on-screen reading direction. From that we derive the absolute
//     viewport rotation that puts the text upright.
//
//  2. Coordinate frames. Annotations have always been stored normalized (0–1)
//     against the rendered page, and the viewer has always rendered every page
//     at an absolute viewport rotation of 90°. That 90° frame is therefore the
//     canonical storage frame. When a page is displayed at a different angle we
//     map canon → display for drawing/overlays and display → canon for pointer
//     input. The mapping is a pure 90° rotation, so it is exactly reversible and
//     stored data never moves.

// The frame annotations are stored in — the viewer's historical fixed rotation.
export const CANON_ROTATION = 90;

export function normalizeAngle(deg) {
  const n = Math.round(Number(deg) || 0) % 360;
  return ((n % 360) + 360) % 360;
}

// Snap a measured angle onto the nearest 0/90/180/270 axis. Skewed or diagonal
// text (a tilted label, a rotated stamp) is not evidence of reading direction.
export function snapToAxis(deg, tolerance = 18) {
  const n = ((Number(deg) % 360) + 360) % 360;
  const snapped = (Math.round(n / 90) * 90) % 360;
  let diff = Math.abs(n - snapped);
  if (diff > 180) diff = 360 - diff;
  return diff <= tolerance ? snapped : null;
}

// On-screen direction of a text run, in degrees clockwise from "reading right".
// `transform` is the PDF text matrix [a,b,c,d,e,f] in user space (y up);
// `viewportTransform` is PDF.js's [A,B,C,D,E,F] user→view matrix (y down), which
// already includes the page's intrinsic /Rotate.
export function textDirectionAngle(item, viewportTransform) {
  const t = item?.transform;
  const v = viewportTransform;
  if (!Array.isArray(t) || t.length < 4 || !Array.isArray(v) || v.length < 4) return null;
  const a = t[0], b = t[1];
  const sx = v[0] * a + v[2] * b;
  const sy = v[1] * a + v[3] * b;
  if (!sx && !sy) return null;
  return (Math.atan2(sy, sx) * 180) / Math.PI;
}

function lettersIn(str) {
  const m = String(str || "").match(/[A-Za-z]/g);
  return m ? m.length : 0;
}

// Weigh every text run's reading direction. Dimension callouts, bare numerals
// and single-letter tags carry no direction evidence, so they are skipped.
export function analyzeTextItems(items, viewportTransform, options = {}) {
  const minItemLetters = options.minItemLetters ?? 2;
  const minWeight = options.minWeight ?? 12;
  const minShare = options.minShare ?? 0.6;
  const minMargin = options.minMargin ?? 0.2;

  const buckets = [0, 0, 0, 0]; // 0°, 90°, 180°, 270°
  let total = 0;
  let considered = 0;

  for (const item of items || []) {
    const letters = lettersIn(item?.str);
    if (letters < minItemLetters) continue;
    const angle = textDirectionAngle(item, viewportTransform);
    if (angle == null) continue;
    const snapped = snapToAxis(angle);
    if (snapped == null) continue;
    buckets[snapped / 90] += letters;
    total += letters;
    considered += 1;
  }

  const ranked = buckets
    .map((weight, index) => ({ angle: index * 90, weight }))
    .sort((a, b) => b.weight - a.weight);
  const top = ranked[0];
  const runnerUp = ranked[1];
  const share = total > 0 ? top.weight / total : 0;
  const margin = total > 0 ? (top.weight - runnerUp.weight) / total : 0;
  const reliable = total >= minWeight && share >= minShare && margin >= minMargin;

  return {
    angle: reliable ? top.angle : null,
    reliable,
    total,
    share,
    margin,
    buckets,
    items: considered,
  };
}

// Absolute viewport rotation that makes the page's text read upright.
// `intrinsicRotate` is page.rotate (/Rotate, 0/90/180/270). Without reliable
// evidence the page is left exactly as authored — never guessed from shape.
export function desiredRotation(intrinsicRotate, analysis) {
  const intrinsic = normalizeAngle(intrinsicRotate || 0);
  if (!analysis?.reliable) return { rotation: intrinsic, source: "authored" };
  return { rotation: normalizeAngle(intrinsic - analysis.angle), source: "auto" };
}

// ── Coordinate frames (normalized 0–1, y down) ───────────────────────────────

// Rotate a normalized point clockwise by `delta` degrees.
export function mapPoint(point, delta) {
  const d = normalizeAngle(delta);
  const x = point?.x ?? 0;
  const y = point?.y ?? 0;
  if (d === 90) return { x: 1 - y, y: x };
  if (d === 180) return { x: 1 - x, y: 1 - y };
  if (d === 270) return { x: y, y: 1 - x };
  return { x, y };
}

// Rotate a normalized rect clockwise by `delta` degrees. A 90° turn swaps w/h.
export function mapRect(rect, delta) {
  const d = normalizeAngle(delta);
  const x = rect?.x ?? 0;
  const y = rect?.y ?? 0;
  const w = rect?.w ?? 0;
  const h = rect?.h ?? 0;
  if (d === 90) return { x: 1 - (y + h), y: x, w: h, h: w };
  if (d === 180) return { x: 1 - (x + w), y: 1 - (y + h), w, h };
  if (d === 270) return { x: y, y: 1 - (x + w), w: h, h: w };
  return { x, y, w, h };
}

export function invertDelta(delta) {
  return normalizeAngle(360 - normalizeAngle(delta));
}

// Display frame → canonical storage frame.
export function unmapPoint(point, delta) {
  return mapPoint(point, invertDelta(delta));
}

export function unmapRect(rect, delta) {
  return mapRect(rect, invertDelta(delta));
}

// ── Manual per-page overrides (this browser only) ────────────────────────────
// Keyed by a hash of the document's path with the query string dropped, so a
// signed URL's token is never written to storage.

const STORAGE_PREFIX = "encore.planRotation.v1";

export function docKeyFromUrl(url) {
  if (!url) return "";
  let path = "";
  try {
    const parsed = new URL(url, "https://local.invalid");
    path = parsed.pathname || "";
  } catch {
    path = String(url).split(/[?#]/)[0];
  }
  let hash = 5381;
  for (let i = 0; i < path.length; i += 1) {
    hash = ((hash * 33) ^ path.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function storage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadOverrides(docKey) {
  const store = storage();
  if (!store || !docKey) return {};
  try {
    const raw = store.getItem(`${STORAGE_PREFIX}:${docKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const clean = {};
    Object.entries(parsed || {}).forEach(([page, rotation]) => {
      const value = Number(rotation);
      if (Number.isFinite(value) && value % 90 === 0) clean[page] = normalizeAngle(value);
    });
    return clean;
  } catch {
    return {};
  }
}

export function saveOverrides(docKey, overrides) {
  const store = storage();
  if (!store || !docKey) return;
  try {
    const entries = Object.entries(overrides || {});
    if (entries.length === 0) store.removeItem(`${STORAGE_PREFIX}:${docKey}`);
    else store.setItem(`${STORAGE_PREFIX}:${docKey}`, JSON.stringify(overrides));
  } catch {
    // Storage full or blocked — manual rotation simply won't persist.
  }
}