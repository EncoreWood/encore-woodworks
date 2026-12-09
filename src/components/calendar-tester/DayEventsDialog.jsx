import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CALENDAR_BY_ID, formatTimeLabel, sortDayEvents } from "./testerData";

export default function DayEventsDialog({ open, date, events, onClose, onOpenEvent, onOpenDay }) {
  if (!date) return null;
  const list = [...events].sort(sortDayEvents);

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[85dvh] max-w-sm overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{format(date, "EEEE, MMMM d")}</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {list.length} sample {list.length === 1 ? "event" : "events"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1">
          {list.map((item) => {
            const calendar = CALENDAR_BY_ID[item.calendar] || CALENDAR_BY_ID.shop;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenEvent(item)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-slate-50"
              >
                <span className="w-16 shrink-0 text-[11px] font-medium tabular-nums text-slate-500">
                  {item.allDay ? "All day" : formatTimeLabel(item.start)}
                </span>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: calendar.accent }}
                />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-800">
                  {item.title}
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