import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, ListChecks } from "lucide-react";
import { formatInches } from "@/lib/sheetOptimizer/dimensions";
import { rowDimensionText } from "@/lib/drawerBox/drawerBoxMath";

function CutRow({ entry }) {
  return (
    <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 border-t border-slate-100 px-2.5 py-2 text-sm first:border-t-0 sm:grid-cols-[3rem_minmax(0,1fr)_4.5rem_minmax(0,10rem)] sm:items-center">
      <span className="font-mono font-semibold text-slate-900">{entry.qty}</span>
      <span className="text-slate-800">{entry.part}</span>
      <span className="col-start-2 font-mono text-xs text-slate-500 sm:col-start-auto sm:text-[13px]">
        {formatInches(entry.thickness)}
      </span>
      <span className="col-start-2 font-mono text-xs text-slate-700 sm:col-start-auto sm:text-[13px]">
        {rowDimensionText(entry)}
      </span>
    </div>
  );
}

export default function DrawerCutlist({ groups, isExample }) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader className="border-b border-slate-100 px-3 py-2">
        <CardTitle className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <ListChecks className="h-4 w-4 text-amber-600" />
          Cutlist preview
        </CardTitle>
        <p className="text-[11px] leading-snug text-slate-500">
          Qty is already multiplied by the drawer quantity. Dimensions are inches, height first.
        </p>
      </CardHeader>
      <CardContent className="p-0">
        {groups.map(({ drawer, result }, index) => (
          <div key={drawer.id} className="border-t border-slate-200 px-3 py-3 first:border-t-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-sm font-semibold text-slate-900">Drawer {index + 1}</span>
              {drawer.reference ? (
                <span className="min-w-0 truncate text-xs text-slate-500">{drawer.reference}</span>
              ) : null}
              {isExample ? (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700">
                  Example
                </span>
              ) : null}
            </div>

            {result.ok ? (
              <>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Outside box{" "}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatInches(result.values.outsideWidth)} W × {formatInches(result.values.boxDepth)} D ×{" "}
                    {formatInches(result.values.boxHeight)} H
                  </span>
                  <br />
                  Opening <span className="font-mono">{formatInches(result.values.openingWidth)}</span> wide
                  {result.values.openingHeight ? (
                    <>
                      {" · "}
                      <span className="font-mono">{formatInches(result.values.openingHeight)}</span> high
                    </>
                  ) : null}
                  {" · "}slide <span className="font-mono">{formatInches(result.values.slideLength)}</span>
                  {" · "}qty <span className="font-mono">{result.values.qty}</span>
                </p>

                <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
                  <div className="hidden grid-cols-[3rem_minmax(0,1fr)_4.5rem_minmax(0,10rem)] gap-2 bg-slate-50 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
                    <span>Qty</span>
                    <span>Part</span>
                    <span>Thick.</span>
                    <span>Dimensions (in)</span>
                  </div>
                  {result.rows.map((entry) => (
                    <CutRow key={entry.key} entry={entry} />
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug text-red-600">
                <AlertTriangle className="mt-[1px] h-3.5 w-3.5 shrink-0" />
                <span>
                  Not ready: {result.errors[0]?.message}
                  {result.errors.length > 1 ? ` (+${result.errors.length - 1} more)` : ""}
                </span>
              </p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}