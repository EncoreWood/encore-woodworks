import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { holdUpdates } from "@/lib/updateGuards";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, LayoutGrid, Download, FilePlus, ClipboardPlus, AlertTriangle } from "lucide-react";
import { DEFAULT_SETTINGS, buildPlan } from "@/lib/sheetOptimizer/nest";
import { applyMaterialDefaults } from "@/lib/sheetOptimizer/stockPresets";
import { downloadPlanPdf, planPdfBlob, planPdfFileName } from "@/lib/sheetOptimizer/pdf";
import { makeRow, oversizeRows, sampleRows } from "@/lib/sheetOptimizer/sampleParts";
import StockSettings from "./StockSettings";
import PartRowsEditor from "./PartRowsEditor";
import PlanSummary from "./PlanSummary";
import SheetPreview from "./SheetPreview";

/**
 * Sheet Optimizer for Cut cards. Everything here is local: the layout and the
 * PDF are built in the browser, and the only upload is the explicit
 * "Add as Cutlist" click — opening, generating, previewing or cancelling
 * uploads nothing.
 */
export default function SheetOptimizerDialog({ open, onOpenChange, onAttach, onCreateCard, standalone = false }) {
  const [settings, setSettings] = useState(() => applyMaterialDefaults(DEFAULT_SETTINGS));
  const [rows, setRows] = useState(() => [makeRow()]);
  const [plan, setPlan] = useState(null);
  const [errors, setErrors] = useState(null);
  const [stale, setStale] = useState(false);
  const [activeSheet, setActiveSheet] = useState(0);
  const [attaching, setAttaching] = useState(false);
  const [attachError, setAttachError] = useState("");

  const invalidate = () => {
    setPlan(null);
    setStale(true);
  };

  const changeSetting = (field, value) => {
    setSettings((prev) => {
      const next = { ...prev, [field]: value };
      // Picking a preset material also sets its grain rule (Melamine/MDF off,
      // solid woods locked). Width, length, kerf, trim and parts are untouched.
      return field === "material" ? applyMaterialDefaults(next) : next;
    });
    // The kerf confirmation changes the PDF wording only, not the geometry.
    if (field !== "kerfConfirmed") invalidate();
  };

  const changeRows = (next) => {
    setRows(next);
    invalidate();
  };

  const generate = () => {
    setAttachError("");
    const result = buildPlan(settings, rows);
    setStale(false);
    if (!result.ok) {
      setErrors(result);
      setPlan(null);
      return;
    }
    setErrors(null);
    setPlan(result.plan);
    setActiveSheet(0);
  };

  const loadRows = (next) => {
    setRows(next);
    setPlan(null);
    setStale(false);
    setErrors(null);
    setAttachError("");
  };

  const confirmedPlan = plan
    ? { ...plan, settings: { ...plan.settings, kerfConfirmed: !!settings.kerfConfirmed } }
    : null;

  const handleDownload = () => {
    if (!confirmedPlan) return;
    downloadPlanPdf(confirmedPlan);
  };

  const handleAttach = async () => {
    if (!confirmedPlan || confirmedPlan.unplaced.length) return;
    setAttaching(true);
    setAttachError("");
    const release = holdUpdates();
    try {
      const name = planPdfFileName(confirmedPlan);
      const blob = planPdfBlob(confirmedPlan);
      const file = new File([blob], name, { type: "application/pdf" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      onAttach?.({ name, url: file_url, pts: undefined });
      onOpenChange(false);
    } catch (error) {
      console.error("Sheet Optimizer attach failed:", error);
      setAttachError(
        "Could not add the PDF to this item. Use Download PDF, then Attach Files on the item form — nothing else was changed.",
      );
    } finally {
      release();
      setAttaching(false);
    }
  };

  const blockedByUnplaced = !!confirmedPlan && confirmedPlan.unplaced.length > 0;
  const canAttach = !!confirmedPlan && !blockedByUnplaced && !!settings.kerfConfirmed && !attaching;
  // A card may only be started from the current, complete layout with the kerf
  // confirmed — exactly what the Cutlist attach path requires.
  const canCreateCard = standalone && !!onCreateCard && !!confirmedPlan && !blockedByUnplaced && !!settings.kerfConfirmed;

  // Hands the layout to the normal Add Production Item flow. The PDF is built
  // in memory here; nothing is uploaded or created until that form is saved.
  const handleCreateCard = () => {
    if (!canCreateCard) return;
    try {
      onCreateCard({
        plan: confirmedPlan,
        name: planPdfFileName(confirmedPlan),
        blob: planPdfBlob(confirmedPlan),
      });
    } catch (error) {
      console.error("Sheet Optimizer could not build the cutlist PDF:", error);
      setAttachError("Could not build the cutlist PDF. Use Download PDF, then attach it on the card.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-full max-w-[96vw] flex-col gap-0 overflow-hidden p-0 md:max-w-6xl">
        <DialogHeader className="flex-shrink-0 border-b bg-white px-4 py-3 pr-12 text-left">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <LayoutGrid className="h-4 w-4 text-amber-600" /> Sheet Optimizer
          </DialogTitle>
          <DialogDescription className="text-[11px] leading-snug text-slate-500">
            {standalone
              ? "Enter stock and parts, check the layout, then download the printable cutlist or start a Cut card. Nothing is uploaded or created until you save that card."
              : "Enter stock and parts, check the layout, then add the printable cutlist to this item. Nothing is uploaded until you press Add as Cutlist."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto bg-slate-50 p-3 md:p-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,380px)_minmax(0,1fr)] md:items-start">
            <div className="space-y-3">
              <StockSettings settings={settings} onChange={changeSetting} errors={errors?.settingsErrors} />
              <PartRowsEditor
                rows={rows}
                onChange={changeRows}
                rowErrors={errors?.rowErrors}
                onLoadSample={() => loadRows(sampleRows())}
                onLoadOversize={() => loadRows(oversizeRows())}
              />
            </div>

            <div className="space-y-3">
              {errors?.formError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-medium text-red-700">
                  {errors.formError}
                </p>
              )}
              {errors?.settingsErrors && Object.keys(errors.settingsErrors).length > 0 && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-medium text-red-700">
                  Fix the stock settings marked in red.
                </p>
              )}

              {confirmedPlan ? (
                <>
                  <PlanSummary plan={confirmedPlan} />
                  <SheetPreview plan={confirmedPlan} active={activeSheet} onSelect={setActiveSheet} />
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-6 text-center">
                  <p className="text-xs font-semibold text-slate-700">
                    {stale ? "Settings changed — generate the layout again." : "No layout yet"}
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-slate-500">
                    {stale
                      ? "The previous result is cleared so an old layout can never be printed or attached by mistake."
                      : "Fill in the stock and parts on the left, then press Generate layout."}
                  </p>
                </div>
              )}

              {attachError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-medium text-red-700">
                  {attachError}
                </p>
              )}

              <p className="text-[10px] leading-snug text-slate-500">
                {standalone
                  ? "Local calculation only. Download PDF saves the cutlist to your device. Create Production Card opens the normal Add Production Item form — the PDF is uploaded and the card created only when you press Add Item there."
                  : "Saved as a named Cutlist PDF on this item's files. The card's Cutlist button lists every file when there is more than one, and it opens exactly as it does today."}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-shrink-0 flex-wrap items-center gap-2 border-t bg-white p-2.5">
          <Button type="button" size="sm" onClick={generate} className="gap-1 bg-slate-800 hover:bg-slate-900">
            <LayoutGrid className="h-3.5 w-3.5" /> Generate layout
          </Button>
          <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            {blockedByUnplaced && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                <AlertTriangle className="h-3.5 w-3.5" /> Parts do not fit
              </span>
            )}
            {confirmedPlan && !blockedByUnplaced && !settings.kerfConfirmed && (
              <span className="text-[11px] font-semibold text-amber-700">
                {standalone ? "Confirm the blade kerf before cutting" : "Confirm the kerf to add the cutlist"}
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownload}
              disabled={!confirmedPlan}
              className="flex-1 gap-1 sm:flex-none"
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </Button>
            {standalone && onCreateCard && (
              <Button
                type="button"
                size="sm"
                onClick={handleCreateCard}
                disabled={!canCreateCard}
                className="flex-1 gap-1 bg-amber-600 hover:bg-amber-700 sm:flex-none"
              >
                <ClipboardPlus className="h-3.5 w-3.5" /> Create Production Card
              </Button>
            )}
            {!standalone && (
              <Button
                type="button"
                size="sm"
                onClick={handleAttach}
                disabled={!canAttach}
                className="gap-1 bg-amber-600 hover:bg-amber-700"
              >
                {attaching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FilePlus className="h-3.5 w-3.5" />}
                {attaching ? "Adding…" : "Add as Cutlist"}
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => onOpenChange(false)} className="flex-1 sm:flex-none">
              {standalone ? "Close" : "Cancel"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}