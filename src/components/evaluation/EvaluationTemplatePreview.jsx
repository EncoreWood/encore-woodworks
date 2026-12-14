import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Eye, Loader2 } from "lucide-react";
import EvaluationField from "./EvaluationField";
import useEvaluationTemplate from "./useEvaluationTemplate";

/**
 * Read-only preview of the current template using the employee-facing
 * renderer, with a placeholder name. It reads the template only: no
 * assignment, no employee record, no write, no send.
 */
export default function EvaluationTemplatePreview({ onClose }) {
  const { template, isLoading, isError, refetch } = useEvaluationTemplate(true);
  const fields = template?.fields || [];
  const cycleLabel = template?.default_cycle_label || "2026";

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        {template && (
          <span className="text-[11px] text-slate-500">
            Template v{template.version} · {fields.length} questions
          </span>
        )}
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-14 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading template…
          </CardContent>
        </Card>
      ) : isError || !template ? (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-slate-600">The evaluation template could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-5 space-y-6">
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <Eye className="w-3.5 h-3.5 text-amber-700 mt-0.5 flex-shrink-0" />
              <p className="text-[11px] text-amber-800">
                Preview only: this is exactly what an employee sees, with a placeholder name. Nothing
                is saved or sent, and no employee data is used.
              </p>
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900">{template.title}</h3>
              {template.description && (
                <p className="text-sm text-slate-700 mt-1">{template.description}</p>
              )}
              <p className="text-[11px] text-slate-400 mt-2">
                {cycleLabel} cycle · Template v{template.version}
              </p>
            </div>

            {fields.map((field) => (
              <EvaluationField
                key={field.key}
                field={field}
                cycleLabel={cycleLabel}
                value={undefined}
                onChange={() => {}}
                disabled
                employeeName="Employee Name (preview)"
              />
            ))}

            <Button variant="outline" className="w-full" onClick={onClose}>
              Close preview
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}