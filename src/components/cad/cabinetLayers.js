import { isDoorPart } from "./modelCabinet";

/**
 * Cabinet layers, in the order the shop reads them: the front of the box first,
 * then its panels, then the fittings. A part is sorted into the first layer whose
 * name it matches; anything unrecognised lands in Other.
 */
export const CABINET_LAYERS = [
  { key: "glass", label: "Glass" },
  { key: "linear_lights", label: "Linear Lights" },
  { key: "spot_lights", label: "Spot Lights" },
  { key: "doors", label: "Doors" },
  { key: "drawer_boxes", label: "Drawer Boxes" },
  { key: "face_frames", label: "Face Frames" },
  { key: "ends", label: "Ends" },
  { key: "backs", label: "Backs" },
  { key: "bottoms", label: "Bottoms" },
  { key: "tops", label: "Tops" },
  { key: "toes", label: "Toes" },
  { key: "interiors", label: "Interiors" },
  { key: "inserts", label: "Inserts" },
  { key: "legs", label: "Legs" },
  { key: "hardware", label: "Hardware" },
  { key: "other", label: "Other" },
];

const RULES = [
  ["glass", /glass|glazing|mirror/i],
  ["linear_lights", /linear|led|strip|light.?bar/i],
  ["spot_lights", /spot|puck|light|lamp/i],
  ["drawer_boxes", /drawer|dovetail/i],
  ["face_frames", /face|frame|rail|stile|moulding|molding/i],
  ["ends", /end|side|panel.?left|panel.?right/i],
  ["backs", /back/i],
  ["bottoms", /bottom|floor/i],
  ["tops", /top|counter|cap/i],
  ["toes", /toe|kick|base/i],
  ["interiors", /interior|shelf|shelv|partition|adjustable/i],
  ["inserts", /insert|divider|cutlery|tray|organizer|organiser/i],
  ["legs", /leg/i],
  ["hardware", /hardware|hinge|pull|handle|knob|screw|bracket|slide|glide|catch|magnet|clip/i],
];

/** Which layer a cabinet part belongs to, from its own name (or its contents). */
export function layerForPart(node) {
  const name = typeof node?.name === "string" ? node.name : "";
  const hit = RULES.find(([, pattern]) => pattern.test(name));
  if (hit) return hit[0];
  if (isDoorPart(node)) return "doors";
  return "other";
}