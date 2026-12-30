import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { STAGE_PALETTE, stageKeyOf, stageLabelOf } from "@/lib/stagePalette";
import ProductionCardDetailsDialog from "./ProductionCardDetailsDialog";

const MAX_RESULTS = 40;

const searchableText = (card) =>
  [
    card.name,
    card.project_name,
    card.room_name,
    card.wood_type,
    card.finish,
    card.cabinet_style,
    card.notes,
    card.cut_details?.description,
    ...(card.missing_details || []).map((part) => part.description),
    ...(card.misc_items || []).map((item) => item.name),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

/** Search every production card and open the one you pick. */
export default function ProductionCardSearchDialog({ open, onOpenChange, items = [] }) {
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState(null);

  const query = term.trim().toLowerCase();
  const results = useMemo(() => {
    if (!query) return [];
    return items
      .filter((card) => !card.is_merged)
      .filter((card) => searchableText(card).includes(query))
      .slice(0, MAX_RESULTS);
  }, [items, query]);

  const pick = (card) => {
    setTerm("");
    onOpenChange(false);
    setSelected(card);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => { if (!next) setTerm(""); onOpenChange(next); }}>
        <DialogContent className="max-w-lg gap-0 p-0">
          <DialogTitle className="sr-only">Search production cards</DialogTitle>

          <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
            <Search className="h-4 w-4 flex-shrink-0 text-slate-400" />
            <Input
              autoFocus
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && results[0]) pick(results[0]); }}
              placeholder="Search cards, projects or rooms…"
              className="h-8 border-0 px-0 shadow-none focus-visible:ring-0"
            />
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {!query ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">
                Type a card name, project, room, wood or finish.
              </p>
            ) : results.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">
                No cards match “{term.trim()}”.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {results.map((card) => {
                  const stage = STAGE_PALETTE[stageKeyOf(card)];
                  return (
                    <li key={card.id}>
                      <button
                        type="button"
                        onClick={() => pick(card)}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 active:bg-slate-100"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900">{card.name || "Untitled card"}</p>
                          <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                            {[card.project_name, card.room_name].filter(Boolean).join(" · ") || "No project"}
                          </p>
                        </div>
                        <span className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${stage.chip}`}>
                          {stageLabelOf(card)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {query && results.length > 0 && (
            <div className="flex items-center gap-1.5 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
              <Search className="h-3 w-3" />
              <span>{results.length} card{results.length === 1 ? "" : "s"} found</span>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ProductionCardDetailsDialog card={selected} onClose={() => setSelected(null)} />
    </>
  );
}