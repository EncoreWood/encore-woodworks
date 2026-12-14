// Minimal browser globals for the Node render check. Some app modules read
// window/document at import time, which the real browser always provides.
if (typeof globalThis.window === "undefined") {
  const noop = () => {};
  const win = {
    location: { search: "", href: "http://localhost/EmployeeEvaluation", origin: "http://localhost" },
    addEventListener: noop,
    removeEventListener: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  };
  win.self = win;
  win.top = win;
  globalThis.window = win;
  globalThis.document = {
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    removeEventListener: noop,
    createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }),
    body: { appendChild: noop, removeChild: noop },
    head: { appendChild: noop, removeChild: noop },
    documentElement: { style: {} },
  };
  globalThis.sessionStorage = { getItem: () => null, setItem: noop };
  globalThis.localStorage = { getItem: () => null, setItem: noop };
}