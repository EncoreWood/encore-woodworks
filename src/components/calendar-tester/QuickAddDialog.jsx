import { format } from "date-fns";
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
import { canSaveQuickAdd, quickTypeFor, QUICK_TYPES } from "@/lib/testerQuickAdd";
import { minutesFromTime, parseDateKey } from "./testerData";

// One compact form for both worlds: the sample sandbox saves it, the read-only
// previews let the same draft be tried and then moved into Sample data.
export default function QuickAddDialog({
  open,
  draft,
  mode,
  onChange,
  onClose,
  onSave,
  onTryInSample,
}) {
  if (!draft) return null;

  const canSave = canSaveQuickAdd(mode);
  const date = parseDateKey(draft.date);
  const dateLabel = date ? format(date, "EEEE, MMMM d") : "No date";
  const type = quickTypeFor(draft.type);

  const startMinutes = minutesFromTime(draft.start);
  const endMinutes = minutesFromTime(draft.end);
  const timeInvalid =
    !draft.allDay && (startMinutes == null || endMinutes == null || endMinutes <= startMinutes);
  const canSubmit = draft.title.trim().length > 0 && Boolean(draft.date) && !timeInvalid;

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-sm overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Quick add</DialogTitle>
          <DialogDescription className="text-[11px]">
            {dateLabel} · {canSave ? "Sample data only" : "Read-only preview"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label htmlFor="quick-add-title">Title</Label>
            <Input
              id="quick-add-title"
              autoFocus
              value={draft.title}
              onChange={(event) => onChange({ title: event.target.value })}
              placeholder="e.g. Walkthrough — Maple Kitchen"
            />
          </div>

          <div>
            <Label>Type</Label>
            <div role="group" aria-label="Type" className="mt-1 flex flex-wrap gap-1.5">
              {QUICK_TYPES.map((option) => {
                const selected = draft.type === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange({ type: option.id })}
                    className={
                      selected
                        ? "rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                        : "rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Selected: <span className="font-semibold text-slate-800">{type.label}</span>
            </p>
          </div>

          <div>
            <Label htmlFor="quick-add-date">Date</Label>
            <Input
              id="quick-add-date"
              type="date"
              value={draft.date}
              onChange={(event) => onChange({ date: event.target.value })}
            />
          </div>

          <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2">
            <div>
              <p className="text-[13px] font-medium text-slate-800">All day</p>
              <p className="text-[11px] text-slate-500">The month default</p>
            </div>
            <Switch
              checked={Boolean(draft.allDay)}
              onCheckedChange={(value) => onChange({ allDay: value })}
              aria-label="All day"
            />
          </div>

          {!draft.allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label htmlFor="quick-add-start">Starts</Label>
                <Input
                  id="quick-add-start"
                  type="time"
                  step={900}
                  value={draft.start || ""}
                  onChange={(event) => onChange({ start: event.target.value })}
                />
              </div>
              <div className="min-w-0">
                <Label htmlFor="quick-add-end">Ends</Label>
                <Input
                  id="quick-add-end"
                  type="time"
                  step={900}
                  value={draft.end || ""}
                  onChange={(event) => onChange({ end: event.target.value })}
                />
              </div>
              {timeInvalid && (
                <p className="col-span-2 text-[11px] font-medium text-red-600">
                  End time must be after the start time.
                </p>
              )}
            </div>
          )}

          {!canSave && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900">
              {mode === "managers" ? "Manager Schedules" : "Current Encore"} is a read-only
              preview. This form cannot save to Encore. Try the same draft in Sample data, or
              cancel without changes.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
          <Button variant="outline" size="sm" onClick={onClose} className="h-9">
            Cancel
          </Button>
          {canSave ? (
            <Button
              size="sm"
              onClick={onSave}
              disabled={!canSubmit}
              className="h-9 bg-blue-600 text-white hover:bg-blue-700"
            >
              Add for this day
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={onTryInSample}
              disabled={!draft.date}
              className="h-9 bg-blue-600 text-white hover:bg-blue-700"
            >
              Try in Sample data
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}