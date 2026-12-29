import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Box, EyeOff, FilePlus2, Link2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { computeTotalPoints } from "@/lib/cardPoints";
import CabinetCardList from "./CabinetCardList";
import AttachCardPicker from "./AttachCardPicker";
import ProductionItemForm from "@/components/production/ProductionItemForm";

/**
 * The cabinet side panel of the 3D room model viewer: everything attached to the
 * selected cabinet, and the links that attach or detach a production card.
 * It never changes a production card — only the links between card and cabinet.
 */
export default function CabinetSidePanel({
  cabinet,
  projectId,
  projectName,
  roomName,
  modelUrl,
  links,
  cardsById,
  onLinksChanged,
  onHide,
  onClose,
  portalContainer,
}) {
  const queryClient = useQueryClient();
  const [view, setView] = useState("cards"); // cards | attach
  const [missingItems, setMissingItems] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const cabinetLinks = links.filter((link) => link.cabinet_key === cabinet.key);
  const cardIds = cabinetLinks.map((link) => link.production_item_id).filter(Boolean);
  const cards = cardIds.map((id) => cardsById[id]).filter(Boolean);
  const idsKey = cardIds.join(",");

  // A new cabinet starts on its own card list
  useEffect(() => {
    setView("cards");
    setShowForm(false);
    setError("");
  }, [cabinet.key]);

  // Missing parts reported against the attached cards, read live
  useEffect(() => {
    if (!idsKey) { setMissingItems([]); return; }
    let alive = true;
    base44.entities.MissingItem
      .filter({ production_item_id: { $in: idsKey.split(",") } })
      .then((rows) => { if (alive) setMissingItems(rows || []); });
    return () => { alive = false; };
  }, [idsKey]);

  const linkCard = async (productionItemId) => {
    await base44.entities.ModelCabinetLink.create({
      project_id: projectId,
      project_name: projectName || "",
      room_name: roomName,
      model_url: modelUrl,
      cabinet_key: cabinet.key,
      cabinet_name: cabinet.name,
      production_item_id: productionItemId,
    });
    await onLinksChanged();
  };

  const attach = async (cardId) => {
    setBusy(true);
    setError("");
    try {
      await linkCard(cardId);
      setView("cards");
    } catch (err) {
      console.error("Attach card failed:", err);
      setError("Could not attach that card.");
    } finally {
      setBusy(false);
    }
  };

  // Removing only drops the link — the production card itself is never touched
  const remove = async (cardId) => {
    const link = cabinetLinks.find((row) => row.production_item_id === cardId);
    if (!link) return;
    setError("");
    try {
      await base44.entities.ModelCabinetLink.delete(link.id);
      await onLinksChanged();
    } catch (err) {
      console.error("Remove card link failed:", err);
      setError("Could not remove that card.");
    }
  };

  const createCard = async (data) => {
    setError("");
    setBusy(true);
    try {
      const created = await base44.entities.ProductionItem.create({
        ...data,
        is_job_info: false,
        project_id: projectId,
        project_name: projectName || "",
        room_name: roomName,
        total_points: computeTotalPoints({ files: data.files, pts: data.pts }),
      });
      await linkCard(created.id);
      // The card lists on the board and the room workspaces read this cached query,
      // so a card made here has to reach them without waiting for a refetch.
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      setShowForm(false);
    } catch (err) {
      console.error("Create card failed:", err);
      setError("Could not create that card.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <aside className="absolute left-0 right-0 bottom-0 top-auto z-30 flex max-h-[72%] flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl md:left-auto md:right-0 md:top-0 md:bottom-0 md:max-h-none md:w-[360px] md:rounded-none md:border-l md:border-t-0">
        <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2.5">
          <Box className="h-4 w-4 flex-shrink-0 text-violet-500" />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Cabinet</p>
            <p className="truncate text-sm font-semibold text-slate-900">{cabinet.name}</p>
          </div>
          <button
            type="button"
            onClick={onHide}
            title="Hide this cabinet"
            className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
          >
            <EyeOff className="h-3.5 w-3.5" /> Hide
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          {view === "attach" ? (
            <AttachCardPicker
              projectId={projectId}
              roomName={roomName}
              attachedIds={cardIds}
              busy={busy}
              onPick={attach}
              onCancel={() => setView("cards")}
            />
          ) : (
            <>
              <CabinetCardList cards={cards} missingItems={missingItems} onRemove={remove} />

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setView("attach")}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Link2 className="h-3.5 w-3.5" /> Attach card
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-100"
                >
                  <FilePlus2 className="h-3.5 w-3.5" /> Create card
                </button>
              </div>

              {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
            </>
          )}
        </div>
      </aside>

      {showForm && (
        <ProductionItemForm
          open={showForm}
          onOpenChange={(open) => { if (!open) setShowForm(false); }}
          mode="create"
          onSubmit={createCard}
          initialData={{
            name: cabinet.name,
            type: "cabinet",
            stage: "face_frame",
            files: [],
            misc_items: [],
            notes: "",
            project_id: projectId,
            room_name: roomName,
          }}
          projects={[{ id: projectId, project_name: projectName || roomName }]}
          rooms={[]}
          dialogContainer={portalContainer}
          draftKeyOverride={`productionItemDraft:new:model-cabinet:${cabinet.key}`}
          isLoading={busy}
        />
      )}
    </>
  );
}