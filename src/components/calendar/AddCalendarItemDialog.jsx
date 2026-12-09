import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEffect, useRef } from "react";
import { holidaySummary } from "@/lib/holidayRange";
import { validateRepeat } from "@/lib/calendarRepeats";
import { dialogAddTypesFor, REPEAT_UNAVAILABLE } from "./calendarAddTypes";
import RepeatField from "./RepeatField";

// Radix selects cannot carry an empty-string item, so "Unassigned" is a sentinel
// that maps back to the empty MeetingTask.assignee the schema already allows.
const UNASSIGNED = "__unassigned__";

// The Calendar's existing "+ Add" dialog. The type selector only chooses which of
// these existing blocks and writers is used; every field still writes the same
// record it wrote before, and switching type saves nothing.
export default function AddCalendarItemDialog({
  open,
  onOpenChange,
  addType,
  onTypeChange,
  formData,
  setFormData,
  onSubmit,
  employees = [],
  projects = [],
  contacts = [],
  // Non-admins only get the everyday items, and their time off is always their own.
  canManage = true,
  lockedEmployee = null,
}) {
  // Each type keeps its own unsaved draft, so switching back never loses typing
  // and never carries one type's fields (invites, pay fields) into another.
  const drafts = useRef({});

  useEffect(() => {
    if (open) drafts.current = {};
  }, [open]);

  const handleTypeChange = (next) => {
    if (!next || next === addType) return;
    drafts.current[addType] = formData;
    const saved = drafts.current[next] || {};
    // The day picked on the calendar follows the switch.
    const nextDraft = { ...saved, date: formData.date ?? saved.date };
    // A day off is stored as its own range, so it opens on the day picked.
    if (next === "vacation") {
      nextDraft.start_date = nextDraft.start_date || nextDraft.date || "";
      nextDraft.end_date = nextDraft.end_date || nextDraft.date || "";
      if (lockedEmployee) nextDraft.employee_id = lockedEmployee.id;
    }
    setFormData(nextDraft);
    onTypeChange?.(next);
  };

  // Only the types whose repeat can be honoured safely offer it, and an
  // impossible rule blocks Add instead of saving a silent one-off.
  const repeatError =
    addType === "event" || addType === "task" || addType === "generalMeeting"
      ? validateRepeat(formData.recurrence, formData.date).error
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {addType === "event" && "Add Event"}
            {addType === "presenter" && "Add Meeting Presenter"}
            {addType === "designMeeting" && "Add Design Meeting"}
            {addType === "task" && "Add Task"}
            {addType === "bathroomCleaning" && "Add Bathroom Cleaning"}
            {addType === "vacation" && "Add Vacation"}
            {addType === "holiday" && "Add Holiday"}
            {addType === "generalMeeting" && "Add General Meeting"}
            {addType === "install" && "Schedule Install"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor="add-type">Type</Label>
            <Select value={addType || "event"} onValueChange={handleTypeChange}>
              <SelectTrigger id="add-type" className="h-10">
                <SelectValue placeholder="Choose a type" />
              </SelectTrigger>
              <SelectContent>
                {dialogAddTypesFor(canManage).map(({ type, label, Icon }) => (
                  <SelectItem key={type} value={type}>
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-slate-500" />
                      {label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* A day off carries its own start/end range, so it has no common date. */}
          {addType !== "vacation" && (
            <div>
              <Label htmlFor="date">{addType === "task" ? "Due date" : addType === "holiday" ? "First day" : "Date"}</Label>
              <Input id="date" type="date" value={formData.date || ""} onChange={(e) => setFormData({ ...formData, date: e.target.value })} />
            </div>
          )}

          {addType === "event" && (
            <>
              <div><Label>Title *</Label><Input value={formData.title || ""} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Event title" /></div>
              <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>Invite</Label>
                  {(() => {
                    const list = employees.filter(emp => !emp.archived && (emp.user_email || emp.email));
                    const allSelected = list.length > 0 && list.every(emp => (formData.invitees || []).some(i => i.email === (emp.user_email || emp.email)));
                    return (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-violet-600 hover:text-violet-700"
                        onClick={() => setFormData({
                          ...formData,
                          invitees: allSelected ? [] : list.map(emp => ({ name: emp.full_name, email: emp.user_email || emp.email })),
                        })}
                      >
                        {allSelected ? "Clear all" : "Invite all"}
                      </Button>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50 max-h-40 overflow-y-auto">
                  {employees.filter(emp => !emp.archived && (emp.user_email || emp.email)).map(emp => {
                    const email = emp.user_email || emp.email;
                    const selected = (formData.invitees || []).some(i => i.email === email);
                    return (
                      <button key={emp.id} type="button"
                        onClick={() => {
                          const cur = formData.invitees || [];
                          setFormData({ ...formData, invitees: selected ? cur.filter(i => i.email !== email) : [...cur, { name: emp.full_name, email }] });
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs border transition-all ${selected ? "bg-violet-500 text-white border-violet-500" : "bg-white text-slate-600 border-slate-300 hover:border-violet-400"}`}
                      >{emp.full_name}</button>
                    );
                  })}
                </div>
              </div>
              <div><Label>Notes</Label><Textarea value={formData.description || ""} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Details..." /></div>
              {formData.date && (
                <RepeatField
                  idPrefix="add-event-repeat"
                  anchorDate={formData.date}
                  value={formData.recurrence || null}
                  onChange={(next) => setFormData({ ...formData, recurrence: next })}
                  className="rounded-lg border border-slate-200 p-3"
                />
              )}
            </>
          )}

          {addType === "presenter" && (
            <>
              <div>
                <Label>Presenter Name</Label>
                <Select value={formData.presenter_name || ""} onValueChange={(v) => setFormData({ ...formData, presenter_name: v })}>
                  <SelectTrigger><SelectValue placeholder="Select team member" /></SelectTrigger>
                  <SelectContent>{employees.filter(e => !e.archived).map(e => <SelectItem key={e.id} value={e.full_name}>{e.full_name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
            </>
          )}

          {addType === "designMeeting" && (
            <>
              <div>
                <Label>Client Name *</Label>
                <div className="flex gap-2">
                  <Input value={formData.client_name || ""} onChange={(e) => setFormData({ ...formData, client_name: e.target.value })} placeholder="Enter client name" className="flex-1" />
                  {contacts.length > 0 && (
                    <Select value="" onValueChange={(id) => { const c = contacts.find(x => x.id === id); if (c) setFormData(p => ({ ...p, client_name: c.name })); }}>
                      <SelectTrigger className="w-36"><SelectValue placeholder="From contacts" /></SelectTrigger>
                      <SelectContent>{contacts.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                </div>
              </div>
              <div><Label>Project Name</Label><Input value={formData.project_name || ""} onChange={(e) => setFormData({ ...formData, project_name: e.target.value })} placeholder="Enter project name" /></div>
              <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
              <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Meeting notes..." /></div>
            </>
          )}

          {addType === "task" && (
            <>
              <div><Label>Task *</Label><Input value={formData.task || ""} onChange={(e) => setFormData({ ...formData, task: e.target.value })} placeholder="Enter task description" /></div>
              <div>
                <Label>Assign To</Label>
                <Select
                  value={formData.assignee || UNASSIGNED}
                  onValueChange={(v) => setFormData({ ...formData, assignee: v === UNASSIGNED ? "" : v })}
                >
                  <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                    {employees.filter((e) => !e.archived).map((e) => (
                      <SelectItem key={e.id} value={e.full_name}>{e.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-slate-500">Unassigned tasks still show on the calendar.</p>
              </div>
              {formData.date && (
                <RepeatField
                  idPrefix="add-task-repeat"
                  anchorDate={formData.date}
                  value={formData.recurrence || null}
                  onChange={(next) => setFormData({ ...formData, recurrence: next })}
                  className="rounded-lg border border-slate-200 p-3"
                />
              )}
            </>
          )}

          {addType === "generalMeeting" && (
            <>
              <div><Label>Title *</Label><Input value={formData.title || ""} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Meeting title" /></div>
              <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
              <div><Label>Location</Label><Input value={formData.location || ""} onChange={(e) => setFormData({ ...formData, location: e.target.value })} placeholder="e.g. Conference Room, Zoom" /></div>
              <div>
                <Label>Attendees</Label>
                <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50 max-h-40 overflow-y-auto">
                  {employees.map(emp => {
                    const selected = (formData.attendees || []).includes(emp.full_name);
                    return (
                      <button key={emp.id} type="button"
                        onClick={() => {
                          const cur = formData.attendees || [];
                          setFormData({ ...formData, attendees: selected ? cur.filter(n => n !== emp.full_name) : [...cur, emp.full_name] });
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs border transition-all ${selected ? "bg-rose-500 text-white border-rose-500" : "bg-white text-slate-600 border-slate-300 hover:border-rose-400"}`}
                      >{emp.full_name}</button>
                    );
                  })}
                </div>
              </div>
              <div><Label>Notes / Agenda</Label><Textarea value={formData.description || ""} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Agenda or meeting notes..." /></div>
              {formData.date && (
                <RepeatField
                  idPrefix="add-meeting-repeat"
                  anchorDate={formData.date}
                  value={formData.recurrence || null}
                  onChange={(next) => setFormData({ ...formData, recurrence: next })}
                  className="rounded-lg border border-slate-200 p-3"
                />
              )}
            </>
          )}

          {addType === "bathroomCleaning" && (
            <>
              <div>
                <Label>Assign To *</Label>
                <div className="space-y-2 mt-2 max-h-48 overflow-y-auto">
                  {employees.map((emp) => (
                    <div key={emp.id} className="flex items-center gap-2">
                      <Checkbox id={`c-${emp.id}`} checked={formData.assigned_to?.includes(emp.full_name) || false}
                        onCheckedChange={(checked) => {
                          const cur = formData.assigned_to || [];
                          setFormData({ ...formData, assigned_to: checked ? [...cur, emp.full_name] : cur.filter(n => n !== emp.full_name) });
                        }} />
                      <Label htmlFor={`c-${emp.id}`} className="cursor-pointer font-normal">{emp.full_name}</Label>
                    </div>
                  ))}
                </div>
              </div>
              <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Additional notes..." /></div>
            </>
          )}

          {addType === "vacation" && (
            <>
              <div>
                <Label>Employee *</Label>
                {lockedEmployee ? (
                  <p className="mt-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800">
                    {lockedEmployee.full_name}
                  </p>
                ) : (
                  <Select value={formData.employee_id || ""} onValueChange={(v) => setFormData({ ...formData, employee_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                    <SelectContent>{employees.map(e => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}</SelectContent>
                  </Select>
                )}
              </div>
              <div><Label>Start Date *</Label><Input type="date" value={formData.start_date || ""} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} /></div>
              <div><Label>End Date *</Label><Input type="date" value={formData.end_date || ""} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} /></div>
              <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Vacation notes..." /></div>
            </>
          )}

          {addType === "holiday" && (
            <>
              <div><Label>Holiday Name *</Label><Input value={formData.name || ""} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Christmas Break" /></div>
              <div>
                <Label>Last day (multi-day break)</Label>
                <Input type="date" value={formData.end_date || ""} min={formData.date || undefined}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} />
                <p className="mt-1 text-xs text-slate-500">Leave empty for a single day.</p>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="holiday-paid" checked={formData.is_paid !== false}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_paid: !!checked })} />
                <Label htmlFor="holiday-paid" className="cursor-pointer font-normal">Paid holiday</Label>
              </div>
              {formData.is_paid !== false && (
                <div>
                  <Label>Paid Hours per Day</Label>
                  <Input type="number" min="0" max="24" step="0.5" value={formData.paid_hours ?? "10"}
                    onChange={(e) => setFormData({ ...formData, paid_hours: e.target.value })} />
                  <p className="mt-1 text-xs text-slate-500">{holidaySummary(formData)}</p>
                </div>
              )}
              <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Optional" /></div>
            </>
          )}

          {addType === "install" && (
            <>
              <div>
                <Label>Project *</Label>
                <Select value={formData.project_id || ""} onValueChange={(v) => setFormData({ ...formData, project_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent>{projects.filter(p => !p.archived).map(p => <SelectItem key={p.id} value={p.id}>{p.project_name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
              <div>
                <Label>Crew</Label>
                <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50 max-h-40 overflow-y-auto">
                  {employees.filter(emp => !emp.archived).map(emp => {
                    const selected = (formData.crew || []).includes(emp.full_name);
                    return (
                      <button key={emp.id} type="button"
                        onClick={() => {
                          const cur = formData.crew || [];
                          setFormData({ ...formData, crew: selected ? cur.filter(n => n !== emp.full_name) : [...cur, emp.full_name] });
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs border transition-all ${selected ? "bg-orange-500 text-white border-orange-500" : "bg-white text-slate-600 border-slate-300 hover:border-orange-400"}`}
                      >{emp.full_name}</button>
                    );
                  })}
                </div>
              </div>
              <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Install notes..." /></div>
            </>
          )}

          {REPEAT_UNAVAILABLE[addType] && (
            <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-snug text-slate-500">
              <span className="font-semibold text-slate-600">No repeat for this type.</span>{" "}
              {REPEAT_UNAVAILABLE[addType]}
            </p>
          )}

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={onSubmit} disabled={
              (addType === "event" && !formData.title) ||
              (addType === "presenter" && !formData.presenter_name) ||
              (addType === "designMeeting" && !formData.client_name) ||
              (addType === "task" && !formData.task) ||
              (addType === "bathroomCleaning" && (!formData.assigned_to || formData.assigned_to.length === 0)) ||
              (addType === "vacation" && (!formData.employee_id || !formData.start_date || !formData.end_date)) ||
              (addType === "holiday" && !formData.name) ||
              (addType === "generalMeeting" && !formData.title) ||
              (addType === "install" && !formData.project_id) ||
              !!repeatError
              }>Add</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}