// Room narrowing helpers — one definition of "this record belongs to this room",
// shared by the room's pickup list and its onsite photo gallery, so a view can
// never pick up another room's or another project's records.

export const normalizeRoomName = (name) => (name || "").toLowerCase().trim();

export function matchesRoom(record, roomName) {
  return normalizeRoomName(record?.room_name) === normalizeRoomName(roomName);
}

export function scopeToRoom(records = [], projectId, roomName) {
  return records.filter((r) => r?.project_id === projectId && matchesRoom(r, roomName));
}