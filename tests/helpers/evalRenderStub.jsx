// Stand-in for the app's SDK client, used only by the evaluation render check.
// Nothing here touches the network or any live record: every call is recorded.
import { templateSnapshot } from "../../base44/shared/evaluationTemplate.js";

export const calls = [];

export const stubTemplate = templateSnapshot("2026");

export const stubActiveEmployee = {
  id: "emp-1",
  full_name: "Dana Fields",
  email: "dana@example.com",
  user_email: "dana@example.com",
  position: "Face Frame",
  archived: false,
};

export const stubArchivedEmployee = {
  id: "emp-2",
  full_name: "Retired Person",
  email: "retired@example.com",
  user_email: "retired@example.com",
  position: "Build",
  archived: true,
};

const empty = { assignments: [], responses: [] };

export const stubForms = [
  {
    id: "form-eval",
    name: "Employee Evaluation",
    description: "Private annual evaluation, sent per employee.",
    fields: [],
  },
  { id: "form-other", name: "Safety Walkthrough", description: "Shop safety check", fields: [] },
];

// A configurable form holding one legacy dropdown, one multiple-choice grid and
// one stored type this app does not list. Used only to render the builder.
export const stubGenericForm = {
  id: "form-generic",
  name: "Shop Walkthrough",
  description: "Weekly area check",
  active: true,
  fields: [
    { id: "f-legacy", label: "Which area?", type: "select", required: true, options: ["Cut", "Build"] },
    {
      id: "f-grid",
      label: "Rate the areas",
      type: "select",
      required: true,
      options: ["Good", "Needs work"],
      rows: ["Cut", "Build"],
    },
    {
      id: "f-unknown",
      label: "Signature",
      type: "signature",
      required: false,
      options: ["kept"],
      meta: { version: 2 },
    },
  ],
};

// A submission stored under an older snapshot, to prove history keeps its own
// questions instead of the current template's.
export const stubOldResponse = {
  employee_name: "Dana Fields",
  cycle_label: "2025",
  template_version: 1,
  submitted_at: "2026-02-01T10:00:00.000Z",
  answers: { self_ratings: { legacy_row: "Poor" } },
  template_snapshot: {
    cycle_label: "2025",
    fields: [
      {
        key: "self_ratings",
        label: "Rate your self in following areas",
        type: "rating_matrix",
        rows: [{ key: "legacy_row", label: "Legacy Row" }],
        choices: ["Poor"],
      },
    ],
  },
};

export const base44 = {
  auth: {
    me: async () => ({ id: "u-admin", email: "admin@example.com", full_name: "Admin", role: "admin" }),
  },
  entities: {
    Employee: { list: async () => [stubActiveEmployee, stubArchivedEmployee] },
    Form: { list: async () => stubForms },
    Notification: { update: async () => ({}) },
  },
  functions: {
    invoke: async (name, payload = {}) => {
      calls.push({ name, action: payload.action });
      if (payload.action === "template") return { data: { template: stubTemplate } };
      if (payload.action === "recent" || payload.action === "list") return { data: empty };
      if (payload.action === "send") throw new Error("send must never run during render");
      if (payload.action === "save_template") {
        throw new Error("save must never run during render");
      }
      return { data: {} };
    },
  },
};