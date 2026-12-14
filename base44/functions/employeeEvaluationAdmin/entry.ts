import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  EVALUATION_TEMPLATE_KEY,
  EVALUATION_TEMPLATE_VERSION,
  EVALUATION_TITLE,
  EVALUATION_DESCRIPTION,
  DEFAULT_CYCLE_LABEL,
  EVALUATION_FIELDS,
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
      return Response.json({
        template: {
          key: EVALUATION_TEMPLATE_KEY,
          version: EVALUATION_TEMPLATE_VERSION,
          title: EVALUATION_TITLE,
          description: EVALUATION_DESCRIPTION,
          default_cycle_label: DEFAULT_CYCLE_LABEL,
          fields: EVALUATION_FIELDS,
        },
      });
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

      const assignment = await svc.entities.EvaluationAssignment.create({
        employee_id: employeeId,
        employee_name: employee.full_name || '',
        employee_email: cleanEmail(employee.email),
        account_email: workEmail,
        template_key: EVALUATION_TEMPLATE_KEY,
        template_version: EVALUATION_TEMPLATE_VERSION,
        cycle_label: cycleLabel,
        status: 'pending',
        sent_by: user.full_name || user.email,
        template_snapshot: templateSnapshot(cycleLabel),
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