import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { format, eachDayOfInterval } from "date-fns";
import { parseDate } from "@/lib/parseDate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

// Lets the signed-in employee pick days on their own calendar and send a time-off
// request. It is always submitted as pending — an admin approves it in Team.
export default function RequestTimeOffDialog({ open, onOpenChange, employee, defaultDate, onSubmitted }) {
  const queryClient = useQueryClient();
  const [requestType, setRequestType] = useState("vacation");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [usePto, setUsePto] = useState(false);
  const [ptoHours, setPtoHours] = useState("");
  const [ptoManual, setPtoManual] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: settings = [] } = useQuery({
    queryKey: ["settings"],
    queryFn: () => base44.entities.Settings.filter({ setting_type: "pto_calculation" }),
    enabled: open,
  });

  const workDays = settings[0]?.work_days || [1, 2, 3, 4];
  const hoursPerDay = (() => {
    const [sH, sM] = (settings[0]?.work_start_time || "07:00").split(":").map(Number);
    const [eH, eM] = (settings[0]?.work_end_time || "17:30").split(":").map(Number);
    const lunch = settings[0]?.lunch_break_minutes || 30;
    return ((eH * 60 + eM) - (sH * 60 + sM) - lunch) / 60;
  })();

  const dayCount = (() => {
    if (!startDate || !endDate || endDate < startDate) return 0;
    return eachDayOfInterval({ start: parseDate(startDate), end: parseDate(endDate) })
      .filter((day) => workDays.includes(day.getDay() === 0 ? 7 : day.getDay())).length;
  })();

  // Fresh form every time it opens, starting on the day that is selected on the calendar.
  useEffect(() => {
    if (!open) return;
    const day = defaultDate || format(new Date(), "yyyy-MM-dd");
    setRequestType("vacation");
    setStartDate(day);
    setEndDate(day);
    setUsePto(false);
    setPtoHours("");
    setPtoManual(false);
    setNotes("");
  }, [open, defaultDate]);

  // PTO hours follow the chosen days until the person types their own amount.
  useEffect(() => {
    if (!usePto || ptoManual) return;
    setPtoHours((dayCount * hoursPerDay).toFixed(2));
  }, [usePto, dayCount, hoursPerDay, ptoManual]);

  const valid = !!employee && startDate && endDate && endDate >= startDate;

  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    await base44.entities.Vacation.create({
      employee_id: employee.id,
      employee_name: employee.full_name,
      request_type: requestType,
      start_date: startDate,
      end_date: endDate,
      use_pto: usePto,
      pto_hours_used: usePto ? parseFloat(ptoHours) || 0 : 0,
      notes: notes || undefined,
      status: "pending",
    });
    await queryClient.invalidateQueries({ queryKey: ["vacations"] });
    setSaving(false);
    onOpenChange(false);
    onSubmitted?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Request Time Off</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Requesting for <span className="font-semibold text-slate-900">{employee?.full_name}</span>. Your request
            goes to the office for approval.
          </p>

          <div>
            <Label>Type</Label>
            <Select value={requestType} onValueChange={setRequestType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="vacation">Days Off / PTO</SelectItem>
                <SelectItem value="sick">Sick Day</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>First Day</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate && e.target.value > endDate) setEndDate(e.target.value);
                }}
              />
            </div>
            <div>
              <Label>Last Day</Label>
              <Input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <p className="text-xs text-slate-500">
            {dayCount} work day{dayCount === 1 ? "" : "s"} off
            {startDate && endDate && startDate !== endDate ? ` · ${format(parseDate(startDate), "MMM d")} – ${format(parseDate(endDate), "MMM d")}` : ""}
          </p>

          <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2">
            <Checkbox checked={usePto} onCheckedChange={(v) => { setUsePto(!!v); setPtoManual(false); }} />
            <span className="text-xs font-medium text-slate-700">Use PTO hours for these days</span>
          </label>

          {usePto && (
            <div>
              <Label>PTO Hours</Label>
              <Input
                type="number"
                step="0.25"
                value={ptoHours}
                onChange={(e) => { setPtoHours(e.target.value); setPtoManual(true); }}
              />
            </div>
          )}

          <div>
            <Label>Notes (optional)</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the office should know" />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={submit} disabled={!valid || saving} className="bg-amber-600 hover:bg-amber-700">
              {saving ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}