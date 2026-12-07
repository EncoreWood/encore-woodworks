import { Link } from "react-router-dom";
import { ArrowRight, MessageSquare } from "lucide-react";

/** Pilot-only shortcut on the main Dashboard. Rendered only for pilot accounts. */
export default function GoogleChatDashboardLink() {
  return (
    <Link
      to="/GoogleChat"
      className="flex items-center gap-3 bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-3 mb-5 hover:shadow-md transition-shadow"
    >
      <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
        <MessageSquare className="w-4 h-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-slate-800">Google Chat</span>
        <span className="block text-xs text-slate-500 truncate">
          Read-only pilot — open your own Google Chat
        </span>
      </span>
      <ArrowRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
    </Link>
  );
}