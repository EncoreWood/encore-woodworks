import React from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Lock } from "lucide-react";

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
      <div className="space-y-3">
        <Heading label={label} help={field.help} />
        <div className="space-y-2.5">
          {field.rows.map((row) => (
            <div key={row.key} className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-sm font-medium text-slate-800 mb-2">{row.label}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {field.choices.map((choice) => {
                  const selected = picked[row.key] === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      disabled={disabled}
                      aria-pressed={selected}
                      onClick={() => onChange(field.key, { ...picked, [row.key]: choice })}
                      className={`text-left text-xs px-3 py-2 rounded-lg border transition-colors min-h-[40px] ${
                        selected
                          ? "bg-amber-600 border-amber-600 text-white font-semibold"
                          : "bg-white border-slate-200 text-slate-600 hover:border-amber-400"
                      } ${disabled ? "opacity-60" : ""}`}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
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