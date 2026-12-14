import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ImagePlus, Loader2, Pencil, StickyNote, Trash2 } from "lucide-react";
import PhotoAnnotator from "@/components/bidding/PhotoAnnotator";
import RoomNoteDialog from "./RoomNoteDialog";

const dataUrlToFile = async (dataUrl, name) => {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type || "image/jpeg" });
};

export default function RoomPhotosNotes({ project, roomName }) {
  const queryClient = useQueryClient();
  const photoInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [annotating, setAnnotating] = useState(null);
  const [preview, setPreview] = useState(null);
  const [noteOpen, setNoteOpen] = useState(false);

  const { data: attachments = [] } = useQuery({
    queryKey: ["pickupRoomAttachments"],
    queryFn: () => base44.entities.PickupRoomAttachment.list("-created_date"),
  });

  const roomItems = attachments.filter(
    (a) => a.project_id === project.id && (a.room_name || "") === (roomName || "")
  );
  const photos = roomItems.filter((a) => a.kind !== "note");
  const notes = roomItems.filter((a) => a.kind === "note");

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["pickupRoomAttachments"] });

  const addPhoto = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const me = await base44.auth.me();
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      const created = await base44.entities.PickupRoomAttachment.create({
        project_id: project.id,
        project_name: project.project_name,
        room_name: roomName || "",
        kind: "photo",
        image_url: file_url,
        original_image_url: file_url,
        image_name: file.name,
        author_name: me?.full_name || me?.email || "",
        author_email: me?.email || "",
      });
      refresh();
      setAnnotating(created);
    } finally {
      setUploading(false);
    }
  };

  const saveMarks = async ({ url, annotations }) => {
    const record = annotating;
    setAnnotating(null);
    if (!record) return;
    const file = await dataUrlToFile(url, `marked-${record.image_name || "image"}.jpg`);
    const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
    await base44.entities.PickupRoomAttachment.update(record.id, {
      image_url: file_url,
      annotations: JSON.stringify(annotations || []),
    });
    refresh();
  };

  const remove = (record) => {
    if (!window.confirm("Delete this?")) return;
    base44.entities.PickupRoomAttachment.delete(record.id).then(refresh);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Room Photos &amp; Notes</h3>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setNoteOpen(true)}>
            <StickyNote className="w-3 h-3" /> Add Note
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1"
            disabled={uploading}
            onClick={() => photoInputRef.current?.click()}
          >
            {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImagePlus className="w-3 h-3" />} Add Photo
          </Button>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = ""; }}
          />
        </div>
      </div>

      {roomItems.length === 0 && (
        <p className="text-sm text-slate-400 py-6 text-center">
          No photos or notes for this room yet. Add a photo to mark it up, or write a note.
        </p>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {photos.map((photo) => (
            <div key={photo.id} className="rounded-lg border border-slate-200 overflow-hidden bg-white">
              <button type="button" onClick={() => setPreview(photo)} className="block w-full">
                <img src={photo.image_url} alt={photo.image_name || "Room photo"} className="w-full h-32 object-cover" />
              </button>
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[11px] text-slate-400 truncate">{photo.author_name}</span>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-6 w-6 text-slate-500" onClick={() => setAnnotating(photo)} title="Annotate">
                    <Pencil className="w-3 h-3" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-6 w-6 text-red-500" onClick={() => remove(photo)} title="Delete">
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {notes.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Notes</h4>
          {notes.map((note) => (
            <div key={note.id} className="flex gap-3 p-3 rounded-lg border border-slate-200 bg-white">
              {note.image_url && (
                <button type="button" onClick={() => setPreview(note)} className="flex-shrink-0">
                  <img src={note.image_url} alt={note.image_name || "Note image"} className="w-20 h-20 object-cover rounded-md border border-slate-200" />
                </button>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">{note.note}</p>
                <p className="text-[11px] text-slate-400 mt-1">{note.author_name}</p>
              </div>
              <Button size="icon" variant="ghost" className="h-6 w-6 text-red-500 flex-shrink-0" onClick={() => remove(note)} title="Delete">
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{preview?.image_name || "Photo"}</DialogTitle>
          </DialogHeader>
          {preview?.image_url && (
            <img src={preview.image_url} alt={preview.image_name || "Photo"} className="w-full max-h-[70vh] object-contain rounded-lg" />
          )}
          {preview?.note && <p className="text-sm text-slate-700 whitespace-pre-wrap">{preview.note}</p>}
        </DialogContent>
      </Dialog>

      <RoomNoteDialog open={noteOpen} onOpenChange={setNoteOpen} project={project} roomName={roomName} />

      {annotating && createPortal(
        <div className="fixed inset-0 z-[100]">
          <PhotoAnnotator
            photo={{ url: annotating.original_image_url || annotating.image_url, annotations: [] }}
            onClose={() => setAnnotating(null)}
            onSave={saveMarks}
          />
        </div>,
        document.body
      )}
    </div>
  );
}