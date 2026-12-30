import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { isOwner } from "../../shared/ownerAccess.ts";

// What each entity is searched on. `title` is the field shown as the hit's name.
const STAFF_TARGETS = [
  { entity: "Project", title: "project_name", fields: ["project_name", "notes", "address", "client_name", "next_action"] },
  { entity: "ProductionItem", title: "name", fields: ["name", "notes", "room_name", "project_name", "wood_type", "finish"] },
  { entity: "RoomFile", title: "file_name", fields: ["file_name", "label", "room_name", "project_name"] },
  { entity: "JobMeasurement", title: "file_name", fields: ["file_name", "label", "notes", "project_name"] },
  { entity: "PickupItem", title: "title", fields: ["title", "notes", "room_name", "project_name", "wood_type", "finish"] },
  { entity: "MissingItem", title: "item_description", fields: ["item_description", "cabinet_name", "room_name", "project_name", "production_item_name"] },
  { entity: "Task", title: "title", fields: ["title", "description", "notes", "room_name", "project_name"] },
  { entity: "RoomNote", title: "room_name", fields: ["note_text", "room_name", "project_name"] },
  { entity: "RoomPhotoNoteTask", title: "text", fields: ["text", "notes", "room_name", "project_name"] },
  { entity: "ClientTask", title: "title", fields: ["title", "description", "room_name", "project_name"] },
  { entity: "PortalNote", title: "note_text", fields: ["note_text"] },
  { entity: "ProjectOrder", title: "project_name", fields: ["notes", "project_name"] },
  { entity: "PurchaseOrder", title: "order_number", fields: ["order_number", "supplier", "notes"] },
  { entity: "Inventory", title: "name", fields: ["name", "item_sku", "category", "notes"] },
  { entity: "Supplier", title: "name", fields: ["name", "contact_name", "email", "notes"] },
  { entity: "Contact", title: "name", fields: ["name", "company_tag", "email", "notes"] },
  { entity: "Bid", title: "project_name", fields: ["project_name", "client_name", "address"] },
  { entity: "SOP", title: "title", fields: ["title", "description", "category"] },
  { entity: "ShopZoneSOP", title: "title", fields: ["title", "overview", "zone_name"] },
  { entity: "Document", title: "name", fields: ["name", "description"] },
  { entity: "TimelineEvent", title: "event_name", fields: ["event_name", "project_name"] },
  { entity: "InstallAppointment", title: "project_name", fields: ["project_name", "client_name", "address"] },
  { entity: "DeliveryAppointment", title: "project_name", fields: ["project_name", "client_name", "address", "notes"] },
  { entity: "DesignMeeting", title: "project_name", fields: ["project_name", "client_name", "notes"] },
  { entity: "GeneralMeeting", title: "title", fields: ["title", "description", "location"] },
  { entity: "MeetingTask", title: "task", fields: ["task", "assignee"] },
  { entity: "DailyNote", title: "label", fields: ["content", "label"] },
  { entity: "WeeklyTopic", title: "label", fields: ["label", "notes"] },
  { entity: "Training", title: "title", fields: ["title", "description"] },
];

const OWNER_TARGETS = [
  { entity: "Employee", title: "full_name", fields: ["full_name", "email", "position", "department"] },
  { entity: "TimeEntry", title: "employee_name", fields: ["employee_name", "project_name", "notes"] },
  { entity: "InvoiceRecord", title: "project_name", fields: ["project_name", "notes", "invoice_number"] },
  { entity: "FinancialEntry", title: "description", fields: ["description", "notes", "category"] },
  { entity: "Vacation", title: "employee_name", fields: ["employee_name", "notes"] },
  { entity: "MistakeReport", title: "description", fields: ["description", "notes"] },
  { entity: "Struggle", title: "description", fields: ["description", "notes"] },
  { entity: "ProjectEmail", title: "subject", fields: ["subject", "snippet", "from_email"] },
];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const text = (value) => (typeof value === "string" ? value : "");

const snippetFor = (record, fields, term) => {
  const needle = term.toLowerCase();
  for (const field of fields) {
    const value = text(record?.[field]);
    if (!value) continue;
    const at = value.toLowerCase().indexOf(needle);
    if (at < 0) continue;
    const start = Math.max(0, at - 60);
    const end = Math.min(value.length, at + term.length + 80);
    return `${start > 0 ? "…" : ""}${value.slice(start, end).trim()}${end < value.length ? "…" : ""}`;
  }
  return "";
};

async function searchTarget(base44, target, term, projectId) {
  // The platform's $regex is case-sensitive, so every search opts into "i".
  const rx = { $regex: escapeRegex(term), $options: "i" };
  const query = target.fields.length === 1
    ? { [target.fields[0]]: rx }
    : { $or: target.fields.map((field) => ({ [field]: rx })) };
  if (projectId && target.entity !== "Project") query.project_id = projectId;

  try {
    const page = await base44.entities[target.entity].filter(query, { limit: 6 });
    return (page?.items || []).map((record) => ({
      entity: target.entity,
      record_id: record.id,
      title: text(record?.[target.title]) || text(record?.name) || target.entity,
      project_name: text(record?.project_name),
      room_name: text(record?.room_name),
      snippet: snippetFor(record, target.fields, term),
    }));
  } catch {
    // An entity this caller may not read is simply skipped.
    return [];
  }
}

// The PDFs and drawings stored for a project, so the assistant knows exactly
// which file to hand to readPdfForAssistant next.
async function projectFiles(base44, projectId) {
  const [roomFiles, measurements, cards, project] = await Promise.allSettled([
    base44.entities.RoomFile.filter({ project_id: projectId, file_type: "pdf" }, { limit: 40 }),
    base44.entities.JobMeasurement.filter({ project_id: projectId, file_type: "pdf" }, { limit: 40 }),
    base44.entities.ProductionItem.filter({ project_id: projectId }, { limit: 100 }),
    base44.entities.Project.get(projectId),
  ]);

  const files = [];
  const push = (entity_name, record_id, file_name, extra = {}) => {
    const name = text(file_name);
    if (name) files.push({ entity_name, record_id, file_name: name, ...extra });
  };

  if (roomFiles.status === "fulfilled") {
    for (const file of roomFiles.value?.items || []) {
      push("RoomFile", file.id, file.file_name, { room_name: text(file.room_name), label: text(file.label) });
    }
  }
  if (measurements.status === "fulfilled") {
    for (const file of measurements.value?.items || []) {
      push("JobMeasurement", file.id, file.file_name, { label: text(file.label) });
    }
  }
  if (cards.status === "fulfilled") {
    for (const card of cards.value?.items || []) {
      for (const file of card.files || []) push("ProductionItem", card.id, file?.name, { room_name: text(card.room_name), card: text(card.name) });
    }
  }
  if (project.status === "fulfilled") {
    for (const file of project.value?.files || []) push("Project", projectId, file?.name, { room_name: text(file?.room_name) });
  }

  const seen = new Set();
  return files.filter((file) => {
    const key = `${file.entity_name}:${file.record_id}:${file.file_name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 60);
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((error) => (error.status === 401 ? null : Promise.reject(error)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const term = text(body?.term).trim().slice(0, 120);
    const projectId = text(body?.project_id).trim();
    if (term.length < 2 && !projectId) {
      return Response.json({ error: "Give a search term of at least 2 characters, or a project_id." }, { status: 400 });
    }

    const targets = [...STAFF_TARGETS, ...(isOwner(user) ? OWNER_TARGETS : [])];
    const results = term.length >= 2
      ? await Promise.all(targets.map((target) => searchTarget(base44, target, term, projectId)))
      : [];

    const hits = results.flat();
    // Reading every project's file list would be wasteful: follow the projects
    // the search actually landed on, or the one project the caller named.
    const projectIds = projectId
      ? [projectId]
      : [...new Set(hits.filter((hit) => hit.entity === "Project").map((hit) => hit.record_id))].slice(0, 3);

    const pdfLists = await Promise.all(projectIds.map((id) => projectFiles(base44, id)));
    const pdfFiles = pdfLists.flat().filter((file) => /\.pdf$/i.test(file.file_name));

    return Response.json({
      term,
      project_id: projectId || null,
      hit_count: hits.length,
      hits: hits.slice(0, 80),
      pdf_files: pdfFiles.slice(0, 40),
      note: pdfFiles.length
        ? "Read a specific PDF with readPdfForAssistant using its entity_name and record_id."
        : "No PDFs were found for the projects this search landed on.",
    });
  } catch (error) {
    if (error.status === 429) {
      const { headers } = error.originalError?.response ?? error.response ?? error;
      return Response.json({ error: error.message }, { status: 429, headers: { "Retry-After": headers?.get?.("retry-after") ?? "60" } });
    }
    return Response.json({ error: error.message }, { status: 500 });
  }
}