import { DEFAULT_AVATAR } from "@/lib/assistantAvatar";
import { cn } from "@/lib/utils";

export default function AssistantAvatar({ src, size = 32, ring = false, className }) {
  return (
    <span
      className={cn(
        "inline-flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-amber-50",
        ring && "ring-2 ring-amber-500 ring-offset-1 ring-offset-white",
        className
      )}
      style={{ width: size, height: size }}
    >
      <img
        src={src || DEFAULT_AVATAR}
        alt=""
        className="h-full w-full object-cover"
        draggable={false}
      />
    </span>
  );
}