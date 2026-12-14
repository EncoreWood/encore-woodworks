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

/** Frozen copy of the template, stored with an assignment or a submission. */
export function templateSnapshot(cycleLabel = DEFAULT_CYCLE_LABEL) {
  return {
    key: EVALUATION_TEMPLATE_KEY,
    version: EVALUATION_TEMPLATE_VERSION,
    title: EVALUATION_TITLE,
    description: EVALUATION_DESCRIPTION,
    cycle_label: cycleLabel,
    fields: EVALUATION_FIELDS.map((field) => ({
      ...field,
      ...(field.rows ? { rows: field.rows.map((row) => ({ ...row })) } : {}),
    })),
  };
}

/**
 * Server-side answer check. Only known field keys survive, ratings must be one
 * of the four original choices, and every required field must carry a value.
 */
export function normalizeAnswers(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const value = {};
  const errors = [];

  for (const field of EVALUATION_FIELDS) {
    // The employee's name is never taken from the client — it comes from the
    // Employee record the signed-in account is matched to.
    if (field.key === "employee_name") continue;

    if (field.type === "rating_matrix") {
      const picked = input[field.key] && typeof input[field.key] === "object" ? input[field.key] : {};
      const out = {};
      for (const row of field.rows) {
        const choice = picked[row.key];
        if (RATING_CHOICES.includes(choice)) out[row.key] = choice;
      }
      if (Object.keys(out).length !== field.rows.length) errors.push(field.label);
      value[field.key] = out;
      continue;
    }

    if (field.type === "scale") {
      const number = Number(input[field.key]);
      if (Number.isInteger(number) && number >= 1 && number <= 5) value[field.key] = number;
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