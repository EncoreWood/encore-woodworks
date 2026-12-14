import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Eye, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import QuestionEditorCard from "./QuestionEditorCard";
import FormFillView from "./FormFillView";
import { duplicateField, fieldIssues, newField } from "./formDraft";

/**
 * Google-Forms-style builder for the app's configurable Forms: a title card,
 * vertical question cards, a preview that never writes, and Save that only
 * fires on an actual edit. Leaving with unsaved changes asks first.
 */
export default function FormBuilder({ initialForm, onSave, onCancel, onDelete }) {
  const [draft, setDraft] = useState(() => ({
    name: initialForm?.name || "",
    description: initialForm?.description || "",
    active: initialForm?.active !== false,
    fields: (initialForm?.fields || []).map((field) => ({ ...field })),
  }));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState("");

  const issues = useMemo(() => {
    const list = fieldIssues(draft.fields);
    return String(draft.name || "").trim() ? list : ["Give this form a title.", ...list];
  }, [draft.fields, draft.name]);
  const canSave = dirty && !saving && issues.length === 0;

  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    setDirty(true);
    setError("");
  };

  const setFields = (next) => {
    setDraft((current) => ({
      ...current,
      fields: typeof next === "function" ? next(current.fields) : next,
    }));
    setDirty(true);
    setError("");
  };

  const updateField = (index, patch) =>
    setFields((fields) => fields.map((field, i) => (i === index ? { ...field, ...patch } : field)));

  const moveField = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= draft.fields.length) return;
    setFields((fields) => {
      const next = [...fields];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const duplicateAt = (index) =>
    setFields((fields) => {
      const next = [...fields];
      next.splice(index + 1, 0, duplicateField(fields[index]));
      return next;
    });

  const removeAt = (index) => setFields((fields) => fields.filter((_, i) => i !== index));

  const addQuestion = () => {
    const field = newField("text");
    setFields((fields) => [...fields, field]);
    setSelectedId(field.id);
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError("");
    try {
      await onSave({ ...draft });
      setDirty(false);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "This form could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    if (dirty && !window.confirm("Discard the unsaved changes to this form?")) return;
    onCancel();
  };

  const header = (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={cancel}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        <div>
          <h2 className="text-lg font-bold text-slate-900">{preview ? "Preview" : "Edit form"}</h2>
          <p className="text-[11px] text-slate-500">
            {draft.fields.length} question{draft.fields.length === 1 ? "" : "s"} · preview never saves
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setPreview((value) => !value)}>
          {preview ? <Pencil className="w-3.5 h-3.5 mr-1" /> : <Eye className="w-3.5 h-3.5 mr-1" />}
          {preview ? "Edit" : "Preview"}
        </Button>
        {onDelete ? (
          <Button
            variant="ghost"
            size="icon"
            className="text-red-600"
            aria-label="Delete form"
            onClick={onDelete}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        ) : null}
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
          Save
        </Button>
      </div>
    </div>
  );

  if (preview) {
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        <FormFillView
          title={draft.name}
          description={draft.description}
          fields={draft.fields}
          values={{}}
          disabled
          note="Preview only — nothing is saved or submitted"
        />
        <div className="mt-4 flex justify-end">
          <Button variant="outline" onClick={() => setPreview(false)}>
            Back to editing
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      {header}

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
          {error}
        </div>
      ) : null}

      <Card className="mb-4 overflow-hidden">
        <div className="h-2 bg-amber-600" />
        <CardContent className="space-y-3 pt-5">
          <div className="space-y-1.5">
            <Label htmlFor="form-title" className="text-xs font-semibold text-slate-700">
              Form title
            </Label>
            <Input
              id="form-title"
              value={draft.name}
              maxLength={160}
              placeholder="Untitled form"
              className="text-lg font-semibold"
              onChange={(event) => update({ name: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="form-description" className="text-xs font-semibold text-slate-700">
              Description <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Textarea
              id="form-description"
              rows={2}
              value={draft.description}
              placeholder="Describe the purpose of this form"
              onChange={(event) => update({ description: event.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {draft.fields.map((field, index) => (
          <QuestionEditorCard
            key={field.id || index}
            field={field}
            index={index}
            total={draft.fields.length}
            selected={selectedId === field.id}
            onSelect={() => setSelectedId(field.id)}
            onChange={(patch) => updateField(index, patch)}
            onMove={(direction) => moveField(index, direction)}
            onDuplicate={() => duplicateAt(index)}
            onRemove={() => removeAt(index)}
          />
        ))}
      </div>

      <Button variant="outline" className="mt-3 w-full" onClick={addQuestion}>
        <Plus className="w-4 h-4 mr-2" /> Add question
      </Button>

      {issues.length > 0 ? (
        <ul className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
          {issues.map((issue) => (
            <li key={issue} className="text-[11px] text-amber-800">
              {issue}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-slate-500">
          {dirty ? "Save updates this form for everyone." : "Change something to enable Save."}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={cancel} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!canSave} className="bg-amber-600 hover:bg-amber-700">
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}