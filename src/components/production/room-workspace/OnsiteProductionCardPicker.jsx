import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Loader2, Search } from "lucide-react";
import { fetchProductionCards } from "@/lib/onsitePhotoLinks";

const STAGE_LABELS = {
  cut: "Cut",
  face_frame: "Face Frame",
  spray: "Spray",
  build: "Build",
  complete: "Complete",
  on_hold: "On Hold",
};

/**
 * The room's real production cards, offered for linking. The list comes from the
 * photo's own job and room on the server — the board itself is not changed, and
 * picking a card only records the link.
 */
export default function OnsiteProductionCardPicker({ photoId, onPick, busyId, disabled }) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);

  const { data: cards = [], isLoading, isError } = useQuery({
    queryKey: ["onsiteProductionCards", photoId, term],
    queryFn: () => fetchProductionCards({ invoke: base44.functions.invoke, photoId, search: term }),
    enabled: !!photoId,
    staleTime: 30 * 1000,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex-shrink-0">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search this room's cards…"
          className="h-10 pl-8 text-sm"
          disabled={disabled}
        />
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg border border-slate-200">
        {isLoading ? (
          <div className="flex items-center justify-center py-8 text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        ) : isError ? (
          <p className="px-3 py-6 text-center text-xs text-red-600">Could not load this room's cards.</p>
        ) : cards.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-slate-400">
            {term ? "No card in this room matches that." : "This room has no production cards yet."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {cards.map((card) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onPick(card)}
                  disabled={disabled || !!busyId}
                  className="flex w-full min-h-[52px] items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{card.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {STAGE_LABELS[card.stage] || card.stage || "No stage"}
                      {card.type ? ` · ${card.type}` : ""}
                    </p>
                  </div>
                  {busyId === card.id && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}