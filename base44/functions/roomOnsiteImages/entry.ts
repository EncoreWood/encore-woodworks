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

// Jobsite (onsite) photos are homeowner property, so every action runs through
// this function: the caller is checked against the app's own staff roster and
// Shop Production permission, the photo's project and room are re-verified, and
// the private file reference never leaves the server. The entity itself is
// admin-only, so no signed-in user can read photos or file uris directly.

const ACTIONS = ["list", "create", "sign", "link", "delete"];
const SIGNED_URL_TTL = 900;

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const publicPhoto = (photo) => ({
  id: photo.id,
  file_name: photo.file_name || "",
  caption: photo.caption || "",
  uploaded_by_name: photo.uploaded_by_name || "",
  uploaded_by_email: photo.uploaded_by_email || "",
  created_date: photo.created_date || null,
  linked_items: Array.isArray(photo.linked_items) ? photo.linked_items : [],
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
      return Response.json({ allowed: true, photos: photos.map(publicPhoto) });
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