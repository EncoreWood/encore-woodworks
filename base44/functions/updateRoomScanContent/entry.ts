import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { scanStaffDecision } from "../../shared/roomOnsiteAccess.js";

// Photos, notes and wall markers on a room scan are editable by every shop staff
// member, on any scan, but never by a client portal account — and both sign in
// with the same "user" role, so a role rule cannot tell them apart. This function
// is the server-side gate: the caller is checked against the app's own staff
// roster with portal emails excluded, and only these content fields are written,
// so a scan's measurements, job and ownership can never be changed through it.

const MAX_PHOTOS = 60;
const MAX_MARKERS = 300;
const MARKER_TYPES = ["outlet", "switch", "light", "water", "drain", "gas", "other"];

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100) / 100) : 0;
};

const cleanPhoto = (photo) => ({
  id: str(photo?.id, 80),
  uri: str(photo?.uri, 400),
  name: str(photo?.name, 200),
  caption: str(photo?.caption, 300),
  uploaded_by: str(photo?.uploaded_by, 120),
  uploaded_at: str(photo?.uploaded_at, 40),
});

const cleanMarker = (marker) => ({
  id: str(marker?.id, 80),
  type: MARKER_TYPES.includes(marker?.type) ? marker.type : "other",
  wall_id: str(marker?.wall_id, 80),
  wall_index: Number.isFinite(Number(marker?.wall_index)) ? Math.max(0, Math.round(Number(marker.wall_index))) : 0,
  offset_in: num(marker?.offset_in),
  height_in: num(marker?.height_in),
  gang: [1, 2, 3].includes(Number(marker?.gang)) ? Number(marker.gang) : 1,
  valves: marker?.valves === "single" ? "single" : "pair",
  pipe_size_in: Number(marker?.pipe_size_in) === 2 ? 2 : 1.5,
  note: str(marker?.note, 400),
  created_by: str(marker?.created_by, 120),
  created_at: str(marker?.created_at, 40),
});

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const scanId = str(body?.scan_id, 80);
    if (!scanId) return Response.json({ error: "scan_id is required" }, { status: 400 });

    const patch = {};
    if (Array.isArray(body?.photos)) {
      patch.photos = body.photos.slice(0, MAX_PHOTOS).map(cleanPhoto).filter((photo) => photo.uri);
    }
    if (Array.isArray(body?.markers)) {
      patch.markers = body.markers.slice(0, MAX_MARKERS).map(cleanMarker).filter((marker) => marker.id);
    }
    if (typeof body?.notes === "string") {
      patch.notes = body.notes.slice(0, 8000);
      patch.notes_edited_by =
        str(body?.notes_edited_by, 120) || str(user?.full_name || user?.email, 120);
      patch.notes_edited_at = str(body?.notes_edited_at, 40) || new Date().toISOString();
    }
    if (!Object.keys(patch).length) {
      return Response.json({ error: "Nothing to update" }, { status: 400 });
    }

    const [employees, portalRows] = await Promise.all([
      base44.asServiceRole.entities.Employee.list("-created_date", 500),
      base44.asServiceRole.entities.ClientPortalSettings.list("-created_date", 500),
    ]);
    const decision = scanStaffDecision({
      user,
      employees: employees || [],
      portalEmails: (portalRows || []).map((row) => row?.client_email),
    });
    if (!decision.allowed) {
      return Response.json({ error: decision.reason }, { status: decision.status || 403 });
    }

    const scan = await base44.asServiceRole.entities.RoomScan.get(scanId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!scan) return Response.json({ error: "Scan not found" }, { status: 404 });

    const updated = await base44.asServiceRole.entities.RoomScan.update(scanId, patch);
    return Response.json({
      ok: true,
      photos: updated?.photos || [],
      notes: updated?.notes || "",
      notes_edited_by: updated?.notes_edited_by || "",
      notes_edited_at: updated?.notes_edited_at || "",
      markers: updated?.markers || [],
    });
  } catch (error) {
    if (error.status === 429) {
      const { headers } = error.originalError?.response ?? error.response ?? error;
      return Response.json(
        { error: error.message },
        { status: 429, headers: { "Retry-After": headers?.get?.("retry-after") ?? "60" } }
      );
    }
    return Response.json({ error: error.message }, { status: 500 });
  }
}