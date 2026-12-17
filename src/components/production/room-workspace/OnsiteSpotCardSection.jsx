import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, ExternalLink, Loader2, Pencil, Unlink } from "lucide-react";
import MissingItemStatusSelect from "@/components/missing/MissingItemStatusSelect";
import SendPickupToProductionButton from "@/components/pickup/SendPickupToProductionButton";
import useItemEditCapability from "@/hooks/useItemEditCapability";
import { linkErrorMessage, removeSpotTarget, spotKeyForMark } from "@/lib/onsitePhotoLinks";
import { adaptPickupItem } from "@/lib/pickupMissingModel";
import { sendPickupToProduction, takePickupOutOfProduction } from "@/lib/sendPickupToProduction";

const LABEL = "text-[10px] font-bold uppercase tracking-wide text-slate-400";

/**
 * The pickup item behind a pin on the photo, shown at the top of the side pane so
 * the card, its attachments and that spot's notes are read in one place — never in
 * a popup. The record is read live by id, the same one the room's Pickup / Missing
 * list shows, and saved through the same server capability, so the permissions are
 * exactly the ones staff already have there. Unlinking removes only the pin from
 * this photo; the pickup item itself is never deleted.
 */
export default function OnsiteSpotCardSection({
  link,
  overlay = [],
  rev = 0,
  photoId,
  onChanged,
  onOpenCard,
  onUnlinked,
}) {
  const queryClient = useQueryClient();
  const { canEdit } = useItemEditCapability();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: "", priority: "medium", notes: "" });
  const [saving, setSaving] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [sending, setSending] = useState(false);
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

  // A status change goes through the same server capability as the Pickup list,
  // so it writes this record's own stage + status pair and nothing else.
  const saveStatus = async (status) => {
    setSavingStatus(true);
    setError("");
    try {
      const { data } = await base44.functions.invoke("editPickupMissingItem", {
        action: "set_status",
        source: "pickup",
        item_id: item.id,
        status,
      });
      if (data?.result !== "updated") throw new Error(data?.error || "Status was not changed");
      queryClient.invalidateQueries({ queryKey: ["pickupItem", item.id] });
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      onChanged?.();
    } catch (err) {
      setError(linkErrorMessage(err, "The status was not changed. Try again."));
    } finally {
      setSavingStatus(false);
    }
  };

  // Sends the item into the shop as a real production card (Cut), linked back on
  // the pickup record — the same card the Pickup list creates.
  const send = async (stage) => {
    setSending(true);
    setError("");
    try {
      await sendPickupToProduction(item, stage);
      queryClient.invalidateQueries({ queryKey: ["pickupItem", item.id] });
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      onChanged?.();
    } catch (err) {
      setError(linkErrorMessage(err, "The item was not sent to production. Try again."));
    } finally {
      setSending(false);
    }
  };

  // The way back out: the card this item created is removed and the item is left
  // staged, ready to be sent again to a different stage.
  const takeOut = async () => {
    if (
      !window.confirm(
        "Take this item out of production? The card created for it is removed and the item goes back to not sent."
      )
    )
      return;
    setSending(true);
    setError("");
    try {
      await takePickupOutOfProduction(item);
      queryClient.invalidateQueries({ queryKey: ["pickupItem", item.id] });
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      onChanged?.();
    } catch (err) {
      setError(linkErrorMessage(err, "The item was not taken out of production. Try again."));
    } finally {
      setSending(false);
    }
  };

  // Only this item comes off the tag: the tag keeps everything else attached to
  // it, and the pickup item itself stays in the list.
  const unlink = async () => {
    if (!window.confirm("Take this item off the tag? The pickup item stays in the list.")) return;
    const spotKey = spotKeyForMark(overlay[link.index]);
    if (!spotKey) return;
    setBusy(true);
    setError("");
    try {
      await removeSpotTarget({
        invoke: base44.functions.invoke,
        photoId,
        overlay,
        rev,
        spotKey,
        target: { kind: link.kind, id: link.id },
      });
      onUnlinked?.();
      onChanged?.();
    } catch (err) {
      setError(linkErrorMessage(err, "It was not taken off the tag. Try again."));
    } finally {
      setBusy(false);
    }
  };

  // Already sent, or closed out: no second card is ever offered.
  const resolved = (item?.stage || item?.status) === "resolved";
  const sent = !!item?.production_item_id;

  return (
    <section className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      {isLoading ? (
        <div className="flex items-center justify-center py-3 text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
        </div>
      ) : isError || !item ? (
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <AlertTriangle className="w-3.5 h-3.5" /> This pickup item is no longer available.
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            It may have been deleted or moved. The photo&apos;s markup is left as it is.
          </p>
        </div>
      ) : editing ? (
        <div className="space-y-2">
          <div>
            <label className={LABEL} htmlFor="spot-card-title">What is needed</label>
            <Input
              id="spot-card-title"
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
            <label className={LABEL} htmlFor="spot-card-notes">Notes</label>
            <Textarea
              id="spot-card-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="min-h-[70px] text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              className="h-10 gap-1.5 text-xs"
              onClick={saveDetails}
              disabled={saving}
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Save
            </Button>
            <Button
              variant="outline"
              className="h-10 text-xs"
              onClick={() => { setEditing(false); setError(""); }}
              disabled={saving}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div>
            <p className="text-sm font-semibold leading-snug text-slate-900 break-words">{item.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {item.type || "pickup"}
              </span>
              <MissingItemStatusSelect
                item={adaptPickupItem(item)}
                canEdit={canEdit}
                busy={savingStatus || busy || sending}
                onSelect={saveStatus}
              />
              <span className="min-w-0 truncate text-[11px] text-slate-500">
                {item.project_name || "No job"}
                {item.room_name ? ` · ${item.room_name}` : ""}
              </span>
            </div>
          </div>

          {item.notes && (
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
              <p className={LABEL}>Notes</p>
              <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-700">{item.notes}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button variant="outline" className="h-10 gap-1.5 text-xs" onClick={startEdit} disabled={busy}>
                <Pencil className="w-3.5 h-3.5" /> Edit details
              </Button>
            )}
            {canEdit && !resolved && (
              <SendPickupToProductionButton
                busy={sending || busy}
                hasCard={sent}
                linkedStage={item.production_stage || ""}
                label="Send to production"
                className="h-10 gap-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white border-amber-600"
                onSend={send}
                onTakeOut={takeOut}
              />
            )}
            {item.production_item_id && (
              <Button
                variant="outline"
                className="h-10 gap-1.5 text-xs"
                onClick={() => onOpenCard?.(item.production_item_id)}
                disabled={busy}
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open its card
              </Button>
            )}
            <Button
              variant="outline"
              className="h-10 gap-1.5 text-xs text-red-600 hover:text-red-700"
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
        <p className="mt-2 flex items-start gap-1.5 text-[11px] font-semibold text-red-700" role="alert">
          <AlertTriangle className="mt-0.5 w-3.5 h-3.5 flex-shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </section>
  );
}