import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Upload, Box, X, PenLine, Wand2, RotateCcw, LayoutGrid } from "lucide-react";
import readCardSpecFromPdf from "@/components/production/readCardSpecFromPdf";
import FileUploader from "../projects/FileUploader";
import GlbViewer from "@/components/cad/GlbViewer";
import SketchPad from "@/components/production/SketchPad";
import SheetOptimizerDialog from "@/components/production/sheet-optimizer/SheetOptimizerDialog";
import PendingFileChip from "@/components/production/PendingFileChip";
import ErrorBoundary from "@/components/ErrorBoundary";
import {
  productionItemDraftKey,
  loadProductionItemDraft,
  saveProductionItemDraft,
  clearProductionItemDraft,
  resolveCardFormMode,
  cardSubmitState,
} from "@/lib/productionItemDraft";
import { base44 } from "@/api/base44Client";

const initialFormState = {
  name: "",
  type: "cabinet",
  stage: "face_frame",
  files: [],
  misc_items: [],
  notes: "",
  is_job_info: false,
  sketch_url: null
};

// Selectable sub-items for Misc-type cards
const MISC_ITEM_OPTIONS = ["Base", "Crown", "Toe Kick", "Skin", "1/4'' Scribe", "Cleat"];

// jobInfoProjects: if provided, form is in "Job Info" mode — shows project dropdown instead of type, hides stage
export default function ProductionItemForm({
  open,
  onOpenChange,
  onSubmit,
  initialData,
  isLoading,
  jobInfoProjects,
  rooms,
  projects,
  pendingFiles,
  formError,
  draftKeyOverride,
  // "create" | "edit". Omitted = derived: a card with an id is an edit, anything
  // else (including a prefilled optimizer draft) is a new card.
  mode,
  contentClassName = "",
  // Renders the dialog inside this element instead of <body> — used when the form
  // is opened from a full-screen viewer and must appear above it.
  dialogContainer,
}) {
  const [formData, setFormData] = useState(initialFormState);
  // Most recent explicit point edit, shown under the PTS field
  const lastPointChange = (initialData?.points_audit_log || []).slice(-1)[0] || null;
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [destinationError, setDestinationError] = useState("");

  // Draft protection: everything typed (and the raw sketch) is mirrored to local
  // storage so a crash, refresh, or accidental close can never blank this form.
  const [sketchJson, setSketchJson] = useState(null);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [sketchSession, setSketchSession] = useState(0);
  const dirtyRef = useRef(false);
  const submittedRef = useRef(false);
  const initialDataRef = useRef(initialData);
  const activeDraftKeyRef = useRef(productionItemDraftKey(initialData));
  const draftKey = draftKeyOverride || productionItemDraftKey(initialData);
  // Prefilled values are not an existing card: only a real saved card is an edit.
  const isEditMode = resolveCardFormMode(mode, initialData) === "edit";

  // Every real edit goes through here, so we only persist actual user work.
  const updateForm = useCallback((updater) => {
    dirtyRef.current = true;
    setFormData((prev) => (typeof updater === "function" ? updater(prev) : updater));
  }, []);

  // Rooms this card's project could belong to — project rooms plus the card's
  // current room (in case it no longer matches the project's room list).
  // Rooms of the project picked in this form (destination mode), otherwise the
  // project's rooms handed in by the board when editing.
  const selectedProject = (projects || []).find(p => p.id === formData.project_id) || null;
  const roomSource = selectedProject?.rooms || rooms || [];
  const roomOptions = [...new Set([
    ...roomSource.map(r => r?.room_name).filter(Boolean),
    ...(initialData?.room_name ? [initialData.room_name] : []),
  ])];
  const [showGlb, setShowGlb] = useState(false);
  const glbInputRef = useRef(null);

  const handleGlbUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGlb(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    updateForm(prev => ({ ...prev, glb_url: file_url, glb_name: file.name }));
    setUploadingGlb(false);
    e.target.value = "";
  };

  const removeGlb = () => updateForm(prev => ({ ...prev, glb_url: null, glb_name: null }));

  const [showSketch, setShowSketch] = useState(false);
  const [showOptimizer, setShowOptimizer] = useState(false);
  const handleSketchSave = (url) => {
    updateForm(prev => ({ ...prev, sketch_url: url }));
    setShowSketch(false);
  };
  // The pad hands its strokes over (debounced) so they survive a crash.
  const handleSketchDraft = useCallback((json) => {
    dirtyRef.current = true;
    setSketchJson(json);
  }, []);

  useEffect(() => { initialDataRef.current = initialData; });

  // Reset ONLY when the modal opens or switches to a different card. initialData
  // arrives as a brand-new object on every parent render — resetting on that
  // identity is what used to wipe a half-typed card and close the sketch pad
  // mid-stroke (the real cause of the crash and the lost work).
  useEffect(() => {
    if (!open) return;
    setShowSketch(false);
    setSpecError("");
    setDestinationError("");
    activeDraftKeyRef.current = draftKey;
    const base = initialDataRef.current || initialFormState;
    const draft = loadProductionItemDraft(draftKey);
    if (draft) {
      setFormData({ ...base, ...draft.data });
      setSketchJson(draft.sketchJson || null);
      setRestoredDraft(true);
    } else {
      setFormData(base);
      setSketchJson(null);
      setRestoredDraft(false);
    }
    dirtyRef.current = false;
  }, [open, draftKey]);

  // Mirror the draft (fields + sketch) while the user works.
  useEffect(() => {
    if (!open || !dirtyRef.current) return;
    const timer = setTimeout(() => {
      saveProductionItemDraft(activeDraftKeyRef.current, { data: formData, sketchJson });
    }, 500);
    return () => clearTimeout(timer);
  }, [open, draftKey, formData, sketchJson]);

  // Only a successful save (the parent closes the modal) clears the draft.
  useEffect(() => {
    if (open || !submittedRef.current) return;
    clearProductionItemDraft(activeDraftKeyRef.current);
    submittedRef.current = false;
    dirtyRef.current = false;
  }, [open]);

  const discardDraft = () => {
    clearProductionItemDraft(activeDraftKeyRef.current);
    setFormData(initialDataRef.current || initialFormState);
    setSketchJson(null);
    setRestoredDraft(false);
    dirtyRef.current = false;
  };

  // Add Item is only clickable once the card can actually be created. The same
  // check still runs on submit, so Enter or a stale click can never slip through.
  const { missingDestination, canSubmit } = cardSubmitState({ isEditMode, projects, formData });

  const handleSubmit = (e) => {
    e.preventDefault();
    // A card started outside the board must be given a real, existing destination.
    if (missingDestination) {
      setDestinationError("Choose the project this card belongs to.");
      return;
    }
    submittedRef.current = true;
    // Points are typed as text so nothing the user types is dropped mid-entry;
    // normalize to a number (or null for a blank field) on the way out.
    const rawPts = formData.pts;
    const pts = rawPts === "" || rawPts === null || rawPts === undefined ? null : Number(rawPts);
    onSubmit({ ...formData, pts: Number.isFinite(pts) ? pts : null });
  };

  const handleChange = (field, value) => {
    updateForm((prev) => ({ ...prev, [field]: value }));
  };

  // Picking a project clears the room so a room from another job can never stay
  // selected, and nothing is chosen for the employee.
  const handleProjectChange = (projectId) => {
    const project = (projects || []).find(p => p.id === projectId);
    setDestinationError("");
    updateForm((prev) => ({
      ...prev,
      project_id: projectId,
      project_name: project?.project_name || "",
      room_name: "",
    }));
  };

  // Read this card's wood type + finish off its own PDF cut list (one spec per card)
  const [readingSpec, setReadingSpec] = useState(false);
  const [specError, setSpecError] = useState("");
  const handleReadSpec = async () => {
    setReadingSpec(true);
    setSpecError("");
    try {
      const spec = await readCardSpecFromPdf(formData.files || []);
      if (!spec.wood_type && !spec.finish) {
        setSpecError("No wood type or finish found on this PDF.");
        return;
      }
      updateForm(prev => ({
        ...prev,
        wood_type: spec.wood_type || prev.wood_type || "",
        finish: spec.finish || prev.finish || "",
      }));
    } catch (e) {
      setSpecError(e?.message || "Could not read the PDF.");
    } finally {
      setReadingSpec(false);
    }
  };

  // Misc sub-items — add from dropdown, remove, and edit qty/wood/finish/notes per item
  const addMiscItem = (name) => {
    updateForm((prev) => {
      if ((prev.misc_items || []).some(m => m.name === name)) return prev;
      return { ...prev, misc_items: [...(prev.misc_items || []), { name, qty: "", wood_type: "", finish: "", notes: "" }] };
    });
  };

  const removeMiscItem = (name) => {
    updateForm((prev) => ({ ...prev, misc_items: (prev.misc_items || []).filter(m => m.name !== name) }));
  };

  const updateMiscItem = (name, field, value) => {
    updateForm((prev) => ({
      ...prev,
      misc_items: (prev.misc_items || []).map(m => m.name === name ? { ...m, [field]: value } : m),
    }));
  };

  return (
    <>
      {showSketch && (
        // Its own boundary: if the canvas throws, only the pad fails — the form
        // underneath keeps every field the user already typed.
        <ErrorBoundary
          key={sketchSession}
          fallback={() => (
            <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-3 bg-slate-900/70 p-6 text-center">
              <p className="text-sm font-semibold text-white">Sketch crashed — reopen</p>
              <p className="max-w-xs text-xs text-white/70">
                Your item details are safe, and the last saved strokes are kept.
              </p>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" className="bg-white" onClick={() => setShowSketch(false)}>
                  Close sketch
                </Button>
                <Button type="button" size="sm" className="bg-amber-600 hover:bg-amber-700" onClick={() => setSketchSession(s => s + 1)}>
                  Reopen
                </Button>
              </div>
            </div>
          )}
        >
          <SketchPad
            existingImageUrl={formData.sketch_url}
            initialSketchJson={sketchJson}
            onDraftJson={handleSketchDraft}
            onClose={() => setShowSketch(false)}
            onSave={handleSketchSave}
          />
        </ErrorBoundary>
      )}
      {/* Sheet Optimizer: adds the generated PDF to this item's files only, and
          only after an explicit Add as Cutlist click. Save/Update still decides. */}
      <SheetOptimizerDialog
        open={showOptimizer}
        onOpenChange={setShowOptimizer}
        onAttach={(file) => updateForm((prev) => ({ ...prev, files: [...(prev.files || []), file] }))}
      />
      <Dialog open={open && !showSketch} onOpenChange={(v) => { if (!showSketch) onOpenChange(v); }}>
      <DialogContent className={`max-w-md flex flex-col max-h-[90vh] ${contentClassName}`} container={dialogContainer}>
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="text-base font-semibold text-slate-900">
            {isEditMode ? "Edit Production Item" : "Add Production Item"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          {/* Scrollable body */}
          <div className="flex-1 overflow-y-auto space-y-3 py-2 pr-1">

            {formError && (
              <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-medium text-red-700">
                {formError}
              </p>
            )}

            {restoredDraft && (
              <div className="flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800">
                <RotateCcw className="w-3 h-3 flex-shrink-0" />
                <span className="flex-1">Restored unsaved draft</span>
                <button type="button" onClick={discardDraft} className="font-semibold underline underline-offset-2">
                  Discard
                </button>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-medium text-slate-600">Item Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) => handleChange("name", e.target.value)}
                placeholder="e.g., Kitchen Upper Cabinets"
                required
                className="h-9 text-sm"
              />
            </div>

            {/* Destination for a card started outside the board (Sheet Optimizer):
                the employee picks the project and room — nothing is guessed. */}
            {projects && !isEditMode && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-slate-600">Project *</Label>
                  <Select value={formData.project_id || ""} onValueChange={handleProjectChange}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select project..." /></SelectTrigger>
                    <SelectContent>
                      {projects.length === 0 ? (
                        <SelectItem value="__none__" disabled>No projects available</SelectItem>
                      ) : projects.map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.project_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {destinationError && <p className="text-[11px] font-medium text-red-600">{destinationError}</p>}
                </div>
                {formData.project_id && (
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">Room</Label>
                    <Select
                      value={formData.room_name || "__none__"}
                      onValueChange={(v) => handleChange("room_name", v === "__none__" ? "" : v)}
                    >
                      <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select room..." /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">No room</SelectItem>
                        {roomOptions.map(r => (
                          <SelectItem key={r} value={r}>{r}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {/* Room — lets you re-assign a card that ended up under the wrong room */}
            {initialData?.project_id && (
              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Room</Label>
                <Select
                  value={formData.room_name || "__none__"}
                  onValueChange={(v) => handleChange("room_name", v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select room..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No room</SelectItem>
                    {roomOptions.map(r => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {jobInfoProjects ? (
              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Project *</Label>
                <Select
                  value={formData.project_id || ""}
                  onValueChange={(v) => {
                    const proj = jobInfoProjects.find(p => p.id === v);
                    handleChange("project_id", v);
                    handleChange("project_name", proj?.project_name || "");
                    handleChange("type", "cabinet");
                    handleChange("stage", "face_frame");
                    handleChange("is_job_info", true);
                  }}
                >
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select project..." /></SelectTrigger>
                  <SelectContent>
                    {jobInfoProjects.map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.project_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-slate-600">Type *</Label>
                  <Select value={formData.type} onValueChange={(v) => handleChange("type", v)}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cabinet">Cabinet</SelectItem>
                      <SelectItem value="cut">Cut</SelectItem>
                      <SelectItem value="misc">Misc</SelectItem>
                      <SelectItem value="pickup">Pick up</SelectItem>
                      <SelectItem value="end_panel">End Panel</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-slate-600">Starting Stage</Label>
                  <Select value={formData.stage || "__staged__"} onValueChange={(v) => handleChange("stage", v === "__staged__" ? null : v)}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Staged" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__staged__">Staged</SelectItem>
                      <SelectItem value="cut">Cut</SelectItem>
                      <SelectItem value="face_frame">Face Frame</SelectItem>
                      <SelectItem value="spray">Spray</SelectItem>
                      <SelectItem value="build">Build</SelectItem>
                      <SelectItem value="complete">Complete</SelectItem>
                      <SelectItem value="on_hold">On Hold</SelectItem>
                      <SelectItem value="missing">Missing (held)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Sheet Optimizer — Cut cards only, usable before this card is saved */}
            {formData.type === "cut" && (
              <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/70 p-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full justify-center gap-2 border-amber-300 bg-white text-amber-800 hover:bg-amber-100"
                  onClick={() => setShowOptimizer(true)}
                >
                  <LayoutGrid className="h-3.5 w-3.5" /> Sheet Optimizer
                </Button>
                <p className="text-[11px] leading-snug text-amber-800/80">
                  Lay out parts on stock sheets and attach the printable cutlist PDF. Works before this card is
                  saved.
                </p>
              </div>
            )}

            {/* Misc sub-items — only for Misc-type cards */}
            {formData.type === "misc" && (
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-600">Items</Label>
                <Select value="__pick__" onValueChange={(v) => { if (v !== "__pick__") addMiscItem(v); }}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select item to add..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__pick__" disabled className="hidden">Select item to add...</SelectItem>
                    {MISC_ITEM_OPTIONS.map(opt => (
                      <SelectItem key={opt} value={opt} disabled={(formData.misc_items || []).some(m => m.name === opt)}>
                        {opt}{(formData.misc_items || []).some(m => m.name === opt) ? " ✓" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(formData.misc_items || []).map((mi) => (
                  <div key={mi.name} className="rounded-lg border border-purple-200 bg-purple-50 p-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-purple-800">{mi.name}</span>
                      <button type="button" onClick={() => removeMiscItem(mi.name)} className="text-purple-400 hover:text-red-500" title={`Remove ${mi.name}`}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number" min="0" step="1"
                        value={mi.qty ?? ""}
                        onChange={(e) => updateMiscItem(mi.name, "qty", e.target.value === "" ? "" : parseFloat(e.target.value))}
                        placeholder="Qty"
                        className="h-7 text-xs"
                      />
                      <Input
                        value={mi.wood_type || ""}
                        onChange={(e) => updateMiscItem(mi.name, "wood_type", e.target.value)}
                        placeholder="Wood type"
                        className="h-7 text-xs"
                      />
                      <Input
                        value={mi.finish || ""}
                        onChange={(e) => updateMiscItem(mi.name, "finish", e.target.value)}
                        placeholder="Finish"
                        className="h-7 text-xs"
                      />
                      <Input
                        value={mi.notes || ""}
                        onChange={(e) => updateMiscItem(mi.name, "notes", e.target.value)}
                        placeholder="Notes"
                        className="h-7 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Per-card wood + finish — comes from this card's own PDF, not the room selections */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-medium text-slate-600">Wood Type &amp; Finish (this card)</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px] gap-1 border-amber-200 text-amber-700 hover:bg-amber-50"
                  disabled={readingSpec || !(formData.files || []).some(f => /\.pdf($|\?)/i.test(f.url || ""))}
                  onClick={handleReadSpec}
                  title="Read the wood type and finish printed on this card's PDF"
                >
                  {readingSpec ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                  {readingSpec ? "Reading…" : "Read from PDF"}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  value={formData.wood_type || ""}
                  onChange={(e) => handleChange("wood_type", e.target.value)}
                  placeholder="Wood type e.g. Beech"
                  className="h-8 text-xs"
                />
                <Input
                  value={formData.finish || ""}
                  onChange={(e) => handleChange("finish", e.target.value)}
                  placeholder="Finish e.g. Painted · Fudge"
                  className="h-8 text-xs"
                />
              </div>
              {specError && <p className="text-[11px] text-red-600">{specError}</p>}
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium text-slate-600">Points (PTS)</Label>
              <Input
                type="text"
                inputMode="decimal"
                value={formData.pts ?? ""}
                onChange={(e) => handleChange("pts", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 1.5"
                className="h-9 text-sm"
              />
              <p className="text-[11px] text-slate-500">Changing points affects future stage credit only.</p>
              {lastPointChange && (
                <p className="text-[11px] text-slate-400">
                  Last change: {lastPointChange.from || 0} → {lastPointChange.to || 0} by {lastPointChange.by}
                  {lastPointChange.at ? ` · ${new Date(lastPointChange.at).toLocaleDateString()}` : ""}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium text-slate-600">Notes</Label>
              <Textarea
                value={formData.notes}
                onChange={(e) => handleChange("notes", e.target.value)}
                placeholder="Additional notes..."
                rows={2}
                className="text-sm resize-none"
              />
            </div>

            {pendingFiles?.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Cutlist</Label>
                {pendingFiles.map((file) => (
                  <PendingFileChip key={file.name} name={file.name} />
                ))}
                <p className="text-[10px] leading-snug text-slate-500">
                  Held in your browser. The PDF is uploaded and attached to this card only when you press Add Item.
                </p>
              </div>
            )}

            <FileUploader
              files={formData.files || []}
              onChange={(files) => handleChange("files", files)}
              label="Attach Files"
            />

            {/* 3D Model */}
            <div className="space-y-1">
              <Label className="text-xs font-medium text-slate-600">3D Model (GLB)</Label>
              {formData.glb_url ? (
                <div className="flex items-center gap-2 p-2 border border-indigo-200 bg-indigo-50 rounded-lg">
                  <Box className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                  <span className="text-xs text-indigo-700 flex-1 truncate">{formData.glb_name || "3D Model"}</span>
                  <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs text-indigo-600 border-indigo-300" onClick={() => setShowGlb(true)}>View</Button>
                  <button type="button" onClick={removeGlb} className="text-slate-400 hover:text-red-500"><X className="w-3.5 h-3.5" /></button>
                </div>
              ) : (
                <>
                  <input ref={glbInputRef} type="file" accept=".glb,.gltf" className="hidden" onChange={handleGlbUpload} />
                  <Button type="button" variant="outline" size="sm" className="w-full gap-2 border-dashed text-xs h-8"
                    onClick={() => glbInputRef.current?.click()} disabled={uploadingGlb}>
                    {uploadingGlb ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    {uploadingGlb ? "Uploading..." : "Upload 3D Model"}
                  </Button>
                </>
              )}
            </div>

            {showGlb && formData.glb_url && (
              <GlbViewer file={{ url: formData.glb_url, name: formData.glb_name || "3D Model" }} onClose={() => setShowGlb(false)} />
            )}

            {/* Sketch */}
            <div className="space-y-1">
              <Label className="text-xs font-medium text-slate-600">Sketch / Drawing</Label>
              {formData.sketch_url ? (
                <div className="space-y-1.5">
                  <img src={formData.sketch_url} alt="Sketch" className="w-full rounded-lg border border-slate-200 max-h-32 object-contain bg-white" />
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => setShowSketch(true)}>
                      <PenLine className="w-3 h-3" /> Edit
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="gap-1 text-xs h-7 text-red-600 border-red-200"
                      onClick={() => { updateForm(prev => ({ ...prev, sketch_url: null })); setSketchJson(null); }}>
                      <X className="w-3 h-3" /> Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="outline" size="sm" className="w-full gap-2 border-dashed text-xs h-8" onClick={() => setShowSketch(true)}>
                  <PenLine className="w-3.5 h-3.5" /> Open Sketch Pad
                </Button>
              )}
            </div>
          </div>

          {/* Sticky footer */}
          <div className="flex justify-end gap-2 pt-3 border-t flex-shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={isLoading || !canSubmit} className="bg-amber-600 hover:bg-amber-700">
              {isLoading && <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />}
              {isEditMode ? "Update Item" : "Add Item"}
            </Button>
          </div>
        </form>
      </DialogContent>
      </Dialog>
    </>
  );
}