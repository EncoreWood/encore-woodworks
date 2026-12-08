import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function PtoCoverageFields({ usePto, onUsePtoChange, hours, onHoursChange, disabled = false }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Checkbox id="day-use-pto" checked={usePto} onCheckedChange={value => {
          onUsePtoChange(value === true);
          window.base44NativeBridge?.haptics?.selection();
        }} disabled={disabled} />
        <Label htmlFor="day-use-pto">Use PTO for this day</Label>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="day-pto-hours">PTO hours for this date</Label>
        <Input id="day-pto-hours" type="number" inputMode="decimal" min="0.01" max="24" step="0.01"
          value={usePto ? hours : "0"} onChange={event => onHoursChange(event.target.value)}
          disabled={!usePto || disabled} placeholder="Enter hours" />
      </div>
      <p className="text-xs text-muted-foreground">
        {usePto ? "Only the hours entered will be paid and deducted from PTO." : "Unpaid time off. No PTO hours will be paid or deducted."}
      </p>
    </div>
  );
}