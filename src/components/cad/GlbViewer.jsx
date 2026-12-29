import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, ChevronsLeft, Home, X } from "lucide-react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import VisibilityPanel from "./VisibilityPanel";
import ViewerToolbar from "./ViewerToolbar";
import CabinetSidePanel from "./CabinetSidePanel";
import RoomSidePanel from "./RoomSidePanel";
import HiddenObjectsMenu from "./HiddenObjectsMenu";
import useRoomCabinetLinks from "./useRoomCabinetLinks";
import {
  resolveCabinetRoot,
  cabinetForMesh,
  cabinetKeyFor,
  cabinetNameFor,
  makeCabinetLabel,
  cabinetParts,
} from "./modelCabinet";
import { CABINET_LAYERS, layerForPart } from "./cabinetLayers";
import {
  modelObjectKey,
  loadDeletedObjects,
  saveDeletedObjects,
  applyDeletedObjects,
  isVisibleInTree,
  deleteTargetFor,
} from "@/lib/hiddenModelObjects";
import useIsPhone from "@/hooks/useIsPhone";
import { base44 } from "@/api/base44Client";
import { cabinetStatusKey } from "@/lib/cabinetStatus";

function GlbViewerInner({ file, onClose, projectId, projectName, roomName, focusCabinetKey, cardProps }) {
  const rootRef = useRef(null);
  const mountRef = useRef(null);
  const controlsRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const [mode, setMode] = useState("orbit");
  const [loading, setLoading] = useState(true);
  const [isIPad, setIsIPad] = useState(false);
  const isPhone = useIsPhone();
  const [showVisibility, setShowVisibility] = useState(false);
  const [pickedObject, setPickedObject] = useState(null); // { mesh, name, screenX, screenY }
  const [hiddenObjects, setHiddenObjects] = useState([]);  // array of { mesh, name }

  // Objects removed from this model for good — remembered per model, so the ceiling is
  // gone every time this model is opened again. Restorable from the Deleted list.
  const modelKey = useMemo(
    () => modelObjectKey({ projectId, roomName, file }),
    [projectId, roomName, file?.name, file?.url]
  );
  const [deletedNames, setDeletedNames] = useState(() => loadDeletedObjects(modelKey));
  const deletedRef = useRef(deletedNames);
  useEffect(() => { deletedRef.current = deletedNames; }, [deletedNames]);
  useEffect(() => { setDeletedNames(loadDeletedObjects(modelKey)); }, [modelKey]);

  // Cabinet side panel: staff only, and only when a room's model is opened with its
  // project and room context (the client portal never passes them).
  const cabinetMode = !!projectId && !!roomName;
  const [selectedCabinet, setSelectedCabinet] = useState(null); // { group, key, name }
  // Picking a cabinet only highlights it; its info opens from its own button, so the
  // model stays in view while you tap around the room.
  const [cabinetPanelOpen, setCabinetPanelOpen] = useState(false);
  const [cabinetsReady, setCabinetsReady] = useState(0);
  // The room panel sits where the cabinet panel does while no cabinet is picked.
  // On a phone it starts collapsed behind a small Room button, keeping the model full width.
  const [roomPanelOpen, setRoomPanelOpen] = useState(!isPhone);

  // Cabinet-only view: the selected cabinet on its own, with its doors off and its
  // parts pulled apart.
  const [isolate, setIsolate] = useState(false);
  // Cabinet name labels can be turned off so the room is easier to read;
  // tapping a cabinet still selects it and opens its panel.
  const [showCabinetNames, setShowCabinetNames] = useState(true);
  const [explode, setExplode] = useState(0);
  const [partCount, setPartCount] = useState(0);
  const [partList, setPartList] = useState([]);   // [{ index, name, layer }]
  const [hiddenLayers, setHiddenLayers] = useState([]);
  const partsRef = useRef({ container: null, parts: [] });
  const modelRef = useRef(null);
  const [portalContainer, setPortalContainer] = useState(null);
  const cabinetsRef = useRef(null);         // node whose direct children are the cabinets
  const cabinetMetaRef = useRef(new Map()); // group -> { key, name }
  const keyToGroupRef = useRef(new Map());  // key -> group
  const highlightRef = useRef(null);
  const labelsRef = useRef([]);
  const { links, cardsById, reload: reloadLinks } = useRoomCabinetLinks({ projectId, roomName, enabled: cabinetMode });

  // Where each cabinet really is: open missing / pickup items point at cards, and the
  // room itself is signed off once it is installed. The label colour follows that.
  const [openItemCardIds, setOpenItemCardIds] = useState(() => new Set());
  const [roomInstalled, setRoomInstalled] = useState(false);
  useEffect(() => {
    if (!cabinetMode) return;
    let alive = true;
    const sameRoom = (name) => (name || "").trim().toLowerCase() === (roomName || "").trim().toLowerCase();
    Promise.all([
      base44.entities.MissingItem.filter({ project_id: projectId }),
      base44.entities.PickupItem.filter({ project_id: projectId }),
      base44.entities.Project.get(projectId),
    ])
      .then(([missing, pickup, project]) => {
        if (!alive) return;
        const ids = new Set();
        (missing || []).forEach((row) => {
          const done = ["Completed", "Resolved"].includes(row.status);
          if (!row.archived && !done && row.production_item_id && sameRoom(row.room_name)) ids.add(row.production_item_id);
        });
        (pickup || []).forEach((row) => {
          if (!row.archived && (row.stage || row.status) !== "resolved" && row.production_item_id && sameRoom(row.room_name)) {
            ids.add(row.production_item_id);
          }
        });
        setOpenItemCardIds(ids);
        const room = (project?.rooms || []).find((r) => sameRoom(r.room_name));
        setRoomInstalled(!!room?.completed);
      })
      .catch((err) => console.error("Cabinet status load failed:", err));
    return () => { alive = false; };
  }, [cabinetMode, projectId, roomName]);

  // The card form opened from the panel must sit above this full-screen viewer,
  // so it is portalled inside it rather than into <body>.
  useEffect(() => { setPortalContainer(rootRef.current); }, []);

  // Detect a real iPad on mount. iPhone user agents also carry "like Mac OS X",
  // so a phone must never be mistaken for an iPad and get the iPad offsets.
  useEffect(() => {
    const ua = navigator.userAgent || "";
    const isPhoneUa = /iPhone|iPod/.test(ua);
    const iPad = !isPhoneUa && (/iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    setIsIPad(iPad);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth;
    const h = container.clientHeight;

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0xf0f0f0);

    // Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(5, 10, 7);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.6);
    fillLight.position.set(-5, -2, -5);
    scene.add(fillLight);

    // Camera
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.01, 100000);
    camera.position.set(5, 4, 6);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    // Controls — always orbit by default on both mouse and touch
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controlsRef.current = controls;

    // Load GLB
    const loader = new GLTFLoader();
    loader.load(
      file.url,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        model.position.sub(center);
        modelRef.current = model;
        scene.add(model);

        // Every direct child of the model's assembly node is one selectable cabinet
        const cabinetRoot = resolveCabinetRoot(gltf);
        cabinetsRef.current = cabinetRoot;
        const meta = new Map();
        const byKey = new Map();
        if (cabinetRoot) {
          cabinetRoot.children.forEach((group, index) => {
            const info = { key: cabinetKeyFor(group, gltf, index), name: cabinetNameFor(group, index) };
            meta.set(group, info);
            byKey.set(info.key, group);
          });
        }
        cabinetMetaRef.current = meta;
        keyToGroupRef.current = byKey;
        // Objects removed from this model earlier stay removed
        applyDeletedObjects(model, deletedRef.current);
        setSelectedCabinet(null);
        setCabinetsReady((n) => n + 1);

        camera.position.set(maxDim * 1.5, maxDim * 0.8, maxDim * 1.5);
        camera.lookAt(0, 0, 0);
        controls.target.set(0, 0, 0);
        controls.update();
        setLoading(false);
      },
      undefined,
      (err) => {
        console.error("GLB load error:", err);
        setLoading(false);
      }
    );

    // Animate
    let animId;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Resize
    const onResize = () => {
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw === 0 || nh === 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      cabinetsRef.current = null;
      modelRef.current = null;
      cabinetMetaRef.current = new Map();
      keyToGroupRef.current = new Map();
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [file.url]);

  // Apply mode to controls
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    if (mode === "pick") {
      c.enabled = false;
    } else {
      c.enabled = true;
      if (mode === "orbit") {
        c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
        c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
      } else if (mode === "pan") {
        c.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
        c.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
      } else if (mode === "zoom") {
        c.mouseButtons = { LEFT: THREE.MOUSE.DOLLY, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
        c.touches = { ONE: THREE.TOUCH.DOLLY_PAN, TWO: THREE.TOUCH.DOLLY_PAN };
      }
    }
  }, [mode]);

  // Outline the selected cabinet
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !selectedCabinet?.group) return;
    const helper = new THREE.BoxHelper(selectedCabinet.group, 0x2563eb);
    helper.material.depthTest = false;
    scene.add(helper);
    highlightRef.current = helper;
    return () => {
      scene.remove(helper);
      helper.geometry.dispose();
      helper.material.dispose();
      if (highlightRef.current === helper) highlightRef.current = null;
    };
  }, [selectedCabinet]);

  // Small labels naming the card attached to each cabinet that has one
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    labelsRef.current.forEach((sprite) => {
      scene.remove(sprite);
      sprite.material.map?.dispose();
      sprite.material.dispose();
    });
    labelsRef.current = [];
    if (!cabinetMode || isolate || !showCabinetNames) return;

    const byKey = keyToGroupRef.current;
    const seen = new Set();
    links.forEach((link) => {
      if (seen.has(link.cabinet_key)) return;
      const group = byKey.get(link.cabinet_key);
      const card = cardsById[link.production_item_id];
      if (!group || !card) return;
      seen.add(link.cabinet_key);
      const status = cabinetStatusKey({
        card,
        hasOpenItem: openItemCardIds.has(card.id),
        installed: roomInstalled,
      });
      const sprite = makeCabinetLabel(card.name, group, status);
      if (!sprite) return;
      scene.add(sprite);
      labelsRef.current.push(sprite);
    });
  }, [cabinetMode, links, cardsById, cabinetsReady, isolate, openItemCardIds, roomInstalled, showCabinetNames]);

  // Opened from a production card: land on that card's cabinet and frame it, so its
  // place in the room is obvious instead of hunting for it in the model.
  useEffect(() => {
    if (!focusCabinetKey) return;
    const group = keyToGroupRef.current.get(focusCabinetKey);
    const info = group ? cabinetMetaRef.current.get(group) : null;
    if (!info) return;
    setSelectedCabinet({ group, key: info.key, name: info.name });
    setCabinetPanelOpen(true);

    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const reach = Math.max(box.getSize(new THREE.Vector3()).length(), 1);
    controls.target.copy(center);
    camera.position.set(center.x + reach * 1.4, center.y + reach * 0.8, center.z + reach * 1.4);
    camera.lookAt(center);
    controls.update();
  }, [focusCabinetKey, cabinetsReady]);

  // Tapping a task or item in the room panel highlights that cabinet and opens its
  // info, since the tap was aimed at the cabinet rather than the room.
  const selectCabinetByKey = (key) => {
    const group = keyToGroupRef.current.get(key);
    const info = group ? cabinetMetaRef.current.get(group) : null;
    if (!info) return;
    setSelectedCabinet({ group, key: info.key, name: info.name });
    setCabinetPanelOpen(true);
  };

  // Frame one object in the camera — the cabinet in cabinet-only view, the whole room on the way out.
  // On a phone the cabinet sheet covers the lower part of the canvas, so the framed
  // view is pulled back and lifted into the band that stays visible above it.
  const frameObject = (object) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!object || !camera || !controls) return;
    const lift = isPhone && cabinetMode && cabinetPanelOpen ? 0.72 : 0;
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const reach = Math.max(box.getSize(new THREE.Vector3()).length(), 0.5);
    const spread = (reach * 1.1) / Math.max(0.25, 1 - lift);
    controls.target.copy(center);
    camera.position.set(center.x + spread, center.y + spread * 0.64, center.z + spread);
    camera.lookAt(center);
    controls.update();
    if (lift > 0) {
      const distance = camera.position.distanceTo(controls.target);
      const viewHeight = 2 * distance * Math.tan((camera.fov * Math.PI) / 360);
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(camera.quaternion);
      const shift = down.multiplyScalar((viewHeight * lift) / 2);
      camera.position.add(shift);
      controls.target.add(shift);
      controls.update();
    }
  };

  // Capture the selected cabinet's movable parts and its doors
  useEffect(() => {
    const group = selectedCabinet?.group;
    const { container, parts } = cabinetParts(group);
    partsRef.current = { container, parts };
    const list = parts.map(({ node }, index) => ({
      index,
      name: node.name || `Part ${index + 1}`,
      layer: layerForPart(node),
    }));
    setPartList(list);
    setPartCount(parts.length);
    setIsolate(false);
    setExplode(0);
    setHiddenLayers([]);
    parts.forEach(({ node, base }) => { node.position.copy(base); node.visible = true; });
  }, [selectedCabinet?.key, cabinetsReady]);

  // Cabinet-only view: the rest of the room steps aside and this cabinet is framed
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    const group = selectedCabinet?.group;
    if (isolate && group) {
      // Hide everything except the branch of the model that holds this cabinet
      let node = group;
      while (node && node !== model) {
        const parent = node.parent;
        if (!parent) break;
        parent.children.forEach((child) => { if (child !== node) child.visible = false; });
        node = parent;
      }
      frameObject(group);
    } else {
      model.traverse((obj) => { if (obj !== model) obj.visible = true; });
      hiddenObjects.forEach((obj) => { obj.mesh.visible = false; });
      applyDeletedObjects(model, deletedRef.current);
    }
  }, [isolate, selectedCabinet?.key, cabinetsReady, hiddenObjects]);

  // Keep the scene matching the Deleted list (also covers a model loaded before it)
  useEffect(() => {
    applyDeletedObjects(modelRef.current, deletedNames);
  }, [deletedNames, cabinetsReady]);

  // Layers: every part of a switched-off layer disappears from the cabinet
  useEffect(() => {
    partsRef.current.parts.forEach(({ node }, index) => {
      node.visible = !hiddenLayers.includes(partList[index]?.layer);
    });
  }, [partList, hiddenLayers, selectedCabinet?.key, cabinetsReady, hiddenObjects]);

  // The layers this cabinet actually has, in shop order, with how many parts each holds
  const layers = useMemo(() => {
    const counts = new Map();
    partList.forEach(({ layer }) => counts.set(layer, (counts.get(layer) || 0) + 1));
    return CABINET_LAYERS
      .filter((layer) => counts.get(layer.key))
      .map((layer) => ({ ...layer, count: counts.get(layer.key) }));
  }, [partList]);

  // Explode: every part slides away from the cabinet's centre — 0 is assembled
  useEffect(() => {
    const { container, parts } = partsRef.current;
    if (!container || parts.length < 2) return;
    parts.forEach(({ node, base }) => node.position.copy(base));
    container.updateMatrixWorld(true);
    if (!explode) return;
    const box = new THREE.Box3().setFromObject(container);
    const center = container.worldToLocal(box.getCenter(new THREE.Vector3()));
    const span = Math.max(box.getSize(new THREE.Vector3()).length(), 0.1);
    parts.forEach(({ node, base }) => {
      // Where the part really sits — many exports bake the geometry in place and
      // leave every node at the origin, so the node's own position says nothing.
      const partBox = new THREE.Box3().setFromObject(node);
      const dir = container.worldToLocal(partBox.getCenter(new THREE.Vector3())).sub(center);
      if (dir.lengthSq() < 1e-6) return;
      node.position.copy(base).add(dir.normalize().multiplyScalar(explode * span * 1.8));
    });
  }, [explode, selectedCabinet?.key, cabinetsReady]);

  const toggleLayer = (key) => {
    setHiddenLayers((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  // Tap/click to select. Pick mode selects on release; Orbit mode only selects on a
  // tap, so rotating or pinching the model never opens the panel.
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let down = null;
    let pointers = 0;
    let tapped = false;

    const pick = (e) => {
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!scene || !camera) return;

      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const meshes = [];
      scene.traverse(obj => { if (obj.isMesh && isVisibleInTree(obj)) meshes.push(obj); });
      const hits = raycaster.intersectObjects(meshes, false);

      if (hits.length === 0) {
        if (cabinetMode) { setSelectedCabinet(null); setCabinetPanelOpen(false); }
        else setPickedObject(null);
        return;
      }

      const mesh = hits[0].object;

      if (cabinetMode) {
        // Selecting means the whole cabinet, never the single part that was clicked
        const group = cabinetForMesh(mesh, cabinetsRef.current) || mesh;
        const info = cabinetMetaRef.current.get(group) || {
          key: `mesh|${group.name || mesh.name || "part"}`,
          name: group.name || mesh.name || "Cabinet",
        };
        setSelectedCabinet({ group, key: info.key, name: info.name });
        setCabinetPanelOpen(false);
        setPickedObject(null);
        return;
      }

      const name = mesh.name || mesh.parent?.name || "Object";
      setPickedObject({ mesh, name, screenX: e.clientX, screenY: e.clientY });
    };

    const onPointerDown = (e) => {
      pointers += 1;
      down = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e) => {
      pointers = Math.max(0, pointers - 1);
      const start = down;
      down = null;
      // Part of a two-finger pinch/pan, or a drag that rotated the model — never a selection
      if (!start || pointers > 0) { tapped = false; return; }
      tapped = Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 8;
    };

    // Select on the tap's own click, never on pointerup: the panel opens the instant a
    // cabinet is picked, and the click that ends the same tap would otherwise land on
    // whatever button is under the finger by then (hiding the cabinet instead of
    // showing its cards).
    const onClick = (e) => {
      if (!tapped) return;
      tapped = false;
      if (mode === "pick" || cabinetMode) pick(e);
    };

    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointerup", onPointerUp);
    container.addEventListener("click", onClick);
    return () => {
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointerup", onPointerUp);
      container.removeEventListener("click", onClick);
    };
  }, [mode, cabinetMode]);

  // Removing an object for good: it leaves this model for every future visit, until it
  // is put back from the Deleted list. The model file itself is never changed.
  const deleteObject = (mesh) => {
    const model = modelRef.current;
    if (!mesh || !model) return;
    const target = deleteTargetFor(mesh, { model, cabinetRoot: cabinetsRef.current });
    const name = target?.name || "";
    if (!target || !name) return;
    target.visible = false;
    setHiddenObjects((prev) => prev.filter((o) => o.mesh !== target && o.name !== name));
    setPickedObject(null);
    setDeletedNames((prev) => {
      if (prev.includes(name)) return prev;
      const next = [...prev, name];
      saveDeletedObjects(modelKey, next);
      return next;
    });
  };

  const restoreObject = (name) => {
    const model = modelRef.current;
    if (model) model.traverse((obj) => { if (obj.name === name) obj.visible = true; });
    setDeletedNames((prev) => {
      const next = prev.filter((n) => n !== name);
      saveDeletedObjects(modelKey, next);
      return next;
    });
  };

  // Hiding a cabinet hides its whole group, and it stays restorable from the list
  const hideSelectedCabinet = () => {
    if (!selectedCabinet?.group) return;
    selectedCabinet.group.visible = false;
    setHiddenObjects(prev => [...prev, { mesh: selectedCabinet.group, name: selectedCabinet.name }]);
    setSelectedCabinet(null);
    setCabinetPanelOpen(false);
  };

  // On a phone the cabinet sheet, or the room sheet, owns the bottom of the screen,
  // so the docked toolbar steps out of its way instead of sitting on top of it.
  const hideToolbar = isPhone && cabinetMode && (cabinetPanelOpen || roomPanelOpen);

  return (
    <div
      ref={rootRef}
      className="fixed"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        display: "flex",
        flexDirection: "column",
        background: "#f0f0f0",
        overflow: "hidden",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 16px",
          background: "white",
          borderBottom: "1px solid #e2e8f0",
          boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 14, color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 300 }}>
          {file.name}
        </span>
        <span style={{ fontSize: 12, color: "#94a3b8" }} className="hidden sm:block">
          Left-drag rotate · Right-drag pan · Scroll zoom
        </span>
        <button
          onClick={onClose}
          style={{ padding: "6px", borderRadius: 8, border: "none", background: "transparent", cursor: "pointer", color: "#64748b", display: "flex", alignItems: "center" }}
        >
          <X size={20} />
        </button>
      </div>

      {/* 3D canvas area */}
      <div style={{ position: "relative", flex: 1, overflow: "hidden" }}>
        <div ref={mountRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />

        {loading && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#f0f0f0" }}>
            <div style={{ textAlign: "center", color: "#64748b" }}>
              <div style={{ width: 40, height: 40, border: "4px solid #e2e8f0", borderTop: "4px solid #475569", borderRadius: "50%", animation: "spin 1s linear infinite", margin: "0 auto 12px" }} />
              <div style={{ fontSize: 14 }}>Loading 3D model...</div>
            </div>
          </div>
        )}

        {/* Mode toolbar — docked at the bottom on phones, floating on tablet/desktop */}
        {!hideToolbar && (
          <ViewerToolbar
            mode={mode}
            onMode={setMode}
            isPhone={isPhone}
            bottomOffset={isIPad ? 280 : 32}
            showVisibility={showVisibility}
            onToggleVisibility={() => setShowVisibility((v) => !v)}
            showNamesControl={cabinetMode}
            showNames={showCabinetNames}
            onToggleNames={() => setShowCabinetNames((v) => !v)}
            onClose={onClose}
          />
        )}

        {/* Visibility Panel */}
        {sceneRef.current && showVisibility && (
          <VisibilityPanel scene={sceneRef.current} isIPad={isIPad} isPhone={isPhone} fileUrl={file.url} />
        )}

        {/* Pick mode cursor hint */}
        {mode === "pick" && (
          <div style={{ position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", background: "rgba(30,41,59,0.85)", color: "white", borderRadius: 8, padding: "6px 16px", fontSize: 13, pointerEvents: "none", zIndex: 20 }}>
            {cabinetMode ? "Tap a cabinet to see its cards" : "Click an object to select it"}
          </div>
        )}

        {/* Cabinet hint — tap works straight from Orbit too */}
        {cabinetMode && !selectedCabinet && mode !== "pick" && (
          <div style={{ position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", background: "rgba(30,41,59,0.8)", color: "white", borderRadius: 8, padding: "6px 16px", fontSize: 12, pointerEvents: "none", zIndex: 20 }}>
            Tap a cabinet to see its production cards
          </div>
        )}

        {/* Cabinet side panel — right on desktop, bottom sheet on phones */}
        {cabinetMode && selectedCabinet && cabinetPanelOpen && (
          <CabinetSidePanel
            cabinet={selectedCabinet}
            projectId={projectId}
            projectName={projectName}
            roomName={roomName}
            modelUrl={file.url}
            links={links}
            cardsById={cardsById}
            onLinksChanged={reloadLinks}
            onHide={hideSelectedCabinet}
            onClose={() => setCabinetPanelOpen(false)}
            portalContainer={portalContainer}
            cardProps={cardProps}
            isolate={isolate}
            onToggleIsolate={() => {
              if (isolate) {
                setIsolate(false);
                frameObject(modelRef.current || cabinetsRef.current);
              } else {
                setIsolate(true);
              }
            }}
            partCount={partCount}
            explode={explode}
            onExplodeChange={setExplode}
            layers={layers}
            hiddenLayers={hiddenLayers}
            onToggleLayer={toggleLayer}
          />
        )}

        {/* Room panel — same place and style as the cabinet panel while nothing is picked */}
        {cabinetMode && !selectedCabinet && roomPanelOpen && (
          <RoomSidePanel
            projectId={projectId}
            projectName={projectName}
            roomName={roomName}
            links={links}
            cardsById={cardsById}
            isPhone={isPhone}
            onSelectCabinet={selectCabinetByKey}
            onClose={() => setRoomPanelOpen(false)}
          />
        )}

        {/* Reopening the collapsed room panel */}
        {cabinetMode && !selectedCabinet && !roomPanelOpen && (
          isPhone ? (
            <button
              type="button"
              onClick={() => setRoomPanelOpen(true)}
              className="absolute right-3 z-30 flex min-h-[44px] touch-manipulation items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-lg"
              style={{ bottom: "calc(70px + env(safe-area-inset-bottom))" }}
            >
              <Home className="h-4 w-4 text-violet-500" /> Room
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRoomPanelOpen(true)}
              title="Show the room panel"
              className="absolute right-0 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1 rounded-l-lg border border-r-0 border-slate-200 bg-white px-1.5 py-3 text-[10px] font-semibold uppercase tracking-wide text-slate-600 shadow-lg hover:bg-slate-50"
            >
              <ChevronsLeft className="h-4 w-4" /> Room
            </button>
          )
        )}

        {/* A picked cabinet is only highlighted — its info opens from this button */}
        {cabinetMode && selectedCabinet && !cabinetPanelOpen && (
          isPhone ? (
            <button
              type="button"
              onClick={() => setCabinetPanelOpen(true)}
              className="absolute right-3 z-30 flex min-h-[44px] touch-manipulation items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-lg"
              style={{ bottom: "calc(70px + env(safe-area-inset-bottom))" }}
            >
              <Box className="h-4 w-4 text-violet-500" /> Cabinet
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCabinetPanelOpen(true)}
              title="Show the cabinet panel"
              className="absolute right-0 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1 rounded-l-lg border border-r-0 border-slate-200 bg-white px-1.5 py-3 text-[10px] font-semibold uppercase tracking-wide text-slate-600 shadow-lg hover:bg-slate-50"
            >
              <Box className="h-4 w-4 text-violet-500" /> Cabinet
            </button>
          )
        )}

        {/* Picked object popup */}
        {pickedObject && (
          <div style={{
            position: "absolute",
            left: Math.min(pickedObject.screenX - mountRef.current?.getBoundingClientRect().left || 0, (mountRef.current?.clientWidth || 400) - 180),
            top: Math.max((pickedObject.screenY - mountRef.current?.getBoundingClientRect().top || 0) - 80, 8),
            background: "white",
            border: "1px solid #e2e8f0",
            borderRadius: 12,
            boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
            padding: "12px 16px",
            zIndex: 30,
            minWidth: 210,
          }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#1e293b", marginBottom: 10, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pickedObject.name}</p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => {
                  pickedObject.mesh.visible = false;
                  setHiddenObjects(prev => [...prev, { mesh: pickedObject.mesh, name: pickedObject.name }]);
                  setPickedObject(null);
                }}
                style={{ flex: 1, padding: "6px 10px", borderRadius: 8, border: "none", background: "#ef4444", color: "white", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                Hide
              </button>
              <button
                onClick={() => deleteObject(pickedObject.mesh)}
                title="Remove this object from the model for good"
                style={{ flex: 1, padding: "6px 10px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fef2f2", color: "#b91c1c", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                Delete
              </button>
              <button
                onClick={() => setPickedObject(null)}
                style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid #e2e8f0", background: "white", color: "#64748b", fontSize: 12, cursor: "pointer" }}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* One small eye button opens the hidden and deleted objects */}
        <HiddenObjectsMenu
          hiddenObjects={hiddenObjects}
          deletedNames={deletedNames}
          top={12}
          right={cabinetMode && (selectedCabinet || roomPanelOpen) && typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches ? 372 : 12}
          onShow={(i) => {
            const obj = hiddenObjects[i];
            if (!obj) return;
            obj.mesh.visible = true;
            setHiddenObjects((prev) => prev.filter((_, idx) => idx !== i));
          }}
          onDelete={(i) => deleteObject(hiddenObjects[i]?.mesh)}
          onRestore={restoreObject}
        />
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

/**
 * `projectId`, `projectName` and `roomName` turn on the cabinet side panel. Leave
 * them out (client portal, loose files) and the viewer behaves exactly as before.
 */
export default function GlbViewer({ file, onClose, projectId, projectName, roomName, focusCabinetKey, cardProps }) {
  return createPortal(
    <GlbViewerInner
      file={file}
      onClose={onClose}
      projectId={projectId}
      projectName={projectName}
      roomName={roomName}
      focusCabinetKey={focusCabinetKey}
      cardProps={cardProps}
    />,
    document.body
  );
}