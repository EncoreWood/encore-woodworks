import { useState } from "react";
import { AlertTriangle, CheckSquare, ClipboardList, Package } from "lucide-react";
import { cn } from "@/lib/utils";

const isResolvedMissing = (row) => !!row.archived || ["Completed", "Resolved"].includes(row.status);
const isResolvedPickup = (row) => !!row.archived || (row.stage || row.status) === "resolved";

const chipClass = (resolved) =>
  resolved ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700";

const KIND_ICONS = { Task: CheckSquare, Missing: AlertTriangle, Pickup: Package };

/**
 * Every task attached to a cabinet in this room, plus the missing and pickup
 * items reported against the cards those cabinets are linked to. Tapping one
 * opens that cabinet's panel. Resolved / archived rows stay hidden until asked for.
 */
export default function RoomItemsSection({ missingItems, pickupItems, cabinetNotes, links, cardsById, onSelectCabinet }) {
  const [showResolved, setShowResolved] = useState(false);

  const cabinetForCard = (cardId) => {
    const link = (links || []).find((row) => row.production_item_id === cardId);
    if (!link) return null;
    return { key: link.cabinet_key, name: cardsById?.[cardId]?.name || link.cabinet_name || "Cabinet" };
  };

  const cabinetNameForKey = (key, fallback) => {
    const link = (links || []).find((row) => row.cabinet_key === key);
    return cardsById?.[link?.production_item_id]?.name || link?.cabinet_name || fallback || "Cabinet";
  };

  const rows = [];
  (cabinetNotes || []).forEach((note) => {
    (note.tasks || []).forEach((task) => {
      rows.push({
        id: `task:${note.id}:${task.id}`,
        kind: "Task",
        label: task.text,
        status: task.done ? "Done" : "Open",
        resolved: !!task.done,
        cabinetKey: note.cabinet_key,
        cabinetName: cabinetNameForKey(note.cabinet_key, note.cabinet_name),
      });
    });
  });
  (missingItems || []).forEach((row) => {
    const cabinet = cabinetForCard(row.production_item_id);
    rows.push({
      id: `missing:${row.id}`,
      kind: "Missing",
      label: row.item_description || row.description || "Missing part",
      status: row.status || "Open",
      resolved: isResolvedMissing(row),
      cabinetKey: cabinet?.key,
      cabinetName: cabinet?.name || row.cabinet_name || "Cabinet",
    });
  });
  (pickupItems || []).forEach((row) => {
    const cabinet = cabinetForCard(row.production_item_id);
    rows.push({
      id: `pickup:${row.id}`,
      kind: "Pickup",
      label: row.title || "Pickup item",
      status: row.stage || row.status || "open",
      resolved: isResolvedPickup(row),
      cabinetKey: cabinet?.key,
      cabinetName: cabinet?.name || "Cabinet",
    });
  });

  const open = rows.filter((row) => !row.resolved);
  const resolved = rows.filter((row) => row.resolved);
  const shown = showResolved ? [...open, ...resolved] : open;

  return (
    <div className="space-y-1.5">
      {shown.length === 0 ? (
        <p className="text-[11px] text-slate-400">Nothing open on this room's cabinets.</p>
      ) : (
        shown.map((row) => {
          const Icon = KIND_ICONS[row.kind] || ClipboardList;
          return (
            <button
              key={row.id}
              type="button"
              onClick={() => row.cabinetKey && onSelectCabinet?.(row.cabinetKey)}
              className={cn(
                "flex w-full items-start gap-2 rounded-md border border-slate-200 p-1.5 text-left hover:bg-slate-50",
                row.resolved && "opacity-60"
              )}
            >
              <Icon className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1">
                <span className={cn("block break-words text-[11px] text-slate-800", row.resolved && "line-through")}>
                  {row.label}
                </span>
                <span className="block truncate text-[10px] text-slate-400">{row.cabinetName}</span>
              </span>
              <span className={cn("whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-semibold capitalize", chipClass(row.resolved))}>
                {row.status}
              </span>
            </button>
          );
        })
      )}

      {resolved.length > 0 && (
        <button
          type="button"
          onClick={() => setShowResolved((v) => !v)}
          className="text-[11px] font-medium text-amber-700 hover:text-amber-800"
        >
          {showResolved ? "Hide resolved" : `Show resolved (${resolved.length})`}
        </button>
      )}
    </div>
  );
}