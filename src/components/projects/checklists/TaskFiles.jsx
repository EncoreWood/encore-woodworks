import { useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { FileText, Loader2, Paperclip, X } from "lucide-react";

/** True when the stored value is already a link rather than a private file uri. */
const isLink = (value) => /^https?:\/\//i.test(value || "");

/**
 * Attach files to a file task. Uploads are public so the same file can also be
 * listed in the project's files, and opened directly from there.
 */
export default function TaskFiles({ files = [], onChange }) {
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState(null);
  const inputRef = useRef(null);

  const handleFiles = async (fileList) => {
    const list = Array.from(fileList || []);
    if (list.length === 0) return;
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of list) {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
        uploaded.push({ name: file.name, uri: file_url });
      }
      onChange([...files, ...uploaded]);
    } finally {
      setUploading(false);
    }
  };

  const openFile = async (file) => {
    if (isLink(file.uri)) {
      window.open(file.uri, "_blank", "noopener");
      return;
    }
    setOpening(file.uri);
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({
        file_uri: file.uri,
      });
      window.open(signed_url, "_blank", "noopener");
    } finally {
      setOpening(null);
    }
  };

  return (
    <div className="space-y-1.5">
      {files.map((file) => (
        <div key={file.uri} className="flex items-center gap-1.5 text-xs">
          <FileText className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          <button
            type="button"
            onClick={() => openFile(file)}
            className="text-amber-700 hover:underline truncate max-w-[180px]"
          >
            {file.name}
          </button>
          {opening === file.uri && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
          <button
            type="button"
            onClick={() => onChange(files.filter((f) => f.uri !== file.uri))}
            className="text-slate-400 hover:text-red-600 flex-shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}

      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-amber-700 disabled:opacity-60"
      >
        {uploading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Paperclip className="w-3.5 h-3.5" />
        )}
        {uploading ? "Uploading…" : "Attach file"}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        disabled={uploading}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}