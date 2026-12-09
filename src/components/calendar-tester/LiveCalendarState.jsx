import { AlertTriangle, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

// Loading / failure / not-signed-in states for Current Encore. Sample data is
// never shown here: the viewer has to switch modes on purpose.
export default function LiveCalendarState({ status, message, onRetry }) {
  const loading = status === "loading";
  const needsAuth = status === "auth";

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-white px-6 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : needsAuth ? (
          <Lock className="h-5 w-5" />
        ) : (
          <AlertTriangle className="h-5 w-5 text-amber-600" />
        )}
      </span>

      <div className="max-w-sm">
        <p className="text-sm font-semibold text-slate-800">
          {loading
            ? "Loading your Encore calendar"
            : needsAuth
              ? "Sign in to preview your calendar"
              : "Could not load your Encore calendar"}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {loading
            ? "Reading the same events the Calendar tab shows you."
            : needsAuth
              ? "This preview reads your own Encore calendar, so it needs the signed-in account."
              : message || "The request failed. Nothing was changed."}
        </p>
      </div>

      {!loading && !needsAuth && onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="h-9">
          Try again
        </Button>
      )}

      {!loading && (
        <p className="max-w-xs text-[11px] leading-relaxed text-slate-400">
          Read-only. Sample data is still available from the switch above.
        </p>
      )}
    </div>
  );
}