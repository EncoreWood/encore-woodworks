// Derives a room's wood species + finish label from a project's room selections.
// Paired species_finish_selections win; legacy single/multi lists are the fallback.
export function getRoomWoodFinish(project, roomName) {
  if (!project || !roomName) return { wood: "", finish: "" };
  const room = (project.rooms || []).find(
    (r) => (r.room_name || "").toLowerCase() === roomName.toLowerCase()
  );
  if (!room) return { wood: "", finish: "" };

  const pairs = room.species_finish_selections || [];
  const uniq = (arr) => [...new Set(arr.map((v) => (v || "").trim()).filter(Boolean))];

  const wood = pairs.length
    ? uniq(pairs.map((p) => p.wood_species)).join(", ")
    : room.wood_species || uniq((room.wood_species_selections || []).map((s) => s.value)).join(", ");

  const finish = pairs.length
    ? uniq(pairs.map((p) => p.finish)).join(", ")
    : room.finish || uniq((room.finish_selections || []).map((f) => f.value)).join(", ");

  return { wood: wood || "", finish: finish || "" };
}

/**
 * A room's wood species and finishes as lists, plus the primary value of each —
 * used to pre-fill a pickup card from the room it belongs to. The primary is the
 * first recorded pair/value; every other one stays available as a quick pick.
 */
export function getRoomSpecOptions(project, roomName) {
  const none = { wood: "", finish: "", woods: [], finishes: [] };
  if (!project || !roomName) return none;
  const room = (project.rooms || []).find(
    (r) => (r.room_name || "").toLowerCase() === roomName.toLowerCase()
  );
  if (!room) return none;

  const pairs = (room.species_finish_selections || []).filter(
    (p) => p && ((p.wood_species || "").trim() || (p.finish || "").trim())
  );
  const uniq = (arr) => [...new Set(arr.map((v) => (v || "").trim()).filter(Boolean))];

  const woods = pairs.length
    ? uniq(pairs.map((p) => p.wood_species))
    : uniq([room.wood_species, ...(room.wood_species_selections || []).map((s) => s.value)]);
  const finishes = pairs.length
    ? uniq(pairs.map((p) => p.finish))
    : uniq([room.finish, ...(room.finish_selections || []).map((f) => f.value)]);

  return { wood: woods[0] || "", finish: finishes[0] || "", woods, finishes };
}

export function roomSpecLabel(project, roomName) {
  const { wood, finish } = getRoomWoodFinish(project, roomName);
  return [wood, finish].filter(Boolean).join(" · ");
}