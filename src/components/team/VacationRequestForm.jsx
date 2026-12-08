import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Calendar, Trash2, Clock, Pencil } from "lucide-react";
import { format, differenceInDays, eachDayOfInterval } from "date-fns";
import { parseDate } from "@/lib/parseDate";
import { calcPto, ptoDayBreakdown, PTO_ACCRUAL_RATE } from "@/lib/ptoAccrual";

export default function VacationRequestForm({ employee, currentUser }) {
  const [showDialog, setShowDialog] = useState(false);
  // set when the dialog is editing an existing request instead of creating one
  const [editingVacation, setEditingVacation] = useState(null);
  const [ptoHoursInput, setPtoHoursInput] = useState("");
  // true once the person typed their own PTO amount, so date changes stop overwriting it
  const [ptoManual, setPtoManual] = useState(false);
  const [formData, setFormData] = useState({
    request_type: "vacation",
    start_date: "",
    end_date: "",
    use_pto: false,
    notes: ""
  });

  const queryClient = useQueryClient();

  const { data: vacations = [] } = useQuery({
    queryKey: ["vacations", employee?.id],
    queryFn: () => base44.entities.Vacation.filter({ employee_id: employee.id }),
    enabled: !!employee
  });

  const { data: timeEntries = [] } = useQuery({
    queryKey: ["timeEntries"],
    queryFn: () => base44.entities.TimeEntry.list()
  });

  const { data: settings = [] } = useQuery({
    queryKey: ["settings"],
    queryFn: () => base44.entities.Settings.filter({ setting_type: "pto_calculation" })
  });

  const createTimeEntriesForVacation = async (vacation) => {
    const workDays = settings[0]?.work_days || [1, 2, 3, 4];
    const workStartTime = settings[0]?.work_start_time || "07:00";
    const workEndTime = settings[0]?.work_end_time || "17:30";
    const lunchBreak = settings[0]?.lunch_break_minutes || 30;

    const [sH, sM] = workStartTime.split(":").map(Number);
    const [eH, eM] = workEndTime.split(":").map(Number);
    const hoursPerDay = ((eH * 60 + eM) - (sH * 60 + sM) - lunchBreak) / 60;

    const days = eachDayOfInterval({ start: parseDate(vacation.start_date), end: parseDate(vacation.end_date) });
    const workDayList = days.filter(day => {
      const dow = day.getDay() === 0 ? 7 : day.getDay();
      return workDays.includes(dow);
    });

    // PTO-covered days are always "pto"; otherwise a sick day logs as sick, a vacation day as vacation
    const entryType = vacation.use_pto ? "pto" : (vacation.request_type === "sick" ? "sick" : "vacation");
    const perDayHours = vacation.use_pto && workDayList.length > 0
      ? (vacation.pto_hours_used || 0) / workDayList.length
      : hoursPerDay;

    const noteStr = `Vacation ${vacation.id}`;
    const entries = workDayList.map(day => ({
      employee_id: vacation.employee_id,
      employee_name: vacation.employee_name,
      date: format(day, "yyyy-MM-dd"),
      entry_type: entryType,
      hours_worked: parseFloat(perDayHours.toFixed(2)),
      notes: noteStr,
      approved: true
    }));

    // A sick day covered by PTO converts that day's existing sick entry instead of adding a second one
    let entriesToCreate = entries;
    if (vacation.request_type === "sick" && vacation.use_pto) {
      const existing = await base44.entities.TimeEntry.filter({ employee_id: vacation.employee_id });
      const sickEntries = existing.filter(e =>
        e.entry_type === "sick" && e.date >= vacation.start_date && e.date <= vacation.end_date
      );
      for (const entry of sickEntries) {
        await base44.entities.TimeEntry.update(entry.id, {
          entry_type: "pto",
          hours_worked: parseFloat(perDayHours.toFixed(2)),
          notes: `${entry.notes ? `${entry.notes} · ` : ""}PTO ${vacation.id}`
        });
      }
      const convertedDates = new Set(sickEntries.map(e => e.date));
      entriesToCreate = entries.filter(e => !convertedDates.has(e.date));
    }

    if (entriesToCreate.length > 0) {
      await base44.entities.TimeEntry.bulkCreate(entriesToCreate);
    }
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
  };

  const deleteTimeEntriesForVacation = async (vacation) => {
    const allEntries = await base44.entities.TimeEntry.filter({ employee_id: vacation.employee_id });
    const noteStr = `Vacation ${vacation.id}`;
    const marker = `PTO ${vacation.id}`;
    // Sick days this request turned into PTO go back to being sick days
    const converted = allEntries.filter(e => e.entry_type === "pto" && e.notes?.includes(marker));
    for (const entry of converted) {
      await base44.entities.TimeEntry.update(entry.id, {
        entry_type: "sick",
        notes: entry.notes.replace(marker, "").replace(/·\s*$/, "").trim()
      });
    }
    const toDelete = allEntries.filter(e => (e.notes === noteStr || e.notes?.startsWith(`${noteStr} ·`)) && (e.entry_type === "pto" || e.entry_type === "vacation" || e.entry_type === "sick"));
    for (const entry of toDelete) {
      await base44.entities.TimeEntry.delete(entry.id);
    }
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
  };

  const handleApproveVacation = async (vacation) => {
    await base44.entities.Vacation.update(vacation.id, { status: "approved" });
    await createTimeEntriesForVacation(vacation);
    queryClient.invalidateQueries({ queryKey: ["vacations"] });
  };

  const handleDenyVacation = async (vacation) => {
    await base44.entities.Vacation.update(vacation.id, { status: "denied" });
    await deleteTimeEntriesForVacation(vacation);
    queryClient.invalidateQueries({ queryKey: ["vacations"] });
  };

  const handleDeleteVacation = async (vacation) => {
    await deleteTimeEntriesForVacation(vacation);
    await base44.entities.Vacation.delete(vacation.id);
    queryClient.invalidateQueries({ queryKey: ["vacations"] });
  };

  const calculatePTO = () =>
    calcPto(employee, timeEntries, vacations, settings[0]?.accrual_rate || PTO_ACCRUAL_RATE);

  // Every day this employee's PTO hours actually landed on, newest first — same source as the Used total.
  const ptoDaysUsed = useMemo(
    () => ptoDayBreakdown(employee, timeEntries, vacations),
    [timeEntries, vacations, employee]
  );

  // Days off taken without PTO — sick and days-off entries that were never converted to PTO.
  const unpaidDaysOff = useMemo(
    () => timeEntries
      .filter(e => e.employee_id === employee?.id && (e.entry_type === "sick" || e.entry_type === "vacation"))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      .map(e => ({
        date: e.date,
        hours: e.hours_worked || 0,
        label: e.entry_type === "sick" ? "Sick day" : "Days off",
      })),
    [timeEntries, employee]
  );

  const calculateVacationDays = (data = formData) => {
    if (!data.start_date || !data.end_date) return 0;
    const start = parseDate(data.start_date);
    const end = parseDate(data.end_date);
    
    const workDays = settings[0]?.work_days || [1, 2, 3, 4];
    const allDays = eachDayOfInterval({ start, end });
    
    const businessDays = allDays.filter((day) => {
      const dayOfWeek = day.getDay() === 0 ? 7 : day.getDay();
      return workDays.includes(dayOfWeek);
    });

    return businessDays.length;
  };

  const calculateHoursNeeded = (data = formData) => {
    const days = calculateVacationDays(data);
    const workStartTime = settings[0]?.work_start_time || "07:00";
    const workEndTime = settings[0]?.work_end_time || "17:30";
    const lunchBreak = settings[0]?.lunch_break_minutes || 30;

    const [startH, startM] = workStartTime.split(":").map(Number);
    const [endH, endM] = workEndTime.split(":").map(Number);
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;
    const hoursPerDay = (endMinutes - startMinutes - lunchBreak) / 60;

    return days * hoursPerDay;
  };

  const handleDateChange = (field, value) => {
    const next = { ...formData, [field]: value };
    setFormData(next);
    if (next.use_pto && !ptoManual) {
      setPtoHoursInput(calculateHoursNeeded(next).toFixed(2));
    }
  };

  const resetDialog = () => {
    setShowDialog(false);
    setEditingVacation(null);
    setFormData({ request_type: "vacation", start_date: "", end_date: "", use_pto: false, notes: "" });
    setPtoHoursInput("");
    setPtoManual(false);
  };

  const openEdit = (vacation) => {
    setEditingVacation(vacation);
    setFormData({
      request_type: vacation.request_type || "vacation",
      start_date: vacation.start_date || "",
      end_date: vacation.end_date || "",
      use_pto: !!vacation.use_pto,
      notes: vacation.notes || ""
    });
    setPtoHoursInput(vacation.use_pto ? String(vacation.pto_hours_used ?? "") : "");
    setPtoManual(!!vacation.use_pto);
    setShowDialog(true);
  };

  const handleSubmit = async () => {
    if (!employee || !formData.start_date || !formData.end_date) return;

    const pto = calculatePTO();

    if (formData.use_pto && !pto.eligible) {
      alert(`PTO can't be used until you've been here 2 months — available ${format(pto.eligibleDate, "MMM d, yyyy")}.`);
      return;
    }

    // When editing an already-approved PTO request, its own hours are still counted as used
    const alreadyCounted = editingVacation?.status === "approved" && editingVacation?.use_pto
      ? (editingVacation.pto_hours_used || 0)
      : 0;

    if (formData.use_pto && ptoHoursToUse > pto.available + alreadyCounted) {
      alert(`Not enough PTO. You're using ${ptoHoursToUse.toFixed(2)} hours but only have ${(pto.available + alreadyCounted).toFixed(2)} available.`);
      return;
    }

    const usesPto = formData.use_pto && ptoHoursToUse > 0;
    const payload = {
      request_type: formData.request_type,
      start_date: formData.start_date,
      end_date: formData.end_date,
      use_pto: usesPto,
      pto_hours_used: usesPto ? parseFloat(ptoHoursToUse.toFixed(2)) : 0,
      notes: formData.notes || undefined
    };

    if (editingVacation) {
      const updated = await base44.entities.Vacation.update(editingVacation.id, payload);
      // Rebuild this request's time entries from the new dates and PTO hours
      await deleteTimeEntriesForVacation(updated);
      if (updated.status === "approved") {
        await createTimeEntriesForVacation(updated);
      }
      queryClient.invalidateQueries({ queryKey: ["vacations"] });
      resetDialog();
      return;
    }

    const status = currentUser?.role === "admin" ? "approved" : "pending";
    const vacation = await base44.entities.Vacation.create({
      employee_id: employee.id,
      employee_name: employee.full_name,
      ...payload,
      status
    });

    if (status === "approved") {
      await createTimeEntriesForVacation(vacation);
    }

    queryClient.invalidateQueries({ queryKey: ["vacations"] });
    resetDialog();
  };

  const pto = calculatePTO();
  const hoursNeeded = calculateHoursNeeded();
  const vacationDays = calculateVacationDays();
  // Full PTO cover unless the person typed their own amount
  const ptoHoursToUse = ptoManual ? parseFloat(ptoHoursInput) || 0 : hoursNeeded;

  const statusColors = {
    pending: "bg-yellow-100 text-yellow-800",
    approved: "bg-green-100 text-green-800",
    denied: "bg-red-100 text-red-800"
  };

  if (!employee) return null;

  return (
    <div className="space-y-6">
      {/* PTO Balance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5" />
            PTO Balance
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <p className="text-sm text-slate-600">Earned</p>
              <p className="text-2xl font-bold text-blue-600">{pto.earned.toFixed(2)}</p>
            </div>
            <div>
              <p className="text-sm text-slate-600">Used</p>
              <p className="text-2xl font-bold text-slate-900">{pto.used.toFixed(2)}</p>
            </div>
            <div>
              <p className="text-sm text-slate-600">Available</p>
              <p className="text-2xl font-bold text-green-600">{pto.available.toFixed(2)}</p>
            </div>
          </div>
          {ptoDaysUsed.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Days used for PTO</p>
              <div className="flex flex-wrap gap-1.5">
                {ptoDaysUsed.map(({ date, hours, label }) => (
                  <span key={date} className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                    {format(parseDate(date), "MMM d, yyyy")} · {hours.toFixed(1)}h · {label}
                  </span>
                ))}
              </div>
            </div>
          )}
          {unpaidDaysOff.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Days off without PTO</p>
              <div className="flex flex-wrap gap-1.5">
                {unpaidDaysOff.map(({ date, hours, label }) => (
                  <span key={date} className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                    {format(parseDate(date), "MMM d, yyyy")} · {label} · Unpaid{hours > 0 ? ` (${hours.toFixed(1)}h)` : ""}
                  </span>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-2">
                {unpaidDaysOff.length} day{unpaidDaysOff.length !== 1 ? "s" : ""} off taken without using PTO.
              </p>
            </div>
          )}
          {!pto.eligible && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mt-3">
              PTO unlocks after 2 months on the job — usable from {format(pto.eligibleDate, "MMM d, yyyy")}. Hours keep accruing until then.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Request Vacation */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              Time Off Requests
            </CardTitle>
            <Button onClick={() => { setEditingVacation(null); setShowDialog(true); }} className="bg-amber-600 hover:bg-amber-700">
              Request Time Off
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {vacations.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-4">No vacation requests</p>
            ) : (
              vacations.map((vacation) => (
                <div key={vacation.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge className={statusColors[vacation.status]}>
                        {vacation.status}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {vacation.request_type === "sick" ? "Sick day" : "Days Off / PTO"}
                      </Badge>
                      {vacation.use_pto ? (
                        <Badge variant="outline" className="text-xs">
                          Using PTO ({vacation.pto_hours_used?.toFixed(1)} hrs)
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs bg-slate-100 text-slate-700">
                          Unpaid time off
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900">
                      {format(parseDate(vacation.start_date), "MMM d")} - {format(parseDate(vacation.end_date), "MMM d, yyyy")}
                    </p>
                    {vacation.notes && (
                      <p className="text-xs text-slate-600 mt-1">{vacation.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {vacation.status === "pending" && currentUser?.role === "admin" && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => handleApproveVacation(vacation)} className="text-green-600 hover:bg-green-50 text-xs">
                          Approve
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDenyVacation(vacation)} className="text-red-600 hover:bg-red-50 text-xs">
                          Deny
                        </Button>
                      </>
                    )}
                    {(vacation.status === "pending" || currentUser?.role === "admin") && (
                      <Button variant="ghost" size="sm" onClick={() => openEdit(vacation)} className="text-slate-600" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </Button>
                    )}
                    {(vacation.status === "pending" || currentUser?.role === "admin") && (
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteVacation(vacation)} className="text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Request Dialog */}
      <Dialog open={showDialog} onOpenChange={(open) => (open ? setShowDialog(true) : resetDialog())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingVacation ? "Edit Time Off" : "Request Time Off"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Type</Label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {[
                  { value: "vacation", label: "Days Off / PTO" },
                  { value: "sick", label: "Sick Day" }
                ].map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    variant="outline"
                    onClick={() => setFormData({ ...formData, request_type: option.value })}
                    className={
                      formData.request_type === option.value
                        ? "bg-amber-600 hover:bg-amber-700 text-white border-amber-600"
                        : "text-slate-700"
                    }
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label>Start Date</Label>
              <Input
                type="date"
                value={formData.start_date}
                onChange={(e) => handleDateChange("start_date", e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>End Date</Label>
              <Input
                type="date"
                value={formData.end_date}
                onChange={(e) => handleDateChange("end_date", e.target.value)}
                className="mt-1"
              />
            </div>

            {vacationDays > 0 && (
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="text-sm font-medium text-blue-900">
                  {vacationDays} work day{vacationDays !== 1 ? "s" : ""} ({hoursNeeded.toFixed(2)} hours)
                </p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Checkbox
                id="use_pto"
                checked={formData.use_pto}
                disabled={!pto.eligible}
                onCheckedChange={(checked) => {
                  setFormData({ ...formData, use_pto: checked });
                  setPtoManual(false);
                  setPtoHoursInput(checked ? calculateHoursNeeded().toFixed(2) : "");
                }}
              />
              <Label htmlFor="use_pto" className={`font-normal ${pto.eligible ? "cursor-pointer" : "text-slate-400"}`}>
                Use PTO hours for this {formData.request_type === "sick" ? "sick day" : "vacation"}
              </Label>
            </div>
            {!pto.eligible && (
              <p className="text-xs text-amber-700">
                Not available yet — PTO unlocks {format(pto.eligibleDate, "MMM d, yyyy")} (2 months after hire).
              </p>
            )}

            {formData.use_pto && vacationDays > 0 && (
              <div>
                <Label>PTO hours to use</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.25"
                  value={ptoHoursInput}
                  onChange={(e) => {
                    setPtoHoursInput(e.target.value);
                    setPtoManual(true);
                  }}
                  className="mt-1"
                />
                <p className="text-xs text-slate-500 mt-1">
                  {hoursNeeded.toFixed(2)} hrs covers all {vacationDays} work day{vacationDays !== 1 ? "s" : ""}. Enter a lower amount to use less PTO.
                </p>
              </div>
            )}

            {formData.use_pto && ptoHoursToUse > 0 && (
              <div className={`p-3 rounded-lg ${ptoHoursToUse > pto.available ? "bg-red-50" : "bg-green-50"}`}>
                <p className={`text-sm font-medium ${ptoHoursToUse > pto.available ? "text-red-900" : "text-green-900"}`}>
                  {ptoHoursToUse > pto.available ? (
                    <>⚠️ Not enough PTO. Need {ptoHoursToUse.toFixed(2)} hrs, have {pto.available.toFixed(2)} hrs</>
                  ) : (
                    <>✓ Will use {ptoHoursToUse.toFixed(2)} PTO hours ({(ptoHoursToUse / vacationDays).toFixed(2)} hrs/day). {(pto.available - ptoHoursToUse).toFixed(2)} hrs remaining</>
                  )}
                </p>
              </div>
            )}

            <div>
              <Label>Notes (optional)</Label>
              <Textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Reason for vacation, emergency contact, etc."
                className="mt-1"
                rows={3}
              />
            </div>

            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={resetDialog}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={!formData.start_date || !formData.end_date}
                className="bg-amber-600 hover:bg-amber-700"
              >
                {editingVacation ? "Save Changes" : "Submit Request"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}