/**
 * Builds a clean architectural three.js model straight from the stored scan data
 * (walls, doors, windows, openings, fixtures) so it works for a live LiDAR scan,
 * an imported scan JSON and the sample — no .usdz needed.
 *
 * Scan space maps 1:1 onto three.js: x across, y up, z into the room, and an
 * item's plan rotation turns it about the vertical axis (hence -deg about y).
 */
import * as THREE from "three";
import {
  direction,
  floorPolygon,
  itemSegment,
  objectColor,
  planRotationDegrees,
  METERS_TO_INCHES,
} from "@/lib/roomScanPlan";
import { markerWall } from "@/lib/roomScanMarkers";
import { buildMarkerModel } from "@/lib/roomScanMarker3d";

const RAD = Math.PI / 180;
const WALL_THICKNESS = 0.11;
const WALL_COLOR = "#e2e8f0";
const FLOOR_COLOR = "#eef2f6";
const DOOR_COLOR = "#f59e0b";
const WINDOW_COLOR = "#0ea5e9";
const OPENING_COLOR = "#94a3b8";
const HIGHLIGHT_HEX = 0xf97316;

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Items are stored with y at their center; a scan that leaves y at 0 sits on the floor. */
function centerY(item, height) {
  const y = num(item?.position?.y) ?? 0;
  const half = height / 2;
  return y >= half - 0.02 ? y : half;
}

function fixtureMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.06 });
}

/** Recognizable simple shapes, sized to the measured width / depth / height. */
function buildFixture(item) {
  const w = Math.max(num(item.widthMeters) ?? 0.6, 0.08);
  const d = Math.max(num(item.depthMeters) ?? 0.6, 0.08);
  const h = Math.max(num(item.heightMeters) ?? 0.9, 0.08);
  const category = String(item.category || "").toLowerCase().replace(/[\s_-]/g, "");
  const group = new THREE.Group();
  const body = fixtureMaterial(objectColor(item.category));

  const add = (bw, bh, bd, y, x = 0, z = 0, material = body) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };

  if (["stove", "oven", "cooktop", "range"].includes(category)) {
    add(w, h, d, 0);
    const dark = fixtureMaterial("#334155");
    const radius = Math.min(w, d) * 0.09;
    [[-w * 0.25, -d * 0.22], [w * 0.25, -d * 0.22], [-w * 0.25, d * 0.22], [w * 0.25, d * 0.22]].forEach(([x, z]) => {
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.012, 16), dark);
      burner.position.set(x, h / 2 + 0.006, z);
      group.add(burner);
    });
  } else if (category === "sink") {
    add(w, h, d, 0);
    add(w * 0.7, 0.05, d * 0.6, h / 2 + 0.01, 0, 0, fixtureMaterial("#334155"));
  } else if (["table", "desk"].includes(category)) {
    add(w, h * 0.1, d, h / 2 - h * 0.05);
    const leg = Math.min(w, d) * 0.07;
    [[-w / 2 + leg, -d / 2 + leg], [w / 2 - leg, -d / 2 + leg], [-w / 2 + leg, d / 2 - leg], [w / 2 - leg, d / 2 - leg]]
      .forEach(([x, z]) => add(leg, h * 0.9, leg, -h * 0.05, x, z));
  } else if (category === "chair") {
    add(w, h * 0.12, d, h / 2 - h * 0.06);
    add(w, h * 0.5, Math.min(d * 0.14, 0.08), h / 2 - h * 0.25, 0, -d / 2 + 0.04);
  } else if (["island", "cabinet", "storage", "counter", "countertop"].includes(category)) {
    add(w, h, d, 0);
    add(w + 0.02, 0.04, d + 0.02, h / 2 + 0.02, 0, 0, fixtureMaterial("#f1f5f9"));
  } else {
    add(w, h, d, 0);
  }

  return group;
}

export function buildRoomScan3D(scan) {
  const group = new THREE.Group();
  const items = new Map();
  const wallGroups = [];
  const furniture = [];

  const register = (key, object, anchor) => {
    let entry = items.get(key);
    if (!entry) {
      entry = { key, meshes: [], anchor: anchor.clone() };
      items.set(key, entry);
    }
    object.traverse((child) => {
      if (!child.isMesh) return;
      child.userData.key = key;
      if (child.material?.color) child.userData.baseColor = child.material.color.getHex();
      entry.meshes.push(child);
    });
  };

  const wallList = scan?.walls || [];
  const inserts = [
    ...(scan?.doors || []).map((item) => ({ item, kind: "doors" })),
    ...(scan?.windows || []).map((item) => ({ item, kind: "windows" })),
    ...(scan?.openings || []).map((item) => ({ item, kind: "openings" })),
  ];
  const ceilingInches = num(scan?.summary?.ceilingHeightInches) || 0;
  const fallbackHeight = ceilingInches > 0 ? ceilingInches / METERS_TO_INCHES : 2.6;

  // ---- floor ---------------------------------------------------------------
  const floorY = wallList.length
    ? Math.min(...wallList.map((wall) => {
      const height = num(wall.heightMeters) || fallbackHeight;
      return centerY(wall, height) - height / 2;
    }))
    : 0;

  const polygon = floorPolygon(scan);
  if (polygon.length >= 3) {
    const shape = new THREE.Shape();
    polygon.forEach((point, index) => {
      if (index === 0) shape.moveTo(point.x, -point.z);
      else shape.lineTo(point.x, -point.z);
    });
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: FLOOR_COLOR, roughness: 0.96, metalness: 0 })
    );
    floor.position.y = floorY - 0.002;
    group.add(floor);
  }

  // ---- walls, with each opening cut out of them ---------------------------
  const centers = [];
  wallList.forEach((wall) => {
    const width = num(wall.widthMeters) || 0;
    if (width < 0.05) return;
    const height = num(wall.heightMeters) || fallbackHeight;
    const cy = centerY(wall, height);
    const bottom = cy - height / 2;
    const top = cy + height / 2;
    const cx = num(wall.position?.x) || 0;
    const cz = num(wall.position?.z) || 0;
    const deg = planRotationDegrees(wall);
    const dir = direction(deg);
    const normal = { x: -dir.z, z: dir.x };
    centers.push({ x: cx, z: cz });

    const holes = [];
    inserts.forEach(({ item, kind }) => {
      const openingWidth = num(item.widthMeters) || 0;
      if (openingWidth < 0.05) return;
      const ox = num(item.position?.x) || 0;
      const oz = num(item.position?.z) || 0;
      const oDir = direction(planRotationDegrees(item));
      const parallel = Math.abs(dir.x * oDir.z - dir.z * oDir.x) < 0.35;
      const offset = Math.abs((ox - cx) * normal.x + (oz - cz) * normal.z);
      if (!parallel || offset > 0.35) return;
      const u = (ox - cx) * dir.x + (oz - cz) * dir.z;
      const u1 = Math.max(u - openingWidth / 2, -width / 2);
      const u2 = Math.min(u + openingWidth / 2, width / 2);
      if (u2 - u1 < 0.02) return;
      const openingHeight = num(item.heightMeters) || (kind === "doors" ? 2.03 : 1.2);
      const oCy = centerY(item, openingHeight);
      const y1 = Math.max(bottom, oCy - openingHeight / 2);
      const y2 = Math.min(top, oCy + openingHeight / 2);
      if (y2 - y1 < 0.02) return;
      holes.push({ u1, u2, y1, y2 });
    });
    holes.sort((a, b) => a.u1 - b.u1);

    // Solid runs beside each opening, plus the sill below and lintel above it
    const pieces = [];
    let cursor = -width / 2;
    holes.forEach((hole) => {
      if (hole.u1 - cursor > 0.02) pieces.push({ u1: cursor, u2: hole.u1, y1: bottom, y2: top });
      if (hole.y1 - bottom > 0.02) pieces.push({ u1: hole.u1, u2: hole.u2, y1: bottom, y2: hole.y1 });
      if (top - hole.y2 > 0.02) pieces.push({ u1: hole.u1, u2: hole.u2, y1: hole.y2, y2: top });
      cursor = Math.max(cursor, hole.u2);
    });
    if (width / 2 - cursor > 0.02) pieces.push({ u1: cursor, u2: width / 2, y1: bottom, y2: top });

    const wallObject = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
      color: WALL_COLOR,
      roughness: 0.9,
      metalness: 0,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
    });
    pieces.forEach((piece) => {
      const length = piece.u2 - piece.u1;
      const pieceHeight = piece.y2 - piece.y1;
      if (length < 0.02 || pieceHeight < 0.02) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, pieceHeight, WALL_THICKNESS), material);
      const uMid = (piece.u1 + piece.u2) / 2;
      mesh.position.set(cx + dir.x * uMid, (piece.y1 + piece.y2) / 2, cz + dir.z * uMid);
      mesh.rotation.y = -deg * RAD;
      wallObject.add(mesh);
    });
    group.add(wallObject);

    const key = `walls:${wall.id}`;
    register(key, wallObject, new THREE.Vector3(cx, cy, cz));
    wallGroups.push({
      key,
      center: { x: cx, z: cz },
      normal,
      meshes: wallObject.children,
      outward: normal,
    });
  });

  // ---- the door, window and opening inserts ------------------------------
  inserts.forEach(({ item, kind }) => {
    const width = num(item.widthMeters) || 0;
    if (width < 0.05) return;
    const isDoor = kind === "doors";
    const isWindow = kind === "windows";
    const height = num(item.heightMeters) || (isDoor ? 2.03 : 1.2);
    const cy = centerY(item, height);
    const x = num(item.position?.x) || 0;
    const z = num(item.position?.z) || 0;
    const material = new THREE.MeshStandardMaterial({
      color: isDoor ? DOOR_COLOR : isWindow ? WINDOW_COLOR : OPENING_COLOR,
      roughness: isDoor ? 0.55 : 0.3,
      metalness: 0,
      transparent: true,
      opacity: isDoor ? 0.92 : isWindow ? 0.34 : 0.16,
      depthWrite: isDoor,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, isDoor ? 0.05 : 0.03), material);
    mesh.position.set(x, cy, z);
    mesh.rotation.y = -planRotationDegrees(item) * RAD;
    group.add(mesh);
    register(`${kind}:${item.id}`, mesh, new THREE.Vector3(x, cy, z));
  });

  // ---- fixtures ----------------------------------------------------------
  (scan?.objects || []).forEach((item) => {
    const height = num(item.heightMeters) || 0.9;
    const cy = centerY(item, height);
    const x = num(item.position?.x) || 0;
    const z = num(item.position?.z) || 0;
    const fixture = buildFixture(item);
    fixture.position.set(x, cy, z);
    fixture.rotation.y = -planRotationDegrees(item) * RAD;
    group.add(fixture);
    furniture.push(fixture);
    register(`objects:${item.id}`, fixture, new THREE.Vector3(x, cy, z));
  });

  // ---- which side of each wall faces out of the room ---------------------
  const centroid = centers.length
    ? {
      x: centers.reduce((sum, point) => sum + point.x, 0) / centers.length,
      z: centers.reduce((sum, point) => sum + point.z, 0) / centers.length,
    }
    : { x: 0, z: 0 };
  wallGroups.forEach((wall) => {
    const toward = { x: centroid.x - wall.center.x, z: centroid.z - wall.center.z };
    const dot = toward.x * wall.normal.x + toward.z * wall.normal.z;
    wall.outward = dot > 0 ? { x: -wall.normal.x, z: -wall.normal.z } : wall.normal;
  });

  // ---- wall markers: outlets, switches, stub-outs -------------------------
  // Each one is placed from its wall's own geometry, on the room-facing face,
  // at the height off the floor that was recorded with it.
  const markers = [];
  (scan?.markers || []).forEach((marker) => {
    const found = markerWall(scan, marker);
    if (!found) return;
    const wall = found.wall;
    const width = num(wall.widthMeters) || 0;
    if (width < 0.05) return;
    const seg = itemSegment(wall);
    const height = num(wall.heightMeters) || fallbackHeight;
    const bottom = centerY(wall, height) - height / 2;
    const along = Math.min(Math.max((Number(marker.offset_in) || 0) / METERS_TO_INCHES, 0), width);
    const normal = { x: -seg.dir.z, z: seg.dir.x };
    const wallX = num(wall.position?.x) || 0;
    const wallZ = num(wall.position?.z) || 0;
    const toward = { x: centroid.x - wallX, z: centroid.z - wallZ };
    const sign = toward.x * normal.x + toward.z * normal.z > 0 ? 1 : -1;
    // The model's origin is the wall face, so it sits flush against the wall
    const face = WALL_THICKNESS / 2;
    const y = bottom + Math.max(Number(marker.height_in) || 0, 0) / METERS_TO_INCHES;

    const model = buildMarkerModel(marker);
    model.position.set(
      seg.x1 + seg.dir.x * along + normal.x * sign * face,
      y,
      seg.z1 + seg.dir.z * along + normal.z * sign * face
    );
    // +z of the model points out of the wall, so a wall whose room side is -z turns around
    model.rotation.y = -planRotationDegrees(wall) * RAD + (sign < 0 ? Math.PI : 0);
    // Tagged so a tap in the 3D view can open that marker's own edit form
    model.userData.markerId = String(marker.id);
    group.add(model);
    markers.push(model);
  });

  return { group, items, wallGroups, furniture, markers };
}

/** Shows or hides the wall markers on their own, whatever the furniture does. */
export function applyMarkers(state) {
  if (!state) return;
  const visible = state.showMarkers !== false;
  (state.markers || []).forEach((marker) => { marker.visible = visible; });
}

/**
 * Shows or hides the RoomPlan fixtures (cabinets, appliances, tables …) without
 * touching the room itself — walls, doors, windows and openings always stay.
 */
export function applyFurniture(state) {
  if (!state) return;
  const visible = state.showFurniture !== false;
  (state.furniture || []).forEach((fixture) => { fixture.visible = visible; });
}

/** Colours the selected item, and restores everything else. */
export function applySelection(state) {
  if (!state) return;
  state.items.forEach((entry, key) => {
    const selected = key === state.selectedKey;
    entry.meshes.forEach((mesh) => {
      const material = mesh.material;
      if (!material?.color) return;
      material.color.setHex(selected ? HIGHLIGHT_HEX : (mesh.userData.baseColor ?? 0xffffff));
      if (material.emissive) material.emissive.setHex(selected ? 0x3b1a05 : 0x000000);
    });
  });
  updateWallFade(state);
}

/** Walls between the camera and the room fade out, so the interior stays visible. */
export function updateWallFade(state) {
  if (!state?.camera) return;
  const camera = state.camera.position;
  state.wallGroups.forEach((wall) => {
    const dx = camera.x - wall.center.x;
    const dz = camera.z - wall.center.z;
    const outside = dx * wall.outward.x + dz * wall.outward.z > 0;
    const selected = wall.key === state.selectedKey;
    const opacity = selected ? 0.6 : outside ? 0.14 : 0.92;
    wall.meshes.forEach((mesh) => {
      mesh.material.opacity = opacity;
      mesh.material.depthWrite = opacity > 0.5;
    });
  });
}

/** Frames the whole room in the viewport, and is what the reset button calls. */
export function fitView(state) {
  if (!state?.model) return;
  const box = new THREE.Box3().setFromObject(state.model);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 0.6);
  const distance = (radius / Math.tan(((state.camera.fov * Math.PI) / 180) / 2)) * 1.15;

  state.camera.position.copy(
    center.clone().add(new THREE.Vector3(1, 0.75, 1).normalize().multiplyScalar(distance))
  );
  state.camera.near = Math.max(0.02, radius / 100);
  state.camera.far = radius * 40;
  state.camera.updateProjectionMatrix();
  state.controls.target.copy(center);
  state.controls.minDistance = radius * 0.25;
  state.controls.maxDistance = radius * 8;
  state.controls.update();
  updateWallFade(state);
}

/** Frees every geometry and material under a group. */
export function disposeGroup(group) {
  if (!group) return;
  group.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    const material = object.material;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else if (material) material.dispose();
  });
  group.clear();
}