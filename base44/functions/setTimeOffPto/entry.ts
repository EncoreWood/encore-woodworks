import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Only admins can edit PTO coverage.' }, { status: 403 });
    const { entry_id, use_pto, hours, request_id } = await req.json().catch(() => ({}));
    if (typeof entry_id !== 'string' || typeof use_pto !== 'boolean' ||
        typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0 || hours > 24 || (use_pto && hours <= 0)) {
      return Response.json({ error: 'Enter PTO hours greater than 0 and no more than 24, or turn PTO off.' }, { status: 400 });
    }
    const entry = await base44.entities.TimeEntry.get(entry_id).catch(e => e.status === 404 ? null : Promise.reject(e));
    if (!entry) return Response.json({ error: 'Time-off entry not found.' }, { status: 404 });
    if (!['sick', 'vacation', 'pto'].includes(entry.entry_type)) {
      return Response.json({ error: 'Only sick days, vacation days and PTO can be changed here.' }, { status: 400 });
    }
    const sourceId = (entry.notes || '').match(/(?:Vacation|PTO) ([a-f0-9]{24})\b/i)?.[1];
    const linkedId = request_id || sourceId;
    let vacation = null;
    if (linkedId) {
      if (typeof linkedId !== 'string' || !/^[a-f0-9]{24}$/i.test(linkedId)) {
        return Response.json({ error: 'Invalid time-off request.' }, { status: 400 });
      }
      vacation = await base44.entities.Vacation.get(linkedId).catch(e => e.status === 404 ? null : Promise.reject(e));
      if (vacation && (vacation.employee_id !== entry.employee_id || vacation.start_date > entry.date || vacation.end_date < entry.date)) {
        return Response.json({ error: 'The request does not match this employee and date.' }, { status: 400 });
      }
      if (request_id && (!vacation || vacation.status === 'denied')) {
        return Response.json({ error: 'This PTO request is no longer available. Refresh and try again.' }, { status: 409 });
      }
    }
    const sick = entry.entry_type === 'sick' || /sick/i.test(entry.notes || '') || vacation?.request_type === 'sick';
    const ptoHours = use_pto ? Number(hours.toFixed(2)) : 0;
    if (use_pto && ptoHours <= 0) return Response.json({ error: 'Enter at least 0.01 PTO hours.' }, { status: 400 });
    let notes = (entry.notes || '')
      .replace(/(?:\s*·\s*)?Covered by PTO(?:\s*\([^)]*\))?/gi, '')
      .replace(/(?:\s*·\s*)?Unpaid \(no PTO\)/gi, '')
      .replace(/\s*\(PTO\)/gi, '').trim();
    if (!/sick|vacation/i.test(notes)) notes = `${sick ? 'Sick day' : 'Vacation'}${notes ? ` · ${notes}` : ''}`;
    if (vacation && !notes.includes(vacation.id)) notes += ` · PTO ${vacation.id}`;
    notes += use_pto ? ` · Covered by PTO (${ptoHours.toFixed(2)} hrs)` : ' · Unpaid (no PTO)';
    const updated = await base44.entities.TimeEntry.update(entry.id, {
      entry_type: use_pto ? 'pto' : (sick ? 'sick' : 'vacation'),
      hours_worked: ptoHours,
      notes,
      approved: true
    });
    if (vacation) {
      const result = await base44.entities.TimeEntry.aggregate({
        query: { employee_id: entry.employee_id, entry_type: 'pto',
          date: { $gte: vacation.start_date, $lte: vacation.end_date },
          $or: [{ id: entry.id }, { notes: { $regex: `(?:Vacation|PTO) ${vacation.id}\\b` } }] },
        sum: ['hours_worked']
      });
      const total = Number((result.rows[0]?.sum_hours_worked || 0).toFixed(2));
      await base44.entities.Vacation.update(vacation.id, {
        status: 'approved', use_pto: total > 0, pto_hours_used: total
      });
    }
    return Response.json({ entry: updated });
  } catch (error) {
    console.error('Failed to save time-off PTO:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}