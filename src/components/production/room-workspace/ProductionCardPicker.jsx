import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Loader2, Search } from "lucide-react";

const STAGE_LABELS = {
  cut: "Cut",
  face_frame: "Face Frame",
  spray: "Spray",
  build: "Build",
  complete: "Complete",
  on_hold: "On Hold",
};

const roomKey = (value) => String(value || "").trim().toLowerCase();

/**
 * This room's real production cards, offered for linking to a tag. Only cards that
 * are worth pointing at are listed — never one merged away, never a missing-items
 * holder — and picking one only records the link: the card is not moved or changed.
 */
export default function ProductionCardPicker({ projectId, roomName, onPick, busyId, disabled }) {
  const [search, setSearch] = useState("");

  const { data: cards = [], isLoading, isError } = useQuery({
    queryKey: ["roomFileTagCards", projectId, roomKey(roomName)],
    queryFn: async () => {
      const page = await base44.entities.ProductionItem.filter(
        { project_id: projectId },
        { sort: "-updated_date", limit: 300 }
      );
      return (page?.items || []).filter(
        (card) =>
          roomKey(card.room_name) === roomKey(roomName) &&
          !card.is_merged &&
          card.stage !== "missing"
      );
    },
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });

  const term = search.trim().toLowerCase();
  const shown = term
    ? cards.filter((card) => String(card.name || "").toLowerCase().includes(term))
    : cards;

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
        ) : shown.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-slate-400">
            {term ? "No card in this room matches that." : "This room has no production cards yet."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((card) => (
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