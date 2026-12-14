// Google-Forms-style helpers for the app's configurable Forms (src/pages/Forms.jsx).
//
// Stored fields keep their existing shape — { id, label, type, required, options } —
// so no entity schema change and no data migration is needed. A multiple-choice
// grid is stored as a single-choice field that also carries `rows`: one statement
// per row, with the shared `options` list as its columns. Anything a field already
// carries that this module does not know about is passed through untouched.

export const GRID_TYPE = "grid";

export const BASE_TYPES = [
  { value: "text", label: "Short answer" },
  { value: "textarea", label: "Paragraph" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Checkbox" },
];

export const BUILDER_TYPES = [...BASE_TYPES, { value: GRID_TYPE, label: "Multiple choice grid" }];

/** A grid is a single-choice field that also carries its statements. */
export const isGridField = (field) =>
  field?.type === "select" && Array.isArray(field?.rows) && field.rows.length > 0;

/** The type the builder shows for a stored field. */
export const builderTypeOf = (field) => (isGridField(field) ? GRID_TYPE : field?.type || "text");

/** Types offered for one field, plus a stored type this app does not list. */
export function typeOptionsFor(field) {
  const current = builderTypeOf(field);
  return BUILDER_TYPES.some((type) => type.value === current)
    ? BUILDER_TYPES
    : [...BUILDER_TYPES, { value: current, label: `${current} (kept as is)` }];
}

let sequence = 0;
export const newFieldId = () => `fld-${Date.now().toString(36)}-${(sequence += 1)}`;

export const newField = (builderType = "text") => ({
  id: newFieldId(),
  label: "",
  type: builderType === GRID_TYPE ? "select" : builderType,
  required: false,
  ...(builderType === GRID_TYPE || builderType === "select" ? { options: [] } : {}),
  ...(builderType === GRID_TYPE ? { rows: ["", ""] } : {}),
});

/** Change the answer type without dropping anything else the field stores. */
export function applyType(field, builderType) {
  const next = { ...field };
  if (builderType === GRID_TYPE) {
    next.type = "select";
    next.rows = Array.isArray(field.rows) && field.rows.length ? [...field.rows] : ["", ""];
    next.options = Array.isArray(field.options) ? [...field.options] : ["", ""];
  } else if (builderType === "select") {
    next.type = "select";
    next.options = Array.isArray(field.options) ? [...field.options] : [];
    next.rows = [];
  } else {
    next.type = builderType;
  }
  return next;
}

export const duplicateField = (field) => ({
  ...field,
  id: newFieldId(),
  label: field.label ? `${field.label} (copy)` : "",
  ...(Array.isArray(field.options) ? { options: [...field.options] } : {}),
  ...(Array.isArray(field.rows) ? { rows: [...field.rows] } : {}),
});

export const blankCount = (list) =>
  (Array.isArray(list) ? list : []).filter((entry) => String(entry || "").trim()).length;

/** Problems the builder reports before it lets a form be saved. */
export function fieldIssues(fields = []) {
  const issues = [];
  fields.forEach((field, index) => {
    const name = `Question ${index + 1}`;
    if (!String(field.label || "").trim()) issues.push(`${name} needs a title.`);
    if (builderTypeOf(field) === GRID_TYPE) {
      if (!blankCount(field.rows)) issues.push(`${name} needs at least one row.`);
      if (blankCount(field.options) < 2) issues.push(`${name} needs at least two choices.`);
    } else if (field.type === "select" && !blankCount(field.options)) {
      issues.push(`${name} needs at least one option.`);
    }
  });
  return issues;
}

/** Whether one answer counts as given (a grid needs a choice on every row). */
export function isAnswered(field, value) {
  if (builderTypeOf(field) === GRID_TYPE) {
    const picked = value && typeof value === "object" ? value : {};
    const rows = (Array.isArray(field.rows) ? field.rows : []).filter((row) => String(row || "").trim());
    return rows.every((row) => String(picked[row] || "").trim() !== "");
  }
  if (field.type === "checkbox") return value === true;
  return String(value ?? "").trim() !== "";
}

/** Readable answer for the responses table and any read-only surface. */
export function formatAnswer(field, value) {
  if (value === undefined || value === null || value === "") return "—";
  if (builderTypeOf(field) === GRID_TYPE) {
    const picked = value && typeof value === "object" ? value : {};
    const rows = (Array.isArray(field.rows) ? field.rows : []).filter((row) => String(row || "").trim());
    return rows.map((row) => `${row}: ${picked[row] || "—"}`).join(" · ");
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return Object.values(value).join(" · ");
  return String(value);
}