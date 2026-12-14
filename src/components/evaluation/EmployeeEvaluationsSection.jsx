import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Send, Loader2, FileText, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import EvaluationStatusBadge, { formatMoment } from "./EvaluationStatusBadge";
import EvaluationAnswersView from "./EvaluationAnswersView";
import SendEvaluationDialog from "./SendEvaluationDialog";

/** Evaluations panel on the employee card — managers only. */
export default function EmployeeEvaluationsSection({ employee }) {
  const [sendOpen, setSendOpen] = useState(false);
  const [viewing, setViewing] = useState(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["employeeEvaluations", employee?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke("employeeEvaluationAdmin", {
        action: "list",
        employee_id: employee.id,
      });
      return res.data || { assignments: [], responses: [] };
    },
    enabled: !!employee?.id,
  });

  const assignments = data?.assignments || [];
  const responses = data?.responses || [];

  return (
    <div className="border-t pt-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
          <FileText className="w-4 h-4 text-slate-400" /> Employee Evaluations
        </h4>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setSendOpen(true)}
          className="border-amber-300 text-amber-700 hover:bg-amber-50"
        >
          <Send className="w-3 h-3 mr-1.5" /> Send Evaluation
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
          <Loader2 className="w-3 h-3 animate-spin" /> Loading evaluations…
        </div>
      ) : isError ? (
        <p className="text-xs text-slate-400">
          Evaluations are only visible to admins and authorized managers.
        </p>
      ) : assignments.length === 0 ? (
        <p className="text-sm text-slate-400">No evaluations sent yet.</p>
      ) : (
        <div className="space-y-2">
          {assignments.map((assignment) => (
            <div key={assignment.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <EvaluationStatusBadge status={assignment.status} />
                <span className="text-sm font-medium text-slate-800">{assignment.cycle_label}</span>
                <span className="text-[11px] text-slate-400 ml-auto">
                  {assignment.status === "submitted"
                    ? `Submitted ${formatMoment(assignment.submitted_at)}`
                    : assignment.delivered_at
                    ? `Sent ${formatMoment(assignment.delivered_at)}`
                    : formatMoment(assignment.created_date)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {assignment.employee_name || employee?.full_name} · delivered to{" "}
                {assignment.account_email || assignment.employee_email || "no account"}
              </p>
              {assignment.status === "delivery_failed" && assignment.delivery_error && (
                <p className="flex items-start gap-1.5 text-[11px] text-red-600 mt-1">
                  <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                  {assignment.delivery_error}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {responses.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
            Responses
          </p>
          <div className="space-y-1.5">
            {responses.map((response) => (
              <button
                key={response.id}
                onClick={() => setViewing(response)}
                className="w-full flex items-center gap-2 p-2 bg-white border border-slate-200 rounded-lg hover:border-amber-300 transition-colors text-left"
              >
                <span className="text-xs font-semibold text-slate-800">{response.cycle_label}</span>
                <span className="text-[11px] text-slate-400">v{response.template_version}</span>
                <span className="text-[11px] text-slate-500 ml-auto">
                  {response.submitted_at
                    ? format(new Date(response.submitted_at), "MMM d, yyyy h:mm a")
                    : ""}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <SendEvaluationDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        employee={employee}
        onSent={() => refetch()}
      />

      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewing?.employee_name} — {viewing?.cycle_label}</DialogTitle>
          </DialogHeader>
          <EvaluationAnswersView response={viewing} />
        </DialogContent>
      </Dialog>
    </div>
  );
}