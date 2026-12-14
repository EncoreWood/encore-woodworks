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