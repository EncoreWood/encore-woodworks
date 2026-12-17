import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { base44 } from "@/api/base44Client";
import { getSizeBreakdown, splitDimList } from "./missingItemSizes";
import { extractSizesFromPdf, inferPickupType } from "@/components/production/pdfSizes";
import readMissingPartsFromPdf from "@/components/production/readMissingPartsFromPdf";
import { ensureMissingItemCard } from "@/components/production/missingCardHelper";

const CUSTOM_TYPES = ["Door", "Drawer Front", "Drawer Box", "End Panel", "Panel", "Molding", "Hardware", "Other"];

// One-tap part types: info is pulled from the PDFs attached to the card.
const QUICK_TYPES = [
  { label: "Door Fronts", type: "Door" },
  { label: "Drawer Fronts", type: "Drawer Front" },
  { label: "End Panels", type: "End Panel" },
];

export default function QuickReportMissingDialog({ open, onOpenChange, item, currentUser, contentClassName = "" }) {
  const [room, setRoom] = useState(item?.room_name || "");
  const [cabinet, setCabinet] = useState("");
  const [selected, setSelected] = useState({}); // { optionKey: qty }
  const [customMode, setCustomMode] = useState(false);
  const [customText, setCustomText] = useState("");
  const [customType, setCustomType] = useState("");
  const [customQty, setCustomQty] = useState("1");
  const [customWidth, setCustomWidth] = useState("");
  const [customLength, setCustomLength] = useState("");
  // Wood/material and finish are editable and persist on the MissingItem record.
  // Prefilled from this exact card's own spec (its cut list) — never from the room.
  const [customMaterial, setCustomMaterial] = useState(item?.wood_type || "");
  const [customFinish, setCustomFinish] = useState(item?.finish || "");
  const [notes, setNotes] = useState("");
  const prefilledSpec = !!(item?.wood_type || item?.finish);
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();

  // Fronts / drawer boxes already on file for this card (captured from the plan highlights),
  // so the user can pick one instead of typing the type and size.
  const { data: cardParts = [] } = useQuery({
    queryKey: ["missingItems", "cardParts", item?.id],
    queryFn: () => base44.entities.MissingItem.filter({ production_item_id: item.id }),
    enabled: open && !!item?.id,
    staleTime: 30_000,
  });

  // Keep the read stable when the production board refreshes the same card.
  const pdfFileKey = JSON.stringify((item?.files || []).map(f => [f.name, f.url]));
  const pdfFiles = useMemo(
    () => (item?.files || []).filter(f => f.url && (/\.pdf$/i.test(f.name || "") || /\.pdf(?:$|[?#])/i.test(f.url))),
    [item?.id, pdfFileKey]
  );
  const [pdfOptions, setPdfOptions] = useState([]);
  const [pdfLoading, setPdfLoading] = useState(false);

  // AI-extracted rows (used when text extraction can't read the PDF) and the
  // quick type filter driving the one-tap Door Fronts / Drawer Fronts / End Panels chips.
  const [aiOptions, setAiOptions] = useState([]);
  const [aiLoadingType, setAiLoadingType] = useState(null);
  const [aiProgress, setAiProgress] = useState("");
  const [aiMessage, setAiMessage] = useState("");
  const [typeFilter, setTypeFilter] = useState(null);
  const pdfReadRef = useRef(Promise.resolve([]));
  const extractionRun = useRef(0);

  const runAiExtraction = async (type) => {
    const run = ++extractionRun.current;
    setAiLoadingType(type);
    setAiProgress("reading the part table…");
    setAiMessage("");
    try {
      // Wait for the text read instead of racing it with an AI call.
      const textParts = await pdfReadRef.current;
      if (run !== extractionRun.current) return;
      if (textParts.some(p => p.quick_type === type || p.label === type)) return;
      if (!pdfFiles.length) {
        setAiMessage("No PDF is attached to this card.");
        return;
      }
      const rows = await readMissingPartsFromPdf(pdfFiles, type, message => {
        if (run === extractionRun.current) setAiProgress(message);
      });
      if (run !== extractionRun.current) return;
      setAiOptions(prev => [...prev.filter(p => p.quick_type !== type), ...rows]);
      if (!rows.length) setAiMessage(`No ${type.toLowerCase()}s found in the attached PDF.`);
    } catch (err) {
      console.error("PDF part extraction failed:", err);
      if (run === extractionRun.current) setAiMessage(`Couldn't read the attached PDF: ${err?.message || "Please try again."}`);
    } finally {
      if (run === extractionRun.current) {
        setAiLoadingType(null);
        setAiProgress("");
      }
    }
  };

  const handleQuickType = (type) => {
    const next = typeFilter === type ? null : type;
    setTypeFilter(next);
    setCustomMode(false);
    setAiMessage("");
    if (next && ![...pdfOptions, ...aiOptions].some(o => o.quick_type === next || o.label === next)) runAiExtraction(next);
  };

  useEffect(() => {
    let cancelled = false;
    setPdfOptions([]);
    if (!open || !pdfFiles.length) {
      pdfReadRef.current = Promise.resolve([]);
      setPdfLoading(false);
      return;
    }
    setPdfLoading(true);
    pdfReadRef.current = Promise.all(pdfFiles.map(f => extractSizesFromPdf(f.url).catch(err => {
      console.error("Failed to read the PDF part table:", err);
      return [];
    }))).then(results => {
      const parts = results.flat();
      if (!cancelled) setPdfOptions(parts);
      return parts;
    }).finally(() => { if (!cancelled) setPdfLoading(false); });
    return () => { cancelled = true; extractionRun.current++; };
  }, [open, pdfFiles]);

  // One selectable row per size (so the user can report a single door at one size),
  // instead of one row bundling every size of the part.
  const allOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    (cardParts || []).forEach(p => {
      const label = p.item_description || p.pickup_type || "Part";
      const pickupType = p.pickup_type || null;
      const roomName = p.room_name || null;
      const cabinetName = p.cabinet_name || null;

      const breakdown = getSizeBreakdown(p);
      let sizes = null; // [{qty, width, length}]
      if (breakdown) {
        sizes = breakdown.map(s => ({
          qty: parseFloat(s.qty) || 1,
          width: s.width || null,
          length: s.length || null,
        }));
      } else {
        const widths = splitDimList(p.width);
        const lengths = splitDimList(p.length);
        if (widths.length || lengths.length) {
          sizes = [];
          const n = Math.max(widths.length, lengths.length);
          for (let i = 0; i < n; i++) {
            sizes.push({
              qty: 1,
              width: widths[i] ?? (widths.length ? widths[widths.length - 1] : null),
              length: lengths[i] ?? (lengths.length ? lengths[lengths.length - 1] : null),
            });
          }
        }
      }

      if (!sizes) {
        const key = `${label}|${p.width || ""}|${p.length || ""}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({
          key, label, sizeText: null,
          pickup_type: pickupType, room_name: roomName, cabinet_name: cabinetName,
          qty: p.quantity ?? 1, width: p.width || null, length: p.length || null,
        });
        return;
      }

      sizes.forEach(s => {
        const key = `${label}|${s.width || ""}|${s.length || ""}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({
          key, label,
          sizeText: [s.width, s.length].filter(Boolean).join(" x ") || null,
          pickup_type: pickupType, room_name: roomName, cabinet_name: cabinetName,
          qty: s.qty || 1, width: s.width, length: s.length,
        });
      });
    });

    (pdfOptions || []).forEach(p => {
      const key = `pdf|${p.label}|${p.width}|${p.length}|${p.material || ""}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        key, label: p.label,
        sizeText: [p.width, p.length].filter(Boolean).join(" x "),
        pickup_type: inferPickupType(p.label), quick_type: p.quick_type || p.label,
        room_name: p.room_name || null, cabinet_name: null,
        qty: p.qty || 1, width: p.width, length: p.length,
        material: p.material || null, finish: p.finish || null,
      });
    });
    (aiOptions || []).forEach(p => {
      const key = `ai|${p.label}|${p.width}|${p.length}|${p.material || ""}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        key, label: p.label,
        sizeText: [p.width, p.length].filter(Boolean).join(" x "),
        pickup_type: inferPickupType(p.label),
        quick_type: p.quick_type || null,
        room_name: p.room_name || null, cabinet_name: null,
        qty: p.qty || 1, width: p.width, length: p.length,
        material: p.material || null, finish: p.finish || null,
      });
    });
    return out;
  }, [cardParts, pdfOptions, aiOptions]);

  // The quick chips narrow the list to one part type at a time.
  const options = useMemo(() => (
    typeFilter
      ? allOptions.filter(o => o.quick_type === typeFilter || o.label === typeFilter || inferPickupType(o.label) === typeFilter)
      : allOptions
  ), [allOptions, typeFilter]);

  const showCustom = customMode || options.length === 0;
  const selectedCount = Object.keys(selected).length;
  const canSubmit = selectedCount > 0 || (showCustom && (customText.trim() || customType));

  const reset = () => {
    extractionRun.current++;
    setRoom(item?.room_name || "");
    setCabinet("");
    setSelected({});
    setCustomMode(false);
    setCustomText("");
    setCustomType("");
    setCustomQty("1");
    setCustomWidth("");
    setCustomLength("");
    setCustomMaterial(item?.wood_type || "");
    setCustomFinish(item?.finish || "");
    setNotes("");
    setAiOptions([]);
    setAiLoadingType(null);
    setAiProgress("");
    setAiMessage("");
    setTypeFilter(null);
  };

  const pick = (o) => {
    setSelected(prev => {
      const next = { ...prev };
      if (o.key in next) delete next[o.key];
      else next[o.key] = o.qty || 1;
      return next;
    });
    setCustomMode(false);
    if (o.room_name) setRoom(o.room_name);
    if (o.cabinet_name) setCabinet(o.cabinet_name);
  };

  const buildPayloads = () => {
    const payloads = options
      .filter(o => o.key in selected)
      .map(o => {
        const qty = selected[o.key] || o.qty || 1;
        const hasSize = !!(o.width && o.length);
        return {
          item_description: o.label,
          pickup_type: o.pickup_type,
          width: o.width,
          length: o.length,
          quantity: qty,
          size_breakdown: hasSize ? [{ qty, width: o.width, length: o.length }] : null,
          material: o.material || null,
          finish: o.finish || null,
        };
      });
    if (showCustom && (customText.trim() || customType)) {
      const qty = parseFloat(customQty);
      const validQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
      const hasSize = !!(customWidth.trim() && customLength.trim());
      payloads.push({
        item_description: customText.trim() || customType,
        pickup_type: customType || null,
        width: hasSize ? customWidth.trim() : null,
        length: hasSize ? customLength.trim() : null,
        quantity: hasSize ? validQty : null,
        size_breakdown: hasSize ? [{ qty: validQty, width: customWidth.trim(), length: customLength.trim() }] : null,
        material: customMaterial.trim() || null,
        finish: customFinish.trim() || null,
      });
    }
    return payloads;
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setLoading(true);

    let created = 0, merged = 0, confirmed = 0, confirmedBy = null, already = 0, failed = 0;
    const reported = []; // {result data, payload} — used to build the linked missing-items card

    for (const payload of buildPayloads()) {
      try {
        const data = await base44.functions.invoke("reportMissingItem", {
          production_item_id: item?.id,
          production_item_name: item?.name,
          project_id: item?.project_id,
          project_name: item?.project_name,
          room,
          cabinet,
          notes,
          ...payload,
        }).then(r => r.data);
        if (data.result === "created") created++;
        else if (data.result === "merged") merged++;
        else if (data.result === "confirmed") { confirmed++; confirmedBy = confirmedBy || data.reported_by; }
        else if (data.result === "already_confirmed") already++;
        else { failed++; console.error("reportMissingItem failed:", data?.error); }
        if ((data.result === "created" || data.result === "merged") && data.id) reported.push({ data, payload });
      } catch (err) {
        failed++;
        console.error("reportMissingItem failed:", err);
      }
    }

    // Create the separate missing-items card linked to this parent card.
    // The parent card itself is NOT flagged or sent back — it stays put.
    let childCard = null;
    if (reported.length && item?.id) {
      try {
        childCard = await ensureMissingItemCard({
          parentItem: item,
          rows: reported.map(({ data, payload }) => ({
            description: payload.item_description,
            qty: payload.quantity,
            width: payload.width,
            length: payload.length,
            material: payload.material,
            finish: payload.finish,
            missing_item_id: data.id,
          })),
          notes,
        });
      } catch (err) {
        console.error("Failed to create missing-items card:", err);
      }
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
    }

    setLoading(false);
    if (created || merged || confirmed || already) {
      const parts = [
        created ? `${created} reported` : null,
        merged ? `${merged} added to existing report` : null,
        confirmed ? `${confirmed} confirmed (already reported by ${confirmedBy})` : null,
        already ? `${already} already reported` : null,
      ].filter(Boolean).join(", ");
      const cardNote = childCard ? ` — card ${childCard.name} created` : "";
      if (failed) toast.warning(`${parts}. ${failed} item${failed > 1 ? "s" : ""} failed.`);
      else toast.success(`Missing item${created + merged + confirmed + already > 1 ? "s" : ""} — ${parts}${cardNote} ✓`);
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
      reset();
      onOpenChange(false);
    } else {
      toast.error("Something went wrong");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className={`max-w-sm ${contentClassName}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-orange-700">
            🚩 Report Missing Item
          </DialogTitle>
          {item && (
            <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
              <p className="text-xs font-semibold text-slate-800 break-words">{item.name}</p>
              <p className="text-[11px] text-slate-500 break-words">
                {[item.project_name, item.room_name].filter(Boolean).join(" · ") || "No project or room recorded"}
              </p>
              {(item.wood_type || item.finish) && (
                <p className="mt-1 text-[11px] text-slate-500 break-words">
                  Card spec: <span className="font-medium text-slate-700">{[item.wood_type, item.finish].filter(Boolean).join(" · ")}</span>
                </p>
              )}
            </div>
          )}
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs font-semibold text-slate-700">Room</Label>
              <Input className="mt-1 h-8 text-sm" value={room} onChange={e => setRoom(e.target.value)} placeholder="e.g. Kitchen" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-slate-700">Cabinet</Label>
              <Input className="mt-1 h-8 text-sm" value={cabinet} onChange={e => setCabinet(e.target.value)} placeholder="e.g. Upper-Left" />
            </div>
          </div>

          <div>
            <Label className="text-xs font-semibold text-slate-700">What's missing *</Label>

            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {QUICK_TYPES.map(q => (
                <button
                  key={q.type}
                  type="button"
                  disabled={!!aiLoadingType}
                  onClick={() => handleQuickType(q.type)}
                  className={cn(
                    "px-2.5 py-1 rounded-full border text-xs font-medium transition-colors",
                    typeFilter === q.type
                      ? "border-orange-500 bg-orange-100 text-orange-800"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {q.label}
                </button>
              ))}
            </div>

            {aiLoadingType && (
              <p className="mt-1.5 text-xs text-slate-500 animate-pulse">
                🤖 Pulling {aiLoadingType.toLowerCase()}s from the attached PDF… {aiProgress}
              </p>
            )}
            {!aiLoadingType && aiMessage && (
              <p className="mt-1.5 text-xs text-slate-500">{aiMessage}</p>
            )}

            {pdfLoading && (
              <p className="mt-1.5 text-xs text-slate-500 animate-pulse">📄 Reading sizes from attached PDF...</p>
            )}

            {options.length > 0 && (
              <div className="mt-1.5 space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {options.map(o => (
                  <div
                    key={o.key}
                    className={cn(
                      "flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors",
                      o.key in selected
                        ? "border-orange-500 bg-orange-50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    )}
                  >
                    <button type="button" className="flex-1 text-left" onClick={() => pick(o)}>
                      <span className="font-medium text-slate-800">{o.label}</span>
                      {o.sizeText && <span className="text-slate-500"> — {o.sizeText}</span>}
                      {o.material && <span className="block text-xs text-muted-foreground">{o.material}</span>}
                    </button>
                    {o.key in selected && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelected(prev => ({ ...prev, [o.key]: Math.max(1, (prev[o.key] || 1) - 1) }))}
                          className="w-6 h-6 rounded-md border border-slate-300 bg-white text-slate-600 leading-none"
                        >−</button>
                        <input
                          type="number"
                          min={1}
                          value={selected[o.key] ?? 1}
                          onChange={e => setSelected(prev => ({ ...prev, [o.key]: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                          className="w-12 h-7 text-center font-semibold text-slate-800 rounded-md border border-orange-300 bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setSelected(prev => ({ ...prev, [o.key]: (prev[o.key] || 1) + 1 }))}
                          className="w-6 h-6 rounded-md border border-slate-300 bg-white text-slate-600 leading-none"
                        >+</button>
                      </div>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setCustomMode(v => !v)}
                  className="w-full text-left px-3 py-2 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 hover:bg-slate-50"
                >
                  + Something else — type my own
                </button>
              </div>
            )}

            {showCustom && (
              <div className="mt-1.5 space-y-2 border border-slate-200 rounded-lg p-3 bg-slate-50">
                {options.length > 0 && (
                  <Input
                    className="h-8 text-sm bg-white"
                    value={customText}
                    onChange={e => setCustomText(e.target.value)}
                    placeholder="e.g. Door hinge"
                  />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px] font-medium text-slate-500">Type</Label>
                    <Select value={customType || undefined} onValueChange={v => setCustomType(v === customType ? "" : v)}>
                      <SelectTrigger className="h-8 text-sm bg-white mt-0.5">
                        <SelectValue placeholder="Select type..." />
                      </SelectTrigger>
                      <SelectContent>
                        {CUSTOM_TYPES.map(t => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[11px] font-medium text-slate-500">Qty</Label>
                    <Input className="h-8 text-sm bg-white mt-0.5" value={customQty} onChange={e => setCustomQty(e.target.value)} placeholder="1" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px] font-medium text-slate-500">Width</Label>
                    <Input className="h-8 text-sm bg-white mt-0.5" value={customWidth} onChange={e => setCustomWidth(e.target.value)} placeholder="e.g. 15 5/8" />
                  </div>
                  <div>
                    <Label className="text-[11px] font-medium text-slate-500">Length</Label>
                    <Input className="h-8 text-sm bg-white mt-0.5" value={customLength} onChange={e => setCustomLength(e.target.value)} placeholder="e.g. 24 13/16" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px] font-medium text-slate-500">Wood / Material</Label>
                    <Input className="h-8 text-sm bg-white mt-0.5" value={customMaterial} onChange={e => setCustomMaterial(e.target.value)} placeholder="e.g. Maple" />
                  </div>
                  <div>
                    <Label className="text-[11px] font-medium text-slate-500">Finish</Label>
                    <Input className="h-8 text-sm bg-white mt-0.5" value={customFinish} onChange={e => setCustomFinish(e.target.value)} placeholder="e.g. Painted · White" />
                  </div>
                </div>
                {prefilledSpec && (
                  <p className="text-[10px] leading-snug text-slate-400">
                    Wood and finish were prefilled from this card's own cut list — change them if this part differs.
                  </p>
                )}
              </div>
            )}
          </div>

          <div>
            <Label className="text-xs font-semibold text-slate-700">Notes (optional)</Label>
            <Input className="mt-1 h-8 text-sm" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Additional details..." />
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" onClick={() => { reset(); onOpenChange(false); }} className="flex-1">Cancel</Button>
            <Button
              onClick={handleSubmit}
              disabled={!canSubmit || loading}
              className="flex-1 bg-orange-600 hover:bg-orange-700"
            >
              {loading ? "Reporting..." : "🚩 Report"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}