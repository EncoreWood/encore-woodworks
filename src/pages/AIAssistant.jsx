import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Bot, Menu, Plus, ShieldCheck, KeyRound, Loader2, Volume2, VolumeX, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import useSpeech from "@/hooks/useSpeech";
import useAssistantAvatar from "@/hooks/useAssistantAvatar";
import AssistantAvatar from "@/components/assistant/AssistantAvatar";
import AssistantCustomizeDialog from "@/components/assistant/AssistantCustomizeDialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import AssistantConversationList from "@/components/assistant/AssistantConversationList";
import AssistantMessageBubble from "@/components/assistant/AssistantMessageBubble";
import AssistantStarterPrompts from "@/components/assistant/AssistantStarterPrompts";
import AssistantComposer from "@/components/assistant/AssistantComposer";
import { withAttachmentInfo } from "@/lib/assistantAttachments";

const STAFF_AGENT = "craft_pro_assistant";
const OWNER_AGENT = "craft_pro_owner_assistant";
const OWNER_EMAIL = "ben@encorewood.com";
const OWNER_NAME = "Ben Ivie";

export default function AIAssistant() {
  // Which agent this person talks to — decided once from their account.
  const [agentName, setAgentName] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const [user, setUser] = useState(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [chatsOpen, setChatsOpen] = useState(false);
  // Read-aloud is off by default so nothing speaks unexpectedly.
  const [autoRead, setAutoRead] = useState(false);
  const {
    supported: speechSupported,
    speakingId,
    speak,
    stop: stopSpeech,
    toggle: toggleSpeech,
  } = useSpeech();
  const { avatarUrl, assistantName, avatarRaw, nameRaw } = useAssistantAvatar(user);
  const spokenKeyRef = useRef(null);
  const spokenConversationRef = useRef(null);
  const scrollRef = useRef(null);

  const messageKey = (message, idx) => message.id || `msg-${idx}`;

  const loadConversations = async (agent) => {
    const list = await base44.agents.listConversations({ agent_name: agent });
    const items = Array.isArray(list) ? list : list?.items || [];
    const sorted = [...items].sort(
      (a, b) =>
        new Date(b.updated_date || b.created_date || 0) -
        new Date(a.updated_date || a.created_date || 0)
    );
    setConversations(sorted);
    return sorted;
  };

  // Pick the agent from the signed-in account. Everyone but the owner is pinned
  // to the staff agent, with no way to reach the owner one.
  useEffect(() => {
    let cancelled = false;
    base44.auth
      .me()
      .then((user) => {
        if (cancelled) return;
        setUser(user || null);
        const email = (user?.email || "").toLowerCase();
        const name = (user?.full_name || "").trim().toLowerCase();
        const owner =
          email === OWNER_EMAIL ||
          (name === OWNER_NAME.toLowerCase() && user?.role === "admin");
        setIsOwner(owner);
        setAgentName(owner ? OWNER_AGENT : STAFF_AGENT);
      })
      .catch(() => {
        if (!cancelled) setAgentName(STAFF_AGENT);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Conversations belong to one agent — reload them whenever that changes.
  useEffect(() => {
    if (!agentName) return;
    let cancelled = false;
    setLoadingList(true);
    loadConversations(agentName)
      .then((items) => {
        if (cancelled) return;
        if (items.length > 0) setActiveId(items[0].id);
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [agentName]);

  // Load history when a conversation is picked
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    base44.agents.getConversation(activeId).then((conversation) => {
      if (!cancelled) setMessages(conversation?.messages || []);
    });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  // Stream tokens as the assistant answers
  useEffect(() => {
    if (!activeId) return;
    const unsubscribe = base44.agents.subscribeToConversation(activeId, (data) => {
      if (data?.messages) setMessages(data.messages);
    });
    return () => unsubscribe();
  }, [activeId]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages]);

  // Auto-read: speak a reply once it has stopped streaming.
  useEffect(() => {
    // Opening another conversation shouldn't read its old reply aloud.
    if (spokenConversationRef.current !== activeId) {
      spokenConversationRef.current = activeId;
      return;
    }
    if (!autoRead || !speechSupported) return;
    let latest = null;
    messages.forEach((message, idx) => {
      if (message.role === "assistant" && message.content) latest = { message, idx };
    });
    if (!latest) return;
    const key = latest.message.id || `msg-${latest.idx}`;
    if (key === spokenKeyRef.current) return;
    const timer = setTimeout(() => {
      spokenKeyRef.current = key;
      speak(latest.message.content, key);
    }, 1200);
    return () => clearTimeout(timer);
  }, [messages, autoRead, speechSupported, speak, activeId]);

  const startNewChat = () => {
    setActiveId(null);
    setMessages([]);
    setError("");
    setChatsOpen(false);
  };

  const selectConversation = (id) => {
    setActiveId(id);
    setError("");
    setChatsOpen(false);
  };

  const send = async (text, files = []) => {
    if (!agentName) return;
    const attachments = (Array.isArray(files) ? files : []).filter((file) => file?.url);
    const fileUrls = attachments.map((file) => file.url);
    setError("");
    setSending(true);
    setMessages((prev) => [...prev, { role: "user", content: text, file_urls: fileUrls }]);
    try {
      let conversation;
      if (activeId) {
        conversation = await base44.agents.getConversation(activeId);
      } else {
        conversation = await base44.agents.createConversation({
          agent_name: agentName,
          metadata: { name: text.slice(0, 60) },
        });
        setActiveId(conversation.id);
      }
      // The file's name and URL ride along in the text so the assistant can pass
      // the URL to readPdfForAssistant; the chat itself shows a chip.
      await base44.agents.addMessage(conversation, {
        role: "user",
        content: withAttachmentInfo(text, attachments),
        ...(fileUrls.length ? { file_urls: fileUrls } : {}),
      });
      await loadConversations(agentName);
    } catch (err) {
      setError("That message didn't send. Please try again.");
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  };

  const thinking = messages.length > 0 && messages[messages.length - 1]?.role === "user";
  const showStarters = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 bg-slate-50">
      {/* Desktop conversation rail */}
      <aside className="hidden w-64 flex-shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="border-b border-slate-200 px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Conversations</p>
        </div>
        <div className="min-h-0 flex-1">
          <AssistantConversationList
            conversations={conversations}
            activeId={activeId}
            loading={loadingList}
            onSelect={selectConversation}
            onNew={startNewChat}
          />
        </div>
      </aside>

      {/* Conversation pane */}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5 md:px-5 md:py-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setChatsOpen(true)}
            aria-label="Conversations"
            className="h-8 w-8 flex-shrink-0 md:hidden"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            aria-label={`Customize ${assistantName}`}
            title={`Customize ${assistantName}`}
            className="flex-shrink-0 rounded-full transition-transform hover:scale-105 active:scale-95"
          >
            <AssistantAvatar src={avatarUrl} size={32} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold leading-tight text-slate-900 md:text-base">
              {assistantName}
            </h1>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block">
              Projects, production, schedules, bids and inventory
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCustomizeOpen(true)}
            className="h-8 flex-shrink-0 gap-1 px-2 text-[11px] font-semibold text-slate-500 hover:text-amber-700"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Customize</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (autoRead) {
                stopSpeech();
                setAutoRead(false);
                return;
              }
              // Only replies that arrive from now on are read aloud.
              let latestKey = null;
              messages.forEach((message, idx) => {
                if (message.role === "assistant" && message.content) {
                  latestKey = messageKey(message, idx);
                }
              });
              spokenKeyRef.current = latestKey;
              setAutoRead(true);
            }}
            disabled={!speechSupported}
            aria-pressed={autoRead}
            title={
              speechSupported
                ? autoRead
                  ? "Turn auto-read off"
                  : "Read new replies aloud"
                : "Read-aloud isn't supported in this browser"
            }
            className={cn(
              "h-8 flex-shrink-0 gap-1.5 px-2 text-[11px] font-semibold",
              autoRead
                ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
                : "text-slate-600"
            )}
          >
            {autoRead ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Auto-read</span>
          </Button>
          {isOwner && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
              <KeyRound className="h-3 w-3" />
              Full Access
            </span>
          )}
          <span className="hidden items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:inline-flex">
            <ShieldCheck className="h-3 w-3" />
            Read-only
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={startNewChat}
            aria-label="New chat"
            className="h-8 w-8 flex-shrink-0 md:hidden"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6 md:py-6">
          <div className="mx-auto flex max-w-3xl flex-col gap-3">
            {showStarters ? (
              <div className="pt-4 md:pt-10">
                <div className="mb-5 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 text-white shadow-md">
                    <Bot className="h-6 w-6" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 md:text-lg">
                    What do you need to know?
                  </h2>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 md:text-sm">
                    Ask about a job, a stage, a schedule or what's on the pickup list. Answers come
                    straight from Craft Pro's records.
                  </p>
                </div>
                <AssistantStarterPrompts onPick={send} />
              </div>
            ) : (
              messages
                .filter((message, idx) =>
                  // The agent streams one placeholder per lookup round; only the
                  // newest one is worth a bubble.
                  message.content?.trim() || idx === messages.length - 1
                )
                .map((message) => {
                  const idx = messages.indexOf(message);
                  return (
                    <AssistantMessageBubble
                      key={idx}
                      message={message}
                      canSpeak={speechSupported}
                      speaking={speakingId === messageKey(message, idx)}
                      onToggleSpeak={() => toggleSpeech(message.content, messageKey(message, idx))}
                    />
                  );
                })
            )}

            {thinking && (
              <div className="flex items-center gap-2 pl-9 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking the records…
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                {error}
              </p>
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl">
          <AssistantComposer onSend={send} disabled={sending || thinking} />
          <p className="flex items-center justify-center gap-1 pb-2 text-[10px] text-slate-400">
            <ShieldCheck className="h-3 w-3" />
            Read-only assistant — it can look things up, not change them.
          </p>
        </div>
      </section>

      <AssistantCustomizeDialog
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        avatarUrl={avatarRaw}
        assistantName={nameRaw}
      />

      {/* Phone conversation switcher */}
      <Sheet open={chatsOpen} onOpenChange={setChatsOpen}>
        <SheetContent side="left" className="w-[80vw] max-w-xs p-0">
          <SheetHeader className="border-b border-slate-200 px-4 py-3">
            <SheetTitle className="text-sm">Conversations</SheetTitle>
          </SheetHeader>
          <div className="h-[calc(100%-57px)]">
            <AssistantConversationList
              conversations={conversations}
              activeId={activeId}
              loading={loadingList}
              onSelect={selectConversation}
              onNew={startNewChat}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}