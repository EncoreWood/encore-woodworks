import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import {
  MAX_LINKS,
  linkProblem,
  linkTitle,
  normalizeEmail,
  normalizeRoom,
  privateFileProblem,
  projectRoomProblem,
  roomBelongsToProject,
  assignedTaskAccess,
  staffDecision,
} from "../../shared/roomOnsiteAccess.js";
import {
  MAX_ANNOTATIONS_PER_PHOTO,
  annotationBelongsToPhoto,
  annotationTextProblem,
  assignableStaff,
  countAnnotations,
  mayRemoveAnnotation,
  linkAccessProblem,
  lostTargets,
  normalizeOverlay,
  overlayProblem,
  overlayTargets,
  publicAnnotation,
  sortAnnotations,
  staffDirectory,
  targetKey,
  taskNotesProblem,
} from "../../shared/roomPhotoNotes.js";
import { spotKeyForMark, spotKeyProblem } from "../../shared/roomPhotoNotes.js";
import { ensurePhotoRoomFile, verifyPictureTask, taskPictureAction } from "../../shared/roomTaskPictures.js";

// Jobsite (onsite) photos are homeowner property, so every action runs through
// this function: the caller is checked against the app's own staff roster and
// Shop Production permission, the photo's project and room are re-verified, and
// the private file reference never leaves the server. The entity itself is
// admin-only, so no signed-in user can read photos or file uris directly.

const ACTIONS = [
  "list",
  "list_project",
  "create",
  "sign",
  "link",
  "delete",
  "photo_notes",
  "photo_overlay",
  "save_photo_overlay",
  "delete_spot",
  "production_card_options",
  "create_pickup_from_photo",
  "add_photo_note",
  "add_photo_task",
  "my_photo_tasks",
  "room_photo_tasks",
  "task_picture",
  "task_picture_list",
  "task_thumbnails",
  "toggle_photo_task",
  "update_photo_task",
  "delete_photo_annotation",
  "set_old",
];
const SIGNED_URL_TTL = 900;

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// A marked spot key ("b:x,y,x2,y2", 0-1 of the photo) read back as its box, so a
// task created on that spot can carry the region it points at.
const spotRect = (spotKey) => {
  const match = /^b:([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+)$/.exec(String(spotKey || ""));
  if (!match) return null;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1) };
};

const publicPhoto = (photo, counts) => ({
  id: photo.id,
  file_name: photo.file_name || "",
  caption: photo.caption || "",
  uploaded_by_name: photo.uploaded_by_name || "",
  uploaded_by_email: photo.uploaded_by_email || "",
  created_date: photo.created_date || null,
  linked_items: Array.isArray(photo.linked_items) ? photo.linked_items : [],
  // Per-photo notes and tasks, counted server-side so the card can show a total
  // without reading any note text.
  note_count: counts?.notes || 0,
  task_count: counts?.tasks || 0,
  open_task_count: counts?.openTasks || 0,
  // Moved into the room's Old folder as outdated. Nothing else about the photo
  // changes: its notes, tasks and links stay exactly as they were.
  is_old: photo.is_old === true,
});

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ allowed: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "";
    if (!ACTIONS.includes(action)) return Response.json({ error: "Unknown action" }, { status: 400 });

    const [employees, portalRows] = await Promise.all([
      base44.asServiceRole.entities.Employee.list("-created_date", 500),
      base44.asServiceRole.entities.ClientPortalSettings.list("-created_date", 500),
    ]);

    type Access = {
      allowed: boolean;
      isAdmin?: boolean;
      assignedOnly?: boolean;
      employeeId?: string;
      reason?: string;
      status?: number;
    };
    let decision: Access = staffDecision({
      user,
      employees: employees || [],
      portalEmails: (portalRows || []).map((row) => row?.client_email),
    });
    if (!decision.allowed) {
      // Someone without the Shop Production page may still be given a task on a
      // picture. They get the narrowest access that lets them do it: view the
      // photo and check their own task off, on that photo only.
      const assignedEmployeeId = assignedTaskAccess({
        user,
        employees: employees || [],
        portalEmails: (portalRows || []).map((row) => row?.client_email),
      });
      if (!assignedEmployeeId) {
        return Response.json({ allowed: false, reason: decision.reason }, { status: decision.status || 403 });
      }
      decision = {
        allowed: true,
        isAdmin: false,
        assignedOnly: true,
        employeeId: assignedEmployeeId,
        reason: "",
      };
    }

    const entities = base44.asServiceRole.entities;
    if (action === "task_picture" || action === "task_picture_list") {
      return await taskPictureAction({ base44, entities, user, decision, body });
    }
    // Completion can name the annotation alone. Its stored photo_id is authoritative.
    if (action === "toggle_photo_task" && body.annotation_id) {
      const entry = await entities.RoomPhotoNoteTask.get(text(body.annotation_id, 80))
        .catch((e) => e.status === 404 ? null : Promise.reject(e));
      if (!entry) return Response.json({ error: "Task not found" }, { status: 404 });
      body.photo_id = entry.photo_id;
    }

    // A task assigned on a picture is ordinary work, so it is also written as a
    // real Task record: that is what puts it on the assignee's own list, the
    // dashboard and every other task view. The picture's own annotation stays the
    // source of truth for the image; the Task carries the reference back to it.
    const staffEmail = (employeeId) => {
      const person = (employees || []).find((employee) => employee?.id === employeeId);
      return normalizeEmail(person?.user_email || person?.email);
    };

    // A newly assigned picture task reaches the person's bell straight away, with
    // the note itself and where it is, so they know what to do before opening it.
    // Opening the task clears it again (see the ImageTask page).
    const notifyAssignee = async (row, photo, taskId) => {
      const email = staffEmail(row?.assignee_id);
      if (!email || !taskId) return;
      const where = [row?.project_name || photo?.project_name, row?.room_name || photo?.room_name]
        .filter(Boolean)
        .join(" · ");
      await entities.Notification
        .create({
          user_email: email,
          title: text(row?.text, 120) || "Task on a picture",
          message: where,
          kind: "task",
          page: "ImageTask",
          action: `task:${taskId}`,
          read: false,
          date: new Date().toISOString().slice(0, 10),
        })
        .catch((error) => console.warn("Picture task notice skipped:", error?.message));
    };

    const imageTaskPayload = (row, photo, roomFile) => {
      const rect = spotRect(row?.spot_id);
      return {
        title: text(row?.text, 200) || "Picture task",
        description: text(row?.notes, 2000) || "",
        status: row?.done ? "completed" : "todo",
        priority: "medium",
        assigned_to: row?.assignee_name || "",
        assigned_to_email: staffEmail(row?.assignee_id),
        assigned_by_name: text(user.full_name, 120) || normalizeEmail(user.email),
        created_by_email: normalizeEmail(user.email),
        created_by_name: text(user.full_name, 120) || normalizeEmail(user.email),
        project_id: row?.project_id || photo?.project_id || "",
        project_name: row?.project_name || photo?.project_name || "",
        room_name: row?.room_name || photo?.room_name || "",
        room_file_id: roomFile.id,
        image_url: roomFile.file_url || roomFile.original_file_url || photo?.file_uri || "",
        source_type: "image",
        annotation: {
          spot_id: row?.spot_id || "",
          photo_task_id: row?.id || "",
          onsite_photo_id: photo.id,
          ...(rect ? { rect } : {}),
        },
      };
    };

    const projectById = async (id) => {
      const clean = text(id, 80);
      if (!clean) return null;
      return entities.Project.get(clean).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    };
    const photoById = async (id) => {
      const clean = text(id, 80);
      if (!clean) return null;
      return entities.RoomOnsiteImage.get(clean).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    };
    // Uploading, linking and deleting stay with the person who took the photo or
    // an admin, as before; everyone on staff may view and sign.
    const mayEdit = (photo) =>
      decision.isAdmin ||
      (!!photo?.uploaded_by_email &&
        normalizeEmail(photo.uploaded_by_email) === normalizeEmail(user.email));

    const annotationById = async (id) => {
      const clean = text(id, 80);
      if (!clean) return null;
      return entities.RoomPhotoNoteTask.get(clean).catch((e) =>
        e.status === 404 ? null : Promise.reject(e)
      );
    };

    // Every note/task action resolves the photo first, so the project and room are
    // the photo's own recorded ones and a caller can never attach an entry to a
    // photo that is missing, deleted, or no longer in a real project room.
    const annotationPhoto = async (body) => {
      const photo = await photoById(body.photo_id);
      if (!photo) return { error: "Photo not found", status: 404 };
      const project = await projectById(photo.project_id);
      const roomError = projectRoomProblem({ project, roomName: photo.room_name });
      if (roomError) return { error: "Photo not found", status: 404 };
      return { photo };
    };

    // An assignee without Shop Production access may only view the picture and
    // check their own task off — and only a picture that really holds one of
    // their tasks. Everything else stays refused, exactly as before.
    if (decision.assignedOnly) {
      const VIEW_ONLY = ["sign", "photo_notes", "photo_overlay", "toggle_photo_task", "task_thumbnails"];
      const refused = () =>
        Response.json(
          { allowed: false, error: "You need access to this room. Ask your shop admin." },
          { status: 403 }
        );
      if (!VIEW_ONLY.includes(action)) return refused();
      const photo = await photoById(body.photo_id);
      if (!photo) return refused();
      const mine = await entities.RoomPhotoNoteTask.filter(
        { photo_id: photo.id, assignee_id: decision.employeeId, kind: "task" },
        { limit: 5 }
      );
      if (!(mine?.items || []).length) return refused();
    }

    // ---- Card links on photo markup ---------------------------------------
    // A hotspot may point at one real record. The link is stored on the photo as
    // a typed id only, so every title, status and file it shows is read live from
    // that record — and a record that moves or disappears simply reads as gone.
    // Nothing here grants a permission: the caller still has to be staff, and the
    // target still has to belong to the photo's own project and room.

    const MAX_RESOLVED_LINKS = 60;

    const pickupById = async (id) => {
      const clean = text(id, 80);
      if (!clean) return null;
      return entities.PickupItem.get(clean).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    };
    const cardById = async (id) => {
      const clean = text(id, 80);
      if (!clean) return null;
      return entities.ProductionItem.get(clean).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    };
    // A production card that is worth linking: a real card of this room, not one
    // that has been merged away and not a missing-items holder.
    const linkableCard = (card) =>
      !!card && !card.is_merged && card.stage !== "missing";

    const targetRecord = async (target) =>
      target.kind === "pickup" ? pickupById(target.id) : cardById(target.id);

    /** Why this link may not be saved, or null. Never trusts the browser's job/room. */
    const newTargetProblem = async (target, photo) => {
      const record = await targetRecord(target);
      return linkAccessProblem({
        kind: target.kind,
        record,
        projectId: photo.project_id,
        roomName: photo.room_name,
      });
    };

    /**
     * The live title, type and status for every link on a photo's markup. Only
     * these three readable values leave the server; a link whose record has been
     * deleted, moved to another room or merged reads as `exists: false` and is
     * rendered neutrally — the markup itself is never rewritten.
     */
    const resolveLinks = async (photo, overlay) => {
      const targets = overlayTargets(overlay).slice(0, MAX_RESOLVED_LINKS);
      if (!targets.length) return [];
      const pickupIds = [...new Set(targets.filter((t) => t.kind === "pickup").map((t) => t.id))];
      const cardIds = [...new Set(targets.filter((t) => t.kind === "production").map((t) => t.id))];
      const [pickups, cards] = await Promise.all([
        pickupIds.length
          ? entities.PickupItem.filter({ id: { $in: pickupIds } }, { limit: 100 })
          : { items: [] },
        cardIds.length
          ? entities.ProductionItem.filter({ id: { $in: cardIds } }, { limit: 100 })
          : { items: [] },
      ]);
      const rows = new Map();
      for (const row of pickups?.items || []) {
        rows.set(`pickup:${row.id}`, {
          record: row,
          title: row.title || "",
          type: row.type || "",
          status: row.stage || row.status || "",
          wood: row.wood_type || "",
          finish: row.finish || "",
        });
      }
      for (const row of cards?.items || []) {
        rows.set(`production:${row.id}`, {
          record: row,
          title: row.name || "",
          type: row.type || "",
          status: row.stage || "",
        });
      }
      return targets.map((target) => {
        const entry = rows.get(targetKey(target));
        // Readable only while the record is still this room's own card.
        const usable =
          !!entry &&
          (entry.record.project_id || "") === (photo.project_id || "") &&
          normalizeRoom(entry.record.room_name) === normalizeRoom(photo.room_name) &&
          (target.kind !== "production" || linkableCard(entry.record));
        return {
          index: target.index,
          kind: target.kind,
          id: target.id,
          exists: usable,
          title: usable ? entry.title : "",
          type: usable ? entry.type : "",
          status: usable ? entry.status : "",
          // A pickup card's own recorded wood and finish, so the tag reads the way
          // the shop will build it. Production cards carry theirs on the card.
          wood: usable ? entry.wood || "" : "",
          finish: usable ? entry.finish || "" : "",
          // Finished means nothing is left to do on it: a production card is done
          // at Complete, a pickup/missing item once it is Resolved.
          done: usable
            ? target.kind === "production"
              ? entry.status === "complete"
              : entry.status === "resolved"
            : false,
        };
      });
    };

    /**
     * Whether each saved spot still has work on it, so the tag itself can say so
     * before anyone taps: the spot's own open tasks plus the card it points at.
     * Only counts leave the server — never note text, never a person.
     */
    const spotStates = async (photo, overlay, links) => {
      const spots = (Array.isArray(overlay) ? overlay : [])
        .map((mark, index) => ({ index, key: spotKeyForMark(mark) }))
        .filter((spot) => spot.key);
      if (!spots.length) return [];
      const rows = await entities.RoomPhotoNoteTask.filter(
        { photo_id: photo.id, kind: "task" },
        { limit: MAX_ANNOTATIONS_PER_PHOTO }
      );
      const bySpot = new Map();
      for (const row of rows?.items || []) {
        const key = row?.spot_id || "";
        if (!key) continue;
        const current = bySpot.get(key) || { total: 0, open: 0 };
        current.total += 1;
        if (!row.done) current.open += 1;
        bySpot.set(key, current);
      }
      // One tag can hold several records, so every live one on it counts: the tag
      // reads red while any of them is unfinished and green once all of them are.
      const linksByIndex = new Map();
      for (const link of links || []) {
        const list = linksByIndex.get(link.index) || [];
        list.push(link);
        linksByIndex.set(link.index, list);
      }
      return spots.map(({ index, key }) => {
        const task = bySpot.get(key) || { total: 0, open: 0 };
        const attached = (linksByIndex.get(index) || []).filter((link) => link.exists);
        const linked = {
          total: attached.length,
          open: attached.filter((link) => !link.done).length,
        };
        return { key, open: task.open + linked.open, total: task.total + linked.total };
      });
    };

    // ---- Attachments on this photo's cards --------------------------------
    // The files already attached to the cards hanging on this photo, so the notes
    // and tasks pane can show them beside the picture. Read only, bounded, and
    // limited to this room's own cards: nothing is copied onto the photo.
    const MAX_PHOTO_ATTACHMENTS = 24;
    const photoAttachments = async (photo) => {
      const pickupIds = new Set();
      const cardIds = new Set();
      for (const target of overlayTargets(Array.isArray(photo.overlay) ? photo.overlay : [])) {
        if (target.kind === "pickup") pickupIds.add(target.id);
        if (target.kind === "production") cardIds.add(target.id);
      }
      for (const entry of Array.isArray(photo.linked_items) ? photo.linked_items : []) {
        if (entry?.source === "pickup" && typeof entry.item_id === "string") pickupIds.add(entry.item_id);
      }
      const pickupList = [...pickupIds].slice(0, MAX_RESOLVED_LINKS);
      const cardList = [...cardIds].slice(0, MAX_RESOLVED_LINKS);
      if (!pickupList.length && !cardList.length) return [];

      const [pickups, cards] = await Promise.all([
        pickupList.length
          ? entities.PickupItem.filter({ id: { $in: pickupList } }, { limit: 100 })
          : { items: [] },
        cardList.length
          ? entities.ProductionItem.filter({ id: { $in: cardList } }, { limit: 100 })
          : { items: [] },
      ]);

      const sameRoom = (row) =>
        (row.project_id || "") === (photo.project_id || "") &&
        normalizeRoom(row.room_name) === normalizeRoom(photo.room_name);
      const files = [];
      const add = (row, title) => {
        if (!sameRoom(row)) return;
        for (const file of Array.isArray(row.files) ? row.files : []) {
          const url = text(file?.url, 1000);
          if (!url || files.some((kept) => kept.url === url)) continue;
          files.push({ name: text(file?.name, 200) || "Attachment", url, card_title: title });
        }
      };
      for (const row of pickups?.items || []) add(row, row.title || "");
      for (const row of cards?.items || []) add(row, row.name || "");
      return files.slice(0, MAX_PHOTO_ATTACHMENTS);
    };

    const publicPickup = (row) => ({
      id: row.id,
      title: row.title || "",
      type: row.type || "",
      priority: row.priority || "",
      wood_type: row.wood_type || "",
      finish: row.finish || "",
      stage: row.stage || row.status || "",
      status: row.status || "",
      room_name: row.room_name || "",
      project_name: row.project_name || "",
      notes: row.notes || "",
    });

    if (action === "list") {
      const project = await projectById(body.project_id);
      const roomError = projectRoomProblem({ project, roomName: body.room_name });
      if (roomError) return Response.json({ error: roomError }, { status: project ? 400 : 404 });

      const page = await entities.RoomOnsiteImage.filter(
        { project_id: project.id },
        { sort: "-created_date", limit: 200 }
      );
      const room = normalizeRoom(body.room_name);
      const photos = (page?.items || []).filter((photo) => normalizeRoom(photo.room_name) === room);

      // One bounded read for the counts shown on the cards. A failure here only
      // hides the badges; the photos themselves are unaffected.
      let counts = new Map();
      const photoIds = photos.map((photo) => photo.id);
      if (photoIds.length) {
        try {
          const rows = await entities.RoomPhotoNoteTask.filter(
            { photo_id: { $in: photoIds } },
            { limit: 500 }
          );
          counts = countAnnotations(rows?.items || []);
        } catch (error) {
          console.warn("Onsite photo note counts skipped:", error?.message);
        }
      }

      return Response.json({
        allowed: true,
        photos: photos.map((photo) => publicPhoto(photo, counts.get(photo.id))),
      });
    }

    // Every onsite photo of a project, across all its rooms, for the project's
    // own gallery. Same staff check as the room list; the project is re-verified
    // and each photo keeps the room it was taken in.
    if (action === "list_project") {
      const project = await projectById(body.project_id);
      if (!project) return Response.json({ error: "Project not found" }, { status: 404 });

      const page = await entities.RoomOnsiteImage.filter(
        { project_id: project.id },
        { sort: "-created_date", limit: 200 }
      );
      const photos = page?.items || [];

      let counts = new Map();
      const photoIds = photos.map((photo) => photo.id);
      if (photoIds.length) {
        try {
          const rows = await entities.RoomPhotoNoteTask.filter(
            { photo_id: { $in: photoIds } },
            { limit: 500 }
          );
          counts = countAnnotations(rows?.items || []);
        } catch (error) {
          console.warn("Onsite photo note counts skipped:", error?.message);
        }
      }

      return Response.json({
        allowed: true,
        photos: photos.map((photo) => ({
          ...publicPhoto(photo, counts.get(photo.id)),
          room_name: photo.room_name || "",
        })),
      });
    }

    if (action === "create") {
      const project = await projectById(body.project_id);
      const roomError = projectRoomProblem({ project, roomName: body.room_name });
      if (roomError) return Response.json({ error: roomError }, { status: project ? 400 : 404 });

      const roomName = text(body.room_name, 120);
      if (!roomBelongsToProject(project, roomName)) {
        const card = await entities.ProductionItem.filter(
          { project_id: project.id, room_name: roomName },
          { limit: 1 }
        );
        if (!(card?.items?.length)) {
          return Response.json({ error: "That room is not part of this project." }, { status: 400 });
        }
      }

      const fileError = privateFileProblem(body.file_uri, secrets.get("BASE44_APP_ID"));
      if (fileError) return Response.json({ error: fileError }, { status: 400 });
      const fileUri = body.file_uri.trim();

      // A retry of a file that already saved must not add a second room row, and
      // a reference already attached somewhere else can never be re-pointed here.
      const attached = await entities.RoomOnsiteImage.filter({ file_uri: fileUri }, { limit: 5 });
      const existing = (attached?.items || [])[0];
      if (existing) {
        const sameRoom =
          existing.project_id === project.id &&
          normalizeRoom(existing.room_name) === normalizeRoom(roomName);
        const samePerson = normalizeEmail(existing.uploaded_by_email) === normalizeEmail(user.email);
        if (sameRoom && (samePerson || decision.isAdmin)) {
          return Response.json({ allowed: true, photo: publicPhoto(existing), existing: true });
        }
        return Response.json(
          { error: "That file is already attached to another room." },
          { status: 409 }
        );
      }

      // Prove the provider knows this exact object before storing it. Only a
      // definitive 404 refuses: the storage host answers HEAD with 415 for a
      // present object, so anything else is left to the photo itself.
      try {
        const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
          file_uri: fileUri,
          expires_in: 60,
        });
        const probe = await fetch(signed_url, { method: "HEAD" });
        if (probe.status === 404) {
          return Response.json(
            { error: "That file could not be found in this app's private storage." },
            { status: 400 }
          );
        }
      } catch (error) {
        const status = error?.status || error?.response?.status;
        if (status === 403) {
          return Response.json(
            { error: "That file is not a private upload of this app." },
            { status: 400 }
          );
        }
        console.warn("Onsite photo existence check skipped:", error?.message);
      }

      const created = await entities.RoomOnsiteImage.create({
        project_id: project.id,
        project_name: project.project_name || "",
        room_name: roomName,
        file_uri: fileUri,
        file_name: text(body.file_name, 200),
        caption: text(body.caption, 300),
        uploaded_by_name: text(user.full_name, 120) || normalizeEmail(user.email),
        uploaded_by_email: normalizeEmail(user.email),
      });
      return Response.json({ allowed: true, photo: publicPhoto(created) });
    }

    if (action === "sign") {
      const photo = await photoById(body.photo_id);
      if (!photo) return Response.json({ error: "Photo not found" }, { status: 404 });

      // The stored record decides which file is signed, and its project and room
      // must still be real: a caller can never ask for an arbitrary uri.
      const project = await projectById(photo.project_id);
      const roomError = projectRoomProblem({ project, roomName: photo.room_name });
      if (roomError) return Response.json({ error: "Photo not found" }, { status: 404 });

      const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
        file_uri: photo.file_uri,
        expires_in: SIGNED_URL_TTL,
      });
      return Response.json({ allowed: true, signed_url, expires_in: SIGNED_URL_TTL });
    }

    // A small signed thumbnail for each picture task on a list. The task's stored
    // room-file reference decides which file is shown; an older task that still
    // carries the photo id is resolved through that photo instead. Signed links
    // are handed back for display only and are never written onto the task.
    if (action === "task_thumbnails") {
      const ids = (Array.isArray(body.task_ids) ? body.task_ids : [])
        .map((id) => text(id, 80))
        .filter(Boolean)
        .slice(0, 24);
      const thumbnails: Record<string, string> = {};
      for (const id of ids) {
        const task = await entities.Task.get(id).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
        const ref = text(task?.room_file_id, 80);
        if (!task || !ref) continue;
        const file = await entities.RoomFile.get(ref).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
        const direct = text(file?.file_url, 1000) || text(file?.original_file_url, 1000);
        if (/^https:\/\//i.test(direct)) {
          thumbnails[id] = direct;
          continue;
        }
        const photo = await photoById(text(file?.onsite_photo_id, 80) || ref);
        if (!photo?.file_uri) continue;
        const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
          file_uri: photo.file_uri,
          expires_in: SIGNED_URL_TTL,
        });
        if (signed_url) thumbnails[id] = signed_url;
      }
      return Response.json({ thumbnails });
    }

    // ---- Move a photo into the room's Old folder, or back out of it ---------
    // Outdated photos are only filed away, never deleted, so their notes, tasks
    // and card links keep working and the photo can be restored at any time.
    if (action === "set_old") {
      const photo = await photoById(body.photo_id);
      if (!photo) return Response.json({ error: "Photo not found" }, { status: 404 });
      if (!mayEdit(photo)) {
        return Response.json(
          { error: "Only the person who added this photo or an admin can move it." },
          { status: 403 }
        );
      }
      const isOld = body.is_old === true;
      await entities.RoomOnsiteImage.update(photo.id, { is_old: isOld });
      const saved = await photoById(photo.id);
      return Response.json({
        allowed: true,
        photo: publicPhoto(saved || { ...photo, is_old: isOld }),
      });
    }

    if (action === "link") {
      const photo = await photoById(body.photo_id);
      if (!photo) return Response.json({ error: "Photo not found" }, { status: 404 });
      if (!mayEdit(photo)) {
        return Response.json({ error: "Only the person who added this photo or an admin can change its links." }, { status: 403 });
      }

      const requested = (Array.isArray(body.links) ? body.links : [])
        .slice(0, MAX_LINKS)
        .map((entry) => ({
          source: typeof entry?.source === "string" ? entry.source : "",
          item_id: text(entry?.item_id, 80),
        }))
        .filter((entry) => entry.item_id && ["pickup", "missing"].includes(entry.source));

      const pickupIds = [...new Set(requested.filter((e) => e.source === "pickup").map((e) => e.item_id))];
      const missingIds = [...new Set(requested.filter((e) => e.source === "missing").map((e) => e.item_id))];
      const [pickupRows, missingRows] = await Promise.all([
        pickupIds.length
          ? entities.PickupItem.filter({ id: { $in: pickupIds } }, { limit: 100 })
          : { items: [] },
        missingIds.length
          ? entities.MissingItem.filter({ id: { $in: missingIds } }, { limit: 100 })
          : { items: [] },
      ]);

      const found = new Map();
      for (const row of pickupRows?.items || []) found.set(`pickup:${row.id}`, row);
      for (const row of missingRows?.items || []) found.set(`missing:${row.id}`, row);

      const links = [];
      for (const entry of requested) {
        const item = found.get(`${entry.source}:${entry.item_id}`);
        const problem = linkProblem({ photo, item, source: entry.source });
        if (problem) return Response.json({ error: problem }, { status: 400 });
        if (links.some((link) => link.source === entry.source && link.item_id === entry.item_id)) continue;
        links.push({
          source: entry.source,
          item_id: entry.item_id,
          item_title: linkTitle(entry.source, item),
        });
      }

      await entities.RoomOnsiteImage.update(photo.id, { linked_items: links });
      return Response.json({ allowed: true, photo: publicPhoto({ ...photo, linked_items: links }) });
    }

    // ---- Notes and tasks on one photo -------------------------------------
    // Any staff member may read them and add their own; removing one is limited
    // to its author or an admin. Every mutation is checked against the photo it
    // claims to belong to, so a stale id can never edit another photo's entry.

    if (action === "photo_notes") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const rows = await entities.RoomPhotoNoteTask.filter(
        { photo_id: found.photo.id },
        { sort: "created_date", limit: MAX_ANNOTATIONS_PER_PHOTO }
      );
      return Response.json({
        allowed: true,
        photo_id: found.photo.id,
        annotations: sortAnnotations(rows?.items || []).map(publicAnnotation),
        // The active staff a task may be assigned to: id and display name only.
        staff: staffDirectory(employees),
        attachments: await photoAttachments(found.photo),
      });
    }

    // ---- Saved markup on one photo ----------------------------------------
    // Staff markup is stored on the photo record itself, in image-relative
    // coordinates. The original file is never touched, and the saved revision is
    // returned so a second editor can never silently overwrite newer marks.

    if (action === "photo_overlay") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const overlay = Array.isArray(found.photo.overlay) ? found.photo.overlay : [];
      const links = await resolveLinks(found.photo, overlay);
      return Response.json({
        allowed: true,
        photo_id: found.photo.id,
        overlay,
        rev: Number(found.photo.overlay_rev) || 0,
        // Live title/type/status for the card each hotspot points at, resolved
        // from the records themselves in the same read as the markup.
        links,
        // Which tags still have open tasks or an unfinished card, so the tag
        // reads red until everything on it is done and green once it is.
        spots: await spotStates(found.photo, overlay, links),
      });
    }

    if (action === "save_photo_overlay") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const problem = overlayProblem(body.overlay);
      if (problem) return Response.json({ error: problem }, { status: 400 });

      // Optimistic concurrency: the editor sends the revision it loaded, so a
      // stale save is refused instead of erasing someone else's markup.
      const current = Number(found.photo.overlay_rev) || 0;
      const claimed = Number(body.rev);
      if (!Number.isInteger(claimed) || claimed !== current) {
        return Response.json(
          { error: "Someone else saved markup on this photo. Reopen it to see the latest.", rev: current },
          { status: 409 }
        );
      }

      const overlay = normalizeOverlay(body.overlay);

      // A link that is NEW in this save must point at a real card of this photo's
      // own project and room. Links already stored are left alone, so a card that
      // was later deleted or moved never blocks saving the rest of the markup.
      const stored = Array.isArray(found.photo.overlay) ? found.photo.overlay : [];
      const known = new Set(overlayTargets(stored).map((target) => targetKey(target)));
      for (const target of overlayTargets(overlay)) {
        if (known.has(targetKey(target))) continue;
        const problem = await newTargetProblem(target, found.photo);
        if (problem) return Response.json({ error: problem }, { status: 400 });
      }

      // Only the markup fields are written: the private file reference, the links
      // and every other field on the photo stay exactly as they were.
      await entities.RoomOnsiteImage.update(found.photo.id, {
        overlay,
        overlay_rev: current + 1,
      });
      // A write response may echo the request even when storage strips a field.
      // Only a separate read can confirm what a later reopen will actually see.
      const persisted = await photoById(found.photo.id);
      const saved = Array.isArray(persisted?.overlay) ? persisted.overlay : [];
      const savedRev = Number(persisted?.overlay_rev) || 0;

      // Prove the links actually persisted before telling anyone they did. If the
      // stored record cannot carry a link, say so plainly instead of reporting a
      // hotspot that would read as missing on the next open.
      const lost = lostTargets(overlay, saved);
      const markupChanged = overlayProblem(saved) ||
        JSON.stringify(normalizeOverlay(saved)) !== JSON.stringify(overlay);
      if (!persisted || savedRev !== current + 1 || lost.length || markupChanged) {
        return Response.json(
          {
            error:
              "The photo save could not be verified. Your draft is still open; retry the link to check the saved photo before writing again.",
            overlay: saved,
            rev: savedRev,
            storage: "unsupported",
          },
          { status: 409 }
        );
      }

      const savedLinks = await resolveLinks(persisted, saved);
      return Response.json({
        allowed: true,
        overlay: saved,
        rev: savedRev,
        links: savedLinks,
        spots: await spotStates(persisted, saved, savedLinks),
      });
    }

    // ---- Delete one saved tag ---------------------------------------------
    // Removing a tag removes the spot's own notes and tasks with it, so nothing
    // is left hanging on a mark that no longer exists. Entries written by someone
    // else keep the rule they already have: only their author or an admin may
    // take them away, so the tag is refused rather than emptying them out.
    if (action === "delete_spot") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const current = Number(found.photo.overlay_rev) || 0;
      const claimed = Number(body.rev);
      if (!Number.isInteger(claimed) || claimed !== current) {
        return Response.json(
          { error: "Someone else saved markup on this photo. Reopen it to see the latest.", rev: current },
          { status: 409 }
        );
      }

      const overlay = Array.isArray(found.photo.overlay) ? found.photo.overlay : [];
      const key = text(body.spot_id, 80);
      const index = overlay.findIndex((mark) => spotKeyForMark(mark) === key);
      if (index < 0) return Response.json({ error: "That tag is no longer on the photo." }, { status: 404 });

      const rows = await entities.RoomPhotoNoteTask.filter(
        { photo_id: found.photo.id },
        { limit: MAX_ANNOTATIONS_PER_PHOTO }
      );
      const entries = (rows?.items || []).filter((row) => (row?.spot_id || "") === key);
      const blocked = entries.some(
        (row) => !mayRemoveAnnotation(row, { email: user.email, isAdmin: decision.isAdmin })
      );
      if (blocked) {
        return Response.json(
          { error: "This tag holds notes or tasks from someone else. Only they or an admin can delete it." },
          { status: 403 }
        );
      }

      const next = overlay.filter((_, i) => i !== index);
      await entities.RoomOnsiteImage.update(found.photo.id, {
        overlay: next,
        overlay_rev: current + 1,
      });
      for (const row of entries) await entities.RoomPhotoNoteTask.delete(row.id);

      return Response.json({ allowed: true, overlay: next, rev: current + 1 });
    }

    // ---- The room's own production cards, to link a hotspot to ------------
    // Read-only: this only offers what the board already shows for this photo's
    // own job and room. Nothing is moved, edited or completed by linking.
    if (action === "production_card_options") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const page = await entities.ProductionItem.filter(
        { project_id: found.photo.project_id },
        { sort: "-updated_date", limit: 300 }
      );
      const room = normalizeRoom(found.photo.room_name);
      const search = text(body.search, 60).toLowerCase();
      const cards = (page?.items || [])
        .filter((card) => normalizeRoom(card.room_name) === room && linkableCard(card))
        .filter((card) => !search || String(card.name || "").toLowerCase().includes(search))
        .slice(0, 100)
        .map((card) => ({
          id: card.id,
          name: card.name || "Untitled card",
          stage: card.stage || "",
          type: card.type || "",
        }));
      return Response.json({ allowed: true, cards });
    }

    // ---- A pickup item born from a marked area on a photo -----------------
    // The official PickupItem record is created here, with the job and room taken
    // from the photo itself — a browser can never name a different job. The photo
    // hotspot is a separate, retryable write, so a failure after this point leaves
    // a real pickup item and never a second one.
    const PICKUP_TYPES = ["missing", "reorder", "task"];
    const PICKUP_PRIORITIES = ["low", "medium", "high"];
    const CREATE_DEDUPE_MS = 5 * 60 * 1000;
    const ageMs = (value) => {
      const at = Date.parse(String(value || ""));
      return Number.isFinite(at) ? Date.now() - at : Infinity;
    };

    if (action === "create_pickup_from_photo") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });
      const photo = found.photo;

      const title = text(body.title, 200);
      if (!title) {
        return Response.json({ error: "Say what needs to be picked up first." }, { status: 400 });
      }
      const notes = text(body.notes, 2000);
      // Attachments uploaded from the form: bounded, and reduced to a plain
      // name/url pair so only a real file link is stored on the item.
      const MAX_PICKUP_FILES = 10;
      const files = (Array.isArray(body.files) ? body.files : [])
        .slice(0, MAX_PICKUP_FILES)
        .map((file) => ({
          name: text(file?.name, 200),
          url: text(file?.url, 1000),
          ...(typeof file?.pts === "number" && Number.isFinite(file.pts) ? { pts: file.pts } : {}),
        }))
        .filter((file) => file.url);
      const type = PICKUP_TYPES.includes(body.type) ? body.type : "missing";
      const priority = PICKUP_PRIORITIES.includes(body.priority) ? body.priority : "medium";
      // Pre-filled from the room's selections in the form, then freely editable, so
      // whatever the shop typed is what the card keeps.
      const woodType = text(body.wood_type, 80);
      const finish = text(body.finish, 80);

      // Idempotency without a new field: the same room and the same title within a
      // few minutes is the same create arriving twice, so the item already made is
      // returned instead of a duplicate.
      const recent = await entities.PickupItem.filter(
        { project_id: photo.project_id, room_name: photo.room_name },
        { sort: "-created_date", limit: 25 }
      );
      const duplicate = (recent?.items || []).find(
        (row) =>
          !row.archived &&
          String(row.title || "").trim() === title &&
          ageMs(row.created_date) <= CREATE_DEDUPE_MS
      );
      if (duplicate) {
        return Response.json({ allowed: true, pickup: publicPickup(duplicate), existing: true });
      }

      const created = await entities.PickupItem.create({
        project_id: photo.project_id,
        project_name: photo.project_name || "",
        room_name: photo.room_name,
        title,
        type,
        priority,
        ...(woodType ? { wood_type: woodType } : {}),
        ...(finish ? { finish } : {}),
        notes,
        ...(files.length ? { files } : {}),
        stage: "open",
        status: "open",
        source: "project",
      });
      return Response.json({ allowed: true, pickup: publicPickup(created) });
    }

    // Every open task assigned to the signed-in staff member, across every photo,
    // so an onsite task reaches the same list as the rest of their work. The
    // assignee is resolved from the staff roster by login email, so a browser can
    // never ask for someone else's tasks. Only what a task list needs leaves the
    // server: the task's own text, its photo, project and room.
    if (action === "my_photo_tasks") {
      // An admin may ask for everyone's open photo tasks, each with its owner, so
      // the Tasks page can show the whole shop's work. Everyone else only ever
      // gets their own, resolved from the staff roster by login email, so a
      // browser can never ask for someone else's tasks.
      const wantsAll = decision.isAdmin && body?.scope === "all";
      const email = normalizeEmail(user.email);
      const me = (employees || []).find(
        (employee) =>
          normalizeEmail(employee?.user_email) === email || normalizeEmail(employee?.email) === email
      );
      if (!me && !wantsAll) return Response.json({ allowed: true, tasks: [] });

      const rows = await entities.RoomPhotoNoteTask.filter(
        wantsAll
          ? { kind: "task", done: false }
          : { assignee_id: me.id, kind: "task", done: false },
        { limit: wantsAll ? 300 : 60 }
      );
      // Unassigned photo tasks belong to nobody, so they are not "assigned work".
      const open = (rows?.items || []).filter(
        (row) => !wantsAll || row.assignee_id || row.assignee_name
      );
      const photoIds = [...new Set(open.map((row) => row.photo_id).filter(Boolean))].slice(0, 150);
      const photos = photoIds.length
        ? await entities.RoomOnsiteImage.filter({ id: { $in: photoIds } }, { limit: 200 })
        : { items: [] };
      const byId = new Map((photos?.items || []).map((photo) => [photo.id, photo]));

      return Response.json({
        allowed: true,
        tasks: open.map((row) => {
          const photo = byId.get(row.photo_id);
          return {
            id: row.id,
            photo_id: row.photo_id || "",
            text: row.text || "",
            notes: row.notes || "",
            project_id: row.project_id || photo?.project_id || "",
            project_name: row.project_name || photo?.project_name || "",
            room_name: row.room_name || photo?.room_name || "",
            photo_file_name: photo?.file_name || "",
            assignee_name: row.assignee_name || "",
            created_date: row.created_date || null,
          };
        }),
      });
    }

    // Every picture task of one room, so the room's own task list shows the work
    // that lives on its photos instead of hiding it behind the Images section.
    // Same staff check as the room's photo list, and only the entry's own text.
    if (action === "room_photo_tasks") {
      const project = await projectById(body.project_id);
      const roomError = projectRoomProblem({ project, roomName: body.room_name });
      if (roomError) return Response.json({ error: roomError }, { status: project ? 400 : 404 });

      const page = await entities.RoomOnsiteImage.filter(
        { project_id: project.id },
        { sort: "-created_date", limit: 200 }
      );
      const room = normalizeRoom(body.room_name);
      const photos = (page?.items || []).filter((photo) => normalizeRoom(photo.room_name) === room);
      if (!photos.length) return Response.json({ allowed: true, tasks: [] });

      const byId = new Map(photos.map((photo) => [photo.id, photo]));
      const rows = await entities.RoomPhotoNoteTask.filter(
        { photo_id: { $in: photos.map((photo) => photo.id) }, kind: "task" },
        { sort: "created_date", limit: 500 }
      );

      return Response.json({
        allowed: true,
        tasks: (rows?.items || []).map((row) => ({
          ...publicAnnotation(row),
          photo_file_name: byId.get(row.photo_id)?.file_name || "",
        })),
      });
    }

    if (action === "add_photo_note" || action === "add_photo_task") {
      const kind = action === "add_photo_note" ? "note" : "task";
      const problem = annotationTextProblem(kind, body.text);
      if (problem) return Response.json({ error: problem }, { status: 400 });

      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      // A note or task may belong to one marked spot on this photo. The spot is one
      // of the photo's own saved box marks, identified by that mark's own geometry,
      // so a browser can never attach an entry to another photo's spot or to a spot
      // that is no longer on this photo.
      const spotProblem = spotKeyProblem(body.spot_id, found.photo.overlay);
      const spotId = typeof body.spot_id === "string" ? body.spot_id.trim() : "";
      if (spotProblem) return Response.json({ error: spotProblem }, { status: 400 });

      const existing = await entities.RoomPhotoNoteTask.count({ photo_id: found.photo.id });
      if ((existing || 0) >= MAX_ANNOTATIONS_PER_PHOTO) {
        return Response.json(
          { error: "This photo already has as many notes and tasks as it can hold." },
          { status: 400 }
        );
      }

      // A task's optional notes and assignee are validated before anything is
      // written; the assignee must be on the active staff roster, and their name
      // is copied from that record rather than taken from the browser.
      let taskNotes = "";
      let assignee = null;
      if (kind === "task") {
        const notesProblem = taskNotesProblem(body.notes);
        if (notesProblem) return Response.json({ error: notesProblem }, { status: 400 });
        taskNotes = typeof body.notes === "string" ? body.notes.trim() : "";
        if (body.assignee_id) {
          assignee = assignableStaff(employees, body.assignee_id);
          if (!assignee) {
            return Response.json({ error: "That person is not on the active staff list." }, { status: 400 });
          }
        }
      }

      const roomFile = await ensurePhotoRoomFile(entities, found.photo);
      // Project and room come from the displayed photo record, never from a picker.
      const created = await entities.RoomPhotoNoteTask.create({
        photo_id: found.photo.id,
        project_id: found.photo.project_id,
        project_name: found.photo.project_name || "",
        room_name: found.photo.room_name || "",
        kind,
        text: body.text.trim(),
        done: false,
        author_name: text(user.full_name, 120) || normalizeEmail(user.email),
        author_email: normalizeEmail(user.email),
        notes: taskNotes,
        assignee_id: assignee?.id || "",
        assignee_name: assignee?.name || "",
        // Whoever assigned it is never pushed a notification about their own action.
        assigned_by_email: assignee ? normalizeEmail(user.email) : "",
        // Sharing a note with the client stays an admin decision: anyone else's
        // note is saved internal, whatever the browser sends.
        is_visible_to_client: kind === "note" && decision.isAdmin && body.is_visible_to_client === true,
        ...(spotId ? { spot_id: spotId } : {}),
      });

      // Prove the spot reference was actually kept before reporting success. If the
      // stored record cannot carry it, the row is removed again, so an entry can
      // never come back as a whole-photo note that belongs somewhere else.
      let kept = created;
      if (spotId) {
        kept = await annotationById(created.id);
        if ((kept?.spot_id || "") !== spotId) {
          await entities.RoomPhotoNoteTask.delete(created.id);
          return Response.json(
            {
              error:
                "This photo's notes cannot keep a marked spot yet, so nothing was saved. Nothing else changed.",
            },
            { status: 409 }
          );
        }
      }

      // The person it is assigned to must find it on their own list, so the Task
      // is written before this reports success. If it cannot be written, the
      // picture task is removed again rather than left invisible to its assignee.
      if (kind === "task" && kept?.assignee_id) {
        let mirror;
        try {
          mirror = await entities.Task.create(imageTaskPayload(kept, found.photo, roomFile));
          await verifyPictureTask(entities, mirror.id, roomFile, found.photo);
          await entities.RoomPhotoNoteTask.update(kept.id, { task_id: mirror.id });
          kept = { ...kept, task_id: mirror.id };
          await notifyAssignee(kept, found.photo, mirror.id);
        } catch (mirrorError) {
          if (mirror?.id) await entities.Task.delete(mirror.id);
          await entities.RoomPhotoNoteTask.delete(kept.id);
          throw mirrorError;
        }
      }

      return Response.json({ allowed: true, annotation: publicAnnotation(kept) });
    }

    if (action === "toggle_photo_task") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const row = await annotationById(body.annotation_id);
      if (!row || row.kind !== "task" || !annotationBelongsToPhoto(row, found.photo.id)) {
        return Response.json({ error: "Task not found" }, { status: 404 });
      }
      if (decision.assignedOnly && row.assignee_id !== decision.employeeId) {
        return Response.json({ error: "That task is not yours." }, { status: 403 });
      }

      const done = !!body.done;
      const updated = await entities.RoomPhotoNoteTask.update(row.id, {
        done,
        completed_at: done ? new Date().toISOString() : null,
        completed_by_name: done ? text(user.full_name, 120) || normalizeEmail(user.email) : "",
      });

      // Checking it off on the picture checks it off on the person's task list too.
      if (updated?.task_id) {
        await entities.Task
          .update(updated.task_id, {
            status: done ? "completed" : "todo",
            completed_at: done ? new Date().toISOString() : "",
            completed_by: done ? text(user.full_name, 120) || normalizeEmail(user.email) : "",
          })
          .catch(() => {});
      }

      return Response.json({ allowed: true, annotation: publicAnnotation(updated) });
    }

    // A task's own notes and assignee: edit, reassign or clear. The task's title,
    // its author and its checkbox are untouched by this, and only an active staff
    // member can ever be assigned.
    if (action === "update_photo_task") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const row = await annotationById(body.annotation_id);
      if (!row || row.kind !== "task" || !annotationBelongsToPhoto(row, found.photo.id)) {
        return Response.json({ error: "Task not found" }, { status: 404 });
      }

      const patch = {};
      if ("notes" in body) {
        const notesProblem = taskNotesProblem(body.notes);
        if (notesProblem) return Response.json({ error: notesProblem }, { status: 400 });
        patch.notes = typeof body.notes === "string" ? body.notes.trim() : "";
      }
      if ("assignee_id" in body) {
        const requested = typeof body.assignee_id === "string" ? body.assignee_id.trim() : "";
        if (!requested) {
          patch.assignee_id = "";
          patch.assignee_name = "";
        } else {
          const person = assignableStaff(employees, requested);
          if (!person) {
            return Response.json({ error: "That person is not on the active staff list." }, { status: 400 });
          }
          patch.assignee_id = person.id;
          patch.assignee_name = person.name;
          // Whoever assigned it is never pushed a notification about their own action.
          patch.assigned_by_email = normalizeEmail(user.email);
        }
      }
      if (Object.keys(patch).length === 0) {
        return Response.json({ error: "Nothing to save." }, { status: 400 });
      }

      const updated = await entities.RoomPhotoNoteTask.update(row.id, patch);

      // Keep the person's own task list in step: a new assignee gets the task,
      // a changed one moves it, and clearing the assignee takes it back off.
      if (updated.kind === "task") {
        if (updated.assignee_id) {
          if (updated.task_id) {
            await entities.Task
              .update(updated.task_id, {
                title: text(updated.text, 200) || "Picture task",
                description: text(updated.notes, 2000) || "",
                assigned_to: updated.assignee_name || "",
                assigned_to_email: staffEmail(updated.assignee_id),
              })
              .catch(() => {});
          } else {
            const roomFile = await ensurePhotoRoomFile(entities, found.photo);
            const mirror = await entities.Task.create(imageTaskPayload(updated, found.photo, roomFile));
            try {
              await verifyPictureTask(entities, mirror.id, roomFile, found.photo);
              await entities.RoomPhotoNoteTask.update(updated.id, { task_id: mirror.id });
            } catch (error) {
              await entities.Task.delete(mirror.id);
              throw error;
            }
            updated.task_id = mirror.id;
          }
        } else if (updated.task_id) {
          const gone = updated.task_id;
          await entities.Task.delete(gone).catch(() => {});
          await entities.Notification.deleteMany({ action: `task:${gone}` }).catch(() => {});
          await entities.RoomPhotoNoteTask.update(updated.id, { task_id: "" });
          updated.task_id = "";
        }
        // Handing it to someone new puts it in their bell right away.
        if (updated.assignee_id && updated.task_id && updated.assignee_id !== row.assignee_id) {
          await notifyAssignee(updated, found.photo, updated.task_id);
        }
      }

      return Response.json({ allowed: true, annotation: publicAnnotation(updated) });
    }

    if (action === "delete_photo_annotation") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const row = await annotationById(body.annotation_id);
      if (!row || !annotationBelongsToPhoto(row, found.photo.id)) {
        return Response.json({ error: "Note or task not found" }, { status: 404 });
      }
      if (!mayRemoveAnnotation(row, { email: user.email, isAdmin: decision.isAdmin })) {
        return Response.json(
          { error: "Only the person who wrote this or an admin can remove it." },
          { status: 403 }
        );
      }

      // The task on the person's list, and its bell notice, go with the annotation
      // they mirror — nothing is left pointing at something that is gone.
      if (row.task_id) {
        await entities.Task.delete(row.task_id).catch(() => {});
        await entities.Notification.deleteMany({ action: `task:${row.task_id}` }).catch(() => {});
      }

      await entities.RoomPhotoNoteTask.delete(row.id);
      return Response.json({ allowed: true, deleted: true });
    }

    // action === "delete"
    const photo = await photoById(body.photo_id);
    if (!photo) return Response.json({ error: "Photo not found" }, { status: 404 });
    if (!mayEdit(photo)) {
      return Response.json({ error: "Only the person who added this photo or an admin can delete it." }, { status: 403 });
    }
    // Removing the picture removes the tasks it put on people's lists, so none of
    // them is left pointing at a picture that no longer exists.
    const attached = await entities.RoomPhotoNoteTask
      .filter({ photo_id: photo.id }, { limit: MAX_ANNOTATIONS_PER_PHOTO })
      .catch(() => ({ items: [] }));
    const doomed = (attached?.items || []).map((row) => row?.task_id).filter(Boolean);
    await Promise.all(doomed.map((id) => entities.Task.delete(id).catch(() => {})));
    if (doomed.length) {
      await entities.Notification
        .deleteMany({ action: { $in: doomed.map((id) => `task:${id}`) } })
        .catch(() => {});
    }

    await entities.RoomOnsiteImage.delete(photo.id);
    await entities.RoomFile.deleteMany({ onsite_photo_id: photo.id, is_onsite_reference: true });
    return Response.json({ allowed: true, deleted: true });
  } catch (error) {
    console.error("Room onsite photos failed:", error);
    return Response.json({ error: error.message }, { status: error.status === 401 ? 401 : 500 });
  }
}