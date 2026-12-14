import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Pencil, Trash2 } from "lucide-react";
import { REVIEW_QUESTION_CATEGORIES, REVIEW_QUESTION_TYPES } from "./reviewQuestionDraft";

/**
 * One question in the Admin > Evaluation designer, drawn with the same
 * Google-Forms-style card language as the app's form builder. It edits only the
 * four fields the ReviewQuestion entity stores, so nothing it saves is dropped.
 */
export default function ReviewQuestionCard({
  cardId,
  question,
  draft,
  editing = false,
  onChange = () => {},
  onStartEdit,
  onCancel,
  onSave,
  onDelete,
  saving = false,
}) {
  const id = `review-q-${cardId}`;
  const shown = editing ? draft : question;
  const canSave = String(draft?.question_text || "").trim() !== "";

  if (editing) {
    return (
      <div className="space-y-3 rounded-xl border border-amber-300 bg-white p-4 ring-1 ring-amber-100">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
          <div>
            <Label htmlFor={`${id}-text`} className="sr-only">
              Question
            </Label>
            <Input
              id={`${id}-text`}
              value={draft?.question_text || ""}
              maxLength={300}
              placeholder="Question"
              className="font-medium"
              autoFocus
              onChange={(event) => onChange({ question_text: event.target.value })}
            />
          </div>
          <Select value={draft?.question_type} onValueChange={(value) => onChange({ question_type: value })}>
            <SelectTrigger aria-label="Question type" className="sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REVIEW_QUESTION_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor={`${id}-category`} className="text-xs text-slate-600">
            Category
          </Label>
          <Select value={draft?.category} onValueChange={(value) => onChange({ category: value })}>
            <SelectTrigger id={`${id}-category`} aria-label="Category" className="mt-1 sm:w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REVIEW_QUESTION_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {draft?.question_type === "Multiple Choice" ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            This type stores no answer choices, so it is answered as free text. Pick Text if that is what
            you mean.
          </p>
        ) : null}

        <label htmlFor={`${id}-active`} className="flex min-h-[44px] cursor-pointer items-center gap-2">
          <Switch
            id={`${id}-active`}
            checked={draft?.is_active !== false}
            onCheckedChange={(checked) => onChange({ is_active: checked === true })}
          />
          <span className="text-xs text-slate-700">Active (asked in reviews)</span>
        </label>

        <div className="flex gap-2">
          <Button
            onClick={onSave}
            disabled={saving || !canSave}
            className="bg-amber-600 hover:bg-amber-700"
          >
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-slate-900">{shown?.question_text || "Untitled question"}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{shown?.question_type}</span>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{shown?.category}</span>
          {shown?.is_active === false ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-400">Inactive</span>
          ) : null}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 text-slate-500"
          aria-label={`Edit question: ${shown?.question_text || "untitled"}`}
          onClick={onStartEdit}
        >
          <Pencil className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 text-red-600"
          aria-label={`Delete question: ${shown?.question_text || "untitled"}`}
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}