import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2 } from "lucide-react";
import { getSizeBreakdown } from "./missingItemSizes";
import { buildEditPayload } from "./missingItemEditPayload";

const FIELD = "h-9 text-sm";
const LABEL = "text-[10px] font-bold uppercase tracking-wide text-slate-400";

/**
 * Prefilled, cancelable edit of one missing item: its name, quantity and size
 * lines (exact fractional strings kept as typed), material, finish and notes.
 * Saves only this record's own fields — never its card link, identifiers or the
 * linked production card's stage.
 */
export default function MissingItemEditDialog({ item, open, onClose, onSave, saving, contentClassName = "" }) {
  const breakdown = getSizeBreakdown(item);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!open || !item) { setForm(null); setErrors({}); return; }
    setErrors({});
    setForm({
      name: item.item_description || "",
      rows: breakdown ? breakdown.map(r => ({
        qty: r.qty != null ? String(r.qty) : "",
        width: r.width || "",
        length: r.length || "",
      })) : [],
      quantity: item.quantity != null ? String(item.quantity) : "",
      width: item.width || "",
      length: item.length || "",
      material: item.material || "",
      finish: item.finish || "",
      description: item.description || "",
    });
  }, [open, item?.id]);

  if (!form) return null;

  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const setRow = (index, key, value) => setForm(f => ({
    ...f,
    rows: f.rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)),
  }));
  const addRow = () => setForm(f => ({ ...f, rows: [...f.rows, { qty: "1", width: "", length: "" }] }));
  const removeRow = (index) => setForm(f => ({ ...f, rows: f.rows.filter((_, i) => i !== index) }));

  const sum = (form.rows || []).reduce((s, r) => s + (Number(r.qty) || 0), 0);
  const storedTotal = item?.quantity != null ? Number(item.quantity) : null;
  const totalMismatch = breakdown && storedTotal != null && storedTotal !== sum;

  const submit = () => {
    const result = buildEditPayload(form, item);
    setErrors(result.errors);
    if (!result.ok) return;
    onSave(item, result.payload);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      {/* Column layout with a capped height: the fields scroll and the footer
          (Cancel / Save) stays on screen at every orientation. */}
      <DialogContent className={`flex max-w-lg flex-col overflow-hidden ${contentClassName}`}>
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>Edit missing item</DialogTitle>
          <p className="mt-1 text-xs text-slate-500">
            Changes save to this missing item only. Its production card, links and status stay as they are.
          </p>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-1 pr-1">
          <div>
            <label className={LABEL}>What is missing</label>
            <Input value={form.name} onChange={e => set("name", e.target.value)} className={FIELD} />
            {errors.name && <p className="mt-1 text-[11px] font-medium text-red-600">{errors.name}</p>}
          </div>

          {breakdown ? (
            <div>
              <div className="flex items-center justify-between">
                <label className={LABEL}>Quantity &amp; sizes</label>
                <button type="button" onClick={addRow} className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800">
                  <Plus className="h-3 w-3" /> Add size
                </button>
              </div>
              {errors.rows && <p className="mt-1 text-[11px] font-medium text-red-600">{errors.rows}</p>}
              <div className="mt-1 space-y-2">
                {form.rows.map((row, i) => (
                  <div key={i} className="rounded-lg border border-slate-200 p-2">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[5rem_1fr_1fr_2rem] sm:items-end">
                      <div>
                        <label className={LABEL}>Qty</label>
                        <Input value={row.qty} onChange={e => setRow(i, "qty", e.target.value)} inputMode="numeric" className={FIELD} />
                      </div>
                      <div>
                        <label className={LABEL}>Width</label>
                        <Input value={row.width} onChange={e => setRow(i, "width", e.target.value)} placeholder="20 7/8" className={FIELD} />
                      </div>
                      <div>
                        <label className={LABEL}>Length</label>
                        <Input value={row.length} onChange={e => setRow(i, "length", e.target.value)} placeholder="8" className={FIELD} />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeRow(i)}
                        className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
                        aria-label={`Remove size ${i + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {errors.rowErrors?.[i] && <p className="mt-1 text-[11px] font-medium text-red-600">{errors.rowErrors[i]}</p>}
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Total: <span className="font-semibold text-slate-700">{sum}</span> pieces — the total always equals the sum of the sizes.
              </p>
              {totalMismatch && (
                <p className="mt-1 text-[11px] font-medium text-amber-700">
                  Stored total was {storedTotal}; the sizes now add up to {sum}. Saving sets the total to {sum}.
                </p>
              )}
            </div>
          ) : (
            <div>
              <label className={LABEL}>Quantity &amp; size</label>
              <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className={LABEL}>Qty</label>
                  <Input value={form.quantity} onChange={e => set("quantity", e.target.value)} inputMode="numeric" placeholder="—" className={FIELD} />
                </div>
                <div>
                  <label className={LABEL}>Width</label>
                  <Input value={form.width} onChange={e => set("width", e.target.value)} placeholder="20 7/8" className={FIELD} />
                </div>
                <div>
                  <label className={LABEL}>Length</label>
                  <Input value={form.length} onChange={e => set("length", e.target.value)} placeholder="8" className={FIELD} />
                </div>
              </div>
              {errors.quantity && <p className="mt-1 text-[11px] font-medium text-red-600">{errors.quantity}</p>}
              <p className="mt-1 text-[11px] text-slate-500">Saved exactly as typed, fractions included.</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className={LABEL}>Wood / material</label>
              <Input value={form.material} onChange={e => set("material", e.target.value)} placeholder="Maple" className={FIELD} />
            </div>
            <div>
              <label className={LABEL}>Finish</label>
              <Input value={form.finish} onChange={e => set("finish", e.target.value)} placeholder="Painted · Fudge Room" className={FIELD} />
            </div>
          </div>

          <div>
            <label className={LABEL}>Notes</label>
            <Textarea value={form.description} onChange={e => set("description", e.target.value)} rows={3} className="text-sm" />
          </div>
        </div>

        <DialogFooter className="flex-shrink-0 pt-1">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving} className="bg-slate-800 hover:bg-slate-900">
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}