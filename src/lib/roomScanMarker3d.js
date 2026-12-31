/**
 * Procedural, real-world-size three.js models for the wall markers on a room
 * scan: the outlets, switches, stub-outs and valves a LiDAR scanner cannot see.
 *
 * Each model is built in inches (a real cover plate really is 2.75 × 4.5 in) and
 * converted to metres, so it reads at true scale in the 3D room. The group's
 * origin is the wall surface with +z pointing out of the wall, so the caller can
 * drop it straight onto the wall at the marker's saved offset and height.
 */
import * as THREE from "three";
import { METERS_TO_INCHES } from "@/lib/roomScanPlan";

const IN = 1 / METERS_TO_INCHES;

const WHITE = "#f8fafc";
const WHITE_SHADE = "#e6ecf3";
const SLOT = "#1f2937";
const BRASS = "#bd8f47";
const PVC = "#b7bcc2";
const IRON = "#2f3337";
const YELLOW = "#e8b414";
const NEUTRAL = "#cbd5e1";

const paint = (color, { roughness = 0.6, metalness = 0, glow = 0 } = {}) => {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  // A little self-illumination keeps the white plates reading clearly white
  // against the grey wall, even on a face the room lights don't reach.
  if (glow > 0) {
    material.emissive = new THREE.Color(color);
    material.emissiveIntensity = glow;
  }
  return material;
};

/** A box sized in inches, placed by its centre. */
function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * IN, h * IN, d * IN), material);
  mesh.position.set(x * IN, y * IN, z * IN);
  return mesh;
}

/** A cylinder sized in inches; axis "z" points out of the wall, "y" is upright. */
function tube(radius, length, material, { axis = "z", segments = 24, open = false, x = 0, y = 0, z = 0 } = {}) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * IN, radius * IN, length * IN, segments, 1, open),
    material
  );
  if (axis === "z") mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x * IN, y * IN, z * IN);
  return mesh;
}

/** Standard duplex receptacle on a 2.75 × 4.5 in cover plate. */
function outletModel() {
  const group = new THREE.Group();
  const plate = paint(WHITE, { roughness: 0.52, glow: 0.34 });
  const face = paint(WHITE_SHADE, { roughness: 0.48, glow: 0.24 });
  const slot = paint(SLOT, { roughness: 0.9 });

  group.add(box(2.75, 4.5, 0.09, plate, 0, 0, 0.045));
  group.add(box(1.34, 2.66, 0.06, face, 0, 0, 0.12));

  [-0.66, 0.66].forEach((centre) => {
    [-0.17, 0.17].forEach((x) => {
      group.add(box(0.13, 0.62, 0.03, slot, x, centre + 0.12, 0.155));
    });
    group.add(tube(0.085, 0.03, slot, { x: 0, y: centre - 0.4, z: 0.155, segments: 12 }));
  });
  return group;
}

/** Decora rocker switch: 1, 2 or 3 gang on one plate. */
function switchModel(gang) {
  const count = [1, 2, 3].includes(Number(gang)) ? Number(gang) : 1;
  const plateWidth = { 1: 2.75, 2: 4.57, 3: 6.38 }[count];
  const group = new THREE.Group();
  const plate = paint(WHITE, { roughness: 0.5, glow: 0.34 });
  const frame = paint(WHITE_SHADE, { roughness: 0.55, glow: 0.24 });
  const rocker = paint("#fdfefe", { roughness: 0.4, glow: 0.3 });

  group.add(box(plateWidth, 4.5, 0.09, plate, 0, 0, 0.045));
  const spacing = plateWidth / count;
  for (let index = 0; index < count; index += 1) {
    const x = (index - (count - 1) / 2) * spacing;
    group.add(box(1.72, 3.1, 0.05, frame, x, 0, 0.11));
    group.add(box(1.34, 2.62, 0.12, rocker, x, 0, 0.17));
  }
  return group;
}

/** Hot / cold angle-stop valves: brass body, stub out of the wall, oval handle. */
function waterModel(valves) {
  const group = new THREE.Group();
  const brass = paint(BRASS, { roughness: 0.32, metalness: 0.85 });
  const positions = valves === "single" ? [0] : [-4, 4];

  positions.forEach((x) => {
    group.add(tube(0.26, 0.95, brass, { x, z: 0.48 }));
    group.add(tube(0.36, 0.5, brass, { x, z: 1.15, segments: 6 }));
    group.add(tube(0.3, 0.14, brass, { x, z: 1.42, segments: 18 }));
    const handle = tube(0.3, 0.13, brass, { x, z: 1.52, segments: 18 });
    handle.scale.set(1.4, 1, 1.9);
    group.add(handle);
  });
  return group;
}

/** Grey PVC drain stub: an open pipe standing out of the wall. */
function drainModel(sizeIn) {
  const radius = (Number(sizeIn) === 2 ? 2 : 1.5) / 2;
  const length = 3;
  const group = new THREE.Group();
  const pvc = paint(PVC, { roughness: 0.62 });
  pvc.side = THREE.DoubleSide;
  const shade = paint("#3d444d", { roughness: 0.92 });

  group.add(tube(radius, length, pvc, { z: length / 2, segments: 28, open: true }));

  const rim = new THREE.Mesh(
    new THREE.RingGeometry((radius - 0.11) * IN, radius * IN, 28),
    new THREE.MeshStandardMaterial({ color: PVC, roughness: 0.6, side: THREE.DoubleSide })
  );
  rim.position.z = length * IN;
  group.add(rim);

  const inside = new THREE.Mesh(new THREE.CircleGeometry((radius - 0.11) * IN, 28), shade);
  inside.position.z = (length - 1.7) * IN;
  group.add(inside);
  return group;
}

/** Black-iron gas stub with a yellow-handled shutoff valve. */
function gasModel() {
  const group = new THREE.Group();
  const iron = paint(IRON, { roughness: 0.55, metalness: 0.55 });
  const yellow = paint(YELLOW, { roughness: 0.45, metalness: 0.15 });

  group.add(tube(0.375, 2.4, iron, { z: 1.2 }));
  group.add(tube(0.55, 0.95, iron, { z: 1.5, segments: 6 }));
  group.add(tube(0.13, 0.5, yellow, { axis: "y", y: 0.55, z: 1.5, segments: 12 }));
  group.add(box(0.15, 1.05, 0.11, yellow, 0, 1.05, 1.5));
  return group;
}

/** Round white box / junction plate, as a ceiling or wall box cover. */
function lightModel() {
  const group = new THREE.Group();
  const plate = paint("#fbfdff", { roughness: 0.5, glow: 0.32 });
  const lens = paint(WHITE_SHADE, { roughness: 0.55, glow: 0.2 });

  group.add(tube(2, 0.32, plate, { z: 0.16, segments: 32 }));
  group.add(tube(1.5, 0.1, lens, { z: 0.34, segments: 32 }));
  return group;
}

/** A plain small plate for anything else noted on the wall. */
function blankModel() {
  const group = new THREE.Group();
  group.add(box(2, 3, 0.09, paint(NEUTRAL, { roughness: 0.6 }), 0, 0, 0.045));
  return group;
}

/** The three.js group for one stored marker, sized and shaped by its own options. */
export function buildMarkerModel(marker) {
  const type = marker?.type;
  if (type === "outlet") return outletModel();
  if (type === "switch") return switchModel(marker?.gang);
  if (type === "water") return waterModel(marker?.valves);
  if (type === "drain") return drainModel(marker?.pipe_size_in);
  if (type === "gas") return gasModel();
  if (type === "light") return lightModel();
  return blankModel();
}