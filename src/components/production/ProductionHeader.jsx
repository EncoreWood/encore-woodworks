import { Plus, Sunset, PackageX, AlertTriangle, MoreHorizontal, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import PacingHeaderSummary from "./pacing/PacingHeaderSummary";
import StageStrip from "./StageStrip";
import { useEodWindow } from "@/hooks/useEodWindow";

// Compact header: title + subtitle (subtitle only on wide screens) on the left, and on
// the right the pacing chip, today's per-stage strip, action icons, then Add Item.
// Below lg only the two most-used actions stay inline; the rest sit behind an overflow
// menu so the row never fights the pacing strip for space.
export default function ProductionHeader({
  points,
  series,
  loading,
  error,
  onOpenPacing,
  onEndOfDay,
  onReportMissing,
  onReportStruggle,
  onWellDone,
  onMistake,
  onAddItem,
  onSearch,
}) {
  // Pulses only during the 5:25–5:35 PM shop-time reminder window.
  const eodWindow = useEodWindow();

  const actions = [
    { key: "missing", label: "Report Missing", icon: PackageX, onClick: onReportMissing, className: "border-orange-300 text-orange-600 hover:bg-orange-50" },
    { key: "struggle", label: "Report Struggle", icon: AlertTriangle, onClick: onReportStruggle, className: "border-red-300 text-red-600 hover:bg-red-50" },
    { key: "well_done", label: "Well Done", emoji: "🎉", onClick: onWellDone, className: "border-amber-300 text-amber-600 hover:bg-amber-50" },
    { key: "mistake", label: "Report Mistake", icon: AlertTriangle, onClick: onMistake, className: "border-red-300 text-red-600 hover:bg-red-50" },
    { key: "end_of_day", label: "End of Day!", icon: Sunset, onClick: onEndOfDay, className: "border-amber-500 bg-amber-500 text-white shadow-sm hover:bg-amber-600 hover:text-white font-bold", highlight: eodWindow },
  ];
  const inlineActions = actions.slice(0, 2);
  const overflowActions = actions.slice(2);

  const renderAction = (action, showLabel = false) => {
    const Icon = action.icon;
    return (
      <Button
        key={action.key}
        onClick={action.onClick}
        variant="outline"
        size={showLabel ? "sm" : "icon"}
        title={action.label}
        aria-label={action.label}
        className={`h-8 flex-shrink-0 gap-1.5 ${showLabel ? "px-2.5" : "w-8 px-0"} ${action.className} ${
          action.highlight ? "animate-pulse ring-2 ring-amber-400" : ""
        }`}
      >
        {Icon ? <Icon className="w-4 h-4" /> : <span className="text-sm leading-none">{action.emoji}</span>}
        {showLabel && <span className="whitespace-nowrap">{action.label}</span>}
      </Button>
    );
  };

  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <div className="shrink-0">
        <h1 className="whitespace-nowrap text-base font-bold tracking-tight text-slate-900 sm:text-xl lg:text-2xl">Shop Production</h1>
        <p className="mt-0.5 hidden text-xs text-slate-500 xl:block">Track projects through production stages</p>
      </div>

      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1.5">
        {/* Phone keeps the row to the title and its actions; pacing lives in its own tab */}
        <div className="hidden items-center gap-1.5 sm:flex">
          <PacingHeaderSummary
            points={points}
            series={series}
            loading={loading}
            onOpen={onOpenPacing}
          />

          <StageStrip points={points} loading={loading} error={error} onOpen={onOpenPacing} />
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={onSearch}
          title="Search cards"
          aria-label="Search cards"
          className="h-8 w-8 flex-shrink-0 border-slate-300 text-slate-600 hover:bg-slate-50"
        >
          <Search className="w-4 h-4" />
        </Button>

        <div className="hidden items-center gap-1.5 xl:flex">
          {actions.map((action) => renderAction(action, true))}
        </div>

        <div className="flex items-center gap-1.5 xl:hidden">
          {inlineActions.map((action) => renderAction(action))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                title="More actions"
                aria-label="More actions"
                className="h-8 w-8 flex-shrink-0 border-slate-300 text-slate-600 hover:bg-slate-50"
              >
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {overflowActions.map(action => {
                const Icon = action.icon;
                return (
                  <DropdownMenuItem key={action.key} onClick={action.onClick} className="gap-2">
                    {Icon ? <Icon className="w-4 h-4" /> : <span className="text-sm leading-none">{action.emoji}</span>}
                    {action.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Primary action: labelled on desktop, square icon-only below lg */}
        <Button
          onClick={onAddItem}
          size="sm"
          title="Add Item"
          aria-label="Add Item"
          className="h-8 w-8 flex-shrink-0 bg-amber-600 px-0 hover:bg-amber-700 xl:w-auto xl:px-2.5"
        >
          <Plus className="w-4 h-4 xl:mr-1" />
          <span className="hidden xl:inline">Add Item</span>
        </Button>
      </div>
    </div>
  );
}