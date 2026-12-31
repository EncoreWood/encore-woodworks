import RoomScanActions from "./RoomScanActions";
import RoomScanList from "./RoomScanList";

/**
 * Room Scans (LiDAR) — the room's saved RoomPlan scans, the Scan Room action when
 * running in the Encore iOS app on a LiDAR device, and a sample / imported scan
 * so the floor plan and measurements can be used from a browser too.
 */
export default function RoomScanSection({ project, roomName }) {
  return (
    <div className="space-y-2">
      <RoomScanActions project={project} roomName={roomName} />
      <RoomScanList project={project} roomName={roomName} />
    </div>
  );
}