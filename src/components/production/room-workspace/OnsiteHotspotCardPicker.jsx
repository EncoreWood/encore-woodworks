import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { HOTSPOT_SAVE_BLOCKED_NOTICE, searchRoomCards } from "@/lib/onsiteHotspots";
import useRoomProductionCards from "./useRoomProductionCards";

/**
 * Searches the real production cards of this job and room and shows one with its
 * live type and stage. Selecting a card only ever reads it: nothing is moved,
 * edited or completed, and no link is written.
 */
export default function OnsiteHotspotCardPicker({ projectId, roomName }) {
  const { cards, isLoading } = useRoomProductionCards(projectId, roomName);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const results = useMemo(() => searchRoomCards(cards, query), [cards, query]);
  const selected = results.find((card) => card.id === selectedId) || cards.find((card) => card.id === selectedId);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search this room's cards"
          className="h-10 text-sm pl-8"
        />
      </div>

      {isLoading ? (
        <div className="py-6 flex justify-center text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
        </div>
      ) : results.length === 0 ? (
        <p className="text-xs text-slate-400 py-4 text-center">
          {cards.length === 0 ? "No production cards in this room yet." : "No card matches that search."}
        </p>
      ) : (
        <ul className="space-y-1 max-h-[45vh] overflow-y-auto">
          {results.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => setSelectedId(card.id)}
                aria-pressed={selectedId === card.id}
                className={cn(
                  "w-full min-h-[52px] flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left",
                  selectedId === card.id
                    ? "border-blue-500 bg-blue-50"
                    : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900 truncate">{card.name || "Card"}</span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {(card.type || "card").replace(/_/g, " ")}
                    {card.stage ? ` · ${String(card.stage).replace(/_/g, " ")}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
        {HOTSPOT_SAVE_BLOCKED_NOTICE}
      </p>

      <Button
        type="button"
        disabled
        className="w-full h-11"
        title={selected ? "Linking is not available yet" : "Choose a card first"}
      >
        Link{selected ? ` “${selected.name || "Card"}”` : " Production Card"}
      </Button>
    </div>
  );
}