import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Manager filter for the aggregate. Sized and lettered to stay readable on an
// iPad, where this tab is mostly used.
export default function ManagerScheduleFilter({ value, onChange, managers = [] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className="h-10 w-full text-sm font-semibold sm:h-9 sm:w-56"
        aria-label="Filter by manager"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all" className="text-sm">
          All managers
        </SelectItem>
        {managers.map((manager) => (
          <SelectItem key={manager.name} value={manager.name} className="text-sm">
            {manager.name}
            {typeof manager.count === "number" ? ` (${manager.count})` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}