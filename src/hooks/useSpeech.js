import { useCallback, useEffect, useRef, useState } from "react";
import toSpeechText from "@/lib/speechText";

// Read-aloud through the browser's speech synthesis. One reply plays at a time:
// starting a new one cancels whatever is speaking, and leaving the page stops it.
export default function useSpeech() {
  const supported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function";
  const [speakingId, setSpeakingId] = useState(null);
  const utteranceRef = useRef(null);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setSpeakingId(null);
  }, [supported]);

  const speak = useCallback(
    (content, id = "reply") => {
      if (!supported) return;
      const text = toSpeechText(content);
      if (!text) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = navigator.language || "en-US";
      const clear = () => {
        if (utteranceRef.current === utterance) utteranceRef.current = null;
        setSpeakingId((current) => (current === id ? null : current));
      };
      utterance.onend = clear;
      utterance.onerror = clear;
      utteranceRef.current = utterance;
      setSpeakingId(id);
      window.speechSynthesis.speak(utterance);
    },
    [supported]
  );

  const toggle = useCallback(
    (content, id) => {
      if (speakingId === id) stop();
      else speak(content, id);
    },
    [speakingId, speak, stop]
  );

  useEffect(
    () => () => {
      if (supported) window.speechSynthesis.cancel();
    },
    [supported]
  );

  return { supported, speakingId, speak, stop, toggle };
}