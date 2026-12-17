import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import NotificationList from "./NotificationList";

/**
 * Notification bell. On tablet/desktop it opens the dropdown panel; on phones
 * (`sheet`) it hands off to the bottom sheet, which the app shell owns so the
 * More-tab entry point opens the very same panel.
 */
export default function NotificationBell({
  notifications = [],
  triggerClassName = "",
  sheet = false,
  onOpen,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const count = notifications.length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className={triggerClassName}
        style={{ position: "relative" }}
        onClick={() => (sheet ? onOpen?.() : setOpen((prev) => !prev))}
        title={count > 0 ? `${count} notification${count === 1 ? "" : "s"}` : "Notifications"}
        aria-label="Notifications"
        aria-expanded={sheet ? undefined : open}
      >
        <Bell className="w-5 h-5" />
        {count > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 flex items-center justify-center rounded-full bg-red-600 text-white text-[10px] font-bold shadow">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {!sheet && open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-[90] w-[320px] max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
            <Bell className="w-3.5 h-3.5 text-slate-500" />
            <p className="text-xs font-bold text-slate-900 flex-1">Notifications</p>
            {count > 0 && (
              <span className="text-[10px] font-bold text-white bg-red-600 rounded-full px-1.5 py-0.5">
                {count}
              </span>
            )}
          </div>
          <div className="max-h-[65vh] overflow-y-auto">
            <NotificationList notifications={notifications} onOpen={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}