// An in-memory Base44 client for the mocked request-handler tests.
//
// Every record lives only in this object: nothing is read from or written to the
// app's database. The signed-in person's own client applies the visibility rules
// the harness is given, so an RLS-blocked read is reproduced by throwing 403, and
// every write is recorded so a test can assert what was (or was not) changed.

export function makeRequest(body) {
  return { json: async () => body };
}

const clone = (value) => (value === undefined ? value : JSON.parse(JSON.stringify(value)));

function matches(row, query = {}) {
  return Object.entries(query).every(([key, value]) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      if ("$in" in value) return value.$in.includes(row[key]);
      if ("$ne" in value) return row[key] !== value.$ne;
    }
    return row[key] === value;
  });
}

export function createMockClient(state = {}) {
  const data = {
    Employee: clone(state.employees || []),
    ClientPortalSettings: (state.portalEmails || []).map((email, index) => ({
      id: `portal_${index}`,
      client_email: email,
    })),
    Project: clone(state.projects || []),
    ProductionItem: clone(state.cards || []),
    MissingItem: clone(state.missingItems || []),
    PickupItem: clone(state.pickupItems || []),
    RoomOnsiteImage: clone(state.photos || []),
    RoomPhotoNoteTask: clone(state.annotations || []),
  };

  const writes = [];
  let seq = 0;

  const forbidden = () => Object.assign(new Error("forbidden"), { status: 403 });
  const missing = () => Object.assign(new Error("not found"), { status: 404 });

  const collection = (name, options = {}) => {
    const visible = options.visible || (() => true);
    return {
      get: async (id) => {
        const row = data[name].find((entry) => entry.id === id);
        if (!row) throw missing();
        if (!visible(row)) throw forbidden();
        return clone(row);
      },
      list: async () => data[name].filter(visible).map(clone),
      filter: async (query, opts) => {
        const rows = data[name].filter((row) => matches(row, query) && visible(row));
        const limit = opts?.limit ?? rows.length;
        return { items: rows.slice(0, limit).map(clone), has_more: false, next_cursor: null };
      },
      count: async (query) => data[name].filter((row) => matches(row, query) && visible(row)).length,
      create: async (payload) => {
        seq += 1;
        const row = { id: `${name}_${seq}`, created_date: `2026-12-14T10:00:0${seq % 10}Z`, ...clone(payload) };
        data[name].push(row);
        writes.push({ op: "create", entity: name, id: row.id, patch: clone(payload) });
        return clone(row);
      },
      update: async (id, patch) => {
        const row = data[name].find((entry) => entry.id === id);
        if (!row) throw missing();
        Object.assign(row, clone(patch));
        writes.push({ op: "update", entity: name, id, patch: clone(patch) });
        return clone(row);
      },
      delete: async (id) => {
        data[name] = data[name].filter((entry) => entry.id !== id);
        writes.push({ op: "delete", entity: name, id });
      },
    };
  };

  // The caller's own client sees only the projects they are entitled to; anything
  // else fails the way an RLS-blocked read does.
  const projectVisible = (row) =>
    !state.visibleProjectIds || state.visibleProjectIds.includes(row.id);
  const itemVisible = () => state.blockItemRead !== true;

  const client = {
    auth: {
      me: async () => {
        if (!state.user) throw Object.assign(new Error("unauthorized"), { status: 401 });
        return clone(state.user);
      },
    },
    entities: {
      Project: collection("Project", { visible: projectVisible }),
      MissingItem: collection("MissingItem", { visible: itemVisible }),
      PickupItem: collection("PickupItem", { visible: itemVisible }),
      RoomOnsiteImage: collection("RoomOnsiteImage", { visible: itemVisible }),
      RoomPhotoNoteTask: collection("RoomPhotoNoteTask", { visible: itemVisible }),
      Employee: collection("Employee"),
      ClientPortalSettings: collection("ClientPortalSettings"),
      ProductionItem: collection("ProductionItem"),
    },
    asServiceRole: {
      entities: {
        Employee: collection("Employee"),
        ClientPortalSettings: collection("ClientPortalSettings"),
        Project: collection("Project"),
        ProductionItem: collection("ProductionItem"),
        MissingItem: collection("MissingItem"),
        PickupItem: collection("PickupItem"),
        RoomOnsiteImage: collection("RoomOnsiteImage"),
        RoomPhotoNoteTask: collection("RoomPhotoNoteTask"),
      },
    },
  };

  return { client, writes, data };
}

/** Runs one real handler against a fresh in-memory client. */
export async function runHandler(handler, state, body) {
  const mock = createMockClient(state);
  globalThis.__BASE44_MOCK_CLIENT__ = () => mock.client;
  const response = await handler(makeRequest(body));
  return { status: response.status, body: await response.json(), writes: mock.writes, data: mock.data };
}