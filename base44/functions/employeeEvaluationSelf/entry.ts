import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  EVALUATION_TEMPLATE_KEY,
  EVALUATION_TEMPLATE_VERSION,
  EVALUATION_TITLE,
  EVALUATION_DESCRIPTION,
  DEFAULT_CYCLE_LABEL,
  EVALUATION_FIELDS,
  normalizeAnswers,
  templateSnapshot,
  fieldsFromSnapshot,
} from '../../shared/evaluationTemplate.js';

const toArray = (result) => (Array.isArray(result) ? result : result?.items || []);
const cleanEmail = (value) => String(value || '').trim().toLowerCase();

/**
 * Resolve the signed-in account to exactly one active Employee record.
 * Anything else (no record, shared mailbox, duplicate roster entry) fails closed.
 */
async function resolveEmployee(svc, userEmail) {
  const email = cleanEmail(userEmail);
  if (!email) return { error: 'unmapped' };
  const employees = toArray(await svc.entities.Employee.list());
  const active = employees.filter((employee) => !employee.archived);
  const mine = active.filter(
    (employee) => cleanEmail(employee.user_email) === email || cleanEmail(employee.email) === email
  );
  if (mine.length === 0) return { error: 'unmapped' };
  if (mine.length > 1) return { error: 'ambiguous' };
  return { employee: mine[0] };
}

const identityFailure = (reason) =>
  reason === 'ambiguous'
    ? Response.json(
        {
          reason,
          error:
            'Your sign-in matches more than one active employee record, so this evaluation cannot be opened. Ask an admin to correct the employee records.',
        },
        { status: 403 }
      )
    : Response.json(
        {
          reason,
          error:
            'Your sign-in is not linked to an active employee record, so this evaluation cannot be opened. Ask an admin to link your account.',
        },
        { status: 403 }
      );

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body?.action || 'open';
    const assignmentId = typeof body?.assignment_id === 'string' ? body.assignment_id : '';
    if (!assignmentId) return Response.json({ error: 'assignment_id is required.' }, { status: 400 });

    const svc = base44.asServiceRole;
    const assignment = await svc.entities.EvaluationAssignment
      .get(assignmentId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    // A missing assignment answers exactly like a foreign one — nothing about
    // other employees' evaluations is confirmed to the caller.
    if (!assignment) {
      return Response.json(
        { reason: 'not_found', error: 'This evaluation link is no longer available.' },
        { status: 404 }
      );
    }

    const identity = await resolveEmployee(svc, user.email);
    if (identity.error) return identityFailure(identity.error);
    const employee = identity.employee;

    if (assignment.employee_id !== employee.id) {
      return Response.json(
        {
          reason: 'not_yours',
          error: 'This evaluation is assigned to a different employee. It cannot be opened or submitted from your account.',
        },
        { status: 403 }
      );
    }

    const snapshot = assignment.template_snapshot || templateSnapshot(assignment.cycle_label || DEFAULT_CYCLE_LABEL);
    const existing = toArray(
      await svc.entities.EvaluationResponse.filter({ assignment_id: assignment.id }, { limit: 5 })
    );

    if (action === 'open') {
      if (assignment.status === 'pending' || assignment.status === 'delivery_failed') {
        return Response.json(
          { reason: 'not_ready', error: 'This evaluation has not been delivered yet. Check with your manager.' },
          { status: 409 }
        );
      }
      return Response.json({
        assignment: {
          id: assignment.id,
          cycle_label: assignment.cycle_label,
          template_version: assignment.template_version,
          status: assignment.status,
          submitted_at: assignment.submitted_at || null,
        },
        template: {
          key: snapshot.key || EVALUATION_TEMPLATE_KEY,
          version: snapshot.version || EVALUATION_TEMPLATE_VERSION,
          title: snapshot.title || EVALUATION_TITLE,
          description: snapshot.description || EVALUATION_DESCRIPTION,
          cycle_label: assignment.cycle_label || DEFAULT_CYCLE_LABEL,
          fields: fieldsFromSnapshot(snapshot),
        },
        employee: {
          full_name: employee.full_name || '',
          position: employee.position || '',
        },
        response: existing[0] || null,
      });
    }

    if (action === 'submit') {
      // A retry of an accepted submission returns that submission — never a duplicate.
      if (existing.length > 0) {
        return Response.json({ already_submitted: true, response: existing[0] });
      }
      if (assignment.status !== 'sent') {
        return Response.json(
          { reason: 'not_open', error: 'This evaluation is not open for submission. Ask your manager to send a new one.' },
          { status: 409 }
        );
      }

      // The assignment's own frozen snapshot decides which questions are
      // required and which choices are allowed, even if the template has been
      // edited since it was sent.
      const { value, errors } = normalizeAnswers(body?.answers, fieldsFromSnapshot(snapshot));
      if (errors.length > 0) {
        return Response.json(
          { error: `Please complete: ${errors.join(', ')}`, fields: errors },
          { status: 400 }
        );
      }

      const answers = { ...value, employee_name: employee.full_name || '' };
      const submittedAt = new Date().toISOString();

      const response = await svc.entities.EvaluationResponse.create({
        assignment_id: assignment.id,
        employee_id: employee.id,
        employee_name: employee.full_name || '',
        employee_email: cleanEmail(user.email),
        position: value.position_area || employee.position || '',
        template_key: EVALUATION_TEMPLATE_KEY,
        template_version:
          assignment.template_version || snapshot.version || EVALUATION_TEMPLATE_VERSION,
        cycle_label: assignment.cycle_label || DEFAULT_CYCLE_LABEL,
        answers,
        template_snapshot: snapshot,
        submitted_at: submittedAt,
        submitted_by_email: cleanEmail(user.email),
        submitted_by_user_id: user.id,
      });

      await svc.entities.EvaluationAssignment.update(assignment.id, {
        status: 'submitted',
        submitted_at: submittedAt,
        response_id: response.id,
      });

      // Two taps landing together must not leave two accepted submissions.
      const after = toArray(
        await svc.entities.EvaluationResponse.filter({ assignment_id: assignment.id }, { sort: 'created_date', limit: 10 })
      );
      const keep = after[0] || response;
      for (const extra of after.slice(1)) {
        await svc.entities.EvaluationResponse.delete(extra.id).catch(() => {});
      }

      return Response.json({ response: keep });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    console.error('employeeEvaluationSelf failed:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}