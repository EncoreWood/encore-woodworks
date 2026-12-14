import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Eye, Loader2 } from "lucide-react";
import FormFieldAnswer from "./FormFieldAnswer";

/**
 * The responder: a centered title card, then one card per question, the way a
 * Google Form reads. Passing no onSubmit makes it a read-only preview — it
 * never saves anything by itself.
 */
export default function FormFillView({
  title,
  description,
  fields = [],
  values = {},
  onChange = () => {},
  disabled = false,
  onSubmit,
  onCancel,
  submitting = false,
  submitLabel = "Submit form",
  error = "",
  note = "",
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        {onCancel ? (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {note ? (
          <span className="flex items-center gap-1.5 text-[11px] text-amber-800">
            <Eye className="w-3.5 h-3.5" /> {note}
          </span>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        <div className="h-2 bg-amber-600" />
        <CardContent className="space-y-1.5 pt-5">
          <h2 className="text-xl font-bold text-slate-900">{title || "Untitled form"}</h2>
          {description ? (
            <p className="whitespace-pre-wrap text-sm text-slate-600">{description}</p>
          ) : null}
        </CardContent>
      </Card>

      {fields.map((field, index) => (
        <Card key={field.id || index}>
          <CardContent className="space-y-3 pt-5">
            <p className="text-sm font-semibold text-slate-800">
              {field.label || `Question ${index + 1}`}
              {field.required ? <span className="text-red-500"> *</span> : null}
            </p>
            <FormFieldAnswer
              field={field}
              value={values[field.id]}
              onChange={(value) => onChange(field.id, value)}
              disabled={disabled}
            />
          </CardContent>
        </Card>
      ))}

      {fields.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            This form has no questions yet.
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      ) : null}

      {onSubmit ? (
        <Button
          onClick={onSubmit}
          disabled={disabled || submitting}
          className="h-11 w-full bg-amber-600 hover:bg-amber-700"
        >
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitLabel}
        </Button>
      ) : null}
    </div>
  );
}