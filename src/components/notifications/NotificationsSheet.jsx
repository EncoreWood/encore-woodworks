import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, X } from "lucide-react";
import NotificationList from "./NotificationList";

/**
 * Phone notification panel: slides up from the bottom of the screen, scrolls on
 * its own, and closes with a swipe down, the close button, the backdrop or Escape.
 * Opened from the header bell and from the More sheet, so both paths land here.
 */
export default function NotificationsSheet({ open, onClose, notifications = [] }) {
  const [dragY, setDragY] = useState(0);
  const startY = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const count = notifications.length;

  useEffect(() => {
    if (!open) {
      setDragY(0);
      return;
    }
    const onKey = (e) => { if (e.key === "Escape") onCloseRef.current(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const onTouchStart = (e) => { startY.current = e.touches[0].clientY; };
  const onTouchMove = (e) => {
    if (startY.current == null) return;
    const dy = e.touches[0].clientY - startY.current;
    if (dy > 0) setDragY(dy);
  };
  const onTouchEnd = () => {
    const shouldClose = dragY > 80;
    startY.current = null;
    setDragY(0);
    if (shouldClose) onClose();
  };

  const sheet = (
    <div className="md:hidden fixed inset-0 z-[110]" role="dialog" aria-modal="true" aria-label="Notifications">
      <button
        type="button"
        aria-label="Close notifications"
        onClick={onClose}
        className="absolute inset-0 bg-black/40 touch-manipulation"
      />

      <div
        className="absolute inset-x-0 bottom-0 flex flex-col max-h-[70vh] rounded-t-2xl bg-white shadow-2xl"
        style={{
          transform: `translateY(${dragY}px)`,
          transition: dragY ? "none" : "transform .18s ease-out",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {/* Grab area: swipe down to dismiss */}
        <div
          className="shrink-0 pt-2 pb-1 touch-none"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center gap-2 px-4 pb-2 border-b border-slate-100 shrink-0">
          <Bell className="w-4 h-4 text-slate-500" />
          <p className="text-sm font-bold text-slate-900 flex-1">Notifications</p>
          {count > 0 && (
            <span className="text-[10px] font-bold text-white bg-red-600 rounded-full px-1.5 py-0.5">
              {count > 99 ? "99+" : count}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center min-w-[44px] min-h-[44px] -mr-3 text-slate-500 touch-manipulation"
            aria-label="Close notifications"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain" style={{ touchAction: "pan-y" }}>
          <NotificationList
            notifications={notifications}
            onOpen={onClose}
            rowClassName="min-h-[48px] px-4"
          />
        </div>
      </div>
    </div>
  );

  return createPortal(sheet, document.body);
}