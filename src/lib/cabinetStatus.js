// The colour of a cabinet's name label in the 3D room model, read from where that
// cabinet really is in the shop: staged, in production, ready for install, installed,
// or held by missing / pickup items.
export const CABINET_STATUS_COLORS = {
  staged: "#64748B",     // grey
  production: "#EA580C", // orange
  ready: "#7E22CE",      // purple
  installed: "#15803D",  // green
  missing: "#DC2626",    // red
};

export const CABINET_STATUS_LABELS = {
  staged: "Staged",
  production: "In production",
  ready: "Ready for install",
  installed: "Installed",
  missing: "Missing / pickup",
};

/**
 * `card` is the production card attached to the cabinet, `hasOpenItem` is true when an
 * unresolved missing or pickup item points at it, and `installed` is true when the room
 * itself is signed off as installed.
 */
export function cabinetStatusKey({ card, hasOpenItem, installed } = {}) {
  if (hasOpenItem || card?.stage === "missing") return "missing";
  if (installed) return "installed";
  if (card?.stage === "complete") return "ready";
  if (card?.stage) return "production";
  return "staged";
}