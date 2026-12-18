import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A compact, full-width list row for phones — status dot, 13px title, 11px
 * secondary line, optional right-side status chip and a chevron. Rows stack as
 * a grouped list (iOS Settings style) via the hairline divider, and the whole
 * row is the tap target, so nothing needs a separate button.
 */
export default function CompactRow({
  title,
  meta,
  dotColor,
  status,
  statusClassName,
  right,
  onClick,
  divider = true,
  className,
  ...props
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      {...(onClick ? { type: "button", onClick } : {})}
      className={cn(
        "flex w-full min-h-[50px] items-center gap-2.5 px-2.5 py-2 text-left",
        divider && "border-b border-slate-200 last:border-b-0",
        onClick && "touch-manipulation select-none transition-colors active:bg-slate-50",
        className
      )}
      {...props}
    >
      {dotColor && (
        <span className={cn("h-2 w-2 flex-shrink-0 rounded-full", dotColor)} />
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold leading-tight text-slate-900">
          {title}
        </p>
        {meta && (
          <p className="mt-0.5 truncate text-[11px] leading-tight text-slate-500">
            {meta}
          </p>
        )}
      </div>

      {right}

      {status && (
        <span
          className={cn(
            "flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight",
            statusClassName || "bg-slate-100 text-slate-600"
          )}
        >
          {status}
        </span>
      )}

      {onClick && (
        <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-400" />
      )}
    </Comp>
  );
}