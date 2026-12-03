import { cn } from "@/lib/utils";

const STYLES = {
  A: "bg-emerald-50 border-emerald-200 text-emerald-700",
  B: "bg-blue-50 border-blue-200 text-blue-700",
  C: "bg-amber-50 border-amber-200 text-amber-700",
  D: "bg-orange-50 border-orange-200 text-orange-700",
  F: "bg-red-50 border-red-200 text-red-700",
};

/** Letter grade badge for one employee's productivity. */
export default function GradeBadge({ grade, score, size = "md" }) {
  const small = size === "sm";

  return (
    <div
      title={
        score == null
          ? `Grade ${grade}`
          : `Grade ${grade} · ${score}% of tasks, daily checklist and reviews`
      }
      className={cn(
        "rounded-lg border flex flex-col items-center justify-center flex-shrink-0",
        small ? "w-9 h-9" : "w-10 h-10",
        STYLES[grade] || STYLES.A
      )}
    >
      <span className={cn("font-bold leading-none", small ? "text-sm" : "text-base")}>{grade}</span>
      <span
        className={cn(
          "uppercase tracking-wide opacity-80 mt-0.5",
          small ? "text-[7px]" : "text-[8px]"
        )}
      >
        {score}%
      </span>
    </div>
  );
}