import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, CheckCircle2, Loader2, RotateCw, X } from "lucide-react";
import { prepareUpload } from "@/lib/onsiteImage";
import {
  DONE,
  FAILED,
  PENDING,
  UPLOADING,
  canCloseQueue,
  fileKey,
  mergeQueue,
  pendingEntries,
  queueSummary,
  resetFailed,
  setCaption,
  updateEntry,
} from "@/lib/onsiteUploadQueue";

/**
 * Review and upload several onsite photos at once. Each file keeps its own
 * caption and its own outcome: a failed one can be retried on its own without
 * re-uploading the ones that already saved.
 *
 * The project and room are captured when the files were picked, so switching
 * rooms mid-upload can never put a photo in the wrong place.
 */
export default function OnsiteUploadQueueDialog({ files = [], room, onClose, onSaved }) {
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);
  const previewsRef = useRef([]);

  useEffect(() => {
    const created = (files || []).map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewsRef.current.push(previewUrl);
      return { key: fileKey(file), file, previewUrl, caption: "", status: PENDING, error: "", photoId: null };
    });
    if (created.length) setEntries((prev) => mergeQueue(prev, created));
  }, [files]);

  useEffect(() => () => previewsRef.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const summary = queueSummary(entries);
  const pending = pendingEntries(entries);

  const run = async (list) => {
    if (!list.length || !room?.projectId) return;
    setBusy(true);
    let index = 0;
    for (const entry of list) {
      index += 1;
      setEntries((queue) => updateEntry(queue, entry.key, { status: UPLOADING, error: "", progress: index }));
      try {
        // A retry reuses the reference already uploaded for this file, so it can
        // never upload twice or leave a duplicate room row.
        let fileUri = entry.fileUri;
        if (!fileUri) {
          // HEIC is converted locally to a JPEG first; everything else is uploaded as picked.
          const { file: uploadFile } = await prepareUpload(entry.file);
          const uploaded = await base44.integrations.Core.UploadPrivateFile({ file: uploadFile });
          fileUri = uploaded.file_uri;
          setEntries((queue) => updateEntry(queue, entry.key, { fileUri }));
        }
        const { data } = await base44.functions.invoke("roomOnsiteImages", {
          action: "create",
          project_id: room.projectId,
          room_name: room.roomName,
          file_uri: fileUri,
          file_name: entry.file.name,
          caption: (entry.caption || "").trim(),
        });
        if (data?.error) throw new Error(data.error);
        setEntries((queue) => updateEntry(queue, entry.key, { status: DONE, photoId: data?.photo?.id || null }));
        onSaved?.(room);
      } catch (err) {
        const message =
          err?.response?.data?.error ||
          err?.response?.data?.reason ||
          err?.message ||
          "Could not save this photo.";
        setEntries((queue) => updateEntry(queue, entry.key, { status: FAILED, error: message }));
      }
    }
    setBusy(false);
  };

  const retry = async () => {
    const retryable = entries.filter((e) => e.status === FAILED);
    if (!retryable.length) return;
    setEntries((queue) => resetFailed(queue));
    await run(retryable.map((e) => ({ ...e, status: PENDING, error: "" })));
  };

  const requestClose = () => {
    if (!canCloseQueue(entries)) return;
    onClose?.();
  };

  const progressLabel = busy
    ? `Uploading ${Math.min(summary.done + summary.uploading, summary.total)} of ${summary.total}…`
    : summary.done > 0
      ? `${summary.done} of ${summary.total} saved`
      : `${summary.total} ${summary.total === 1 ? "photo" : "photos"} ready`;

  return createPortal(
    <div className="fixed inset-0 z-[130] bg-slate-950/80 flex items-center justify-center p-3" onClick={requestClose}>
      <div
        className="w-full max-w-lg rounded-xl bg-white flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              {summary.total === 1 ? "Add onsite photo" : "Add onsite photos"}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {room?.roomName ? `${room.roomName} · ` : ""}{progressLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 disabled:opacity-40"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2">
          {entries.map((entry) => (
            <div key={entry.key} className="flex items-start gap-2 p-2 rounded-lg border border-slate-200">
              <img
                src={entry.previewUrl}
                alt={entry.file.name}
                className="w-14 h-14 rounded-md object-cover bg-slate-100 border border-slate-200 flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] text-slate-600 truncate" title={entry.file.name}>{entry.file.name}</p>
                <Input
                  value={entry.caption}
                  onChange={(e) => setEntries((queue) => setCaption(queue, entry.key, e.target.value))}
                  placeholder="Caption (optional)"
                  className="h-7 text-xs mt-1"
                  disabled={entry.status !== PENDING && entry.status !== FAILED}
                />
                {entry.status === FAILED && (
                  <p className="text-[11px] text-red-600 mt-1 flex items-start gap-1">
                    <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                    <span className="break-words">{entry.error}</span>
                  </p>
                )}
              </div>
              <div className="flex-shrink-0 w-5 flex justify-center pt-1">
                {entry.status === UPLOADING && <Loader2 className="w-4 h-4 animate-spin text-amber-600" />}
                {entry.status === DONE && <CheckCircle2 className="w-4 h-4 text-green-600" />}
                {entry.status === FAILED && <AlertTriangle className="w-4 h-4 text-red-500" />}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-slate-200">
          {summary.failed > 0 && (
            <Button size="sm" variant="outline" className="gap-1" onClick={retry} disabled={busy}>
              <RotateCw className="w-3 h-3" /> Retry failed ({summary.failed})
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={requestClose} disabled={busy}>
            {summary.done > 0 && summary.remaining === 0 ? "Done" : "Cancel"}
          </Button>
          {pending.length > 0 && (
            <Button
              size="sm"
              className="bg-amber-600 hover:bg-amber-700"
              onClick={() => run(pending)}
              disabled={busy}
            >
              {busy && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              {pending.length === 1 ? "Upload photo" : `Upload ${pending.length} photos`}
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}