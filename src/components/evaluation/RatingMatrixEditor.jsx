import React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";
import { blankRow } from "./templateDraft";

const MAX_ROWS = 30;
const MAX_CHOICES = 8;

/** Rating rows and the answer choices every row offers. */
export default function RatingMatrixEditor({ field, onChange }) {
  const rows = Array.isArray(field.rows) ? field.rows : [];
  const choices = Array.isArray(field.choices) ? field.choices : [];

  const setRow = (index, label) =>
    onChange({ rows: rows.map((row, i) => (i === index ? { ...row, label } : row)) });
  const addRow = () => onChange({ rows: [...rows, blankRow()] });
  const removeRow = (index) => onChange({ rows: rows.filter((_, i) => i !== index) });

  const setChoice = (index, value) =>
    onChange({ choices: choices.map((choice, i) => (i === index ? value : choice)) });
  const addChoice = () => onChange({ choices: [...choices, ""] });
  const removeChoice = (index) => onChange({ choices: choices.filter((_, i) => i !== index) });

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-700">Rating rows ({rows.length})</p>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-amber-700"
            onClick={addRow}
            disabled={rows.length >= MAX_ROWS}
          >
            <Plus className="w-3 h-3 mr-1" /> Add row
          </Button>
        </div>
        {rows.length === 0 ? (
          <p className="text-[11px] text-slate-500">Add at least one row for the employee to rate.</p>
        ) : (
          <div className="space-y-1.5">
            {rows.map((row, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <Input
                  value={row.label || ""}
                  maxLength={300}
                  aria-label={`Rating row ${index + 1}`}
                  placeholder="e.g. Teamwork"
                  onChange={(event) => setRow(index, event.target.value)}
                  className="h-9 bg-white"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9 flex-shrink-0 text-slate-500"
                  aria-label={`Remove rating row ${index + 1}`}
                  onClick={() => removeRow(index)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-700">Answer choices ({choices.length})</p>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-amber-700"
            onClick={addChoice}
            disabled={choices.length >= MAX_CHOICES}
          >
            <Plus className="w-3 h-3 mr-1" /> Add choice
          </Button>
        </div>
        {choices.length === 0 ? (
          <p className="text-[11px] text-slate-500">Add at least two choices.</p>
        ) : (
          <div className="space-y-1.5">
            {choices.map((choice, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <Input
                  value={choice || ""}
                  maxLength={80}
                  aria-label={`Answer choice ${index + 1}`}
                  placeholder="e.g. Meets Expectations"
                  onChange={(event) => setChoice(index, event.target.value)}
                  className="h-9 bg-white"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9 flex-shrink-0 text-slate-500"
                  aria-label={`Remove answer choice ${index + 1}`}
                  onClick={() => removeChoice(index)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}