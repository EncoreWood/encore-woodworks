import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { HOTSPOT_SAVE_BLOCKED_NOTICE } from "@/lib/onsiteHotspots";

const FIELD = "h-10 text-sm";

/**
 * The familiar Pickup fields, for a card made from a marked spot on the photo.
 * The job and room are the photo's own and cannot be changed here. Nothing is
 * written: the mark itself has nowhere to be stored yet, so the form stays open
 * with its values instead of creating a record that would lose the mark.
 */
export default function OnsiteHotspotPickupForm({ project, roomName }) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState("missing");
  const [priority, setPriority] = useState("medium");
  const [notes, setNotes] = useState("");

  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Job &amp; room</p>
        <p className="text-xs font-semibold text-slate-700 truncate">
          {[project?.project_name, roomName].filter(Boolean).join(" · ")}
        </p>
      </div>

      <div>
        <Label className="text-[11px] font-semibold text-slate-600">Title</Label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What's missing or needed"
          className={FIELD}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Type</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className={FIELD}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="missing">Missing</SelectItem>
              <SelectItem value="reorder">Reorder</SelectItem>
              <SelectItem value="task">Task</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Priority</Label>
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger className={FIELD}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label className="text-[11px] font-semibold text-slate-600">Notes</Label>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Anything the shop should know"
          className="text-sm min-h-[70px]"
        />
      </div>

      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
        {HOTSPOT_SAVE_BLOCKED_NOTICE}
      </p>

      <Button type="button" disabled className="w-full h-11" title="Saving a photo link is not available yet">
        Create Pickup Card
      </Button>
    </div>
  );
}