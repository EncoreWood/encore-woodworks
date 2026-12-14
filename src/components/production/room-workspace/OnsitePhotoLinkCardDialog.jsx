import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Link2,
  ListTodo,
  Loader2,
  PackagePlus,
  StickyNote,
  X,
} from "lucide-react";
import OnsitePickupCreateForm from "./OnsitePickupCreateForm";
import OnsiteProductionCardPicker from "./OnsiteProductionCardPicker";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import useOnsiteLinkDraft from "@/components/production/room-workspace/useOnsiteLinkDraft";
import {
  createPickupForMark,
  linkErrorMessage,
  linkProductionCard,
  retryPickupLink,
  saveSpotMark,
  spotKeyForMark,
  spotMark,
} from "@/lib/onsitePhotoLinks";

/**
 * What a marked area on an onsite photo becomes: a new pickup item, or a link to
 * a production card that already exists in this job and room.
 *
 * Nothing is written when this opens, when a tool is picked, or when it is closed.
 * Creating a pickup item and linking it to the area are two ordered writes: if the
 * link fails, the created item's id is kept on screen and "Retry link" repeats
 * only the link, so a retry can never make a second item.
 */
export default function OnsitePhotoLinkCardDialog({
  open,
  onClose,
  photoId,
  points,
  overlay,
  rev,
  projectName,
  roomName,
  photoName,
  onLinked,
  onOverlaySaved,
}) {
  const { step, setStep, form, setForm, created, setCreated, clearDraft } = useOnsiteLinkDraft(photoId, points);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  // The marked spot the notes and tasks belong to, once it exists on the photo.
  const [spot, setSpot] = useState(null);
  const [spotBusy, setSpotBusy] = useState(false);

  // Never reset typed details or a created pickup id after a failed link.
  useEffect(() => {
    if (!open) return;
    setBusy(false);
    setBusyId("");
    setError("");
    setSpot(null);
  }, [open, photoId, points]);

  useEffect(() => {
    if (!open) return undefined;
    const keepDraft = (event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    window.addEventListener("keydown", keepDraft, true);
    return () => window.removeEventListener("keydown", keepDraft, true);
  }, [open]);

  if (!open || !points) return null;

  const dismiss = () => { if (!busy && !busyId && !spotBusy) onClose?.(); };
  const finish = (saved) => {
    clearDraft();
    onLinked?.(saved);
    onClose?.();
  };

  // Notes and tasks belong to a spot, so the spot has to exist first. A spot that
  // is already on the photo is used as it is; a brand-new mark is saved once here,
  // and the markup editor is told about it so a later save cannot drop it.
  const openSpotNotes = async () => {
    if (spotBusy) return;
    setError("");
    const mark = spotMark({ points });
    const key = spotKeyForMark(mark);
    if (!key) {
      setError("Mark an area on the photo first.");
      return;
    }
    setSpotBusy(true);
    try {
      const already = (Array.isArray(overlay) ? overlay : []).some((m) => spotKeyForMark(m) === key);
      if (!already) {
        const saved = await saveSpotMark({
          invoke: base44.functions.invoke,
          photoId,
          overlay,
          rev,
          points,
        });
        onOverlaySaved?.(saved);
      }
      setSpot({ key });
      setStep("spot");
    } catch (err) {
      setError(linkErrorMessage(err, "The marked spot did not save. Nothing else was written."));
    } finally {
      setSpotBusy(false);
    }
  };

  const createPickup = async () => {
    if (busy || created) return;
    if (!form.title.trim()) {
      setError("Say what needs to be picked up first.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await createPickupForMark({
      invoke: base44.functions.invoke,
      photoId,
      overlay,
      rev,
      points,
      form,
    });
    setBusy(false);
    // The form is never cleared on a failure: the same typed details stay put.
    if (result.error) {
      setError(result.error);
      if (result.pickup) setCreated(result.pickup);
      return;
    }
    finish(result);
  };

  const retryLink = async () => {
    if (busy || !created) return;
    setBusy(true);
    setError("");
    try {
      const saved = await retryPickupLink({
        invoke: base44.functions.invoke,
        photoId,
        overlay,
        rev,
        points,
        pickupId: created.id,
      });
      finish(saved);
    } catch (err) {
      setError(linkErrorMessage(err, "The link did not save. Nothing was lost — retry again."));
    } finally {
      setBusy(false);
    }
  };

  const pickCard = async (card) => {
    if (busy || busyId) return;
    setBusyId(card.id);
    setError("");
    try {
      const saved = await linkProductionCard({
        invoke: base44.functions.invoke,
        photoId,
        overlay,
        rev,
        points,
        cardId: card.id,
      });
      finish(saved);
    } catch (err) {
      setError(linkErrorMessage(err, "That card could not be linked. Nothing was changed."));
    } finally {
      setBusyId("");
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/80 p-3" onClick={dismiss}>
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-200 px-2 py-2">
          {step !== "choose" && !created && (
            <button
              type="button"
              onClick={() => { setStep("choose"); setError(""); }}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {step === "choose" ? "Marked area" : step === "create" ? "Create pickup card" : "Link a production card"}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {photoName || "Onsite photo"} · {projectName || "This job"} / {roomName || "this room"}
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {step === "choose" && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setStep("create")}
                className="flex w-full min-h-[68px] items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-left hover:border-amber-300 hover:bg-amber-50"
              >
                <PackagePlus className="w-5 h-5 flex-shrink-0 text-amber-600" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Create Pickup Card</p>
                  <p className="text-[11px] text-slate-500">
                    A real pickup item for this job and room, shown in the Pickup / Missing list.
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setStep("production")}
                className="flex w-full min-h-[68px] items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-left hover:border-blue-300 hover:bg-blue-50"
              >
                <Link2 className="w-5 h-5 flex-shrink-0 text-blue-600" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Link Production Card</p>
                  <p className="text-[11px] text-slate-500">
                    Point this area at a card that already exists. The card is not moved or changed.
                  </p>
                </div>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={openSpotNotes}
                  disabled={spotBusy}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-800 hover:border-amber-300 hover:bg-amber-50 disabled:opacity-50"
                >
                  {spotBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <StickyNote className="w-4 h-4 text-amber-600" />
                  )}
                  Add Note
                </button>
                <button
                  type="button"
                  onClick={openSpotNotes}
                  disabled={spotBusy}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-800 hover:border-blue-300 hover:bg-blue-50 disabled:opacity-50"
                >
                  {spotBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ListTodo className="w-4 h-4 text-blue-600" />
                  )}
                  Add Task
                </button>
              </div>
              <p className="px-1 text-[10px] text-slate-400">
                Notes and tasks stay with this marked spot only, separate from the photo&apos;s own.
              </p>
            </div>
          )}

          {step === "create" && (
            <OnsitePickupCreateForm
              form={form}
              onChange={setForm}
              projectName={projectName}
              roomName={roomName}
              disabled={busy || !!created}
            />
          )}

          {step === "production" && (
            <div className="flex h-[46vh] min-h-[220px] flex-col">
              <OnsiteProductionCardPicker
                photoId={photoId}
                onPick={pickCard}
                busyId={busyId}
                disabled={busy}
              />
            </div>
          )}

          {step === "spot" && spot && (
            <div className="flex h-[52vh] min-h-[260px] flex-col overflow-hidden rounded-lg border border-slate-200">
              <OnsitePhotoNotesTasksPanel
                image={{ id: photoId, file_name: photoName }}
                spotKey={spot.key}
              />
            </div>
          )}

          {created && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <p className="flex items-center gap-1 text-xs font-semibold text-amber-900">
                <Check className="w-3.5 h-3.5" /> Pickup card created
              </p>
              <p className="mt-0.5 break-words text-[11px] text-amber-800">
                {created.title} · saved as {created.id}
              </p>
              <p className="mt-1 text-[11px] text-amber-800">
                It is in the room's Pickup / Missing list now. Only the photo link is left — retrying
                will not create another card.
              </p>
            </div>
          )}

          {error && (
            <p className="mt-3 flex items-start gap-1.5 text-[11px] font-semibold text-red-700" role="alert">
              <AlertTriangle className="mt-0.5 w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>

        {step === "create" && (
          <div className="flex flex-shrink-0 items-center justify-end gap-2 border-t border-slate-200 px-3 py-2">
            <Button variant="outline" className="h-11" onClick={dismiss} disabled={busy}>
              Cancel
            </Button>
            {created ? (
              <Button
                className="h-11 gap-1.5 bg-amber-600 hover:bg-amber-700"
                onClick={retryLink}
                disabled={busy}
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                Retry link
              </Button>
            ) : (
              <Button
                className="h-11 gap-1.5 bg-amber-600 hover:bg-amber-700"
                onClick={createPickup}
                disabled={busy || !form.title.trim()}
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Create pickup card
              </Button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}