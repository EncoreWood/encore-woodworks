// One responsive layout for the full-size onsite photo viewer and the notes/tasks
// panel that sits beside it. Phone: photo on top, panel below. Tablet and desktop
// (md and up): photo left, panel in its own column to the right. The panel is a
// sibling pane, never an overlay, and it scrolls on its own.

export const VIEWER_ROOT = "fixed inset-0 z-[120] bg-slate-950/95 flex flex-col";

export const VIEWER_HEADER = "flex items-center gap-1 px-2 py-2 text-white flex-shrink-0";

export const VIEWER_BODY = "flex-1 min-h-0 flex flex-col md:flex-row";

// The photo pane takes the room that is left and never grows sideways past it.
export const PHOTO_PANE = "flex-1 min-h-0 min-w-0 flex flex-col";

export const PHOTO_STAGE = "flex-1 min-h-0 flex items-center justify-center p-2";

// object-contain: the whole photo is shown, never cropped.
export const PHOTO_IMG = "max-h-full max-w-full object-contain";

export const PHOTO_META = "text-[11px] text-white/60 text-center pb-3 px-3 truncate";

// Stacked under the photo on a phone (at most 45% of the height, scrolling
// inside that), a fixed column beside it from md up.
export const NOTES_PANE =
  "flex flex-col min-h-0 overflow-hidden flex-shrink-0 bg-white border-slate-200 border-t md:border-t-0 md:border-l max-h-[45vh] md:max-h-none md:w-[340px] lg:w-[380px]";

export const NOTES_SCROLL = "flex-1 min-h-0 overflow-y-auto p-3 space-y-4";