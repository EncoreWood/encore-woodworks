import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  ASSISTANT_AVATAR_EVENT,
  readCachedAssistant,
  resolveAvatar,
  resolveName,
} from "@/lib/assistantAvatar";

// The signed-in user's own assistant look. Pass the user you already loaded, or
// leave it out and the hook reads it. Only this user's save changes it.
export default function useAssistantAvatar(user) {
  const cached = readCachedAssistant();
  const [profile, setProfile] = useState({
    avatar: cached.avatar || "",
    name: cached.name || "",
  });

  useEffect(() => {
    let cancelled = false;
    const apply = (next) => {
      if (!cancelled) setProfile(next);
    };

    if (user?.email) {
      apply({ avatar: user.ai_assistant_avatar || "", name: user.ai_assistant_name || "" });
    } else if (user === undefined) {
      base44.auth
        .me()
        .then((me) => apply({ avatar: me?.ai_assistant_avatar || "", name: me?.ai_assistant_name || "" }))
        .catch(() => {});
    }

    const onUpdate = (event) =>
      apply({ avatar: event.detail?.avatar || "", name: event.detail?.name || "" });
    window.addEventListener(ASSISTANT_AVATAR_EVENT, onUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener(ASSISTANT_AVATAR_EVENT, onUpdate);
    };
  }, [user]);

  return {
    avatarUrl: resolveAvatar(profile.avatar),
    assistantName: resolveName(profile.name),
    avatarRaw: profile.avatar,
    nameRaw: profile.name,
  };
}