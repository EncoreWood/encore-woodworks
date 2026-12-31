import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { RotateCcw } from "lucide-react";
import {
  applyFurniture,
  applyMarkers,
  applySelection,
  buildRoomScan3D,
  disposeGroup,
  fitView,
  updateWallFade,
} from "@/lib/roomScan3d";
import { itemDimensions, itemTitle } from "@/lib/roomScanModel";

const LISTS = ["walls", "doors", "windows", "openings", "objects"];

function keyOf(object) {
  let node = object;
  while (node) {
    if (node.userData?.key) return node.userData.key;
    node = node.parent;
  }
  return null;
}

function markerIdOf(object) {
  let node = object;
  while (node) {
    if (node.userData?.markerId) return node.userData.markerId;
    node = node.parent;
  }
  return null;
}

function isShown(object) {
  let node = object;
  while (node) {
    if (node.visible === false) return false;
    node = node.parent;
  }
  return true;
}

/**
 * The scan as a 3D architectural model: orbit, zoom and pan with mouse or touch,
 * tap anything to select it in the measurements list, and the selected item is
 * highlighted with its name and measurements floating beside it.
 */
export default function RoomScan3DViewer({
  scan,
  selectedKey,
  onSelect,
  showFurniture = true,
  showMarkers = true,
  onMarkerTap,
}) {
  const mountRef = useRef(null);
  const labelRef = useRef(null);
  const stateRef = useRef(null);
  const scanRef = useRef(scan);
  const onSelectRef = useRef(onSelect);
  const onMarkerTapRef = useRef(onMarkerTap);

  // Only a real dimension / position change rebuilds the model, so locking or
  // noting an item leaves the camera where the user left it.
  const signature = useMemo(
    () => JSON.stringify({
      items: LISTS.map((kind) => (scan?.[kind] || []).map((item) => [
        item.id,
        item.widthMeters,
        item.heightMeters,
        item.depthMeters,
        item.position?.x,
        item.position?.y,
        item.position?.z,
        item.rotationYDegrees,
      ])),
      markers: (scan?.markers || []).map((marker) => [
        marker.id,
        marker.type,
        marker.wall_id,
        marker.wall_index,
        marker.offset_in,
        marker.height_in,
        marker.gang,
        marker.valves,
        marker.pipe_size_in,
      ]),
    }),
    [scan]
  );

  const selected = useMemo(() => {
    if (!selectedKey) return null;
    const split = selectedKey.indexOf(":");
    if (split < 0) return null;
    const kind = selectedKey.slice(0, split);
    const id = selectedKey.slice(split + 1);
    const list = scan?.[kind] || [];
    const index = list.findIndex((item) => String(item.id) === id);
    if (index < 0) return null;
    const item = list[index];
    return {
      title: itemTitle(kind, item, index),
      dimensions: itemDimensions(kind, item),
      notes: item.notes || "",
    };
  }, [scan, selectedKey]);

  useEffect(() => { scanRef.current = scan; }, [scan]);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onMarkerTapRef.current = onMarkerTap; }, [onMarkerTap]);

  // Scene, camera, lights and controls live for as long as the viewer is open
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.05, 500);
    camera.position.set(4, 4, 4);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb6c2d1, 1.15));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.4);
    fillLight.position.set(-8, 5, -7);
    scene.add(fillLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    const model = new THREE.Group();
    scene.add(model);

    const state = {
      scene,
      camera,
      renderer,
      controls,
      model,
      items: new Map(),
      wallGroups: [],
      furniture: [],
      markers: [],
      showFurniture: true,
      showMarkers: true,
      selectedKey: null,
    };
    stateRef.current = state;

    const raycaster = new THREE.Raycaster();
    const pointer = { x: 0, y: 0, moved: false };

    const handleDown = (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.moved = false;
    };
    const handleMove = (event) => {
      if (Math.abs(event.clientX - pointer.x) + Math.abs(event.clientY - pointer.y) > 8) pointer.moved = true;
    };
    const handleUp = (event) => {
      if (pointer.moved) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      raycaster.setFromCamera(
        new THREE.Vector2(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1
        ),
        camera
      );
      const hits = raycaster.intersectObjects(model.children, true).filter((hit) => isShown(hit.object));
      // Hidden furniture is not pickable, so a tap goes through to what is behind it
      const pickable = state.showFurniture === false
        ? hits.filter((hit) => !String(keyOf(hit.object) || "").startsWith("objects:"))
        : hits;
      // A marker is tiny and sits on a wall, so a tap on it opens its edit form
      // even when the faded walls facing away sit between it and the camera.
      const markerHit = pickable.find((hit) => markerIdOf(hit.object));
      if (markerHit) {
        const inFront = pickable.slice(0, pickable.indexOf(markerHit));
        const onlyWalls = inFront.every((hit) => String(keyOf(hit.object) || "").startsWith("walls:"));
        if (onlyWalls) {
          onMarkerTapRef.current?.(markerIdOf(markerHit.object));
          return;
        }
      }
      const key = pickable.length ? keyOf(pickable[0].object) : null;
      onSelectRef.current?.(key && key === state.selectedKey ? null : key);
    };

    renderer.domElement.addEventListener("pointerdown", handleDown);
    renderer.domElement.addEventListener("pointermove", handleMove);
    renderer.domElement.addEventListener("pointerup", handleUp);

    const onControlsChange = () => updateWallFade(state);
    controls.addEventListener("change", onControlsChange);

    let frame = 0;
    const projected = new THREE.Vector3();
    const render = () => {
      frame = requestAnimationFrame(render);
      controls.update();
      renderer.render(scene, camera);

      const label = labelRef.current;
      if (label) {
        const entry = state.selectedKey ? state.items.get(state.selectedKey) : null;
        if (entry) {
          projected.copy(entry.anchor).project(camera);
          if (projected.z < 1) {
            const x = (projected.x * 0.5 + 0.5) * renderer.domElement.clientWidth;
            const y = (-projected.y * 0.5 + 0.5) * renderer.domElement.clientHeight;
            label.style.transform = `translate(-50%, -130%) translate(${x}px, ${y}px)`;
            label.style.visibility = "visible";
          } else {
            label.style.visibility = "hidden";
          }
        }
      }
    };
    render();

    const resize = () => {
      const nextWidth = container.clientWidth;
      const nextHeight = container.clientHeight;
      if (!nextWidth || !nextHeight) return;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handleDown);
      renderer.domElement.removeEventListener("pointermove", handleMove);
      renderer.domElement.removeEventListener("pointerup", handleUp);
      controls.removeEventListener("change", onControlsChange);
      controls.dispose();
      disposeGroup(model);
      scene.clear();
      renderer.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, []);

  // Rebuild the model whenever a measured dimension or position changes
  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    disposeGroup(state.model);
    const built = buildRoomScan3D(scanRef.current);
    state.model.add(built.group);
    state.items = built.items;
    state.wallGroups = built.wallGroups;
    state.furniture = built.furniture;
    state.markers = built.markers;
    applyFurniture(state);
    applyMarkers(state);
    applySelection(state);
    fitView(state);
  }, [signature]);

  // Showing or hiding furniture only changes visibility, so the camera stays put
  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    state.showFurniture = showFurniture;
    applyFurniture(state);
  }, [showFurniture, signature]);

  // Markers are their own layer: hiding the furniture leaves them on the walls
  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    state.showMarkers = showMarkers;
    applyMarkers(state);
  }, [showMarkers, signature]);

  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    state.selectedKey = selectedKey;
    applySelection(state);
  }, [selectedKey, signature]);

  return (
    <div className="relative h-full w-full bg-slate-100">
      <div ref={mountRef} className="absolute inset-0" />

      {selected && (
        <div
          ref={labelRef}
          className="pointer-events-none absolute left-0 top-0 z-10 max-w-[180px] rounded-lg border border-amber-300 bg-white/95 px-2 py-1 shadow-md"
          style={{ visibility: "hidden" }}
        >
          <p className="text-[11px] font-bold text-slate-900 truncate">{selected.title}</p>
          <p className="text-[10px] text-slate-600">{selected.dimensions}</p>
          {selected.notes && <p className="text-[10px] italic text-slate-500 truncate">{selected.notes}</p>}
        </div>
      )}

      <button
        type="button"
        onClick={() => fitView(stateRef.current)}
        title="Reset view"
        aria-label="Reset view"
        className="absolute top-2 right-2 z-10 flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-600 shadow-sm hover:bg-slate-100 hover:text-slate-900"
      >
        <RotateCcw className="w-4 h-4" />
      </button>

      <p className="pointer-events-none absolute bottom-1.5 left-2 z-10 text-[10px] text-slate-400">
        Drag to orbit · Pinch or scroll to zoom · Two-finger drag to pan
      </p>
    </div>
  );
}