import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, ShieldAlert, CheckCircle2, Send } from "lucide-react";
import { format } from "date-fns";
import EvaluationField from "@/components/evaluation/EvaluationField";
import EvaluationAnswersView from "@/components/evaluation/EvaluationAnswersView";

/**
 * Private evaluation form. The assignment id comes from the employee's own
 * notification link; the server matches the signed-in account to exactly one
 * active Employee record and refuses anyone else. Nothing about the roster is
 * sent to this page.
 */
export default function EmployeeEvaluation() {
  const assignmentId = useMemo(
    () => new URLSearchParams(window.location.search).get("assignment") || "",
    []
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [payload, setPayload] = useState(null);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!assignmentId) {
        setLoading(false);
        setError({
          message: "Open this evaluation from your notification in the app, or from the link your manager sent you.",
        });
        return;
      }
      try {
        const res = await base44.functions.invoke("employeeEvaluationSelf", {
          action: "open",
          assignment_id: assignmentId,
        });
        if (cancelled) return;
        const data = res.data || {};
        setPayload(data);
        setSubmitted(data.response || null);
        setAnswers((prev) => ({
          date: format(new Date(), "yyyy-MM-dd"),
          position_area: data.employee?.position || "",
          ...(data.response?.answers || {}),
          ...prev,
        }));
      } catch (err) {
        const status = err?.response?.status;
        if (status === 401) {
          base44.auth.redirectToLogin(window.location.href);
          return;
        }
        if (cancelled) return;
        setError({
          message:
            err?.response?.data?.error ||
            "This evaluation could not be opened. Check with your manager.",
          reason: err?.response?.data?.reason,
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [assignmentId]);

  const setField = (key, value) => setAnswers((prev) => ({ ...prev, [key]: value }));

  const submit = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await base44.functions.invoke("employeeEvaluationSelf", {
        action: "submit",
        assignment_id: assignmentId,
        answers,
      });
      setSubmitted(res.data?.response || null);
    } catch (err) {
      if (err?.response?.status === 401) {
        base44.auth.redirectToLogin(window.location.href);
        return;
      }
      setSubmitError(
        err?.response?.data?.error || "Your answers could not be saved. Try again in a moment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const shell = (children) => (
    <div className="min-h-full bg-slate-50">
      <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10">
        <div className="rounded-2xl bg-gradient-to-br from-amber-600 to-amber-700 text-white px-5 py-4 mb-5 shadow-sm">
          <p className="text-[11px] uppercase tracking-[0.18em] text-amber-100 font-semibold">Encore Woodworks</p>
          <h1 className="text-xl sm:text-2xl font-bold mt-0.5">
            {payload?.template?.title || "Employee Evaluation"}
          </h1>
        </div>
        {children}
      </div>
    </div>
  );

  if (loading) {
    return shell(
      <Card>
        <CardContent className="py-14 flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 text-amber-600 animate-spin" />
          <p className="text-sm text-slate-500">Opening your evaluation…</p>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return shell(
      <Card>
        <CardContent className="py-10 text-center space-y-3 px-6">
          <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">This evaluation can't be opened here</p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">{error.message}</p>
          {error.reason === "not_yours" && (
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Each evaluation belongs to one employee and is only available from that person's own account.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  if (submitted) {
    return shell(
      <Card>
        <CardContent className="pt-6 space-y-5">
          <div className="flex items-center gap-2 rounded-xl bg-green-50 border border-green-200 px-3 py-2.5">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
            <div>
              <p className="text-sm font-semibold text-green-800">Evaluation submitted</p>
              <p className="text-[11px] text-green-700">
                Received {format(new Date(submitted.submitted_at), "MMM d, yyyy 'at' h:mm a")}. These are your
                saved answers.
              </p>
            </div>
          </div>
          <EvaluationAnswersView response={submitted} />
        </CardContent>
      </Card>
    );
  }

  return shell(
    <Card>
      <CardContent className="pt-6 space-y-6">
        <div>
          <p className="text-sm text-slate-700">{payload?.template?.description}</p>
          <p className="text-[11px] text-slate-400 mt-2">
            {payload?.assignment?.cycle_label} cycle · Template v{payload?.template?.version} · Only you and
            authorized managers can see your answers.
          </p>
        </div>

        {payload?.template?.fields?.map((field) => (
          <EvaluationField
            key={field.key}
            field={field}
            cycleLabel={payload?.assignment?.cycle_label || payload?.template?.cycle_label}
            value={answers[field.key]}
            onChange={setField}
            employeeName={payload?.employee?.full_name}
          />
        ))}

        {submitError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {submitError}
          </div>
        )}

        <Button
          onClick={submit}
          disabled={submitting}
          className="w-full bg-amber-600 hover:bg-amber-700 h-11"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Send className="w-4 h-4 mr-2" />
          )}
          Submit evaluation
        </Button>
      </CardContent>
    </Card>
  );
}