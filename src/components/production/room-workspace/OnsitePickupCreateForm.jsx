import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import FileUploader from "@/components/projects/FileUploader";

const LABEL = "text-[10px] font-bold uppercase tracking-wide text-slate-400";
const FIELD = "h-10 text-sm";

/**
 * The familiar pickup fields, with the photo's own job and room shown read-only:
 * those come from the photo on the server and are never chosen here.
 */
export default function OnsitePickupCreateForm({ form, onChange, projectName, roomName, disabled }) {
  const set = (key, value) => onChange({ ...form, [key]: value });

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
        <p className={LABEL}>Job / Room</p>
        <p className="text-xs font-semibold text-slate-700 truncate">
          {projectName || "This job"} <span className="text-slate-400">/</span> {roomName || "This room"}
        </p>
        <p className="text-[10px] text-slate-400">Fixed to the photo this area is marked on.</p>
      </div>

      <div>
        <label className={LABEL} htmlFor="onsite-pickup-title">What is needed</label>
        <Input
          id="onsite-pickup-title"
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="What needs to be picked up or done?"
          className={FIELD}
          disabled={disabled}
          autoFocus
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL}>Type</label>
          <Select value={form.type} onValueChange={(value) => set("type", value)} disabled={disabled}>
            <SelectTrigger className={FIELD}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="missing">Missing</SelectItem>
              <SelectItem value="reorder">Reorder</SelectItem>
              <SelectItem value="task">Task</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className={LABEL}>Priority</label>
          <Select value={form.priority} onValueChange={(value) => set("priority", value)} disabled={disabled}>
            <SelectTrigger className={FIELD}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <label className={LABEL} htmlFor="onsite-pickup-notes">Notes</label>
        <Textarea
          id="onsite-pickup-notes"
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Optional details for the shop"
          className="min-h-[70px] text-sm"
          disabled={disabled}
        />
      </div>

      <div>
        <p className={LABEL}>Attachments</p>
        <FileUploader
          files={form.files || []}
          onChange={(files) => set("files", files)}
          label="Photos or PDFs"
        />
      </div>
    </div>
  );
}