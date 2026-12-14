// Draft helpers for the admin template editor. The server re-validates every
// save, so these checks only keep the editor honest before it asks.

export const MAX_FIELDS = 40;

export const QUESTION_TYPES = [
  { value: "text", label: "Short answer" },
  { value: "paragraph", label: "Long answer" },
  { value: "date", label: "Date" },
  { value: "rating_matrix", label: "Rating grid" },
  { value: "scale", label: "Number scale" },
];

/** The employee identity question is filled by the app and is not editable. */
export const isSystemField = (field) => field?.type === "identity";

export const blankRow = () => ({ key: "", label: "" });

export const newQuestion = (type = "text") => ({
  key: "",
  label: "",
  help: "",
  type,
  required: false,
  ...(type === "rating_matrix" ? { rows: [blankRow(), blankRow()], choices: ["", ""] } : {}),
  ...(type === "scale" ? { min: 1, max: 5 } : {}),
});

export const draftFrom = (template) => ({
  title: template?.title || "",
  description: template?.description || "",
  fields: (template?.fields || []).map((field) => ({
    ...field,
    help: field.help || "",
    ...(Array.isArray(field.rows) ? { rows: field.rows.map((row) => ({ ...row })) } : {}),
    ...(Array.isArray(field.choices) ? { choices: [...field.choices] } : {}),
  })),
});

/** A copy starts with fresh keys so the server can mint new stable ones. */
export const duplicateQuestion = (field) => ({
  ...newQuestion(field.type),
  label: field.label ? `${field.label} (copy)` : "",
  help: field.help || "",
  required: Boolean(field.required),
  ...(Array.isArray(field.rows) ? { rows: field.rows.map((row) => ({ ...row, key: "" })) } : {}),
  ...(Array.isArray(field.choices) ? { choices: [...field.choices] } : {}),
  ...(field.type === "scale" ? { min: field.min ?? 1, max: field.max ?? 5 } : {}),
});

export function draftIssues(draft) {
  const issues = [];
  if (!draft) return issues;
  if (!String(draft.title || "").trim()) issues.push("Add a template title.");
  if (!draft.fields.length) issues.push("Add at least one question.");
  if (draft.fields.length > MAX_FIELDS) issues.push(`Keep it to ${MAX_FIELDS} questions or fewer.`);

  draft.fields.forEach((field, index) => {
    if (isSystemField(field)) return;
    const name = `Question ${index + 1}`;
    if (!String(field.label || "").trim()) issues.push(`${name} needs a label.`);
    if (field.type === "rating_matrix") {
      const rows = (field.rows || []).filter((row) => String(row.label || "").trim());
      const choices = (field.choices || []).filter((choice) => String(choice || "").trim());
      if (!rows.length) issues.push(`${name} needs at least one rating row.`);
      if (choices.length < 2) issues.push(`${name} needs at least two answer choices.`);
    }
    if (field.type === "scale" && !(Number(field.max) > Number(field.min))) {
      issues.push(`${name} needs a maximum above its minimum.`);
    }
  });

  return issues;
}