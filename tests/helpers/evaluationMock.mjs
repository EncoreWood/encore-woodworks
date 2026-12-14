// In-memory client for the Employee Evaluation handler tests.
//
// Every record here exists only inside the test: nothing is read from or
// written to the app's database, no notification is delivered and no mail is
// sent. The handlers run unchanged; only the Base44 client is a double.

const clone = (value) => (value === undefined ? value : JSON.parse(JSON.stringify(value)));

export function makeRequest(body) {
  return { json: async () => body };
}

function matches(row, query = {}) {
  return Object.entries(query).every(([key, value]) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      if ("$in" in value) return value.$in.includes(row[key]);
      if ("$ne" in value) return row[key] !== value.$ne;
    }
    return row[key] === value;
  });
}

export function createEvaluationClient(state = {}) {
  const data = {
    Employee: clone(state.employees || []),
    User: clone(state.users || []),
    EvaluationAssignment: clone(state.assignments || []),
    EvaluationResponse: clone(state.responses || []),
    EvaluationTemplate: clone(state.templates || []),
    Notification: clone(state.notifications || []),
  };
  const writes = [];
  let seq = 0;

  const missing = () => Object.assign(new Error("not found"), { status: 404 });

  const collection = (name) => ({
    get: async (id) => {
      const row = data[name].find((entry) => entry.id === id);
      if (!row) throw missing();
      return clone(row);
    },
    list: async () => data[name].map(clone),
    filter: async (query, opts) => {
      let rows = data[name].filter((row) => matches(row, query));
      const sort = typeof opts?.sort === "string" ? opts.sort : "";
      if (sort) {
        const descending = sort.startsWith("-");
        const key = descending ? sort.slice(1) : sort;
        rows = [...rows].sort((a, b) => {
          const left = a[key];
          const right = b[key];
          if (left === right) return 0;
          return (left > right ? 1 : -1) * (descending ? -1 : 1);
        });
      }
      const limit = opts?.limit ?? rows.length;
      return { items: rows.slice(0, limit).map(clone), has_more: false, next_cursor: null };
    },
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
  });

  const client = {
    auth: {
      me: async () => {
        if (!state.user) throw Object.assign(new Error("unauthorized"), { status: 401 });
        return clone(state.user);
      },
    },
    entities: {
      Employee: collection("Employee"),
    },
    asServiceRole: {
      entities: {
        Employee: collection("Employee"),
        User: collection("User"),
        EvaluationAssignment: collection("EvaluationAssignment"),
        EvaluationResponse: collection("EvaluationResponse"),
        EvaluationTemplate: collection("EvaluationTemplate"),
        Notification: collection("Notification"),
      },
    },
  };

  return { client, writes, data };
}

/** Runs one real handler against a fresh in-memory client. */
export async function runEvaluation(handler, state, body) {
  const mock = createEvaluationClient(state);
  globalThis.__BASE44_MOCK_CLIENT__ = () => mock.client;
  const response = await handler(makeRequest(body));
  return { status: response.status, body: await response.json(), writes: mock.writes, data: mock.data };
}