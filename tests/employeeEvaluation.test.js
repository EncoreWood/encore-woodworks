// Employee Evaluation workflow — synthetic, role-scoped tests.
//
//   node --import ./tests/helpers/register.mjs --test tests/employeeEvaluation.test.js
//
// The real admin and employee handlers run unchanged against an in-memory
// client. No live employee, assignment, answer or notification is touched.

import test from "node:test";
import assert from "node:assert/strict";
import adminHandler from "../base44/functions/employeeEvaluationAdmin/entry.ts";
import selfHandler from "../base44/functions/employeeEvaluationSelf/entry.ts";
import { runEvaluation } from "./helpers/evaluationMock.mjs";
import { RATING_ROWS, EVALUATION_FIELDS } from "../base44/shared/evaluationTemplate.js";

const admin = { id: "user_admin", email: "boss@encore.test", role: "admin", full_name: "Boss" };
const crew = { id: "user_sean", email: "sean@encore.test", role: "user", full_name: "Sean" };
const coworker = { id: "user_ben", email: "ben@encore.test", role: "user", full_name: "Ben" };

const roster = [
  { id: "emp_sean", full_name: "Sean Miller", email: "sean@encore.test", user_email: "sean@encore.test", position: "Build", archived: false },
  { id: "emp_ben", full_name: "Ben Hunt", email: "ben@encore.test", user_email: "ben@encore.test", position: "Cut", archived: false },
  { id: "emp_ghost", full_name: "Ghost Writer", email: "ghost@encore.test", archived: false },
  { id: "emp_old", full_name: "Old Timer", email: "old@encore.test", user_email: "old@encore.test", archived: true },
];

const accounts = [
  { id: "user_admin", email: "boss@encore.test" },
  { id: "user_sean", email: "sean@encore.test" },
  { id: "user_ben", email: "ben@encore.test" },
  { id: "user_old", email: "old@encore.test" },
];

const base = { employees: roster, users: accounts };

const fullAnswers = () => ({
  date: "2026-12-14",
  position_area: "Build",
  self_ratings: Object.fromEntries(RATING_ROWS.map((row) => [row.key, "Meets Expectations"])),
  goals: "Lead the build bench",
  why_part_of_encore: "The craft and the people",
  motivation: "Doing clean work",
  passions: "Joinery, coaching",
  personal_improvement: "Patience under pressure",
  company_improvement: "Clearer scheduling",
  enjoyment_scale: 4,
  additional_comments: "Would like to talk about shop hours",
});

async function sendFor(employeeId, user = admin, cycle = "2026") {
  return runEvaluation(adminHandler, { ...base, user }, { action: "send", employee_id: employeeId, cycle_label: cycle });
}

test("template keeps the 12 fields and all 13 rating rows", async () => {
  const res = await runEvaluation(adminHandler, { ...base, user: admin }, { action: "template" });
  assert.equal(res.status, 200);
  const { fields } = res.body.template;
  assert.equal(fields.length, 12);
  const matrix = fields.find((f) => f.type === "rating_matrix");
  assert.equal(matrix.rows.length, 13);
  assert.deepEqual(matrix.choices, ["Exceeds Expectations", "Meets Expectations", "Needs Improvement", "Poor"]);
  const goals = fields.find((f) => f.key === "goals");
  assert.equal(goals.label, "{cycle_label} Goals");
});

test("a non-admin cannot read the template or send anything", async () => {
  const read = await runEvaluation(adminHandler, { ...base, user: crew }, { action: "template" });
  assert.equal(read.status, 403);
  const send = await sendFor("emp_sean", crew);
  assert.equal(send.status, 403);
  assert.equal(send.writes.length, 0);
});

test("sending delivers to the employee's own account and confirms it", async () => {
  const res = await sendFor("emp_sean");
  assert.equal(res.status, 200);
  assert.equal(res.body.assignment.status, "sent");
  assert.equal(res.body.delivered_to, "sean@encore.test");
  assert.ok(res.body.assignment.notification_id);

  const notices = res.data.Notification;
  assert.equal(notices.length, 1);
  assert.equal(notices[0].user_email, "sean@encore.test");
  assert.equal(notices[0].kind, "evaluation");
  assert.equal(notices[0].action, `evaluation:${res.body.assignment.id}`);
  assert.equal(notices[0].page, "EmployeeEvaluation");
});

test("an employee with no app account fails closed and writes nothing", async () => {
  const res = await sendFor("emp_ghost");
  assert.equal(res.status, 409);
  assert.match(res.body.error, /No app account/);
  assert.equal(res.writes.length, 0);
});

test("an archived employee is refused", async () => {
  const res = await sendFor("emp_old");
  assert.equal(res.status, 409);
  assert.equal(res.writes.length, 0);
});

test("retrying the same cycle reuses the assignment instead of sending twice", async () => {
  const first = await sendFor("emp_sean");
  const again = await runEvaluation(
    adminHandler,
    { ...base, user: admin, assignments: first.data.EvaluationAssignment, notifications: first.data.Notification },
    { action: "send", employee_id: "emp_sean", cycle_label: "2026" }
  );
  assert.equal(again.status, 200);
  assert.equal(again.body.duplicate, true);
  assert.equal(again.data.EvaluationAssignment.length, 1);
  assert.equal(again.data.Notification.length, 1);
});

test("a later cycle is a separate evaluation", async () => {
  const first = await sendFor("emp_sean");
  const next = await runEvaluation(
    adminHandler,
    { ...base, user: admin, assignments: first.data.EvaluationAssignment, notifications: first.data.Notification },
    { action: "send", employee_id: "emp_sean", cycle_label: "2027" }
  );
  assert.equal(next.status, 200);
  assert.equal(next.body.duplicate, undefined);
  assert.equal(next.data.EvaluationAssignment.length, 2);
});

test("the assigned employee opens their own evaluation with no roster attached", async () => {
  const sent = await sendFor("emp_sean");
  const id = sent.body.assignment.id;
  const res = await runEvaluation(
    selfHandler,
    { ...base, user: crew, assignments: sent.data.EvaluationAssignment },
    { action: "open", assignment_id: id }
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.employee.full_name, "Sean Miller");
  assert.equal(res.body.template.fields.length, 12);
  assert.equal(res.body.template.fields.find((f) => f.type === "rating_matrix").rows.length, 13);
  assert.equal(res.body.assignment.cycle_label, "2026");
  assert.equal(JSON.stringify(res.body).includes("Ben Hunt"), false);
});

test("a coworker is denied and sees no answers", async () => {
  const sent = await sendFor("emp_sean");
  const res = await runEvaluation(
    selfHandler,
    { ...base, user: coworker, assignments: sent.data.EvaluationAssignment },
    { action: "open", assignment_id: sent.body.assignment.id }
  );
  assert.equal(res.status, 403);
  assert.equal(res.body.reason, "not_yours");
  assert.equal(JSON.stringify(res.body).includes("Sean"), false);
});

test("an account with no employee record, or an archived one, is denied", async () => {
  const sent = await sendFor("emp_sean");
  const stranger = { id: "user_x", email: "stranger@encore.test", role: "user" };
  const unmapped = await runEvaluation(
    selfHandler,
    { ...base, user: stranger, assignments: sent.data.EvaluationAssignment },
    { action: "open", assignment_id: sent.body.assignment.id }
  );
  assert.equal(unmapped.status, 403);
  assert.equal(unmapped.body.reason, "unmapped");

  const archivedUser = { id: "user_old", email: "old@encore.test", role: "user" };
  const stale = await runEvaluation(
    selfHandler,
    { ...base, user: archivedUser, assignments: sent.data.EvaluationAssignment },
    { action: "open", assignment_id: sent.body.assignment.id }
  );
  assert.equal(stale.status, 403);
  assert.equal(stale.body.reason, "unmapped");
});

test("a shared mailbox across two active employees is ambiguous and refused", async () => {
  const shared = [
    ...roster,
    { id: "emp_twin", full_name: "Sean Twin", email: "sean@encore.test", user_email: "sean@encore.test", archived: false },
  ];
  const sent = await sendFor("emp_sean");
  const res = await runEvaluation(
    selfHandler,
    { employees: shared, users: accounts, user: crew, assignments: sent.data.EvaluationAssignment },
    { action: "open", assignment_id: sent.body.assignment.id }
  );
  assert.equal(res.status, 403);
  assert.equal(res.body.reason, "ambiguous");
});

test("a missing or unknown assignment reveals nothing", async () => {
  const blank = await runEvaluation(selfHandler, { ...base, user: crew }, { action: "open" });
  assert.equal(blank.status, 400);
  const unknown = await runEvaluation(
    selfHandler,
    { ...base, user: crew },
    { action: "open", assignment_id: "000000000000000000000000" }
  );
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.reason, "not_found");
});

test("submitting stores every answer against the stable ids", async () => {
  const sent = await sendFor("emp_sean");
  const id = sent.body.assignment.id;
  const res = await runEvaluation(
    selfHandler,
    { ...base, user: crew, assignments: sent.data.EvaluationAssignment },
    { action: "submit", assignment_id: id, answers: fullAnswers() }
  );
  assert.equal(res.status, 200);
  const response = res.body.response;
  assert.equal(response.employee_id, "emp_sean");
  assert.equal(response.assignment_id, id);
  assert.equal(response.template_version, 1);
  assert.equal(response.employee_name, "Sean Miller");
  assert.equal(response.answers.employee_name, "Sean Miller");
  assert.equal(Object.keys(response.answers.self_ratings).length, 13);
  assert.equal(response.answers.enjoyment_scale, 4);
  assert.ok(response.template_snapshot.fields.length === 12);

  const assignment = res.data.EvaluationAssignment[0];
  assert.equal(assignment.status, "submitted");
  assert.ok(assignment.submitted_at);
});

test("a retry of an accepted submission returns it instead of duplicating", async () => {
  const sent = await sendFor("emp_sean");
  const id = sent.body.assignment.id;
  const first = await runEvaluation(
    selfHandler,
    { ...base, user: crew, assignments: sent.data.EvaluationAssignment },
    { action: "submit", assignment_id: id, answers: fullAnswers() }
  );
  const retry = await runEvaluation(
    selfHandler,
    {
      ...base,
      user: crew,
      assignments: first.data.EvaluationAssignment,
      responses: first.data.EvaluationResponse,
    },
    { action: "submit", assignment_id: id, answers: fullAnswers() }
  );
  assert.equal(retry.status, 200);
  assert.equal(retry.body.already_submitted, true);
  assert.equal(retry.body.response.id, first.body.response.id);
  assert.equal(retry.data.EvaluationResponse.length, 1);
});

test("an incomplete submission is refused and nothing is stored", async () => {
  const sent = await sendFor("emp_sean");
  const answers = fullAnswers();
  delete answers.goals;
  answers.enjoyment_scale = 9;
  const res = await runEvaluation(
    selfHandler,
    { ...base, user: crew, assignments: sent.data.EvaluationAssignment },
    { action: "submit", assignment_id: sent.body.assignment.id, answers }
  );
  assert.equal(res.status, 400);
  assert.equal(res.data.EvaluationResponse.length, 0);
  assert.equal(res.data.EvaluationAssignment[0].status, "sent");
});

test("a coworker cannot submit to someone else's evaluation", async () => {
  const sent = await sendFor("emp_sean");
  const res = await runEvaluation(
    selfHandler,
    { ...base, user: coworker, assignments: sent.data.EvaluationAssignment },
    { action: "submit", assignment_id: sent.body.assignment.id, answers: fullAnswers() }
  );
  assert.equal(res.status, 403);
  assert.equal(res.data.EvaluationResponse.length, 0);
});

test("an undelivered evaluation cannot be opened or submitted", async () => {
  const failed = {
    id: "assign_failed",
    employee_id: "emp_sean",
    cycle_label: "2026",
    status: "delivery_failed",
    template_version: 1,
  };
  const open = await runEvaluation(selfHandler, { ...base, user: crew, assignments: [failed] }, { action: "open", assignment_id: "assign_failed" });
  assert.equal(open.status, 409);
  const submit = await runEvaluation(
    selfHandler,
    { ...base, user: crew, assignments: [failed] },
    { action: "submit", assignment_id: "assign_failed", answers: fullAnswers() }
  );
  assert.equal(submit.status, 409);
});

test("the admin list returns full answers only for the requested employee", async () => {
  const sent = await sendFor("emp_sean");
  const submitted = await runEvaluation(
    selfHandler,
    { ...base, user: crew, assignments: sent.data.EvaluationAssignment },
    { action: "submit", assignment_id: sent.body.assignment.id, answers: fullAnswers() }
  );
  const list = await runEvaluation(
    adminHandler,
    {
      ...base,
      user: admin,
      assignments: submitted.data.EvaluationAssignment,
      responses: submitted.data.EvaluationResponse,
    },
    { action: "list", employee_id: "emp_sean" }
  );
  assert.equal(list.status, 200);
  assert.equal(list.body.assignments.length, 1);
  assert.equal(list.body.responses.length, 1);
  assert.equal(list.body.responses[0].answers.goals, "Lead the build bench");

  const other = await runEvaluation(
    adminHandler,
    {
      ...base,
      user: admin,
      assignments: submitted.data.EvaluationAssignment,
      responses: submitted.data.EvaluationResponse,
    },
    { action: "list", employee_id: "emp_ben" }
  );
  assert.equal(other.body.assignments.length, 0);
  assert.equal(other.body.responses.length, 0);
});