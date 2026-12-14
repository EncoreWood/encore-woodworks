import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Camera, ImagePlus, Link2, Loader2, Trash2, X } from "lucide-react";
import useRoomOnsiteImages from "./useRoomOnsiteImages";
import PrivateImage from "./PrivateImage";
import OnsiteImageViewer from "./OnsiteImageViewer";
import OnsiteLinkDialog from "./OnsiteLinkDialog";

/**
 * Onsite (jobsite) photos for one room. New uploads go to private storage and are
 * always shown through short-lived signed URLs; only this room's photos load here.
 */
export default function RoomOnsiteImages({ project, roomName, currentUser }) {
  const queryClient = useQueryClient();
  const { data: images = [], isLoading } = useRoomOnsiteImages(project?.id, roomName);
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const [pending, setPending] = useState(null); // { file, previewUrl }
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [linkTarget, setLinkTarget] = useState(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["roomOnsiteImages"] });

  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCaption("");
    setPending({ file, previewUrl: URL.createObjectURL(file) });
  };

  const cancelPending = () => {
    if (pending?.previewUrl) URL.revokeObjectURL(pending.previewUrl);
    setPending(null);
  };

  const save = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      const me = await base44.auth.me();
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: pending.file });
      await base44.entities.RoomOnsiteImage.create({
        project_id: project.id,
        project_name: project.project_name || "",
        room_name: roomName || "",
        file_uri,
        file_name: pending.file.name,
        caption: caption.trim(),
        uploaded_by_name: me?.full_name || me?.email || "",
        uploaded_by_email: me?.email || "",
      });
      cancelPending();
      refresh();
    } finally {
      setSaving(false);
    }
  };

  const canDelete = (image) =>
    currentUser?.role === "admin" || (!!image?.created_by_id && image.created_by_id === currentUser?.id);

  const remove = async (image) => {
    if (!window.confirm("Delete this onsite photo?")) return;
    await base44.entities.RoomOnsiteImage.delete(image.id);
    setViewer(null);
    refresh();
  };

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
        Stored privately — each photo opens through a short-lived signed link.
      </p>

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
                  <PrivateImage
                    fileUri={img.file_uri}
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