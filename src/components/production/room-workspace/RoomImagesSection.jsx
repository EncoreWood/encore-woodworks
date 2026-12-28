import { useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import RoomImageGallery from "./RoomImageGallery";
import RoomImageAddButton from "./RoomImageAddButton";
import RoomOnsiteImages from "./RoomOnsiteImages";
import useRoomOnsiteImages from "./useRoomOnsiteImages";

/**
 * The room's Images section with two sub-tabs. Everything that already lived in
 * this section (room renderings and drawings from RoomFile) stays in Production
 * Images untouched; Onsite Images shows only this room's jobsite photos.
 */
export default function RoomImagesSection({ project, roomName, room, images = [], isLoading, currentUser }) {
  const [tab, setTab] = useState("production");
  const { data: onsite } = useRoomOnsiteImages(project?.id, roomName);
  // Photos filed in the room's Old folder are not counted as current onsite images.
  const onsiteCount = (onsite?.photos || []).filter((photo) => !photo.is_old).length;

  const tabButton = (key, label, count) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={cn(
        "px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors",
        tab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
      )}
    >
      {label} <span className="text-slate-400">({count})</span>
    </button>
  );

  return (
    <div>
      <div className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit mb-2">
        {tabButton("production", "Production Images", images.length)}
        {tabButton("onsite", "Onsite Images", onsiteCount)}
      </div>

      {tab === "production" ? (
        <div>
          <div className="flex justify-end mb-1">
            <RoomImageAddButton
              projectId={project.id}
              projectName={project.project_name}
              roomName={roomName}
              roomId={room?.id || roomName}
              label="Add production image"
            />
          </div>
          {isLoading ? (
            <div className="py-4 flex items-center justify-center text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : images.length === 0 ? (
            <p className="text-xs text-slate-400">No production images for this room yet.</p>
          ) : (
            <RoomImageGallery projectId={project.id} roomName={roomName} images={images} />
          )}
        </div>
      ) : (
        <RoomOnsiteImages project={project} roomName={roomName} currentUser={currentUser} />
      )}
    </div>
  );
}