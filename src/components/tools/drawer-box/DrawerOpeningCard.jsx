import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Ruler, Trash2 } from "lucide-react";
import { BOX_HEIGHT_PRESETS, SLIDE_LENGTH_PRESETS } from "@/lib/drawerBox/drawerBoxMath";

function Field({ step, label, hint, error, children }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline gap-1.5">
        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600">
          {step}
        </span>
        <span className="text-[13px] font-medium text-slate-700">{label}</span>
      </div>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-red-600">
          <AlertTriangle className="mt-[1px] h-3 w-3 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] leading-snug text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export default function DrawerOpeningCard({ index, drawer, errors, onChange, onRemove }) {
  const errorFor = (field) => errors.find((e) => e.field === field)?.message;

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
        <CardTitle className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Ruler className="h-4 w-4 text-amber-600" />
          Drawer {index + 1}
        </CardTitle>
        {onRemove ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onRemove}
            className="h-8 gap-1 px-2 text-xs text-slate-500 hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2">
        <Field
          step="1"
          label="Clear opening width (in)"
          hint="Narrowest width where the slides mount."
          error={errorFor("openingWidth")}
        >
          <Input
            value={drawer.openingWidth}
            onChange={(e) => onChange({ openingWidth: e.target.value })}
            placeholder="29 13/16"
            inputMode="text"
            className="h-10 font-mono"
          />
        </Field>

        <Field
          step="2"
          label="Clear opening height (in, optional)"
          hint="Only checks vertical fit. Leave blank if unmeasured."
          error={errorFor("openingHeight")}
        >
          <Input
            value={drawer.openingHeight}
            onChange={(e) => onChange({ openingHeight: e.target.value })}
            placeholder="optional"
            className="h-10 font-mono"
          />
        </Field>

        <Field step="3" label="Box height" hint="Preset — the box height is never chosen for you." error={errorFor("boxHeight")}>
          <div className="grid grid-cols-4 gap-1.5">
            {BOX_HEIGHT_PRESETS.map((preset) => {
              const active = Number(drawer.boxHeight) === preset;
              return (
                <Button
                  key={preset}
                  type="button"
                  variant="outline"
                  onClick={() => onChange({ boxHeight: active ? "" : preset })}
                  className={`h-10 px-0 text-sm font-semibold ${
                    active
                      ? "border-amber-600 bg-amber-600 text-white hover:bg-amber-700 hover:text-white"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  {preset}"
                </Button>
              );
            })}
          </div>
        </Field>

        <Field
          step="4"
          label="Box depth = nominal Progressa slide length (in)"
          hint="21, 18, 15 or 12 in. Still check the actual cabinet depth for mounting — it depends on the runner and installation."
          error={errorFor("slideLength")}
        >
          <Select
            value={drawer.slideLength ? String(drawer.slideLength) : undefined}
            onValueChange={(value) => onChange({ slideLength: value })}
          >
            <SelectTrigger className="h-10 font-mono">
              <SelectValue placeholder="Select depth" />
            </SelectTrigger>
            <SelectContent>
              {SLIDE_LENGTH_PRESETS.map((preset) => (
                <SelectItem key={preset} value={String(preset)} className="font-mono">
                  {preset}"
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field step="5" label="Quantity (boxes)" error={errorFor("qty")}>
          <Input
            value={drawer.qty}
            onChange={(e) => onChange({ qty: e.target.value })}
            placeholder="1"
            inputMode="numeric"
            className="h-10 font-mono"
          />
        </Field>

        <Field step="6" label="Cabinet / reference (optional)">
          <Input
            value={drawer.reference}
            onChange={(e) => onChange({ reference: e.target.value })}
            placeholder="Kitchen · upper left"
            className="h-10"
          />
        </Field>
      </CardContent>
    </Card>
  );
}