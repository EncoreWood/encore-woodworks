import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Check, ExternalLink, Loader2, Pencil, StickyNote, Unlink, X } from "lucide-react";
import useItemEditCapability from "@/hooks/useItemEditCapability";
import { linkErrorMessage, unlinkMark } from "@/lib/onsitePhotoLinks";
import { linkKindLabel, linkStatusLabel } from "./OnsitePhotoHotspots";

const LABEL = "text-[10px] font-bold uppercase tracking-wide text-slate-400";

/**
 * The real pickup record behind a hotspot. It is read live by id — the same record
 * the room's Pickup / Missing list shows — and its details are saved through the
 * same server capability, so the permissions are exactly the ones staff already
 * have there. Unlinking removes only the hotspot from this photo; the pickup item
 * itself is never deleted.
 */
export default function OnsitePickupLinkDialog({
  link,
  overlay,
  rev,
  photoId,
  onClose,
  onChanged,
  onOpenCard,
  // Opens this hotspot's own spot notes and tasks, when it has a marked area.
  onOpenSpot,
}) {
  const queryClient = useQueryClient();
  const { canEdit } = useItemEditCapability();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: "", priority: "medium", notes: "" });
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pickupId = link?.kind === "pickup" ? link.id : "";

  const { data: item, isLoading, isError } = useQuery({
    queryKey: ["pickupItem", pickupId],
    queryFn: () => base44.entities.PickupItem.get(pickupId),
    enabled: !!pickupId,
    retry: false,
  });

  useEffect(() => {
    setEditing(false);
    setError("");
  }, [pickupId]);

  if (!link) return null;

  const startEdit = () => {
    setForm({
      title: item?.title || "",
      priority: item?.priority || "medium",
      notes: item?.notes || "",
    });
    setError("");
    setEditing(true);
  };

  const saveDetails = async () => {
    const title = form.title.trim();
    if (!title) {
      setError("Enter a title for this item.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { data } = await base44.functions.invoke("editPickupMissingItem", {
        action: "save_details",
        source: "pickup",
        item_id: item.id,
        patch: { title, priority: form.priority, notes: form.notes.trim() },
      });
      if (data?.result !== "updated") throw new Error(data?.error || "Save failed");
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["pickupItem", item.id] });
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      onChanged?.();
    } catch (err) {
      setError(linkErrorMessage(err, "Save failed — nothing was changed."));
    } finally {
      setSaving(false);
    }
  };

  const unlink = async () => {
    if (!window.confirm("Remove this hotspot from the photo? The pickup item stays in the list.")) return;
    setBusy(true);
    setError("");
    try {
      const saved = await unlinkMark({
        invoke: base44.functions.invoke,
        photoId,
        overlay,
        rev,
        index: link.index,
      });
      onChanged?.(saved);
      onClose?.();
    } catch (err) {
      setError(linkErrorMessage(err, "The hotspot was not removed. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/80 p-3" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-200 px-2 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {editing ? "Edit pickup item" : linkKindLabel(link.kind)}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {editing ? "Saves to this pickup item only" : "Linked to this photo"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : isError || !item ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <AlertTriangle className="w-3.5 h-3.5" /> This pickup item is no longer available.
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                It may have been deleted or moved. The photo's markup is left as it is.
              </p>
            </div>
          ) : editing ? (
            <div className="space-y-3">
              <div>
                <label className={LABEL} htmlFor="hotspot-title">What is needed</label>
                <Input
                  id="hotspot-title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="h-10 text-sm"
                  autoFocus
                />
              </div>
              <div>
                <label className={LABEL}>Priority</label>
                <Select
                  value={form.priority}
                  onValueChange={(value) => setForm({ ...form, priority: value })}
                >
                  <SelectTrigger className="h-10 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className={LABEL} htmlFor="hotspot-notes">Notes</label>
                <Textarea
                  id="hotspot-notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="min-h-[70px] text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-semibold leading-snug text-slate-900 break-words">{item.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {item.type || "pickup"}
                  </span>
                  <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                    {linkStatusLabel(item.stage || item.status)}
                  </span>
                  <span className="text-[11px] text-slate-500 truncate">
                    {item.project_name || "No job"}
                    {item.room_name ? ` · ${item.room_name}` : ""}
                  </span>
                </div>
              </div>

              {item.notes && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className={LABEL}>Notes</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-700">{item.notes}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {canEdit && (
                  <Button variant="outline" className="h-11 gap-1.5 text-xs" onClick={startEdit} disabled={busy}>
                    <Pencil className="w-3.5 h-3.5" /> Edit details
                  </Button>
                )}
                {onOpenSpot && (
                  <Button variant="outline" className="h-11 gap-1.5 text-xs" onClick={onOpenSpot} disabled={busy}>
                    <StickyNote className="w-3.5 h-3.5" /> Notes &amp; tasks
                  </Button>
                )}
                {item.production_item_id && (
                  <Button
                    variant="outline"
                    className="h-11 gap-1.5 text-xs"
                    onClick={() => onOpenCard?.(item.production_item_id)}
                    disabled={busy}
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open its card
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="h-11 gap-1.5 text-xs text-red-600 hover:text-red-700"
                  onClick={unlink}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlink className="w-3.5 h-3.5" />}
                  Unlink
                </Button>
              </div>
            </div>
          )}

          {error && (
            <p className="mt-3 flex items-start gap-1.5 text-[11px] font-semibold text-red-700" role="alert">
              <AlertTriangle className="mt-0.5 w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>

        {editing && item && (
          <div className="flex flex-shrink-0 items-center justify-end gap-2 border-t border-slate-200 px-3 py-2">
            <Button variant="outline" className="h-11" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              className="h-11 gap-1.5 bg-amber-600 hover:bg-amber-700"
              onClick={saveDetails}
              disabled={saving || !form.title.trim()}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Save
            </Button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}