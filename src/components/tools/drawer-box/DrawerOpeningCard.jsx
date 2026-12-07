import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Ruler, Trash2 } from "lucide-react";
import {
  BOX_HEIGHT_PRESETS,
  SLIDE_LENGTH_PRESETS,
  boxHeightGap,
  boxHeightRule,
  nextBoxHeight,
} from "@/lib/drawerBox/drawerBoxMath";
import { formatInches } from "@/lib/sheetOptimizer/dimensions";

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

  // Encore shop height rule: the opening height picks the box height, and a new
  // opening height replaces an earlier override with the rule again.
  const rule = boxHeightRule(drawer.openingHeight);
  const source = drawer.boxHeightSource ?? null;
  const suggestion = rule.boxHeight;
  const autoSelected = rule.state === "suggested" && source === "auto";
  const manualOverride =
    rule.state === "suggested" && source === "manual" && Number(drawer.boxHeight) !== suggestion;
  const chip = autoSelected ? "Auto" : manualOverride ? "Manual" : null;

  let boxHeightHint = "Preset — 4, 6, 8 or 10 in.";
  if (rule.state === "suggested") {
    const opening = formatInches(rule.openingHeight);
    boxHeightHint = autoSelected
      ? `Auto-selected from the ${opening} in opening — tap another size to override.`
      : manualOverride
        ? `Manual override — the ${opening} in opening suggests ${suggestion} in.`
        : `Matches the shop rule for the ${opening} in opening.`;
  } else if (rule.state === "gap") {
    const gap = boxHeightGap(rule.openingHeight);
    boxHeightHint = gap.to
      ? `No shop rule between ${gap.from} and ${gap.to} in — choose a box height.`
      : `No shop rule at ${gap.from} in and up — choose a box height.`;
  }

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
          hint="Sets the box height by the shop rule and checks vertical fit. Leave blank if unmeasured."
          error={errorFor("openingHeight")}
        >
          <Input
            value={drawer.openingHeight}
            onChange={(e) => {
              const openingHeight = e.target.value;
              onChange({ openingHeight, ...nextBoxHeight(drawer, openingHeight) });
            }}
            placeholder="optional"
            className="h-10 font-mono"
          />
        </Field>

        <Field
          step="3"
          label={
            <span className="flex items-center gap-1.5">
              Box height
              {chip ? (
                <span
                  className={`rounded-full px-1.5 py-[1px] text-[10px] font-semibold uppercase tracking-wide ${
                    chip === "Auto" ? "bg-amber-100 text-amber-700" : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {chip}
                </span>
              ) : null}
            </span>
          }
          hint={boxHeightHint}
          error={errorFor("boxHeight")}
        >
          <div className="grid grid-cols-4 gap-1.5">
            {BOX_HEIGHT_PRESETS.map((preset) => {
              const active = Number(drawer.boxHeight) === preset;
              return (
                <Button
                  key={preset}
                  type="button"
                  variant="outline"
                  onClick={() =>
                    onChange({
                      boxHeight: active ? "" : preset,
                      boxHeightSource: active ? null : "manual",
                    })
                  }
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
          {manualOverride ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => onChange({ boxHeight: suggestion, boxHeightSource: "auto" })}
              className="mt-1 h-7 px-2 text-[11px] text-amber-700 hover:bg-amber-50 hover:text-amber-800"
            >
              Use {suggestion} in (auto)
            </Button>
          ) : null}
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