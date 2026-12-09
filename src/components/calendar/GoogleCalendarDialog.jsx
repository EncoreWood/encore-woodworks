import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CalendarDays, Loader2 } from "lucide-react";

const MESSAGES = {
  disabled: {
    tone: "amber",
    text: "The Google overlay is limited to the pilot account. Sign in with the individual Encore account that was approved for the pilot to use it.",
  },
  mismatch: {
    tone: "amber",
    text: "The Google account you connected doesn't match your Encore email. Disconnect, then reconnect with the Google account that uses the same email as your Encore login.",
  },
  unverified: {
    tone: "amber",
    text: "Google couldn't confirm a verified email for that account, so nothing is read. Reconnect with a verified Google account that matches your Encore email.",
  },
  revoked: {
    tone: "amber",
    text: "Google access was revoked or expired. Reconnect to restore the overlay.",
  },
  unavailable: {
    tone: "slate",
    text: "Couldn't reach the Google Calendar status check just now. The Encore calendar keeps working. Retry the status check in a moment.",
  },
  invalid_range: {
    tone: "slate",
    text: "That date range can't be read. Go back to a normal calendar view and try again.",
  },
};

function Notice({ message }) {
  const tone = message.tone === "amber" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-200 bg-slate-50 text-slate-700";
  return <p className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${tone}`}>{message.text}</p>;
}

// Connect / manage / disconnect the read-only Google overlay. Consent happens
// only when the person taps Connect; nothing is read before that.
export default function GoogleCalendarDialog({ open, onOpenChange, overlay }) {
  const { status, enabled, toggleEnabled, loading, connect, disconnect, refresh, retryStatus } = overlay;
  const connected = status === "connected";
  const notice = MESSAGES[status];
  // Consent is offered only for a state that says the grant is missing or stale.
  // Anything else (unknown, disabled, unavailable) gets a status retry, never OAuth.
  const needsConsent = status === "not_connected" || status === "revoked" || status === "mismatch" || status === "unverified";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <CalendarDays className="h-4 w-4 text-sky-600" />
            Google Calendar
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-600">
            A read-only overlay of your own Google Calendar on the Encore calendar. Google events are marked with a blue dot
            and can't be edited, dragged or completed from here.
          </p>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Pilot</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Your Google account must use the same email as your Encore login. Anything shown is visible to whoever is
              signed into this same Encore account, so don't link a shared team or shop login during this pilot.
            </p>
          </div>

          {notice && <Notice message={notice} />}

          {status === "unknown" && (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking connection...
            </p>
          )}

          {needsConsent && (
            <Button className="w-full bg-sky-600 hover:bg-sky-700" onClick={connect}>
              {status === "not_connected" ? "Connect Google Calendar" : "Reconnect Google Calendar"}
            </Button>
          )}

          {status === "unavailable" && (
            <Button variant="outline" className="w-full" onClick={retryStatus}>
              Retry status
            </Button>
          )}

          {connected && (
            <>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-3">
                <div className="min-w-0">
                  <Label htmlFor="show-google-events" className="text-sm font-semibold text-slate-900">
                    Show my Google events
                  </Label>
                  <p className="text-[11px] text-slate-500">
                    {loading ? "Loading this view..." : "Adds your Google events to the normal calendar views."}
                  </p>
                </div>
                <Switch
                  id="show-google-events"
                  checked={enabled}
                  onCheckedChange={toggleEnabled}
                  className="data-[state=checked]:bg-sky-600"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
                  {loading ? "Refreshing..." : "Refresh"}
                </Button>
                <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={disconnect}>
                  Disconnect
                </Button>
              </div>
            </>
          )}

          {status === "signed_out" && (
            <p className="text-xs text-slate-500">Sign in to connect your Google Calendar.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}