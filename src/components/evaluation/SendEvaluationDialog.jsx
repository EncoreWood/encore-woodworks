import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Send, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

/**
 * Explicit confirmation before an evaluation is delivered. Shows the employee,
 * the exact account it will reach and the template version being sent.
 */
export default function SendEvaluationDialog({ open, onOpenChange, employee, onSent }) {
  const [template, setTemplate] = useState(null);
  const [cycleLabel, setCycleLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const workEmail = (employee?.user_email || employee?.email || "").trim();
  const ratingRows =
    template?.fields?.find((field) => field.type === "rating_matrix")?.rows?.length || 0;

  useEffect(() => {
    if (!open) return;
    setError("");
    setTemplate(null);
    setLoading(true);
    base44.functions
      .invoke("employeeEvaluationAdmin", { action: "template" })
      .then((res) => {
        setTemplate(res.data?.template || null);
        setCycleLabel(res.data?.template?.default_cycle_label || "2026");
      })
      .catch((err) => setError(err?.response?.data?.error || "Could not load the evaluation template."))
      .finally(() => setLoading(false));
  }, [open]);

  const send = async () => {
    if (!employee) return;
    setSending(true);
    setError("");
    try {
      const res = await base44.functions.invoke("employeeEvaluationAdmin", {
        action: "send",
        employee_id: employee.id,
        cycle_label: cycleLabel,
      });
      const data = res.data || {};
      if (data.duplicate) {
        toast.info(data.message || "That evaluation was already sent.");
      } else {
        toast.success(data.message || "Evaluation sent.");
      }
      onSent?.(data.assignment);
      onOpenChange(false);
    } catch (err) {
      setError(err?.response?.data?.error || "The evaluation could not be sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Send Employee Evaluation</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-6">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading template…
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <p className="text-xs uppercase tracking-wide text-slate-400 font-semibold">Recipient</p>
              <p className="text-sm font-semibold text-slate-900">{employee?.full_name}</p>
              <p className="text-xs text-slate-600">{workEmail || "No work email on file"}</p>
              <p className="text-[11px] text-slate-500">
                Delivered to this person's in-app notifications only.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 space-y-1">
              <p className="text-xs uppercase tracking-wide text-slate-400 font-semibold">Template</p>
              <p className="text-sm font-semibold text-slate-900">
                {template?.title || "Employee Evaluation"} · v{template?.version ?? 1}
              </p>
              <p className="text-[11px] text-slate-500">
                {template?.fields?.length || 12} questions
                {ratingRows ? `, including the ${ratingRows} self-rating rows` : ""}.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Evaluation cycle</Label>
              <Input value={cycleLabel} onChange={(e) => setCycleLabel(e.target.value)} maxLength={40} />
              <p className="text-[11px] text-slate-400">
                Labels the {cycleLabel || "current"} goals question. A later cycle is a separate evaluation.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
                Cancel
              </Button>
              <Button
                onClick={send}
                disabled={sending || !workEmail}
                className="bg-amber-600 hover:bg-amber-700"
              >
                {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                Send evaluation
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}