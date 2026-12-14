import { getSizeBreakdown } from "./missingItemSizes.js";

const trim = (v) => (v == null ? "" : String(v).trim());
const WHOLE = /^[1-9]\d*$/;

// The only fields an edit may write. The card link, identifiers, attachments,
// audit metadata, status and archive state are never part of the payload.
export const EDITABLE_FIELDS = [
  "item_description", "quantity", "size_breakdown", "width", "length", "material", "finish", "description",
];

// Distinct non-empty dimension values joined the way the records already store them
export function joinDims(rows, key) {
  const values = [...new Set(rows.map(r => trim(r[key])).filter(Boolean))];
  return values.length ? values.join(" & ") : null;
}

/**
 * Build the update payload for exactly one missing record from the edit form.
 * Exact strings are kept as typed (no fraction → decimal conversion); with a
 * breakdown the total is always the sum of the size rows.
 */
export function buildEditPayload(form, item) {
  const errors = {};
  const name = trim(form?.name);
  if (!name) errors.name = "Enter what is missing.";

  const payload = { item_description: name };
  const breakdown = getSizeBreakdown(item);

  if (breakdown) {
    const rows = (form?.rows || []).map(r => ({ qty: trim(r.qty), width: trim(r.width), length: trim(r.length) }));
    if (rows.length === 0) errors.rows = "Keep at least one size.";

    const rowErrors = {};
    rows.forEach((r, i) => {
      if (!WHOLE.test(r.qty)) rowErrors[i] = "Whole pieces, 1 or more.";
      else if (!r.width && !r.length) rowErrors[i] = "Add a width or length.";
    });
    if (Object.keys(rowErrors).length > 0) errors.rowErrors = rowErrors;

    payload.size_breakdown = rows.map(r => ({
      qty: Number(r.qty) || 0,
      width: r.width || null,
      length: r.length || null,
    }));
    payload.quantity = rows.reduce((s, r) => s + (Number(r.qty) || 0), 0);
    payload.width = joinDims(rows, "width");
    payload.length = joinDims(rows, "length");
  } else {
    // Legacy record: sizes are free text, saved exactly as typed
    const qty = trim(form?.quantity);
    if (qty !== "" && !WHOLE.test(qty)) errors.quantity = "Whole pieces, 1 or more, or leave blank.";
    payload.quantity = qty === "" ? null : Number(qty);
    payload.width = trim(form?.width) || null;
    payload.length = trim(form?.length) || null;
  }

  payload.material = trim(form?.material) || null;
  payload.finish = trim(form?.finish) || null;
  payload.description = trim(form?.description) || null;

  return { ok: Object.keys(errors).length === 0, errors, payload };
}