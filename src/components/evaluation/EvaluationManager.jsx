import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Search, Send, Loader2, ArrowLeft, FileText } from "lucide-react";
import EvaluationStatusBadge, { formatMoment } from "./EvaluationStatusBadge";
import EvaluationAnswersView from "./EvaluationAnswersView";
import SendEvaluationDialog from "./SendEvaluationDialog";
import EvaluationTemplateActions from "./EvaluationTemplateActions";
import EvaluationTemplatePreview from "./EvaluationTemplatePreview";
import EvaluationTemplateEditor from "./EvaluationTemplateEditor";

/**
 * Evaluation desk opened from the Employee Evaluation template on the Forms
 * page: search the active roster, send an evaluation, and read past answers.
 */
export default function EvaluationManager({ onBack, canManage }) {
  const [search, setSearch] = useState("");
  const [sendingTo, setSendingTo] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [templatePanel, setTemplatePanel] = useState(null); // null | preview | edit

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list("-created_date"),
    enabled: canManage,
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["evaluationRecent"],
    queryFn: async () => {
      const res = await base44.functions.invoke("employeeEvaluationAdmin", { action: "recent" });
      return res.data || { assignments: [], responses: [] };
    },
    enabled: canManage,
  });

  const { data: template } = useQuery({
    queryKey: ["evaluationTemplate"],
    queryFn: async () => {
      const res = await base44.functions.invoke("employeeEvaluationAdmin", { action: "template" });
      return res.data?.template || null;
    },
    enabled: canManage,
  });

  const activeEmployees = useMemo(() => {
    const term = search.trim().toLowerCase();
    return employees
      .filter((employee) => !employee.archived)
      .filter((employee) =>
        !term
          ? true
          : [employee.full_name, employee.email, employee.user_email, employee.position]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(term))
      )
      .slice(0, 12);
  }, [employees, search]);

  const assignments = data?.assignments || [];
  const responses = data?.responses || [];
  const responseByAssignment = useMemo(
    () => Object.fromEntries(responses.map((response) => [response.assignment_id, response])),
    [responses]
  );

  if (templatePanel === "preview") {
    return <EvaluationTemplatePreview onClose={() => setTemplatePanel(null)} />;
  }

  if (templatePanel === "edit") {
    return <EvaluationTemplateEditor onClose={() => setTemplatePanel(null)} />;
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
        <div className="flex items-center gap-3">
          {onBack && (
            <Button variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="w-4 h-4 mr-1" /> Forms
            </Button>
          )}
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-600" /> {template?.title || "Employee Evaluation"}
            </h2>
            <p className="text-sm text-slate-500">
              Template v{template?.version ?? 1} · {template?.fields?.length || 12} questions · private to admins
            </p>
          </div>
        </div>
        <EvaluationTemplateActions
          canManage={canManage}
          onPreview={() => setTemplatePanel("preview")}
          onEdit={() => setTemplatePanel("edit")}
        />
      </div>

      {!canManage ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            Employee evaluations are only available to admins and authorized managers.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <Card>
            <CardContent className="pt-5 space-y-3">
              <p className="text-sm font-semibold text-slate-800">Send an evaluation</p>
              <p className="text-xs text-slate-500">
                Search the active employee roster, then confirm the recipient and template before sending.
              </p>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search active employees"
                  className="pl-8"
                />
              </div>
              {loadingEmployees ? (
                <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                  <Loader2 className="w-3 h-3 animate-spin" /> Loading roster…
                </div>
              ) : activeEmployees.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">No active employees match that search.</p>
              ) : (
                <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                  {activeEmployees.map((employee) => (
                    <button
                      key={employee.id}
                      onClick={() => setSendingTo(employee)}
                      className="w-full flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-left hover:border-amber-300 transition-colors"
                    >
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium text-slate-800 truncate">
                          {employee.full_name}
                        </span>
                        <span className="block text-[11px] text-slate-500 truncate">
                          {employee.user_email || employee.email || "No work email on file"}
                        </span>
                      </span>
                      <Send className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-slate-800">Recent evaluations</p>
                <span className="text-[11px] text-slate-400">{assignments.length} total</span>
              </div>

              {isLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-400 py-6">
                  <Loader2 className="w-3 h-3 animate-spin" /> Loading…
                </div>
              ) : isError ? (
                <p className="text-sm text-slate-400 py-6">
                  Evaluations could not be loaded for this account.
                </p>
              ) : assignments.length === 0 ? (
                <p className="text-sm text-slate-400 py-6">No evaluations have been sent yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {assignments.map((assignment) => {
                    const response = responseByAssignment[assignment.id];
                    return (
                      <div key={assignment.id} className="py-2.5 flex items-center gap-2 flex-wrap">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {assignment.employee_name || "Employee"} · {assignment.cycle_label}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {assignment.status === "submitted"
                              ? `Submitted ${formatMoment(assignment.submitted_at)}`
                              : assignment.delivered_at
                              ? `Sent ${formatMoment(assignment.delivered_at)}`
                              : `Created ${formatMoment(assignment.created_date)}`}
                          </p>
                          {assignment.delivery_error && (
                            <p className="text-[11px] text-red-600">{assignment.delivery_error}</p>
                          )}
                        </div>
                        <EvaluationStatusBadge status={assignment.status} />
                        {response && (
                          <Button size="sm" variant="outline" onClick={() => setViewing(response)}>
                            View answers
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <SendEvaluationDialog
        open={!!sendingTo}
        onOpenChange={(open) => !open && setSendingTo(null)}
        employee={sendingTo}
        onSent={() => refetch()}
      />

      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {viewing?.employee_name} — {viewing?.cycle_label}
            </DialogTitle>
          </DialogHeader>
          <EvaluationAnswersView response={viewing} />
        </DialogContent>
      </Dialog>
    </div>
  );
}