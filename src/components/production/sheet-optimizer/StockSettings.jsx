import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { formatInches, parseInches } from "@/lib/sheetOptimizer/dimensions";

function Field({ label, error, children }) {
  return (
    <div className="space-y-1">
      <Label className="text-[11px] font-medium text-slate-600">{label}</Label>
      {children}
      {error && <p className="text-[10px] font-medium text-red-600">{error}</p>}
    </div>
  );
}

/** Stock for one run: one material/thickness, one sheet size, kerf, trim, grain. */
export default function StockSettings({ settings, onChange, errors = {} }) {
  const width = parseInches(settings.sheetWidth);
  const length = parseInches(settings.sheetLength);
  const trim = parseInches(settings.trim, { allowZero: true });
  const kerf = parseInches(settings.kerf, { allowZero: true });
  const usable =
    width.ok && length.ok && trim.ok
      ? `${formatInches(width.value - 2 * trim.value)} × ${formatInches(length.value - 2 * trim.value)} in`
      : null;
  const kerfText = kerf.ok ? formatInches(kerf.value) : settings.kerf;

  return (
    <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Stock</h3>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
          One material and sheet size per run. All part sizes are cut sizes.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Material *" error={errors.material}>
          <Input
            value={settings.material}
            onChange={(e) => onChange("material", e.target.value)}
            placeholder="e.g. Maple ply"
            className="h-9 text-sm"
          />
        </Field>
        <Field label="Thickness">
          <Input
            value={settings.thickness}
            onChange={(e) => onChange("thickness", e.target.value)}
            placeholder="e.g. 3/4"
            className="h-9 text-sm"
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Sheet width (in) *" error={errors.sheetWidth}>
          <Input
            value={settings.sheetWidth}
            onChange={(e) => onChange("sheetWidth", e.target.value)}
            inputMode="text"
            className="h-9 text-sm"
          />
        </Field>
        <Field label="Sheet length (in) *" error={errors.sheetLength}>
          <Input
            value={settings.sheetLength}
            onChange={(e) => onChange("sheetLength", e.target.value)}
            inputMode="text"
            className="h-9 text-sm"
          />
        </Field>
      </div>
      {usable && <p className="text-[11px] text-slate-500">Usable after trim: <span className="font-semibold text-slate-700">{usable}</span></p>}

      <div className="grid grid-cols-2 gap-2">
        <Field label="Blade kerf (in) *" error={errors.kerf}>
          <Input
            value={settings.kerf}
            onChange={(e) => onChange("kerf", e.target.value)}
            placeholder="1/8"
            className="h-9 text-sm"
          />
        </Field>
        <Field label="Trim each edge (in)" error={errors.trim}>
          <Input
            value={settings.trim}
            onChange={(e) => onChange("trim", e.target.value)}
            placeholder="0"
            className="h-9 text-sm"
          />
        </Field>
      </div>

      <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] leading-snug text-amber-900">
        <Checkbox
          checked={!!settings.kerfConfirmed}
          onCheckedChange={(checked) => onChange("kerfConfirmed", checked === true)}
          className="mt-0.5 border-amber-400 data-[state=checked]:bg-amber-600"
        />
        <span>
          I confirmed the kerf of <span className="font-bold">{kerfText} in</span> matches the blade in the saw.
        </span>
      </label>

      <Field label="Grain / rotation">
        <Select value={settings.grain} onValueChange={(value) => onChange("grain", value)}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="locked">Grain locked to sheet length — no 90° rotation</SelectItem>
            <SelectItem value="none">No grain — 90° rotation allowed</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <p className="text-[11px] leading-snug text-slate-500">
        Grain runs along the sheet length. With grain locked, a part is never turned 90°, so an
        over-long part stays unplaced instead of being quietly rotated.
      </p>
    </section>
  );
}