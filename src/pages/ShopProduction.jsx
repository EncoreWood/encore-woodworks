import { useState, useCallback, useEffect, useMemo, useRef, Fragment } from "react";
import { format, startOfWeek, startOfMonth, subDays } from "date-fns";
import CompleteStageCards from "../components/production/CompleteStageCards";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import usePullToRefresh from "@/components/usePullToRefresh";
import PullToRefreshIndicator from "@/components/PullToRefreshIndicator";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { X, Hammer } from "lucide-react";
import { useLocation } from "react-router-dom";
import { usePaneNavigate } from "@/lib/paneSearch";
import { isTodayFocus, scopeItemsToToday, todayProductionProjects } from "@/lib/todayScope";
import { useToast } from "@/components/ui/use-toast";
import ReportStruggleDialog from "../components/production/ReportStruggleDialog";
import GiveComplimentDialog from "../components/production/GiveComplimentDialog";
import ReportMissingDialog from "../components/production/ReportMissingDialog";
import EndOfDayDialog from "../components/production/EndOfDayDialog";
import ProductionItemForm from "../components/production/ProductionItemForm";
import RoomWorkspace from "../components/production/room-workspace/RoomWorkspace";
import PDFAnnotator from "../components/production/PDFAnnotator";
import PickupItemForm from "../components/pickup/PickupItemForm";
import SafeProductionCard from "../components/production/SafeProductionCard";
import JobPacketsTab from "../components/production/JobPacketsTab";
import ProductionMissingItemsTab from "../components/production/ProductionMissingItemsTab";
import ProductionChatTab from "../components/production/ProductionChatTab";
import MoveHistoryTab from "../components/production/MoveHistoryTab";
import MobileCompactCard from "../components/production/MobileCompactCard";
import { formatStagePoints } from "@/lib/stagePoints";
import { computeTotalPoints, pointsAuditEntry } from "@/lib/cardPoints";
import { createProductionCard } from "@/lib/productionCardCreate";
import persistProductionMove, { productionMovePatch } from "@/lib/productionMoves";
import useProductionBoardPoints from "@/hooks/useProductionBoardPoints";
import BoardErrorBanner from "../components/production/BoardErrorBanner";
import { holdUpdates } from "@/lib/updateGuards";
import { useIsMobile } from "@/hooks/use-mobile";
import { useProductionChatUnread } from "../components/production/useProductionChatUnread";
import QuickReportMissingDialog from "../components/production/QuickReportMissingDialog";
import MissingItemCardViewerDialog from "../components/production/MissingItemCardViewerDialog";
import SendToCutDialog from "../components/production/SendToCutDialog";
import { createCutChildCard, isCutChild, mergeCutChildIntoParent } from "../components/production/cutCardHelper";
import PickupFromHighlightDialog from "../components/production/PickupFromHighlightDialog";
import PacingView from "../components/production/pacing/PacingView";
import ProductionHeader from "../components/production/ProductionHeader";
import ProductionSearchDialog from "../components/production/ProductionSearchDialog";
import { createPageUrl } from "@/utils";
import ProductionTabStrip from "../components/production/ProductionTabStrip";
import StageDetailCards from "../components/production/StageDetailCards";
import StationQueue from "../components/production/StationQueue";
import useStationStage from "@/hooks/useStationStage";

const productionColumns = [
  { id: "cut", label: "1. Cut", color: "bg-orange-50" },
  { id: "face_frame", label: "2. Face Frame", color: "bg-blue-50" },
  { id: "spray", label: "3. Spray", color: "bg-purple-50" },
  { id: "build", label: "4. Build", color: "bg-amber-50" },
  { id: "complete", label: "5. Complete", color: "bg-green-50" },
  { id: "on_hold", label: "On Hold", color: "bg-red-100" }
];

const ACTIVE_PROJECT_STATUSES = ["in_production", "ready_for_install", "installing", "in_design", "approved"];

// Column ordering: "Currently Working On" cards first, then urgent (queued in the
// order they became urgent), then everything else. Manual sort_order wins within
// each group; cards without one (new arrivals) fall to the bottom by created date.
const sortColumnItems = (a, b) => {
  if (!!a.is_being_worked !== !!b.is_being_worked) return a.is_being_worked ? -1 : 1;
  if (!!a.is_urgent !== !!b.is_urgent) return a.is_urgent ? -1 : 1;
  return (a.sort_order ?? 999999) - (b.sort_order ?? 999999) || new Date(a.created_date) - new Date(b.created_date);
};


export default function ShopProduction() {
   const navigate = usePaneNavigate();
   const queryClient = useQueryClient();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("production");
  // Opened from the Morning Meeting's "Today's Focus": the board shows only the projects
  // that are in production today, so the meeting reviews that day's work. Read from this
  // tab's own location, so the tab keeps its scope whatever the address bar says.
  const location = useLocation();
  const [focusToday, setFocusToday] = useState(() => isTodayFocus(location.search));
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [annotatingPdf, setAnnotatingPdf] = useState(null);
  const [currentPdfUrl, setCurrentPdfUrl] = useState(null);
  const [currentAnnotations, setCurrentAnnotations] = useState([]);
  const [pickupItem, setPickupItem] = useState(null);

  const [packetsFormContext, setPacketsFormContext] = useState(null); // { project, roomName } for Job Packets add
  const [openFolderContext, setOpenFolderContext] = useState(null); // { project, roomName } to auto-open a folder in Job Packets
  const [roomWorkspace, setRoomWorkspace] = useState(null); // { project, roomName } opened from a card's Room Info
  const [currentUser, setCurrentUser] = useState(null);
  const [reportingStruggle, setReportingStruggle] = useState(null);
  const [givingCompliment, setGivingCompliment] = useState(false);
  const [reportingMissing, setReportingMissing] = useState(null);
  const [viewMissingCardId, setViewMissingCardId] = useState(null);
  const [sendToCutItem, setSendToCutItem] = useState(null);
  // Cut Parts from the plan viewer: { parentItem, plan } while the cut form is open
  const [cutFromPlan, setCutFromPlan] = useState(null);
  const [quickReportItem, setQuickReportItem] = useState(null);
  const [showEndOfDay, setShowEndOfDay] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  // Opened from the 5:25 PM reminder (bell notification or Production Chat button)
  useEffect(() => {
    const openReview = () => setShowEndOfDay(true);
    window.addEventListener("encore:open-end-of-day", openReview);
    return () => window.removeEventListener("encore:open-end-of-day", openReview);
  }, []);
  const [scrollToProjectId, setScrollToProjectId] = useState(null);
  const [pickupFromHighlight, setPickupFromHighlight] = useState(null);
  const [focusStage, setFocusStage] = useState(null); // stage id when viewing a single stage
  const isMobile = useIsMobile();
  const [expandedCardId, setExpandedCardId] = useState(null); // phone view: which compact card is expanded

  // Phone and tablet work one station at a time; the full board stays the default
  // from 1024px up. The chosen station is remembered on this device.
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280
  );
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);
  const isCompact = viewportWidth < 1024;
  const isPhoneWidth = viewportWidth < 640;
  const [storedStage, selectStation] = useStationStage(productionColumns.map(c => c.id));
  // "All Stages" is a tablet option; a phone always lands on a real stage
  const queueStage = storedStage === "all" && isPhoneWidth ? productionColumns[0].id : storedStage;
  const showAllStages = queueStage === "all";

  useEffect(() => {
    base44.auth.me().then(setCurrentUser).catch(() => {});
  }, []);

  const chatUnread = useProductionChatUnread(currentUser);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab) setActiveTab(tab);
    const pid = params.get("project_id");
    if (pid) setScrollToProjectId(pid);
  }, []);

  // Pause background polling when any modal/form is open — prevents refresh interrupting edits
  const anyModalOpen = showForm || !!pickupItem || !!reportingStruggle || givingCompliment || !!reportingMissing || !!quickReportItem || showEndOfDay || !!annotatingPdf || !!sendToCutItem || !!cutFromPlan;

  const {
    data: items = [],
    isError: itemsError,
    error: itemsErrorDetails,
    refetch: refetchItems,
  } = useQuery({
    queryKey: ["productionItems"],
    queryFn: () => base44.entities.ProductionItem.list(),
    staleTime: 30_000,
    // Real-time subscriptions handle instant updates; polling is just a safety net
    refetchInterval: anyModalOpen ? false : 60_000,
  });

  // A failed card fetch must never read as "the board is empty" — keep the reason.
  useEffect(() => {
    if (itemsError) console.error("Failed to load production cards:", itemsErrorDetails);
  }, [itemsError, itemsErrorDetails]);

  // Child cards split off a parent card — missing-items cards and cut cards
  const itemsById = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const missingChildrenByParent = useMemo(() => {
    const map = {};
    for (const it of items) {
      if (!it.parent_card_id || isCutChild(it)) continue;
      (map[it.parent_card_id] = map[it.parent_card_id] || []).push(it);
    }
    return map;
  }, [items]);
  // Cut cards per parent, including merged ones so the parent can show "Cut parts complete"
  const cutChildrenByParent = useMemo(() => {
    const map = {};
    for (const it of items) {
      if (!it.parent_card_id || !isCutChild(it)) continue;
      (map[it.parent_card_id] = map[it.parent_card_id] || []).push(it);
    }
    return map;
  }, [items]);

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list(),
    staleTime: 60_000,
    refetchInterval: anyModalOpen ? false : 60_000,
  });

  const { data: columnMoveLogs = [] } = useQuery({
    queryKey: ["columnMoveLogs"],
    queryFn: () => base44.entities.ColumnMoveLog.list(),
    staleTime: 30_000,
    refetchInterval: anyModalOpen ? false : 60_000,
  });

  // A burst of card events must not fire a points recalculation each time: that alone
  // can exhaust the app's entity-read budget and stall the whole board.
  const pointsRefreshTimer = useRef(null);
  const refreshPointsSoon = useCallback(() => {
    if (pointsRefreshTimer.current) return;
    pointsRefreshTimer.current = setTimeout(() => {
      pointsRefreshTimer.current = null;
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
    }, 4000);
  }, [queryClient]);
  useEffect(() => () => clearTimeout(pointsRefreshTimer.current), []);

  // Real-time subscriptions
  useEffect(() => {
    const unsubItems = base44.entities.ProductionItem.subscribe((event) => {
      queryClient.setQueryData(["productionItems"], (old = []) => {
        if (event.type === "create") return [...old, event.data];
        // Merge: an update event can carry only the changed fields, and replacing the
        // card would drop its stage and take it off the board.
        if (event.type === "update") return old.map(i => i.id === event.id ? { ...i, ...event.data } : i);
        if (event.type === "delete") return old.filter(i => i.id !== event.id);
        return old;
      });
      refreshPointsSoon();
    });
    const unsubLogs = base44.entities.ColumnMoveLog.subscribe((event) => {
      queryClient.setQueryData(["columnMoveLogs"], (old = []) => {
        if (event.type === "create") return [...old, event.data];
        return old;
      });
    });
    return () => { unsubItems(); unsubLogs(); };
  }, [queryClient, refreshPointsSoon]);

  // Projects in an active status, plus any project with production cards on the board
  // (e.g. an early-status job whose cards were sent to production) — so they still show in Job Packets.
  const projectIdsWithCards = new Set(items.filter(i => !i.is_job_info).map(i => i.project_id).filter(Boolean));
  const activeProjects = projects.filter(p =>
    !p.archived && (ACTIVE_PROJECT_STATUSES.includes(p.status) || projectIdsWithCards.has(p.id))
  );

  // "Today's Focus" scoping — the same projects the Morning Meeting lists as in production today.
  const boardItems = useMemo(
    () => (focusToday ? scopeItemsToToday(items, projects) : items),
    [focusToday, items, projects]
  );
  const scopedProjectCount = useMemo(() => {
    if (!focusToday) return 0;
    const idsWithCards = new Set(boardItems.map(i => i.project_id));
    return todayProductionProjects(projects).filter(p => idsWithCards.has(p.id)).length;
  }, [focusToday, boardItems, projects]);

  const getProjectColor = (projectId) => {
    if (!projectId) return null;
    return projects.find(p => p.id === projectId)?.card_color || null;
  };

  const createMutation = useMutation({
    // A new card is worth its uploaded files' points from the moment it exists.
    // Shared with the Sheet Optimizer's Cut card handoff so both create identically.
    mutationFn: (data) => createProductionCard(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["productionItems"] }); setShowForm(false); setEditingItem(null); setPacketsFormContext(null); }
  });

  // Completing a cut card absorbs it back into its parent: the parent never moves,
  // its points never change, and the cut points stay awarded once on the child.
  const mergeCompletedCutCard = async (item) => {
    if (!item?.is_cut_child || !item.parent_card_id) return;
    const parent = itemsById.get(item.parent_card_id) || null;
    try {
      await mergeCutChildIntoParent({ child: item, parent, user: currentUser });
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      toast({
        title: parent ? `Cut parts merged into ${parent.name}` : "Cut card completed",
        description: "The cut work is recorded on the parent card.",
      });
    } catch (error) {
      console.error("Failed to merge the completed cut card:", error);
      toast({ title: "Cut card completed, but the merge did not save", description: error.message, variant: "destructive" });
    }
  };

  // Send to Cut → a linked cut card in the Cut column; the parent stays put
  const handleCreateCutCard = async (cut) => {
    const parent = items.find(i => i.id === cut.parentCardId) || sendToCutItem || cutFromPlan?.parentItem;
    if (!parent) return;
    try {
      const child = await createCutChildCard({ parent, cut, plan: cut.plan });
      setSendToCutItem(null);
      setCutFromPlan(null);
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      toast({ title: `${child.name} added to Cut`, description: cut.description });
    } catch (error) {
      console.error("Failed to create the cut card:", error);
      toast({ title: "Could not create the cut card", description: error.message, variant: "destructive" });
    }
  };

  const updateMutation = useMutation({
    mutationFn: async ({ id, data, syncToProject, pointsEdited }) => {
      // A save in flight must survive an update-triggered reload.
      const release = holdUpdates();
      try {
      const safeData = { ...data, files: (data.files || []).map(f => ({ name: f.name, url: f.url, pts: f.pts, annotations: f.annotations })) };
      const item = items.find(candidate => candidate.id === id);
      // The Edit Production Item modal is the only place a card's points change.
      // Every other save leaves total_points exactly as it is.
      if (pointsEdited && item) {
        const nextPts = data.pts === "" || data.pts === null || data.pts === undefined ? null : Number(data.pts);
        let files = safeData.files || [];
        // Card PTS is authoritative: a single-file card keeps that file's PTS equal to it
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
        queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
        if (safeData.stage === "complete") await mergeCompletedCutCard(item);
      } else {
        await base44.entities.ProductionItem.update(id, safeData);
      }
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
      if (syncToProject && safeData.files && syncToProject.project_id && syncToProject.room_name) {
        const projList = await base44.entities.Project.filter({ id: syncToProject.project_id });
        const proj = projList[0];
        if (proj?.rooms) {
          const updatedRooms = proj.rooms.map(room => {
            if (room.room_name !== syncToProject.room_name) return room;
            return { ...room, files: (room.files || []).map(rf => { const match = safeData.files.find(pf => pf.url === rf.url || pf.name === rf.name); return match ? { ...rf, pts: match.pts } : rf; }) };
          });
          await base44.entities.Project.update(syncToProject.project_id, { rooms: updatedRooms });
          queryClient.invalidateQueries({ queryKey: ["projects"] });
        }
      }
      } finally {
        release();
      }
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["productionItems"] }); setShowForm(false); setEditingItem(null); setPacketsFormContext(null); },
    onError: (error) => {
      console.error("Failed to update production card:", error);
      toast({ title: "Could not save the card or its move history", description: error.message, variant: "destructive" });
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
    }
  });

  const deleteMutation = useMutation({
    // A parent card's cut children go with it, so no cut card is left orphaned
    mutationFn: async (id) => {
      const cutChildren = items.filter(i => i.parent_card_id === id && isCutChild(i));
      for (const child of cutChildren) {
        await base44.entities.ProductionItem.delete(child.id);
      }
      return base44.entities.ProductionItem.delete(id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["productionItems"] })
  });

  const createPickupMutation = useMutation({
    mutationFn: (data) => base44.entities.PickupItem.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["pickupItems"] }); setPickupItem(null); }
  });

  const handleDragEnd = async (result, extraUpdates) => {
    if (!result.destination) return;
    if (result.destination.droppableId === result.source?.droppableId && result.destination.index === result.source?.index) return;

    const itemId = result.draggableId;
    const newStage = result.destination.droppableId;
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    const oldStage = item.stage;

    // Admin-only: within-column reorder — update sort_order for all cards in that column
    if (oldStage === newStage && currentUser?.role === "admin") {
      const columnItems = items
        .filter(i => i.stage === oldStage && !i.is_job_info)
        .sort(sortColumnItems);
      const workingCountBefore = columnItems.filter(i => i.is_being_worked).length;
      // Apply the reorder
      const reordered = [...columnItems];
      const [moved] = reordered.splice(result.source.index, 1);
      reordered.splice(result.destination.index, 0, moved);
      // Dragging across the "Currently Working On" boundary starts/stops working on the card
      const wasWorking = !!moved.is_being_worked;
      const workingAfterRemoval = workingCountBefore - (wasWorking ? 1 : 0);
      let isWorking = wasWorking;
      if (!wasWorking && result.destination.index < workingCountBefore) isWorking = true;
      else if (wasWorking && result.destination.index >= workingAfterRemoval) isWorking = false;
      const finalOrder = reordered.map(it => it.id === moved.id ? { ...it, is_being_worked: isWorking } : it);
      await persistColumnOrder(finalOrder, moved.id, isWorking);
      return;
    }

    if (oldStage === newStage) return;

    const safeFiles = (item.files || []).map(f => ({ name: f.name, url: f.url, pts: f.pts !== undefined ? Number(f.pts) : undefined, annotations: f.annotations }));

    const localDateStr = format(new Date(new Date().toLocaleString("en-US", { timeZone: "America/Denver" })), "yyyy-MM-dd");

    // The card's own point value is what it earns crossing a stage
    const totalPts = computeTotalPoints({ files: safeFiles, pts: item.pts });

    // Preserve the existing exit-visit tracking, without changing total_points.
    const FORWARD_EXITS = {
      cut:        ["face_frame", "complete"],
      face_frame: ["spray", "complete"],
      spray:      ["complete"],
      build:      ["complete"],
    };
    const isForwardMove = (FORWARD_EXITS[oldStage] || []).includes(newStage);

    // Keep source-column visits for legacy history; the card's point value is not a running multiplier.
    const visited = JSON.parse(item.columns_visited || "[]");
    const alreadyExited = visited.includes(oldStage);
    if (isForwardMove && !alreadyExited) visited.push(oldStage);

    // Set completed_date when moving INTO complete (once only)
    let completedDate = item.completed_date;
    if (newStage === "complete" && !completedDate) {
      completedDate = localDateStr;
    }

    // pts_logged / pts_logged_date — written ONCE on first completion
    const ptsLogged = newStage === "complete" && !item.pts_logged ? totalPts : item.pts_logged;
    const ptsLoggedDate = newStage === "complete" && !item.pts_logged_date ? localDateStr : item.pts_logged_date;

    const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
    const updatePayload = productionMovePatch(item, newStage, movedBy, {
      name: item.name, type: item.type,
      project_id: item.project_id, project_name: item.project_name, room_name: item.room_name,
      notes: item.notes, files: safeFiles, pts: item.pts,
      // A move never rewrites the card's points. productionMovePatch stamps the
      // card's current value onto the new stage_move_log entry as a snapshot instead.
      columns_visited: JSON.stringify(visited),
      pts_logged: ptsLogged,
      pts_logged_date: ptsLoggedDate,
      completed_date: completedDate,
      // "Sent back for missing item" badge flag: set on send-back, cleared when the card completes
      sent_back_for_missing: newStage === "complete"
        ? false
        : (extraUpdates?.sent_back_for_missing ?? item.sent_back_for_missing ?? false),
      // Auto-organize: a moved card lands at the bottom of its new column
      // (urgent cards float to the top via the sort, multiple urgents queue in line)
      sort_order: Math.max(-1, ...items.filter(i => i.stage === newStage && !i.is_job_info && i.id !== itemId).map(i => i.sort_order ?? -1)) + 1,
      // Moving to another stage ends "Currently Working On"
      is_being_worked: false,
    });

    // Optimistic update immediately so UI feels instant
    queryClient.setQueryData(["productionItems"], (old = []) =>
      old.map(i => i.id === itemId ? { ...i, ...updatePayload } : i)
    );

    try {
      await persistProductionMove(item, updatePayload, !!extraUpdates?.sent_back_for_missing);
    } catch (error) {
      console.error("Failed to save production move:", error);
      toast({ title: "Could not save the move or its history", description: error.message, variant: "destructive" });
      throw error;
    } finally {
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
    }

    // A finished cut card merges back into its parent card
    if (newStage === "complete") await mergeCompletedCutCard(item);

    if (item?.pickup_item_id) {
      try { await base44.entities.PickupItem.update(item.pickup_item_id, { production_stage: newStage }); queryClient.invalidateQueries({ queryKey: ["pickupItems"] }); } catch (e) {}
    }

    // When the card completes, mark its linked missing items as Completed
    // (and pull them out of the production-stage view on the Missing Items page)
    if (newStage === "complete") {
      try {
        const linked = await base44.entities.MissingItem.filter({ production_item_id: itemId });
        const toComplete = linked.filter(mi => !mi.archived && !["Completed", "Resolved"].includes(mi.status));
        for (const mi of toComplete) {
          try {
            await base44.entities.MissingItem.update(mi.id, { status: "Completed", resolved_date: localDateStr });
          } catch (e) { console.error("Failed to complete linked missing item:", e); }
        }
        if (toComplete.length > 0) queryClient.invalidateQueries({ queryKey: ["missingItems"] });
      } catch (e) { console.error("Failed to fetch linked missing items:", e); }
    }

    if (item?.project_id) {
      try {
        // Use locally-cached project data — avoids extra network round-trip
        const project = projects.find(p => p.id === item.project_id);
        if (project?.rooms) {
          const updatedRooms = project.rooms.map(room => {
            if (room.room_name === item.room_name && room.files) {
              return { ...room, files: room.files.map(file => { const isMatch = item.files?.some(f => f.url === file.url || f.name === file.name); return isMatch ? { ...file, in_production: true, production_stage: newStage } : file; }) };
            }
            return room;
          });
          await base44.entities.Project.update(item.project_id, { rooms: updatedRooms });
          queryClient.invalidateQueries({ queryKey: ["projects"] });
        }
      } catch (error) {}
    }
  };

  // Phone view: move a card to a different stage via tap buttons (no drag needed)
  const handleMobileMove = async (item, newStage) => {
    try {
      await handleDragEnd({ draggableId: item.id, destination: { droppableId: newStage } });
      setExpandedCardId(null);
    } catch (e) {
      console.error("Failed to move card:", e);
    }
  };

  const handleAnnotatePdf = (item, fileIndex) => {
    const file = item.files[fileIndex];
    setAnnotatingPdf({ item, fileIndex });
    setCurrentPdfUrl(file.url);
    setCurrentAnnotations(file.annotations || []);
  };

  const handleSaveAnnotations = (annotations, _notes, keepOpen) => {
    const { item, fileIndex } = annotatingPdf;
    const updatedFiles = [...item.files];
    updatedFiles[fileIndex] = { ...updatedFiles[fileIndex], annotations };
    updateMutation.mutate({ id: item.id, data: { files: updatedFiles }, syncToProject: item.project_id ? { project_id: item.project_id, room_name: item.room_name } : null });
    // keepOpen = comment auto-save from read-only viewer — keep the viewer open
    if (!keepOpen) { setAnnotatingPdf(null); setCurrentPdfUrl(null); setCurrentAnnotations([]); }
    else setCurrentAnnotations(annotations);
  };

  // PTS stats — day, week and month arrive from ONE server call that reads the board's
  // cards once. Asking three times is what tripped the entity-read limit.
  const nowLocal = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Denver" }));
  const weekStartStr = format(startOfWeek(nowLocal, { weekStartsOn: 1 }), "yyyy-MM-dd");
  const monthStartStr = format(startOfMonth(nowLocal), "yyyy-MM-dd");
  const boardPoints = useProductionBoardPoints({
    enabled: !!currentUser,
    weekFrom: weekStartStr,
    monthFrom: monthStartStr,
  });
  const todayStr = boardPoints.date;
  const todayPoints = boardPoints.data;
  const todayPointsError = boardPoints.isError;
  const weekPoints = boardPoints.data?.windows?.week;
  const monthPoints = boardPoints.data?.windows?.month;

  useEffect(() => {
    if (todayPointsError) console.error("Failed to calculate production points:", boardPoints.error);
  }, [todayPointsError, boardPoints.error]);

  const STAT_STAGES = ["face_frame", "spray", "build", "complete"];
  const STAT_LABELS = { face_frame: "Face Frame", spray: "Spray", build: "Build", complete: "Complete" };

  // D/W/M per-stage totals, read from the same figures as the daily pills: D is the
  // pill's own number, W/M sum that same day-by-day calculation across the window.
  const colStats = Object.fromEntries(
    [...new Set([...STAT_STAGES, ...productionColumns.map(c => c.id)])].map(s => [s, {
      day: todayPoints?.points?.[s] || 0,
      week: weekPoints?.points?.[s] || 0,
      month: monthPoints?.points?.[s] || 0,
    }])
  );

  // Today pills use only ProductionItem.total_points, current stage and move timestamps.
  // Calculate on the server over all matching cards, independent of board/list limits.
  const completeCutoff = format(subDays(new Date(), 6), "yyyy-MM-dd");
  const stagePoints = todayPoints?.date === todayStr ? todayPoints.points : null;

  // Stage picker counts for the phone / tablet queue — same scoping as the board columns
  const stationStages = productionColumns.map(column => {
    const colItems = boardItems.filter(i => i.stage === column.id && !i.is_job_info && !i.is_merged);
    const count = column.id === "complete"
      ? colItems.filter(i => !i.completed_date || i.completed_date >= completeCutoff).length
      : colItems.length;
    const pts = column.id === "on_hold" ? null : stagePoints?.[column.id];
    return {
      id: column.id,
      label: column.label.replace(/^\d+\.\s*/, ""),
      count,
      ptsLabel: todayPointsError ? "Unavailable" : pts == null ? null : `${formatStagePoints(pts)} PTS`,
    };
  });

  const queueItemsFor = (stageId) => boardItems
    .filter(i => i.stage === stageId && !i.is_job_info && !i.is_merged)
    .sort(sortColumnItems);

  const returnToFolder = async (item) => {
    const files = (item.files || []).map(f => ({ name: f.name, url: f.url, pts: f.pts, annotations: f.annotations }));
    const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
    try {
      await persistProductionMove(item, productionMovePatch(item, null, movedBy, { files, is_job_info: false }));
    } catch (error) {
      console.error("Failed to return card to its packet:", error);
      toast({ title: "Could not return the card or save its history", description: error.message, variant: "destructive" });
    } finally {
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
    }
  };

  const handleRefresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["productionItems"] }),
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] }),
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
    ]);
  }, [queryClient]);

  // The pull indicator is hidden on >= sm viewports (iPad), so disable the
  // gesture there — otherwise it invisibly swallows taps and stylus strokes.
  const isPhoneViewport = typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;
  const { pullDistance, isRefreshing } = usePullToRefresh(handleRefresh, { disabled: !isPhoneViewport });

  const handleGlbUpdate = (id, fields) => {
    queryClient.setQueryData(["productionItems"], (old = []) => old.map(i => i.id === id ? { ...i, ...fields } : i));
  };

  const handleToggleUrgent = (item) => {
    const next = !item.is_urgent;
    // Urgent cards queue at the top of their column in the order they became urgent:
    // the first urgent card goes to the very top, the next one slots in line after it.
    let newSort = item.sort_order;
    if (next) {
      const columnOthers = items.filter(i => i.stage === item.stage && !i.is_job_info && i.id !== item.id);
      const urgentOthers = columnOthers.filter(i => i.is_urgent).map(i => i.sort_order ?? -1);
      newSort = urgentOthers.length
        ? Math.max(...urgentOthers) + 1
        : Math.max(-1, ...columnOthers.map(i => i.sort_order ?? -1)) + 1;
    }
    queryClient.setQueryData(["productionItems"], (old = []) => old.map(i => i.id === item.id ? { ...i, is_urgent: next, ...(next ? { sort_order: newSort } : {}) } : i));
    base44.entities.ProductionItem.update(item.id, next ? { is_urgent: true, sort_order: newSort } : { is_urgent: false })
      .then(() => {})
      .catch((err) => {
        console.error("Failed to update urgent flag:", err);
        queryClient.setQueryData(["productionItems"], (old = []) => old.map(i => i.id === item.id ? { ...i, is_urgent: !next, sort_order: item.sort_order } : i));
        toast({ title: "Failed to update urgent flag", variant: "destructive" });
      });
  };

  // "Currently Working On" flag — moves the card into the column's working section
  const handleToggleWorking = (item) => {
    const next = !item.is_being_worked;
    const columnOthers = items.filter(i => i.stage === item.stage && !i.is_job_info && i.id !== item.id);
    const newSort = next
      ? Math.max(-1, ...columnOthers.filter(i => i.is_being_worked).map(i => i.sort_order ?? -1)) + 1
      : Math.max(-1, ...columnOthers.map(i => i.sort_order ?? -1)) + 1;
    queryClient.setQueryData(["productionItems"], (old = []) => old.map(i => i.id === item.id ? { ...i, is_being_worked: next, sort_order: newSort } : i));
    base44.entities.ProductionItem.update(item.id, { is_being_worked: next, sort_order: newSort })
      .then(() => toast({ title: next ? "Marked as currently working on" : "Removed from Currently Working On", duration: 3000 }))
      .catch((err) => {
        console.error("Failed to update working flag:", err);
        queryClient.setQueryData(["productionItems"], (old = []) => old.map(i => i.id === item.id ? { ...i, is_being_worked: !next, sort_order: item.sort_order } : i));
        toast({ title: "Failed to update", variant: "destructive" });
      });
  };

  // Save a new card order for one column (used by both drag systems)
  const persistColumnOrder = async (orderedItems, movedId, movedIsWorking) => {
    // Optimistic update
    queryClient.setQueryData(["productionItems"], (old = []) => {
      const orderMap = Object.fromEntries(orderedItems.map((it, idx) => [it.id, idx]));
      return old.map(i => orderMap[i.id] !== undefined ? { ...i, sort_order: orderMap[i.id], ...(i.id === movedId ? { is_being_worked: movedIsWorking } : {}) } : i);
    });
    try {
      await Promise.all(orderedItems.map((it, idx) =>
        base44.entities.ProductionItem.update(it.id, it.id === movedId
          ? { sort_order: idx, is_being_worked: movedIsWorking }
          : { sort_order: idx })
      ));
    } catch (err) {
      console.error("Failed to save card order:", err);
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      toast({ title: "Failed to save the new card order", variant: "destructive" });
    }
  };

  // Focused-column grid: native drag & drop reordering — drag a card between two
  // cards and drop it; a blue bar shows exactly where it will land.
  const gridDragRef = useRef(null);
  const [gridDrag, setGridDrag] = useState(null); // { itemId, overId, pos: "before" | "after" }
  const clearGridDrag = () => { gridDragRef.current = null; setGridDrag(null); };

  const handleGridDrop = async (stage, dragId, targetItem, dropAfter) => {
    clearGridDrag();
    const dragged = items.find(i => i.id === dragId);
    if (!dragged || !targetItem || dragId === targetItem.id) return;
    const columnItems = items.filter(i => i.stage === stage && !i.is_job_info).sort(sortColumnItems);
    const fromIdx = columnItems.findIndex(i => i.id === dragId);
    if (fromIdx < 0) return;
    const reordered = [...columnItems];
    const [moved] = reordered.splice(fromIdx, 1);
    let toIdx = reordered.findIndex(i => i.id === targetItem.id);
    if (toIdx < 0) return;
    if (dropAfter) toIdx += 1;
    reordered.splice(toIdx, 0, moved);
    // Dropping next to a "Currently Working On" card joins that section; dropping
    // next to a regular card leaves it (same as dragging across the divider)
    const neighbor = dropAfter ? reordered[toIdx - 1] : reordered[toIdx + 1];
    const isWorking = neighbor ? !!neighbor.is_being_worked : !!moved.is_being_worked;
    const finalOrder = reordered.map(it => it.id === moved.id ? { ...it, is_being_worked: isWorking } : it);
    await persistColumnOrder(finalOrder, moved.id, isWorking);
  };

  const handleGridDropEnd = async (stage, dragId) => {
    clearGridDrag();
    const dragged = items.find(i => i.id === dragId);
    if (!dragged) return;
    const columnItems = items.filter(i => i.stage === stage && !i.is_job_info).sort(sortColumnItems);
    const fromIdx = columnItems.findIndex(i => i.id === dragId);
    if (fromIdx < 0) return;
    const reordered = [...columnItems];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.push(moved);
    const finalOrder = reordered.map(it => it.id === moved.id ? { ...it, is_being_worked: !!moved.is_being_worked } : it);
    await persistColumnOrder(finalOrder, moved.id, !!moved.is_being_worked);
  };

  // Get CAD files from the project tagged to a specific room
  const getRoomCadFiles = (projectId, roomName) => {
    if (!projectId || !roomName) return [];
    const proj = projects.find(p => p.id === projectId);
    if (!proj?.files) return [];
    const isCad = (f) => {
      const ext = (f.name || "").toLowerCase().split('.').pop();
      return f.tag === "cad_dxf" || f.tag === "cad_file" || ext === "dxf" || ext === "glb" || ext === "gltf";
    };
    return proj.files.filter(f => isCad(f) && f.room_name === roomName);
  };

  // Move a card to a different stage via dropdown (same logic as drag-end)
  const handleMoveStage = async (item, newStage, extraUpdates) => {
    if (item.stage === newStage) return;
    await handleDragEnd({
      draggableId: item.id,
      source: { droppableId: item.stage, index: 0 },
      destination: { droppableId: newStage, index: 0 },
    }, extraUpdates);
  };

  const sharedCardProps = {
    currentUser,
    onAnnotate: handleAnnotatePdf,
    getProjectColor,
    getRoomCadFiles,
    onMoveStage: handleMoveStage,
    onPickup: (item) => setPickupItem({ project_id: item.project_id, project_name: item.project_name, room_name: item.room_name, production_item_id: item.id }),
    onReportMissing: (item) => setReportingMissing(item),
    onQuickReportMissing: (item) => setQuickReportItem(item),

    onEdit: (item) => { setEditingItem(item); setShowForm(true); },
    onDelete: (id) => deleteMutation.mutate(id),
    onUpdate: handleGlbUpdate,
    onToggleUrgent: handleToggleUrgent,
    onToggleWorking: (item) => { if (item.stage) handleToggleWorking(item); },
    // Child-card links: parent badges + "From <parent>" badge on child cards
    itemsById,
    missingChildrenByParent,
    cutChildrenByParent,
    onSendToCut: (item) => setSendToCutItem(item),
    onViewMissingCard: (id) => setViewMissingCardId(id),
    // Opens the combined room workspace for the card's room
    onOpenRoomInfo: (item) => {
      const proj = projects.find(p => p.id === item.project_id);
      if (proj && item.room_name) setRoomWorkspace({ project: proj, roomName: item.room_name });
    },
  };

  // Production board and station queue cards: the column or station already names
  // the card's stage, so the face drops the duplicate stage chip.
  const boardCardProps = { ...sharedCardProps, hideStageChip: true };

  // Complete column renders through CompleteStageCards (grouped by completion
  // date), so it needs a card renderer without drag handles.
  const renderCompleteCard = (item) => {
    const proj = projects.find(p => p.id === item.project_id);
    const hasRoom = proj?.rooms?.some(r => r.room_name === item.room_name);
    const card = (
      <SafeProductionCard
        item={item}
        {...boardCardProps}
        roomCadFiles={getRoomCadFiles(item.project_id, item.room_name)}
        onReturnToFolder={currentUser?.role === "admin" && hasRoom ? returnToFolder : undefined}
        roomFolderLabel={hasRoom ? item.room_name : undefined}
        onOpenRoomFolder={hasRoom ? () => { setOpenFolderContext({ projectId: item.project_id, roomName: item.room_name }); setActiveTab("job_packets"); } : undefined}
      />
    );
    // Phone / iPad: the station queue shows the card face and its actions directly,
    // so nothing has to be expanded to reach the hammer, Cutlist, Room Info or More.
    return card;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
        <ProductionHeader
          points={todayPoints?.points}
          series={todayPoints?.series}
          loading={!todayPoints && !todayPointsError}
          error={todayPointsError}
          onOpenPacing={() => setActiveTab("pacing")}
          onEndOfDay={() => setShowEndOfDay(true)}
          onReportMissing={() => setReportingMissing(true)}
          onReportStruggle={() => setReportingStruggle(true)}
          onWellDone={() => setGivingCompliment(true)}
          onMistake={() => navigate("/MistakeReport")}
          onAddItem={() => setShowForm(true)}
          onSearch={() => setShowSearch(true)}
        />

        <ProductionSearchDialog
          open={showSearch}
          onOpenChange={setShowSearch}
          items={items}
          stageLabels={Object.fromEntries(productionColumns.map(c => [c.id, c.label.replace(/^\d+\.\s*/, "")]))}
          onSelect={(projectId) => {
            setShowSearch(false);
            navigate(createPageUrl("ProjectDetails") + "?id=" + projectId);
          }}
        />

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <ProductionTabStrip activeTab={activeTab} chatUnread={chatUnread} onSelectTab={setActiveTab} />

          {/* ── PRODUCTION TAB ── */}
          <TabsContent value="production" className="mt-0">
            <BoardErrorBanner
              itemsError={itemsError ? itemsErrorDetails?.message : null}
              pointsError={todayPointsError ? boardPoints.error?.message : null}
              onRetry={() => { refetchItems(); boardPoints.refetch(); }}
            />
            {/* Phone / tablet: one station at a time, full width, no sideways scrolling */}
            {isCompact && (
              <StationQueue
                stages={stationStages}
                stage={queueStage}
                onStageChange={selectStation}
                allowAllStages={!isPhoneWidth}
                showAll={showAllStages}
                onShowAll={() => selectStation(showAllStages ? productionColumns[0].id : "all")}
              >
                {showAllStages ? null : queueStage === "complete" ? (
                  <CompleteStageCards items={queueItemsFor("complete")} isFocused={false} renderCard={renderCompleteCard} />
                ) : (
                  <div className="space-y-2.5">
                    {queueItemsFor(queueStage).map(item => (
                      <div key={item.id}>{renderCompleteCard(item)}</div>
                    ))}
                  </div>
                )}
              </StationQueue>
            )}

            {/* The existing board stays mounted and untouched — it is the desktop view
                and the tablet's All Stages option. */}
            <div className={isCompact && !showAllStages ? "hidden" : undefined}>
            <DragDropContext onDragEnd={handleDragEnd}>
              {/* Today's production banner (opened from the Morning Meeting) */}
              {focusToday && (
                <div className="mb-3 flex items-center gap-2 flex-wrap">
                  <span className="text-sm text-slate-600">
                    Today's production —{" "}
                    <span className="font-semibold text-slate-900">
                      {scopedProjectCount} project{scopedProjectCount === 1 ? "" : "s"}
                    </span>{" "}
                    in production
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setFocusToday(false)} className="h-7">
                    Show all work
                  </Button>
                </div>
              )}
              {/* Focused-stage banner */}
              {focusStage && (
                <div className="mb-3 flex items-center gap-2">
                  <span className="text-sm text-slate-600">
                    Showing only <span className="font-semibold text-slate-900">{productionColumns.find(c => c.id === focusStage)?.label}</span>
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setFocusStage(null)} className="h-7">
                    <X className="w-3.5 h-3.5 mr-1" /> Show All Stages
                  </Button>
                </div>
              )}
              <div className={`flex overflow-x-auto pb-4 ${focusStage ? "gap-1.5 lg:gap-4" : "gap-4"}`}>
                {productionColumns.map((column, colIdx) => {
                  const isFocused = focusStage === column.id;
                  const isCollapsed = !!focusStage && !isFocused;
                  const columnItems = boardItems
                    .filter(i => i.stage === column.id && !i.is_job_info && !i.is_merged)
                    .sort(sortColumnItems);
                  const workingCount = columnItems.filter(i => i.is_being_worked).length;
                  // Stage departures, except Complete: net arrivals in the window.
                  const colPts = stagePoints?.[column.id];
                  // Complete column: cards older than a week are hidden from the board view
                  const completeVisibleCount = column.id === "complete"
                    ? columnItems.filter(i => !i.completed_date || i.completed_date >= completeCutoff).length
                    : columnItems.length;

                  return (
                    <div key={column.id} className={isCollapsed ? "hidden lg:flex lg:flex-shrink-0 lg:w-8 xl:w-16" : isFocused ? (isMobile ? "w-full flex-shrink-0" : "flex-1 min-w-0") : "flex-shrink-0 w-80"}>
                      <div className="mb-3 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setFocusStage(isFocused ? null : column.id)}
                          title={isFocused ? "Show all stages" : `View only ${column.label.replace(/^\d+\.\s*/, "")}`}
                          className="flex items-center gap-2 rounded hover:bg-slate-100 px-1.5 py-1 -mx-1.5 transition-colors cursor-pointer"
                        >
                          {isCollapsed ? (
                            <span className="text-xs font-semibold text-slate-500">{completeVisibleCount}</span>
                          ) : (
                            <>
                              <h2 className="font-semibold text-slate-700">{column.label}</h2>
                              {column.id !== "on_hold" && (
                                <span
                                  title={`${column.id === "complete" ? "Net points arrived in Complete" : "Points crossed"} today in America/Denver (${todayStr})`}
                                  data-today-stage={column.id}
                                  aria-busy={!stagePoints && !todayPointsError}
                                  className="flex flex-col items-center leading-none text-green-700 bg-green-100 border border-green-200 rounded-full px-2 py-0.5"
                                >
                                  <span className="text-[8px] font-semibold uppercase tracking-wide opacity-70">Today</span>
                                  <span className="text-xs font-bold mt-0.5">{todayPointsError ? "Unavailable" : colPts == null ? "…" : `${formatStagePoints(colPts)} PTS`}</span>
                                </span>
                              )}
                            </>
                          )}
                        </button>
                        {!isCollapsed && (
                          <Badge variant="outline" className="text-xs">{completeVisibleCount}</Badge>
                        )}
                      </div>
                      <Droppable droppableId={column.id}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.droppableProps}
                            className={`rounded-lg transition-colors md:max-h-[calc(100vh_-_280px)] md:overflow-y-auto ${isCollapsed ? "p-1 border border-dashed border-slate-300" : "p-3"} ${snapshot.isDraggingOver ? "bg-slate-200" : column.color}`}
                            style={{ minHeight: isCollapsed ? 280 : 200 }}
                          >
                            {isCollapsed ? (
                              <div className="h-full flex items-center justify-center" title={`Drop to move to ${column.label.replace(/^\d+\.\s*/, "")}`}>
                                <span className="text-xs font-semibold text-slate-500 select-none" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>
                                  {column.label}
                                </span>
                              </div>
                            ) : (
                              <div
                                className={isFocused ? "grid gap-2 md:gap-3 grid-cols-1 md:grid-cols-3" : "space-y-3"}
                                onDragOver={isFocused ? (e) => { if (gridDragRef.current != null) e.preventDefault(); } : undefined}
                                onDrop={isFocused ? (e) => {
                                  if (!gridDragRef.current) return;
                                  e.preventDefault();
                                  handleGridDropEnd(column.id, gridDragRef.current || e.dataTransfer.getData("text/plain"));
                                } : undefined}
                              >
                                {column.id === "complete" && (
                                  <CompleteStageCards
                                    items={columnItems}
                                    isFocused={isFocused}
                                    renderCard={renderCompleteCard}
                                  />
                                )}
                                {(column.id === "complete" ? [] : columnItems).map((item, index) => {
                                  const proj = projects.find(p => p.id === item.project_id);
                                  const hasRoom = proj?.rooms?.some(r => r.room_name === item.room_name);
                                  return (
                                  <Fragment key={item.id}>
                                    {index === workingCount && workingCount > 0 && (
                                      <div className="flex items-center gap-2 my-1" style={isFocused ? { gridColumn: "1 / -1" } : undefined}>
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 bg-blue-100 border border-blue-300 rounded-full px-2.5 py-1 flex items-center gap-1.5 flex-shrink-0">
                                          <Hammer className="w-3 h-3" /> Currently Working On ({workingCount})
                                        </span>
                                        <div className="flex-1 h-px bg-blue-200" />
                                      </div>
                                    )}
                                  {isFocused ? (
                                    /* Focused grid: native drag & drop — drop between two
                                       cards places the dragged card there (blue bar = landing spot) */
                                    <div
                                      draggable
                                      onDragStart={(e) => {
                                        e.dataTransfer.effectAllowed = "move";
                                        e.dataTransfer.setData("text/plain", item.id);
                                        gridDragRef.current = item.id;
                                        setGridDrag({ itemId: item.id, overId: null, pos: null });
                                      }}
                                      onDragEnd={clearGridDrag}
                                      onDragOver={(e) => {
                                        if (gridDragRef.current == null || gridDragRef.current === item.id) return;
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = "move";
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        const after = (e.clientX - rect.left) > rect.width / 2;
                                        if (gridDrag?.overId !== item.id || gridDrag?.pos !== after) {
                                          setGridDrag({ itemId: gridDragRef.current, overId: item.id, pos: after ? "after" : "before" });
                                        }
                                      }}
                                      onDrop={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        const dragId = gridDragRef.current || e.dataTransfer.getData("text/plain");
                                        const dropAfter = gridDrag?.overId === item.id && gridDrag?.pos === "after";
                                        handleGridDrop(column.id, dragId, item, dropAfter);
                                      }}
                                      className="relative"
                                    >
                                      {isMobile ? (
                                        <MobileCompactCard
                                          jobName={item.project_name}
                                          roomName={item.room_name}
                                          cardName={item.name}
                                          isUrgent={item.is_urgent && item.stage !== "complete"}
                                          isBeingWorked={item.is_being_worked}
                                          expanded={expandedCardId === item.id}
                                          onToggle={() => setExpandedCardId(expandedCardId === item.id ? null : item.id)}
                                          moveStages={productionColumns.filter(c => c.id !== item.stage).map(c => ({ id: c.id, label: c.label.replace(/^\d+\.\s*/, "") }))}
                                          onMove={(stageId) => handleMobileMove(item, stageId)}
                                        >
                                          <SafeProductionCard
                                            item={item}
                                            {...boardCardProps}
                                            roomCadFiles={getRoomCadFiles(item.project_id, item.room_name)}
                                            onReturnToFolder={currentUser?.role === "admin" && hasRoom ? returnToFolder : undefined}
                                            roomFolderLabel={hasRoom ? item.room_name : undefined}
                                            onOpenRoomFolder={hasRoom ? () => { setOpenFolderContext({ projectId: item.project_id, roomName: item.room_name }); setActiveTab("job_packets"); } : undefined}
                                          />
                                        </MobileCompactCard>
                                      ) : (
                                        <SafeProductionCard
                                          item={item}
                                          compact
                                          {...boardCardProps}
                                          roomCadFiles={getRoomCadFiles(item.project_id, item.room_name)}
                                          onReturnToFolder={currentUser?.role === "admin" && hasRoom ? returnToFolder : undefined}
                                          roomFolderLabel={hasRoom ? item.room_name : undefined}
                                          onOpenRoomFolder={hasRoom ? () => { setOpenFolderContext({ projectId: item.project_id, roomName: item.room_name }); setActiveTab("job_packets"); } : undefined}
                                        />
                                      )}
                                      {gridDrag?.overId === item.id && (
                                        <div className={`absolute top-1 bottom-1 w-1 rounded-full bg-blue-500 z-20 ${gridDrag.pos === "after" ? "-right-1.5" : "-left-1.5"}`} />
                                      )}
                                    </div>
                                  ) : (
                                  <Draggable draggableId={item.id} index={index}>
                                   {(provided, snapshot) => {
                                     const proj = projects.find(p => p.id === item.project_id);
                                     const hasRoom = proj?.rooms?.some(r => r.room_name === item.room_name);
                                     return (
                                       <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}>
                                         {isMobile ? (
                                           <MobileCompactCard
                                             jobName={item.project_name}
                                             roomName={item.room_name}
                                             cardName={item.name}
                                             isUrgent={item.is_urgent && item.stage !== "complete"}
                                             isBeingWorked={item.is_being_worked}
                                             expanded={expandedCardId === item.id}
                                             onToggle={() => setExpandedCardId(expandedCardId === item.id ? null : item.id)}
                                             moveStages={productionColumns.filter(c => c.id !== item.stage).map(c => ({ id: c.id, label: c.label.replace(/^\d+\.\s*/, "") }))}
                                             onMove={(stageId) => handleMobileMove(item, stageId)}
                                           >
                                             <SafeProductionCard
                                               item={item}
                                               isDragging={snapshot.isDragging}
                                               {...boardCardProps}
                                               roomCadFiles={getRoomCadFiles(item.project_id, item.room_name)}
                                               onReturnToFolder={currentUser?.role === "admin" && hasRoom ? returnToFolder : undefined}
                                               roomFolderLabel={hasRoom ? item.room_name : undefined}
                                               onOpenRoomFolder={hasRoom ? () => { setOpenFolderContext({ projectId: item.project_id, roomName: item.room_name }); setActiveTab("job_packets"); } : undefined}
                                             />
                                           </MobileCompactCard>
                                         ) : (
                                           <SafeProductionCard
                                             item={item}
                                             isDragging={snapshot.isDragging}
                                             {...boardCardProps}
                                             roomCadFiles={getRoomCadFiles(item.project_id, item.room_name)}
                                             onReturnToFolder={currentUser?.role === "admin" && hasRoom ? returnToFolder : undefined}
                                             roomFolderLabel={hasRoom ? item.room_name : undefined}
                                             onOpenRoomFolder={hasRoom ? () => { setOpenFolderContext({ projectId: item.project_id, roomName: item.room_name }); setActiveTab("job_packets"); } : undefined}
                                           />
                                         )}
                                       </div>
                                     );
                                   }}
                                  </Draggable>
                                  )}
                                  </Fragment>
                                  );
                                })}
                              </div>
                            )}
                            {provided.placeholder}
                          </div>
                        )}
                      </Droppable>
                    </div>
                  );
                })}
              </div>
            </DragDropContext>
            </div>
          </TabsContent>

          {/* ── PACING TAB ── */}
          <TabsContent value="pacing" className="mt-0 space-y-3">
            <StageDetailCards stages={STAT_STAGES} labels={STAT_LABELS} stats={colStats} />
            <PacingView
              points={todayPoints?.points}
              series={todayPoints?.series}
              loading={!todayPoints}
              error={todayPointsError}
            />
          </TabsContent>

          {/* ── MISSING ITEMS TAB ── */}
          <TabsContent value="missing_items" className="mt-0">
            <ProductionMissingItemsTab currentUser={currentUser} />
          </TabsContent>

          {/* ── PRODUCTION CHAT TAB ── */}
          <TabsContent value="production_chat" className="mt-0">
            <ProductionChatTab currentUser={currentUser} />
          </TabsContent>

          {/* ── MOVE HISTORY TAB ── */}
          <TabsContent value="move_history" className="mt-0">
            <MoveHistoryTab
              columnMoveLogs={columnMoveLogs}
              items={items}
              onEdit={(item) => { setEditingItem(item); setShowForm(true); }}
            />
          </TabsContent>

          {/* ── JOB PACKETS TAB ── */}
          <TabsContent value="job_packets" className="mt-0">
            <JobPacketsTab
            projects={activeProjects}
            items={items}
            openFolderContext={openFolderContext}
            scrollToProjectId={scrollToProjectId}
            onFolderOpened={() => setOpenFolderContext(null)}
            onAddCard={(project, roomName) => {
              setPacketsFormContext({ project, roomName });
              setEditingItem({ project_id: project.id, project_name: project.project_name, room_name: roomName, is_job_info: false, type: "cabinet", stage: null });
              setShowForm(true);
            }}
            onSendToProduction={async (selectedItems, stage = "cut") => {
              // New arrivals land at the bottom of the destination column
              let nextSort = Math.max(-1, ...items.filter(i => i.stage === stage && !i.is_job_info).map(i => i.sort_order ?? -1)) + 1;
              const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
              try {
                for (const item of selectedItems) {
                  if (item.stage === stage) continue;
                  await persistProductionMove(item, productionMovePatch(item, stage, movedBy, {
                    is_job_info: false,
                    sort_order: nextSort++,
                    is_being_worked: false
                  }));
                }
                setActiveTab("production");
              } catch (error) {
                console.error("Failed to send cards to production:", error);
                toast({ title: "Could not send all cards", description: error.message, variant: "destructive" });
              } finally {
                queryClient.invalidateQueries({ queryKey: ["productionItems"] });
                queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
                queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
              }
            }}
            sharedCardProps={sharedCardProps}
            />
          </TabsContent>
        </Tabs>

        {/* Forms */}
        <ProductionItemForm
          open={showForm}
          onOpenChange={(open) => { setShowForm(open); if (!open) { setEditingItem(null); setPacketsFormContext(null); } }}
          onSubmit={(data) => {
            const finalData = (packetsFormContext && !editingItem?.id)
              ? { ...data, is_job_info: false, project_id: packetsFormContext.project.id, project_name: packetsFormContext.project.project_name, room_name: packetsFormContext.roomName }
              : data;
            if (editingItem?.id) {
              // A save from this modal is the one explicit point edit
              updateMutation.mutate({ id: editingItem.id, data: finalData, pointsEdited: true, syncToProject: editingItem.project_id ? { project_id: editingItem.project_id, room_name: editingItem.room_name } : null });
            } else {
              createMutation.mutate(finalData);
            }
          }}
          initialData={editingItem ? { ...editingItem } : null}
          rooms={editingItem?.project_id ? (projects.find(p => p.id === editingItem.project_id)?.rooms || []) : []}
          isLoading={createMutation.isPending || updateMutation.isPending}
        />

        {pickupItem && (
          <PickupItemForm
            open={!!pickupItem}
            onOpenChange={(open) => { if (!open) setPickupItem(null); }}
            onSubmit={(data) => createPickupMutation.mutate({ ...data, source: "production", production_item_id: pickupItem.production_item_id })}
            projectId={pickupItem.project_id}
            projectName={pickupItem.project_name}
            rooms={projects.find(p => p.id === pickupItem.project_id)?.rooms || []}
            initialData={{ room_name: pickupItem.room_name }}
            isLoading={createPickupMutation.isPending}
          />
        )}

        <ReportStruggleDialog
          open={!!reportingStruggle}
          onOpenChange={(open) => { if (!open) setReportingStruggle(false); }}
        />

        {quickReportItem && (
          <QuickReportMissingDialog
            open={!!quickReportItem}
            onOpenChange={(open) => { if (!open) setQuickReportItem(null); }}
            item={quickReportItem}
            currentUser={currentUser}
          />
        )}

        <GiveComplimentDialog
          open={givingCompliment}
          onOpenChange={setGivingCompliment}
        />

        <ReportMissingDialog
          open={!!reportingMissing}
          onOpenChange={(open) => { if (!open) setReportingMissing(null); }}
          currentUser={currentUser}
          prefillItem={reportingMissing !== true ? reportingMissing : null}
        />

        <MissingItemCardViewerDialog cardId={viewMissingCardId} onClose={() => setViewMissingCardId(null)} />

        <SendToCutDialog
          item={sendToCutItem || cutFromPlan?.parentItem || null}
          plan={cutFromPlan?.plan || null}
          onClose={() => { setSendToCutItem(null); setCutFromPlan(null); }}
          onCreate={handleCreateCutCard}
        />

        <EndOfDayDialog
          open={showEndOfDay}
          onOpenChange={setShowEndOfDay}
          currentUser={currentUser}
        />

        {annotatingPdf && currentPdfUrl && (
          <PDFAnnotator
            open={true}
            onOpenChange={() => { setAnnotatingPdf(null); setCurrentPdfUrl(null); setCurrentAnnotations([]); }}
            pdfUrl={currentPdfUrl}
            annotations={currentAnnotations}
            onSave={handleSaveAnnotations}
            currentUserName={currentUser?.full_name || currentUser?.email || ""}
            roomInfo={{
              projectId: annotatingPdf.item.project_id,
              projectName: annotatingPdf.item.project_name,
              roomName: annotatingPdf.item.room_name,
            }}
            onRequestPickup={({ crops, pageDataUrl, pageNumber }) => {
              setPickupFromHighlight({ crops, pageDataUrl, pageNumber, productionItem: annotatingPdf.item, currentUser });
            }}
            onRequestMissing={({ crops, pageDataUrl, pageNumber }) => {
              setPickupFromHighlight({ crops, pageDataUrl, pageNumber, productionItem: annotatingPdf.item, currentUser });
            }}
            onQuickReportMissing={() => setQuickReportItem(annotatingPdf.item)}
            onCutParts={(plan) => setCutFromPlan({ parentItem: annotatingPdf.item, plan })}
          />
        )}

        {pickupFromHighlight && (
          <PickupFromHighlightDialog
            open={!!pickupFromHighlight}
            onOpenChange={(o) => { if (!o) setPickupFromHighlight(null); }}
            crops={pickupFromHighlight.crops}
            pageDataUrl={pickupFromHighlight.pageDataUrl}
            pageNumber={pickupFromHighlight.pageNumber}
            productionItem={pickupFromHighlight.productionItem}
            currentUser={pickupFromHighlight.currentUser}
          />
        )}

        {roomWorkspace && (
          <RoomWorkspace
            project={roomWorkspace.project}
            roomName={roomWorkspace.roomName}
            items={items}
            currentUser={currentUser}
            cardProps={sharedCardProps}
            onClose={() => setRoomWorkspace(null)}
            backLabel="Back to Production"
            initialView="info"
          />
        )}
      </div>
    </div>
  );
}