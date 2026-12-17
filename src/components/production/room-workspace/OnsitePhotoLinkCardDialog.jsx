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
  Tag,
  X,
} from "lucide-react";
import OnsitePickupCreateForm from "./OnsitePickupCreateForm";
import OnsiteProductionCardPicker from "./OnsiteProductionCardPicker";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import useOnsiteLinkDraft from "@/components/production/room-workspace/useOnsiteLinkDraft";
import {
  addSpotTarget,
  createPickupForMark,
  linkErrorMessage,
  linkProductionCard,
  markTargets,
  retryPickupLink,
  saveSpotMark,
  spotIndexForKey,
  spotKeyForMark,
  spotMark,
} from "@/lib/onsitePhotoLinks";

const KIND_LABEL = { pickup: "Pickup card", production: "Production card" };

/**
 * One tag on an onsite photo, as a container.
 *
 * A tag is a single saved mark, and everything hanging on it — pickup cards,
 * linked production cards, its notes and its tasks — belongs to that one tag. This
 * panel opens the moment the tag is placed and again whenever it is tapped, shows
 * everything already attached, and lets more of anything be added without ever
 * making a second tag.
 *
 * Nothing is written when it opens, when a tool is picked, or when it is closed.
 * Creating a pickup item and attaching it are two ordered writes: if the attach
 * fails, the created item's id is kept on screen and "Retry" repeats only the
 * attach, so a retry can never make a second item.
 */
export default function OnsitePhotoLinkCardDialog({
  open,
  onClose,
  photoId,
  points = null,
  // An existing tag on the photo, opened to see or add to it.
  spotKey: existingSpotKey = "",
  overlay = [],
  rev = 0,
  links = [],
  projectId = "",
  projectName = "",
  roomName = "",
  photoName = "",
  // Open straight on one action ("pickup" | "production") from a tag's Add row.
  initialAction = "",
  onOverlaySaved,
}) {
  const { step, setStep, form, setForm, created, setCreated, clearDraft } = useOnsiteLinkDraft(
    photoId,
    existingSpotKey || points
  );
  // The photo's markup as this panel knows it: the editor's own copy at first,
  // then whatever the last write actually stored.
  const [working, setWorking] = useState({ overlay, rev, links });
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [spotBusy, setSpotBusy] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState("");

  useEffect(() => {
    if (!open) return;
    setWorking({ overlay, rev, links });
    setBusy(false);
    setBusyId("");
    setError("");
    setAdded("");
    setStep(initialAction === "pickup" ? "create" : initialAction === "production" ? "production" : "choose");
    // Only on open: a later render must never wipe a draft or a fresh write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, photoId, existingSpotKey, initialAction]);

  useEffect(() => {
    if (!open) return undefined;
    const keepDraft = (event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    window.addEventListener("keydown", keepDraft, true);
    return () => window.removeEventListener("keydown", keepDraft, true);
  }, [open]);

  if (!open) return null;

  const spotKey = existingSpotKey || spotKeyForMark(spotMark({ points })) || "";
  // Whether this tag is already saved on the photo: an existing tag takes new
  // records onto itself, a new one becomes the tag they hang on.
  const savedSpot = !!spotKey && spotIndexForKey(working.overlay, spotKey) >= 0;
  const mark = savedSpot
    ? working.overlay[spotIndexForKey(working.overlay, spotKey)]
    : null;
  const attached = markTargets(mark).map((target) => {
    const live = (working.links || []).find(
      (link) => link.kind === target.kind && link.id === target.id
    );
    return {
      ...target,
      exists: !!live?.exists,
      title: live?.title || "",
      status: live?.status || "",
    };
  });

  const apply = (saved) => {
    const next = {
      overlay: Array.isArray(saved?.overlay) ? saved.overlay : working.overlay,
      rev: Number.isFinite(saved?.rev) ? saved.rev : working.rev,
      links: Array.isArray(saved?.links) ? saved.links : working.links,
    };
    setWorking(next);
    onOverlaySaved?.(next);
  };

  const dismiss = () => {
    if (busy || busyId || spotBusy) return;
    onClose?.();
  };

  // Notes and tasks hang on the tag itself, so the tag has to be on the photo
  // before they can be written. A brand-new mark is saved once here.
  const openNotes = async () => {
    if (spotBusy) return;
    setError("");
    if (!spotKey) {
      setError("Mark an area on the photo first.");
      return;
    }
    setSpotBusy(true);
    try {
      if (!savedSpot) {
        const saved = await saveSpotMark({
          invoke: base44.functions.invoke,
          photoId,
          overlay: working.overlay,
          rev: working.rev,
          points,
        });
        apply(saved);
      }
      setStep("spot");
    } catch (err) {
      setError(linkErrorMessage(err, "The tag did not save. Nothing else was written."));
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
    setAdded("");
    const result = await createPickupForMark({
      invoke: base44.functions.invoke,
      photoId,
      overlay: working.overlay,
      rev: working.rev,
      points,
      spotKey: savedSpot ? spotKey : "",
      form,
    });
    setBusy(false);
    // The form is never cleared on a failure: the same typed details stay put.
    if (result.error) {
      setError(result.error);
      if (result.pickup) setCreated(result.pickup);
      return;
    }
    apply(result);
    clearDraft();
    setStep("choose");
    setAdded("Pickup card attached to this tag.");
  };

  const retryLink = async () => {
    if (busy || !created) return;
    setBusy(true);
    setError("");
    try {
      const saved = savedSpot
        ? await addSpotTarget({
            invoke: base44.functions.invoke,
            photoId,
            overlay: working.overlay,
            rev: working.rev,
            spotKey,
            target: { kind: "pickup", id: created.id },
          })
        : await retryPickupLink({
            invoke: base44.functions.invoke,
            photoId,
            overlay: working.overlay,
            points,
            pickupId: created.id,
          });
      apply(saved);
      clearDraft();
      setStep("choose");
      setAdded("Pickup card attached to this tag.");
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
    setAdded("");
    try {
      const saved = await linkProductionCard({
        invoke: base44.functions.invoke,
        photoId,
        overlay: working.overlay,
        rev: working.rev,
        points,
        spotKey: savedSpot ? spotKey : "",
        cardId: card.id,
      });
      apply(saved);
      setStep("choose");
      setAdded("Production card linked to this tag.");
    } catch (err) {
      setError(linkErrorMessage(err, "That card could not be linked. Nothing was changed."));
    } finally {
      setBusyId("");
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/80 p-3" onClick={dismiss}>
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
            <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900">
              <Tag className="w-3.5 h-3.5 flex-shrink-0 text-amber-600" />
              {step === "choose"
                ? "Tag"
                : step === "create"
                  ? "Create pickup card"
                  : step === "production"
                    ? "Link a production card"
                    : "Notes & tasks on this tag"}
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
            <div className="space-y-3">
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  On this tag
                </p>
                {attached.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 px-3 py-3 text-[11px] text-slate-500">
                    Nothing attached yet. Everything you add below stays on this one tag.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200">
                    {attached.map((item) => (
                      <li
                        key={`${item.kind}-${item.id}`}
                        className="flex min-h-[44px] items-center gap-2 px-2.5 py-1.5"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-slate-900">
                            {item.exists ? item.title || "Untitled" : "No longer available"}
                          </span>
                          <span className="block truncate text-[10px] text-slate-500">
                            {KIND_LABEL[item.kind] || item.kind}
                            {item.exists && item.status ? ` · ${item.status}` : ""}
                          </span>
                          {item.exists && (item.wood || item.finish) && (
                            <span className="block truncate text-[10px] text-slate-400">
                              {[item.wood, item.finish].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="button"
                onClick={() => { setStep("create"); setError(""); setAdded(""); }}
                className="flex w-full min-h-[64px] items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-left hover:border-amber-300 hover:bg-amber-50"
              >
                <PackagePlus className="w-5 h-5 flex-shrink-0 text-amber-600" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">Create Pickup Card</span>
                  <span className="block text-[11px] text-slate-500">
                    A real pickup item for this job and room, shown in the Pickup / Missing list.
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setStep("production"); setError(""); setAdded(""); }}
                className="flex w-full min-h-[64px] items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-left hover:border-blue-300 hover:bg-blue-50"
              >
                <Link2 className="w-5 h-5 flex-shrink-0 text-blue-600" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">Link Production Card</span>
                  <span className="block text-[11px] text-slate-500">
                    Point this tag at a card that already exists. The card is not moved or changed.
                  </span>
                </span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={openNotes}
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
                  onClick={openNotes}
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
                Notes and tasks stay with this tag only, separate from the photo&apos;s own.
              </p>
            </div>
          )}

          {step === "create" && (
            <OnsitePickupCreateForm
              form={form}
              onChange={setForm}
              projectId={projectId}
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

          {step === "spot" && spotKey && (
            <div className="flex h-[52vh] min-h-[260px] flex-col overflow-hidden rounded-lg border border-slate-200">
              <OnsitePhotoNotesTasksPanel
                image={{ id: photoId, file_name: photoName }}
                spotKey={spotKey}
              />
            </div>
          )}

          {created && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <p className="flex items-center gap-1 text-xs font-semibold text-amber-900">
                <Check className="w-3.5 h-3.5" /> Pickup card created
              </p>
              <p className="mt-0.5 break-words text-[11px] text-amber-800">{created.title}</p>
              <p className="mt-1 text-[11px] text-amber-800">
                It is in the room&apos;s Pickup / Missing list now. Only the tag link is left —
                retrying will not create another card.
              </p>
            </div>
          )}

          {added && !created && (
            <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
              <Check className="w-3.5 h-3.5 flex-shrink-0" /> {added}
            </p>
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
                Retry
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