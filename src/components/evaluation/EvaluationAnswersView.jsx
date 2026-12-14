import React from "react";
import { format } from "date-fns";

const labelFor = (field, cycleLabel) =>
  String(field.label || "").replace("{cycle_label}", cycleLabel || "");

const asDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, "MMM d, yyyy");
};

const humanize = (key) => key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Fallback when a submission carries no question snapshot. */
const GenericAnswers = ({ answers }) => (
  <div className="space-y-3">
    {Object.entries(answers).map(([key, value]) => (
      <div key={key} className="space-y-1">
        <p className="text-sm font-semibold text-slate-800">{humanize(key)}</p>
        <p className="text-sm text-slate-600 whitespace-pre-wrap">
          {typeof value === "object" && value !== null
            ? Object.entries(value).map(([k, v]) => `${humanize(k)}: ${v}`).join(" · ")
            : String(value || "") || "Not answered"}
        </p>
      </div>
    ))}
  </div>
);

/** Full read-only answers for one accepted submission. */
export default function EvaluationAnswersView({ response }) {
  if (!response) return null;
  const answers = response.answers || {};
  const snapshot = response.template_snapshot || {};
  const fields = Array.isArray(snapshot.fields) ? snapshot.fields : [];
  const cycleLabel = response.cycle_label || snapshot.cycle_label || "";

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm font-semibold text-slate-900">{response.employee_name || "Employee"}</p>
        <p className="text-xs text-slate-500 mt-0.5">
          {response.cycle_label} evaluation · Template v{response.template_version} · Submitted{" "}
          {asDate(response.submitted_at)}
        </p>
        {response.submitted_by_email && (
          <p className="text-xs text-slate-400 mt-0.5">Submitted from {response.submitted_by_email}</p>
        )}
      </div>

      {fields.length === 0 && <GenericAnswers answers={answers} />}

      {fields.map((field) => {
        if (field.type === "rating_matrix") {
          const picked = answers[field.key] || {};
          return (
            <div key={field.key} className="space-y-2">
              <p className="text-sm font-semibold text-slate-800">{labelFor(field, cycleLabel)}</p>
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
                {(field.rows || []).map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="text-xs text-slate-600">{row.label}</span>
                    <span className="text-xs font-semibold text-slate-900 text-right">
                      {picked[row.key] || "—"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        const value = answers[field.key];
        const shown =
          field.type === "date"
            ? asDate(value)
            : field.type === "scale"
            ? value
              ? `${value} / ${field.max || 5}`
              : "—"
            : value || "";

        return (
          <div key={field.key} className="space-y-1">
            <p className="text-sm font-semibold text-slate-800">{labelFor(field, cycleLabel)}</p>
            <p className="text-sm text-slate-600 whitespace-pre-wrap">
              {shown || <span className="text-slate-400">Not answered</span>}
            </p>
          </div>
        );
      })}
    </div>
  );
}