// Objects removed from a 3D model (the ceiling that's always in the way, a wall that
// hides the cabinets behind it) are remembered per model on this device, so opening the
// same model again starts without them. Nothing is deleted from the model file itself:
// every removed object can be restored from the viewer's Deleted list.

const PREFIX = "encore3d:deleted:";

export function modelObjectKey({ projectId, roomName, file }) {
  const name = file?.name || file?.url || "model";
  return `${PREFIX}${projectId || ""}|${roomName || ""}|${name}`;
}

export function loadDeletedObjects(key) {
  try {
    const raw = localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((n) => typeof n === "string" && n) : [];
  } catch {
    return [];
  }
}

export function saveDeletedObjects(key, names) {
  try {
    localStorage.setItem(key, JSON.stringify(names));
  } catch {
    // Private mode / full storage: the viewer still works, it just forgets on reload.
  }
}

// Hide every node whose name was deleted. Names are the model's own node names.
export function applyDeletedObjects(model, names) {
  if (!model || !names?.length) return;
  const gone = new Set(names);
  model.traverse((obj) => {
    if (obj !== model && gone.has(obj.name)) obj.visible = false;
  });
}

// True when the object and every ancestor above it is visible — a mesh inside a hidden
// ceiling must not be pickable.
export function isVisibleInTree(obj) {
  let node = obj;
  while (node) {
    if (!node.visible) return false;
    node = node.parent;
  }
  return true;
}

// The branch to remove for a picked part: walk up to the highest node that still belongs
// to this one object (stopping at the cabinet root / model root), so removing a ceiling
// made of several panels removes all of them. If that branch turns out to be almost the
// whole model, only the picked part is removed instead.
export function deleteTargetFor(mesh, { model, cabinetRoot }) {
  if (!mesh) return null;
  const root = model || null;
  const stop = cabinetRoot || root;
  let node = mesh;
  while (node && node.parent && node.parent !== stop && node.parent !== root) node = node.parent;
  if (!node || node === root) node = mesh;

  if (root && node !== mesh) {
    let target = 0;
    let total = 0;
    node.traverse((o) => { if (o.isMesh) target += 1; });
    root.traverse((o) => { if (o.isMesh) total += 1; });
    if (total > 0 && target / total > 0.6) node = mesh;
  }
  return node;
}