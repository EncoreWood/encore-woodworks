import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Download,
  Trash2,
  Loader2,
  Ruler,
  Box,
  DoorOpen,
  SquareDashed,
  Save,
  Armchair,
  Crosshair,
  MapPin,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { base44 } from "@/api/base44Client";
import FloorPlanViewer from "./FloorPlanViewer";
import RoomScan3DViewer from "./RoomScan3DViewer";
import RoomScanMeasurements from "./RoomScanMeasurements";
import ScanPhotosSection from "./ScanPhotosSection";
import ScanNotesEditor from "./ScanNotesEditor";
import ScanMarkerEditor from "./ScanMarkerEditor";
import { defaultMarkerHeight, snapToWall } from "@/lib/roomScanMarkers";
import { openScanUsdz } from "@/lib/roomScanBridge";
import { downloadRoomScanEdf } from "@/lib/roomScanEdf";
import { formatFeetInches } from "@/lib/roomScanModel";

function Stat({ icon: Icon, label, value }) {
  return (
    <span className="flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
      <Icon className="w-3 h-3 text-slate-400" />
      <span className="font-semibold text-slate-800">{value}</span>
      {label}
    </span>
  );
}

// The furniture choice is remembered for the session, so it carries from one
// scan to the next instead of resetting to on every time a scan is opened.
let furnitureVisible = true;
// Markers are remembered the same way, and are independent of the furniture
let markersVisible = true;

/**
 * One saved room scan: the interactive floor plan beside its measurements, where
 * dimensions can be overridden, verified and noted, and the 3D .usdz downloaded.
 */
export default function RoomScanDetailDialog({ scan, open, onOpenChange, onDeleted }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [record, setRecord] = useState(scan);
  const [selectedKey, setSelectedKey] = useState(null);
  const [viewMode, setViewMode] = useState("2d");
  const [showFurniture, setShowFurniture] = useState(furnitureVisible);
  const [showMarkers, setShowMarkers] = useState(markersVisible);
  const [addingMarker, setAddingMarker] = useState(false);
  const [markerDraft, setMarkerDraft] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [me, setMe] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setMe).catch(() => {});
  }, []);

  useEffect(() => {
    setRecord(scan);
    setSelectedKey(null);
    setViewMode("2d");
    setShowFurniture(furnitureVisible);
    setShowMarkers(markersVisible);
    setAddingMarker(false);
    setMarkerDraft(null);
    setConfirmDelete(false);
  }, [scan?.id, scan?.scanned_at]);

  if (!record) return null;

  const toggleFurniture = () => {
    const next = !showFurniture;
    furnitureVisible = next;
    setShowFurniture(next);
  };

  const toggleMarkers = () => {
    const next = !showMarkers;
    markersVisible = next;
    setShowMarkers(next);
  };

  const summary = record.summary || {};
  // A scan that could not be saved opens as a preview: it has no record yet.
  const unsaved = !record.id;
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["roomScans", record.job_id, record.room_name] });

  const updateItem = async (kind, id, patch) => {
    const list = (record[kind] || []).map((item) => (item.id === id ? { ...item, ...patch } : item));
    setRecord((prev) => ({ ...prev, [kind]: list }));
    if (unsaved) return; // an unsaved preview keeps its edits until it is saved
    try {
      await base44.entities.RoomScan.update(record.id, { [kind]: list });
      invalidate();
    } catch (error) {
      toast({ title: "Could not save the measurement", description: error.message, variant: "destructive" });
    }
  };

  // Photos, notes and markers go through the server, which checks the caller
  // against the shop roster, so a client portal account can never write them.
  const saveContent = async (patch) => {
    try {
      const response = await base44.functions.invoke("updateRoomScanContent", {
        scan_id: record.id,
        ...patch,
      });
      if (response?.data?.error) return response.data.error;
      invalidate();
      return "";
    } catch (error) {
      return error?.response?.data?.error || error.message;
    }
  };

  const savePhotos = async (next) => {
    setRecord((prev) => ({ ...prev, photos: next }));
    if (unsaved) return;
    const problem = await saveContent({ photos: next });
    if (problem) toast({ title: "Could not save the photo", description: problem, variant: "destructive" });
  };

  const saveNotes = async (text) => {
    const editedBy = me?.full_name || me?.email || "";
    const editedAt = new Date().toISOString();
    setRecord((prev) => ({ ...prev, notes: text, notes_edited_by: editedBy, notes_edited_at: editedAt }));
    if (unsaved) return;
    const problem = await saveContent({
      notes: text,
      notes_edited_by: editedBy,
      notes_edited_at: editedAt,
    });
    if (problem) toast({ title: "Could not save the notes", description: problem, variant: "destructive" });
  };

  const saveMarkers = async (next) => {
    setRecord((prev) => ({ ...prev, markers: next }));
    if (unsaved) return;
    const problem = await saveContent({ markers: next });
    if (problem) toast({ title: "Could not save the marker", description: problem, variant: "destructive" });
  };

  // A tap on the plan snaps to the nearest wall before the form opens
  const placeMarker = (point) => {
    const snap = snapToWall(record, point);
    if (!snap) {
      toast({ title: "No wall to snap to", description: "This scan has no walls yet.", variant: "destructive" });
      return;
    }
    setMarkerDraft({
      _key: `new-${Date.now()}`,
      ...snap,
      type: "outlet",
      height_in: defaultMarkerHeight("outlet"),
      note: "",
    });
  };

  // The same edit form opens from a tap on the plan or on the 3D model
  const editMarker = (marker) => setMarkerDraft({ _key: marker.id, ...marker });

  const commitMarker = async (marker) => {
    const { _key, ...clean } = marker;
    const list = record.markers || [];
    const exists = list.some((item) => String(item.id) === String(clean.id));
    const next = exists
      ? list.map((item) => (String(item.id) === String(clean.id) ? clean : item))
      : [
          ...list,
          {
            ...clean,
            id: `m${Date.now().toString(36)}`,
            created_by: me?.full_name || me?.email || "",
            created_at: new Date().toISOString(),
          },
        ];
    setMarkerDraft(null);
    setAddingMarker(false);
    await saveMarkers(next);
  };

  const deleteMarker = async (id) => {
    const next = (record.markers || []).filter((item) => String(item.id) !== String(id));
    setMarkerDraft(null);
    setAddingMarker(false);
    await saveMarkers(next);
  };

  const saveScan = async () => {
    setSaving(true);
    try {
      const created = await base44.entities.RoomScan.create({
        job_id: record.job_id || "",
        room_id: record.room_id || "",
        job_name: record.job_name || "",
        room_name: record.room_name || "",
        name: record.name || "",
        scanned_at: record.scanned_at,
        summary: record.summary,
        walls: record.walls || [],
        doors: record.doors || [],
        windows: record.windows || [],
        openings: record.openings || [],
        objects: record.objects || [],
        notes: record.notes || "",
        notes_edited_by: record.notes_edited_by || "",
        notes_edited_at: record.notes_edited_at || "",
        photos: record.photos || [],
        markers: record.markers || [],
        ...(record.usdz_url ? { usdz_url: record.usdz_url } : {}),
      });
      setRecord(created);
      invalidate();
      toast({ title: `Scan saved to ${created.room_name || record.room_name}` });
    } catch (error) {
      toast({ title: "Could not save the room scan", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const downloadUsdz = async () => {
    if (!record.usdz_url) return;
    setDownloading(true);
    try {
      await openScanUsdz(record.usdz_url);
    } catch (error) {
      toast({ title: "Could not open the 3D scan", description: error.message, variant: "destructive" });
    } finally {
      setDownloading(false);
    }
  };

  const downloadMozaik = () => {
    try {
      downloadRoomScanEdf(record);
      toast({ title: "Mozaik file downloaded. In Mozaik, use Laser Import on the Room tab." });
    } catch (error) {
      toast({ title: "Could not build the Mozaik file", description: error.message, variant: "destructive" });
    }
  };

  const remove = async () => {
    if (!record.id) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await base44.entities.RoomScan.delete(record.id);
      invalidate();
      onOpenChange?.(false);
      onDeleted?.();
    } catch (error) {
      toast({ title: "Could not delete the scan", description: error.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[96vw] lg:max-w-6xl w-full h-[86dvh] p-0 gap-0 overflow-hidden flex flex-col">
        <div className="flex items-start justify-between gap-2 px-4 pr-12 py-3 border-b border-slate-200 bg-slate-50 flex-shrink-0">
          <div className="min-w-0">
            <DialogTitle className="text-sm font-bold text-slate-900 truncate">
              {record.name || "Room scan"}
            </DialogTitle>
            <p className="text-[11px] text-slate-500 truncate">
              {[record.job_name, record.room_name].filter(Boolean).join(" / ")}
              {record.scanned_at ? ` · ${format(new Date(record.scanned_at), "MMM d, yyyy h:mm a")}` : ""}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              <Stat icon={SquareDashed} label="walls" value={summary.wallCount ?? 0} />
              <Stat icon={DoorOpen} label="doors" value={summary.doorCount ?? 0} />
              <Stat icon={Box} label="fixtures" value={summary.objectCount ?? 0} />
              <Stat icon={Ruler} label="floor" value={`${summary.estimatedFloorAreaSqFt ?? 0} sq ft`} />
              {summary.ceilingHeightInches > 0 && (
                <Stat icon={Ruler} label="ceiling" value={formatFeetInches(summary.ceilingHeightInches)} />
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {record.usdz_url && (
              <button
                type="button"
                onClick={downloadUsdz}
                disabled={downloading}
                className="flex items-center gap-1 h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                title="Download the 3D scan (.usdz)"
              >
                {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                3D Scan
              </button>
            )}
            {unsaved ? (
              <button
                type="button"
                onClick={saveScan}
                disabled={saving}
                className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-50"
                title="Save this scan to the room"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save scan
              </button>
            ) : (
              <button
                type="button"
                onClick={remove}
                className={`flex items-center gap-1 h-8 px-2 rounded-lg border text-xs font-semibold ${
                  confirmDelete
                    ? "border-red-300 bg-red-600 text-white hover:bg-red-700"
                    : "border-slate-300 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600"
                }`}
                title={confirmDelete ? "Tap again to delete this scan" : "Delete this scan"}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {confirmDelete ? "Confirm" : ""}
              </button>
            )}
          </div>
        </div>

        {/* A phone scrolls this whole body, so the plan keeps a usable height */}
        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden md:flex md:flex-col lg:flex-row">
          <div className="relative flex flex-col md:h-[45%] lg:h-auto lg:flex-1 min-h-[200px] border-b lg:border-b-0 lg:border-r border-slate-200">
            <div className="relative order-2 h-[400px] md:h-auto md:flex-1 md:min-h-0">
            {viewMode === "3d" ? (
              <RoomScan3DViewer
                scan={record}
                selectedKey={selectedKey}
                onSelect={setSelectedKey}
                showFurniture={showFurniture}
                showMarkers={showMarkers}
                onMarkerTap={(markerId) => {
                  const found = (record.markers || []).find((item) => String(item.id) === String(markerId));
                  if (found) editMarker(found);
                }}
              />
            ) : (
              <FloorPlanViewer
                scan={record}
                selectedKey={selectedKey}
                onSelect={setSelectedKey}
                showFurniture={showFurniture}
                markers={record.markers || []}
                showMarkers={showMarkers}
                addingMarker={addingMarker}
                onPlaceMarker={placeMarker}
                onMarkerTap={editMarker}
                activeMarkerId={markerDraft?.id}
              />
            )}

            {addingMarker && !markerDraft && (
              <div className="pointer-events-none absolute top-2 left-1/2 z-10 -translate-x-1/2 rounded-full bg-slate-900/85 px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm">
                Tap a wall to place a marker
              </div>
            )}
            </div>
            {/* The controls sit above the plan so they can never cover it, and
                wrap onto more rows so nothing is cut off at any width */}
            <div className="order-1 flex flex-wrap items-center gap-1.5 px-2 py-1.5 border-b border-slate-200 bg-slate-50 flex-shrink-0 [&>*]:shrink-0">
              <div className="flex gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm">
                {["2d", "3d"].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-bold uppercase transition-colors ${
                      viewMode === mode
                        ? "bg-slate-900 text-white"
                        : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={toggleFurniture}
                aria-pressed={showFurniture}
                title={showFurniture ? "Hide furniture in the plan and 3D view" : "Show furniture in the plan and 3D view"}
                className={`flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-semibold shadow-sm ${
                  showFurniture
                    ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                }`}
              >
                <Armchair className="w-3.5 h-3.5" />
                Show furniture
              </button>
              {viewMode === "2d" && (
                <button
                  type="button"
                  onClick={() => {
                    setMarkerDraft(null);
                    setAddingMarker((prev) => !prev);
                  }}
                  aria-pressed={addingMarker}
                  title="Tap a wall on the plan to add an outlet, switch, stub-out or gas line"
                  className={`flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-semibold shadow-sm ${
                    addingMarker
                      ? "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Add marker
                </button>
              )}
              <button
                type="button"
                onClick={toggleMarkers}
                aria-pressed={showMarkers}
                title={showMarkers ? "Hide the wall markers" : "Show the wall markers"}
                className={`flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-semibold shadow-sm ${
                  showMarkers
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                Show markers
              </button>
              <button
                type="button"
                onClick={downloadMozaik}
                title="Mozaik file downloaded. In Mozaik, use Laser Import on the Room tab."
                className="flex items-center gap-1 h-8 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 shadow-sm hover:bg-slate-100"
              >
                <Download className="w-3.5 h-3.5" />
                Download for Mozaik
              </button>
            </div>

            {markerDraft && (
              <ScanMarkerEditor
                key={markerDraft._key}
                marker={markerDraft}
                scan={record}
                onSave={commitMarker}
                onDelete={deleteMarker}
                onCancel={() => {
                  setMarkerDraft(null);
                  setAddingMarker(false);
                }}
              />
            )}
          </div>
          <div className="bg-white md:flex-1 md:min-h-0 md:overflow-y-auto lg:flex-none lg:w-[360px]">
            <ScanPhotosSection
              photos={record.photos || []}
              onChange={savePhotos}
              me={me}
            />
            <ScanNotesEditor
              notes={record.notes || ""}
              editedBy={record.notes_edited_by || ""}
              editedAt={record.notes_edited_at || ""}
              onSave={saveNotes}
            />
            <RoomScanMeasurements
              scan={record}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
              onUpdateItem={updateItem}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}