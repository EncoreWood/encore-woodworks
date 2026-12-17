// Tags on a production image (a RoomFile).
//
// Same idea as a tag on an onsite photo: one saved box on the picture, holding any
// number of pickup cards and production cards. The markup lives on the RoomFile
// record itself, and every card is read live from its own record — only a card's
// kind and id are ever stored here, so a renamed or completed card always reads
// correctly and a deleted one reads as unavailable instead of breaking the tag.

import { base44 } from "@/api/base44Client";
import {
  markTargets,
  spotMark,
  withSpotTarget,
  withoutSpotTarget,
} from "@/lib/onsitePhotoLinks";

/** The image's saved tags, whatever shape the record holds them in. */
export function readOverlay(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** Write the image's tags back on its own record. */
export async function saveOverlay(roomFile, overlay) {
  if (!roomFile?.id) throw new Error("This image is not saved yet.");
  const rev = Number(roomFile.overlay_rev) || 0;
  const updated = await base44.entities.RoomFile.update(roomFile.id, {
    overlay,
    overlay_rev: rev + 1,
  });
  return {
    overlay: readOverlay(updated?.overlay ?? overlay),
    rev: Number(updated?.overlay_rev) || rev + 1,
  };
}

/** Put a brand-new tag on the image. */
export async function saveSpot(roomFile, points) {
  const mark = spotMark({ points });
  if (!mark) throw new Error("Mark an area on the image first.");
  return saveOverlay(roomFile, [...readOverlay(roomFile?.overlay), mark]);
}

/** Attach one record to a tag that is already on the image. */
export async function attachTarget(roomFile, spotKey, target) {
  return saveOverlay(roomFile, withSpotTarget(readOverlay(roomFile?.overlay), spotKey, target));
}

/** Take one record off a tag. The card itself is untouched. */
export async function detachTarget(roomFile, spotKey, target) {
  return saveOverlay(roomFile, withoutSpotTarget(readOverlay(roomFile?.overlay), spotKey, target));
}

/**
 * Resolve every card attached to any tag on this image, in one read per kind.
 * Returns the same link shape the hotspot layer and the tag panel already use:
 * `{ index, kind, id, exists, title, status, wood, finish }`.
 */
export async function resolveTagLinks(overlay) {
  const pickupIds = new Set();
  const cardIds = new Set();
  (Array.isArray(overlay) ? overlay : []).forEach((mark) => {
    markTargets(mark).forEach((target) => {
      if (target.kind === "pickup") pickupIds.add(target.id);
      else if (target.kind === "production") cardIds.add(target.id);
    });
  });
  if (!pickupIds.size && !cardIds.size) return [];

  const [pickups, cards] = await Promise.all([
    pickupIds.size
      ? base44.entities.PickupItem.filter({ id: { $in: [...pickupIds] } })
      : [],
    cardIds.size
      ? base44.entities.ProductionItem.filter({ id: { $in: [...cardIds] } })
      : [],
  ]);

  const live = new Map();
  for (const row of pickups || []) {
    live.set(`pickup:${row.id}`, {
      title: row.title || "",
      status: row.status || row.stage || "",
      wood: row.wood_type || "",
      finish: row.finish || "",
    });
  }
  for (const row of cards || []) {
    live.set(`production:${row.id}`, {
      title: row.name || "",
      status: row.stage || "",
      wood: row.wood_type || "",
      finish: row.finish || "",
    });
  }

  const links = [];
  (Array.isArray(overlay) ? overlay : []).forEach((mark, index) => {
    markTargets(mark).forEach((target) => {
      const found = live.get(`${target.kind}:${target.id}`);
      links.push({
        index,
        kind: target.kind,
        id: target.id,
        exists: !!found,
        title: found?.title || "",
        status: found?.status || "",
        wood: found?.wood || "",
        finish: found?.finish || "",
      });
    });
  });
  return links;
}