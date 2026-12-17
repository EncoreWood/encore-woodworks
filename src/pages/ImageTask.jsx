import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import useTaskPicture from "@/components/tasks/useTaskPicture";
import FocusedTaskPicture from "@/components/tasks/FocusedTaskPicture";
import ImageTaskDetails from "@/components/tasks/ImageTaskDetails";
import TaskRoomPictures from "@/components/tasks/TaskRoomPictures";

export default function ImageTask() {
  const [params] = useSearchParams();
  const taskId = params.get("id") || "";
  const navigate = useNavigate();
  const [selection, setSelection] = useState(null);
  const { data: user } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me() });
  const taskQuery = useQuery({ queryKey: ["imageTask", taskId], enabled: !!taskId, retry: false, queryFn: () => base44.entities.Task.get(taskId).catch((e) => e.status === 404 ? null : Promise.reject(e)) });
  const task = taskQuery.data;
  const picture = useTaskPicture(task?.source_type === "image" ? taskId : "", selection);
  useEffect(() => { setSelection(null); }, [taskId]);
  useEffect(() => {
    if (!task?.id || !user?.email) return;
    base44.entities.Notification.updateMany({ user_email: user.email, action: `task:${task.id}`, read: false }, { $set: { read: true } });
  }, [task?.id, user?.email]);
  useEffect(() => {
    if (taskQuery.isLoading || taskQuery.isError || task) return;
    const meta = document.createElement("meta"); meta.name = "prerender-status-code"; meta.content = "404";
    document.head.appendChild(meta); return () => meta.remove();
  }, [task, taskQuery.isLoading, taskQuery.isError]);
  const missing = picture.data?.state === "unlinked" || picture.data?.state === "unavailable";
  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-muted/40">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background px-3 py-2"><Button variant="ghost" size="sm" className="gap-1.5" onClick={() => navigate("/MyAssignments")}><ArrowLeft className="h-4 w-4" />Back to Tasks</Button>{selection && <Button variant="outline" size="sm" onClick={() => setSelection(null)}>Room pictures</Button>}</header>
      <main className="mx-auto max-w-2xl space-y-3 p-4">
        {taskQuery.isLoading && <Loader2 className="mx-auto h-7 w-7 animate-spin" />}
        {taskQuery.isError ? <p role="alert">Could not load this task. <button className="underline" onClick={() => taskQuery.refetch()}>Retry</button></p> : !taskQuery.isLoading && !task ? <p>This task is no longer on your list.</p> : null}
        {task && <>
          <ImageTaskDetails task={task} user={user} />
          {picture.isFetching && <Loader2 className="mx-auto h-6 w-6 animate-spin" />}
          {picture.isError && <p role="alert" className="rounded-xl border bg-card p-4 text-sm text-destructive">{picture.error?.response?.data?.error || "Could not load this picture."} <button className="underline" onClick={() => picture.refetch()}>Retry</button></p>}
          {missing && <p role="status" className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">This picture is no longer available.</p>}
          {picture.url && (
            <FocusedTaskPicture
              key={picture.url}
              url={picture.url}
              title={task.title}
              taskSpotKey={picture.data?.task_spot_key || ""}
              annotations={picture.data?.annotations || []}
            />
          )}
          {missing && <TaskRoomPictures task={task} onSelect={setSelection} />}
        </>}
      </main>
    </div>
  );
}