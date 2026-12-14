import { useLayoutEffect, useRef, useState } from "react";

// The label rides above its pin, so it clears the pin's own 28px badge.
const PIN_RADIUS = 14;
const GAP = 3;
// Breathing room kept between the label and the picture's edge.
const EDGE = 2;

/**
 * The live card name shown above a linked pin, before anything is tapped.
 *
 * It is placed in the picture's own pixel space and measured once it renders, so
 * it centres on the pin, stays inside the real image edges on both sides, and
 * flips under the pin when there is no room above it (a mark near the top edge).
 * A long name is cut with an ellipsis rather than widened past the image; the pin
 * itself still carries the full name for screen readers and on hover.
 *
 * `pointer-events-none` is deliberate: the label never becomes a second tap
 * target and never swallows a tap meant for the pin or the photo.
 */
export default function SpotCardLabel({ text, cx, cy, width, height }) {
  const ref = useRef(null);
  const [place, setPlace] = useState(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !width || !height) return;
    const labelWidth = element.offsetWidth;
    const labelHeight = element.offsetHeight;

    const left = Math.min(
      Math.max(cx - labelWidth / 2, EDGE),
      Math.max(EDGE, width - labelWidth - EDGE)
    );

    const above = cy - PIN_RADIUS - GAP - labelHeight;
    const below = cy + PIN_RADIUS + GAP;
    const top =
      above >= EDGE
        ? above
        : Math.min(below, Math.max(EDGE, height - labelHeight - EDGE));

    setPlace((current) =>
      current && current.left === left && current.top === top ? current : { left, top }
    );
  }, [text, cx, cy, width, height]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute z-10 truncate rounded-md bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white shadow-md ring-1 ring-white/40"
      style={{
        left: place ? place.left : cx,
        top: place ? place.top : cy,
        maxWidth: Math.max(60, width - EDGE * 2),
        transform: place ? undefined : "translate(-50%, -100%)",
        visibility: place ? "visible" : "hidden",
      }}
    >
      {text}
    </span>
  );
}