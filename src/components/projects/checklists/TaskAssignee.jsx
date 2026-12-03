import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import useAssignableEmployees from "@/hooks/useAssignableEmployees";

/** Who is doing this task on this project, picked right on the row. */
export default function TaskAssignee({ value, onCommit }) {
  const { data: employees = [] } = useAssignableEmployees();

  return (
    <Select
      value={value || "none"}
      onValueChange={(picked) => {
        const employee = employees.find((e) => e.full_name === picked);
        onCommit({
          assigned_to: employee ? employee.full_name : "",
          assigned_to_email: employee ? employee.email || employee.user_email || "" : "",
        });
      }}
    >
      <SelectTrigger className="h-7 w-[122px] px-1.5 text-[11px] bg-slate-50/70 border-slate-200 text-slate-600">
        <SelectValue placeholder="Unassigned" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Unassigned</SelectItem>
        {employees.map((employee) => (
          <SelectItem key={employee.id} value={employee.full_name}>
            {employee.full_name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}