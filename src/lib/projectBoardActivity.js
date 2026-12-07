// Read-only activity + pickup signals for the Project Board.
//
// Everything here is derived from records that already exist and are already
// owned by another screen — nothing is written, and no project status is added:
//
//   Production underway  → a ProductionItem card in cut / face_frame / spray / build
//   Install underway     → an InstallAppointment whose status is "in_progress"
//   Pickup work open     → a PickupItem that is not resolved and not archived
//
// "Pickup" here is the shop's final punch-list: the last items still needed to
// finish the job (see PickupList). An item is open while its stage is anything
// other than "resolved" — open (Missing), in_progress (Ordered), ready_at_shop
// (In Shop) or installers (Installers) — which is exactly how the Pickup page
// counts its open items. Archived records are removed from the active list, and
// PickupItem has no separate cancelled value: archiving is the removal path.
//
// A scheduled install date, a ready/complete project status, an empty room
// status or a completed/archived/on-hold project never counts as activity.

// Cards that mean the shop is actively building this job.
export const ACTIVE_PRODUCTION_STAGES = ["cut", "face_frame", "spray", "build"];

// Every PickupItem stage that is still open work. "resolved" is the only
// finished stage; archived records are filtered separately.
export const OPEN_PICKUP_STAGES = ["open", "in_progress", "ready_at_shop", "installers"];

// Project statuses that must never show live activity or open pickup work.
export const INACTIVE_PROJECT_STATUSES = ["completed", "on_hold"];

export const isActiveProductionCard = (item) =>
  !!item &&
  !!item.project_id &&
  !item.is_job_info &&
  !item.is_merged &&
  ACTIVE_PRODUCTION_STAGES.includes(item.stage);

export const isActiveInstall = (appt) =>
  !!appt && !!appt.project_id && appt.status === "in_progress";

export const isActiveProject = (project) =>
  !!project &&
  !project.archived &&
  project.status !== "archived" &&
  !INACTIVE_PROJECT_STATUSES.includes(project.status);

// Legacy records only carry `status` (open / in_progress / resolved), so the
// stage falls back to it exactly like the Pickup page does.
export const pickupStage = (item) => item?.stage || item?.status || "open";

export const isOpenPickupItem = (item) =>
  !!item &&
  !!item.project_id &&
  !item.archived &&
  OPEN_PICKUP_STAGES.includes(pickupStage(item));

// project_id → { cards, rooms[] } for production, project_id → [appointments]
export function buildActivityIndex(productionItems = [], installAppointments = []) {
  const production = new Map();
  const installing = new Map();

  (productionItems || []).forEach((item) => {
    if (!isActiveProductionCard(item)) return;
    const entry = production.get(item.project_id) || { cards: 0, rooms: [] };
    entry.cards += 1;
    if (item.room_name && !entry.rooms.includes(item.room_name)) entry.rooms.push(item.room_name);
    production.set(item.project_id, entry);
  });

  (installAppointments || []).forEach((appt) => {
    if (!isActiveInstall(appt)) return;
    const list = installing.get(appt.project_id) || [];
    list.push(appt);
    installing.set(appt.project_id, list);
  });

  return { production, installing };
}

const NO_ACTIVITY = {
  productionActive: false,
  installActive: false,
  overlap: false,
  productionCards: 0,
  productionRooms: [],
  installs: [],
  alsoInstalling: false,
  alsoInProduction: false,
  showOverlap: false,
};

// What the board should say about one project card.
export function describeProjectActivity(project, index) {
  if (!index || !isActiveProject(project)) return NO_ACTIVITY;

  const prod = index.production.get(project.id);
  const installs = index.installing.get(project.id) || [];
  const productionActive = !!prod && prod.cards > 0;
  const installActive = installs.length > 0;
  const overlap = productionActive && installActive;

  // Symmetric indication: the primary stage stays the project's own status,
  // the other activity is only a reference back to the same job.
  const alsoInstalling = overlap && project.status === "in_production";
  const alsoInProduction = overlap && project.status === "installing";

  return {
    productionActive,
    installActive,
    overlap,
    productionCards: prod ? prod.cards : 0,
    productionRooms: prod ? prod.rooms : [],
    installs,
    alsoInstalling,
    alsoInProduction,
    showOverlap: alsoInstalling || alsoInProduction,
  };
}

// project_id → { openCount, inProgressCount, rooms[], items[] } for open
// pickup (final punch-list) items only.
export function buildOpenPickupIndex(pickupItems = []) {
  const byProject = new Map();
  (pickupItems || []).forEach((item) => {
    if (!isOpenPickupItem(item)) return;
    const entry = byProject.get(item.project_id) || {
      openCount: 0,
      inProgressCount: 0,
      rooms: [],
      items: [],
    };
    entry.openCount += 1;
    if (pickupStage(item) === "in_progress") entry.inProgressCount += 1;
    if (item.room_name && !entry.rooms.includes(item.room_name)) entry.rooms.push(item.room_name);
    entry.items.push(item);
    byProject.set(item.project_id, entry);
  });
  return byProject;
}

// The derived "Pickup" lane. Each job appears once, as a reference to the
// project that already owns its card in a real stage column.
export function selectPickupProjects(projects = [], pickupIndex = new Map()) {
  if (!Array.isArray(projects)) return [];
  const seen = new Set();
  return projects
    .filter((project) => {
      if (!project || seen.has(project.id)) return false;
      seen.add(project.id);
      return isActiveProject(project) && pickupIndex.has(project.id);
    })
    .map((project) => {
      const info = pickupIndex.get(project.id);
      return {
        project,
        openCount: info.openCount,
        inProgressCount: info.inProgressCount,
        rooms: info.rooms,
        items: info.items,
      };
    });
}