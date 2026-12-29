import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Paperclip, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useFilePreview } from "@/components/files/FilePreviewProvider";
import { sameRoomName } from "./useRoomPanelData";

const IMAGE_EXT = /^(png|jpe?g|gif|webp|bmp|heic|svg)$/;

/**
 * The room's files and images — its RoomFile records plus the files the project
 * keeps under this room's name. Attaching stores a RoomFile exactly the way the
 * room's own image upload does. Everything opens in the in-app preview, which
 * renders above the full-screen viewer.
 */
export default function RoomAttachmentsSection({ projectId, projectName, roomName, roomFiles, project }) {
  const { openFilePreview } = useFilePreview();
  const qc = useQueryClient();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const projectFiles = (project?.files || []).filter((f) => sameRoomName(f.room_name, roomName));
  const images = (roomFiles || []).filter((f) => f.file_type === "image");
  const others = [
    ...(roomFiles || []).filter((f) => f.file_type !== "image").map((f) => ({ name: f.label || f.file_name, url: f.file_url })),
    ...projectFiles.map((f) => ({ name: f.name, url: f.url })),
  ];

  const upload = async (event) => {
    const picked = Array.from(event.target.files || []);
    event.target.value = "";
    if (!picked.length) return;
    setBusy(true);
    setError("");
    try {
      for (const file of picked) {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
        const ext = file.name.toLowerCase().split(".").pop();
        await base44.entities.RoomFile.create({
          project_id: projectId,
          project_name: projectName || "",
          room_name: roomName,
          file_url,
          file_name: file.name,
          file_type: ext === "pdf" ? "pdf" : IMAGE_EXT.test(ext) ? "image" : "other",
        });
      }
      await qc.invalidateQueries({ queryKey: ["roomFiles", projectId, roomName] });
    } catch (err) {
      console.error("Room file upload failed:", err);
      setError("Could not attach those files.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
          {busy ? "Attaching" : "Attach"}
        </button>
        <input ref={inputRef} type="file" multiple accept="image/*,application/pdf" onChange={upload} className="hidden" />
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5">
          {images.map((file) => (
            <button key={file.id} type="button" onClick={() => openFilePreview({ url: file.file_url, name: file.label || file.file_name })}>
              <img
                src={file.file_url}
                alt={file.label || file.file_name}
                className="h-16 w-full rounded-md border border-slate-200 object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {others.length === 0 && images.length === 0 && (
        <p className="text-[11px] text-slate-400">No files attached to this room.</p>
      )}

      {others.length > 0 && (
        <ul className="space-y-1">
          {others.map((file, index) => (
            <li key={`${file.url}-${index}`}>
              <button
                type="button"
                onClick={() => openFilePreview({ url: file.url, name: file.name })}
                className="flex w-full items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1.5 text-left text-[11px] text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-3 w-3 flex-shrink-0 text-red-500" />
                <span className="truncate">{file.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="flex items-center gap-1 text-[11px] text-red-600">
          <Paperclip className="h-3 w-3" /> {error}
        </p>
      )}
    </div>
  );
}