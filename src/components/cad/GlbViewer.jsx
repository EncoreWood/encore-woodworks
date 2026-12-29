import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, RotateCcw, Move, ZoomIn, Filter, MousePointer2 } from "lucide-react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import VisibilityPanel from "./VisibilityPanel";
import CabinetSidePanel from "./CabinetSidePanel";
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

function GlbViewerInner({ file, onClose, projectId, projectName, roomName, focusCabinetKey, cardProps }) {
  const rootRef = useRef(null);
  const mountRef = useRef(null);
  const controlsRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const [mode, setMode] = useState("orbit");
  const [loading, setLoading] = useState(true);
  const [isIPad, setIsIPad] = useState(false);
  const [showVisibility, setShowVisibility] = useState(false);
  const [pickedObject, setPickedObject] = useState(null); // { mesh, name, screenX, screenY }
  const [hiddenObjects, setHiddenObjects] = useState([]);  // array of { mesh, name }

  // Cabinet side panel: staff only, and only when a room's model is opened with its
  // project and room context (the client portal never passes them).
  const cabinetMode = !!projectId && !!roomName;
  const [selectedCabinet, setSelectedCabinet] = useState(null); // { group, key, name }
  const [cabinetsReady, setCabinetsReady] = useState(0);

  // Cabinet-only view: the selected cabinet on its own, with its doors off and its
  // parts pulled apart.
  const [isolate, setIsolate] = useState(false);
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

  // The card form opened from the panel must sit above this full-screen viewer,
  // so it is portalled inside it rather than into <body>.
  useEffect(() => { setPortalContainer(rootRef.current); }, []);

  // Detect iPad on mount
  useEffect(() => {
    const ua = navigator.userAgent;
    setIsIPad(/iPad|Mac OS/.test(ua) && navigator.maxTouchPoints > 2);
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
    if (!cabinetMode || isolate) return;

    const byKey = keyToGroupRef.current;
    const seen = new Set();
    links.forEach((link) => {
      if (seen.has(link.cabinet_key)) return;
      const group = byKey.get(link.cabinet_key);
      const card = cardsById[link.production_item_id];
      if (!group || !card) return;
      seen.add(link.cabinet_key);
      const sprite = makeCabinetLabel(card.name, group);
      if (!sprite) return;
      scene.add(sprite);
      labelsRef.current.push(sprite);
    });
  }, [cabinetMode, links, cardsById, cabinetsReady, isolate]);

  // Opened from a production card: land on that card's cabinet and frame it, so its
  // place in the room is obvious instead of hunting for it in the model.
  useEffect(() => {
    if (!focusCabinetKey) return;
    const group = keyToGroupRef.current.get(focusCabinetKey);
    const info = group ? cabinetMetaRef.current.get(group) : null;
    if (!info) return;
    setSelectedCabinet({ group, key: info.key, name: info.name });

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

  // Frame one object in the camera — the cabinet in cabinet-only view, the whole room on the way out
  const frameObject = (object) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!object || !camera || !controls) return;
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const reach = Math.max(box.getSize(new THREE.Vector3()).length(), 0.5);
    controls.target.copy(center);
    camera.position.set(center.x + reach * 1.1, center.y + reach * 0.7, center.z + reach * 1.1);
    camera.lookAt(center);
    controls.update();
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
    }
  }, [isolate, selectedCabinet?.key, cabinetsReady, hiddenObjects]);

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
      scene.traverse(obj => { if (obj.isMesh && obj.visible) meshes.push(obj); });
      const hits = raycaster.intersectObjects(meshes, false);

      if (hits.length === 0) {
        if (cabinetMode) setSelectedCabinet(null);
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
      // Part of a two-finger pinch/pan — never a selection
      if (!start || pointers > 0) return;
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (mode === "pick" || (cabinetMode && moved <= 8)) pick(e);
    };

    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointerup", onPointerUp);
    return () => {
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointerup", onPointerUp);
    };
  }, [mode, cabinetMode]);

  // Hiding a cabinet hides its whole group, and it stays restorable from the list
  const hideSelectedCabinet = () => {
    if (!selectedCabinet?.group) return;
    selectedCabinet.group.visible = false;
    setHiddenObjects(prev => [...prev, { mesh: selectedCabinet.group, name: selectedCabinet.name }]);
    setSelectedCabinet(null);
  };

  const modeBtn = (m, icon, label) => (
    <button
      onPointerDown={(e) => { e.stopPropagation(); setMode(m); }}
      className={`flex flex-col items-center gap-1 px-4 py-3 rounded-xl text-sm font-medium transition-all select-none touch-manipulation ${
        mode === m
          ? "bg-slate-800 text-white shadow-md"
          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 active:bg-slate-100"
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div
      ref={rootRef}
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

        {/* Floating toolbar — always visible, fixed inside the viewer */}
        <div
          style={{
            position: "absolute",
            bottom: isIPad ? 280 : 32,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "rgba(255,255,255,0.95)",
            backdropFilter: "blur(8px)",
            borderRadius: 20,
            padding: "12px 16px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 8px 32px rgba(0,0,0,0.15)",
            zIndex: 10,
          }}
        >
          {modeBtn("orbit", <RotateCcw size={20} />, "Orbit")}
          {modeBtn("pan", <Move size={20} />, "Pan")}
          {modeBtn("zoom", <ZoomIn size={20} />, "Zoom")}
          {modeBtn("pick", <MousePointer2 size={20} />, "Pick")}
          <div style={{ width: 1, height: 48, background: "#e2e8f0", margin: "0 4px" }} />
          <button
            onPointerDown={() => setShowVisibility(!showVisibility)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
              padding: "12px 16px",
              borderRadius: 12,
              border: `1px solid ${showVisibility ? "#bfdbfe" : "#cbd5e1"}`,
              background: showVisibility ? "#eff6ff" : "#f8fafc",
              color: showVisibility ? "#3b82f6" : "#64748b",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
              touchAction: "manipulation",
            }}
          >
            <Filter size={20} />
            Filter
          </button>
          <button
            onPointerDown={onClose}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", borderRadius: 12, border: "1px solid #fecaca", background: "#fff1f2", color: "#ef4444", fontSize: 14, fontWeight: 500, cursor: "pointer", touchAction: "manipulation" }}
          >
            <X size={20} />
            Exit
          </button>
        </div>

        {/* Visibility Panel */}
        {sceneRef.current && showVisibility && <VisibilityPanel scene={sceneRef.current} isIPad={isIPad} fileUrl={file.url} />}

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
        {cabinetMode && selectedCabinet && (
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
            onClose={() => setSelectedCabinet(null)}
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
            minWidth: 160,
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
                onClick={() => setPickedObject(null)}
                style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid #e2e8f0", background: "white", color: "#64748b", fontSize: 12, cursor: "pointer" }}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Hidden objects restore list */}
        {hiddenObjects.length > 0 && (
          <div style={{ position: "absolute", top: 12, right: cabinetMode && selectedCabinet && typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches ? 372 : 12, background: "white", border: "1px solid #e2e8f0", borderRadius: 12, boxShadow: "0 4px 16px rgba(0,0,0,0.12)", padding: "10px 12px", zIndex: 20, minWidth: 160 }}>
            <p style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>Hidden</p>
            {hiddenObjects.map((obj, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: "#1e293b", maxWidth: 100, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{obj.name}</span>
                <button
                  onClick={() => {
                    obj.mesh.visible = true;
                    setHiddenObjects(prev => prev.filter((_, idx) => idx !== i));
                  }}
                  style={{ fontSize: 11, padding: "2px 8px", borderRadius: 6, border: "1px solid #22c55e", background: "#f0fdf4", color: "#16a34a", cursor: "pointer", whiteSpace: "nowrap" }}
                >
                  Show
                </button>
              </div>
            ))}
          </div>
        )}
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