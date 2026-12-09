import { addDays, format, isSameDay } from "date-fns";
import { ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Read-only detail for one Google event: title, start/end and an optional
// Google Calendar link. No attendees, notes, location or edit actions.
export default function GoogleEventDialog({ event, onOpenChange }) {
  const google = event?.google || {};
  const start = google.start instanceof Date ? google.start : null;
  const end = google.end instanceof Date ? google.end : null;

  const when = (() => {
    if (!start) return null;
    if (google.allDay) {
      // Google's all-day end is exclusive; show the last day it covers.
      const lastDay = end ? addDays(end, -1) : null;
      if (lastDay && !isSameDay(start, lastDay)) {
        return `${format(start, "EEE, MMM d, yyyy")} – ${format(lastDay, "EEE, MMM d, yyyy")} · All day`;
      }
      return `${format(start, "EEE, MMM d, yyyy")} · All day`;
    }
    if (end) return `${format(start, "EEE, MMM d, yyyy · h:mm a")} – ${format(end, "h:mm a")}`;
    return format(start, "EEE, MMM d, yyyy · h:mm a");
  })();

  return (
    <Dialog open={!!event} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="break-words pr-6 text-base">{event?.title || "Google event"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">Google Calendar · read only</p>
          {when && <p className="text-sm text-slate-700">{when}</p>}
          {google.link && (
            <a
              href={google.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
            >
              Open in Google Calendar <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}