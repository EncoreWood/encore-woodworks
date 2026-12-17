import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { FileText, Plus, Trash2, Loader2, X, Eye, EyeOff, Lock, Pencil } from "lucide-react";
import RoomSelectionsPanel from "@/components/projects/RoomSelectionsPanel";
import ProjectFilesList from "@/components/projects/ProjectFilesList";
import ImageAnnotator from "@/components/measurements/ImageAnnotator";

function LightboxModal({ file, room, roomName, projectFiles, onClose, onAnnotate }) {
  if (!file) return null;
  return (
    <div className="fixed inset-0 z-[9999] bg-black/90 flex items-center justify-center p-4" onClick={onClose}>
      <div className="relative flex items-start justify-center gap-4 w-full max-w-full max-h-full" onClick={e => e.stopPropagation()}>
        <img src={file.file_url} alt={file.label || file.file_name} className="max-h-[90vh] max-w-full rounded-xl object-contain flex-1 min-w-0" />
        {/* Room selections bar on the right */}
        <aside className="w-64 flex-shrink-0 max-h-[85vh] overflow-y-auto rounded-xl bg-white/10 border border-white/20 p-4">
          <p className="text-white/60 text-xs uppercase tracking-widest font-semibold mb-2">Room Selections</p>
          <p className="text-white font-semibold text-sm mb-3">{roomName}</p>
          <RoomSelectionsPanel room={room} dark />
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-white/60 text-xs uppercase tracking-widest font-semibold mb-2">Project Files</p>
            <ProjectFilesList files={projectFiles} />
          </div>
          <Button
            size="sm"
            onClick={onAnnotate}
            className="mt-3 w-full bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
          >
            <Pencil className="w-3.5 h-3.5" /> Annotate
          </Button>
        </aside>
        <button className="absolute -top-2 right-0 bg-black/50 text-white rounded-full p-1.5" onClick={onClose}>
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

function PdfModal({ file, onClose }) {
  if (!file) return null;
  return (
    <div className="fixed inset-0 z-[9999] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="relative w-full max-w-4xl h-[90vh] bg-white rounded-xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-2 border-b bg-slate-50">
          <p className="text-sm font-medium text-slate-700 truncate">{file.label || file.file_name}</p>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-200"><X className="w-4 h-4" /></button>
        </div>
        <iframe src={file.file_url} title={file.file_name} className="flex-1 w-full border-none" />
      </div>
    </div>
  );
}

export default function RoomFilesSection({ project, roomName, roomId }) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]); // [{ file_url, file_name, file_type }]
  const [label, setLabel] = useState("");
  const [shopOnly, setShopOnly] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [pdfViewer, setPdfViewer] = useState(null);
  const [annotatingFile, setAnnotatingFile] = useState(null);

  const queryKey = ["roomFiles", project.id, roomName];

  const { data: files = [] } = useQuery({
    queryKey,
    queryFn: () => base44.entities.RoomFile.filter({ project_id: project.id, is_onsite_reference: { $ne: true } }),
    select: (all) => all.filter(f => f.room_name?.toLowerCase() === roomName?.toLowerCase()),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.RoomFile.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const createMutation = useMutation({
    mutationFn: (records) => base44.entities.RoomFile.bulkCreate(records),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      setPendingFiles([]);
      setLabel("");
      setShopOnly(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.RoomFile.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  // Same flow as production: flatten the image + marks into a JPEG, upload it as
  // file_url, and keep the clean original in original_file_url for re-editing.
  const handleSaveAnnotations = async ({ flattenedBlob, annotations }) => {
    if (!annotatingFile) return;
    const original = annotatingFile.original_file_url || annotatingFile.file_url;
    const update = { annotations: JSON.stringify(annotations) };
    if (!annotatingFile.original_file_url) update.original_file_url = original;
    if (flattenedBlob) {
      const baseName = (annotatingFile.file_name || "room image").replace(/\.[^.]+$/, "");
      const flatFile = new File([flattenedBlob], baseName + ".jpg", { type: "image/jpeg" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file: flatFile });
      update.file_url = file_url;
    } else if (annotatingFile.original_file_url) {
      update.file_url = annotatingFile.original_file_url;
    }
    await updateMutation.mutateAsync({ id: annotatingFile.id, data: update });
    setAnnotatingFile(null);
  };

  const handleFileChange = async (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = "";
    if (selected.length === 0) return;
    setUploading(true);
    const uploaded = [];
    for (const file of selected) {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const ext = file.name.toLowerCase().split('.').pop();
      uploaded.push({ file_url, file_name: file.name, file_type: ext === "pdf" ? "pdf" : "image" });
    }
    setUploading(false);
    setPendingFiles(uploaded);
  };

  const handleConfirmUpload = () => {
    if (pendingFiles.length === 0) return;
    createMutation.mutate(pendingFiles.map(p => ({
      project_id: project.id,
      project_name: project.project_name,
      room_name: roomName,
      room_id: roomId || "",
      file_url: p.file_url,
      file_name: p.file_name,
      file_type: p.file_type,
      label: pendingFiles.length === 1 ? (label.trim() || "") : "",
      is_shop_file: shopOnly,
    })));
  };

  return (
    <div className="mt-3 pt-3 border-t border-slate-200" onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Room Files ({files.length})</p>
        <div>
          <input ref={fileInputRef} type="file" multiple accept=".jpg,.jpeg,.png,.pdf" className="hidden" onChange={handleFileChange} />
          <Button
            size="sm"
            variant="outline"
            className="h-6 text-xs gap-1"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
            Add File
          </Button>
        </div>
      </div>

      {files.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {files.map((f) => (
            <div key={f.id} className={cn("relative group rounded-lg overflow-hidden border bg-slate-50", f.is_shop_file ? "border-amber-400 ring-1 ring-amber-400" : "border-slate-200")}>
              {f.file_type === "image" ? (
                <button className="w-full" onClick={() => setLightbox(f)}>
                  <img src={f.file_url} alt={f.label || f.file_name} className="w-full h-28 object-cover hover:opacity-90 transition-opacity" />
                </button>
              ) : (
                <button className="w-full h-28 flex flex-col items-center justify-center gap-1 hover:bg-slate-100 transition-colors" onClick={() => setPdfViewer(f)}>
                  <FileText className="w-5 h-5 text-red-500" />
                  <span className="text-xs text-slate-500 truncate px-1 w-full text-center">{f.label || f.file_name}</span>
                </button>
              )}
              {f.label && f.file_type === "image" && (
                <p className="text-xs text-slate-500 px-1 py-0.5 truncate text-center bg-white border-t border-slate-100">{f.label}</p>
              )}

              {/* Shop-only indicator / toggle */}
              {f.is_shop_file && (
                <div className="absolute top-0 left-0 right-0 bg-amber-500 text-white text-[9px] font-semibold py-0.5 text-center flex items-center justify-center gap-1">
                  <Lock className="w-2.5 h-2.5" /> SHOP ONLY
                </div>
              )}
              <button
                className={cn("absolute top-1 left-1 rounded p-0.5 transition-colors", f.is_shop_file ? "bg-amber-600 text-white" : "bg-white/80 text-slate-600 hover:bg-white")}
                style={f.is_shop_file ? { top: "14px" } : undefined}
                title={f.is_shop_file ? "Shop only — hidden from client. Click to show to client." : "Visible to client. Click to hide (shop only)."}
                onClick={() => updateMutation.mutate({ id: f.id, data: { is_shop_file: !f.is_shop_file } })}
              >
                {f.is_shop_file ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>

              <button
                className="absolute top-1 right-1 bg-red-600 text-white rounded p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={() => { if (confirm("Delete this file?")) deleteMutation.mutate(f.id); }}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Label prompt dialog */}
      <Dialog open={pendingFiles.length > 0} onOpenChange={(open) => { if (!open) { setPendingFiles([]); setLabel(""); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {pendingFiles.length > 1 ? `Add ${pendingFiles.length} Files` : "Add Label (optional)"}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-32 overflow-y-auto space-y-0.5">
            {pendingFiles.map((p, i) => (
              <p key={i} className="text-sm text-slate-500 truncate">{p.file_name}</p>
            ))}
          </div>
          {pendingFiles.length === 1 ? (
            <Input
              placeholder='e.g. "Front Elevation", "Countertop Drawing"'
              value={label}
              onChange={e => setLabel(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleConfirmUpload()}
              autoFocus
            />
          ) : (
            <p className="text-xs text-slate-400">They'll all be saved to this room without a label.</p>
          )}
          <label className="flex items-center gap-2 cursor-pointer select-none py-1">
            <Switch checked={shopOnly} onCheckedChange={setShopOnly} />
            <span className="text-sm text-slate-600 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-amber-500" />
              Shop Only (hide from client)
            </span>
          </label>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => { setPendingFiles([]); setLabel(""); }}>Cancel</Button>
            <Button className="bg-amber-600 hover:bg-amber-700" onClick={handleConfirmUpload} disabled={createMutation.isPending}>
              {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {lightbox && (
        <LightboxModal
          file={lightbox}
          room={project.rooms?.find(r => (r.room_name || "").toLowerCase() === roomName?.toLowerCase())}
          roomName={roomName}
          projectFiles={project.files || []}
          onClose={() => setLightbox(null)}
          onAnnotate={() => { setAnnotatingFile(lightbox); setLightbox(null); }}
        />
      )}
      {pdfViewer && <PdfModal file={pdfViewer} onClose={() => setPdfViewer(null)} />}

      {annotatingFile && (
        <ImageAnnotator
          open
          onOpenChange={(next) => { if (!next) setAnnotatingFile(null); }}
          title={`${roomName} — ${annotatingFile.label || annotatingFile.file_name || "Annotate"}`}
          imageUrl={annotatingFile.original_file_url || annotatingFile.file_url}
          annotations={(() => { try { return JSON.parse(annotatingFile.annotations || "[]"); } catch { return []; } })()}
          onSave={handleSaveAnnotations}
        />
      )}
    </div>
  );
}