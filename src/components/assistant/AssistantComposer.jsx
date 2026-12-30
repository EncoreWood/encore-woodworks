import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowUp, Loader2, Mic, Paperclip, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import useVoiceInput from "@/hooks/useVoiceInput";

export default function AssistantComposer({ onSend, disabled }) {
  const [text, setText] = useState("");
  // Files waiting to go out with the next message.
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef(null);
  // Text already in the box when dictation started; speech replaces what follows it.
  const baseRef = useRef("");

  const voice = useVoiceInput({
    onTranscript: (said) => {
      const base = baseRef.current;
      setText(base ? `${base}${said ? " " : ""}${said}` : said);
    },
  });

  const toggleVoice = () => {
    if (voice.listening) {
      voice.stop();
      return;
    }
    baseRef.current = text.trim();
    voice.start();
  };

  const attachFiles = async (event) => {
    const chosen = Array.from(event.target.files || []);
    event.target.value = "";
    if (!chosen.length) return;
    setUploadError("");
    setUploading(true);
    try {
      for (const file of chosen) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        if (!file_url) throw new Error("upload failed");
        setAttachments((prev) => [...prev, { name: file.name, url: file_url }]);
      }
    } catch {
      setUploadError("That file didn't upload. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const removeAttachment = (url) => {
    setAttachments((prev) => prev.filter((file) => file.url !== url));
  };

  const submit = () => {
    const value = text.trim();
    if (disabled || uploading) return;
    if (!value && !attachments.length) return;
    if (voice.listening) voice.stop();
    const files = attachments;
    setText("");
    setAttachments([]);
    onSend(value || "Please read the attached file.", files);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="border-t border-slate-200 bg-white px-3 pb-3 pt-2.5">
      {(attachments.length > 0 || uploadError) && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {attachments.map((file) => (
            <span
              key={file.url}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-2 pr-1 text-[11px] font-medium text-slate-600"
            >
              <Paperclip className="h-3 w-3 flex-shrink-0 text-slate-400" />
              <span className="max-w-[180px] truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => removeAttachment(file.url)}
                aria-label={`Remove ${file.name}`}
                className="flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {uploading && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500">
              <Loader2 className="h-3 w-3 animate-spin" />
              Uploading…
            </span>
          )}
          {uploadError && <span className="text-[11px] text-red-600">{uploadError}</span>}
        </div>
      )}
      <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm focus-within:border-amber-400">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder={
            voice.listening
              ? "Listening… speak now"
              : "Ask about projects, production, schedules, bids, inventory…"
          }
          className="max-h-32 min-h-[36px] resize-none border-0 bg-transparent px-2 py-1.5 text-base shadow-none focus-visible:ring-0 md:text-sm"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,image/*"
          multiple
          className="hidden"
          onChange={attachFiles}
        />
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex-shrink-0">
                <Button
                  type="button"
                  size="icon"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || disabled}
                  aria-label="Attach a PDF or photo"
                  className="h-8 w-8 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="top">Attach a PDF or photo</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex-shrink-0">
                <Button
                  type="button"
                  size="icon"
                  onClick={toggleVoice}
                  disabled={!voice.supported || disabled}
                  aria-label={voice.listening ? "Stop voice input" : "Start voice input"}
                  aria-pressed={voice.listening}
                  className={cn(
                    "h-8 w-8 rounded-lg",
                    voice.listening
                      ? "animate-pulse bg-red-600 text-white hover:bg-red-700"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  <Mic className="h-4 w-4" />
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="top">
              {!voice.supported
                ? "Voice input isn't supported in this browser"
                : voice.listening
                  ? "Stop listening"
                  : "Speak your question"}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <Button
          type="button"
          size="icon"
          onClick={submit}
          disabled={disabled || uploading || (!text.trim() && !attachments.length)}
          aria-label="Send"
          className="h-8 w-8 flex-shrink-0 rounded-lg bg-amber-600 text-white hover:bg-amber-700"
        >
          {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}