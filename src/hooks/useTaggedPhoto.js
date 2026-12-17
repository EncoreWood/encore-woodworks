import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { readOverlay } from "@/lib/roomFileTags";
import { markTargets } from "@/lib/onsitePhotoLinks";

/**
 * The image one pickup or missing item is tagged on, if any.
 *
 * A tag lives on the image itself, so the only way to find it is to look through
 * the job's images for a tag carrying this record's id. Older records have no
 * project id saved, so the job is matched by id when it is there and by name when
 * it is not. Both lists are read once per job (and room, for onsite photos) and
 * shared by every row on the page, so a long list costs two reads, not two per
 * row. A refusal on the onsite photos (they are admin-only to read) simply means
 * no photo is found for that viewer.
 *
 * Returns `{ kind, record, overlay, index }` — `index` is the tag carrying the
 * item — or null when this item was not tagged on any image.
 */
export default function useTaggedPhoto(scope = {}, ids = []) {
  const { projectId, projectName, roomName } = scope;
  const jobFilter = projectId ? { project_id: projectId } : { project_name: projectName };
  const jobKey = projectId || projectName || "";

  const files = useQuery({
    queryKey: ["taggedPhotos", "production", jobKey],
    queryFn: async () => {
      const page = await base44.entities.RoomFile.filter(jobFilter, { limit: 500 });
      return page?.items || [];
    },
    enabled: !!jobKey,
    staleTime: 30 * 1000,
  });

  const photos = useQuery({
    queryKey: ["taggedPhotos", "onsite", jobKey, roomName || ""],
    queryFn: async () => {
      try {
        const filter = roomName ? { ...jobFilter, room_name: roomName } : jobFilter;
        const page = await base44.entities.RoomOnsiteImage.filter(filter, { limit: 300 });
        return page?.items || [];
      } catch {
        return [];
      }
    },
    enabled: !!jobKey,
    staleTime: 30 * 1000,
  });

  const wantedKey = ids.filter(Boolean).map(String).join(",");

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