import { getSizeBreakdown, legacySizePairs } from "./missingItemSizes";

const clean = (v) => (typeof v === "string" ? v.trim() : "");

/**
 * Wood/material and finish for a missing item, each with its source.
 *
 * Precedence:
 *   1. the item's own recorded value (what was typed/read when it was reported)
 *   2. the exact linked production card's own spec (its wood_type / finish, read
 *      from that card's cut list)
 *   3. nothing — shown as "Not specified"
 *
 * Room and cabinet selections are deliberately never used here: one room can carry
 * more than one species or finish, so copying a room value onto a part that may
 * differ would invent a spec the shop would then build from.
 */
export function resolveItemSpec(item, linkedCard) {
  // A pickup card records its own wood type; a missing item records material.
  const ownWood = clean(item?.wood_type);
  const ownMaterial = ownWood || clean(item?.material);
  const ownFinish = clean(item?.finish);
  const cardWood = clean(linkedCard?.wood_type);
  const cardFinish = clean(linkedCard?.finish);

  return {
    materialLabel: ownWood ? "Wood Type" : "Material",
    material: ownMaterial
      ? { value: ownMaterial, fromCard: false }
      : cardWood
        ? { value: cardWood, fromCard: true }
        : null,
    finish: ownFinish
      ? { value: ownFinish, fromCard: false }
      : cardFinish
        ? { value: cardFinish, fromCard: true }
        : null,
  };
}

/**
 * Sizes recorded on an item, one entry per variant so each reads on its own line.
 * New records store a per-size quantity; legacy records only carry dimension lists,
 * so their rows have no per-size quantity (the item's total is shown separately).
 */
export function sizeRows(item) {
  const breakdown = getSizeBreakdown(item);
  if (breakdown) {
    return breakdown.map((s) => ({
      qty: s.qty ?? null,
      text: [s.width, s.length].filter(Boolean).join(" x ") || null,
    }));
  }
  const pairs = legacySizePairs(item);
  if (pairs) return pairs.map((text) => ({ qty: null, text }));
  return [];
}