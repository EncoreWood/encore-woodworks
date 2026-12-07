import { ExternalLink, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GOOGLE_CHAT_URL } from "@/lib/googleChatPilot";
import { useGoogleChatSession } from "@/hooks/useGoogleChatSession";
import ConnectGate from "./ConnectGate";
import ChatSpaceList from "./ChatSpaceList";
import ChatMessagePane from "./ChatMessagePane";

export default function GoogleChatInbox({ status }) {
  const {
    state,
    connect,
    disconnect,
    selectSpace,
    clearSpace,
    loadMoreSpaces,
    loadMoreMessages,
    canConnect,
  } = useGoogleChatSession({
    clientId: status?.client_id || "",
    expectedEmail: status?.session_email || "",
  });

  const connected = state.status === "ready";
  const selected = state.spaces.find((space) => space.id === state.selectedSpaceId) || null;

  if (!connected) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto">
        <ConnectGate
          state={state}
          canConnect={canConnect()}
          onConnect={connect}
          expectedEmail={status?.session_email}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex items-center gap-2 px-3 sm:px-4 py-2 border-b border-slate-200 bg-slate-50">
        <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
        <p className="text-xs text-slate-600 truncate flex-1 min-w-0">
          Read-only · <span className="font-semibold">{state.email}</span>
        </p>
        <a
          href={GOOGLE_CHAT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700"
          title="Sending stays in Google Chat"
        >
          Google Chat <ExternalLink className="w-3 h-3" />
        </a>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={disconnect}
          className="gap-1.5 text-slate-600 flex-shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" /> Disconnect
        </Button>
      </div>

      <div className="flex-1 min-h-0 flex">
        <aside
          className={`${selected ? "hidden md:flex" : "flex"} w-full md:w-72 lg:w-80 flex-col min-h-0 border-r border-slate-200`}
        >
          <ChatSpaceList
            spaces={state.spaces}
            loading={state.spacesLoading}
            selectedId={state.selectedSpaceId}
            onSelect={selectSpace}
            hasMore={Boolean(state.nextSpacesToken)}
            onLoadMore={loadMoreSpaces}
          />
        </aside>
        <section className={`${selected ? "flex" : "hidden md:flex"} flex-1 flex-col min-h-0`}>
          <ChatMessagePane
            space={selected}
            messages={state.messages}
            loading={state.messagesLoading}
            hasMore={Boolean(state.nextMessagesToken)}
            onLoadMore={loadMoreMessages}
            onBack={clearSpace}
          />
        </section>
      </div>
    </div>
  );
}