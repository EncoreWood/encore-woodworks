import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, Loader2, Lock, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isGoogleChatPilotEmail } from "@/lib/googleChatPilot";
import GoogleChatInbox from "@/components/google-chat/GoogleChatInbox";
import GoogleChatSetupSteps from "@/components/google-chat/GoogleChatSetupSteps";

export default function GoogleChat() {
  const [view, setView] = useState({ loading: true, allowed: false, status: null });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await base44.auth.me();
        if (!alive) return;
        // Pilot-only: the same check the server repeats on every call.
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
    return () => {
      alive = false;
    };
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

  const configured = Boolean(view.status?.configured && view.status?.client_id);

  return (
    <div className="h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-3 sm:px-6 pt-4 sm:pt-6 pb-2 sm:pb-3 flex items-start gap-3">
        <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
          <MessageSquare className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-800">Google Chat</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Read your own conversations inside Encore. Read-only, pilot only.
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-6 pb-3 sm:pb-5 max-w-6xl w-full mx-auto">
        {configured ? (
          <GoogleChatInbox status={view.status} />
        ) : (
          <GoogleChatSetupSteps status={view.status} />
        )}
      </div>
    </div>
  );
}