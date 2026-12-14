import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import GridEditor from "./GridEditor";
import OptionsEditor from "./OptionsEditor";
import { GRID_TYPE, applyType, builderTypeOf, readGrid, typeOptionsFor, writeGrid } from "./formDraft";

/**
 * One editable question in the Google-Forms-style builder: inline title and
 * answer type, then only the controls that type needs. Anything the stored
 * field carries that this editor does not know about is kept untouched.
 */
export default function QuestionEditorCard({
  field,
  index,
  total,
  selected = false,
  onSelect,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}) {
  const id = `field-${field.id || index}`;
  const builderType = builderTypeOf(field);
  const typeOptions = typeOptionsFor(field);
  const grid = readGrid(field);
  const options = !grid && Array.isArray(field.options) ? field.options : [];

  return (
    <div
      onClick={onSelect}
      onFocusCapture={onSelect}
      className={`rounded-xl border bg-white p-4 space-y-3 transition-colors ${
        selected ? "border-amber-400 ring-1 ring-amber-200" : "border-slate-200"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-slate-400">Question {index + 1}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-500"
            aria-label={`Move question ${index + 1} up`}
            disabled={index === 0}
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

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
        <div>
          <Label htmlFor={`${id}-label`} className="sr-only">
            Question {index + 1}
          </Label>
          <Input
            id={`${id}-label`}
            value={field.label || ""}
            maxLength={200}
            placeholder="Question"
            className="font-medium"
            onChange={(event) => onChange({ label: event.target.value })}
          />
        </div>
        <Select value={builderType} onValueChange={(value) => onChange(applyType(field, value))}>
          <SelectTrigger aria-label={`Answer type for question ${index + 1}`} className="sm:w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {typeOptions.map((type) => (
              <SelectItem key={type.value} value={type.value}>
                {type.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {grid ? (
        <GridEditor
          rows={grid.rows.map((label, rowIndex) => ({ key: String(rowIndex), label }))}
          columns={grid.columns}
          summary={`Rows (${grid.rows.length}) · Choices (${grid.columns.length})`}
          rowPlaceholder="e.g. Job Knowledge"
          columnPlaceholder="e.g. Meets"
          rowAriaLabel={(rowIndex) => `Row ${rowIndex + 1}`}
          columnAriaLabel={(columnIndex) => `Choice ${columnIndex + 1}`}
          onChange={(next) => {
            const labels = next.rows.map((row) => row.label);
            onChange(writeGrid(field, { rows: labels.length ? labels : [""], columns: next.columns }));
          }}
        />
      ) : null}

      {builderType === "select" ? (
        <OptionsEditor
          options={options}
          onChange={(next) => onChange({ options: next })}
          placeholder="Option"
          addLabel="Add option"
          ariaPrefix="Option"
        />
      ) : null}

      {builderType !== GRID_TYPE && builderType !== "select" && !["text", "textarea", "number", "email", "date", "checkbox"].includes(builderType) ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          This question keeps its stored type ({field.type}) and everything saved with it. Change the
          type only if you mean to.
        </p>
      ) : null}

      <label
        htmlFor={`${id}-required`}
        className="flex min-h-[44px] cursor-pointer items-center gap-2"
      >
        <Checkbox
          id={`${id}-required`}
          checked={Boolean(field.required)}
          onCheckedChange={(checked) => onChange({ required: checked === true })}
        />
        <span className="text-xs text-slate-700">Required to submit</span>
      </label>
    </div>
  );
}