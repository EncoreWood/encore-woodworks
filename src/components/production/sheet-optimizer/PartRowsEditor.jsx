import { Button } from "@/components/ui/button";
import { Plus, Sparkles, AlertTriangle } from "lucide-react";
import PartRowEditor from "./PartRowEditor";
import { makeRow } from "@/lib/sheetOptimizer/sampleParts";

/** The manual part list: quantity, name, cut width, cut length, ID, note. */
export default function PartRowsEditor({ rows, onChange, rowErrors = {}, onLoadSample, onLoadOversize }) {
  const update = (index, field, value) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  const add = () => onChange([...rows, makeRow()]);
  const remove = (index) => onChange(rows.filter((_, i) => i !== index));

  return (
    <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Parts</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
            Cut sizes in inches. Fractions welcome: 24, 24.5, 1/2, 24 1/2.
          </p>
        </div>
        <div className="flex flex-shrink-0 flex-col items-end gap-1">
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Sparkles className="h-3 w-3" /> Sample parts
          </button>
          <button
            type="button"
            onClick={onLoadOversize}
            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 hover:bg-red-50"
          >
            <AlertTriangle className="h-3 w-3" /> 24 1/2 × 104
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {rows.map((row, index) => (
          <PartRowEditor
            key={row.id}
            row={row}
            index={index}
            errors={rowErrors[index]}
            onChange={(field, value) => update(index, field, value)}
            onRemove={() => remove(index)}
            canRemove={rows.length > 1}
          />
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={add}
        className="h-8 w-full gap-1 border-dashed text-xs"
      >
        <Plus className="h-3.5 w-3.5" /> Add part
      </Button>
      <p className="text-[10px] leading-snug text-slate-500">
        Sample parts only fill this form. No card, record or file is changed.
      </p>
    </section>
  );
}