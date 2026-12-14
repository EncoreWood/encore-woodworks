import { useEffect, useState } from "react";

// How far the layout viewport reaches below the part of the screen the user can
// actually see (Safari's collapsing toolbar, the home indicator strip).
// Anchoring a fixed bar with `bottom` — a layout value, never a transform —
// keeps its painted box and its tap area in exactly the same place.
export default function useVisualViewportBottom() {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      // Pinch-zoomed: the visual viewport no longer describes the toolbar.
      if (vv.scale && Math.abs(vv.scale - 1) > 0.01) return;
      const gap = window.innerHeight - (vv.height + vv.offsetTop);
      // Clamp to the toolbar / home-indicator range so a keyboard can't fling it.
      setOffset(gap > 1 ? Math.min(Math.round(gap), 80) : 0);
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return offset;
}