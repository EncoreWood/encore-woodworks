import React from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Lock } from "lucide-react";
import ChoiceGrid from "@/components/forms/ChoiceGrid";

const labelFor = (field, cycleLabel) =>
  String(field.label || "").replace("{cycle_label}", cycleLabel || "");

/** Question label with its optional help line, shared by every answer type. */
const Heading = ({ label, help, required, showRequired }) => (
  <div className="space-y-0.5">
    <Label className="text-sm font-semibold text-slate-800">
      {label}
      {showRequired ? (
        required ? (
          <span className="text-red-500"> *</span>
        ) : (
          <span className="text-slate-400 font-normal"> (optional)</span>
        )
      ) : null}
    </Label>
    {help ? <p className="text-[11px] text-slate-500 leading-snug">{help}</p> : null}
  </div>
);

/** One evaluation question rendered by its template type. */
export default function EvaluationField({ field, cycleLabel, value, onChange, disabled, employeeName }) {
  const label = labelFor(field, cycleLabel);

  if (field.type === "identity") {
    return (
      <div className="space-y-1.5">
        <Heading label={label} help={field.help} />
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
          <Lock className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-medium">{employeeName}</span>
        </div>
      </div>
    );
  }

  if (field.type === "date") {
    return (
      <div className="space-y-1.5">
        <Heading label={label} help={field.help} />
        <Input
          type="date"
          value={value || ""}
          disabled={disabled}
          onChange={(e) => onChange(field.key, e.target.value)}
          className="max-w-[220px]"
        />
      </div>
    );
  }

  if (field.type === "rating_matrix") {
    const picked = value && typeof value === "object" ? value : {};
    return (
      <div className="space-y-2">
        <Heading label={label} help={field.help} required={field.required} showRequired />
        <ChoiceGrid
          rows={field.rows}
          columns={field.choices}
          value={picked}
          onChange={(rowKey, choice) => onChange(field.key, { ...picked, [rowKey]: choice })}
          disabled={disabled}
          namePrefix={field.key}
          label={label}
        />
      </div>
    );
  }

  if (field.type === "scale") {
    const min = field.min || 1;
    const max = field.max || 5;
    const options = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    return (
      <div className="space-y-2">
        <Heading label={label} help={field.help} />
        <div className="flex flex-wrap gap-2">
          {options.map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              aria-pressed={Number(value) === n}
              onClick={() => onChange(field.key, n)}
              className={`w-12 h-12 rounded-xl border text-sm font-semibold transition-colors ${
                Number(value) === n
                  ? "bg-amber-600 border-amber-600 text-white"
                  : "bg-white border-slate-200 text-slate-600 hover:border-amber-400"
              } ${disabled ? "opacity-60" : ""}`}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-400">1 = not much, 5 = a lot</p>
      </div>
    );
  }

  if (field.type === "paragraph") {
    return (
      <div className="space-y-1.5">
        <Heading label={label} help={field.help} required={field.required} showRequired />
        <Textarea
          rows={4}
          value={value || ""}
          disabled={disabled}
          onChange={(e) => onChange(field.key, e.target.value)}
          placeholder="Type your answer"
        />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-semibold text-slate-800">
        {label}
        {field.required ? <span className="text-red-500"> *</span> : <span className="text-slate-400 font-normal"> (optional)</span>}
      </Label>
      <Input
        value={value || ""}
        disabled={disabled}
        onChange={(e) => onChange(field.key, e.target.value)}
        placeholder="Type your answer"
      />
    </div>
  );
}