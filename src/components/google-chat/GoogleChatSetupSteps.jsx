import { AlertTriangle, Lock } from "lucide-react";
import { GOOGLE_CHAT_URL } from "@/lib/googleChatPilot";

const STEPS = [
  "Create a Google Cloud project and enable the Google Chat API.",
  "Configure the OAuth consent screen and add only these scopes: openid, email, chat.spaces.readonly, chat.messages.readonly.",
  "Add ben@encorewood.com and team@encorewood.com as test users while the consent screen is in testing.",
  'Create an OAuth client of type "Web application" and add this app\'s origin (https://glistening-cabinet-craft-pro.base44.app) to its Authorized JavaScript origins. No client secret is used or needed.',
  "Save that public client id as GOOGLE_CHAT_OAUTH_CLIENT_ID in the app's secrets.",
  "Reload this page. Connect becomes available, and each pilot user still connects their own Google account.",
];

export default function GoogleChatSetupSteps({ status }) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-2xl mx-auto py-6 sm:py-8">
        <section className="rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 shadow-sm p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold">Not connected — setup required</h2>
              <p className="text-sm mt-1 leading-relaxed opacity-90">
                {status?.message ||
                  "No public OAuth web client is configured, so Connect stays disabled and nothing is read."}
              </p>
            </div>
          </div>

          <ol className="mt-4 space-y-2 text-sm list-decimal pl-5">
            {STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <p className="text-[11px] mt-3 opacity-75">
            The client id is public and is the only value this app exposes. There is no client secret, no
            shared token, no domain-wide delegation and no server-side token exchange.
          </p>
        </section>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs text-slate-500 flex items-center gap-1.5 min-w-0">
            <Lock className="w-3.5 h-3.5 flex-shrink-0" />
            Read-only. Messages are never sent, cached, copied or stored by this app.
          </p>
          <a
            href={GOOGLE_CHAT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-slate-600 underline underline-offset-2 flex-shrink-0"
          >
            Open Google Chat
          </a>
        </div>
      </div>
    </div>
  );
}