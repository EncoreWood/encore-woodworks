import { useState } from "react";
import { Camera, ImagePlus, Trash2, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { SignedImage } from "@/components/production/SignedFileViews";
import { useFilePreview } from "@/components/files/FilePreviewProvider";

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Photos taken or uploaded for one saved room scan. Files go to private storage
 * and only their reference is kept on the scan, so they stay staff-only.
 */
export default function ScanPhotosSection({ photos = [], onChange, me, disabled = false }) {
  const { toast } = useToast();
  const { openFilePreview } = useFilePreview();
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState(null);

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;
    setBusy(true);
    try {
      const added = [];
      for (const file of files) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
        added.push({
          id: newId(),
          uri: file_uri,
          name: file.name,
          uploaded_by: me?.full_name || me?.email || "",
          uploaded_at: new Date().toISOString(),
        });
      }
      await onChange([...photos, ...added]);
    } catch (error) {
      toast({ title: "Could not upload the photo", description: error.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async (id) => {
    setConfirmId(null);
    await onChange(photos.filter((photo) => photo.id !== id));
  };

  return (
    <div className="border-b border-slate-200 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Photos{photos.length > 0 ? <span className="ml-1 text-slate-400">({photos.length})</span> : null}
        </p>
        {!disabled && (
          <div className="flex items-center gap-1">
            <label
              className={`flex items-center gap-1 h-7 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 ${
                busy ? "opacity-50 pointer-events-none" : "cursor-pointer"
              }`}
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
              Take Photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
            <label
              className={`flex items-center gap-1 h-7 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 ${
                busy ? "opacity-50 pointer-events-none" : "cursor-pointer"
              }`}
            >
              <ImagePlus className="w-3 h-3" />
              Upload
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
        )}
      </div>

      {photos.length === 0 ? (
        <p className="mt-1 text-[11px] text-slate-400">No photos on this scan yet.</p>
      ) : (
        <div className="mt-1.5 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-4 gap-1">
          {photos.map((photo) => (
            <div key={photo.id} className="relative aspect-square rounded-md overflow-hidden border border-slate-200 bg-slate-100">
              <button
                type="button"
                onClick={() => openFilePreview({ url: photo.uri, name: photo.name || "Scan photo" })}
                className="block w-full h-full"
                title={photo.name || "Open photo"}
              >
                <SignedImage fileUri={photo.uri} alt={photo.name || "Scan photo"} className="w-full h-full object-cover" />
              </button>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => setConfirmId(confirmId === photo.id ? null : photo.id)}
                  className="absolute top-0.5 right-0.5 flex items-center justify-center w-5 h-5 rounded bg-black/55 text-white hover:bg-black/75"
                  title="Delete photo"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
              {confirmId === photo.id && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-red-600/90 text-white text-[10px] font-bold px-1 text-center">
                  <span>Delete photo?</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => removePhoto(photo.id)}
                      className="h-5 px-1.5 rounded bg-white text-red-700 font-bold"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="h-5 px-1.5 rounded border border-white/70 text-white font-bold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}