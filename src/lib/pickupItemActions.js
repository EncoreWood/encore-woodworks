// Which controls a Pickup / Missing card offers.
//
// The rule itself lives on the server (the editPickupMissingItem function):
// signed-in shop staff on the active Employee roster, or an admin. These helpers
// only decide which controls to draw; every write is re-checked server-side, so a
// browser can never grant itself anything.

/**
 * The actions one card shows.
 *
 * - the status menu and Edit details need the edit capability;
 * - Edit details is offered for both existing item kinds while the item is still
 *   open (resolved work stays read-only, so the open/resolved grouping keeps
 *   meaning something);
 * - the production menu is for an open pickup item: it sends the item to a chosen
 *   stage, and once it has a card the same menu takes it back out;
 * - Delete is unchanged: shown to everyone.
 *
 * The linked production card's stage is never one of these actions.
 */
export function cardActions({ source, resolved, linkedCardId, canEdit }) {
  const editable = !!canEdit;
  return {
    showStatusMenu: editable,
    showEditDetails: editable && !resolved,
    showProductionMenu: source === "pickup" && !resolved,
    showDelete: true,
  };
}