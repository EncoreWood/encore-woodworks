import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDown, ArrowUp, Copy, Lock, Trash2 } from "lucide-react";
import { QUESTION_TYPES, blankRow, isSystemField } from "./templateDraft";
import RatingMatrixEditor from "./RatingMatrixEditor";

/** One editable question. The employee identity question is shown locked. */
export default function EvaluationQuestionCard({
  field,
  index,
  total,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}) {
  if (isSystemField(field)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center gap-2 flex-wrap">
          <Lock className="w-4 h-4 text-slate-400" />
          <p className="text-sm font-semibold text-slate-800">{field.label || "Employee Name"}</p>
          <span className="text-[10px] uppercase tracking-wide bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
            System field
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-1.5">
          Filled in by the app from the signed-in employee's own record. It cannot be renamed, moved,
          retyped or removed, and it is never taken from an answer.
        </p>
      </div>
    );
  }

  const id = `question-${index}`;
  const set = (patch) => onChange(patch);

  const changeType = (type) => {
    const patch = { type };
    if (type === "rating_matrix") {
      patch.rows = Array.isArray(field.rows) && field.rows.length ? field.rows : [blankRow(), blankRow()];
      patch.choices = Array.isArray(field.choices) && field.choices.length ? field.choices : ["", ""];
    }
    if (type === "scale") {
      patch.min = Number.isInteger(field.min) ? field.min : 1;
      patch.max = Number.isInteger(field.max) ? field.max : 5;
    }
    set(patch);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-slate-400">Question {index + 1}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-500"
            aria-label={`Move question ${index + 1} up`}
            disabled={index <= 1}
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-500"
            aria-label={`Move question ${index + 1} down`}
            disabled={index >= total - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-500"
            aria-label={`Duplicate question ${index + 1}`}
            onClick={onDuplicate}
          >
            <Copy className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-red-600"
            aria-label={`Remove question ${index + 1}`}
            onClick={onRemove}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-label`} className="text-xs font-semibold text-slate-700">
          Question
        </Label>
        <Input
          id={`${id}-label`}
          value={field.label || ""}
          maxLength={300}
          placeholder="What do you want to ask?"
          onChange={(event) => set({ label: event.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-help`} className="text-xs font-semibold text-slate-700">
          Help text <span className="font-normal text-slate-400">(optional)</span>
        </Label>
        <Input
          id={`${id}-help`}
          value={field.help || ""}
          maxLength={500}
          placeholder="Shown under the question"
          onChange={(event) => set({ help: event.target.value })}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-slate-700">Answer type</Label>
          <Select value={field.type} onValueChange={changeType}>
            <SelectTrigger aria-label={`Answer type for question ${index + 1}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {QUESTION_TYPES.map((type) => (
                <SelectItem key={type.value} value={type.value}>
                  {type.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <label
          htmlFor={`${id}-required`}
          className="flex items-center gap-2 pt-1 sm:pt-6 cursor-pointer min-h-[44px]"
        >
          <Checkbox
            id={`${id}-required`}
            checked={Boolean(field.required)}
            onCheckedChange={(checked) => set({ required: checked === true })}
          />
          <span className="text-xs text-slate-700">Required to submit</span>
        </label>
      </div>

      {field.type === "rating_matrix" && <RatingMatrixEditor field={field} onChange={set} />}

      {field.type === "scale" && (
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-min`} className="text-xs font-semibold text-slate-700">
              Lowest number
            </Label>
            <Input
              id={`${id}-min`}
              type="number"
              min={1}
              max={10}
              value={field.min ?? 1}
              onChange={(event) => set({ min: Number(event.target.value) })}
              className="bg-white"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-max`} className="text-xs font-semibold text-slate-700">
              Highest number
            </Label>
            <Input
              id={`${id}-max`}
              type="number"
              min={1}
              max={10}
              value={field.max ?? 5}
              onChange={(event) => set({ max: Number(event.target.value) })}
              className="bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}