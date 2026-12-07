import { ExternalLink, ShieldCheck, ShieldAlert, CircleSlash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GOOGLE_CHAT_SCOPES, GOOGLE_CHAT_URL } from "@/lib/googleChatPilot";

const STATE_COPY = {
  setup_required: {
    title: "Not connected — setup required",
    body: "No Google Chat connection exists yet. A per-user Google Chat connector has to be configured by an Encore admin before this page can read anything. Nothing is fetched while it is in this state.",
    tone: "amber",
    Icon: ShieldAlert,
  },
  disconnected: {
    title: "Not connected",
    body: "You have not connected your Google account yet. Connect it to read the spaces and messages your own account can already see.",
    tone: "slate",
    Icon: CircleSlash,
  },
  consent_required: {
    title: "Waiting for your Google consent",
    body: "Google asked for approval and it has not been granted yet. Nothing is read until you approve the read-only scopes.",
    tone: "slate",
    Icon: ShieldAlert,
  },
  denied: {
    title: "Google access was denied",
    body: "The read-only scopes were declined, so no conversations are available. You can try connecting again at any time.",
    tone: "red",
    Icon: ShieldAlert,
  },
  expired: {
    title: "Your Google connection expired",
    body: "Google no longer accepts the stored connection. Reconnect to read your chats again.",
    tone: "amber",
    Icon: ShieldAlert,
  },
  connected: {
    title: "Connected",
    body: "Your own Google account is connected with read-only access. Only the conversations your account already belongs to are listed.",
    tone: "green",
    Icon: ShieldCheck,
  },
  no_results: {
    title: "No conversations found",
    body: "Your connected Google account has no spaces, DMs or group chats that this read-only access can see. Nothing else is shown in their place.",
    tone: "slate",
    Icon: CircleSlash,
  },
  error: {
    title: "Could not check the connection",
    body: "The pilot status could not be loaded. Nothing was read from Google.",
    tone: "red",
    Icon: ShieldAlert,
  },
};

const TONE = {
  amber: "border-amber-300 bg-amber-50 text-amber-900",
  slate: "border-slate-300 bg-slate-50 text-slate-800",
  red: "border-red-300 bg-red-50 text-red-900",
  green: "border-emerald-300 bg-emerald-50 text-emerald-900",
};

export default function PilotStateCard({ status }) {
  const copy = STATE_COPY[status?.state] || STATE_COPY.setup_required;
  const Icon = copy.Icon;
  const connected = status?.state === "connected";

  return (
    <section className={`rounded-2xl border shadow-sm p-5 sm:p-6 ${TONE[copy.tone]}`}>
      <div className="flex items-start gap-3">
        <Icon className="w-5 h-5 mt-0.5 flex-shrink-0" />
        <div className="min-w-0">
          <h2 className="text-base font-bold">{copy.title}</h2>
          <p className="text-sm mt-1 leading-relaxed opacity-90">{copy.body}</p>
          {status?.message && status.message !== copy.body && (
            <p className="text-xs mt-2 opacity-75">{status.message}</p>
          )}
          {status?.session_email && (
            <p className="text-xs mt-2 opacity-75">
              Verified app account: <span className="font-semibold">{status.session_email}</span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col sm:flex-row gap-2">
        <Button
          asChild
          className="gap-1.5 bg-slate-800 hover:bg-slate-900 text-white min-h-[40px]"
        >
          <a href={GOOGLE_CHAT_URL} target="_blank" rel="noopener noreferrer">
            Open Google Chat
            <ExternalLink className="w-4 h-4" />
          </a>
        </Button>
        <Button
          variant="outline"
          disabled
          className="min-h-[40px] border-current bg-transparent"
          title="Available once an Encore admin configures the per-user Google Chat connector"
        >
          {connected ? "Reconnect" : "Connect Google account"}
        </Button>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-white/70 p-3">
        <p className="text-[11px] font-bold uppercase tracking-wide opacity-70">
          Scopes this connection would request
        </p>
        <ul className="mt-2 space-y-1.5">
          {GOOGLE_CHAT_SCOPES.map((s) => (
            <li key={s.id} className="text-xs flex flex-wrap gap-x-2">
              <code className="font-mono font-semibold">{s.id}</code>
              <span className="opacity-75">{s.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}