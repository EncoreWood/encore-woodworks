// Read-only activity + pickup readiness signals for the Project Board.
//
// Everything here is derived from records that already exist and are already
// owned by another screen — nothing is written, and no project status is added:
//
//   Production underway  → a ProductionItem card in cut / face_frame / spray / build
//   Install underway     → an InstallAppointment whose status is "in_progress"
//   Ready for pickup     → a PickupItem in "ready_at_shop" (In Shop) or
//                          "installers" (Installers), not archived
//
// A scheduled install date, a ready/complete project status, an empty room
// status or a completed/archived/on-hold project never counts as activity.

// Cards that mean the shop is actively building this job.
export const ACTIVE_PRODUCTION_STAGES = ["cut", "face_frame", "spray", "build"];

// Pickup stages that mean "ready and waiting" (not yet picked up / resolved).
export const PICKUP_READY_STAGES = ["ready_at_shop", "installers"];

// Project statuses that must never show live activity or pickup readiness.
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

export const isPickupReadyItem = (item) =>
  !!item && !!item.project_id && !item.archived && PICKUP_READY_STAGES.includes(item.stage);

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

// project_id → { readyCount, rooms[], items[] } for pickup-ready items only.
export function buildPickupIndex(pickupItems = []) {
  const byProject = new Map();
  (pickupItems || []).forEach((item) => {
    if (!isPickupReadyItem(item)) return;
    const entry = byProject.get(item.project_id) || { readyCount: 0, rooms: [], items: [] };
    entry.readyCount += 1;
    if (item.room_name && !entry.rooms.includes(item.room_name)) entry.rooms.push(item.room_name);
    entry.items.push(item);
    byProject.set(item.project_id, entry);
  });
  return byProject;
}

// The derived "Ready for Pickup" lane. Each job appears once, as a reference to
// the project that already owns its card in a real stage column.
export function selectReadyForPickupProjects(projects = [], pickupIndex = new Map()) {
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
        readyCount: info.readyCount,
        rooms: info.rooms,
        items: info.items,
      };
    });
}