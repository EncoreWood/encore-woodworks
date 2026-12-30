import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { normalizeEmail, sendStaffPush } from "../../shared/staffPush.ts";

// One push per new chat message: every member of that chat room except the
// sender, minus anyone who has blocked the sender. Client portal logins never
// receive one.

const clean = (value) => (typeof value === "string" ? value.trim() : "");

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const messageId = clean(body.message_id);
    if (!messageId) return Response.json({ error: "message_id is required" }, { status: 400 });

    const entities = base44.asServiceRole.entities;
    const message = await entities.ChatMessage.get(messageId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!message) return Response.json({ sent: 0, reason: "message_not_found" });

    const roomId = clean(message.room_id);
    const room = roomId
      ? await entities.ChatRoom.get(roomId).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
      : null;

    const members = Array.isArray(room?.employees)
      ? [...new Set(room.employees.map(normalizeEmail).filter(Boolean))]
      : [];
    if (members.length === 0) return Response.json({ sent: 0, reason: "no_members" });

    const senderEmail = normalizeEmail(message.user_email || message.created_by);
    const senderName = clean(message.user_name) || "Someone";

    // Anyone who blocked the sender does not hear from them.
    const blocks = (await entities.ChatBlock.list()) || [];
    const allowed = members.filter((member) => {
      if (member === senderEmail) return false;
      return !blocks.some((block) => {
        if (normalizeEmail(block?.blocker_email) !== member) return false;
        const blockedEmail = normalizeEmail(block?.blocked_email);
        if (blockedEmail && senderEmail) return blockedEmail === senderEmail;
        return clean(block?.blocked_name).toLowerCase() === senderName.toLowerCase();
      });
    });

    const preview =
      clean(message.message).slice(0, 80) ||
      (Array.isArray(message.attachments) && message.attachments.length > 0 ? "Sent an attachment" : "New message");

    const result = await sendStaffPush(entities, base44.asServiceRole.integrations.Core, {
      emails: allowed,
      excludeEmail: senderEmail,
      title: `${senderName} in ${clean(room?.name) || "Chat"}`,
      content: preview,
      actionUrl: `/ChatBoard?room=${roomId}`,
    });

    return Response.json({ ...result, room: clean(room?.name), members: members.length });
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