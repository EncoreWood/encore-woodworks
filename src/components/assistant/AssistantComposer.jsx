import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowUp, Loader2, Mic } from "lucide-react";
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

  const submit = () => {
    const value = text.trim();
    if (!value || disabled) return;
    if (voice.listening) voice.stop();
    setText("");
    onSend(value);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="border-t border-slate-200 bg-white px-3 pb-3 pt-2.5">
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
          className="max-h-32 min-h-[36px] resize-none border-0 bg-transparent px-2 py-1.5 text-sm shadow-none focus-visible:ring-0"
        />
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
          disabled={disabled || !text.trim()}
          aria-label="Send"
          className="h-8 w-8 flex-shrink-0 rounded-lg bg-amber-600 text-white hover:bg-amber-700"
        >
          {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}