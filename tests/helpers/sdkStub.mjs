// Stand-in for the Base44 SDK inside the test process only.
//
// The function under test calls createClientFromRequest(req); the harness puts an
// in-memory client on globalThis first, so the real function code runs unchanged
// against records that exist only in the test.

export function createClientFromRequest() {
  const build = globalThis.__BASE44_MOCK_CLIENT__;
  if (typeof build !== "function") {
    throw new Error("No Base44 mock client was set for this test");
  }
  return build();
}