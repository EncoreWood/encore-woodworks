import { FileIcon } from "lucide-react";

/**
 * A file that is staged in memory only. It is uploaded when the card is saved,
 * never when the form opens.
 */
export default function PendingFileChip({ name }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-2 text-[11px] text-amber-900">
      <FileIcon className="h-3.5 w-3.5 flex-shrink-0" />
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      <span className="flex-shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
        Staged
      </span>
    </div>
  );
}