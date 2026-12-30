import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ImageOff, Loader2, Lock } from "lucide-react";
import OnsitePhoto from "@/components/production/room-workspace/OnsitePhoto";
import OnsiteImageViewer from "@/components/production/room-workspace/OnsiteImageViewer";

const DENIED = "Jobsite photos are available to shop staff only.";

/**
 * Every onsite photo taken in this project's rooms, in one gallery.
 *
 * Photos live on each room, so they are read through the roomOnsiteImages
 * function: it checks the signed-in user against the shop staff roster and
 * re-verifies the project, and the private file reference never reaches the
 * browser. Each thumbnail asks for its own short-lived signed link.
 */
export default function ProjectOnsiteGallery({ project, currentUser }) {
  const [viewer, setViewer] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["projectOnsiteImages", project?.id],
    queryFn: async () => {
      try {
        const { data: result } = await base44.functions.invoke("roomOnsiteImages", {
          action: "list_project",
          project_id: project.id,
        });
        return { photos: result?.photos || [], allowed: result?.allowed !== false, reason: "" };
      } catch (error) {
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          return { photos: [], allowed: false, reason: error?.response?.data?.reason || DENIED };
        }
        throw error;
      }
    },
    enabled: !!project?.id,
  });

  const photos = data?.photos || [];
  const allowed = data?.allowed !== false;

  // Grouped by room, rooms in the order their newest photo was taken.
  const groups = useMemo(() => {
    const byRoom = new Map();
    photos.forEach((photo) => {
      const room = photo.room_name || "Unassigned";
      if (!byRoom.has(room)) byRoom.set(room, []);
      byRoom.get(room).push(photo);
    });
    return [...byRoom.entries()].map(([room, items]) => ({ room, items }));
  }, [photos]);

  const openIndex = viewer ? photos.findIndex((photo) => photo.id === viewer.id) : -1;
  const viewerPhoto = openIndex >= 0 ? photos[openIndex] : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Onsite Photo Gallery</h2>
          <p className="text-xs text-slate-500">
            Every jobsite photo taken in this project's rooms, newest first.
          </p>
        </div>
        {photos.length > 0 && (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {photos.length} {photos.length === 1 ? "photo" : "photos"}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        </div>
      ) : !allowed ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
          <Lock className="h-5 w-5 text-slate-400" />
          {data?.reason || DENIED}
        </div>
      ) : photos.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-slate-200 py-10 text-center">
          <ImageOff className="h-6 w-6 text-slate-300" />
          <p className="text-sm text-slate-500">No onsite photos yet.</p>
          <p className="text-xs text-slate-400">
            Add them from a room's Onsite tab and they appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.room}>
              <div className="mb-2 flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-800">{group.room}</h3>
                <span className="text-xs text-slate-400">{group.items.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {group.items.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setViewer(photo)}
                    className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-left transition hover:border-amber-400 hover:shadow-md"
                  >
                    <div className="aspect-[4/3] w-full">
                      <OnsitePhoto
                        photoId={photo.id}
                        fileName={photo.file_name}
                        alt={photo.caption || photo.file_name || group.room}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    {photo.is_old && (
                      <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                        Old
                      </span>
                    )}
                    {(photo.caption || photo.file_name) && (
                      <p className="truncate px-2 py-1.5 text-xs text-slate-600">
                        {photo.caption || photo.file_name}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {viewerPhoto && (
        <OnsiteImageViewer
          image={viewerPhoto}
          project={project}
          roomName={viewerPhoto.room_name || ""}
          onClose={() => setViewer(null)}
          onPrev={openIndex > 0 ? () => setViewer(photos[openIndex - 1]) : null}
          onNext={openIndex < photos.length - 1 ? () => setViewer(photos[openIndex + 1]) : null}
          currentUser={currentUser}
        />
      )}
    </div>
  );
}