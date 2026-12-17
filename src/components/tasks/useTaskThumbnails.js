import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";

const isDirect = (value) => typeof value === "string" && /^https:\/\//i.test(value);

/**
 * Thumbnails for picture tasks, keyed by task id. A Task's own image_url is only
 * a cache and may hold a private reference, so anything that is not a plain https
 * link is resolved from its room file on the server, where the file can be signed.
 */
export default function useTaskThumbnails(tasks) {
  const [resolved, setResolved] = useState({});

  const ids = useMemo(
    () => [
      ...new Set(
        (tasks || [])
          .filter((task) => task?.source_type === "image" && task.id && !isDirect(task.image_url))
          .map((task) => task.id)
      ),
    ],
    [tasks]
  );
  const key = ids.join(",");

  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    base44.functions
      .invoke("roomOnsiteImages", { action: "task_thumbnails", task_ids: ids })
      .then(({ data }) => {
        if (alive && data?.thumbnails) setResolved((current) => ({ ...current, ...data.thumbnails }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useMemo(() => {
    const map = {};
    (tasks || []).forEach((task) => {
      if (!task?.id) return;
      map[task.id] = isDirect(task.image_url) ? task.image_url : resolved[task.id] || "";
    });
    return map;
  }, [tasks, resolved]);
}