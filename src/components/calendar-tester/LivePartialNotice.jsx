import { AlertTriangle } from "lucide-react";

// Shown above the grid when some (not all) sources loaded: the events that did
// load stay on screen, and the viewer can ask again for the rest.
export default function LivePartialNotice({ missingLabels = [], errorKind, cooldownLeft = 0, onRetry }) {
  const blocked = cooldownLeft > 0;
  const named = missingLabels.slice(0, 3).join(", ");
  const rest = missingLabels.length - 3;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span className="font-semibold">Partial calendar.</span>
      <span className="min-w-0">
        {named ? `Not loaded: ${named}${rest > 0 ? ` and ${rest} more` : ""}.` : "Some sources did not load."}
        {errorKind === "throttled" ? " Encore asked us to slow down." : ""}
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={blocked}
          className="ml-auto shrink-0 rounded px-1.5 py-0.5 font-semibold text-amber-900 underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline"
        >
          {blocked ? `Retry in ${cooldownLeft}s` : "Retry"}
        </button>
      )}
    </div>
  );
}