import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { base44 } from "@/api/base44Client";
import SafeProductionCard from "@/components/production/SafeProductionCard";
import SpotPickupMissingSection from "@/components/production/spot/SpotPickupMissingSection";
import QuickReportMissingDialog from "@/components/production/QuickReportMissingDialog";
import MissingItemCardViewerDialog from "@/components/production/MissingItemCardViewerDialog";
import ProductionItemForm from "@/components/production/ProductionItemForm";
import { mergeCutChildIntoParent } from "@/components/production/cutCardHelper";
import { computeTotalPoints, pointsAuditEntry } from "@/lib/cardPoints";
import persistProductionMove, { productionMovePatch } from "@/lib/productionMoves";

const DIALOG_LAYER = "z-[170]";

const localToday = () =>
  format(new Date(new Date().toLocaleString("en-US", { timeZone: "America/Denver" })), "yyyy-MM-dd");

const isCadFile = (file) => {
  const ext = (file?.name || "").toLowerCase().split(".").pop();
  return file?.tag === "cad_dxf" || file?.tag === "cad_file" || ext === "dxf" || ext === "glb" || ext === "gltf";
};

/**
 * The real Shop Production card inside a Marked Spot.
 *
 * It is the same card component, the same dialogs and the same shared action
 * modules the production board uses — this only supplies them for one live card
 * id, read through the normal authorized entity path. No card data, stage policy
 * or permission is copied here, and opening it writes nothing.
 */
export default function SpotProductionCard({ cardId, exists = true, currentUser }) {
  const queryClient = useQueryClient();
  const [reportItem, setReportItem] = useState(null);
  const [viewCardId, setViewCardId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const cardQuery = useQuery({
    queryKey: ["productionItem", cardId],
    queryFn: () => base44.entities.ProductionItem.get(cardId),
    enabled: !!cardId && exists,
    retry: false,
    staleTime: 15_000,
  });
  const card = cardQuery.data;

  // Same project the card belongs to: its colour, rooms and room CAD files.
  const { data: project } = useQuery({
    queryKey: ["project", card?.project_id],
    queryFn: () => base44.entities.Project.get(card.project_id),
    enabled: !!card?.project_id,
    staleTime: 60_000,
  });

  // The card's own job, so parent / child card links read exactly as on the board.
  const { data: projectItems = [] } = useQuery({
    queryKey: ["productionItems", "project", card?.project_id],
    queryFn: () => base44.entities.ProductionItem.filter({ project_id: card.project_id }, { limit: 300 }),
    enabled: !!card?.project_id,
    staleTime: 30_000,
  });

  const items = useMemo(() => {
    const rows = Array.isArray(projectItems) ? projectItems : projectItems?.items || [];
    if (!card || rows.some((row) => row.id === card.id)) return rows;
    return [...rows, card];
  }, [projectItems, card]);

  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const { missingChildrenByParent, cutChildrenByParent } = useMemo(() => {
    const missing = {};
    const cut = {};
    for (const item of items) {
      if (!item.parent_card_id || item.id === card?.id) continue;
      const bucket = item.is_cut_child ? cut : missing;
      (bucket[item.parent_card_id] = bucket[item.parent_card_id] || []).push(item);
    }
    return { missingChildrenByParent: missing, cutChildrenByParent: cut };
  }, [items, card?.id]);

  const roomCadFiles = useMemo(
    () => (project?.files || []).filter((file) => isCadFile(file) && file.room_name === card?.room_name),
    [project?.files, card?.room_name]
  );

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["productionItem", cardId] });
    queryClient.invalidateQueries({ queryKey: ["productionItems"] });
    queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
  };

  const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";

  const moveStage = async (item, newStage) => {
    if (!newStage || newStage === item.stage) return;
    setError("");
    try {
      await persistProductionMove(
        item,
        productionMovePatch(item, newStage, movedBy, {
          sort_order: Math.max(-1, ...items.filter((row) => row.stage === newStage && row.id !== item.id).map((row) => row.sort_order ?? -1)) + 1,
          is_being_worked: false,
          sent_back_for_missing: newStage === "complete" ? false : item.sent_back_for_missing ?? false,
          completed_date: newStage === "complete" && !item.completed_date ? localToday() : item.completed_date,
        })
      );
      if (newStage === "complete" && item.is_cut_child) {
        await mergeCutChildIntoParent({ child: item, parent: itemsById.get(item.parent_card_id) || null, user: currentUser });
      }
      refresh();
      queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
    } catch (err) {
      console.error("Failed to move the card:", err);
      setError("Could not save the move. Nothing else was changed.");
    }
  };

  const toggleFlag = async (item, field) => {
    setError("");
    try {
      await base44.entities.ProductionItem.update(item.id, { [field]: !item[field] });
      refresh();
    } catch (err) {
      console.error("Failed to update the card:", err);
      setError("Could not update the card.");
    }
  };

  const removeCard = async (id) => {
    setError("");
    try {
      await base44.entities.ProductionItem.delete(id);
      refresh();
    } catch (err) {
      console.error("Failed to delete the card:", err);
      setError("Could not delete the card.");
    }
  };

  // The Edit modal is the one place a card's points change, exactly as on the board.
  const saveCard = async (data) => {
    if (!card) return;
    setSaving(true);
    setError("");
    try {
      const safeData = {
        ...data,
        files: (data.files || []).map((file) => ({ name: file.name, url: file.url, pts: file.pts, annotations: file.annotations })),
      };
      if (data.pointsEdited) {
        const nextPts = data.pts === "" || data.pts === null || data.pts === undefined ? null : Number(data.pts);
        let files = safeData.files || [];
        if (files.length === 1) {
          files = [{ ...files[0], pts: nextPts }];
          safeData.files = files;
        }
        safeData.pts = nextPts;
        safeData.total_points = computeTotalPoints({ files, pts: nextPts });
        const audit = pointsAuditEntry(card, safeData.total_points, currentUser);
        if (audit) safeData.points_audit_log = [...(card.points_audit_log || []), audit];
      }
      if ("stage" in safeData && safeData.stage !== card.stage) {
        await persistProductionMove(card, productionMovePatch(card, safeData.stage, movedBy, safeData));
      } else {
        await base44.entities.ProductionItem.update(card.id, safeData);
      }
      setEditing(null);
      refresh();
      queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
    } catch (err) {
      console.error("Failed to save the card:", err);
      setError("Could not save the card.");
    } finally {
      setSaving(false);
    }
  };

  if (!exists) {
    return (
      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        This production card is no longer available. The markup is unchanged.
      </p>
    );
  }

  if (cardQuery.isLoading) {
    return <p className="px-1 py-4 text-center text-xs text-slate-400">Loading card…</p>;
  }

  if (cardQuery.isError || !card) {
    return (
      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        This card can&apos;t be opened right now. Nothing was changed.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Production card</p>
        <p className="truncate text-[10px] text-slate-400">Live from Shop Production</p>
      </div>

      <SafeProductionCard
        item={card}
        currentUser={currentUser}
        getProjectColor={() => project?.card_color || null}
        roomCadFiles={roomCadFiles}
        onMoveStage={moveStage}
        onToggleUrgent={(item) => toggleFlag(item, "is_urgent")}
        onToggleWorking={(item) => { if (item.stage) toggleFlag(item, "is_being_worked"); }}
        onQuickReportMissing={(item) => setReportItem(item)}
        onEdit={(item) => setEditing(item)}
        onDelete={removeCard}
        onViewMissingCard={(id) => setViewCardId(id)}
        itemsById={itemsById}
        missingChildrenByParent={missingChildrenByParent}
        cutChildrenByParent={cutChildrenByParent}
        dialogLayerClass={DIALOG_LAYER}
      />

      {/* The rows actually associated with this card — under the card, above the
          spot's notes and tasks. */}
      <SpotPickupMissingSection key={card.id} card={card} />

      {error && (
        <p className="px-1 text-[11px] font-semibold text-red-600" role="alert">{error}</p>
      )}

      <QuickReportMissingDialog
        open={!!reportItem}
        onOpenChange={(open) => { if (!open) setReportItem(null); }}
        item={reportItem}
        currentUser={currentUser}
        contentClassName={DIALOG_LAYER}
      />

      <MissingItemCardViewerDialog
        cardId={viewCardId}
        onClose={() => setViewCardId(null)}
        contentClassName={DIALOG_LAYER}
      />

      <ProductionItemForm
        open={!!editing}
        onOpenChange={(open) => { if (!open) setEditing(null); }}
        onSubmit={saveCard}
        initialData={editing ? { ...editing } : null}
        rooms={project?.rooms || []}
        isLoading={saving}
        contentClassName={DIALOG_LAYER}
      />
    </div>
  );
}