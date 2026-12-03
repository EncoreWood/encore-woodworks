import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Wallet } from "lucide-react";

/**
 * Covers a logged sick day with PTO.
 * Admins apply it straight away; employees send a request an admin approves
 * in the Time Off Requests list, which converts that sick entry to PTO.
 */
export default function UsePtoButton({ entry, isAdmin = false, pending = false, className = "" }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  if (pending) {
    return (
      <span className={`text-[11px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full ${className}`}>
        PTO requested
      </span>
    );
  }

  const handleClick = async (e) => {
    e.stopPropagation();
    setSaving(true);
    try {
      if (isAdmin) {
        await base44.entities.TimeEntry.update(entry.id, {
          entry_type: "pto",
          notes: `${entry.notes ? `${entry.notes} · ` : ""}Covered by PTO`
        });
        toast({ title: "Sick day covered by PTO", description: `${(entry.hours_worked || 0).toFixed(2)} PTO hours applied.` });
      } else {
        await base44.entities.Vacation.create({
          employee_id: entry.employee_id,
          employee_name: entry.employee_name,
          request_type: "sick",
          start_date: entry.date,
          end_date: entry.date,
          use_pto: true,
          pto_hours_used: entry.hours_worked || 0,
          status: "pending",
          notes: "Requested PTO for a sick day"
        });
        toast({ title: "PTO request sent", description: "An admin will review using your PTO for this sick day." });
      }
      queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
      queryClient.invalidateQueries({ queryKey: ["vacations"] });
      queryClient.invalidateQueries({ queryKey: ["allVacations"] });
    } catch (err) {
      console.error("Failed to use PTO for sick day:", err);
      toast({ variant: "destructive", title: "Couldn't use PTO", description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={saving}
      onClick={handleClick}
      className={`h-7 text-xs gap-1 border-amber-300 text-amber-700 hover:bg-amber-50 ${className}`}
    >
      <Wallet className="w-3 h-3" /> {saving ? "Saving..." : "Use PTO"}
    </Button>
  );
}