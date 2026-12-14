import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Camera, ImagePlus, Link2, Loader2, Lock, Trash2, X } from "lucide-react";
import useRoomOnsiteImages from "./useRoomOnsiteImages";
import OnsitePhoto from "./OnsitePhoto";
import OnsiteImageViewer from "./OnsiteImageViewer";
import OnsiteLinkDialog from "./OnsiteLinkDialog";

const sameEmail = (a, b) =>
  (a || "").trim().toLowerCase() !== "" && (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

/**
 * Onsite (jobsite) photos for one room. Every read, upload, link, delete and
 * signed link is authorised server-side by the roomOnsiteImages function, which
 * only allows shop staff and re-verifies the project and room. When that check
 * refuses, the tab stays visible with a clear message and its actions are off.
 */
export default function RoomOnsiteImages({ project, roomName, currentUser }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useRoomOnsiteImages(project?.id, roomName);
  const images = data?.photos || [];
  const allowed = data?.allowed !== false;
  const deniedReason = data?.reason || "";
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const [pending, setPending] = useState(null); // { file, previewUrl }
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState(null);
  const [linkTarget, setLinkTarget] = useState(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["roomOnsiteImages"] });
    queryClient.invalidateQueries({ queryKey: ["onsitePhotoUrl"] });
  };

  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCaption("");
    setError("");
    setPending({ file, previewUrl: URL.createObjectURL(file) });
  };

  const cancelPending = () => {
    if (pending?.previewUrl) URL.revokeObjectURL(pending.previewUrl);
    setPending(null);
  };

  const save = async () => {
    if (!pending) return;
    setSaving(true);
    setError("");
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: pending.file });
      const { data: result } = await base44.functions.invoke("roomOnsiteImages", {
        action: "create",
        project_id: project.id,
        room_name: roomName,
        file_uri,
        file_name: pending.file.name,
        caption: caption.trim(),
      });
      if (result?.error) {
        setError(result.error);
        return;
      }
      cancelPending();
      refresh();
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.reason || "Could not save this photo.");
    } finally {
      setSaving(false);
    }
  };

  const canDelete = (image) =>
    currentUser?.role === "admin" || sameEmail(image?.uploaded_by_email, currentUser?.email);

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
          disabled={saving}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera className="w-3 h-3" /> Take photo
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          disabled={saving}
          onClick={() => galleryRef.current?.click()}
        >
          <ImagePlus className="w-3 h-3" /> Upload
        </Button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
        <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={pick} />
        {saving && (
          <span className="flex items-center gap-1 text-[11px] text-slate-500">
            <Loader2 className="w-3 h-3 animate-spin" /> Uploading…
          </span>
        )}
      </div>
      <p className="text-[10px] text-slate-400 mb-2">
        Stored privately — shop staff only, each photo opens through a short-lived signed link.
      </p>

      {error && <p className="text-[11px] text-red-600 mb-2">{error}</p>}

      {isLoading ? (
        <div className="py-4 flex items-center justify-center text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
        </div>
      ) : images.length === 0 ? (
        <p className="text-xs text-slate-400">No onsite photos for this room yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {images.map(img => {
            const linkCount = (img.linked_items || []).length;
            return (
              <div key={img.id} className="rounded-lg border border-slate-200 overflow-hidden bg-white">
                <button type="button" onClick={() => setViewer(img)} className="block w-full" title="Open full size">
                  <OnsitePhoto
                    photoId={img.id}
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
                          onClick={() => remove(img)}
                          className="text-red-400 hover:text-red-600"
                          title="Delete photo"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pending && createPortal(
        <div
          className="fixed inset-0 z-[130] bg-slate-950/80 flex items-center justify-center p-3"
          onClick={() => !saving && cancelPending()}
        >
          <div className="w-full max-w-md rounded-xl bg-white p-3 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900">Add onsite photo</p>
              <button
                type="button"
                onClick={cancelPending}
                className="text-slate-400 hover:text-slate-700"
                title="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={pending.previewUrl}
              alt="Selected onsite photo"
              className="w-full max-h-[45vh] object-contain rounded-lg bg-slate-50 border border-slate-200"
            />
            <Input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Caption (optional)"
              autoFocus
            />
            {error && <p className="text-[11px] text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={cancelPending} disabled={saving}>Cancel</Button>
              <Button size="sm" className="bg-amber-600 hover:bg-amber-700" onClick={save} disabled={saving}>
                {saving && <Loader2 className="w-3 h-3 animate-spin mr-1" />} Save photo
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {viewer && (
        <OnsiteImageViewer
          image={viewer}
          onClose={() => setViewer(null)}
          canDelete={canDelete(viewer)}
          onDelete={remove}
          onLink={(img) => { setViewer(null); setLinkTarget(img); }}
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