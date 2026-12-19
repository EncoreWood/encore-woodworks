import ReactMarkdown from "react-markdown";
import { Bot, Wrench, Loader2, CheckCircle2, AlertTriangle, Volume2, Square, Paperclip } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFilePreview } from "@/components/files/FilePreviewProvider";
import { messageFiles } from "@/lib/assistantAttachments";

const isFailed = (toolCall) => {
  const status = toolCall?.status || "";
  if (["failed", "error"].includes(status)) return true;
  if (typeof toolCall?.results === "string" && /error|failed/i.test(toolCall.results)) return true;
  return false;
};

function ToolChip({ toolCall }) {
  const failed = isFailed(toolCall);
  const running = !failed && ["pending", "running", "in_progress"].includes(toolCall?.status);
  const label = toolCall?.display_projection?.label || (toolCall?.name || "tool").replace(/_/g, " ");

  return (
    <div
      className={cn(
        "mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
        failed
          ? "border-red-200 bg-red-50 text-red-600"
          : "border-slate-200 bg-slate-50 text-slate-500"
      )}
    >
      {running ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : failed ? (
        <AlertTriangle className="h-3 w-3" />
      ) : (
        <CheckCircle2 className="h-3 w-3" />
      )}
      <span className="capitalize">{label}</span>
      <Wrench className="h-3 w-3 opacity-40" />
    </div>
  );
}

export default function AssistantMessageBubble({
  message,
  canSpeak = false,
  speaking = false,
  onToggleSpeak,
}) {
  const isUser = message.role === "user";
  const { openFilePreview } = useFilePreview();

  if (isUser) {
    const { text, files } = messageFiles(message);
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 px-3.5 py-2.5 text-sm text-white shadow-sm">
          {text && <p className="whitespace-pre-wrap break-words">{text}</p>}
          {files.length > 0 && (
            <div className={cn("flex flex-wrap gap-1.5", text && "mt-2")}>
              {files.map((file) => (
                <button
                  key={file.url}
                  type="button"
                  onClick={() => openFilePreview(file)}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/15 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-white/25"
                >
                  <Paperclip className="h-3 w-3 flex-shrink-0" />
                  <span className="max-w-[160px] truncate">{file.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2.5">
      <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <Bot className="h-4 w-4" />
      </div>
      <div className="min-w-0 max-w-[92%] rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
        {message.content ? (
          <div className="max-w-none break-words text-sm leading-relaxed text-slate-800 [&_a]:text-amber-700 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-slate-200 [&_blockquote]:pl-3 [&_blockquote]:text-slate-500 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[12px] [&_h1]:mb-1.5 [&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-bold [&_h2]:mb-1.5 [&_h2]:mt-3 [&_h2]:text-sm [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:mt-2.5 [&_h3]:text-sm [&_h3]:font-semibold [&_li]:my-0.5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-2.5 [&_pre]:text-xs [&_pre]:text-slate-100 [&_strong]:font-semibold [&_table]:my-2 [&_table]:w-full [&_table]:text-xs [&_td]:border-b [&_td]:border-slate-100 [&_td]:py-1 [&_td]:pr-2 [&_th]:border-b [&_th]:border-slate-200 [&_th]:py-1 [&_th]:pr-2 [&_th]:text-left [&_th]:font-semibold [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5">
            <ReactMarkdown>{message.content}</ReactMarkdown>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 py-1 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Looking it up…
          </div>
        )}
        {message.tool_calls?.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {message.tool_calls.map((toolCall, idx) => (
              <ToolChip key={idx} toolCall={toolCall} />
            ))}
          </div>
        )}
        {canSpeak && message.content && (
          <button
            type="button"
            onClick={() => onToggleSpeak?.()}
            aria-label={speaking ? "Stop reading this reply" : "Read this reply aloud"}
            className={cn(
              "mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium transition-colors",
              speaking
                ? "border-amber-300 bg-amber-50 text-amber-700"
                : "border-slate-200 bg-white text-slate-500 hover:border-amber-300 hover:text-amber-700"
            )}
          >
            {speaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            <span>{speaking ? "Stop" : "Listen"}</span>
          </button>
        )}
      </div>
    </div>
  );
}