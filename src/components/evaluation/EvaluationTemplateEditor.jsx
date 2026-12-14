import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import EvaluationQuestionCard from "./EvaluationQuestionCard";
import useEvaluationTemplate, { EVALUATION_TEMPLATE_QUERY_KEY } from "./useEvaluationTemplate";
import { MAX_FIELDS, draftFrom, draftIssues, duplicateQuestion, newQuestion } from "./templateDraft";

/**
 * Admin-only template editor. It never writes on open: a revision is created
 * only by pressing Save, and the save carries the version the editor started
 * from so a concurrent edit is reported instead of overwritten.
 */
export default function EvaluationTemplateEditor({ onClose }) {
  const { template, isLoading, isError, refetch } = useEvaluationTemplate(true);
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState(null);
  const [baseVersion, setBaseVersion] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [savedVersion, setSavedVersion] = useState(null);

  // The draft is derived on first paint, so opening the editor is a pure read.
  const source = draft || (template ? draftFrom(template) : null);
  const version = baseVersion ?? template?.version ?? 1;
  const issues = source ? draftIssues(source) : [];
  const canSave = Boolean(source) && dirty && !saving && issues.length === 0;

  const update = (patch) => {
    setDraft({ ...(source || draftFrom(template)), ...patch });
    setDirty(true);
    setSavedVersion(null);
    setError("");
  };

  const updateField = (index, patch) =>
    update({ fields: source.fields.map((field, i) => (i === index ? { ...field, ...patch } : field)) });

  const moveField = (index, direction) => {
    const target = index + direction;
    // Index 0 is the locked identity question and can never be displaced.
    if (target < 1 || target >= source.fields.length) return;
    const fields = [...source.fields];
    [fields[index], fields[target]] = [fields[target], fields[index]];
    update({ fields });
  };

  const duplicateField = (index) => {
    const fields = [...source.fields];
    fields.splice(index + 1, 0, duplicateQuestion(source.fields[index]));
    update({ fields });
  };

  const removeField = (index) => update({ fields: source.fields.filter((_, i) => i !== index) });

  const addQuestion = () => update({ fields: [...source.fields, newQuestion("text")] });

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError("");
    setStale(false);
    setSavedVersion(null);
    try {
      const res = await base44.functions.invoke("employeeEvaluationAdmin", {
        action: "save_template",
        base_version: version,
        title: source.title,
        description: source.description,
        fields: source.fields,
      });
      const next = res.data?.template || null;
      if (next) {
        setDraft(draftFrom(next));
        setBaseVersion(next.version);
        setSavedVersion(next.version);
        setDirty(false);
        toast.success(`Template v${next.version} saved. New evaluations will use it.`);
        queryClient.invalidateQueries({ queryKey: EVALUATION_TEMPLATE_QUERY_KEY });
      }
    } catch (err) {
      const data = err?.response?.data || {};
      if (err?.response?.status === 409 && data.stale) {
        setStale(true);
        setError(data.error || "This template changed while you were editing it.");
      } else {
        setError(data.error || "The template could not be saved.");
      }
    } finally {
      setSaving(false);
    }
  };

  const reloadLatest = async () => {
    const res = await refetch();
    const latest = res?.data || null;
    if (latest) {
      setDraft(draftFrom(latest));
      setBaseVersion(latest.version);
    }
    setDirty(false);
    setStale(false);
    setError("");
    setSavedVersion(null);
  };

  const cancel = () => {
    if (dirty && !window.confirm("Discard the unsaved changes to the evaluation template?")) return;
    onClose();
  };

  const header = (
    <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={cancel}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Edit evaluation template</h2>
          <p className="text-[11px] text-slate-500">
            Template v{version} · used for new evaluations only
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={cancel} disabled={saving}>
          Cancel
        </Button>
        <Button
          size="sm"
          onClick={save}
          disabled={!canSave}
          className="bg-amber-600 hover:bg-amber-700"
        >
          {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
          Save template
        </Button>
      </div>
    </div>
  );

  if (isLoading && !source) {
    return (
      <div className="max-w-3xl mx-auto">
        {header}
        <Card>
          <CardContent className="py-14 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading template…
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!source) {
    return (
      <div className="max-w-3xl mx-auto">
        {header}
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-slate-600">The evaluation template could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      {header}

      {stale && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-semibold text-amber-900">Someone else saved this template</p>
            <p className="text-[11px] text-amber-800 mt-0.5">
              {error || "Reload the latest questions before saving your changes."}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-2 h-8 text-xs"
              onClick={reloadLatest}
            >
              <RefreshCw className="w-3 h-3 mr-1" /> Reload latest questions
            </Button>
          </div>
        </div>
      )}

      {!stale && error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
          <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-red-700">{error}</p>
        </div>
      )}

      {savedVersion && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-green-800">
            Saved as template v{savedVersion}. New evaluations use it; evaluations already sent keep
            the questions they were sent with.
          </p>
        </div>
      )}

      <Card className="mb-4">
        <CardContent className="pt-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="template-title" className="text-xs font-semibold text-slate-700">
              Template title
            </Label>
            <Input
              id="template-title"
              value={source.title}
              maxLength={120}
              onChange={(event) => update({ title: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="template-description" className="text-xs font-semibold text-slate-700">
              Instructions shown above the questions
            </Label>
            <Textarea
              id="template-description"
              rows={3}
              maxLength={2000}
              value={source.description}
              onChange={(event) => update({ description: event.target.value })}
            />
          </div>
          <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400 mt-0.5 flex-shrink-0" />
            Employee Name is filled in by the app from the signed-in employee's own record. It is not
            editable here and never comes from an answer.
          </p>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {source.fields.map((field, index) => (
          <EvaluationQuestionCard
            key={`${field.key || "new"}-${index}`}
            field={field}
            index={index}
            total={source.fields.length}
            onChange={(patch) => updateField(index, patch)}
            onMove={(direction) => moveField(index, direction)}
            onDuplicate={() => duplicateField(index)}
            onRemove={() => removeField(index)}
          />
        ))}
      </div>

      <Button
        variant="outline"
        className="w-full mt-3"
        onClick={addQuestion}
        disabled={source.fields.length > MAX_FIELDS}
      >
        <Plus className="w-4 h-4 mr-2" /> Add question
      </Button>

      {issues.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
          {issues.map((issue) => (
            <li key={issue} className="text-[11px] text-amber-800">
              {issue}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[11px] text-slate-500">
          {dirty
            ? "Saving creates a new template version. Past evaluations are not changed."
            : "Change something to enable Save."}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={cancel} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!canSave} className="bg-amber-600 hover:bg-amber-700">
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
            Save template
          </Button>
        </div>
      </div>
    </div>
  );
}