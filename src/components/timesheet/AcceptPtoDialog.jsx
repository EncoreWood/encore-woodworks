import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Asks the admin how many PTO hours to apply when accepting a sick day's PTO request.
 */
export default function AcceptPtoDialog({ open, onOpenChange, entry, onConfirm, saving = false }) {
  const [hours, setHours] = useState("");

  useEffect(() => {
    if (!open) return;
    const suggested = entry?.hours_worked != null ? entry.hours_worked : 0;
    setHours(suggested ? String(suggested) : "");
  }, [open, entry]);

  const value = parseFloat(hours);
  const valid = !Number.isNaN(value) && value > 0 && value <= 24;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Accept PTO request</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            {entry?.employee_name} · {entry?.date}
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="pto-hours" className="text-xs font-semibold text-slate-600">PTO hours to apply</Label>
            <Input
              id="pto-hours"
              type="number"
              step="0.25"
              min="0"
              max="24"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="0.00"
              autoFocus
            />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button
            className="bg-amber-600 hover:bg-amber-700 text-white"
            disabled={!valid || saving}
            onClick={() => onConfirm(parseFloat(value.toFixed(2)))}
          >
            {saving ? "Applying..." : "Accept PTO"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}