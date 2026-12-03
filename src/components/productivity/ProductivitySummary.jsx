import { Card } from "@/components/ui/card";
import { AlertTriangle, CheckCircle2, Circle, FileText, Leaf } from "lucide-react";

export default function ProductivitySummary({ totals, rangeLabel }) {
  const items = [
    { label: `Tasks done · ${rangeLabel}`, value: totals.done, icon: CheckCircle2, cls: "text-emerald-600" },
    { label: "Open tasks", value: totals.open, icon: Circle, cls: "text-amber-600" },
    { label: "Overdue", value: totals.overdue, icon: AlertTriangle, cls: "text-red-600" },
    { label: `Forms filled · ${rangeLabel}`, value: totals.forms, icon: FileText, cls: "text-indigo-600" },
    { label: `Lean done · ${rangeLabel}`, value: totals.lean, icon: Leaf, cls: "text-teal-600" },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
      {items.map((item) => (
        <Card key={item.label} className="p-4 bg-white border-0 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <item.icon className={`w-4 h-4 ${item.cls}`} />
            <span className="truncate">{item.label}</span>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5">{item.value}</p>
        </Card>
      ))}
    </div>
  );
}