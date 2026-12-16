import React, { useState } from "react";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ExternalLink, Copy, Check } from "lucide-react";
import { calcWeeklyOT } from "@/lib/weeklyOT";

const GUSTO_URL = "https://app.gusto.com/";

// Hours for the pay period, laid out the way Gusto asks for them.
function payrollRows(employees, timeEntries, periodStart, periodEnd) {
  const startStr = format(periodStart, "yyyy-MM-dd");
  const endStr = format(periodEnd, "yyyy-MM-dd");

  return employees
    .filter((e) => !e.archived)
    .map((employee) => {
      const entries = timeEntries.filter(
        (t) => t.employee_id === employee.id && t.date >= startStr && t.date <= endStr
      );
      const { regular, overtime } = calcWeeklyOT(entries, startStr, endStr);
      const pto = entries
        .filter((t) => t.entry_type === "pto" || t.entry_type === "vacation")
        .reduce((s, t) => s + (t.hours_worked || 0), 0);
      const holiday = entries
        .filter((t) => t.entry_type === "holiday")
        .reduce((s, t) => s + (t.hours_worked || 0), 0);
      return {
        id: employee.id,
        name: employee.full_name,
        regular,
        overtime,
        pto,
        holiday,
      };
    })
    .filter((row) => row.regular || row.overtime || row.pto || row.holiday);
}

export default function GustoTab({ employees, timeEntries, periodStart, periodEnd }) {
  const [copied, setCopied] = useState(false);
  const rows = payrollRows(employees, timeEntries, periodStart, periodEnd);
  const totals = rows.reduce(
    (acc, r) => ({
      regular: acc.regular + r.regular,
      overtime: acc.overtime + r.overtime,
      pto: acc.pto + r.pto,
      holiday: acc.holiday + r.holiday,
    }),
    { regular: 0, overtime: 0, pto: 0, holiday: 0 }
  );

  const copySummary = async () => {
    const header = `Encore Woodworks — ${format(periodStart, "MMM d")} to ${format(periodEnd, "MMM d, yyyy")}`;
    const lines = rows.map(
      (r) => `${r.name}: ${r.regular} reg, ${r.overtime} OT, ${r.pto} PTO, ${r.holiday} holiday`
    );
    await navigator.clipboard.writeText([header, ...lines].join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Gusto</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-600">
            Payroll is run in Gusto. The hours below are this pay period's time sheet totals, ready to
            enter there.
          </p>
          <Button asChild size="sm" className="bg-amber-600 hover:bg-amber-700">
            <a href={GUSTO_URL} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4 mr-1.5" /> Open Gusto
            </a>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base">Hours to enter</CardTitle>
          {rows.length > 0 && (
            <Button variant="outline" size="sm" onClick={copySummary}>
              {copied ? <Check className="w-4 h-4 mr-1.5" /> : <Copy className="w-4 h-4 mr-1.5" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <p className="text-xs text-slate-500 mb-3">
            {format(periodStart, "MMM d")} – {format(periodEnd, "MMM d, yyyy")}
          </p>
          {rows.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No hours logged in this pay period yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-slate-500 border-b">
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 px-3 text-right">Regular</th>
                    <th className="py-2 px-3 text-right text-amber-600">OT</th>
                    <th className="py-2 px-3 text-right">PTO</th>
                    <th className="py-2 pl-3 text-right">Holiday</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium text-slate-800">{r.name}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{r.regular.toFixed(1)}</td>
                      <td className="py-2 px-3 text-right tabular-nums text-amber-600">
                        {r.overtime.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">{r.pto.toFixed(1)}</td>
                      <td className="py-2 pl-3 text-right tabular-nums">{r.holiday.toFixed(1)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold text-slate-900">
                    <td className="py-2 pr-3">Total</td>
                    <td className="py-2 px-3 text-right tabular-nums">{totals.regular.toFixed(1)}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{totals.overtime.toFixed(1)}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{totals.pto.toFixed(1)}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{totals.holiday.toFixed(1)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}