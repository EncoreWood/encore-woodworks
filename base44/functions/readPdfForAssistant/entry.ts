import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import { collectPdfFiles, nameFromUrl, pickPdf, storageRefProblem } from "./pdfFiles.ts";

// Same rule as AIAssistant.jsx: one person is the owner, everyone else is staff.
const OWNER_EMAIL = "ben@encorewood.com";
const OWNER_NAME = "ben ivie";

// What staff may read a PDF from. Anything not listed is refused, so an
// operational question can never become a look at pay, reviews or chats.
const STAFF_ENTITIES = new Set([
  "Project",
  "ProjectChecklistItem",
  "RoomFile",
  "RoomNote",
  "RoomProductionPlanning",
  "JobMeasurement",
  "TimelineEvent",
  "DailyNote",
  "WeeklyTopic",
  "Proposal",
  "ProductionItem",
  "MissingItem",
  "PickupItem",
  "SOP",
  "ShopZoneSOP",
  "Task",
  "MeetingTask",
  "DeliveryAppointment",
  "InstallAppointment",
  "DesignMeeting",
  "GeneralMeeting",
  "CompanyHoliday",
  "Bid",
  "BidCategory",
  "Inventory",
  "InventoryRequest",
  "PurchaseOrder",
  "Supplier",
  "ProjectOrder",
  "Contact",
  "Document",
]);

// Named on purpose so the refusal is explicit even if one is ever added above.
const STAFF_BLOCKED = new Set([
  "Employee",
  "User",
  "TimeEntry",
  "TimeEditRequest",
  "InvoiceRecord",
  "InvoiceTemplate",
  "ProductionChatMessage",
  "ChatMessage",
  "ChatFolder",
  "ProposalTemplate",
  "ProjectEmail",
  "RoomOnsiteImage",
  "EmployeeReview",
  "ReviewQuestion",
  "EvaluationAssignment",
  "EvaluationResponse",
  "EvaluationTemplate",
  "TrainingResult",
  "FinancialEntry",
  "BillingItem",
  "MistakeReport",
  "Struggle",
  "Vacation",
]);

const isOwner = (user) => {
  const email = (user?.email || "").trim().toLowerCase();
  const name = (user?.full_name || user?.name || "").trim().toLowerCase();
  return email === OWNER_EMAIL || (name === OWNER_NAME && user?.role === "admin");
};

const cleanName = (value) => (typeof value === "string" ? value.trim().slice(0, 200) : "");

function buildPrompt({ question, fileName, source }) {
  return [
    "You are reading a PDF that is stored in Encore Woodworks' Craft Pro records.",
    `File: "${fileName}" (from ${source}).`,
    "Read the PDF itself and answer using only what it actually contains.",
    "Never guess or fill gaps: if the PDF does not show the answer, say so plainly.",
    "Quote exact numbers, dimensions, quantities, dates, materials, names and part numbers as written.",
    "",
    question
      ? `Question: ${question}`
      : "Give a thorough, accurate summary: what this document is, and every key detail it states (numbers, dimensions, quantities, dates, materials, names). Use short headed sections or bullets where that helps.",
  ].join("\n");
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((error) => (error.status === 401 ? null : Promise.reject(error)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const owner = isOwner(user);
    const appId = secrets.get("BASE44_APP_ID");
    const question = typeof body?.question === "string" ? body.question.trim().slice(0, 2000) : "";

    let fileUrl = "";
    let fileName = "";
    let source = "";

    const uploadedUrl = typeof body?.uploaded_file_url === "string" ? body.uploaded_file_url.trim() : "";

    if (uploadedUrl) {
      const problem = storageRefProblem(uploadedUrl, appId);
      if (problem) return Response.json({ error: problem }, { status: 400 });
      fileUrl = uploadedUrl;
      fileName = cleanName(body?.file_name) || nameFromUrl(uploadedUrl);
      source = "chat attachment";
    } else {
      const entityName = typeof body?.entity_name === "string" ? body.entity_name.trim() : "";
      const recordId = typeof body?.record_id === "string" ? body.record_id.trim() : "";
      if (!entityName || !recordId) {
        return Response.json(
          { error: "Send either an uploaded_file_url, or an entity_name with record_id." },
          { status: 400 }
        );
      }
      if (!owner && (STAFF_BLOCKED.has(entityName) || !STAFF_ENTITIES.has(entityName))) {
        return Response.json(
          { error: "Staff can only read PDFs from project and shop records." },
          { status: 403 }
        );
      }

      const store = base44.entities?.[entityName];
      if (!store || typeof store.get !== "function") {
        return Response.json({ error: "That record type can't be read." }, { status: 400 });
      }

      // Always the caller's own token, never the service role: the entity's own
      // access rules still decide what this person may see.
      const record = await store.get(recordId).catch((error) => (error.status === 404 ? null : Promise.reject(error)));
      if (!record) {
        return Response.json({ error: "That record was not found, or you don't have access to it." }, { status: 404 });
      }

      const pdfs = collectPdfFiles(record);
      if (!pdfs.length) {
        return Response.json({ success: false, error: "No PDF is attached to that record." }, { status: 404 });
      }

      const picked = pickPdf(pdfs, { fileName: body?.file_name, fileUrl: body?.file_url });
      if (picked.error) return Response.json({ error: picked.error }, { status: 400 });
      if (!picked.file) {
        return Response.json({
          success: false,
          needs_file: true,
          source: entityName,
          message: `That record has ${pdfs.length} PDFs. Ask which one to read, then send its file_name.`,
          files: pdfs.map((pdf) => pdf.name),
        });
      }

      fileUrl = picked.file.url;
      fileName = picked.file.name;
      source = `${entityName} record`;
    }

    // A private storage reference has to be signed before the model can fetch it,
    // and only the owner is allowed that.
    if (!/^https?:\/\//i.test(fileUrl)) {
      if (!owner) return Response.json({ error: "That file is private." }, { status: 403 });
      const signed = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
        file_uri: fileUrl,
        expires_in: 900,
      });
      fileUrl = signed?.signed_url || "";
      if (!fileUrl) return Response.json({ error: "That file couldn't be opened." }, { status: 500 });
    }

    const answer = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: buildPrompt({ question, fileName, source }),
      file_urls: [fileUrl],
    });

    const content = typeof answer === "string" ? answer : answer?.content || JSON.stringify(answer);

    return Response.json({ success: true, file_name: fileName, source, content });
  } catch (error) {
    console.error("readPdfForAssistant failed:", error);
    return Response.json({ error: error.message || "The PDF couldn't be read." }, { status: 500 });
  }
}