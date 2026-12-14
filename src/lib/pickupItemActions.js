// Who may change a Pickup / Missing item, and which actions a card offers.
//
// One definition, so the room's list, the shop-wide Missing list and the card
// itself can never disagree. It reads the rule the app already had: an admin
// may edit an item's details and change its status (the status function is
// admin-only on the server as well); deleting stays available to everyone, as
// before. Nothing here grants anything by device, viewport or touch support.

/** Roles allowed to edit a missing item's details and change its status. */
export const MISSING_EDIT_ROLES = ["admin"];

export function canEditMissingDetails(role) {
  return MISSING_EDIT_ROLES.includes(role);
}

/**
 * The actions one card shows.
 *
 * - the status menu needs edit rights;
 * - Edit details is for a missing item that is still open (resolved work stays
 *   read-only, so the open/resolved grouping keeps meaning something) and a
 *   pickup item has no detail edit here — it is edited from its own form;
 * - Send to Production is for an open pickup item that has no card yet;
 * - Delete is unchanged: shown to everyone.
 *
 * The linked production card's stage is never one of these actions.
 */
export function cardActions({ source, resolved, linkedCardId, role }) {
  const canEdit = canEditMissingDetails(role);
  return {
    showStatusMenu: canEdit,
    showEditDetails: canEdit && source === "missing" && !resolved,
    showSendToProduction: source === "pickup" && !linkedCardId && !resolved,
    showDelete: true,
  };
}