import RoomSelectionsEditor from "@/components/production/room-workspace/RoomSelectionsEditor";
import { sameRoomName } from "./useRoomPanelData";

/** The room's saved selections, with the same editor the Room Info view uses. */
export default function RoomSelectionsSection({ project, room, roomName }) {
  if (!project) return <p className="text-[11px] text-slate-400">Loading selections…</p>;
  const roomIndex = (project.rooms || []).findIndex((r) => sameRoomName(r.room_name, roomName));
  return <RoomSelectionsEditor project={project} room={room || {}} roomIndex={roomIndex} />;
}