import { Flag, Paperclip, X } from "lucide-react";
import { useFilePreview } from "@/components/files/FilePreviewProvider";

const STAGE_LABELS = {
  cut: "Cut",
  face_frame: "Face Frame",
  spray: "Spray",
  build: "Build",
  complete: "Complete",
  on_hold: "On Hold",
  missing: "Missing",
};

const TYPE_LABELS = {
  cabinet: "Cabinet",
  cut: "Cut",
  misc: "Misc",
  pickup: "Pick up",
  end_panel: "End Panel",
};

/** The production cards attached to one cabinet, read live, plus what is missing on each. */
export default function CabinetCardList({ cards, missingItems, onRemove }) {
  const { openFilePreview } = useFilePreview();

  if (!cards.length) {
    return (
      <p className="py-6 text-center text-sm text-slate-500">
        No production cards attached to this cabinet yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {cards.map((card) => {
        const missing = missingItems.filter((item) => item.production_item_id === card.id);
        const spec = [card.wood_type, card.finish, card.cabinet_style].filter(Boolean).join(" · ");

        return (
          <div key={card.id} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-slate-900">{card.name}</p>
                  {card.is_urgent && <Flag className="h-3.5 w-3.5 flex-shrink-0 text-red-600" />}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {TYPE_LABELS[card.type] || card.type} · {STAGE_LABELS[card.stage] || card.stage}
                </p>
              </div>
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(card.id)}
                  title="Remove from this cabinet"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {spec && <p className="mt-1 text-[11px] text-slate-600">{spec}</p>}
            {card.notes && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600">{card.notes}</p>}

            {(card.files || []).length > 0 && (
              <div className="mt-2 space-y-1">
                {(card.files || []).map((file, index) => (
                  <button
                    key={`${card.id}-file-${index}`}
                    type="button"
                    onClick={() => openFilePreview({ url: file.url, name: file.name })}
                    className="flex w-full items-center gap-1 text-left text-[11px] text-blue-600 hover:underline"
                  >
                    <Paperclip className="h-3 w-3 flex-shrink-0" />
                    <span className="truncate">{file.name || "File"}</span>
                  </button>
                ))}
              </div>
            )}

            {missing.length > 0 && (
              <div className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700">Missing</p>
                {missing.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-2 text-[11px] text-amber-900">
                    <span className="flex-1">
                      {item.item_description || item.description || "Missing part"}
                      {item.quantity ? ` × ${item.quantity}` : ""}
                    </span>
                    <span className="whitespace-nowrap font-semibold">{item.status || "Open"}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}