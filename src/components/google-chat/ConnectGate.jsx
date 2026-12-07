import { AlertTriangle, CircleSlash, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHAT_SCOPE_LABELS } from "@/lib/googleChatPilot";

const BUSY = new Set(["consent", "connecting"]);

const COPY = {
  idle: {
    title: "Connect your Google account",
    body: "This is a read-only pilot. You choose a Google account in Google's own popup, and it must be the same address as your Encore account. Nothing is read before you approve.",
    tone: "slate",
    Icon: Lock,
  },
  consent: {
    title: "Waiting for Google",
    body: "Approve the read-only scopes in Google's authorization popup. If no popup appeared, it was blocked by the browser.",
    tone: "slate",
    Icon: Loader2,
  },
  connecting: {
    title: "Checking the account",
    body: "Confirming the connected Google account matches your signed-in Encore account before any conversation is read.",
    tone: "slate",
    Icon: Loader2,
  },
  denied: {
    title: "Google access was denied",
    body: "No scopes were granted, so no conversations were read. You can try again whenever you like.",
    tone: "red",
    Icon: CircleSlash,
  },
  missing_scope: {
    title: "Read-only permissions were not all granted",
    body: "Both chat.spaces.readonly and chat.messages.readonly are required, along with openid and email. Nothing was read.",
    tone: "red",
    Icon: AlertTriangle,
  },
  email_mismatch: {
    title: "That is not your Encore account",
    body: "The Google account you picked does not match your signed-in Encore email, so the connection was refused before any Chat call.",
    tone: "red",
    Icon: AlertTriangle,
  },
  expired: {
    title: "Your Google session expired",
    body: "The short-lived token ended, and the conversations it loaded were cleared. Reconnect to read them again.",
    tone: "amber",
    Icon: AlertTriangle,
  },
  unavailable: {
    title: "Google sign-in could not start here",
    body: "Google's sign-in script or its popup was blocked in this browser session, so no token was requested and nothing was read.",
    tone: "amber",
    Icon: AlertTriangle,
  },
  unconfigured: {
    title: "Connect is disabled",
    body: "No public OAuth web client is configured for this app yet. An Encore admin has to set it before a connection can start.",
    tone: "amber",
    Icon: AlertTriangle,
  },
  error: {
    title: "Something went wrong",
    body: "The connection could not be completed. Nothing was read from Google.",
    tone: "red",
    Icon: AlertTriangle,
  },
};

const TONE = {
  amber: "border-amber-300 bg-amber-50 text-amber-900",
  slate: "border-slate-300 bg-slate-50 text-slate-800",
  red: "border-red-300 bg-red-50 text-red-900",
  green: "border-emerald-300 bg-emerald-50 text-emerald-900",
};

export default function ConnectGate({ state, canConnect, onConnect, expectedEmail }) {
  const copy = COPY[state?.status] || COPY.idle;
  const Icon = copy.Icon;
  const busy = BUSY.has(state?.status);
  const retry = ["denied", "missing_scope", "email_mismatch", "expired", "error", "unavailable"].includes(
    state?.status,
  );

  return (
    <div className="max-w-2xl mx-auto py-6 sm:py-10">
      <section className={`rounded-2xl border shadow-sm p-5 sm:p-6 ${TONE[copy.tone]}`}>
        <div className="flex items-start gap-3">
          <Icon className={`w-5 h-5 mt-0.5 flex-shrink-0 ${busy ? "animate-spin" : ""}`} />
          <div className="min-w-0">
            <h2 className="text-base font-bold">{copy.title}</h2>
            <p className="text-sm mt-1 leading-relaxed opacity-90">{copy.body}</p>
            {expectedEmail && (
              <p className="text-xs mt-2 opacity-75">
                Encore account this must match: <span className="font-semibold">{expectedEmail}</span>
              </p>
            )}
            {state?.error && state.status !== "idle" && !busy && (
              <p className="text-[11px] mt-2 font-mono opacity-60">detail: {state.error}</p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <Button
            type="button"
            onClick={onConnect}
            disabled={!canConnect || busy}
            className="gap-1.5 bg-slate-800 hover:bg-slate-900 text-white min-h-[40px]"
            title={canConnect ? "Connect with Google" : "Unavailable until a public OAuth web client is configured"}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {busy ? "Waiting for Google" : retry ? "Try again" : "Connect Google account"}
          </Button>
          {!canConnect && (
            <p className="text-[11px] mt-2 opacity-70">
              Disabled: no public OAuth web client id is configured for this app.
            </p>
          )}
        </div>

        <div className="mt-5 rounded-xl border border-slate-200 bg-white/70 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide opacity-70">Scopes requested</p>
          <ul className="mt-2 space-y-1.5">
            {CHAT_SCOPE_LABELS.map((scope) => (
              <li key={scope.id} className="flex items-start gap-2 text-xs">
                <span className="mt-1 w-1.5 h-1.5 rounded-full bg-slate-400 flex-shrink-0" />
                <span className="min-w-0">
                  <span className="font-mono text-[11px] break-all">{scope.id}</span>
                  <span className="block opacity-75">{scope.label}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] mt-2 opacity-70">
            Read-only. No send, reply, edit, delete or member-management scope is requested.
          </p>
        </div>
      </section>
    </div>
  );
}