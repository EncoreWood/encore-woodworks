import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, Plus, Pencil, Trash2 } from "lucide-react";
import { holidayRangeLabel, holidayDayCount, holidayDailyHours, holidayTotalPaidHours, holidaySummary } from "@/lib/holidayRange";

const emptyForm = { name: "", date: "", end_date: "", is_paid: true, paid_hours: "10", notes: "" };

export default function CompanyHolidaysCard({ isAdmin }) {
  const queryClient = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const { data: holidays = [] } = useQuery({
    queryKey: ["companyHolidays"],
    queryFn: () => base44.entities.CompanyHoliday.list(),
  });

  const sorted = [...holidays].sort((a, b) => (a.date || "").localeCompare(b.date || ""));

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (editing) return base44.entities.CompanyHoliday.update(editing.id, data);
      return base44.entities.CompanyHoliday.create(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companyHolidays"] });
      setShowDialog(false);
      setEditing(null);
      setForm(emptyForm);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.CompanyHoliday.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["companyHolidays"] }),
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowDialog(true);
  };

  const openEdit = (holiday) => {
    setEditing(holiday);
    setForm({
      name: holiday.name || "",
      date: holiday.date || "",
      end_date: holiday.end_date || "",
      is_paid: holiday.is_paid !== false,
      paid_hours: String(holiday.paid_hours ?? 10),
      notes: holiday.notes || "",
    });
    setShowDialog(true);
  };

  const handleSave = () => {
    if (!form.name.trim() || !form.date) return;
    saveMutation.mutate({
      name: form.name.trim(),
      date: form.date,
      end_date: form.end_date || "",
      is_paid: form.is_paid,
      paid_hours: form.is_paid ? (parseFloat(form.paid_hours) || 10) : 0,
      notes: form.notes.trim() || undefined,
    });
  };

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5" />
            Paid Holidays
          </CardTitle>
          {isAdmin && (
            <Button onClick={openAdd} className="bg-amber-600 hover:bg-amber-700 gap-1">
              <Plus className="w-4 h-4" /> Add Holiday
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-4">No paid holidays posted yet</p>
        ) : (
          <div className="space-y-2">
            {sorted.map((holiday) => (
              <div key={holiday.id} className="flex items-center justify-between gap-3 p-3 border rounded-lg">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900">{holiday.name}</span>
                    {holiday.is_paid === false ? (
                      <Badge variant="outline" className="text-xs bg-slate-50 text-slate-600 border-slate-200">
                        Unpaid
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs bg-teal-50 text-teal-700 border-teal-200">
                        Paid · {holidayTotalPaidHours(holiday)} hrs
                        {holidayDayCount(holiday) > 1 ? ` (${holidayDailyHours(holiday)}/day)` : ""}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-slate-600">{holidayRangeLabel(holiday)}</p>
                  {holiday.notes && <p className="text-xs text-slate-500 mt-0.5">{holiday.notes}</p>}
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(holiday)} className="text-slate-600">
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { if (confirm(`Delete ${holiday.name}?`)) deleteMutation.mutate(holiday.id); }}
                      className="text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={showDialog} onOpenChange={(o) => { setShowDialog(o); if (!o) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Paid Holiday" : "Add Paid Holiday"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700">Holiday Name</label>
              <Input
                className="mt-1"
                placeholder="e.g. Thanksgiving"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Date</label>
              <Input
                type="date"
                className="mt-1"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Last day (multi-day break)</label>
              <Input
                type="date"
                className="mt-1"
                min={form.date || undefined}
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
              />
              <p className="mt-1 text-xs text-slate-500">Leave empty for a single day.</p>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="holiday-is-paid"
                type="checkbox"
                className="h-4 w-4 accent-amber-600"
                checked={form.is_paid}
                onChange={(e) => setForm((f) => ({ ...f, is_paid: e.target.checked }))}
              />
              <label htmlFor="holiday-is-paid" className="text-sm font-medium text-slate-700 cursor-pointer">Paid holiday</label>
            </div>
            {form.is_paid && (
              <div>
                <label className="text-sm font-medium text-slate-700">Paid Hours per Day</label>
                <Input
                  type="number"
                  min="1"
                  max="24"
                  step="0.5"
                  className="mt-1"
                  value={form.paid_hours}
                  onChange={(e) => setForm((f) => ({ ...f, paid_hours: e.target.value }))}
                />
                <p className="mt-1 text-xs text-slate-500">{holidaySummary(form)}</p>
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-slate-700">Notes</label>
              <Input
                className="mt-1"
                placeholder="Optional"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
              <Button
                className="bg-amber-600 hover:bg-amber-700"
                disabled={!form.name.trim() || !form.date || saveMutation.isPending}
                onClick={handleSave}
              >
                {editing ? "Save" : "Add Holiday"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}