import * as THREE from "three";
import { CABINET_STATUS_COLORS } from "@/lib/cabinetStatus";

/**
 * Mozaik / SimLab exports nest everything as
 *   scene root > wrapper node > assembly node (e.g. Assembly-938) > one group per cabinet
 * so the selectable objects are the direct children of the first node that has more
 * than one child. Returns that node, or null when the model does not follow the shape.
 */
export function resolveCabinetRoot(gltf) {
  const root = gltf?.scene;
  if (!root) return null;
  let node = root;
  // Skip the single-child wrapper nodes on the way down
  while (node.children.length === 1) node = node.children[0];
  return node.children.length > 1 ? node : null;
}

/** The cabinet group a clicked part belongs to — null when it cannot be resolved. */
export function cabinetForMesh(mesh, root) {
  if (!root || !mesh) return null;
  let node = mesh;
  while (node && node.parent !== root) node = node.parent;
  return node && node.parent === root ? node : null;
}

/**
 * Stable key for one cabinet: glTF node index + original group name + rounded local
 * position. The node index keeps it unique even when three.js renames duplicates,
 * and all three parts survive a reload of the same model.
 */
export function cabinetKeyFor(group, gltf, index) {
  const associations = gltf?.parser?.associations;
  const assoc = associations && typeof associations.get === "function" ? associations.get(group) : null;
  const nodeIndex = assoc && typeof assoc.nodes === "number" ? assoc.nodes : null;
  const originalName = (nodeIndex !== null && gltf?.parser?.json?.nodes?.[nodeIndex]?.name) || group.name || "";
  const { x, y, z } = group.position;
  const pos = [x, y, z].map((n) => Math.round((Number(n) || 0) * 100) / 100).join(",");
  return `${nodeIndex === null ? `i${index}` : `n${nodeIndex}`}|${originalName}|${pos}`;
}

/** Cabinet title: its own group name, else its first named child, else a numbered fallback. */
export function cabinetNameFor(group, index) {
  if (group.name) return group.name;
  const named = group.children.find((child) => child.name);
  if (named) return named.name;
  return `Cabinet ${index + 1}`;
}

/** True when a cabinet part, or anything inside it, is named as a door. */
export function isDoorPart(node) {
  let found = false;
  node.traverse((child) => {
    if (!found && typeof child.name === "string" && /door/i.test(child.name)) found = true;
  });
  return found;
}

/**
 * The movable parts of one cabinet: its direct children, or the children of its
 * single wrapper node. Each part keeps the position it sits at when assembled.
 */
export function cabinetParts(group) {
  if (!group) return { container: null, parts: [] };
  const container = group.children.length === 1 ? group.children[0] : group;
  return {
    container,
    parts: container.children.map((node) => ({ node, base: node.position.clone() })),
  };
}

/**
 * Small billboard label naming the card attached to a cabinet, parked above its
 * bounding box. One canvas texture per labelled cabinet, nothing per frame.
 */
export function makeCabinetLabel(text, group, statusKey = "staged") {
  const label = String(text || "").trim();
  if (!label) return null;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const fontSize = 44;
  const pad = 18;
  const shown = label.length > 26 ? `${label.slice(0, 25)}…` : label;
  ctx.font = `600 ${fontSize}px Arial, sans-serif`;
  const width = Math.ceil(ctx.measureText(shown).width) + pad * 2;
  const height = fontSize + pad * 2;
  canvas.width = width;
  canvas.height = height;

  ctx.font = `600 ${fontSize}px Arial, sans-serif`;
  ctx.fillStyle = CABINET_STATUS_COLORS[statusKey] || CABINET_STATUS_COLORS.staged;
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, 16);
    ctx.fill();
  } else {
    ctx.fillRect(0, 0, width, height);
  }
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.fillText(shown, pad, height / 2 + 2);

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false })
  );

  // The model is re-centred right after it loads, so the group's cached world matrix can
  // still be one frame behind — measure with fresh matrices or the label lands far away.
  group.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z) || 1;
  const scale = (span * 0.55) / width;
  sprite.scale.set(width * scale, height * scale, 1);
  const center = box.getCenter(new THREE.Vector3());
  sprite.position.set(center.x, box.max.y + height * scale * 0.6, center.z);
  sprite.renderOrder = 5;
  return sprite;
}