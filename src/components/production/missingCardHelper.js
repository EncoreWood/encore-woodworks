import { base44 } from "@/api/base44Client";

// When a missing item is reported on a production card, a SEPARATE
// "missing items" card is created (linked back to the parent) instead of
// flagging and sending the whole parent card back through production.
//
// rows: [{description, qty, width, length, material, finish, missing_item_id}]
// Returns the child card (created or updated), or null when there is nothing to link.
export async function ensureMissingItemCard({ parentItem, rows, notes }) {
  if (!parentItem?.id || !rows?.length) return null;

  const detailRows = rows.map(r => ({
    description: r.description || "Missing item",
    qty: r.qty ?? null,
    width: r.width ?? null,
    length: r.length ?? null,
    material: r.material ?? null,
    finish: r.finish ?? null,
    missing_item_id: r.missing_item_id ?? null,
  }));

  const children = await base44.entities.ProductionItem.filter({ parent_card_id: parentItem.id });
  // An open child card still moving through the shop absorbs new missing items;
  // once it completes, the next report creates a fresh card (-M2, -M3, ...)
  const openChild = [...children]
    .filter(c => c.stage !== "complete")
    .sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")))[0];

  let child;
  if (openChild) {
    const merged = [...(openChild.missing_details || []), ...detailRows];
    await base44.entities.ProductionItem.update(openChild.id, {
      missing_details: merged,
      ...(notes ? { notes: openChild.notes ? `${openChild.notes}\n${notes}` : notes } : {}),
    });
    child = { ...openChild, missing_details: merged };
  } else {
    const baseName = (parentItem.name || "Card").replace(/-M\d*$/, "");
    const childName = children.length ? `${baseName}-M${children.length + 1}` : `${baseName}-M`;
    // The child card is created HELD as "missing" — never dropped into Cut. It earns no
    // points and occupies no column until someone sends it to production themselves.
    child = await base44.entities.ProductionItem.create({
      name: childName,
      type: parentItem.type || "cabinet",
      stage: "missing",
      sort_order: -1,
      project_id: parentItem.project_id || null,
      project_name: parentItem.project_name || null,
      room_name: parentItem.room_name || null,
      parent_card_id: parentItem.id,
      missing_details: detailRows,
      notes: notes || null,
      columns_visited: "[]",
      total_points: 0,
      is_job_info: false,
    });
  }

  // Link each MissingItem record to the new card (used by the Missing Items tab
  // to move THE CARD through production instead of the parent)
  // One write per report, deduped: several reported sizes of the same part point at
  // the same record, and a repeated id made the old single bulk call fail, leaving
  // the item unlinked (so its row showed the parent card instead of this one).
  const linkedIds = [...new Set(detailRows.map(r => r.missing_item_id).filter(Boolean))];
  if (linkedIds.length && child?.id) {
    for (const id of linkedIds) {
      try {
        await base44.entities.MissingItem.update(id, { missing_card_id: child.id });
      } catch (err) {
        console.error("Failed to link missing item to its card:", id, err);
      }
    }
  }

  return child;
}