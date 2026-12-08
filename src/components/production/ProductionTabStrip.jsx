import { useEffect, useRef, useState } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Factory, Package, PackageX, MessageSquare, History, LineChart as LineChartIcon, MoreHorizontal, Check } from "lucide-react";

const TAB_CLASS =
  "flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-2.5 py-1 text-xs font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 data-[state=active]:border-slate-200 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm";

// Phone: the three work tabs stay on screen with no sideways scrolling; the rest
// live behind a labelled More menu. Tablet and up keep the single-line scroller.
const PRIMARY_TABS = [
  { value: "production", label: "Production", Icon: Factory },
  { value: "job_packets", label: "Job Packets", Icon: Package },
  { value: "missing_items", label: "Missing", Icon: PackageX },
];

const MORE_TABS = [
  { value: "pacing", label: "Pacing", Icon: LineChartIcon },
  { value: "production_chat", label: "Chat", Icon: MessageSquare },
  { value: "move_history", label: "Move History", Icon: History },
];

export default function ProductionTabStrip({ activeTab, chatUnread, onSelectTab }) {
  const scrollerRef = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const updateEdges = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setEdges({
      left: el.scrollLeft > 2,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
    });
  };

  useEffect(() => {
    updateEdges();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateEdges, { passive: true });
    window.addEventListener("resize", updateEdges);
    return () => {
      el.removeEventListener("scroll", updateEdges);
      window.removeEventListener("resize", updateEdges);
    };
  }, []);

  // Keep the active tab visible when it changes (and on first mount).
  useEffect(() => {
    const el = scrollerRef.current;
    const active = el?.querySelector('[data-state="active"]');
    if (!el || !active) return;
    const left = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    const timer = setTimeout(updateEdges, 350);
    return () => clearTimeout(timer);
  }, [activeTab]);

  const moreActive = MORE_TABS.some(t => t.value === activeTab);

  return (
    <div className="relative mb-2">
      {/* Phone: fixed primary tabs + labelled More menu */}
      <div className="flex items-center gap-1 sm:hidden">
        <TabsList className="!h-11 flex-1 rounded-lg bg-muted p-1 text-muted-foreground">
          {PRIMARY_TABS.map(({ value, label, Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="flex flex-1 min-w-0 min-h-[36px] flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[10px] font-semibold leading-none data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm"
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="More tabs"
              className={`flex h-11 flex-col items-center justify-center gap-0.5 rounded-lg border px-2 text-[10px] font-semibold leading-none transition-colors ${
                moreActive
                  ? "border-slate-200 bg-white text-slate-900 shadow-sm"
                  : "border-slate-300 bg-muted text-slate-600"
              }`}
            >
              <span className="relative">
                <MoreHorizontal className="h-4 w-4" />
                {chatUnread > 0 && activeTab !== "production_chat" && (
                  <span className="absolute -right-2 -top-1 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-red-500 px-0.5 text-[9px] font-bold text-white">
                    {chatUnread > 9 ? "9+" : chatUnread}
                  </span>
                )}
              </span>
              <span>More</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {MORE_TABS.map(({ value, label, Icon }) => (
              <DropdownMenuItem key={value} onClick={() => onSelectTab?.(value)} className="gap-2">
                <Icon className="w-4 h-4" />
                <span className="flex-1">{label}</span>
                {chatUnread > 0 && value === "production_chat" && (
                  <span className="flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {chatUnread > 9 ? "9+" : chatUnread}
                  </span>
                )}
                {value === activeTab && <Check className="w-3.5 h-3.5" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Tablet and desktop: single-line scroller with edge fades */}
      <div className="relative hidden sm:block">
        <div ref={scrollerRef} className="no-scrollbar relative overflow-x-auto">
          <TabsList className="h-8 w-max min-w-full flex-nowrap items-center justify-start gap-0.5 rounded-lg bg-muted p-1 text-muted-foreground md:h-9">
            <TabsTrigger value="production" className={TAB_CLASS}>
              <Factory /> Production
            </TabsTrigger>
            <TabsTrigger value="job_packets" className={TAB_CLASS}>
              <Package /> Job Packets
            </TabsTrigger>
            <TabsTrigger value="pacing" className={TAB_CLASS}>
              <LineChartIcon /> Pacing
            </TabsTrigger>
            <TabsTrigger value="missing_items" className={TAB_CLASS}>
              <PackageX /> Missing
            </TabsTrigger>
            <TabsTrigger value="production_chat" className={TAB_CLASS}>
              <MessageSquare /> Chat
              {activeTab !== "production_chat" && chatUnread > 0 && (
                <span className="ml-0.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {chatUnread > 9 ? "9+" : chatUnread}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="move_history" className={TAB_CLASS}>
              <History /> History
            </TabsTrigger>
          </TabsList>
        </div>

        <div className={`pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-slate-50 to-transparent transition-opacity ${edges.left ? "opacity-100" : "opacity-0"}`} />
        <div className={`pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-slate-50 to-transparent transition-opacity ${edges.right ? "opacity-100" : "opacity-0"}`} />
      </div>
    </div>
  );
}