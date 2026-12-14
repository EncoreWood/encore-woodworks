// Versioned Employee Evaluation template.
// Single source of truth for the fields the employee is shown, the answers the
// server accepts, and the snapshot stored with every assignment and submission.
// Changing a question means adding a new version here — never editing what a
// past submission already recorded.

export const EVALUATION_TEMPLATE_KEY = "employee_evaluation";
export const EVALUATION_TEMPLATE_VERSION = 1;
export const EVALUATION_TITLE = "Employee Evaluation";
export const EVALUATION_DESCRIPTION =
  "Form to fill out before Employee Evaluation meeting. Please come to meeting with your data sheet, Ideas, questions, concerns you would like to talk about.";
export const DEFAULT_CYCLE_LABEL = "2026";
export const MAX_TEXT = 4000;

// Bounds for the admin template editor. Every saved revision is validated
// against these on the server, so a malformed config never reaches an employee.
export const MAX_TITLE = 120;
export const MAX_DESCRIPTION = 2000;
export const MAX_LABEL = 300;
export const MAX_HELP = 500;
export const MAX_CHOICE = 80;
export const MAX_FIELDS = 40;
export const MAX_ROWS = 30;
export const MAX_CHOICES = 8;
export const SYSTEM_IDENTITY_KEY = "employee_name";
export const KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

/** Answer types a manager may pick. `identity` is system-controlled, not offered. */
export const TEMPLATE_TYPES = ["text", "paragraph", "date", "rating_matrix", "scale"];

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

export function cleanText(value, max) {
  return String(value ?? "")
    .replace(CONTROL_CHARS, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Stored text is plain: markup in a question, help line or choice is refused. */
export function hasMarkup(value) {
  return /[<>]/.test(String(value ?? ""));
}

const cloneField = (field) => ({
  ...field,
  ...(Array.isArray(field?.rows) ? { rows: field.rows.map((row) => ({ ...row })) } : {}),
  ...(Array.isArray(field?.choices) ? { choices: [...field.choices] } : {}),
});

/** Stable question key for a new question, unique within the template. */
export function slugKey(label, taken = new Set()) {
  const slug = cleanText(label, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 36);
  const base = /^[a-z]/.test(slug) ? slug : `q_${slug || "question"}`;
  let candidate = base;
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `${base}_${n}`;
    n += 1;
  }
  return candidate;
}

export const RATING_CHOICES = [
  "Exceeds Expectations",
  "Meets Expectations",
  "Needs Improvement",
  "Poor",
];

export const RATING_ROWS = [
  { key: "job_knowledge", label: "Job Knowledge" },
  { key: "productivity", label: "Productivity" },
  { key: "enthusiasm", label: "Enthusiasm" },
  { key: "problem_solving", label: "Problem Solving" },
  { key: "quality_of_work", label: "Quality of work" },
  { key: "communication", label: "Communication" },
  { key: "teamwork", label: "Teamwork/ Help in other areas" },
  { key: "accept_help", label: "Willing to Accept Help from others" },
  { key: "desire_to_improve", label: "Desire to improve" },
  { key: "lean_area", label: "Lean Area" },
  { key: "punctuality", label: "Punctuality" },
  { key: "attendance", label: "Attendance" },
  { key: "extra_mile", label: "Going the extra mile" },
];

export const EVALUATION_FIELDS = [
  { key: "employee_name", label: "Employee Name", type: "identity", required: true },
  { key: "date", label: "Date", type: "date", required: true },
  { key: "position_area", label: "Position/ Area", type: "text", required: true },
  {
    key: "self_ratings",
    label: "Rate your self in following areas",
    type: "rating_matrix",
    required: true,
    choices: RATING_CHOICES,
    rows: RATING_ROWS,
  },
  { key: "goals", label: "{cycle_label} Goals", type: "paragraph", required: true },
  {
    key: "why_part_of_encore",
    label: "Why are you a part of Encore? Where do you see yourself growing with the company?",
    type: "paragraph",
    required: true,
  },
  { key: "motivation", label: "What motivates you/What do you want?", type: "text", required: true },
  {
    key: "passions",
    label: "What are two things you are passionate about/enjoy?",
    type: "text",
    required: true,
  },
  {
    key: "personal_improvement",
    label: "What Do you want to improve Personally?",
    type: "paragraph",
    required: true,
  },
  {
    key: "company_improvement",
    label: "Where do you want to see improvement in the company?",
    type: "paragraph",
    required: true,
  },
  {
    key: "enjoyment_scale",
    label: "Scale of 1-5 How much do you enjoy working with Encore",
    type: "scale",
    required: true,
    min: 1,
    max: 5,
  },
  {
    key: "additional_comments",
    label: "Additional Comments (Topics you want to make sure are talked about in meeting)",
    type: "paragraph",
    required: false,
  },
];

/** The immutable starting point: the original Google Form questions, version 1. */
export function builtinTemplate() {
  return {
    key: EVALUATION_TEMPLATE_KEY,
    version: EVALUATION_TEMPLATE_VERSION,
    title: EVALUATION_TITLE,
    description: EVALUATION_DESCRIPTION,
    fields: EVALUATION_FIELDS.map(cloneField),
    source: "builtin",
  };
}

/** The employee identity question is fixed: the app fills it, never the client. */
export const SYSTEM_IDENTITY_FIELD = cloneField(
  EVALUATION_FIELDS.find((field) => field.type === "identity")
);

/** Newest stored revision wins; no stored revision means the built-in template. */
export function currentTemplateFrom(revisions) {
  const list = Array.isArray(revisions)
    ? revisions.filter((row) => row && Array.isArray(row.fields) && row.fields.length > 0)
    : [];
  if (list.length === 0) return builtinTemplate();
  const latest = list.reduce(
    (best, row) => ((Number(row.version) || 0) > (Number(best.version) || 0) ? row : best),
    list[0]
  );
  return {
    key: latest.template_key || EVALUATION_TEMPLATE_KEY,
    version: Number(latest.version) || EVALUATION_TEMPLATE_VERSION,
    title: latest.title || EVALUATION_TITLE,
    description: latest.description || "",
    fields: latest.fields.map(cloneField),
    source: "stored",
    revision_id: latest.id || "",
    saved_at: latest.created_date || latest.updated_date || null,
    saved_by: latest.saved_by || "",
  };
}

/**
 * Server-side guard for a saved revision. Anything the editor sends is rebuilt
 * here from a known shape: unknown types, blank labels, markup, broken grids
 * and out-of-range scales are refused, and the system identity question is
 * always re-inserted first with its own key and type so a roster value or a
 * client payload can never displace it.
 */
export function normalizeTemplate(input) {
  const errors = [];
  const title = cleanText(input?.title, MAX_TITLE);
  const description = cleanText(input?.description, MAX_DESCRIPTION);
  if (!title) errors.push("The template needs a title.");
  if (hasMarkup(title) || hasMarkup(description)) {
    errors.push("The title and instructions cannot contain < or >.");
  }

  const rawFields = Array.isArray(input?.fields) ? input.fields : [];
  if (rawFields.length === 0) errors.push("Add at least one question.");
  if (rawFields.length > MAX_FIELDS) {
    errors.push(`A template can hold at most ${MAX_FIELDS} questions.`);
  }

  const fields = [{ ...SYSTEM_IDENTITY_FIELD }];
  const taken = new Set([SYSTEM_IDENTITY_FIELD.key]);

  for (const raw of rawFields.slice(0, MAX_FIELDS)) {
    // The identity question is not editable and cannot be redefined by key.
    if (raw?.type === "identity" || raw?.key === SYSTEM_IDENTITY_KEY) continue;

    const label = cleanText(raw?.label, MAX_LABEL);
    const help = cleanText(raw?.help, MAX_HELP);
    const type = TEMPLATE_TYPES.includes(raw?.type) ? raw.type : "";

    if (!type) {
      errors.push(`"${label || "A question"}" has an unsupported answer type.`);
      continue;
    }
    if (!label) {
      errors.push("Every question needs a label.");
      continue;
    }
    if (hasMarkup(label) || hasMarkup(help)) {
      errors.push(`"${label}" cannot contain < or >.`);
      continue;
    }

    const key =
      KEY_PATTERN.test(raw?.key || "") && !taken.has(raw.key)
        ? raw.key
        : slugKey(label, taken);
    taken.add(key);

    const field = { key, label, type, required: Boolean(raw?.required) };
    if (help) field.help = help;

    if (type === "rating_matrix") {
      const rows = [];
      const rowKeys = new Set();
      for (const row of (Array.isArray(raw?.rows) ? raw.rows : []).slice(0, MAX_ROWS)) {
        const rowLabel = cleanText(row?.label, MAX_LABEL);
        if (!rowLabel) continue;
        if (hasMarkup(rowLabel)) {
          errors.push(`A rating row in "${label}" cannot contain < or >.`);
          continue;
        }
        const rowKey =
          KEY_PATTERN.test(row?.key || "") && !rowKeys.has(row.key)
            ? row.key
            : slugKey(rowLabel, rowKeys);
        rowKeys.add(rowKey);
        rows.push({ key: rowKey, label: rowLabel });
      }
      const choices = [];
      for (const choice of (Array.isArray(raw?.choices) ? raw.choices : []).slice(0, MAX_CHOICES)) {
        const choiceText = cleanText(choice, MAX_CHOICE);
        if (!choiceText || choices.includes(choiceText)) continue;
        if (hasMarkup(choiceText)) {
          errors.push(`An answer choice in "${label}" cannot contain < or >.`);
          continue;
        }
        choices.push(choiceText);
      }
      if (rows.length === 0) errors.push(`"${label}" needs at least one rating row.`);
      if (choices.length < 2) errors.push(`"${label}" needs at least two answer choices.`);
      field.rows = rows;
      field.choices = choices;
    }

    if (type === "scale") {
      const min = Math.min(Math.max(Number(raw?.min) || 1, 1), 10);
      const max = Math.min(Math.max(Number(raw?.max) || 5, 1), 10);
      if (min >= max) errors.push(`"${label}" needs a maximum above its minimum.`);
      field.min = min;
      field.max = max;
    }

    fields.push(field);
  }

  return {
    ok: errors.length === 0,
    errors,
    template: { title, description, fields },
  };
}

/** Frozen copy of the template, stored with an assignment or a submission. */
export function templateSnapshot(cycleLabel = DEFAULT_CYCLE_LABEL, template = null) {
  const source =
    template && Array.isArray(template.fields) && template.fields.length > 0
      ? template
      : builtinTemplate();
  return {
    key: source.key || EVALUATION_TEMPLATE_KEY,
    version: Number(source.version) || EVALUATION_TEMPLATE_VERSION,
    title: source.title || EVALUATION_TITLE,
    description: source.description ?? EVALUATION_DESCRIPTION,
    cycle_label: cycleLabel,
    fields: source.fields.map(cloneField),
  };
}

/**
 * Server-side answer check. Only known field keys survive, ratings must be one
 * of the four original choices, and every required field must carry a value.
 */
export function normalizeAnswers(raw, fields = EVALUATION_FIELDS) {
  const input = raw && typeof raw === "object" ? raw : {};
  const list = Array.isArray(fields) && fields.length > 0 ? fields : EVALUATION_FIELDS;
  const value = {};
  const errors = [];

  for (const field of list) {
    // The employee's name is never taken from the client — it comes from the
    // Employee record the signed-in account is matched to.
    if (field.type === "identity" || field.key === SYSTEM_IDENTITY_KEY) continue;

    if (field.type === "rating_matrix") {
      const picked = input[field.key] && typeof input[field.key] === "object" ? input[field.key] : {};
      const out = {};
      const choices = Array.isArray(field.choices) ? field.choices : RATING_CHOICES;
      const rows = Array.isArray(field.rows) ? field.rows : [];
      for (const row of rows) {
        const choice = picked[row.key];
        if (choices.includes(choice)) out[row.key] = choice;
      }
      if (rows.length === 0 || Object.keys(out).length !== rows.length) errors.push(field.label);
      value[field.key] = out;
      continue;
    }

    if (field.type === "scale") {
      const min = Number.isInteger(field.min) ? field.min : 1;
      const max = Number.isInteger(field.max) ? field.max : 5;
      const number = Number(input[field.key]);
      if (Number.isInteger(number) && number >= min && number <= max) value[field.key] = number;
      else errors.push(field.label);
      continue;
    }

    if (field.type === "date") {
      const text = String(input[field.key] ?? "").trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(text)) value[field.key] = text;
      else if (field.required) errors.push(field.label);
      continue;
    }

    const text = String(input[field.key] ?? "").trim().slice(0, MAX_TEXT);
    if (text) value[field.key] = text;
    else if (field.required) errors.push(field.label);
  }

  return { value, errors };
}

/** A stored snapshot may predate the current template, so read it defensively. */
export function fieldsFromSnapshot(snapshot) {
  const fields = snapshot?.fields;
  return Array.isArray(fields) && fields.length ? fields : EVALUATION_FIELDS;
}