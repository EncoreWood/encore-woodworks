import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, Loader2, Lock, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GOOGLE_CHAT_URL, isGoogleChatPilotEmail } from "@/lib/googleChatPilot";
import PilotStateCard from "@/components/google-chat/PilotStateCard";

const NOT_AVAILABLE = [
  "Listing your spaces, DMs and group chats — needs a configured per-user connector",
  "Reading or paging through messages — same requirement, and never without your consent",
  "Disconnecting a Google connection — nothing is connected yet",
  "Attachment previews, raw HTML rendering, or copying chats into the app database",
];

export default function GoogleChat() {
  const [view, setView] = useState({ loading: true, allowed: false, status: null });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await base44.auth.me();
        if (!alive) return;
        if (!isGoogleChatPilotEmail(me?.email)) {
          setView({ loading: false, allowed: false, status: null });
          return;
        }
        const res = await base44.functions.invoke("googleChatPilot", { action: "status" });
        if (!alive) return;
        setView({ loading: false, allowed: true, status: res.data });
      } catch (error) {
        if (!alive) return;
        if (error?.response?.status === 401) {
          base44.auth.redirectToLogin(window.location.href);
          return;
        }
        if (error?.response?.status === 403) {
          setView({ loading: false, allowed: false, status: null });
          return;
        }
        setView({
          loading: false,
          allowed: true,
          status: { state: "error", message: error?.message || "Request failed" },
        });
      }
    })();
    return () => { alive = false; };
  }, []);

  if (view.loading) {
    return (
      <div className="h-full flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  // Direct route defense: the page itself refuses anyone outside the pilot.
  if (!view.allowed) {
    return (
      <div className="h-full overflow-y-auto bg-slate-50">
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-200 text-slate-500 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-800">Not available</h1>
          <p className="mt-1 text-sm text-slate-500">
            This page is not part of your account's access.
          </p>
          <Link to="/Dashboard">
            <Button variant="outline" className="mt-5 gap-1.5">
              <ArrowLeft className="w-4 h-4" /> Back to Dashboard
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="flex items-start gap-3 mb-5">
          <span className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
            <MessageSquare className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800">Google Chat</h1>
            <p className="text-sm text-slate-500">
              Read-only pilot for Encore Woodworks. Your own Google account only.
            </p>
          </div>
        </div>

        <PilotStateCard status={view.status} />

        <section className="mt-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
          <h2 className="text-sm font-bold text-slate-800">How this pilot behaves</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>
              <span className="font-semibold text-slate-800">Pilot only:</span> the page and both
              shortcuts are visible to ben@encorewood.com and team@encorewood.com. Everyone else,
              including other admins, sees nothing and is refused on direct entry.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Identity:</span> access is decided from
              your signed-in app session on the server, never from an email typed into the page. The
              connected Google account must match that same app email.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Read-only:</span> messages are never
              sent, edited, cached, copied into the database, or shared between users.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Sending and replying:</span> use{" "}
              <a
                href={GOOGLE_CHAT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-amber-700 underline underline-offset-2"
              >
                Open Google Chat
              </a>{" "}
              to write in Google's own client.
            </li>
          </ul>
        </section>

        <section className="mt-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
          <h2 className="text-sm font-bold text-slate-800">Not available yet — setup required</h2>
          <p className="mt-1 text-xs text-slate-500">
            These stay switched off until an Encore admin supplies a supported per-user Google Chat
            connector. No stand-in data is shown in the meantime.
          </p>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 list-disc pl-5">
            {NOT_AVAILABLE.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}