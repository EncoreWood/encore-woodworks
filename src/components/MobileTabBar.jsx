import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Home, Factory, MessageSquare, Menu, ListTodo, Calendar, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { findMyEmployee } from "@/lib/findMyEmployee";
import { base44 } from "@/api/base44Client";
import useVisualViewportBottom from "@/hooks/useVisualViewportBottom";
import useAssistantAvatar from "@/hooks/useAssistantAvatar";

const MORE_PAGE = "__more__";

// The everyday destinations, always one thumb-tap away. Everything else lives
// in the More sheet. Time is the clock-in/out tab: salaried staff don't punch a
// clock, so it is dropped for them (see tabsFor).
const ALL_TABS = [
  { label: "Projects", icon: Home, page: "Kanban", scope: ["Kanban", "ProjectDetails"] },
  { label: "Shop", icon: Factory, page: "ShopProduction", scope: ["ShopProduction"] },
  { label: "Tasks", icon: ListTodo, page: "MyAssignments", scope: ["MyAssignments"] },
  { label: "Chat", icon: MessageSquare, page: "ChatBoard", scope: ["ChatBoard"] },
  { label: "AI Assistant", icon: null, page: "AIAssistant", scope: ["AIAssistant"], assistant: true },
  { label: "Calendar", icon: Calendar, page: "Calendar", scope: ["Calendar"] },
  { label: "Time", icon: Clock, page: "TimeSheet", scope: ["TimeSheet"] },
  { label: "More", icon: Menu, page: MORE_PAGE, scope: [] },
];

const ALWAYS_ALLOWED = new Set(["AccountSettings", "PrivacyPolicy", "MyAssignments", "Trainings", "TimeSheet", "Calendar", "AIAssistant"]);

// Salaried employees don't clock in or out, so the Time tab is theirs only.
const tabsFor = (salaried) =>
  ALL_TABS.filter((tab) => !(salaried && tab.page === "TimeSheet"));

// One place decides what "current" means, so the highlight and the tap target
// can never disagree.
const isTabActive = (tab, pageName) => tab.scope.includes(pageName);

const pageKeyOf = (path) => (path || "").split("?")[0].replace(/^\//, "");

// The bar mounts with the app shell, and the shell remounts. The signed-in user
// and the staff roster are read once per session and shared by every mount, so
// opening the app never re-reads the whole employee list.
let _tabsPromise = null;
const loadRoster = () => {
  if (!_tabsPromise) {
    _tabsPromise = (async () => {
      const user = await base44.auth.me();
      const emps = await base44.entities.Employee.list();
      return { user, emp: findMyEmployee(emps, user?.email) };
    })().catch((error) => {
      _tabsPromise = null;
      throw error;
    });
  }
  return _tabsPromise;
};

export default function MobileTabBar({ onOpenMenu, pendingTaskCount = 0, unreadCount = 0, flush = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [tabs, setTabs] = useState(ALL_TABS);
  const [user, setUser] = useState(null);
  const { avatarUrl } = useAssistantAvatar(user);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  // Keep the painted bar and its tap area on the same line when Safari's
  // toolbar collapses or expands.
  const bottomOffset = useVisualViewportBottom();

  // Breathing room below the labels, without reserving the whole home-indicator
  // strip as dead grey space. When the bar is already lifted clear of that strip
  // (Safari's toolbar), it needs none.
  const barPad = flush || bottomOffset > 0 ? 0 : "max(6px, calc(env(safe-area-inset-bottom) - 18px))";

  useEffect(() => {
    let cancelled = false;
    loadRoster()
      .then(({ user, emp }) => {
        if (cancelled) return;
        setUser(user || null);
        // Portal clients keep their own bar; the staff assistant tab stays out of it.
        const available = tabsFor(emp?.pay_type === "salary").filter(
          (tab) => !(tab.assistant && user?.role === "client")
        );
        if (user?.role === "admin") { setTabs(available); return; }
        if (emp) {
          const allowed = new Set(emp.allowed_pages || []);
          setTabs(available.filter(tab =>
            tab.page === MORE_PAGE ||
            tab.scope.some(p => allowed.has(p) || ALWAYS_ALLOWED.has(p))
          ));
        } else {
          setTabs(available.filter(tab =>
            tab.page === MORE_PAGE ||
            tab.scope.some(p => ALWAYS_ALLOWED.has(p))
          ));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Remember where each tab was, keyed off the URL itself — never off the
  // active-tab prop, which can still hold the previous page for a render and
  // would file one tab's page under the tab you just left.
  useEffect(() => {
    const tab = tabs.find(t => t.scope.includes(pageKeyOf(location.pathname)));
    if (tab) {
      sessionStorage.setItem(`tab_last_${tab.page}`, location.pathname + location.search);
    }
  }, [location, tabs]);

  // The pressed tab's own key comes off the element that was tapped — never an
  // index from the render loop, which drifts as soon as a tab is filtered out.
  const handleTabPress = (e) => {
    const pageId = e.currentTarget.dataset.tabId;
    const tab = tabsRef.current.find(t => t.page === pageId);
    if (!tab) return;
    if (tab.page === MORE_PAGE) {
      onOpenMenu?.();
      return;
    }
    // Only ever return to a saved path that still belongs to this tab, so a
    // remembered position can never open a different tab's page.
    const saved = sessionStorage.getItem(`tab_last_${tab.page}`);
    const target = saved && tab.scope.includes(pageKeyOf(saved))
      ? saved
      : createPageUrl(tab.page);
    navigate(target);
  };

  // Highlight and navigation both read the same key space: the page id.
  const activePage = pageKeyOf(location.pathname);

  return (
    <nav
      aria-label="Main navigation"
      className="md:hidden fixed left-0 right-0 z-50 flex flex-nowrap items-stretch overflow-hidden border-t border-slate-300"
      style={{
        bottom: flush ? 0 : bottomOffset,
        backgroundColor: "#9ca3af",
        paddingBottom: barPad,
      }}
    >
      {tabs.map((tab) => {
        const active = isTabActive(tab, activePage);
        return (
          <button
            key={tab.page}
            type="button"
            data-tab-id={tab.page}
            onClick={handleTabPress}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex-[1_1_0%] min-w-0 min-h-[52px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5",
              "touch-manipulation select-none transition-colors active:opacity-60",
              active ? "text-amber-800" : "text-slate-700"
            )}
          >
            {tab.assistant ? (
              <img
                src={avatarUrl}
                alt=""
                className={cn(
                  "w-[22px] h-[22px] flex-shrink-0 rounded-full object-cover",
                  active
                    ? "ring-2 ring-amber-700 ring-offset-1 ring-offset-[#9ca3af]"
                    : "ring-1 ring-slate-600/40"
                )}
              />
            ) : (
              <tab.icon className="w-[20px] h-[20px] flex-shrink-0" />
            )}
            {tab.page === "MyAssignments" && pendingTaskCount > 0 && (
              <span className="pointer-events-none absolute top-0.5 left-1/2 ml-1.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-red-600 text-white text-[10px] font-bold leading-none shadow">
                {pendingTaskCount > 9 ? "9+" : pendingTaskCount}
              </span>
            )}
            {/* Unread notifications — the same count the bell shows, reachable by thumb */}
            {tab.page === MORE_PAGE && unreadCount > 0 && (
              <span className="pointer-events-none absolute top-0.5 left-1/2 ml-1.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-red-600 text-white text-[10px] font-bold leading-none shadow">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
            {!tab.assistant && (
              <span
                className={cn(
                  "block w-full text-center text-[10px] leading-none font-semibold whitespace-nowrap",
                  active ? "text-amber-800" : "text-slate-700"
                )}
              >
                {tab.label}
              </span>
            )}
            {active && (
              <span className="pointer-events-none absolute bottom-0 left-1/2 -ml-4 w-8 h-0.5 rounded-full bg-amber-600" />
            )}
          </button>
        );
      })}
    </nav>
  );
}