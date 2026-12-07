import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LayoutGrid, Ruler, Scissors, FileDown } from "lucide-react";
import SheetOptimizerDialog from "@/components/production/sheet-optimizer/SheetOptimizerDialog";

/**
 * Standalone entry point for the shop's Sheet Optimizer. It reuses the exact
 * dialog the Cut card uses, in standalone mode: local layout, preview and
 * Download PDF only — no Production card, project, upload or record is touched.
 */
export default function SheetOptimizerLauncher() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="mb-6 overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white shadow-sm">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight text-slate-900">Sheet Optimizer</h2>
              <p className="mt-0.5 text-[13px] leading-snug text-slate-600">
                Lay parts out on stock sheets, check the cut sequence, and download a printable cutlist. Runs in your
                browser — nothing is saved or changed.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  <Ruler className="h-3 w-3" /> Exact fractions
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  <Scissors className="h-3 w-3" /> Kerf & grain aware
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  <FileDown className="h-3 w-3" /> PDF cutlist
                </span>
              </div>
            </div>
          </div>
          <Button
            type="button"
            onClick={() => setOpen(true)}
            className="w-full flex-shrink-0 gap-2 bg-amber-600 text-white hover:bg-amber-700 sm:w-auto"
          >
            <LayoutGrid className="h-4 w-4" /> Open Sheet Optimizer
          </Button>
        </div>
      </div>

      <SheetOptimizerDialog open={open} onOpenChange={setOpen} standalone />
    </>
  );
}