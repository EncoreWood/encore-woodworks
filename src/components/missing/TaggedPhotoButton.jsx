import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import useTaggedPhoto from "@/hooks/useTaggedPhoto";
import TaggedPhotoDialog from "./TaggedPhotoDialog";

/**
 * Opens the photo this item is tagged on. Renders nothing at all when the item
 * was not tagged on an image, so a card only grows the button when there is
 * really a picture behind it.
 */
export default function TaggedPhotoButton({ item }) {
  const [open, setOpen] = useState(false);
  const photo = useTaggedPhoto(
    {
      projectId: item.project_id,
      projectName: item.project_name,
      roomName: item.room_name,
    },
    [item.id, item.production_item_id, item.missing_card_id]
  );

  if (!photo) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 active:bg-amber-200"
        title="Open the photo this item is tagged on"
      >
        <ImageIcon className="h-3 w-3 flex-shrink-0" />
        View Photo
      </button>
      <TaggedPhotoDialog open={open} onClose={() => setOpen(false)} photo={photo} />
    </>
  );
}