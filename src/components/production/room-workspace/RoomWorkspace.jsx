import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTabStripBottom } from "@/hooks/useTabStripBottom";
import { useToast } from "@/components/ui/use-toast";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Package, PackageX, Plus, ArrowRight, ArrowLeft, X, PanelRightOpen, PanelRightClose, ChevronsDownUp, ChevronsUpDown, Layers, LayoutGrid, Info } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import TypeGroupedGrid from "@/components/production/TypeGroupedGrid";
import ProductionItemForm from "@/components/production/ProductionItemForm";
import RoomCardTile from "./RoomCardTile";
import RoomInfoPane from "./RoomInfoPane";
import { RoomPaneContext } from "./RoomPaneContext";
import RoomPickupMissingPanel from "@/components/pickup/RoomPickupMissingPanel";
import useRoomPickupItems from "@/components/pickup/useRoomPickupItems";
import RoomProgressBar from "@/components/production/RoomProgressBar";
import GlbViewer from "@/components/cad/GlbViewer";
import { roomPts } from "@/lib/roomPts";
import { computeTotalPoints, pointsAuditEntry } from "@/lib/cardPoints";
import persistProductionMove, { productionMovePatch } from "@/lib/productionMoves";
import { holdUpdates } from "@/lib/updateGuards";

/**
 * Combined Room Workspace — production cards (left) and room info (right) in one
 * full-screen split view. Replaces the separate room card dialog and the room
 * detail modal: clicking a room opens this. On wide screens (desktop / iPad
 * landscape) the pane sits beside the cards; on narrow ones (iPad portrait,
 * phone) it stacks above them at ~45% viewport height with its own scroll.
 * Either way both panes stay live and interactive — never a modal overlay —
 * and the top-bar Room Info button collapses the pane.
 */
export default function RoomWorkspace({
  project,
  roomName,
  items,
  currentUser,
  onClose,
  cardProps,           // parent-supplied ProductionCard props (production board context)
  onSendToProduction,  // optional: parent handles the send (e.g. stage picker)
  onAddCard,           // optional: parent handles creating a card
  roomActions,         // optional: the room's usual action buttons (Pickup/Missing, Selections, 3D…)
  backLabel,           // narrow screens: the single back action's label ("Back to Job Packets")
  initialView = "cards", // narrow screens: which of the two views opens first
}) {
  const queryClient = useQueryClient();
  // The workspace can switch to any other room of the same project without closing
  const [activeRoom, setActiveRoom] = useState(roomName);
  useEffect(() => { setActiveRoom(roomName); }, [roomName, project.id]);
  const [selected, setSelected] = useState(new Set());
  const [expanded, setExpanded] = useState(new Set());

  // One source of truth for the layout: width only. >= 1024px docks the Room Info
  // pane beside the cards (iPad landscape / desktop); below that it is a slide-over.
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280
  );
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);
  const wide = viewportWidth >= 1024;
  const stripTop = useTabStripBottom();
  const { toast } = useToast();

  // Room info is ALWAYS open on first paint — tapping a card's Room Info icon must
  // surface room info in that same tap: docked beside the cards when wide enough,
  // as a slide-over drawer over the cards when narrow. The top-bar toggle closes it.
  const [infoOpen, setInfoOpen] = useState(true);
  // Narrow screens present Cards and Room Info as two clear views in one scrolling area
  const [narrowView, setNarrowView] = useState(initialView);
  // Full-room card grid opened from the room info header; closing returns here
  const [showAllCards, setShowAllCards] = useState(false);
  useEffect(() => { setShowAllCards(false); }, [activeRoom]);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  // Which list the cards pane shows: this room's production cards, or its
  // Pickup / Missing items inline (same pane, never a modal or another page)
  const [paneTab, setPaneTab] = useState("cards");
  useEffect(() => { setPaneTab("cards"); }, [activeRoom]);

  const roomItems = (items || []).filter(
    i => i.project_id === project.id && i.room_name === activeRoom && !i.is_job_info && !i.is_merged
  );
  const stagedItems = roomItems.filter(i => !i.stage);
  const inProductionItems = roomItems.filter(i => i.stage);
  const count = roomItems.length;

  // The room's own 3D model, so a card can open straight onto its cabinet
  const roomRecord = (project.rooms || []).find(
    (r, idx) => (r.room_name || `Room ${idx + 1}`) === activeRoom
  );
  const roomModel = roomRecord?.glb_url
    ? { url: roomRecord.glb_url, name: roomRecord.glb_name || activeRoom }
    : null;
  const [modelFocus, setModelFocus] = useState(null); // { cabinetKey }

  const openModelForCard = async (item) => {
    if (!roomModel) return;
    const rows = await base44.entities.ModelCabinetLink.filter({
      project_id: project.id,
      room_name: activeRoom,
      production_item_id: item.id,
    });
    const cabinetKey = rows?.[0]?.cabinet_key || null;
    if (!cabinetKey) {
      toast({
        title: "Not attached to a cabinet",
        description: `${item.name} isn't linked to a cabinet in this room's model yet.`,
      });
    }
    setModelFocus({ cabinetKey });
  };

  // Same records the pickup list reads, so the tab badge always agrees with it
  const { openCount: pickupOpenCount } = useRoomPickupItems(project, activeRoom);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["productionItems"] });
    queryClient.invalidateQueries({ queryKey: ["productionItems", project.id] });
    queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
    queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
  };

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.ProductionItem.create({
      ...data,
      total_points: computeTotalPoints({ files: data.files, pts: data.pts }),
    }),
    onSuccess: () => { invalidate(); setShowForm(false); setEditingItem(null); },
  });
  const updateMutation = useMutation({
    mutationFn: async ({ id, data, pointsEdited }) => {
      const release = holdUpdates(); // a save in flight must survive an update reload
      try {
      const safeData = { ...data, files: (data.files || []).map(f => ({ name: f.name, url: f.url, pts: f.pts, annotations: f.annotations })) };
      const item = items.find(candidate => candidate.id === id);
      // This modal is the one place a card's points change; every other save leaves them alone
      if (pointsEdited && item) {
        const nextPts = data.pts === "" || data.pts === null || data.pts === undefined ? null : Number(data.pts);
        let files = safeData.files || [];
        if (files.length === 1) {
          files = [{ ...files[0], pts: nextPts }];
          safeData.files = files;
        }
        safeData.pts = nextPts;
        safeData.total_points = computeTotalPoints({ files, pts: nextPts });
        const audit = pointsAuditEntry(item, safeData.total_points, currentUser);
        if (audit) safeData.points_audit_log = [...(item.points_audit_log || []), audit];
      }
      if (item && "stage" in safeData && safeData.stage !== item.stage) {
        const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
        await persistProductionMove(item, productionMovePatch(item, safeData.stage, movedBy, safeData));
      } else {
        await base44.entities.ProductionItem.update(id, safeData);
      }
      } finally {
        release();
      }
    },
    onSuccess: () => { invalidate(); setShowForm(false); setEditingItem(null); },
    onError: (error) => {
      console.error("Failed to update production card:", error);
      toast({ title: "Could not save the card or its move history", description: error.message, variant: "destructive" });
      invalidate();
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ProductionItem.delete(id),
    onSuccess: () => invalidate(),
  });

  const handleAddCard = () => {
    if (onAddCard && activeRoom === roomName) { onAddCard(); return; }
    setEditingItem({
      project_id: project.id,
      project_name: project.project_name,
      room_name: activeRoom,
      is_job_info: false,
      type: "cabinet",
      stage: null,
    });
    setShowForm(true);
  };

  // Card actions: prefer the parent's handlers (production board), fall back to our own
  const editHandler = cardProps?.onEdit || ((item) => { setEditingItem(item); setShowForm(true); });
  const deleteHandler = cardProps?.onDelete || ((id) => deleteMutation.mutate(id));
  const moveStageHandler = cardProps?.onMoveStage || (async (item, newStage) => {
    if (item.stage === newStage) return;
    try {
      const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
      await persistProductionMove(item, productionMovePatch(item, newStage, movedBy));
    } catch (error) {
      console.error("Failed to save production move:", error);
      toast({ title: "Could not save the move or its history", description: error.message, variant: "destructive" });
    } finally {
      invalidate();
    }
  });
  const updateHandler = cardProps?.onUpdate || (async (id, fields) => {
    await base44.entities.ProductionItem.update(id, fields);
    invalidate();
  });
  const cardPropsForCard = {
    currentUser,
    getProjectColor: cardProps?.getProjectColor || (() => project.card_color || null),
    ...cardProps,
    onEdit: editHandler,
    onDelete: deleteHandler,
    onMoveStage: moveStageHandler,
    onUpdate: updateHandler,
    // "Room info" on a card inside the workspace just brings the room pane forward
    onOpenRoomInfo: () => setInfoOpen(true),
  };

  const toggleSelect = (id) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === stagedItems.length) setSelected(new Set());
    else setSelected(new Set(stagedItems.map(i => i.id)));
  };

  const toggleExpand = (id) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const allExpanded = roomItems.length > 0 && expanded.size === roomItems.length;
  const toggleExpandAll = () => {
    setExpanded(allExpanded ? new Set() : new Set(roomItems.map(i => i.id)));
  };

  const sendItems = async (list) => {
    if (!list || list.length === 0) return;
    if (onSendToProduction) {
      await onSendToProduction(list);
      setSelected(new Set());
      return;
    }
    const goingToProduction = list.filter(i => !i.stage);
    try {
      for (const item of list) {
        if (item.stage) continue;
        const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
        await persistProductionMove(item, productionMovePatch(item, "cut", movedBy, {
          is_job_info: false,
        }));
      }
      invalidate();
      if (goingToProduction.length > 0) {
        toast({
          title: "Sent to production",
          description: `${goingToProduction.length} card${goingToProduction.length !== 1 ? "s" : ""} moved to Cut.`,
        });
      }
    } catch (e) {
      console.error("Failed to send cards to production:", e);
      toast({
        title: "Could not send cards",
        description: e?.message || "Please try again.",
        variant: "destructive",
      });
      invalidate();
    }
    setSelected(new Set());
  };

  const handleSendAll = () => {
    if (stagedItems.length === 0) return;
    sendItems(stagedItems);
  };

  const renderCard = (item) => (
    <RoomCardTile
      key={item.id}
      item={item}
      expanded={expanded.has(item.id)}
      onToggleExpand={() => toggleExpand(item.id)}
      checked={selected.has(item.id)}
      onToggleCheck={() => toggleSelect(item.id)}
      onSend={() => sendItems([item])}
      onViewModel={roomModel ? () => openModelForCard(item) : undefined}
      cardProps={cardPropsForCard}
    />
  );

  // Always 3 across on tablet/desktop — cards stay readable however wide the pane gets
  const gridClass = "grid grid-cols-2 sm:grid-cols-3 gap-2";

  const paneContent = (
    <div className="h-full flex flex-col min-h-0">
      {roomActions && activeRoom === roomName && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-slate-200 bg-slate-50 flex-shrink-0">
          {roomActions}
        </div>
      )}
      <div className="flex-1 min-h-0">
        <RoomInfoPane
          project={project}
          roomName={activeRoom}
          cardCount={count}
          currentUser={currentUser}
          onViewCards={wide ? () => setShowAllCards(true) : undefined}
          onSelectRoom={(name) => { setActiveRoom(name); setSelected(new Set()); setExpanded(new Set()); }}
          onClose={wide ? onClose : undefined}
        />
      </div>
    </div>
  );

  // Rendered into the body so no page wrapper can capture the fixed positioning:
  // the panel always starts just below the app's top bars, keeping Exit View reachable.
  return createPortal(
    <RoomPaneContext.Provider
      value={{
        // The room's existing Pickup/Missing button drives this pane instead of a modal
        openPickup: () => { setPaneTab("pickup"); setNarrowView("cards"); },
      }}
    >
    <div
      // The view is portalled out of the page but stays a React child of the room
      // card that opened it, so clicks here must not reach that card's own
      // "open the room" handler — otherwise Exit closes it and reopens it at once.
      onClick={(e) => e.stopPropagation()}
      className="fixed left-0 right-0 bottom-0 z-30 bg-slate-200/80 p-1 sm:p-2"
      style={{
        top: stripTop,
        paddingBottom: "calc(env(safe-area-inset-bottom) + 4px)",
      }}
    >
      <div className="relative h-full w-full flex flex-col bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Pinned top bar — project, room and progress stay visible at every width.
            Wide screens add the Room Info toggle; narrow ones show a single back action. */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-2 py-1 sm:px-3 sm:py-1.5 border-b border-slate-200 bg-slate-50 flex-shrink-0">
          <Button
            type="button"
            onClick={onClose}
            className="h-8 px-2 gap-1 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex-shrink-0 sm:h-9 sm:px-3 sm:gap-1.5 sm:text-xs"
            title={wide ? "Exit room view" : backLabel || "Back"}
            aria-label={wide ? "Exit room view" : backLabel || "Back"}
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="whitespace-nowrap">{wide ? "Exit View" : backLabel || "Back"}</span>
          </Button>
          <div className="min-w-0 flex-1 basis-32">
            <p className="text-[13px] font-bold text-slate-900 truncate leading-tight sm:text-sm">
              <span className="text-slate-400 font-normal">{project.project_name} /</span> {activeRoom}
            </p>
            {/* One progress line on a phone; the bar comes back from the tablet tier up */}
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="text-[11px] text-slate-500 leading-tight truncate">
                {stagedItems.length} staged{inProductionItems.length > 0 && ` · ${inProductionItems.length} in production`}
              </p>
              <span className="flex-shrink-0 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 whitespace-nowrap">
                {roomPts(roomItems)} PTS
              </span>
            </div>
            {/* Room-level production progress — average stage of this room's cards */}
            <RoomProgressBar items={roomItems} className="mt-1 hidden max-w-[220px] sm:block" />
          </div>
          {wide && (
            <button
              type="button"
              onClick={() => setInfoOpen(o => !o)}
              className={`flex items-center gap-1 flex-shrink-0 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                infoOpen
                  ? "bg-amber-600 border-amber-600 text-white"
                  : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
              }`}
              title={infoOpen ? "Hide room info" : "Show room info"}
              aria-pressed={infoOpen}
            >
              {infoOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
              <span className="whitespace-nowrap">Room Info</span>
            </button>
          )}
          {wide && (
            <button
              type="button"
              onClick={onClose}
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-500 hover:bg-slate-100 hover:text-slate-800 flex-shrink-0"
              title="Close"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Row on wide screens (side-by-side); on narrow ones a labelled switch between
            the Cards view and the Room Info view, one scrolling area at a time */}
        <div className={wide ? "flex-1 flex min-h-0" : "flex-1 flex flex-col min-h-0"}>
          {/* One segmented row on narrow screens: cards, this room's pickup work and
              room info, instead of two stacked tab bars */}
          {!wide && (
            <div className="flex items-center gap-1 px-2 py-1.5 border-b border-slate-200 bg-white flex-shrink-0">
              {[
                { key: "cards", label: "Cards", Icon: LayoutGrid, count, onSelect: () => { setNarrowView("cards"); setPaneTab("cards"); }, active: narrowView === "cards" && paneTab === "cards" },
                { key: "pickup", label: "Pickup", Icon: PackageX, count: pickupOpenCount, onSelect: () => { setNarrowView("cards"); setPaneTab("pickup"); }, active: narrowView === "cards" && paneTab === "pickup" },
                { key: "info", label: "Room Info", Icon: Info, count: null, onSelect: () => setNarrowView("info"), active: narrowView === "info" },
              ].map(({ key, label, Icon, count: tabCount, onSelect, active }) => (
                <button
                  key={key}
                  type="button"
                  onClick={onSelect}
                  aria-pressed={active}
                  className={`flex min-w-0 flex-1 items-center justify-center gap-1 h-8 px-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{label}</span>
                  {tabCount !== null && (
                    <span className={`flex-shrink-0 rounded-full px-1.5 text-[10px] ${active ? "bg-white/25" : "bg-slate-100 text-slate-500"}`}>{tabCount}</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Production cards — full width beside the pane, the only view on narrow screens */}
          <div className={wide || narrowView === "cards" ? "flex-1 flex flex-col min-w-0 min-h-0" : "hidden"}>
            {/* Pane tabs: Production Cards by default, or this room's Pickup / Missing
                list, which replaces the cards and their bulk controls inline */}
            <div className={`flex-wrap items-center gap-1 px-2 pt-2 flex-shrink-0 ${wide ? "flex" : "hidden"}`}>
              <button
                type="button"
                onClick={() => setPaneTab("cards")}
                className={`flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-semibold transition-colors sm:h-11 sm:px-2.5 sm:text-xs ${
                  paneTab === "cards"
                    ? "bg-amber-600 border-amber-600 text-white"
                    : "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"
                }`}
                aria-pressed={paneTab === "cards"}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">Production Cards</span>
                <span className={`rounded-full px-1.5 text-[10px] ${paneTab === "cards" ? "bg-white/25" : "bg-slate-100 text-slate-500"}`}>{count}</span>
              </button>
              <button
                type="button"
                onClick={() => setPaneTab("pickup")}
                className={`flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-semibold transition-colors sm:h-11 sm:px-2.5 sm:text-xs ${
                  paneTab === "pickup"
                    ? "bg-amber-600 border-amber-600 text-white"
                    : "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"
                }`}
                aria-pressed={paneTab === "pickup"}
              >
                <PackageX className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">Pickup / Missing</span>
                <span className={`rounded-full px-1.5 text-[10px] ${paneTab === "pickup" ? "bg-white/25" : "bg-slate-100 text-slate-500"}`}>{pickupOpenCount}</span>
              </button>
            </div>
            {paneTab === "pickup" ? (
              <RoomPickupMissingPanel project={project} roomName={activeRoom} showPhotosTab={false} />
            ) : (
            <>
            <div className="flex flex-wrap items-center gap-1.5 px-2 sm:px-3 py-1.5 border-b border-slate-100 flex-shrink-0">
              {wide && (
                <Button
                  size="sm"
                  className="h-7 px-2 text-xs gap-1 bg-slate-900 hover:bg-slate-800 text-white"
                  onClick={onClose}
                  title="Exit room view"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Exit</span>
                </Button>
              )}
              {stagedItems.length > 0 && (
                <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer select-none mr-1">
                  <Checkbox
                    checked={selected.size === stagedItems.length && stagedItems.length > 0}
                    onCheckedChange={toggleAll}
                    className="h-3.5 w-3.5"
                  />
                  Select all
                </label>
              )}
              {wide && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={toggleExpandAll}
                  className="h-7 px-2 text-xs gap-1"
                  disabled={roomItems.length === 0}
                >
                  {allExpanded ? <ChevronsDownUp className="w-3.5 h-3.5" /> : <ChevronsUpDown className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{allExpanded ? "Collapse All" : "Expand All"}</span>
                </Button>
              )}
              {selected.size > 0 && (
                <span className="text-[11px] text-slate-400">{selected.size} selected</span>
              )}
              <div className="flex-1" />
              {selected.size > 0 && (
                <Button
                  size="sm"
                  className="h-7 text-xs bg-green-600 hover:bg-green-700 gap-1"
                  onClick={() => sendItems(stagedItems.filter(i => selected.has(i.id)))}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  Send {selected.size}
                </Button>
              )}
              {wide && stagedItems.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1 border-green-300 text-green-700 hover:bg-green-50"
                  onClick={handleSendAll}
                  title="Send all staged cards to production"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Send All to Production</span>
                  <span className="md:hidden">Send All</span>
                </Button>
              )}
              {/* Narrow screens: bulk work lives in a labelled menu, not next to the
                  day-to-day quick actions */}
              {!wide && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs gap-1 border-slate-300 text-slate-700 hover:bg-slate-50"
                      title="Bulk actions"
                      aria-label="Bulk actions"
                    >
                      <Layers className="w-3.5 h-3.5" /> Bulk
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuItem
                      onClick={handleSendAll}
                      disabled={stagedItems.length === 0}
                      className="gap-2"
                    >
                      <ArrowRight className="w-4 h-4" />
                      Send all staged to production ({stagedItems.length})
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={toggleExpandAll}
                      disabled={roomItems.length === 0}
                      className="gap-2"
                    >
                      {allExpanded ? <ChevronsDownUp className="w-4 h-4" /> : <ChevronsUpDown className="w-4 h-4" />}
                      {allExpanded ? "Collapse all cards" : "Expand all cards"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button
                size="sm"
                className="h-7 text-xs bg-amber-600 hover:bg-amber-700 gap-1"
                onClick={handleAddCard}
              >
                <Plus className="w-3.5 h-3.5" /> Add Card
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {count === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                  <Package className="w-10 h-10 mb-3 opacity-40" />
                  <p className="text-sm">No items in this room yet.</p>
                  <Button size="sm" variant="outline" className="mt-4" onClick={handleAddCard}>
                    <Plus className="w-4 h-4 mr-1" /> Add first card
                  </Button>
                </div>
              ) : (
                <TypeGroupedGrid items={roomItems} renderCard={renderCard} gridClassName={gridClass} />
              )}
            </div>
            </>
            )}
          </div>

          {/* Room info — a peer pane, never a modal: docked to the right when there is
              room for both (iPad landscape / desktop), stacked above the cards with its
              own scroll region when narrower (iPad portrait). Tapping or scrolling the
              cards never hides it; the top-bar Room Info button collapses it. */}
          {wide && infoOpen && (
            <aside className="flex-shrink-0 flex flex-col w-[46%] xl:w-[54%] max-w-[780px] min-w-0 border-l border-slate-200 bg-white min-h-0 overflow-hidden">
              {paneContent}
            </aside>
          )}

          {/* Narrow screens: the Room Info view shares the same single scrolling area */}
          {!wide && narrowView === "info" && (
            <div className="flex-1 min-h-0 flex flex-col">{paneContent}</div>
          )}
        </div>

        {/* Every card in this room — opened from the room info header; closing
            returns to the room info pane exactly where it was. */}
        {showAllCards && (
          <div className="absolute inset-0 z-20 bg-white flex flex-col min-h-0">
            <div className="flex flex-wrap items-center gap-2 px-2 sm:px-3 py-1.5 border-b border-slate-200 bg-slate-50 flex-shrink-0">
              <Button
                type="button"
                onClick={() => setShowAllCards(false)}
                className="h-9 px-2.5 sm:px-3 gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex-shrink-0"
                title="Back to room info"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="whitespace-nowrap">Room Info</span>
              </Button>
              <div className="min-w-0 flex-1 basis-32">
                <p className="text-sm font-bold text-slate-900 truncate leading-tight">
                  <span className="text-slate-400 font-normal">{project.project_name} /</span> {activeRoom}
                </p>
                <p className="text-[11px] text-slate-500 leading-tight truncate">
                  All {count} card{count !== 1 ? "s" : ""} in this room
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllCards(false)}
                className="flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-500 hover:bg-slate-100 hover:text-slate-800 flex-shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {count === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                  <Package className="w-10 h-10 mb-3 opacity-40" />
                  <p className="text-sm">No cards in this room yet.</p>
                </div>
              ) : (
                <TypeGroupedGrid items={roomItems} renderCard={renderCard} gridClassName={gridClass} />
              )}
            </div>
          </div>
        )}
      </div>

      <ProductionItemForm
        open={showForm}
        onOpenChange={(o) => { setShowForm(o); if (!o) setEditingItem(null); }}
        onSubmit={(data) => {
          const finalData = { ...data, is_job_info: false, project_id: project.id, project_name: project.project_name, room_name: data.room_name || activeRoom };
          if (editingItem?.id) updateMutation.mutate({ id: editingItem.id, data: finalData, pointsEdited: true });
          else createMutation.mutate(finalData);
        }}
        initialData={editingItem ? { ...editingItem } : null}
        rooms={project.rooms || []}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />

      {modelFocus && roomModel && (
        <GlbViewer
          file={roomModel}
          projectId={project.id}
          projectName={project.project_name}
          roomName={activeRoom}
          focusCabinetKey={modelFocus.cabinetKey}
          cardProps={cardPropsForCard}
          onClose={() => setModelFocus(null)}
        />
      )}
    </div>
    </RoomPaneContext.Provider>,
    document.body
  );
}