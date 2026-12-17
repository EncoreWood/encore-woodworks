import { useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import FileUploader from "@/components/projects/FileUploader";
import useRoomSpecOptions from "@/components/pickup/useRoomSpecOptions";

const LABEL = "text-[10px] font-bold uppercase tracking-wide text-slate-400";
const FIELD = "h-10 text-sm";

/** The room's other recorded values for a field, one tap away. */
function QuickPicks({ options, value, onPick, disabled }) {
  const others = options.filter((option) => option !== value).slice(0, 4);
  if (others.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {others.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onPick(option)}
          disabled={disabled}
          className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-amber-300 hover:bg-amber-50 disabled:opacity-50"
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/**
 * The familiar pickup fields, with the photo's own job and room shown read-only:
 * those come from the photo on the server and are never chosen here.
 *
 * Wood type and finish start from that room's own selections and stay editable,
 * so the card reads the way the shop will build it.
 */
export default function OnsitePickupCreateForm({ form, onChange, projectName, roomName, projectId, disabled }) {
  const set = (key, value) => onChange({ ...form, [key]: value });
  const spec = useRoomSpecOptions(projectId, roomName);
  const prefilled = useRef(false);

  // Filled once from the room's selections; anything already typed is kept.
  useEffect(() => {
    if (prefilled.current) return;
    if (!spec.wood && !spec.finish) return;
    prefilled.current = true;
    onChange((current) => ({
      ...current,
      wood_type: current.wood_type || spec.wood,
      finish: current.finish || spec.finish,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.wood, spec.finish]);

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

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL} htmlFor="onsite-pickup-wood">Wood Type</label>
          <Input
            id="onsite-pickup-wood"
            value={form.wood_type || ""}
            onChange={(e) => set("wood_type", e.target.value)}
            placeholder={spec.wood || "Wood type"}
            className={FIELD}
            disabled={disabled}
          />
          <QuickPicks
            options={spec.woods}
            value={form.wood_type || ""}
            onPick={(value) => set("wood_type", value)}
            disabled={disabled}
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="onsite-pickup-finish">Finish</label>
          <Input
            id="onsite-pickup-finish"
            value={form.finish || ""}
            onChange={(e) => set("finish", e.target.value)}
            placeholder={spec.finish || "Finish"}
            className={FIELD}
            disabled={disabled}
          />
          <QuickPicks
            options={spec.finishes}
            value={form.finish || ""}
            onPick={(value) => set("finish", value)}
            disabled={disabled}
          />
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