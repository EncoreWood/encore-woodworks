import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Link2,
  Loader2,
  PackagePlus,
  Tag,
  X,
} from "lucide-react";
import OnsitePickupCreateForm from "./OnsitePickupCreateForm";
import ProductionCardPicker from "./ProductionCardPicker";
import { markTargets, spotIndexForKey, spotKeyForMark, spotMark } from "@/lib/onsitePhotoLinks";
import { attachTarget, saveSpot } from "@/lib/roomFileTags";

const KIND_LABEL = { pickup: "Pickup card", production: "Production card" };

const EMPTY_FORM = {
  title: "",
  type: "missing",
  priority: "medium",
  wood_type: "",
  finish: "",
  notes: "",
  files: [],
};

const message = (error, fallback) => error?.response?.data?.error || error?.message || fallback;

/**
 * One tag on a production image, as a container.
 *
 * A tag is a single saved box on the picture, and everything hanging on it —
 * pickup cards and linked production cards — belongs to that one tag. Opening it
 * again shows what is already there and lets more be added without ever making a
 * second tag. Nothing is written when the panel opens or closes; the box is saved
 * the first time something is actually put on it.
 */
export default function ProductionImageTagDialog({
  open,
  onClose,
  roomFile,
  points = null,
  spotKey: existingSpotKey = "",
  overlay = [],
  links = [],
  projectId = "",
  projectName = "",
  roomName = "",
  onSaved,
}) {
  const [step, setStep] = useState("choose");
  const [form, setForm] = useState(EMPTY_FORM);
  const [working, setWorking] = useState({ overlay, rev: 0 });
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [added, setAdded] = useState("");

  useEffect(() => {
    if (!open) return;
    setWorking({ overlay, rev: Number(roomFile?.overlay_rev) || 0 });
    setStep("choose");
    setBusy(false);
    setBusyId("");
    setError("");
    setAdded("");
    setForm(EMPTY_FORM);
    // Only on open: a later render must never wipe a draft or a fresh write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, roomFile?.id, existingSpotKey]);

  if (!open) return null;

  const spotKey = existingSpotKey || spotKeyForMark(spotMark({ points })) || "";
  const savedSpot = !!spotKey && spotIndexForKey(working.overlay, spotKey) >= 0;
  const mark = savedSpot ? working.overlay[spotIndexForKey(working.overlay, spotKey)] : null;
  const attached = markTargets(mark).map((target) => {
    const live = links.find((link) => link.kind === target.kind && link.id === target.id);
    return {
      ...target,
      exists: !!live?.exists,
      title: live?.title || "",
      status: live?.status || "",
      wood: live?.wood || "",
      finish: live?.finish || "",
    };
  });

  const apply = (saved) => {
    setWorking(saved);
    onSaved?.();
  };

  // The box has to be on the image before anything can hang on it. A brand-new
  // mark is saved once here, and its fresh overlay is what the attach writes from.
  const ensureSaved = async () => {
    if (savedSpot) return working;
    const saved = await saveSpot(
      { id: roomFile?.id, overlay: working.overlay, overlay_rev: working.rev },
      points
    );
    apply(saved);
    return saved;
  };

  const createPickup = async () => {
    if (busy) return;
    if (!form.title.trim()) {
      setError("Say what needs to be picked up first.");
      return;
    }
    setBusy(true);
    setError("");
    setAdded("");
    try {
      const current = await ensureSaved();
      const created = await base44.entities.PickupItem.create({
        project_id: roomFile?.project_id || projectId,
        project_name: projectName || roomFile?.project_name || "",
        room_name: roomName,
        title: form.title.trim(),
        type: form.type,
        priority: form.priority,
        ...(form.wood_type?.trim() ? { wood_type: form.wood_type.trim() } : {}),
        ...(form.finish?.trim() ? { finish: form.finish.trim() } : {}),
        notes: form.notes || "",
        ...(form.files?.length ? { files: form.files } : {}),
        stage: "open",
        status: "open",
        source: "project",
      });
      const saved = await attachTarget(
        { id: roomFile?.id, overlay: current.overlay, overlay_rev: current.rev },
        spotKey,
        { kind: "pickup", id: created.id }
      );
      apply(saved);
      setForm(EMPTY_FORM);
      setStep("choose");
      setAdded("Pickup card attached to this tag.");
    } catch (err) {
      setError(message(err, "The pickup card did not save. Nothing else was written."));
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
      const current = await ensureSaved();
      const saved = await attachTarget(
        { id: roomFile?.id, overlay: current.overlay, overlay_rev: current.rev },
        spotKey,
        { kind: "production", id: card.id }
      );
      apply(saved);
      setStep("choose");
      setAdded("Production card linked to this tag.");
    } catch (err) {
      setError(message(err, "That card could not be linked. Nothing was changed."));
    } finally {
      setBusyId("");
    }
  };

  const dismiss = () => {
    if (busy || busyId) return;
    onClose?.();
  };

  return createPortal(
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/80 p-3" onClick={dismiss}>
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-200 px-2 py-2">
          {step !== "choose" && (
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
                  : "Link a production card"}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {roomFile?.label || roomFile?.file_name || "Production image"} ·{" "}
              {projectName || roomFile?.project_name || "This job"} / {roomName || "this room"}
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
            </div>
          )}

          {step === "create" && (
            <OnsitePickupCreateForm
              form={form}
              onChange={setForm}
              projectId={roomFile?.project_id || projectId}
              projectName={projectName || roomFile?.project_name || ""}
              roomName={roomName}
              disabled={busy}
            />
          )}

          {step === "production" && (
            <div className="flex h-[46vh] min-h-[220px] flex-col">
              <ProductionCardPicker
                projectId={roomFile?.project_id || projectId}
                roomName={roomName}
                onPick={pickCard}
                busyId={busyId}
                disabled={busy}
              />
            </div>
          )}

          {added && (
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
            <Button
              className="h-11 gap-1.5 bg-amber-600 hover:bg-amber-700"
              onClick={createPickup}
              disabled={busy || !form.title.trim()}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Create pickup card
            </Button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}