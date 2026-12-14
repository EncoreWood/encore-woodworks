import { useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Check, Loader2, X } from "lucide-react";
import useRoomPickupItems from "@/components/pickup/useRoomPickupItems";

/**
 * References an onsite photo from this room's pickup / missing items by storing
 * the item ids on the photo record — the file itself is never copied.
 */
export default function OnsiteLinkDialog({ image, project, roomName, onClose }) {
  const queryClient = useQueryClient();
  const { unified } = useRoomPickupItems(project, roomName);
  const [linked, setLinked] = useState(image.linked_items || []);
  const [busyId, setBusyId] = useState(null);

  const toggle = async (item) => {
    setBusyId(item.id);
    try {
      const exists = linked.some(l => l.item_id === item.id);
      const next = exists
        ? linked.filter(l => l.item_id !== item.id)
        : [...linked, { source: item._source, item_id: item.id }];
      // The function re-checks that the photo and the item share a project and
      // room, and stores the item title from the record, never from here.
      const { data } = await base44.functions.invoke("roomOnsiteImages", {
        action: "link",
        photo_id: image.id,
        links: next.map(({ source, item_id }) => ({ source, item_id })),
      });
      setLinked(data?.photo?.linked_items || []);
      queryClient.invalidateQueries({ queryKey: ["roomOnsiteImages"] });
    } finally {
      setBusyId(null);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[130] bg-slate-950/80 flex items-center justify-center p-3" onClick={onClose}>
      <div
        className="w-full max-w-md max-h-[80vh] flex flex-col rounded-xl bg-white overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">Link photo to an item</p>
            <p className="text-[11px] text-slate-400 truncate">{image.caption || image.file_name || "Onsite photo"}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center w-7 h-7 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {unified.length === 0 ? (
            <p className="text-xs text-slate-400 px-2 py-6 text-center">
              This room has no pickup or missing items yet.
            </p>
          ) : unified.map(item => {
            const isLinked = linked.some(l => l.item_id === item.id);
            return (
              <button
                key={item._source + item.id}
                type="button"
                onClick={() => toggle(item)}
                disabled={busyId === item.id}
                className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg text-left text-xs border transition-colors ${
                  isLinked
                    ? "bg-amber-50 border-amber-300 text-amber-900"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex-1 min-w-0 truncate">{item.title}</span>
                <span className="text-[10px] uppercase tracking-wide text-slate-400 flex-shrink-0">{item._source}</span>
                {busyId === item.id
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                  : isLinked ? <Check className="w-3.5 h-3.5 flex-shrink-0" /> : null}
              </button>
            );
          })}
        </div>

        <div className="px-3 py-2 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}