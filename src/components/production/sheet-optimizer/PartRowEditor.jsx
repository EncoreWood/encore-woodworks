import { Input } from "@/components/ui/input";
import { X } from "lucide-react";

/** One manual part row. Every field is visible — nothing adjusts a size behind the user. */
export default function PartRowEditor({ row, index, errors, onChange, onRemove, canRemove }) {
  const firstError = errors ? Object.values(errors)[0] : null;
  return (
    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2">
      <div className="flex items-center gap-1.5">
        <span className="w-3 flex-shrink-0 text-[10px] font-bold text-slate-400">{index + 1}</span>
        <Input
          value={row.qty}
          onChange={(e) => onChange("qty", e.target.value)}
          inputMode="numeric"
          placeholder="Qty"
          aria-label="Quantity"
          className="h-8 w-12 flex-shrink-0 text-center text-xs"
        />
        <Input
          value={row.name}
          onChange={(e) => onChange("name", e.target.value)}
          placeholder="Part name *"
          aria-label="Part name"
          className="h-8 flex-1 text-xs"
        />
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="flex-shrink-0 text-slate-400 hover:text-red-600"
            aria-label="Remove this part"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Input
          value={row.width}
          onChange={(e) => onChange("width", e.target.value)}
          placeholder="Width (in)"
          aria-label="Part width in inches"
          className="h-8 text-xs"
        />
        <Input
          value={row.length}
          onChange={(e) => onChange("length", e.target.value)}
          placeholder="Length (in)"
          aria-label="Part length in inches"
          className="h-8 text-xs"
        />
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Input
          value={row.ref}
          onChange={(e) => onChange("ref", e.target.value)}
          placeholder="Cabinet / part ID"
          aria-label="Cabinet or part ID"
          className="h-8 text-xs"
        />
        <Input
          value={row.note}
          onChange={(e) => onChange("note", e.target.value)}
          placeholder="Note / edge banding"
          aria-label="Note or edge banding"
          className="h-8 text-xs"
        />
      </div>
      {firstError && <p className="text-[10px] font-medium text-red-600">{firstError}</p>}
    </div>
  );
}