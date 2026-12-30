import { MapPin, Home, StickyNote, FileText, Scissors, PackageX, Flag, Boxes } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STAGE_PALETTE, stageKeyOf, stageLabelOf } from "@/lib/stagePalette";
import { cardPoints } from "@/lib/cardPoints";
import { useFilePreview } from "@/components/files/FilePreviewProvider";

const TYPE_LABELS = {
  cabinet: "Cabinet",
  cut: "Cut",
  misc: "Misc",
  pickup: "Pickup",
  end_panel: "End Panel",
};

const Line = ({ label, value }) => {
  if (!value) return null;
  return (
    <p className="text-xs text-slate-600">
      <span className="font-semibold text-slate-500">{label}: </span>
      {value}
    </p>
  );
};

/** Read-only view of one production card: what it is, where it goes and what is on it. */
export default function ProductionCardDetailsDialog({ card, onClose }) {
  const { openFilePreview } = useFilePreview();
  const stage = STAGE_PALETTE[stageKeyOf(card)];
  const files = card?.files || [];
  const missing = card?.missing_details || [];
  const misc = card?.misc_items || [];
  const cut = card?.cut_details;

  return (
    <Dialog open={!!card} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Production Card</DialogTitle>
        </DialogHeader>

        {card && (
          <div className="space-y-3">
            <div>
              <p className="text-base font-bold text-slate-800">{card.name || "Untitled card"}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${stage.chip}`}>
                  {stageLabelOf(card)}
                </span>
                {card.is_urgent && (
                  <span className="flex items-center gap-1 text-xs font-semibold text-red-600">
                    <Flag className="h-3 w-3" /> Urgent
                  </span>
                )}
                {card.room_name && (
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3 w-3" />{card.room_name}
                  </span>
                )}
                {card.project_name && (
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    <Home className="h-3 w-3" />{card.project_name}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <Line label="Type" value={TYPE_LABELS[card.type] || card.type} />
              <Line label="Points" value={cardPoints(card) || ""} />
              <Line label="Wood" value={card.wood_type} />
              <Line label="Finish" value={card.finish} />
              <Line label="Style" value={card.cabinet_style} />
              {card.completed_date && <Line label="Completed" value={card.completed_date} />}
            </div>

            {cut?.description && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
                <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-sky-800">
                  <Scissors className="h-3 w-3" /> Cut
                </p>
                <p className="text-xs text-slate-700 whitespace-pre-wrap">{cut.description}</p>
                <Line label="Qty" value={cut.qty} />
                <Line label="Material" value={cut.material} />
                <Line label="Finish" value={cut.finish} />
              </div>
            )}

            {missing.length > 0 && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2">
                <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-orange-800">
                  <PackageX className="h-3 w-3" /> Missing parts
                </p>
                <ul className="space-y-1">
                  {missing.map((part, index) => (
                    <li key={index} className="text-xs text-slate-700">
                      {[part.qty, part.description, part.width && part.length ? `${part.width} × ${part.length}` : part.width || part.length]
                        .filter(Boolean)
                        .join(" · ")}
                      {part.material && <span className="text-slate-500"> — {part.material}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {misc.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <Boxes className="h-3 w-3" /> Misc items
                </p>
                <ul className="space-y-1">
                  {misc.map((item, index) => (
                    <li key={index} className="text-xs text-slate-700">
                      {[item.qty, item.name, item.wood_type, item.finish].filter(Boolean).join(" · ")}
                      {item.notes && <span className="block text-slate-500">{item.notes}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {card.notes && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <StickyNote className="h-3 w-3" /> Notes
                </p>
                <p className="text-xs text-slate-700 whitespace-pre-wrap">{card.notes}</p>
              </div>
            )}

            {files.length > 0 && (
              <div className="space-y-1.5">
                <p className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <FileText className="h-3 w-3" /> Files
                </p>
                {files.map((file, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => openFilePreview({ url: file.url, name: file.name })}
                    className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <FileText className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
                    <span className="truncate">{file.name || "File"}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}