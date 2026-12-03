import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FileText, Image as ImageIcon, Loader2, Files } from "lucide-react";
import { combineFilesToPdf } from "@/lib/combineFilesToPdf";
import { useToast } from "@/components/ui/use-toast";

const isCombinable = (m) => m.file_type === "image" || m.file_type === "pdf";

/** Pick which measurement files go into one combined PDF. */
export default function CombineMeasurementsDialog({ open, onOpenChange, measurements = [], projectName }) {
  const { toast } = useToast();
  const combinable = measurements.filter(isCombinable);
  const [selected, setSelected] = useState([]);
  const [combining, setCombining] = useState(false);
  const [progress, setProgress] = useState("");

  useEffect(() => {
    if (open) {
      setSelected(combinable.map(m => m.id));
      setProgress("");
    }
  }, [open, measurements]);

  const toggle = (id) => {
    setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleCombine = async () => {
    const items = combinable
      .filter(m => selected.includes(m.id))
      .map(m => ({ name: m.file_name, url: m.file_url }));
    if (items.length === 0 || combining) return;

    setCombining(true);
    setProgress(`1/${items.length}`);
    try {
      const { blob, pages, skipped } = await combineFilesToPdf(items, {
        onProgress: ({ index, total }) => setProgress(`${index}/${total}`),
      });
      if (!blob) {
        toast({ title: "Nothing to combine", description: "Those files could not be turned into a PDF.", variant: "destructive" });
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${projectName || "Project"} - Job Measurements.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast({
        title: "Combined PDF ready",
        description: `${pages} page${pages === 1 ? "" : "s"} downloaded${skipped ? ` · ${skipped} file${skipped === 1 ? "" : "s"} skipped` : ""}.`,
      });
      onOpenChange(false);
    } finally {
      setCombining(false);
      setProgress("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!combining) onOpenChange(next); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">Combine files into one PDF</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {combinable.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No photos or PDFs to combine yet. Videos can't be added to a PDF.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">{selected.length} of {combinable.length} selected</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(combinable.map(m => m.id))}
                    className="text-amber-700 font-semibold hover:underline"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected([])}
                    className="text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="max-h-[50vh] overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2">
                {combinable.map(m => (
                  <label
                    key={m.id}
                    className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Checkbox checked={selected.includes(m.id)} onCheckedChange={() => toggle(m.id)} />
                    {m.file_type === "image" ? (
                      <ImageIcon className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    )}
                    <span className="text-sm text-slate-800 truncate">{m.label || m.file_name}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={combining}>
            Cancel
          </Button>
          <Button
            onClick={handleCombine}
            disabled={combining || selected.length === 0}
            className="bg-amber-600 hover:bg-amber-700 gap-1.5"
          >
            {combining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Files className="w-4 h-4" />}
            {combining ? `Combining ${progress}` : "Combine Selected"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}