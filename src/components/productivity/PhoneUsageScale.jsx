import { cn } from "@/lib/utils";

// Good to bad, left to right. Clicking the current level clears the rating.
const SCALE = [
  { value: "excellent", label: "Excellent", active: "bg-emerald-600 border-emerald-600 text-white" },
  { value: "good", label: "Good", active: "bg-emerald-500 border-emerald-500 text-white" },
  { value: "okay", label: "Okay", active: "bg-amber-500 border-amber-500 text-white" },
  { value: "needs_work", label: "Needs Work", active: "bg-orange-500 border-orange-500 text-white" },
  { value: "poor", label: "Poor", active: "bg-red-600 border-red-600 text-white" },
];

export default function PhoneUsageScale({ value, onChange }) {
  return (
    <div className="flex gap-1 mt-1">
      {SCALE.map((level) => (
        <button
          key={level.value}
          type="button"
          onClick={() => onChange(value === level.value ? null : level.value)}
          className={cn(
            "flex-1 px-1 py-1 rounded border text-[10px] font-medium transition-colors",
            value === level.value
              ? level.active
              : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
          )}
        >
          {level.label}
        </button>
      ))}
    </div>
  );
}