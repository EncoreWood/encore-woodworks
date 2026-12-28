import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import {
  Archive,
  Camera,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  StickyNote,
  Trash2,
  Undo2,
} from "lucide-react";
import useRoomOnsiteImages from "./useRoomOnsiteImages";
import OnsitePhoto from "./OnsitePhoto";
import OnsiteImageViewer from "./OnsiteImageViewer";
import OnsiteLinkDialog from "./OnsiteLinkDialog";
import OnsiteUploadQueueDialog from "./OnsiteUploadQueueDialog";

const sameEmail = (a, b) =>
  (a || "").trim().toLowerCase() !== "" && (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

/**
 * Onsite (jobsite) photos for one room. Every read, upload, link, delete and
 * signed link is authorised server-side by the roomOnsiteImages function, which
 * only allows shop staff and re-verifies the project and room. When that check
 * refuses, the tab stays visible with a clear message and its actions are off.
 *
 * A photo that is no longer current is moved into the room's Old folder instead
 * of being deleted, so its notes, tasks and card links keep working.
 */
export default function RoomOnsiteImages({ project, roomName, currentUser }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useRoomOnsiteImages(project?.id, roomName);
  const images = data?.photos || [];
  const activeImages = images.filter((img) => !img.is_old);
  const oldImages = images.filter((img) => img.is_old);
  const allowed = data?.allowed !== false;
  const deniedReason = data?.reason || "";
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploadRoom, setUploadRoom] = useState(null);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState(null);
  const [viewerNotesFocus, setViewerNotesFocus] = useState(false);
  const [linkTarget, setLinkTarget] = useState(null);
  const [showOld, setShowOld] = useState(false);
  const [movingId, setMovingId] = useState(null);

  const queueOpen = uploadFiles.length > 0;

  // Both ways in open this same viewer: tapping the photo, or the gallery's
  // Notes & Tasks button, which also puts the cursor in the note field.
  const openViewer = (img, notes = false) => {
    setViewer(img);
    setViewerNotesFocus(notes);
  };
  const closeViewer = () => {
    setViewer(null);
    setViewerNotesFocus(false);
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["roomOnsiteImages"] });
  };

  // The room is captured here, when the files are picked, so an upload that
  // finishes after the user switches rooms still lands in the room it came from.
  const pick = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setError("");
    setUploadRoom({ projectId: project.id, projectName: project.project_name, roomName });
    setUploadFiles(files);
  };

  const closeQueue = () => {
    setUploadFiles([]);
    setUploadRoom(null);
    refresh();
  };

  const afterSaved = (room) => {
    if (!room?.projectId) return;
    queryClient.invalidateQueries({ queryKey: ["roomOnsiteImages", room.projectId, room.roomName] });
  };

  const canDelete = (image) =>
    currentUser?.role === "admin" || sameEmail(image?.uploaded_by_email, currentUser?.email);

  // Keep the open photo in step with the refreshed list, so its note/task count
  // stays right while the panel is open.
  const viewerImage = viewer ? images.find((img) => img.id === viewer.id) || viewer : null;
  // Position of the open photo in its own group's list, so the viewer steps
  // between the photos beside it and never jumps into the Old folder.
  const viewerList = viewerImage?.is_old ? oldImages : activeImages;
  const viewerIndex = viewerImage ? viewerList.findIndex((img) => img.id === viewerImage.id) : -1;

  const remove = async (image) => {
    if (!window.confirm("Delete this onsite photo?")) return;
    setError("");
    try {
      const { data: result } = await base44.functions.invoke("roomOnsiteImages", {
        action: "delete",
        photo_id: image.id,
      });
      if (result?.error) {
        setError(result.error);
        return;
      }
      setViewer(null);
      refresh();
    } catch (err) {
      setError(err?.response?.data?.error || "Could not delete this photo.");
    }
  };

  // Filing a photo away only sets a flag: nothing is deleted, so its notes,
  // tasks and card links stay exactly as they were.
  const setOld = async (image, isOld) => {
    setError("");
    setMovingId(image.id);
    try {
      const { data: result } = await base44.functions.invoke("roomOnsiteImages", {
        action: "set_old",
        photo_id: image.id,
        is_old: isOld,
      });
      if (result?.error) {
        setError(result.error);
        return;
      }
      refresh();
    } catch (err) {
      setError(err?.response?.data?.error || "Could not move this photo.");
    } finally {
      setMovingId(null);
    }
  };

  const renderPhoto = (img) => {
    const linkCount = (img.linked_items || []).length;
    const noteCount = (img.note_count || 0) + (img.task_count || 0);
    return (
      <div key={img.id} className="rounded-lg border border-slate-200 overflow-hidden bg-white">
        <button type="button" onClick={() => openViewer(img)} className="block w-full" title="Open full size">
          <OnsitePhoto
            photoId={img.id}
            fileName={img.file_name}
            alt={img.caption || img.file_name || "Onsite photo"}
            className="w-full h-28 object-cover bg-slate-100"
          />
        </button>
        <div className="px-2 py-1">
          <p className="text-[11px] text-slate-700 truncate">{img.caption || img.file_name || "Onsite photo"}</p>
          <div className="flex items-center justify-between gap-1 mt-0.5">
            <span className="text-[10px] text-slate-400 truncate">{img.uploaded_by_name}</span>
            <div className="flex items-center gap-1 flex-shrink-0">
              {linkCount > 0 && (
                <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1">
                  {linkCount} linked
                </span>
              )}
              <button
                type="button"
                onClick={() => setLinkTarget(img)}
                className="text-slate-400 hover:text-amber-700"
                title="Link to a pickup/missing item"
              >
                <Link2 className="w-3 h-3" />
              </button>
              {canDelete(img) && (
                <button
                  type="button"
                  onClick={() => setOld(img, !img.is_old)}
                  disabled={movingId === img.id}
                  className="text-slate-400 hover:text-amber-700 disabled:opacity-40"
                  title={img.is_old ? "Restore to onsite images" : "Move to Old"}
                >
                  {img.is_old ? <Undo2 className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                </button>
              )}
              {canDelete(img) && (
                <button
                  type="button"
                  onClick={() => remove(img)}
                  className="text-red-400 hover:text-red-600"
                  title="Delete photo"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => openViewer(img, true)}
            className="mt-1 w-full min-h-[30px] flex items-center justify-center gap-1 rounded-md border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            title="Notes and tasks for this photo"
          >
            <StickyNote className="w-3 h-3" />
            Notes &amp; Tasks{noteCount > 0 ? ` (${noteCount})` : ""}
          </button>
        </div>
      </div>
    );
  };

  if (!allowed) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-start gap-2">
        <Lock className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-700">Jobsite photos are restricted</p>
          <p className="text-[11px] text-slate-500">
            {deniedReason || "Only shop staff with Shop Production access can open homeowner photos."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 mb-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          disabled={queueOpen}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera className="w-3 h-3" /> Take photo
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          disabled={queueOpen}
          onClick={() => galleryRef.current?.click()}
        >
          <ImagePlus className="w-3 h-3" /> Upload
        </Button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
        <input ref={galleryRef} type="file" accept="image/*" multiple className="hidden" onChange={pick} />
      </div>
      <p className="text-[10px] text-slate-400 mb-2">
        Stored privately — shop staff only, each photo opens through a short-lived signed link.
      </p>

      {error && <p className="text-[11px] text-red-600 mb-2">{error}</p>}

      {isLoading ? (
        <div className="py-4 flex items-center justify-center text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
        </div>
      ) : (
        <>
          {activeImages.length === 0 ? (
            <p className="text-xs text-slate-400">No onsite photos for this room yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">{activeImages.map(renderPhoto)}</div>
          )}

          {oldImages.length > 0 && (
            <div className="mt-3 border-t border-slate-200 pt-2">
              <button
                type="button"
                onClick={() => setShowOld((on) => !on)}
                className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                title="Outdated photos, kept for the record"
              >
                {showOld ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <Archive className="w-3 h-3" />
                Old ({oldImages.length})
              </button>
              {showOld && <div className="grid grid-cols-2 gap-2 mt-2">{oldImages.map(renderPhoto)}</div>}
            </div>
          )}
        </>
      )}

      {queueOpen && (
        <OnsiteUploadQueueDialog
          files={uploadFiles}
          room={uploadRoom}
          onClose={closeQueue}
          onSaved={afterSaved}
        />
      )}

      {viewerImage && (
        <OnsiteImageViewer
          image={viewerImage}
          project={project}
          roomName={roomName}
          onClose={closeViewer}
          canDelete={canDelete(viewerImage)}
          onDelete={remove}
          onLink={(img) => { closeViewer(); setLinkTarget(img); }}
          showNotes
          focusNotes={viewerNotesFocus}
          onPrev={viewerIndex > 0 ? () => setViewer(viewerList[viewerIndex - 1]) : null}
          onNext={viewerIndex >= 0 && viewerIndex < viewerList.length - 1 ? () => setViewer(viewerList[viewerIndex + 1]) : null}
          currentUser={currentUser}
          onChanged={refresh}
        />
      )}

      {linkTarget && (
        <OnsiteLinkDialog
          image={linkTarget}
          project={project}
          roomName={roomName}
          onClose={() => setLinkTarget(null)}
        />
      )}
    </div>
  );
}