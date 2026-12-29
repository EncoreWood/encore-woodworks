import { useEffect, useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";

const STAGE_LABELS = {
  cut: "Cut",
  face_frame: "Face Frame",
  spray: "Spray",
  build: "Build",
  complete: "Complete",
  on_hold: "On Hold",
  missing: "Missing",
};

/**
 * Searchable list of the project's production cards, this room's cards first.
 * Cards already attached to the cabinet are hidden from the list.
 */
export default function AttachCardPicker({ projectId, roomName, attachedIds = [], busy, onPick, onCancel }) {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let alive = true;
    base44.entities.ProductionItem
      .filter(
        { project_id: projectId, is_job_info: { $ne: true }, is_merged: { $ne: true } },
        { sort: "-updated_date", limit: 300 }
      )
      .then((page) => { if (alive) setCards(page?.items || []); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [projectId]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return cards
      .filter((card) => !attachedIds.includes(card.id))
      .filter((card) => !term || `${card.name || ""} ${card.room_name || ""} ${card.cabinet_style || ""}`.toLowerCase().includes(term))
      .sort((a, b) => Number(b.room_name === roomName) - Number(a.room_name === roomName));
  }, [cards, search, attachedIds, roomName]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cards"
            autoFocus
            className="h-8 w-full rounded-md border border-slate-200 pl-7 pr-2 text-xs text-slate-800 outline-none focus:border-slate-400"
          />
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="h-8 rounded-md border border-slate-200 px-2 text-xs text-slate-600 hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading cards…
        </div>
      ) : cards.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-500">This project has no production cards yet.</p>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-500">No cards match that search.</p>
      ) : (
        <div className="space-y-1">
          {rows.map((card) => (
            <button
              key={card.id}
              type="button"
              disabled={busy}
              onClick={() => onPick(card.id)}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-left hover:bg-slate-50 disabled:opacity-60"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-900">{card.name}</p>
                <p className="truncate text-[10px] text-slate-500">
                  {card.room_name || "No room"} · {STAGE_LABELS[card.stage] || card.stage}
                </p>
              </div>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" /> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}