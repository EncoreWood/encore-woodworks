import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { holidaySummary } from "@/lib/holidayRange";

// Edit an event / general meeting / holiday straight from the calendar day list.
// Same fields the Add dialog writes; the record type never changes.
export default function EditCalendarItemDialog({ item, employees = [], onOpenChange, onSave, onDelete }) {
  const [form, setForm] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!item) return;
    const r = item.raw || item.record || {};
    setConfirmDelete(false);
    if (item.kind === "holiday") {
      setForm({
        name: r.name || "",
        date: r.date || "",
        end_date: r.end_date || "",
        is_paid: r.is_paid !== false,
        paid_hours: r.paid_hours ?? 10,
        notes: r.notes || "",
      });
      return;
    }
    // Invitees already on the record: stored emails first, else match attendee names.
    const alreadyInvited = (r.invitee_emails?.length
      ? employees.filter((emp) => r.invitee_emails.includes(emp.user_email || emp.email))
      : employees.filter((emp) => (r.attendees || []).includes(emp.full_name))
    ).map((emp) => ({ name: emp.full_name, email: emp.user_email || emp.email }));

    setForm({
      title: r.title || "",
      date: r.date || "",
      time: r.time || "",
      location: r.location || "",
      description: r.description || "",
      invitees: alreadyInvited.filter((i) => i.email),
    });
  }, [item, employees]);

  if (!item) return null;

  const record = item.raw || item.record || {};
  const isHoliday = item.kind === "holiday";
  const isEvent = record.kind === "event";
  const valid = isHoliday ? !!form.name?.trim() && !!form.date : !!form.title?.trim() && !!form.date;

  const toggleInvitee = (emp) => {
    const email = emp.user_email || emp.email;
    const cur = form.invitees || [];
    const selected = cur.some((i) => i.email === email);
    setForm({
      ...form,
      invitees: selected
        ? cur.filter((i) => i.email !== email)
        : [...cur, { name: emp.full_name, email }],
    });
  };

  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isHoliday ? "Edit Holiday" : isEvent ? "Edit Event" : "Edit Meeting"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {isHoliday ? (
            <>
              <div>
                <Label>Holiday Name *</Label>
                <Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <Label>Date *</Label>
                <Input type="date" value={form.date || ""} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div>
                <Label>Last day (multi-day break)</Label>
                <Input
                  type="date"
                  value={form.end_date || ""}
                  min={form.date || undefined}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                />
                <p className="mt-1 text-xs text-slate-500">Leave empty for a single day.</p>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="holiday-paid"
                  checked={form.is_paid !== false}
                  onCheckedChange={(v) => setForm({ ...form, is_paid: !!v })}
                />
                <Label htmlFor="holiday-paid" className="cursor-pointer font-normal">Paid holiday (shop closed)</Label>
              </div>
              {form.is_paid !== false && (
                <div>
                  <Label>Paid hours per day</Label>
                  <Input
                    type="number"
                    step="0.5"
                    value={form.paid_hours ?? 10}
                    onChange={(e) => setForm({ ...form, paid_hours: e.target.value })}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {holidaySummary({ date: form.date, end_date: form.end_date, paid_hours: form.paid_hours })}
                  </p>
                </div>
              )}
              <div>
                <Label>Notes</Label>
                <Textarea value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </>
          ) : (
            <>
              <div>
                <Label>Title *</Label>
                <Input value={form.title || ""} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <Label>Date *</Label>
                <Input type="date" value={form.date || ""} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div>
                <Label>Time</Label>
                <Input type="time" value={form.time || ""} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </div>
              {!isEvent && (
                <div>
                  <Label>Location</Label>
                  <Input value={form.location || ""} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                </div>
              )}
              <div>
                <div className="flex items-center justify-between">
                  <Label>Invite</Label>
                  {(() => {
                    const list = employees.filter((emp) => !emp.archived && (emp.user_email || emp.email));
                    const allSelected = list.length > 0 && list.every((emp) => (form.invitees || []).some((i) => i.email === (emp.user_email || emp.email)));
                    return (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-violet-600 hover:text-violet-700"
                        onClick={() => setForm({
                          ...form,
                          invitees: allSelected ? [] : list.map((emp) => ({ name: emp.full_name, email: emp.user_email || emp.email })),
                        })}
                      >
                        {allSelected ? "Clear all" : "Invite all"}
                      </Button>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50 max-h-40 overflow-y-auto">
                  {employees.filter((emp) => !emp.archived && (emp.user_email || emp.email)).map((emp) => {
                    const email = emp.user_email || emp.email;
                    const selected = (form.invitees || []).some((i) => i.email === email);
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => toggleInvitee(emp)}
                        className={`px-2.5 py-1 rounded-full text-xs border transition-all ${
                          selected
                            ? "bg-violet-500 text-white border-violet-500"
                            : "bg-white text-slate-600 border-slate-300 hover:border-violet-400"
                        }`}
                      >
                        {emp.full_name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <Label>{isEvent ? "Notes" : "Notes / Agenda"}</Label>
                <Textarea value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
            </>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              variant="outline"
              className="text-red-600 hover:text-red-700"
              onClick={() => (confirmDelete ? onDelete(item) : setConfirmDelete(true))}
            >
              {confirmDelete ? "Confirm delete" : "Delete"}
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button disabled={!valid} onClick={() => onSave(item, form)}>Save</Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}