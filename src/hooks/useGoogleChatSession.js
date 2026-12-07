import { useEffect, useRef, useState } from "react";
import { INITIAL_CHAT_STATE, createGoogleChatSession } from "@/lib/googleChatSession";
import { requestGoogleToken, revokeGoogleToken } from "@/lib/gisTokenClient";

// Owns one session per (client id, expected email). The session keeps the Google
// token in memory and is destroyed on unmount, so nothing survives the page.
export function useGoogleChatSession({ clientId, expectedEmail }) {
  const [state, setState] = useState(INITIAL_CHAT_STATE);
  const sessionRef = useRef(null);

  useEffect(() => {
    const session = createGoogleChatSession({
      clientId: clientId || "",
      expectedEmail: expectedEmail || "",
      requestToken: requestGoogleToken,
      revokeToken: revokeGoogleToken,
      onState: setState,
    });
    sessionRef.current = session;
    setState(INITIAL_CHAT_STATE);
    return () => {
      session.destroy();
      sessionRef.current = null;
    };
  }, [clientId, expectedEmail]);

  return {
    state,
    connect: () => sessionRef.current?.connect(),
    disconnect: () => sessionRef.current?.disconnect(),
    selectSpace: (space) => sessionRef.current?.selectSpace(space),
    clearSpace: () => sessionRef.current?.clearSpace(),
    loadMoreSpaces: () => sessionRef.current?.loadMoreSpaces(),
    loadMoreMessages: () => sessionRef.current?.loadMoreMessages(),
    canConnect: () => Boolean(sessionRef.current?.canConnect()),
  };
}