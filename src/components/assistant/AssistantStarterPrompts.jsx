import { Factory, Truck, PackageSearch, ListTodo } from "lucide-react";

const STARTERS = [
  { text: "What projects are in production right now?", icon: Factory },
  { text: "What deliveries or installs are scheduled this week?", icon: Truck },
  { text: "Are there any open missing items or pickup items?", icon: PackageSearch },
  { text: "What open tasks are due soon?", icon: ListTodo },
];

export default function AssistantStarterPrompts({ onPick }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {STARTERS.map(({ text, icon: Icon }) => (
        <button
          key={text}
          type="button"
          onClick={() => onPick(text)}
          className="group flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md"
        >
          <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition-colors group-hover:bg-amber-100 group-hover:text-amber-700">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-medium leading-snug text-slate-700">{text}</span>
        </button>
      ))}
    </div>
  );
}