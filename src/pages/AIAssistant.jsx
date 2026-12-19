import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Bot, Menu, Plus, ShieldCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import AssistantConversationList from "@/components/assistant/AssistantConversationList";
import AssistantMessageBubble from "@/components/assistant/AssistantMessageBubble";
import AssistantStarterPrompts from "@/components/assistant/AssistantStarterPrompts";
import AssistantComposer from "@/components/assistant/AssistantComposer";

const AGENT_NAME = "craft_pro_assistant";

export default function AIAssistant() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [chatsOpen, setChatsOpen] = useState(false);
  const scrollRef = useRef(null);

  const loadConversations = async () => {
    const list = await base44.agents.listConversations({ agent_name: AGENT_NAME });
    const items = Array.isArray(list) ? list : list?.items || [];
    const sorted = [...items].sort(
      (a, b) =>
        new Date(b.updated_date || b.created_date || 0) -
        new Date(a.updated_date || a.created_date || 0)
    );
    setConversations(sorted);
    return sorted;
  };

  useEffect(() => {
    let cancelled = false;
    loadConversations()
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
  }, []);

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

  const send = async (text) => {
    setError("");
    setSending(true);
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    try {
      let conversation;
      if (activeId) {
        conversation = await base44.agents.getConversation(activeId);
      } else {
        conversation = await base44.agents.createConversation({
          agent_name: AGENT_NAME,
          metadata: { name: text.slice(0, 60) },
        });
        setActiveId(conversation.id);
      }
      await base44.agents.addMessage(conversation, { role: "user", content: text });
      await loadConversations();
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
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold leading-tight text-slate-900 md:text-base">
              Craft Pro Assistant
            </h1>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block">
              Projects, production, schedules, bids and inventory
            </p>
          </div>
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
              messages.map((message, idx) => (
                <AssistantMessageBubble key={idx} message={message} />
              ))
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