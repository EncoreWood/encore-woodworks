import { AlertTriangle, Loader2, Lock, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

// Access, loading and failure states for Manager Schedules. The mode uses the
// Calendar tab's own managers-only access: when that check does not pass, nothing
// is read and nothing is shown in its place.
export default function ManagerCalendarState({ status, onRetry }) {
  const loading = status === "loading" || status === "checking";
  const needsAuth = status === "auth";
  const denied = status === "denied";
  const throttled = status === "throttled";

  const title = loading
    ? status === "checking"
      ? "Checking Manager Schedules access"
      : "Loading manager schedules"
    : needsAuth
      ? "Sign in to preview manager schedules"
      : denied
        ? "Manager Schedules is available to managers and admins."
        : "The manager schedules could not be loaded.";

  const body = loading
    ? status === "checking"
      ? "This uses the same managers-only access as the Calendar tab."
      : "Reading the same tasks the Calendar's Manager Schedules tab shows."
    : needsAuth
      ? "This preview reads the manager schedules, so it needs the signed-in account."
      : denied
        ? "This preview uses the Calendar tab's own access, so no manager data was read."
        : throttled
          ? "Encore asked us to slow down for a moment. Nothing was changed."
          : "Nothing was read and nothing was changed. Please try again in a moment.";

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-white px-6 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : needsAuth ? (
          <Lock className="h-5 w-5" />
        ) : denied ? (
          <ShieldAlert className="h-5 w-5 text-slate-500" />
        ) : (
          <AlertTriangle className="h-5 w-5 text-amber-600" />
        )}
      </span>

      <div className="max-w-sm">
        <p className="text-sm font-semibold text-slate-800">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{body}</p>
      </div>

      {!loading && !needsAuth && !denied && onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="h-9">
          Try again
        </Button>
      )}

      {!loading && (
        <p className="max-w-xs text-[11px] leading-relaxed text-slate-400">
          Read-only. Current Encore and Sample data are still available from the switch above.
        </p>
      )}
    </div>
  );
}