import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toDisplayableBlob } from "@/lib/onsiteImage";

export async function resolveTaskPicture(taskId, selection = null) {
  const { data } = await base44.functions.invoke("roomOnsiteImages", {
    action: "task_picture", task_id: taskId,
    ...(selection ? { picture_id: selection.id, source: selection.source } : {}),
  });
  if (data?.error) throw new Error(data.error);
  return data;
}

export default function useTaskPicture(taskId, selection) {
  const [display, setDisplay] = useState(null);
  const query = useQuery({
    queryKey: ["taskPicture", taskId, selection?.source || "", selection?.id || ""],
    enabled: !!taskId, retry: false, staleTime: 0,
    queryFn: async () => {
      const result = await resolveTaskPicture(taskId, selection);
      if (result.state !== "linked") return result;
      for (const url of result.urls || []) {
        const response = await fetch(url);
        if (!response.ok) continue;
        const converted = await toDisplayableBlob(await response.blob(), result.file_name);
        return { ...result, blob: converted.blob };
      }
      return { state: "unavailable" };
    },
  });
  useEffect(() => {
    if (!query.data?.blob) { setDisplay(null); return; }
    const url = URL.createObjectURL(query.data.blob);
    setDisplay({ blob: query.data.blob, url });
    return () => URL.revokeObjectURL(url);
  }, [query.data?.blob]);
  return { ...query, url: display?.blob === query.data?.blob ? display?.url : null };
}