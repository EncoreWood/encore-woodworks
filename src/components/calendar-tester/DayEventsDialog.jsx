import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { displayTime, eventTone, sortDayEvents } from "./testerData";
import { itemLabel, jobLabel } from "@/lib/testerJobLabel";

export default function DayEventsDialog({
  open,
  date,
  events,
  dataLabel = "sample",
  itemNoun = "event",
  onClose,
  onOpenEvent,
  onOpenDay,
}) {
  if (!date) return null;
  const list = [...events].sort(sortDayEvents);

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[85dvh] max-w-sm overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{format(date, "EEEE, MMMM d")}</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {list.length} {dataLabel} {list.length === 1 ? itemNoun : `${itemNoun}s`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1">
          {list.map((item) => {
            const calendar = eventTone(item);
            const job = jobLabel(item);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenEvent(item)}
                title={itemLabel(item)}
                aria-label={`${itemLabel(item)}, ${calendar.label}`}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-slate-50"
              >
                <span className="w-16 shrink-0 text-[11px] font-medium tabular-nums text-slate-500">
                  {item.allDay ? "All day" : displayTime(item)}
                </span>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: calendar.accent }}
                />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-800">
                  {item.title}
                  {job && <span className="font-normal text-slate-500"> · {job}</span>}
                </span>
              </button>
            );
          })}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onOpenDay(date)}
          className="h-9 w-full"
        >
          Open day view
        </Button>
      </DialogContent>
    </Dialog>
  );
}