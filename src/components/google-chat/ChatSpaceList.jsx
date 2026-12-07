import { Hash, Loader2, MessageSquare, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

const ICONS = { dm: MessageSquare, group: Users, space: Hash };

function metaLine(space) {
  if (space.type === "dm") return "Direct message";
  const kind = space.type === "group" ? "Group chat" : "Space";
  return space.memberCount ? `${kind} · ${space.memberCount} members` : kind;
}

export default function ChatSpaceList({ spaces, loading, selectedId, onSelect, hasMore, onLoadMore }) {
  return (
    <div className="flex flex-col min-h-0 h-full">
      <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Conversations</p>
        <span className="text-[11px] text-slate-400">{spaces.length}</span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {spaces.map((space) => {
          const Icon = ICONS[space.type] || Hash;
          const active = space.id === selectedId;
          return (
            <button
              key={space.id}
              type="button"
              onClick={() => onSelect(space)}
              className={`w-full text-left flex items-start gap-2.5 px-3 py-2.5 border-b border-slate-100 transition-colors ${
                active ? "bg-amber-50" : "hover:bg-slate-50"
              }`}
            >
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  active ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800 truncate">{space.label}</span>
                <span className="block text-[11px] text-slate-500 truncate">{metaLine(space)}</span>
              </span>
            </button>
          );
        })}

        {!loading && spaces.length === 0 && (
          <div className="px-4 py-10 text-center">
            <MessageSquare className="w-6 h-6 mx-auto text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">No conversations</p>
            <p className="mt-1 text-xs text-slate-500">
              This Google account is not in any space, DM or group chat that read-only access can see.
            </p>
          </div>
        )}

        {loading && (
          <div className="px-4 py-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading
          </div>
        )}

        {hasMore && !loading && (
          <div className="p-3">
            <Button variant="outline" size="sm" className="w-full" onClick={onLoadMore}>
              Load more conversations
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}