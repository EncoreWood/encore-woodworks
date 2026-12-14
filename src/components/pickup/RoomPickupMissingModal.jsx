import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PackageX } from "lucide-react";
import RoomPickupMissingPanel from "./RoomPickupMissingPanel";
import useRoomPickupItems from "./useRoomPickupItems";
import { useRoomPane } from "@/components/production/room-workspace/RoomPaneContext";

/**
 * The room's Pickup / Missing shortcut. Inside the Room Workspace it selects the
 * pane's Pickup / Missing tab instead of opening a dialog; everywhere else it
 * opens the same list in a dialog.
 */
export default function RoomPickupMissingModal({ project, roomName }) {
  const [open, setOpen] = useState(false);
  const roomPane = useRoomPane();
  const { openCount } = useRoomPickupItems(project, roomName);

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={(e) => {
          e.stopPropagation();
          if (roomPane?.openPickup) roomPane.openPickup();
          else setOpen(true);
        }}
        className="h-7 text-xs text-red-700 border-red-200 hover:bg-red-50 gap-1"
        title="Pickup / Missing items for this room"
      >
        <PackageX className="w-3 h-3" />
        Pickup/Missing{openCount > 0 && ` (${openCount})`}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
          <DialogTitle className="sr-only">Pickup and missing items for {roomName}</DialogTitle>
          <RoomPickupMissingPanel project={project} roomName={roomName} />
        </DialogContent>
      </Dialog>
    </>
  );
}