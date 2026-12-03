import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Schedule a meeting for one task on this project (date, time, short note). */
export default function TaskMeetingDialog({ open, onOpenChange, item, onSave }) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    setDate(item?.meeting_date || "");
    setTime(item?.meeting_time || "");
    setNote(item?.meeting_note || "");
  }, [open, item]);

  const commit = (patch) => {
    onSave(patch);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle className="text-base">Schedule a meeting</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-slate-500">Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-500">Time</Label>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-slate-500">Note</Label>
            <Input
              value={note}
              placeholder="Who / where / what"
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          {item?.meeting_date && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => commit({ meeting_date: "", meeting_time: "", meeting_note: "" })}
            >
              Clear
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            className="bg-amber-600 hover:bg-amber-700"
            onClick={() =>
              commit({ meeting_date: date, meeting_time: time, meeting_note: note })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}