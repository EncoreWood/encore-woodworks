import { Image as ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "w-6 h-6",
  md: "w-12 h-12",
};

/**
 * The picture a task was written on, as a small square crop for a list chip.
 * A task with no picture behind it gets a neutral icon, never a broken image
 * and never a big empty box.
 */
export default function TaskThumb({ url, size = "md" }) {
  if (!url) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-400"
      >
        <ImageIcon className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      className={cn("flex-shrink-0 rounded-md border border-slate-200 object-cover", SIZES[size] || SIZES.md)}
    />
  );
}