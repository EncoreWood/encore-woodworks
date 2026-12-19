import { useCallback, useEffect, useRef, useState } from "react";

// Browser speech-to-text. Each update hands back everything heard so far, so the
// caller can replace the dictated portion of its text instead of appending twice.
export default function useVoiceInput({ onTranscript, onError }) {
  const Recognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
  const supported = Boolean(Recognition);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        /* already stopped */
      }
    }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";

    recognition.onresult = (event) => {
      let said = "";
      for (let i = 0; i < event.results.length; i += 1) {
        said += event.results[i][0].transcript;
      }
      onTranscript(said);
    };
    recognition.onerror = (event) => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      setListening(false);
      const reason = event?.error;
      if (reason && reason !== "aborted" && reason !== "no-speech") onError?.(reason);
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      setListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  }, [Recognition, onTranscript, onError]);

  const toggle = useCallback(() => {
    if (listening) stop();
    else start();
  }, [listening, start, stop]);

  // Never leave the microphone open after leaving the page.
  useEffect(
    () => () => {
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        try {
          recognition.abort();
        } catch {
          /* already closed */
        }
      }
    },
    []
  );

  return { supported, listening, start, stop, toggle };
}