// Google-Forms-style helpers for the app's configurable Forms (src/pages/Forms.jsx).
//
// The Form entity stores a field as { id, label, type, required, options }, and the
// platform stores ONLY the properties an entity schema declares (create / update
// entity record docs). A grid therefore cannot carry an extra `rows` key: it would
// be dropped on save. Instead the whole grid is stored losslessly inside the one
// declared array of strings, as a single prefixed JSON entry:
//
//   options: ['grid::{"rows":["Cut","Build"],"columns":["Good","Needs work"]}']
//
// A plain dropdown keeps its plain string options exactly as before, so every
// existing definition still reads the same. Anything a field already carries that
// this module does not know about is passed through untouched.

export const GRID_TYPE = "grid";
export const GRID_PREFIX = "grid::";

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

/** The grid stored inside one field, or null when the field is not a grid. */
export function readGrid(field) {
  if (field?.type !== "select") return null;
  const options = Array.isArray(field.options) ? field.options : [];
  if (options.length !== 1 || typeof options[0] !== "string" || !options[0].startsWith(GRID_PREFIX)) {
    return null;
  }
  try {
    const stored = JSON.parse(options[0].slice(GRID_PREFIX.length));
    if (!Array.isArray(stored?.rows) || !Array.isArray(stored?.columns)) return null;
    return {
      rows: stored.rows.map((row) => String(row ?? "")),
      columns: stored.columns.map((column) => String(column ?? "")),
    };
  } catch {
    return null;
  }
}

/** The single declared option value that carries a whole grid. */
export const encodeGrid = (rows, columns) =>
  GRID_PREFIX + JSON.stringify({ rows: [...rows], columns: [...columns] });

/** Write a grid into a field without touching anything else the field stores. */
export const writeGrid = (field, { rows, columns }) => ({
  ...field,
  type: "select",
  options: [encodeGrid(rows, columns)],
});

export const isGridField = (field) => readGrid(field) !== null;

export const gridRows = (field) => readGrid(field)?.rows ?? [];

export const gridColumns = (field) => readGrid(field)?.columns ?? [];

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

export function newField(builderType = "text") {
  const field = {
    id: newFieldId(),
    label: "",
    type: builderType === GRID_TYPE ? "select" : builderType,
    required: false,
  };
  if (builderType === GRID_TYPE) return writeGrid(field, { rows: ["", ""], columns: ["", ""] });
  if (builderType === "select") return { ...field, options: [] };
  return field;
}

/** Change the answer type without dropping anything else the field stores. */
export function applyType(field, builderType) {
  const grid = readGrid(field);
  const plainOptions = !grid && Array.isArray(field.options) ? [...field.options] : [];
  const next = { ...field };
  delete next.rows;

  if (builderType === GRID_TYPE) {
    return writeGrid(next, {
      rows: grid ? grid.rows : ["", ""],
      columns: grid ? grid.columns : plainOptions.length ? plainOptions : ["", ""],
    });
  }
  if (builderType === "select") {
    return { ...next, type: "select", options: grid ? grid.columns : plainOptions };
  }
  return { ...next, type: builderType, ...(grid ? { options: grid.columns } : {}) };
}

export const duplicateField = (field) => ({
  ...field,
  id: newFieldId(),
  label: field.label ? `${field.label} (copy)` : "",
  ...(Array.isArray(field.options) ? { options: [...field.options] } : {}),
});

export const blankCount = (list) =>
  (Array.isArray(list) ? list : []).filter((entry) => String(entry || "").trim()).length;

/** Problems the builder reports before it lets a form be saved. */
export function fieldIssues(fields = []) {
  const issues = [];
  fields.forEach((field, index) => {
    const name = `Question ${index + 1}`;
    if (!String(field.label || "").trim()) issues.push(`${name} needs a title.`);
    if (isGridField(field)) {
      if (!blankCount(gridRows(field))) issues.push(`${name} needs at least one row.`);
      if (blankCount(gridColumns(field)) < 2) issues.push(`${name} needs at least two choices.`);
    } else if (field.type === "select" && !blankCount(field.options)) {
      issues.push(`${name} needs at least one option.`);
    }
  });
  return issues;
}

/** Whether one answer counts as given (a grid needs a choice on every row). */
export function isAnswered(field, value) {
  if (isGridField(field)) {
    const picked = value && typeof value === "object" ? value : {};
    const rows = gridRows(field).filter((row) => String(row || "").trim());
    return rows.every((row) => String(picked[row] || "").trim() !== "");
  }
  if (field.type === "checkbox") return value === true;
  return String(value ?? "").trim() !== "";
}

/** Readable answer for the responses table and any read-only surface. */
export function formatAnswer(field, value) {
  if (value === undefined || value === null || value === "") return "—";
  if (isGridField(field)) {
    const picked = value && typeof value === "object" ? value : {};
    const rows = gridRows(field).filter((row) => String(row || "").trim());
    return rows.map((row) => `${row}: ${picked[row] || "—"}`).join(" · ");
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return Object.values(value).join(" · ");
  return String(value);
}