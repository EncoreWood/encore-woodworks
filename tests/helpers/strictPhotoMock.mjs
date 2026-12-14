import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMockClient, makeRequest } from "./mockClient.mjs";

const schemas = Object.fromEntries(["RoomOnsiteImage", "RoomPhotoNoteTask", "PickupItem", "ProductionItem"].map((name) =>
  [name, JSON.parse(readFileSync(new URL(`../../base44/entities/${name}.jsonc`, import.meta.url), "utf8"))]));
const builtIns = new Set(["id", "created_date", "updated_date", "created_by_id"]);

// Deliberately stricter than a permissive store: undeclared fields are refused at
// every declared level, including nested overlay marks and target objects.
export function validate(schema, value, path = "record", root = true) {
  if (schema.type === "object") {
    assert.ok(value && typeof value === "object" && !Array.isArray(value), path);
    for (const field of schema.required || []) assert.ok(field in value, `${path}.${field} required`);
    for (const [field, child] of Object.entries(value)) {
      if (root && builtIns.has(field)) continue;
      const rule = schema.properties?.[field];
      if (!schema.properties && schema.additionalProperties !== false) continue;
      assert.ok(rule, `${path}.${field} undeclared`);
      validate(rule, child, `${path}.${field}`, false);
    }
  } else if (schema.type === "array") {
    assert.ok(Array.isArray(value), path);
    value.forEach((child, i) => validate(schema.items, child, `${path}[${i}]`, false));
  } else {
    assert.equal(typeof value, schema.type, path);
    if (schema.enum) assert.ok(schema.enum.includes(value), `${path} enum`);
    if (schema.type === "number") assert.ok(Number.isFinite(value), path);
    if (schema.minLength !== undefined) assert.ok(value.length >= schema.minLength, `${path} minLength`);
    if (schema.maxLength !== undefined) assert.ok(value.length <= schema.maxLength, `${path} maxLength`);
    if (schema.pattern) assert.match(value, new RegExp(schema.pattern), path);
  }
}

export function strictPhotoMock(state, hooks = {}) {
  const mock = createMockClient(state);
  const reads = [];
  for (const [name, entity] of Object.entries(mock.client.asServiceRole.entities)) {
    for (const op of ["get", "filter", "list"]) {
      const read = entity[op];
      entity[op] = async (...args) => { reads.push({ entity: name, op, args }); return read(...args); };
    }
    for (const op of ["create", "update"]) {
      const write = entity[op];
      entity[op] = async (...args) => {
        const payload = args[op === "create" ? 0 : 1];
        const existing = op === "update" ? mock.data[name].find((row) => row.id === args[0]) : {};
        if (schemas[name]) validate(schemas[name], { ...existing, ...payload }, name);
        hooks.beforeWrite?.({ name, op, payload, mock });
        const echo = await write(...args);
        hooks.afterWrite?.({ name, op, echo, mock });
        return echo;
      };
    }
  }
  const request = async (handler, body) => {
    globalThis.__BASE44_MOCK_CLIENT__ = () => mock.client;
    const response = await handler(makeRequest(body));
    return { status: response.status, body: await response.json() };
  };
  return { ...mock, reads, request, schemas };
}