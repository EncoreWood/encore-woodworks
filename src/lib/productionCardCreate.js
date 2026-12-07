import { base44 } from "@/api/base44Client";
import { computeTotalPoints } from "@/lib/cardPoints";

/**
 * The one place a production card record is created. The board's Add Item modal
 * and the Sheet Optimizer's Cut card handoff both go through here, so a new
 * card's points are always derived the same way.
 */
export async function createProductionCard(data) {
  return base44.entities.ProductionItem.create({
    ...data,
    total_points: computeTotalPoints({ files: data.files, pts: data.pts }),
  });
}