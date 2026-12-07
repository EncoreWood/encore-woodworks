import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { holdUpdates } from "@/lib/updateGuards";
import { useToast } from "@/components/ui/use-toast";
import ProductionItemForm from "@/components/production/ProductionItemForm";
import { createProductionCard } from "@/lib/productionCardCreate";
import { cutlistCardDraft, saveCutlistCard } from "@/lib/sheetOptimizer/cutlistCard";
import { clearProductionItemDraft, cutlistCardDraftKey } from "@/lib/productionItemDraft";

/**
 * The Sheet Optimizer's handoff into the app's normal Add Production Item flow.
 * Opening it changes nothing: the generated PDF is held in memory, and it is
 * uploaded (once) and the card created (once) only when the employee presses
 * Add Item. Cancelling drops the staged PDF without touching storage.
 */
export default function CutlistCardDialog({ open, staged, onOpenChange, onCreated }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Holds the uploaded file across a retry, so a failed save never uploads twice.
  const uploadStateRef = useRef({ attachment: null });
  const submittingRef = useRef(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list(),
    enabled: open,
    staleTime: 60_000,
  });

  const projectOptions = useMemo(
    () =>
      projects
        .filter((project) => !project.archived)
        .sort((a, b) => (a.project_name || "").localeCompare(b.project_name || "")),
    [projects],
  );

  const initialData = useMemo(
    () => cutlistCardDraft({ plan: staged?.plan, fileName: staged?.name }),
    [staged],
  );

  useEffect(() => {
    if (open) return;
    // Closed means nothing is in flight: the staged PDF is dropped by the
    // caller and the next card starts with a clean upload slot.
    uploadStateRef.current = { attachment: null };
    submittingRef.current = false;
    setBusy(false);
    setError("");
  }, [open]);

  const handleSubmit = async (data) => {
    if (submittingRef.current || !staged?.blob) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    const release = holdUpdates();
    try {
      // The PDF is uploaded here, once, only after the explicit Add Item press.
      // A retry after a failed save reuses the uploaded file.
      await saveCutlistCard({
        staged,
        data,
        state: uploadStateRef.current,
        upload: async ({ name, blob }) => {
          const file = new File([blob], name, { type: "application/pdf" });
          const { file_url } = await base44.integrations.Core.UploadFile({ file });
          return { name, url: file_url };
        },
        create: createProductionCard,
      });
      clearProductionItemDraft(cutlistCardDraftKey());
      toast({ title: "Cut card created", description: data.name });
      onCreated?.();
    } catch (err) {
      console.error("Could not create the cut card:", err);
      setError(
        "The card was not created. Everything you typed and the cutlist PDF are still here — press Add Item to try again.",
      );
    } finally {
      release();
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <ProductionItemForm
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={handleSubmit}
      initialData={initialData}
      projects={projectOptions}
      pendingFiles={staged ? [{ name: staged.name }] : []}
      formError={error}
      draftKeyOverride={cutlistCardDraftKey()}
      mode="create"
      isLoading={busy}
    />
  );
}