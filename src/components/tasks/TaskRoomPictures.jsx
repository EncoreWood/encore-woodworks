import { useInfiniteQuery } from "@tanstack/react-query";
import { ImageIcon, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

export default function TaskRoomPictures({ task, onSelect }) {
  const query = useInfiniteQuery({
    queryKey: ["taskRoomPictures", task.id], initialPageParam: null, retry: false,
    queryFn: async ({ pageParam }) => {
      const { data } = await base44.functions.invoke("roomOnsiteImages", { action: "task_picture_list", task_id: task.id, cursors: pageParam });
      return data;
    },
    getNextPageParam: (last) => last.next_cursors || undefined,
  });
  const items = query.data?.pages.flatMap((page) => page.items || []) || [];
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{task.room_name} pictures</h2>
      <p className="text-sm text-muted-foreground">The original task link is missing. Choose a picture from this room.</p>
      {query.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
      {query.isError && <p role="alert" className="text-sm text-destructive">Could not load this room's pictures. <button className="underline" onClick={() => query.refetch()}>Retry</button></p>}
      {!query.isLoading && !query.isError && !items.length && <p className="text-sm text-muted-foreground">No pictures are available for this room.</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((item) => <button key={`${item.source}:${item.id}`} onClick={() => onSelect(item)} className="flex min-h-14 items-center gap-3 rounded-lg border p-3 text-left hover:bg-accent"><ImageIcon className="h-5 w-5 shrink-0 text-muted-foreground" /><span className="min-w-0"><span className="block break-words text-sm">{item.name}</span><span className="block text-xs text-muted-foreground">{item.source === "onsite" ? "Onsite photo" : "Production image"}</span></span></button>)}
      </div>
      {query.hasNextPage && <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? "Loading..." : "Load more pictures"}</Button>}
    </section>
  );
}