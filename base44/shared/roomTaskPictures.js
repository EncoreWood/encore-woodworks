const missing = (error) => error.status === 404 ? null : Promise.reject(error);
const clean = (value) => String(value || "").trim();
const room = (value) => clean(value).replace(/\s+/g, " ").toLowerCase();
const sameRoom = (a, b) => a?.project_id === b?.project_id && room(a?.room_name) === room(b?.room_name);
const fileRef = (file) => clean(file?.file_url) || clean(file?.original_file_url);

const spotRect = (key) => {
  const match = /^b:([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+)$/.exec(String(key || ""));
  if (!match) return null;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
};

const markRegion = (mark) => {
  const points = Array.isArray(mark?.points) ? mark.points : [];
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (![first?.x, first?.y, last?.x, last?.y].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  return { x: Math.min(first.x, last.x), y: Math.min(first.y, last.y), w: Math.abs(last.x - first.x), h: Math.abs(last.y - first.y) };
};

const spotKeyOf = (mark) => {
  if (mark?.tool !== "box") return "";
  const points = Array.isArray(mark.points) ? mark.points : [];
  if (points.length < 2) return "";
  const first = points[0];
  const last = points[points.length - 1];
  if (![first?.x, first?.y, last?.x, last?.y].every((n) => typeof n === "number" && Number.isFinite(n))) return "";
  const r = (v) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000;
  return `b:${r(first.x)},${r(first.y)},${r(last.x)},${r(last.y)}`;
};

/**
 * Every annotation on one picture, merged from the stores that actually hold
 * them: the onsite photo's own overlay marks, the RoomPhotoNoteTask rows hanging
 * notes and tasks on those spots, the Task records pointing at the same spots,
 * and RoomFile.annotations text marks in absolute pixels against the natural
 * image size. Ratio markers are 0-1 of the picture; px markers stay raw pixels
 * so the browser can divide by the image's natural size.
 */
async function pictureAnnotations({ entities, file, photo, task }) {
  const spots = new Map();
  const addSpot = (key, rect) => {
    if (!key) return null;
    if (spots.has(key)) return spots.get(key);
    const region = rect || spotRect(key);
    if (!region) return null;
    const spot = { key, unit: "ratio", x: region.x, y: region.y, w: region.w, h: region.h, notes: [], tasks: [] };
    spots.set(key, spot);
    return spot;
  };

  if (photo) {
    const [rows, linked] = await Promise.all([
      entities.RoomPhotoNoteTask.filter({ photo_id: photo.id }, { limit: 300 }),
      file ? entities.Task.filter({ room_file_id: file.id, source_type: "image" }, { limit: 100 }) : { items: [] },
    ]);
    for (const mark of Array.isArray(photo.overlay) ? photo.overlay : []) {
      addSpot(spotKeyOf(mark), markRegion(mark));
    }
    for (const row of rows?.items || []) {
      const spot = addSpot(row.spot_id);
      if (!spot) continue;
      if (row.kind === "note") spot.notes.push(clean(row.text));
      else spot.tasks.push({ title: clean(row.text), done: !!row.done, task_id: clean(row.task_id) });
    }
    for (const row of linked?.items || []) {
      const key = clean(row.annotation?.spot_id);
      const spot = addSpot(key, row.annotation?.rect || null);
      if (!spot || spot.tasks.some((entry) => entry.task_id === row.id)) continue;
      spot.tasks.push({ title: clean(row.title), done: row.status === "completed", task_id: row.id });
    }
  }

  const markers = [...spots.values()].map((spot) => ({
    ...spot,
    is_task_spot: !!clean(task?.annotation?.spot_id) && spot.key === clean(task.annotation.spot_id),
  }));

  let raw = [];
  try {
    raw = JSON.parse(clean(file?.annotations) || "[]");
  } catch {
    raw = [];
  }
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (typeof entry?.x !== "number" || typeof entry?.y !== "number") continue;
    markers.push({
      key: `px:${entry.x},${entry.y}`,
      unit: "px",
      x: entry.x,
      y: entry.y,
      w: 0,
      h: 0,
      notes: clean(entry.text) ? [clean(entry.text)] : [],
      tasks: [],
      color: clean(entry.color),
      is_task_spot: false,
    });
  }
  return markers;
}

// Onsite photos and production drawings are different collections. Create a
// private RoomFile reference to the SAME stored object, never a room-name guess,
// a public copy, a signed URL, or an annotation/optimistic id.
export async function ensurePhotoRoomFile(entities, photo) {
  const page = await entities.RoomFile.filter({ onsite_photo_id: photo.id }, { sort: "created_date", limit: 1 });
  let file = page.items[0];
  if (file && (!file.is_onsite_reference || !sameRoom(file, photo) || fileRef(file) !== photo.file_uri)) {
    throw new Error("This picture's room-file reference does not match its stored image.");
  }
  if (!file) {
    file = await entities.RoomFile.create({
      project_id: photo.project_id, project_name: photo.project_name || "",
      room_name: photo.room_name, room_id: photo.room_name,
      file_url: photo.file_uri, original_file_url: photo.file_uri,
      file_name: photo.file_name || "Onsite photo", file_type: "image",
      category: "general", is_shop_file: true, onsite_photo_id: photo.id, is_onsite_reference: true,
    });
  }
  const stored = await entities.RoomFile.get(file.id).catch(missing);
  if (!stored || !stored.is_onsite_reference || !sameRoom(stored, photo) || stored.onsite_photo_id !== photo.id || fileRef(stored) !== photo.file_uri) {
    throw new Error("The picture link could not be verified. Please retry before assigning this task.");
  }
  return stored;
}

export async function verifyPictureTask(entities, taskId, file, photo) {
  const stored = await entities.Task.get(taskId).catch(missing);
  const linked = stored?.room_file_id ? await entities.RoomFile.get(stored.room_file_id).catch(missing) : null;
  if (!stored || stored.room_file_id !== file.id || stored.image_url !== fileRef(file) ||
      !linked || !sameRoom(linked, photo) || linked.onsite_photo_id !== photo.id ||
      fileRef(linked) !== photo.file_uri || stored.annotation?.onsite_photo_id !== photo.id) {
    throw new Error("The assigned task's picture link could not be verified.");
  }
  return stored;
}

export async function taskPictureAction({ base44, entities, user, decision, body }) {
  const taskId = clean(body.task_id).slice(0, 80);
  if (!taskId) return Response.json({ error: "A task is required." }, { status: 400 });
  const task = await entities.Task.get(taskId).catch(missing);
  if (!task || task.source_type !== "image") return Response.json({ error: "Picture task not found." }, { status: 404 });
  const email = clean(user.email).toLowerCase();
  const mine = clean(task.assigned_to_email).toLowerCase() === email ||
    (!task.assigned_to_email && clean(task.assigned_to) === clean(user.full_name)) ||
    clean(task.created_by_email).toLowerCase() === email;
  if (!decision.isAdmin && !mine) return Response.json({ error: "This task is not assigned to you." }, { status: 403 });
  if (!task.project_id || !task.room_name) return Response.json({ state: "unavailable" });
  const project = await entities.Project.get(task.project_id).catch(missing);
  if (!project) return Response.json({ state: "unavailable" });

  if (body.action === "task_picture_list") {
    const cursors = body.cursors && typeof body.cursors === "object" ? body.cursors : {};
    const query = { project_id: task.project_id, room_name: task.room_name };
    const [photos, files] = await Promise.all([
      cursors.photos_done ? { items: [] } : entities.RoomOnsiteImage.filter(query, { sort: "-created_date", limit: 24, ...(cursors.photos ? { cursor: clean(cursors.photos).slice(0, 2000) } : {}) }),
      cursors.files_done ? { items: [] } : entities.RoomFile.filter({ ...query, file_type: "image", is_onsite_reference: { $ne: true } }, { sort: "-created_date", limit: 24, ...(cursors.files ? { cursor: clean(cursors.files).slice(0, 2000) } : {}) }),
    ]);
    return Response.json({
      items: [
        ...photos.items.map((p) => ({ id: p.id, source: "onsite", name: p.caption || p.file_name || "Onsite photo" })),
        ...files.items.map((f) => ({ id: f.id, source: "room_file", name: f.label || f.file_name || "Room picture" })),
      ],
      next_cursors: photos.has_more || files.has_more ? {
        photos: photos.next_cursor || "", files: files.next_cursor || "",
        photos_done: !photos.has_more, files_done: !files.has_more,
      } : null,
    });
  }

  let file = task.room_file_id ? await entities.RoomFile.get(task.room_file_id).catch(missing) : null;
  let photo = null;
  // Older tasks stored the onsite photo id in room_file_id. Resolve it only when
  // it is a real photo of this task's own project and room.
  if (!file && task.room_file_id) {
    const legacy = await entities.RoomOnsiteImage.get(task.room_file_id).catch(missing);
    if (legacy && sameRoom(legacy, task)) photo = legacy;
  }
  const selected = clean(body.picture_id).slice(0, 80);
  if (selected) {
    if (body.source === "onsite") {
      photo = await entities.RoomOnsiteImage.get(selected).catch(missing);
      if (!photo || !sameRoom(photo, task)) return Response.json({ state: "unavailable" });
      file = null;
    } else if (body.source === "room_file") {
      file = await entities.RoomFile.get(selected).catch(missing);
    } else return Response.json({ error: "Unknown picture source." }, { status: 400 });
  }
  // A cached URL never turns a missing/mismatched RoomFile into a valid link.
  if (!photo && (!file || !sameRoom(file, task) || file.file_type !== "image")) {
    return Response.json({ state: selected ? "unavailable" : "unlinked" });
  }
  if (file?.onsite_photo_id) {
    photo = await entities.RoomOnsiteImage.get(file.onsite_photo_id).catch(missing);
    if (!photo || !sameRoom(photo, file) || ![file.file_url, file.original_file_url].includes(photo.file_uri)) {
      return Response.json({ state: "unavailable" });
    }
  }
  const refs = [...new Set((file ? [file.file_url, file.original_file_url, !selected && task.image_url] : [photo?.file_uri]).filter((value) => typeof value === "string" && value.trim()))];
  const urls = [];
  for (const ref of refs.slice(0, 3)) {
    if (ref.startsWith("mp/private/")) {
      // Only the private object proven to belong to this photo can be signed.
      if (!photo || ref !== photo.file_uri) continue;
      const signed = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri: ref, expires_in: 900 }).catch(missing);
      if (signed?.signed_url) urls.push(signed.signed_url);
    } else if (/^https:\/\//i.test(ref)) urls.push(ref);
  }
  if (!urls.length) return Response.json({ state: "unavailable" });
  return Response.json({
    state: "linked", urls,
    room_file_id: file?.id || "",
    file_name: file?.file_name || photo?.file_name || "",
    focus_annotation: !selected,
    task_spot_key: clean(task.annotation?.spot_id),
    annotations: await pictureAnnotations({ entities, file, photo, task }),
  });
}