import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import {
  MISSING_STATUSES,
  PICKUP_STAGES,
  detailPatch,
  itemScopeProblem,
  missingStatusPatch,
  pickupStatusPatch,
  staffEditDecision,
} from "../../shared/itemEditAccess.js";

// The one server-side capability for editing a Pickup / Missing item's own
// details and status.
//
// The caller's identity comes from the session, the item and its project/room
// come from the record itself, and only allowlisted fields are written. Admins
// keep exactly the behavior they had; other signed-in shop staff get these two
// narrow powers and nothing else — no card creation, deletion, stage moves or
// send-to-production, and no access to another project's work.

const ACTIONS = ["capability", "save_details", "set_status"];

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "";
    if (!ACTIONS.includes(action)) return Response.json({ error: "Unknown action" }, { status: 400 });

    if (!user) {
      return Response.json(
        { allowed: false, canEdit: false, error: "Sign in to edit pickup or missing items." },
        { status: action === "capability" ? 200 : 401 }
      );
    }

    const [employees, portalRows] = await Promise.all([
      base44.asServiceRole.entities.Employee.list("-created_date", 500),
      base44.asServiceRole.entities.ClientPortalSettings.list("-created_date", 500),
    ]);

    const decision = staffEditDecision({
      user,
      employees: employees || [],
      portalEmails: (portalRows || []).map((row) => row?.client_email),
    });

    if (action === "capability") {
      // A read-only answer for the screens that decide which controls to show.
      return Response.json({
        allowed: !!decision.allowed,
        canEdit: !!decision.allowed,
        isAdmin: !!decision.isAdmin,
        reason: decision.reason || "",
      });
    }

    if (!decision.allowed) {
      return Response.json(
        { allowed: false, canEdit: false, error: decision.reason },
        { status: decision.status || 403 }
      );
    }

    const source = body?.source === "pickup" ? "pickup" : body?.source === "missing" ? "missing" : "";
    if (!source) return Response.json({ error: "Unknown item type." }, { status: 400 });

    // Reads run through the caller's OWN client, so this gate can only ever narrow:
    // if this person cannot read the item or its project, the edit stops. Admins
    // read through the service role exactly as before.
    const reader = decision.isAdmin ? base44.asServiceRole.entities : base44.entities;
    const writer = base44.asServiceRole.entities;

    const entity = source === "missing" ? writer.MissingItem : writer.PickupItem;
    const readEntity = source === "missing" ? reader.MissingItem : reader.PickupItem;

    const itemId = text(body?.item_id, 80);
    if (!itemId) return Response.json({ error: "Item not found." }, { status: 400 });

    const item = await readEntity
      .get(itemId)
      .catch((e) => (e.status === 404 || e.status === 403 ? null : Promise.reject(e)));
    if (!item) return Response.json({ error: "Item not found." }, { status: 404 });

    // The caller's own access to THIS project decides the edit. The room check
    // below only proves the item sits in one of that project's rooms; it never
    // stands in for project access.
    let project = null;
    if (item.project_id) {
      project = await reader.Project
        .get(item.project_id)
        .catch((e) => (e.status === 404 || e.status === 403 ? null : Promise.reject(e)));
      if (!project) {
        return Response.json(
          { error: "You do not have access to this item's project." },
          { status: 403 }
        );
      }
    } else if (item.project_name) {
      // A report written straight from a production card only ever carried the job's
      // NAME. Look that project up so the item can still be edited, instead of
      // refusing every status change on it.
      const named = await reader.Project
        .filter({ project_name: item.project_name }, { limit: 5 })
        .catch(() => null);
      project = (named?.items || [])[0] || null;
    }

    // Rooms already used by this project's production cards count as part of it,
    // the same way the onsite photo gate decides it.
    let cardRooms = [];
    if (project) {
      const cards = await writer.ProductionItem.filter(
        { project_id: project.id },
        { limit: 500 }
      );
      cardRooms = (cards?.items || []).map((card) => card.room_name).filter(Boolean);
    }

    // The resolved project stands in for a legacy record's missing project id, so the
    // room check below decides access exactly as it does for a linked record.
    const scopeItem = project && !item.project_id ? { ...item, project_id: project.id } : item;
    let scopeProblem = itemScopeProblem({ item: scopeItem, project, source, cardRooms });
    // Admins manage every record in the app; a legacy item saved without any project
    // link is not a reason to refuse them. Staff keep the full project + room gate.
    if (scopeProblem && !item.project_id && decision.isAdmin) scopeProblem = null;
    if (scopeProblem) {
      return Response.json({ error: scopeProblem }, { status: project ? 403 : 404 });
    }

    const actorName = decision.name || text(user.full_name, 120) || String(user.email || "").trim();
    const today = new Date().toISOString().split("T")[0];

    if (action === "save_details") {
      const { patch, error } = detailPatch(source, body?.patch);
      if (error) return Response.json({ error }, { status: 400 });

      // Only this record's own fields; its card link, stage, archive state, audit
      // fields and identifiers are never part of the patch.
      await entity.update(item.id, patch);
      return Response.json({ result: "updated", patch });
    }

    // action === "set_status"
    const requested = text(body?.status, 40);
    const patch =
      source === "missing" ? missingStatusPatch(requested, actorName, today) : pickupStatusPatch(requested);

    if (!patch) {
      const allowed = source === "missing" ? MISSING_STATUSES : PICKUP_STAGES;
      return Response.json(
        { error: `status must be one of: ${allowed.join(", ")}` },
        { status: 400 }
      );
    }

    await entity.update(item.id, patch);
    return Response.json({ result: "updated", status: requested });
  } catch (error) {
    console.error("Pickup / missing item edit failed:", error);
    return Response.json({ error: error.message }, { status: error.status === 401 ? 401 : 500 });
  }
}