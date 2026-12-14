import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  EVALUATION_TEMPLATE_KEY,
  DEFAULT_CYCLE_LABEL,
  builtinTemplate,
  currentTemplateFrom,
  normalizeTemplate,
  templateSnapshot,
} from '../../shared/evaluationTemplate.js';

const toArray = (result) => (Array.isArray(result) ? result : result?.items || []);

const shopDate = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Denver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const cleanEmail = (value) => String(value || '').trim().toLowerCase();

/**
 * The newest saved revision, or the built-in version 1 when nothing has been
 * saved yet. A read failure falls back to the built-in questions instead of
 * breaking sending; the fallback is logged.
 */
async function readCurrentTemplate(svc) {
  try {
    const revisions = toArray(
      await svc.entities.EvaluationTemplate.filter(
        { template_key: EVALUATION_TEMPLATE_KEY },
        { sort: '-version', limit: 50 }
      )
    );
    return currentTemplateFrom(revisions);
  } catch (error) {
    console.error('Reading the stored evaluation template failed, using the built-in version:', error);
    return builtinTemplate();
  }
}

const templatePayload = (template) => ({
  key: template.key || EVALUATION_TEMPLATE_KEY,
  version: Number(template.version) || 1,
  title: template.title || '',
  description: template.description || '',
  default_cycle_label: DEFAULT_CYCLE_LABEL,
  fields: Array.isArray(template.fields) ? template.fields : [],
  source: template.source || 'builtin',
  saved_at: template.saved_at || template.created_date || null,
  saved_by: template.saved_by || '',
});

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    // Identity and role are read from the signed-in user record on the server.
    // A client-supplied role is never trusted.
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') {
      return Response.json(
        { error: 'Only admins and authorized employee-management users can manage evaluations.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body?.action || 'template';
    const svc = base44.asServiceRole;

    if (action === 'template') {
      const template = await readCurrentTemplate(svc);
      return Response.json({ template: templatePayload(template) });
    }

    if (action === 'save_template') {
      const current = await readCurrentTemplate(svc);
      const baseVersion = Number(body?.base_version);
      if (!Number.isInteger(baseVersion) || baseVersion !== current.version) {
        return Response.json(
          {
            stale: true,
            error: `This template changed while you were editing it (it is now v${current.version}). Reload the latest questions before saving.`,
            template: templatePayload(current),
          },
          { status: 409 }
        );
      }

      const { ok, errors, template } = normalizeTemplate(body);
      if (!ok) {
        return Response.json(
          { error: errors[0] || 'That template cannot be saved.', errors },
          { status: 400 }
        );
      }

      // A revision is only ever created: past revisions, assignments and
      // submissions keep the questions they were answered with.
      const created = await svc.entities.EvaluationTemplate.create({
        template_key: EVALUATION_TEMPLATE_KEY,
        version: current.version + 1,
        title: template.title,
        description: template.description,
        fields: template.fields,
        change_note: String(body?.change_note || '').trim().slice(0, 200),
        saved_by: user.full_name || user.email || '',
        saved_by_email: cleanEmail(user.email),
      });

      // Two managers saving at once both start from the same version: the first
      // revision of that number wins and the later save is reported as stale.
      const sameVersion = toArray(
        await svc.entities.EvaluationTemplate.filter(
          { template_key: EVALUATION_TEMPLATE_KEY, version: created.version },
          { sort: 'created_date', limit: 20 }
        )
      );
      const winner = sameVersion[0];
      if (winner && winner.id !== created.id) {
        await svc.entities.EvaluationTemplate.delete(created.id).catch(() => {});
        const latest = await readCurrentTemplate(svc);
        return Response.json(
          {
            stale: true,
            error: `Another manager saved this template first (now v${latest.version}). Reload the latest questions before saving.`,
            template: templatePayload(latest),
          },
          { status: 409 }
        );
      }

      return Response.json({ template: templatePayload({ ...created, source: 'stored' }) });
    }

    if (action === 'list') {
      const employeeId = typeof body?.employee_id === 'string' ? body.employee_id : '';
      if (!employeeId) return Response.json({ error: 'employee_id is required.' }, { status: 400 });

      const assignments = toArray(
        await svc.entities.EvaluationAssignment.filter(
          { employee_id: employeeId },
          { sort: '-created_date', limit: 100 }
        )
      );
      const ids = assignments.map((a) => a.id);
      const responses = ids.length
        ? toArray(
            await svc.entities.EvaluationResponse.filter(
              { assignment_id: { $in: ids } },
              { sort: '-submitted_at', limit: 100 }
            )
          )
        : [];

      return Response.json({ assignments, responses });
    }

    if (action === 'recent') {
      const assignments = toArray(
        await svc.entities.EvaluationAssignment.filter({}, { sort: '-created_date', limit: 50 })
      );
      const ids = assignments.map((a) => a.id);
      const responses = ids.length
        ? toArray(
            await svc.entities.EvaluationResponse.filter(
              { assignment_id: { $in: ids } },
              { sort: '-submitted_at', limit: 50 }
            )
          )
        : [];
      return Response.json({ assignments, responses });
    }

    if (action === 'send') {
      const employeeId = typeof body?.employee_id === 'string' ? body.employee_id : '';
      if (!employeeId) return Response.json({ error: 'Choose an employee to send to.' }, { status: 400 });

      const cycleLabel = String(body?.cycle_label || '').trim().slice(0, 40) || DEFAULT_CYCLE_LABEL;

      const employee = await svc.entities.Employee.get(employeeId).catch((e) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!employee) return Response.json({ error: 'That employee record no longer exists.' }, { status: 404 });
      if (employee.archived) {
        return Response.json(
          { error: `${employee.full_name} is archived. Restore the employee record before sending an evaluation.` },
          { status: 409 }
        );
      }

      // Delivery goes to a verified app account only. A shared or missing
      // mailbox fails closed rather than guessing who the employee is.
      const workEmail = cleanEmail(employee.user_email || employee.email);
      if (!workEmail) {
        return Response.json(
          { error: 'This employee has no work email or linked app account, so nothing can be delivered.' },
          { status: 409 }
        );
      }
      const accounts = toArray(await svc.entities.User.list());
      const matches = accounts.filter((account) => cleanEmail(account.email) === workEmail);
      if (matches.length === 0) {
        return Response.json(
          {
            error: `No app account exists for ${workEmail}. Invite that address to the app first, then send the evaluation.`,
          },
          { status: 409 }
        );
      }
      if (matches.length > 1) {
        return Response.json(
          { error: `More than one app account uses ${workEmail}, so delivery is ambiguous. Resolve the duplicate account first.` },
          { status: 409 }
        );
      }

      // One live assignment per employee and cycle. A retry returns the record
      // that already exists instead of sending a second evaluation.
      const existing = toArray(
        await svc.entities.EvaluationAssignment.filter({
          employee_id: employeeId,
          template_key: EVALUATION_TEMPLATE_KEY,
          cycle_label: cycleLabel,
        })
      );
      const pending = existing.find((a) => a.status === 'sent' || a.status === 'pending');
      if (pending) {
        return Response.json({
          duplicate: true,
          assignment: pending,
          message: `An evaluation for ${cycleLabel} is already waiting on ${employee.full_name}.`,
        });
      }
      const submitted = existing.find((a) => a.status === 'submitted');
      if (submitted) {
        return Response.json({
          duplicate: true,
          assignment: submitted,
          message: `${employee.full_name} already submitted the ${cycleLabel} evaluation. Start a new cycle to ask again.`,
        });
      }

      // The assignment freezes whatever the current revision is, so a later
      // template edit never changes what this employee was asked.
      const current = await readCurrentTemplate(svc);

      const assignment = await svc.entities.EvaluationAssignment.create({
        employee_id: employeeId,
        employee_name: employee.full_name || '',
        employee_email: cleanEmail(employee.email),
        account_email: workEmail,
        template_key: EVALUATION_TEMPLATE_KEY,
        template_version: current.version,
        cycle_label: cycleLabel,
        status: 'pending',
        sent_by: user.full_name || user.email,
        template_snapshot: templateSnapshot(cycleLabel, current),
      });

      let notice = null;
      try {
        notice = await svc.entities.Notification.create({
          user_email: workEmail,
          title: 'Employee Evaluation',
          message: `Your ${cycleLabel} self-evaluation is ready. Open it to fill in your answers before your evaluation meeting.`,
          kind: 'evaluation',
          page: 'EmployeeEvaluation',
          action: `evaluation:${assignment.id}`,
          read: false,
          date: shopDate(),
        });
      } catch (deliveryError) {
        const failed = await svc.entities.EvaluationAssignment.update(assignment.id, {
          status: 'delivery_failed',
          delivery_error: deliveryError?.message || 'The in-app notification could not be created.',
        });
        return Response.json(
          {
            error: 'Delivery failed, so this evaluation was not sent.',
            assignment: failed,
          },
          { status: 502 }
        );
      }

      if (!notice?.id) {
        const failed = await svc.entities.EvaluationAssignment.update(assignment.id, {
          status: 'delivery_failed',
          delivery_error: 'The in-app notification was not confirmed.',
        });
        return Response.json(
          { error: 'Delivery was not confirmed, so this evaluation was not sent.', assignment: failed },
          { status: 502 }
        );
      }

      // Success is only reported once the notification record exists.
      const sent = await svc.entities.EvaluationAssignment.update(assignment.id, {
        status: 'sent',
        delivered_at: new Date().toISOString(),
        notification_id: notice.id,
        delivery_error: '',
      });

      return Response.json({
        assignment: sent,
        delivered_to: workEmail,
        message: `Evaluation sent to ${employee.full_name}'s in-app notifications.`,
      });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    console.error('employeeEvaluationAdmin failed:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}