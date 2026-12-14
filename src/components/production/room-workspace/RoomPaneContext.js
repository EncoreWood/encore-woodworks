import { createContext, useContext } from "react";

/**
 * Lets a room's existing action buttons (rendered inside the Room Workspace)
 * drive the cards pane instead of opening their own modal. `openPickup()`
 * switches the pane to the room's Pickup / Missing tab.
 */
export const RoomPaneContext = createContext(null);

export function useRoomPane() {
  return useContext(RoomPaneContext);
}