import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AlertTriangle, Wrench } from "lucide-react";
import { ALLOWANCE_FIELDS } from "@/lib/drawerBox/drawerBoxMath";

// These three are Encore Mozaik shop settings, not Salice specifications.
const SHOP_INFERRED = new Set(["backDrop", "bottomFrontOffset", "bottomExtension"]);

export default function ShopAllowancesSection({ values, onChange, errors }) {
  const errorFor = (key) => errors.find((e) => e.field === key)?.message;

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader className="border-b border-slate-100 px-3 py-2">
        <CardTitle className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Wrench className="h-4 w-4 text-amber-600" />
          Shop allowances
        </CardTitle>
        <p className="text-[11px] leading-snug text-slate-500">
          Runner deduction and 5/8 + 1/4 stock are the Salice/shop standard. Back drop and bottom
          setbacks are inferred Encore Mozaik shop settings, not Salice specs. Units: inches.
        </p>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2">
        {ALLOWANCE_FIELDS.map((field) => {
          const error = errorFor(field.key);
          return (
            <div key={field.key} className="min-w-0">
              <div className="flex items-start justify-between gap-1.5">
                <label className="text-[12px] font-medium leading-snug text-slate-700">{field.label}</label>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                    SHOP_INFERRED.has(field.key)
                      ? "bg-slate-100 text-slate-500"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {SHOP_INFERRED.has(field.key) ? "Shop" : "Salice"}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <Input
                  value={values[field.key]}
                  onChange={(e) => onChange(field.key, e.target.value)}
                  className="h-9 font-mono"
                  inputMode="text"
                />
                <span className="shrink-0 text-[11px] text-slate-500">in</span>
              </div>
              {error ? (
                <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-red-600">
                  <AlertTriangle className="mt-[1px] h-3 w-3 shrink-0" />
                  <span>{error}</span>
                </p>
              ) : (
                <p className="mt-1 text-[10px] leading-snug text-slate-500">{field.help}</p>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}