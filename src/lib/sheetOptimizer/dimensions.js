// Inch input for the Sheet Optimizer: whole inches, decimals, fractions and
// mixed fractions. Values are kept exact — nothing is rounded to make a part fit.

const MIXED_SPACE = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/;
const MIXED_DASH = /^(\d+)-(\d+)\s*\/\s*(\d+)$/;
const PLAIN_FRACTION = /^(\d+)\s*\/\s*(\d+)$/;
const DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

function invalid(error) {
  return { ok: false, empty: false, value: null, error };
}

/**
 * parseInches("24 1/2") -> { ok: true, value: 24.5 }
 * Blank input returns { ok: false, empty: true } so callers can tell "missing"
 * apart from "wrong". allowZero lets kerf and trim accept 0.
 */
export function parseInches(input, { allowZero = false } = {}) {
  if (input === null || input === undefined) return { ok: false, empty: true, value: null, error: null };
  let text = String(input)
    .replace(/[\u2044\u2215]/g, "/")
    .replace(/["'”“]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text === "") return { ok: false, empty: true, value: null, error: null };
  text = text.replace(/\s*(?:in|inch|inches)\.?$/i, "").trim();

  const belowZero = allowZero ? (v) => v < 0 : (v) => v <= 0;
  const rangeError = allowZero ? "Size cannot be negative" : "Size must be greater than zero";

  let match;
  if ((match = MIXED_SPACE.exec(text)) || (match = MIXED_DASH.exec(text))) {
    const whole = Number(match[1]);
    const numerator = Number(match[2]);
    const denominator = Number(match[3]);
    if (denominator === 0) return invalid("Denominator cannot be zero");
    const value = whole + numerator / denominator;
    if (belowZero(value)) return invalid(rangeError);
    return { ok: true, empty: false, value, error: null };
  }
  if ((match = PLAIN_FRACTION.exec(text))) {
    const numerator = Number(match[1]);
    const denominator = Number(match[2]);
    if (denominator === 0) return invalid("Denominator cannot be zero");
    const value = numerator / denominator;
    if (belowZero(value)) return invalid(rangeError);
    return { ok: true, empty: false, value, error: null };
  }
  if (DECIMAL.test(text)) {
    const value = Number(text);
    if (!Number.isFinite(value)) return invalid("Not a number");
    if (belowZero(value)) return invalid(rangeError);
    return { ok: true, empty: false, value, error: null };
  }
  return invalid("Use inches: 24, 24.5, 1/2 or 24 1/2");
}

/**
 * Display text for a measurement. Exact 1/16 fractions print as fractions
 * ("20 7/8"), anything else prints as the decimal that was entered — a size is
 * never printed as a rounded fraction it is not.
 */
export function formatInches(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const sixteenths = Math.round(value * 16);
  if (Math.abs(value * 16 - sixteenths) < 1e-6) {
    const whole = Math.floor(sixteenths / 16);
    let remainder = sixteenths % 16;
    let denominator = 16;
    while (remainder > 0 && remainder % 2 === 0) {
      remainder /= 2;
      denominator /= 2;
    }
    if (remainder === 0) return String(whole);
    const fraction = `${remainder}/${denominator}`;
    return whole > 0 ? `${whole} ${fraction}` : fraction;
  }
  return String(Number(value.toFixed(6)));
}

/** "48x96" style label for file names — decimal, never a fraction slash. */
export function formatInchesPlain(value) {
  if (!Number.isFinite(value)) return "";
  return String(Number(value.toFixed(3)));
}