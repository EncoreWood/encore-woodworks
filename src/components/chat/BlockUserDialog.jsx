import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";

/**
 * Confirms a block. Blocking only hides the person's messages in the blocker's
 * own chat: nothing is deleted and nobody else's view changes.
 */
export default function BlockUserDialog({ open, onOpenChange, name, onBlock }) {
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const confirm = async () => {
    setSaving(true);
    try {
      await onBlock();
      toast({ title: `${name} is blocked`, description: "Their messages are hidden from your chat." });
      onOpenChange(false);
    } catch (error) {
      toast({ title: "Could not block", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Block {name}?</DialogTitle>
          <DialogDescription>
            Their messages will be hidden from your chat. Nothing is deleted, and you can unblock them at any time.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={confirm} disabled={saving} className="bg-red-600 hover:bg-red-700">
            {saving ? "Blocking…" : "Block"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}