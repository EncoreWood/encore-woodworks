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
  staffDecision,
} from "../../shared/roomOnsiteAccess.js";
import {
  MAX_ANNOTATIONS_PER_PHOTO,
  annotationBelongsToPhoto,
  annotationTextProblem,
  assignableStaff,
  countAnnotations,
  mayRemoveAnnotation,
  normalizeOverlay,
  overlayProblem,
  publicAnnotation,
  sortAnnotations,
  staffDirectory,
  taskNotesProblem,
} from "../../shared/roomPhotoNotes.js";

// Jobsite (onsite) photos are homeowner property, so every action runs through
// this function: the caller is checked against the app's own staff roster and
// Shop Production permission, the photo's project and room are re-verified, and
// the private file reference never leaves the server. The entity itself is
// admin-only, so no signed-in user can read photos or file uris directly.

const ACTIONS = [
  "list",
  "create",
  "sign",
  "link",
  "delete",
  "photo_notes",
  "photo_overlay",
  "save_photo_overlay",
  "add_photo_note",
  "add_photo_task",
  "toggle_photo_task",
  "update_photo_task",
  "delete_photo_annotation",
];
const SIGNED_URL_TTL = 900;

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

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

    const decision = staffDecision({
      user,
      employees: employees || [],
      portalEmails: (portalRows || []).map((row) => row?.client_email),
    });
    if (!decision.allowed) {
      return Response.json({ allowed: false, reason: decision.reason }, { status: decision.status || 403 });
    }

    const entities = base44.asServiceRole.entities;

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
      });
    }

    // ---- Saved markup on one photo ----------------------------------------
    // Staff markup is stored on the photo record itself, in image-relative
    // coordinates. The original file is never touched, and the saved revision is
    // returned so a second editor can never silently overwrite newer marks.

    if (action === "photo_overlay") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      return Response.json({
        allowed: true,
        photo_id: found.photo.id,
        overlay: Array.isArray(found.photo.overlay) ? found.photo.overlay : [],
        rev: Number(found.photo.overlay_rev) || 0,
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
      // Only the markup fields are written: the private file reference, the links
      // and every other field on the photo stay exactly as they were.
      const updated = await entities.RoomOnsiteImage.update(found.photo.id, {
        overlay,
        overlay_rev: current + 1,
      });
      return Response.json({
        allowed: true,
        overlay: Array.isArray(updated?.overlay) ? updated.overlay : overlay,
        rev: current + 1,
      });
    }

    if (action === "add_photo_note" || action === "add_photo_task") {
      const kind = action === "add_photo_note" ? "note" : "task";
      const problem = annotationTextProblem(kind, body.text);
      if (problem) return Response.json({ error: problem }, { status: 400 });

      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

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

      // Project and room come from the photo record, never from the caller.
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
      });
      return Response.json({ allowed: true, annotation: publicAnnotation(created) });
    }

    if (action === "toggle_photo_task") {
      const found = await annotationPhoto(body);
      if (found.error) return Response.json({ error: found.error }, { status: found.status });

      const row = await annotationById(body.annotation_id);
      if (!row || row.kind !== "task" || !annotationBelongsToPhoto(row, found.photo.id)) {
        return Response.json({ error: "Task not found" }, { status: 404 });
      }

      const done = !!body.done;
      const updated = await entities.RoomPhotoNoteTask.update(row.id, {
        done,
        completed_at: done ? new Date().toISOString() : null,
        completed_by_name: done ? text(user.full_name, 120) || normalizeEmail(user.email) : "",
      });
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
        }
      }
      if (Object.keys(patch).length === 0) {
        return Response.json({ error: "Nothing to save." }, { status: 400 });
      }

      const updated = await entities.RoomPhotoNoteTask.update(row.id, patch);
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

      await entities.RoomPhotoNoteTask.delete(row.id);
      return Response.json({ allowed: true, deleted: true });
    }

    // action === "delete"
    const photo = await photoById(body.photo_id);
    if (!photo) return Response.json({ error: "Photo not found" }, { status: 404 });
    if (!mayEdit(photo)) {
      return Response.json({ error: "Only the person who added this photo or an admin can delete it." }, { status: 403 });
    }
    await entities.RoomOnsiteImage.delete(photo.id);
    return Response.json({ allowed: true, deleted: true });
  } catch (error) {
    console.error("Room onsite photos failed:", error);
    return Response.json({ error: error.message }, { status: error.status === 401 ? 401 : 500 });
  }
}