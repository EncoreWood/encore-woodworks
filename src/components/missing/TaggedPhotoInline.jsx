import { useState } from "react";
import { Loader2 } from "lucide-react";
import useTaggedPhoto from "@/hooks/useTaggedPhoto";
import useOnsitePhotoBlob from "@/components/production/room-workspace/useOnsitePhotoBlob";
import TaggedPhotoDialog, { TagBoxes } from "@/components/missing/TaggedPhotoDialog";

/** A privately stored onsite photo, signed for this viewer before it is shown. */
function InlineOnsite({ photo }) {
  const { data: url, isLoading, isError } = useOnsitePhotoBlob(photo.record.id, photo.record.file_name);
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  if (isError || !url) {
    return <p className="px-3 py-8 text-center text-xs text-slate-400">This photo could not be opened.</p>;
  }
  return (
    <div className="relative">
      <img src={url} alt={photo.record.file_name || "Onsite photo"} className="block max-h-72 w-full object-contain" />
      <TagBoxes overlay={photo.overlay} highlight={photo.index} />
    </div>
  );
}

/**
 * The photo this card is tagged on, shown right inside the card's own view.
 * Renders nothing when the card was not tagged on any image. Tapping it opens
 * the photo full size with every tag outlined.
 */
export default function TaggedPhotoInline({ item }) {
  const [open, setOpen] = useState(false);
  const photo = useTaggedPhoto(
    {
      projectId: item.project_id,
      projectName: item.project_name,
      roomName: item.room_name,
    },
    [item.id, item.parent_card_id, item.production_item_id, item.missing_card_id]
  );

  if (!photo) return null;

  return (
    <div>
      <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Tagged on this photo</p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900 transition-opacity hover:opacity-90"
        title="Open the photo full size"
      >
        {photo.kind === "onsite" ? (
          <InlineOnsite photo={photo} />
        ) : (
          <div className="relative">
            <img
              src={photo.record.file_url}
              alt={photo.record.label || photo.record.file_name || "Production image"}
              className="block max-h-72 w-full object-contain"
            />
            <TagBoxes overlay={photo.overlay} highlight={photo.index} />
          </div>
        )}
      </button>
      {open && <TaggedPhotoDialog open={open} onClose={() => setOpen(false)} photo={photo} />}
    </div>
  );
}