import { ChevronLeft, Loader2, Lock, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shopStamp } from "@/lib/shopTime";

export default function ChatMessagePane({
  space,
  messages,
  loading,
  hasMore,
  onLoadMore,
  onBack,
}) {
  if (!space) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
        <MessageSquare className="w-7 h-7 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-700">Select a conversation</p>
        <p className="mt-1 text-xs text-slate-500">
          Choose a space, group chat or DM on the left to read its messages here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-0 h-full">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 bg-white">
        <button
          type="button"
          onClick={onBack}
          className="md:hidden inline-flex items-center text-xs font-semibold text-slate-600 min-h-[36px] pr-1"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-800 truncate">{space.label}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {space.memberCount ? `${space.memberCount} members` : "Conversation"} · read-only
          </p>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-500 border border-slate-200 rounded-full px-2 py-0.5">
          <Lock className="w-3 h-3" /> No sending
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3">
        {messages.map((message) => (
          <article key={message.id} className="py-2 border-b border-slate-100 last:border-b-0">
            <div className="flex items-baseline gap-2">
              <p className="text-xs font-bold text-slate-800 truncate">{message.author}</p>
              <p className="text-[11px] text-slate-400 flex-shrink-0">{shopStamp(message.time)}</p>
            </div>
            <p className="mt-0.5 text-sm text-slate-700 whitespace-pre-wrap break-words">{message.text}</p>
          </article>
        ))}

        {!loading && messages.length === 0 && (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-slate-700">No messages here</p>
            <p className="mt-1 text-xs text-slate-500">
              This conversation has no messages visible to this read-only access.
            </p>
          </div>
        )}

        {loading && (
          <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading messages
          </div>
        )}

        {hasMore && !loading && (
          <div className="pt-3">
            <Button variant="outline" size="sm" className="w-full" onClick={onLoadMore}>
              Load more messages
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}