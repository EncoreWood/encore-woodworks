import { base44 } from "@/api/base44Client";
import { computeTotalPoints } from "@/lib/cardPoints";

/**
 * Put a pickup item into the shop's production queue: one real ProductionItem
 * card starting in Cut, with the pickup record linked back to it
 * (production_item_id), so the item and its card read as one thing everywhere.
 *
 * One implementation for every screen that offers "Send to Production", so the
 * card sent from a room's onsite photo is built exactly like the one the Pickup
 * list sends. Returns the new card, or null when the item already has one — a
 * second tap can never create a duplicate card.
 */
export async function sendPickupToProduction(item, stage = "cut") {
  if (!item?.id) throw new Error("Item not found.");
  if (item.production_item_id) return null;

  const card = await base44.entities.ProductionItem.create({
    name: item.title,
    type: "pickup",
    stage,
    project_id: item.project_id,
    project_name: item.project_name,
    room_name: item.room_name || "",
    notes: item.notes || "",
    priority: item.priority || "medium",
    files: item.files || [],
    sketch_url: item.sketch_url || null,
    pts: item.pts || undefined,
    total_points: computeTotalPoints({ files: item.files, pts: item.pts }),
  });

  await base44.entities.PickupItem.update(item.id, {
    production_item_id: card.id,
    production_stage: stage,
  });

  return card;
}

/**
 * Undo a send: remove the card this pickup item created and clear the link, so
 * the item is back to "not sent" — staged, waiting to be sent again (possibly to
 * a different stage). Only the card created from this item is touched.
 */
export async function takePickupOutOfProduction(item) {
  const cardId = item?.production_item_id || "";
  if (!item?.id || !cardId) return;
  await base44.entities.ProductionItem.delete(cardId);
  await base44.entities.PickupItem.update(item.id, {
    production_item_id: "",
    production_stage: "",
  });
}