import { format } from "date-fns";
import { Lock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { displayTime, parseDateKey } from "./testerData";
import { itemLabel } from "@/lib/testerJobLabel";

// Current Encore and Manager Schedules details: concise and read-only. No edit,
// delete or move controls, and no notes, attendees or contact details.
export default function LiveEventDetailsDialog({
  open,
  event,
  onClose,
  note = "Read-only preview of your Encore calendar. To change this item, open it from the Calendar tab.",
}) {
  if (!event) return null;
  const date = parseDateKey(event.date);

  // The job rides in the title (title · job) so it is never printed twice.
  const facts = [
    event.owner ? { label: "Manager", value: event.owner } : null,
    event.subtitle ? { label: "For", value: event.subtitle } : null,
    event.multiDay ? { label: "Spans", value: "Multiple days" } : null,
    event.completed ? { label: "Status", value: "Marked complete" } : null,
  ].filter(Boolean);

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: event.accent }}
            />
            <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              {event.category}
            </span>
          </div>
          <DialogTitle className="text-base leading-snug text-slate-900">
            {itemLabel(event)}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {date ? format(date, "EEEE, MMMM d, yyyy") : event.date}
            {" · "}
            {event.allDay ? "All day" : displayTime(event)}
          </DialogDescription>
        </DialogHeader>

        {facts.length > 0 && (
          <dl className="space-y-1.5 text-[13px]">
            {facts.map((fact) => (
              <div key={fact.label} className="flex gap-2">
                <dt className="w-14 shrink-0 text-slate-400">{fact.label}</dt>
                <dd className="min-w-0 flex-1 text-slate-700">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <p className="flex items-start gap-1.5 rounded-md bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
          <Lock className="mt-[1px] h-3 w-3 shrink-0" aria-hidden="true" />
          {note}
        </p>
      </DialogContent>
    </Dialog>
  );
}