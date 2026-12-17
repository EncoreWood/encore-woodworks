import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { readOverlay } from "@/lib/roomFileTags";
import { markTargets } from "@/lib/onsitePhotoLinks";

/**
 * The image one pickup or missing item is tagged on, if any.
 *
 * A tag lives on the image itself, so the only way to find it is to look through
 * the project's images for a tag carrying this record's id. Both lists are read
 * once per project and shared by every row on the page, so a long list costs two
 * reads, not two per row. A refusal on the onsite photos (they are admin-only to
 * read) simply means no photo is found for that viewer.
 *
 * Returns `{ kind, record, overlay, index }` — `index` is the tag carrying the
 * item — or null when this item was not tagged on any image.
 */
export default function useTaggedPhoto(projectId, ids = []) {
  const files = useQuery({
    queryKey: ["taggedPhotos", projectId, "production"],
    queryFn: async () => {
      const page = await base44.entities.RoomFile.filter({ project_id: projectId }, { limit: 500 });
      return page?.items || [];
    },
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });

  const photos = useQuery({
    queryKey: ["taggedPhotos", projectId, "onsite"],
    queryFn: async () => {
      try {
        const page = await base44.entities.RoomOnsiteImage.filter(
          { project_id: projectId },
          { limit: 300 }
        );
        return page?.items || [];
      } catch {
        return [];
      }
    },
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });

  const wanted = ids.filter(Boolean).map(String);
  const wantedKey = wanted.join(",");

  return useMemo(() => {
    if (!wantedKey) return null;
    const keys = wantedKey.split(",");
    const find = (record, kind) => {
      const overlay = readOverlay(record.overlay);
      const index = overlay.findIndex((mark) =>
        markTargets(mark).some((target) => keys.includes(String(target.id)))
      );
      return index < 0 ? null : { kind, record, overlay, index };
    };
    for (const file of files.data || []) {
      const found = find(file, "production");
      if (found) return found;
    }
    for (const photo of photos.data || []) {
      const found = find(photo, "onsite");
      if (found) return found;
    }
    return null;
  }, [files.data, photos.data, wantedKey]);
}