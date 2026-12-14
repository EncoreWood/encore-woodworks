// Stand-in for "base44:runtime" inside the test process.
//
// Only the storage prefix is read by the code paths these tests exercise; the
// actions that upload or sign files are not part of this verification.

export const secrets = {
  get: (name) => (name === "BASE44_APP_ID" ? "testappid" : ""),
};