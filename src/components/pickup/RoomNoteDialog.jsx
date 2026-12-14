import { useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ImagePlus, Loader2, X } from "lucide-react";

export default function RoomNoteDialog({ open, onOpenChange, project, roomName }) {
  const queryClient = useQueryClient();
  const fileRef = useRef(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => { setText(""); setFile(null); setPreviewUrl(""); };

  const save = async () => {
    if (!text.trim() && !file) return;
    setSaving(true);
    try {
      const me = await base44.auth.me();
      let image_url = "";
      if (file) {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
        image_url = file_url;
      }
      await base44.entities.PickupRoomAttachment.create({
        project_id: project.id,
        project_name: project.project_name,
        room_name: roomName || "",
        kind: "note",
        note: text.trim(),
        image_url,
        original_image_url: image_url,
        image_name: file?.name || "",
        author_name: me?.full_name || me?.email || "",
        author_email: me?.email || "",
      });
      queryClient.invalidateQueries({ queryKey: ["pickupRoomAttachments"] });
      reset();
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Note — {roomName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What needs remembering about this room?"
            rows={4}
            autoFocus
          />

          {file ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 p-2">
              <img src={previewUrl} alt="Attached" className="w-14 h-14 object-cover rounded-md" />
              <span className="text-xs text-slate-600 flex-1 truncate">{file.name}</span>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setFile(null); setPreviewUrl(""); }}>
                <X className="w-3 h-3" />
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="w-3.5 h-3.5" /> Attach image
            </Button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0] || null;
              setFile(picked);
              setPreviewUrl(picked ? URL.createObjectURL(picked) : "");
              e.target.value = "";
            }}
          />

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button
              size="sm"
              className="bg-amber-600 hover:bg-amber-700 gap-1.5"
              disabled={saving || (!text.trim() && !file)}
              onClick={save}
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save Note
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}