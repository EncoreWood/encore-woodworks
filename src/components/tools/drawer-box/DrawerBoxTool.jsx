import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Download, FlaskConical, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import DrawerOpeningCard from "./DrawerOpeningCard";
import ShopAllowancesSection from "./ShopAllowancesSection";
import DrawerCutlist from "./DrawerCutlist";
import {
  ALLOWANCE_FIELDS,
  DEFAULT_ALLOWANCES,
  MOZAIK_EXAMPLE,
  computeDrawerBox,
  drawerSignature,
  emptyDrawer,
} from "@/lib/drawerBox/drawerBoxMath";
import { downloadDrawerCutlistPdf } from "@/lib/drawerBox/drawerBoxPdf";

const ALLOWANCE_KEYS = new Set(ALLOWANCE_FIELDS.map((f) => f.key));

let counter = 0;
const nextId = () => `drawer-${Date.now()}-${(counter += 1)}`;

export default function DrawerBoxTool() {
  const [drawers, setDrawers] = useState(() => [emptyDrawer("drawer-1")]);
  const [allowances, setAllowances] = useState(() => ({ ...DEFAULT_ALLOWANCES }));
  const [confirmed, setConfirmed] = useState(false);
  const [isExample, setIsExample] = useState(false);

  const signature = drawerSignature(drawers, allowances);

  // Any input change invalidates the reviewed confirmation.
  useEffect(() => {
    setConfirmed(false);
  }, [signature]);

  const groups = useMemo(
    () => drawers.map((drawer) => ({ drawer, result: computeDrawerBox(drawer, allowances) })),
    [drawers, allowances]
  );

  const allowanceErrors = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const group of groups) {
      for (const error of group.result.errors) {
        if (ALLOWANCE_KEYS.has(error.field) && !seen.has(error.field)) {
          seen.add(error.field);
          list.push(error);
        }
      }
    }
    return list;
  }, [groups]);

  const allValid = groups.length > 0 && groups.every((group) => group.result.ok);
  const canExport = allValid && confirmed;

  const updateDrawer = (id, patch) => {
    setIsExample(false);
    setDrawers((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };
  const updateAllowance = (key, value) => {
    setIsExample(false);
    setAllowances((prev) => ({ ...prev, [key]: value }));
  };
  const addDrawer = () => {
    setIsExample(false);
    setDrawers((prev) => [...prev, emptyDrawer(nextId())]);
  };
  const removeDrawer = (id) => {
    setIsExample(false);
    setDrawers((prev) => (prev.length > 1 ? prev.filter((d) => d.id !== id) : prev));
  };
  const resetAll = () => {
    setIsExample(false);
    setDrawers([emptyDrawer(nextId())]);
    setAllowances({ ...DEFAULT_ALLOWANCES });
  };
  const loadExample = () => {
    setDrawers(MOZAIK_EXAMPLE.map((d) => ({ ...d, id: nextId() })));
    setAllowances({ ...DEFAULT_ALLOWANCES });
    setIsExample(true);
  };

  const handleExport = () => {
    if (!canExport) return;
    downloadDrawerCutlistPdf(groups, allowances, { example: isExample });
    window.base44NativeBridge?.haptics?.notification("success");
  };

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={loadExample} className="h-9 gap-1.5">
            <FlaskConical className="h-3.5 w-3.5" />
            Load Mozaik example
          </Button>
          <Button size="sm" variant="outline" onClick={addDrawer} className="h-9 gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Add drawer
          </Button>
          <Button size="sm" variant="ghost" onClick={resetAll} className="h-9 gap-1.5 text-slate-600">
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        </div>

        {drawers.map((drawer, index) => (
          <DrawerOpeningCard
            key={drawer.id}
            index={index}
            drawer={drawer}
            errors={groups[index]?.result.errors ?? []}
            onChange={(patch) => updateDrawer(drawer.id, patch)}
            onRemove={drawers.length > 1 ? () => removeDrawer(drawer.id) : null}
          />
        ))}

        <ShopAllowancesSection values={allowances} onChange={updateAllowance} errors={allowanceErrors} />
      </div>

      <div className="min-w-0 space-y-3">
        <DrawerCutlist groups={groups} isExample={isExample} />

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100 px-3 py-2">
            <CardTitle className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              Review before export
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3">
            <label
              className={`flex items-start gap-2 text-[12px] leading-snug ${
                allValid ? "text-slate-700" : "text-slate-400"
              }`}
            >
              <input
                type="checkbox"
                checked={confirmed}
                disabled={!allValid}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
              />
              <span>
                I checked the runner profile (Salice Progressa US 5/8 in — 3/8 in total) and the shop
                allowances above, including the Mozaik back and bottom setbacks.
              </span>
            </label>

            <Button
              onClick={handleExport}
              disabled={!canExport}
              className="h-10 w-full gap-1.5 bg-amber-600 hover:bg-amber-700"
            >
              <Download className="h-4 w-4" />
              Download PDF
            </Button>

            <p className="text-[11px] leading-snug text-slate-500">
              {!allValid
                ? "Fix the highlighted inputs to export."
                : !confirmed
                  ? "Confirm the runner and shop allowances to enable the PDF."
                  : isExample
                    ? "Example data — flagged as example in the PDF."
                    : "Cutlist, allowances and cabinet reference go into the PDF."}
            </p>
            <p className="text-[11px] leading-snug text-slate-500">
              Still to check on the job: the actual cabinet depth for mounting (runner and installation
              dependent — a 21 in slide does not automatically fit a 21 in cabinet), and the clip/notch
              mounting per the slide spec. Rear notch or hook holes, joinery and bottom groove machining
              are not calculated here.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}