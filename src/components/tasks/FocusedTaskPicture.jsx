import { useState } from "react";
import { Button } from "@/components/ui/button";

export default function FocusedTaskPicture({ url, annotation, title }) {
  const [natural, setNatural] = useState({ w: 4, h: 3 });
  const [failed, setFailed] = useState(false);
  const [fit, setFit] = useState(false);
  const match = /^b:([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+)$/.exec(annotation?.spot_id || "");
  const points = match?.slice(1).map(Number);
  const candidate = annotation?.rect || (points ? { x: points[0], y: points[1], w: points[2] - points[0], h: points[3] - points[1] } : null);
  const rect = candidate && [candidate.x, candidate.y, candidate.w, candidate.h].every(Number.isFinite) ? candidate : null;
  const cx = rect ? rect.x + rect.w / 2 : 0.5;
  const cy = rect ? rect.y + rect.h / 2 : 0.5;
  const z = rect && !fit ? Math.min(4, Math.max(1, 0.5 / Math.max(rect.w, rect.h, 0.08))) : 1;
  if (failed) return <p role="status" className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">This picture is no longer available.</p>;
  return (
    <section className="relative h-[54vh] overflow-hidden rounded-xl border bg-muted" aria-label="Task picture">
      <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2" style={{ aspectRatio: `${natural.w} / ${natural.h}` }}>
        <div className="relative h-full w-full" style={{ transform: `translate(${fit ? 0 : (0.5 - cx) * 100 * z}%, ${fit ? 0 : (0.5 - cy) * 100 * z}%) scale(${z})` }}>
          <img src={url} alt={title || "Task picture"} className="block h-full w-full object-contain" onError={() => setFailed(true)} onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth || 4, h: e.currentTarget.naturalHeight || 3 })} />
          {rect && <span className="pointer-events-none absolute border-2 border-primary bg-primary/20" style={{ left: `${(cx - Math.max(rect.w, 0.03) / 2) * 100}%`, top: `${(cy - Math.max(rect.h, 0.03) / 2) * 100}%`, width: `${Math.max(rect.w, 0.03) * 100}%`, height: `${Math.max(rect.h, 0.03) * 100}%` }} />}
        </div>
      </div>
      {rect && <Button variant="secondary" size="sm" className="absolute bottom-2 right-2" onClick={() => setFit(!fit)}>{fit ? "Focus annotation" : "Show whole picture"}</Button>}
    </section>
  );
}