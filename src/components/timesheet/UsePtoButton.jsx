import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Wallet, Check } from "lucide-react";
import AcceptPtoDialog from "@/components/timesheet/AcceptPtoDialog";

/**
 * Covers a logged sick day with PTO.
 * Admins apply it straight away; employees send a request an admin approves
 * right here (entering the hours) or in the Time Off Requests list, which
 * converts that sick entry to PTO.
 */
export default function UsePtoButton({ entry, isAdmin = false, pending = false, ptoRequest = null, className = "" }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saveError, setSaveError] = useState("");

  const isPending = pending || Boolean(ptoRequest);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
    queryClient.invalidateQueries({ queryKey: ["vacations"] });
    queryClient.invalidateQueries({ queryKey: ["allVacations"] });
    queryClient.invalidateQueries({ queryKey: ["employeeVacations"] });
  };

  const handleClick = async (e) => {
    e.stopPropagation();
    if (isAdmin) {
      setSaveError("");
      setDialogOpen(true);
      return;
    }
    setSaving(true);
    try {
      {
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
        refresh();
        toast({ title: "PTO request sent", description: "An admin will review using your PTO for this sick day." });
      }
    } catch (err) {
      console.error("Failed to use PTO for sick day:", err);
      toast({ variant: "destructive", title: "Couldn't use PTO", description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleAccept = async ({ usePto, hours }) => {
    setSaving(true);
    setSaveError("");
    try {
      const { data } = await base44.functions.invoke("setTimeOffPto", {
        entry_id: entry.id, use_pto: usePto, hours, request_id: ptoRequest?.id
      });
      if (data.error) throw new Error(data.error);
      refresh();
      setDialogOpen(false);
      window.base44NativeBridge?.haptics?.notification('success');
      toast({ title: "PTO coverage saved", description: usePto ? `${hours.toFixed(2)} PTO hours for ${entry.date}.` : `${entry.date} is unpaid. No PTO used.` });
    } catch (err) {
      console.error("Failed to save PTO coverage:", err);
      const message = err.response?.data?.error || err.message;
      setSaveError(message);
      window.base44NativeBridge?.haptics?.notification('error');
      toast({ variant: "destructive", title: "Couldn't save PTO coverage", description: message });
    } finally {
      setSaving(false);
    }
  };

  if (isPending && !isAdmin) {
    return (
      <span className={`text-[11px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full ${className}`}>
        PTO requested
      </span>
    );
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={saving && !dialogOpen}
        onClick={handleClick}
        className={`h-7 text-xs gap-1 border-amber-300 text-amber-700 hover:bg-amber-50 ${className}`}
      >
        {isPending ? <Check className="w-3 h-3" /> : <Wallet className="w-3 h-3" />}
        {entry.entry_type === "pto" ? "Edit PTO" : isPending ? "Accept PTO" : "Use PTO"}
      </Button>
      <AcceptPtoDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        entry={entry}
        saving={saving}
        error={saveError}
        onConfirm={handleAccept}
      />
    </>
  );
}