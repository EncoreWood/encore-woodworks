import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PtoCoverageFields from "@/components/timesheet/PtoCoverageFields";

export default function AcceptPtoDialog({ open, onOpenChange, entry, onConfirm, saving = false, error = "" }) {
  const [hours, setHours] = useState("");
  const [usePto, setUsePto] = useState(true);

  useEffect(() => {
    if (!open) return;
    setUsePto(true);
    setHours(entry?.entry_type === "pto" ? String(entry.hours_worked ?? 0) : String(entry?.hours_worked || ""));
  }, [open, entry?.id]);

  const value = Number(hours);
  const valid = !usePto || (hours.trim() !== "" && Number.isFinite(value) && value >= 0.01 && value <= 24);

  return (
    <Dialog open={open} onOpenChange={value => { if (!saving) onOpenChange(value); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Edit PTO coverage</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{entry?.employee_name} · {entry?.date}</p>
        <PtoCoverageFields usePto={usePto} onUsePtoChange={setUsePto} hours={hours} onHoursChange={setHours} disabled={saving} />
        {usePto && !valid && <p className="text-xs text-destructive">Enter PTO hours greater than 0 and no more than 24, or turn PTO off.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <p className="text-xs text-muted-foreground">Only this date is changed.</p>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button disabled={!valid || saving} onClick={() => onConfirm({ usePto, hours: usePto ? Number(value.toFixed(2)) : 0 })}>
            {saving ? "Saving..." : "Save PTO"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}