import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Check, Loader2, Sparkles, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ASSISTANT_PRESETS,
  DEFAULT_AVATAR,
  broadcastAssistant,
} from "@/lib/assistantAvatar";
import AssistantAvatar from "@/components/assistant/AssistantAvatar";

export default function AssistantCustomizeDialog({
  open,
  onOpenChange,
  avatarUrl,
  assistantName,
  onSaved,
}) {
  const [avatar, setAvatar] = useState(avatarUrl || DEFAULT_AVATAR);
  const [name, setName] = useState(assistantName || "");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setAvatar(avatarUrl || DEFAULT_AVATAR);
    setName(assistantName || "");
    setDescription("");
    setError("");
    setBusy("");
  }, [open, avatarUrl, assistantName]);

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Pick an image file.");
      return;
    }
    setBusy("upload");
    setError("");
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      setAvatar(file_url);
    } catch {
      setError("That image didn't upload. Try another one.");
    } finally {
      setBusy("");
    }
  };

  const handleGenerate = async () => {
    const text = description.trim();
    if (!text) {
      setError("Describe your character first.");
      return;
    }
    setBusy("generate");
    setError("");
    try {
      const { data } = await base44.functions.invoke("generateAssistantAvatar", {
        description: text,
      });
      if (data?.url) setAvatar(data.url);
      else setError("Couldn't make that character. Try again.");
    } catch {
      setError("Couldn't make that character. Try again.");
    } finally {
      setBusy("");
    }
  };

  const handleSave = async () => {
    setBusy("save");
    setError("");
    const profile = { ai_assistant_avatar: avatar || "", ai_assistant_name: name.trim() };
    try {
      await base44.auth.updateMe(profile);
      const broadcast = { avatar: profile.ai_assistant_avatar, name: profile.ai_assistant_name };
      broadcastAssistant(broadcast);
      onSaved?.(broadcast);
      onOpenChange(false);
    } catch {
      setError("Couldn't save your assistant. Try again.");
    } finally {
      setBusy("");
    }
  };

  const saving = busy === "save";

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Customize your assistant</DialogTitle>
          <DialogDescription>
            Pick a character, name it, or make one of your own. Only you see this.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <AssistantAvatar src={avatar} size={56} ring />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">
                {name.trim() || "Craft Pro Assistant"}
              </p>
              <p className="text-xs text-slate-500">Your AI Assistant</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="assistant-name">Assistant name</Label>
            <Input
              id="assistant-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Craft Pro Assistant"
              maxLength={40}
            />
          </div>

          <div className="space-y-2">
            <Label>Pick a character</Label>
            <div className="grid grid-cols-3 gap-2">
              {ASSISTANT_PRESETS.map((preset) => {
                const selected = avatar === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAvatar(preset.url)}
                    aria-pressed={selected}
                    className={cn(
                      "relative flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors",
                      selected
                        ? "border-amber-400 bg-amber-50"
                        : "border-slate-200 bg-white hover:border-amber-200 hover:bg-amber-50/50"
                    )}
                  >
                    <AssistantAvatar src={preset.url} size={48} />
                    <span className="text-center text-[11px] font-medium leading-tight text-slate-600">
                      {preset.label}
                    </span>
                    {selected && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-600 text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <Label>Or make your own</Label>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFile}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
                disabled={Boolean(busy)}
                className="gap-1.5"
              >
                {busy === "upload" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload image
              </Button>
            </div>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="Describe a character, e.g. a friendly bear carpenter in a tool belt"
              className="resize-none text-sm"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleGenerate}
              disabled={Boolean(busy) || !description.trim()}
              className="w-full gap-1.5 bg-amber-600 text-white hover:bg-amber-700"
            >
              {busy === "generate" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {busy === "generate" ? "Making your character…" : "Generate Character"}
            </Button>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={Boolean(busy)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={Boolean(busy)}
              className="gap-1.5 bg-amber-600 text-white hover:bg-amber-700"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}