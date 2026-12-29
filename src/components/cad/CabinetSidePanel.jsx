import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Box, ChevronDown, ChevronUp, EyeOff, FilePlus2, Link2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { base44 } from "@/api/base44Client";
import { computeTotalPoints } from "@/lib/cardPoints";
import AttachCardPicker from "./AttachCardPicker";
import ProductionItemForm from "@/components/production/ProductionItemForm";
import ProductionCard from "@/components/production/ProductionCard";
import QuickReportMissingDialog from "@/components/production/QuickReportMissingDialog";
import CabinetPartsTools from "./CabinetPartsTools";
import CabinetNotesTasks from "./CabinetNotesTasks";

// The panel sits inside the full-screen viewer, so its dialogs have to stack above it
const DIALOG_LAYER = "z-[100010]";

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
  cardProps,
  isolate,
  onToggleIsolate,
  partCount,
  explode,
  onExplodeChange,
  layers,
  hiddenLayers,
  onToggleLayer,
}) {
  const queryClient = useQueryClient();
  const [view, setView] = useState("cards"); // cards | attach
  const [missingItems, setMissingItems] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [reportItem, setReportItem] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // The panel can be slid down out of the way, so more of the model is visible
  const [collapsed, setCollapsed] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef(null);
  const grabRef = useRef(null);

  // Sliding the panel down happens at the top of the screen, which the browser
  // reads as "pull down to reload". React's touch handlers are passive, so the
  // gesture is cancelled with a native listener while a slide is in progress.
  useEffect(() => {
    const el = grabRef.current;
    if (!el) return;
    const blockReload = (e) => {
      if (dragRef.current && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchmove", blockReload, { passive: false });
    return () => el.removeEventListener("touchmove", blockReload);
  }, []);

  const onGrabDown = (e) => {
    dragRef.current = { startY: e.clientY, moved: 0 };
    setDragging(true);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
  };

  const onGrabMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    drag.moved = Math.max(drag.moved, Math.abs(dy));
    setDragY(collapsed ? Math.min(0, dy) : Math.max(0, dy));
  };

  const onGrabEnd = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDragging(false);
    setDragY(0);
    const dy = e.clientY - drag.startY;
    // A tap toggles; a real drag decides by which way it went
    if (drag.moved < 8) { setCollapsed((v) => !v); return; }
    if (collapsed && dy < -30) setCollapsed(false);
    else if (!collapsed && dy > 30) setCollapsed(true);
  };

  const cabinetLinks = links.filter((link) => link.cabinet_key === cabinet.key);
  const cardIds = cabinetLinks.map((link) => link.production_item_id).filter(Boolean);
  const cards = cardIds.map((id) => cardsById[id]).filter(Boolean);
  const idsKey = cardIds.join(",");

  // Only the card actions that work in place. Anything that opens a dialog owned by
  // another page would be hidden behind this full-screen viewer.
  const reload = (fn) => (fn ? async (...args) => { await fn(...args); await onLinksChanged(); } : undefined);
  const safeCardProps = {
    currentUser: cardProps?.currentUser,
    getProjectColor: cardProps?.getProjectColor,
    onMoveStage: reload(cardProps?.onMoveStage),
    onToggleUrgent: reload(cardProps?.onToggleUrgent),
    onToggleWorking: reload(cardProps?.onToggleWorking),
    itemsById: cardProps?.itemsById,
    missingChildrenByParent: cardProps?.missingChildrenByParent,
    // A PDF opened from here has to land above this full-screen viewer, so it
    // opens in the app's in-place preview instead of a tab behind the model.
    openPdfInPlace: true,
  };

  // A new cabinet starts on its own card list
  useEffect(() => {
    setView("cards");
    setShowForm(false);
    setError("");
    setCollapsed(false);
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
      <aside
        className={cn(
          "absolute left-0 right-0 bottom-0 top-auto z-40 flex flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl",
          "md:left-auto md:right-0 md:top-0 md:w-[360px] md:rounded-none md:border-l md:border-t-0",
          collapsed ? "md:bottom-auto" : "max-h-[72%] md:bottom-0 md:max-h-none"
        )}
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? "none" : "transform 160ms ease",
        }}
      >
        {/* Grab handle: drag down (or tap) to slide the panel away and see the model */}
        <button
          type="button"
          ref={grabRef}
          onPointerDown={onGrabDown}
          onPointerMove={onGrabMove}
          onPointerUp={onGrabEnd}
          onPointerCancel={onGrabEnd}
          title={collapsed ? "Slide the cabinet info back up" : "Slide the cabinet info down"}
          className="flex w-full flex-shrink-0 touch-none items-center justify-center gap-1 pt-1.5 pb-0.5 text-slate-400"
          style={{ touchAction: "none" }}
        >
          <span className="h-1 w-9 rounded-full bg-slate-300" />
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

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
            className="flex min-h-[36px] touch-manipulation items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
          >
            <EyeOff className="h-3.5 w-3.5" /> Hide
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="flex min-h-[36px] min-w-[36px] touch-manipulation items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!collapsed && (
          <CabinetPartsTools
            isolate={isolate}
            onToggleIsolate={onToggleIsolate}
            partCount={partCount}
            explode={explode}
            onExplodeChange={onExplodeChange}
            layers={layers}
            hiddenLayers={hiddenLayers}
            onToggleLayer={onToggleLayer}
          />
        )}

        <div
          className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain p-3", collapsed && "hidden")}
          style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}
        >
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
              {cards.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No production cards attached to this cabinet yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {cards.map((card) => {
                    const missing = missingItems.filter((row) => row.production_item_id === card.id);
                    return (
                      <div key={card.id}>
                        {/* The real production card, so its info and actions match the board */}
                        <ProductionCard
                          item={card}
                          isDragging={false}
                          {...safeCardProps}
                          onQuickReportMissing={(it) => setReportItem(it)}
                          dialogLayerClass={DIALOG_LAYER}
                        />

                        {missing.length > 0 && (
                          <div className="mt-1 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700">Missing</p>
                            {missing.map((row) => (
                              <div key={row.id} className="flex items-start justify-between gap-2 text-[11px] text-amber-900">
                                <span className="flex-1">
                                  {row.item_description || row.description || "Missing part"}
                                  {row.quantity ? ` × ${row.quantity}` : ""}
                                </span>
                                <span className="whitespace-nowrap font-semibold">{row.status || "Open"}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => remove(card.id)}
                          className="mt-1 text-[11px] text-slate-400 hover:text-red-600"
                        >
                          Remove from cabinet
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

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

              {/* The cabinet's own files, notes and tasks — independent of its cards */}
              <div className="mt-4 border-t border-slate-200 pt-3">
                <CabinetNotesTasks
                  projectId={projectId}
                  projectName={projectName}
                  roomName={roomName}
                  cabinetKey={cabinet.key}
                  cabinetName={cabinet.name}
                />
              </div>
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

      {/* Hosted here so reporting a missing part works from the viewer */}
      <QuickReportMissingDialog
        open={!!reportItem}
        onOpenChange={(open) => { if (!open) setReportItem(null); }}
        item={reportItem}
        currentUser={cardProps?.currentUser}
        contentClassName={DIALOG_LAYER}
      />
    </>
  );
}