import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Calendar as CalendarIcon, Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// The view picker is drawn in the top row on phones and beside the heading on
// wider screens. One component keeps both reading the same list.
export default function CalendarViewMenu({ view, views, onView, className }) {
  const viewLabel = views.find((v) => v.id === view)?.label || "Month";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn("h-10 gap-1.5 text-xs sm:h-9", className)}
          aria-label={`View: ${viewLabel}`}
        >
          <CalendarIcon className="h-3.5 w-3.5" />
          <span>View: {viewLabel}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-slate-400">View</DropdownMenuLabel>
        {views.map((v) => (
          <DropdownMenuItem key={v.id} onClick={() => onView(v.id)} className="text-xs">
            <span className="flex-1">{v.label}</span>
            {view === v.id && <Check className="h-3.5 w-3.5 text-amber-600" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}