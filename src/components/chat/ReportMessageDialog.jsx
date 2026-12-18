import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";

const REASONS = ["Harassment", "Inappropriate content", "Spam", "Other"];

/**
 * Reports one message to the shop's admins. The message text is copied onto the
 * report so it still reads correctly even if the message is later deleted.
 */
export default function ReportMessageDialog({ open, onOpenChange, message, room, currentUser }) {
  const [reason, setReason] = useState("Inappropriate content");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const close = (next) => {
    if (!next) {
      setReason("Inappropriate content");
      setDetails("");
    }
    onOpenChange(next);
  };

  const submit = async () => {
    setSaving(true);
    try {
      await base44.entities.ChatReport.create({
        room_id: room?.id,
        room_name: room?.name,
        message_id: message?.id,
        message_text: message?.message || "",
        message_author: message?.user_name,
        message_author_email: message?.user_email || null,
        reporter_name: currentUser?.full_name || currentUser?.email,
        reporter_email: currentUser?.email,
        reason,
        details: details.trim(),
        status: "open",
      });
      toast({ title: "Report sent", description: "An admin will review this message." });
      close(false);
    } catch (error) {
      toast({ title: "Could not send the report", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Report this message</DialogTitle>
          <DialogDescription>
            From {message?.user_name} in {room?.name}. Only admins see your report.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {message?.message && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 max-h-24 overflow-y-auto">
              {message.message}
            </div>
          )}

          <div>
            <Label className="text-xs">Why are you reporting it?</Label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {REASONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setReason(option)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-xs font-medium text-left transition-colors",
                    reason === option
                      ? "border-amber-500 bg-amber-50 text-amber-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label className="text-xs">Anything to add? (optional)</Label>
            <Textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="What happened?"
              rows={3}
              className="mt-1 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
            <Button onClick={submit} disabled={saving} className="bg-amber-600 hover:bg-amber-700">
              {saving ? "Sending…" : "Send report"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}