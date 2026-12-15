import { Paperclip } from "lucide-react";
import { useFilePreview } from "@/components/files/FilePreviewProvider";

/**
 * The files attached to the cards hanging on one onsite photo, listed in the
 * notes and tasks pane so they can be opened without leaving the photo. Read
 * only: the files live on the cards themselves, and tapping one opens the app's
 * usual file preview.
 */
export default function OnsitePhotoAttachmentsSection({ attachments = [] }) {
  const { openFilePreview } = useFilePreview();
  if (attachments.length === 0) return null;

  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Attachments <span className="text-slate-400">({attachments.length})</span>
        </h3>
      </div>
      <ul className="mt-1 space-y-1.5">
        {attachments.map((file) => (
          <li key={file.url}>
            <button
              type="button"
              onClick={() => openFilePreview({ url: file.url, name: file.name })}
              className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left hover:bg-slate-50"
            >
              <Paperclip className="w-4 h-4 flex-shrink-0 text-amber-600" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-slate-800">{file.name}</span>
                {file.card_title && (
                  <span className="block truncate text-[10px] text-slate-400">{file.card_title}</span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}