import { useMemo, useState } from "react";
import { Search, CornerDownLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const STAGE_TONE = {
  cut: "bg-orange-100 text-orange-700 border-orange-200",
  face_frame: "bg-blue-100 text-blue-700 border-blue-200",
  spray: "bg-purple-100 text-purple-700 border-purple-200",
  build: "bg-amber-100 text-amber-700 border-amber-200",
  complete: "bg-green-100 text-green-700 border-green-200",
  on_hold: "bg-red-100 text-red-700 border-red-200",
  missing: "bg-red-100 text-red-700 border-red-200",
};

const MAX_RESULTS = 60;

// Find any production card by card name, project or room and jump straight to
// the project it belongs to.
export default function ProductionSearchDialog({ open, onOpenChange, items = [], stageLabels = {}, onSelect }) {
  const [term, setTerm] = useState("");

  const query = term.trim().toLowerCase();
  const results = useMemo(() => {
    if (!query) return [];
    return items
      .filter(item => !item.is_merged)
      .filter(item =>
        [item.name, item.project_name, item.room_name]
          .filter(Boolean)
          .some(value => String(value).toLowerCase().includes(query))
      )
      .slice(0, MAX_RESULTS);
  }, [items, query]);

  const handleOpenChange = (next) => {
    if (!next) setTerm("");
    onOpenChange(next);
  };

  const pick = (item) => {
    if (!item?.project_id) return;
    setTerm("");
    onSelect(item.project_id);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg gap-0 p-0">
        <DialogTitle className="sr-only">Search production cards</DialogTitle>

        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
          <Search className="h-4 w-4 flex-shrink-0 text-slate-400" />
          <Input
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) pick(results[0]);
            }}
            placeholder="Search cards, projects or rooms…"
            className="h-8 border-0 px-0 shadow-none focus-visible:ring-0"
          />
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {!query ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">
              Type a card name, project or room.
            </p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">
              No cards match “{term.trim()}”.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map(item => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => pick(item)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 active:bg-slate-100"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {[item.project_name, item.room_name].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {item.stage && (
                      <span
                        className={cn(
                          "flex-shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                          STAGE_TONE[item.stage] || "border-slate-200 bg-slate-100 text-slate-600"
                        )}
                      >
                        {stageLabels[item.stage] || item.stage.replace(/_/g, " ")}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {query && results.length > 0 && (
          <div className="flex items-center gap-1.5 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
            <CornerDownLeft className="h-3 w-3" />
            <span>Enter opens the first result</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}