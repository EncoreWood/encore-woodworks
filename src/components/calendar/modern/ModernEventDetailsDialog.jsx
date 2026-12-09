import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DayEventsList from "@/components/calendar/DayEventsList";
import { parseDateKey } from "@/components/calendar-tester/testerData";

// One clicked event, shown with the Calendar's own row: the same complete
// checkboxes, edit and delete controls, project links and read-only Google
// detail that the existing day list offers. Every action is the page's existing
// handler, so permissions and writers are unchanged.
export default function ModernEventDetailsDialog({ detail, actions, onClose }) {
  if (!detail) return null;
  const event = detail.source;
  if (!event) return null;

  const date = parseDateKey(detail.date);
  const heading = date ? format(date, "EEEE, MMMM d") : detail.date;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-md"
        // A row that links away closes this card first, so the destination is
        // never hidden behind a dialog.
        onClickCapture={(clickEvent) => {
          if (clickEvent.target.closest?.("a")) onClose();
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-base leading-snug text-slate-900">
            {detail.title || event.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {heading}
            {" · "}
            {detail.allDay ? "All day" : detail.timeLabel || "All day"}
          </DialogDescription>
        </DialogHeader>

        <DayEventsList events={[event]} actions={actions} />

        <p className="text-[11px] leading-relaxed text-slate-400">
          Actions follow your existing calendar permissions.
        </p>
      </DialogContent>
    </Dialog>
  );
}