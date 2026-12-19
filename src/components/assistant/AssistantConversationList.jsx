import { MessageSquare, Plus } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const relativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return formatDistanceToNow(date, { addSuffix: true });
};

export default function AssistantConversationList({
  conversations = [],
  activeId,
  loading,
  onSelect,
  onNew,
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <Button
          onClick={onNew}
          size="sm"
          className="w-full gap-1.5 bg-slate-900 text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          New chat
        </Button>
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {loading && <p className="px-3 py-6 text-xs text-slate-400">Loading chats…</p>}
        {!loading && conversations.length === 0 && (
          <p className="px-3 py-6 text-xs text-slate-400">
            No conversations yet. Start a new chat to ask your first question.
          </p>
        )}
        {conversations.map((conversation) => {
          const active = conversation.id === activeId;
          const title = conversation.metadata?.name || "Untitled chat";
          return (
            <button
              key={conversation.id}
              type="button"
              onClick={() => onSelect(conversation.id)}
              className={cn(
                "flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                active ? "bg-amber-50 text-slate-900" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              <MessageSquare
                className={cn(
                  "mt-0.5 h-3.5 w-3.5 flex-shrink-0",
                  active ? "text-amber-600" : "text-slate-400"
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">{title}</span>
                <span className="block text-[10px] text-slate-400">
                  {relativeTime(conversation.updated_date || conversation.created_date)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}