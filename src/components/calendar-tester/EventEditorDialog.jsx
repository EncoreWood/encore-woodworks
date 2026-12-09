import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TESTER_CALENDARS, minutesFromTime } from "./testerData";

const EMPTY = {
  id: null,
  title: "",
  calendar: "shop",
  date: "",
  allDay: false,
  start: "09:00",
  end: "10:00",
  location: "",
  notes: "",
};

export default function EventEditorDialog({ open, mode, draft, onClose, onSave, onDelete }) {
  const [form, setForm] = useState(EMPTY);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const next = { ...EMPTY, ...(draft || {}) };
    setForm({
      ...next,
      start: next.start || "09:00",
      end: next.end || "10:00",
      title: next.title || "",
      location: next.location || "",
      notes: next.notes || "",
    });
    setConfirmDelete(false);
    setError("");
  }, [open, draft]);

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const startMinutes = minutesFromTime(form.start);
  const endMinutes = minutesFromTime(form.end);
  const timeInvalid =
    !form.allDay && (startMinutes == null || endMinutes == null || endMinutes <= startMinutes);
  const canSave = form.title.trim().length > 0 && Boolean(form.date) && !timeInvalid;

  const handleSave = () => {
    if (!canSave) {
      setError("Add a title and date, and make sure the end time is after the start time.");
      return;
    }
    onSave({
      ...form,
      title: form.title.trim(),
      start: form.allDay ? null : form.start,
      end: form.allDay ? null : form.end,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {mode === "create" ? "New sample event" : "Sample event"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Edit fictional sample calendar data for this tester page only.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label htmlFor="tester-title">Title</Label>
            <Input
              id="tester-title"
              value={form.title}
              onChange={(event) => set({ title: event.target.value })}
              placeholder="e.g. Walkthrough"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <Label htmlFor="tester-calendar">Calendar</Label>
              <Select value={form.calendar} onValueChange={(value) => set({ calendar: value })}>
                <SelectTrigger id="tester-calendar">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TESTER_CALENDARS.map((calendar) => (
                    <SelectItem key={calendar.id} value={calendar.id}>
                      {calendar.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor="tester-date">Date</Label>
              <Input
                id="tester-date"
                type="date"
                value={form.date}
                onChange={(event) => set({ date: event.target.value })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2">
            <div>
              <p className="text-sm font-medium text-slate-800">All day</p>
              <p className="text-[11px] text-slate-500">Shows in the all-day strip</p>
            </div>
            <Switch
              checked={form.allDay}
              onCheckedChange={(value) => set({ allDay: value })}
              aria-label="All day event"
            />
          </div>

          {!form.allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label htmlFor="tester-start">Starts</Label>
                <Input
                  id="tester-start"
                  type="time"
                  step={900}
                  value={form.start || ""}
                  onChange={(event) => set({ start: event.target.value })}
                />
              </div>
              <div className="min-w-0">
                <Label htmlFor="tester-end">Ends</Label>
                <Input
                  id="tester-end"
                  type="time"
                  step={900}
                  value={form.end || ""}
                  onChange={(event) => set({ end: event.target.value })}
                />
              </div>
              {timeInvalid && (
                <p className="col-span-2 text-[11px] font-medium text-red-600">
                  End time must be after the start time.
                </p>
              )}
            </div>
          )}

          <div>
            <Label htmlFor="tester-location">Location</Label>
            <Input
              id="tester-location"
              value={form.location}
              onChange={(event) => set({ location: event.target.value })}
              placeholder="Shop floor, 214 Birch Ave…"
            />
          </div>

          <div>
            <Label htmlFor="tester-notes">Notes</Label>
            <Textarea
              id="tester-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => set({ notes: event.target.value })}
            />
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Move without dragging: change the date or times above. Saved in this browser only —
            sample data, never an Encore record.
          </p>

          {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          {mode === "edit" ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-600">Delete this sample event?</span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => onDelete(form.id)}
                  className="h-8"
                >
                  Delete
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDelete(false)}
                  className="h-8"
                >
                  Keep
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmDelete(true)}
                className="h-8 text-red-600 hover:text-red-700"
              >
                Delete
              </Button>
            )
          ) : (
            <span />
          )}

          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} className="h-9">
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={!canSave}
              className="h-9 bg-blue-600 text-white hover:bg-blue-700"
            >
              {mode === "create" ? "Add sample event" : "Save to browser"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}