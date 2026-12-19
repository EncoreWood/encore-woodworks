export const DEFAULT_ASSISTANT_NAME = "Craft Pro Assistant";

// The built-in characters. The first one is the default for everyone.
export const ASSISTANT_PRESETS = [
  {
    id: "wood-block-buddy",
    label: "Wood Block Buddy",
    url: "https://base44.app/api/apps/6984bc8fae105e5a06a39d65/files/mp/public/6984bc8fae105e5a06a39d65/9ceba44331385831f41daae3f8d83117_wood-block-buddy.png",
  },
  {
    id: "shop-bot",
    label: "Shop Bot",
    url: "https://base44.app/api/apps/6984bc8fae105e5a06a39d65/files/mp/public/6984bc8fae105e5a06a39d65/3621ba945b2f29694fd6b4a164220622_shop-bot.png",
  },
  {
    id: "craft-owl",
    label: "Craft Owl",
    url: "https://base44.app/api/apps/6984bc8fae105e5a06a39d65/files/mp/public/6984bc8fae105e5a06a39d65/631bdb7679f508598c9b1004a86f1bf6_craft-owl.png",
  },
  {
    id: "shop-beaver",
    label: "Shop Beaver",
    url: "https://base44.app/api/apps/6984bc8fae105e5a06a39d65/files/mp/public/6984bc8fae105e5a06a39d65/7e98ff2bcf76fc557be39b28cc91d9d9_shop-beaver.png",
  },
  {
    id: "sparkle-orb",
    label: "Sparkle Orb",
    url: "https://base44.app/api/apps/6984bc8fae105e5a06a39d65/files/mp/public/6984bc8fae105e5a06a39d65/e68cfdb354a01352a846ef8078e1bbb4_sparkle-orb.png",
  },
  {
    id: "craftsman",
    label: "Craftsman",
    url: "https://base44.app/api/apps/6984bc8fae105e5a06a39d65/files/mp/public/6984bc8fae105e5a06a39d65/30694361653d63768fa6940be4fda95f_craftsman.png",
  },
];

export const DEFAULT_AVATAR = ASSISTANT_PRESETS[0].url;

export const ASSISTANT_AVATAR_EVENT = "encore:assistant-avatar";
const CACHE_KEY = "encoreAssistantAvatar";

export const resolveAvatar = (url) => url || DEFAULT_AVATAR;
export const resolveName = (name) => (name || "").trim() || DEFAULT_ASSISTANT_NAME;

export function readCachedAssistant() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

// One user's save reaches only this browser: it is cached for the next paint and
// announced to the tabs already on screen.
export function broadcastAssistant(profile) {
  const next = { avatar: profile?.avatar || "", name: profile?.name || "" };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked — the event still updates this session */
  }
  window.dispatchEvent(new CustomEvent(ASSISTANT_AVATAR_EVENT, { detail: next }));
}