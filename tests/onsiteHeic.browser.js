// Run this entry in Chrome through Vite, not in Node. The production smoke mode
// builds this HTML using the app's actual Vite config and production loader.
import { loadDecoder, safeErrorDetail } from "@/lib/onsiteImage";

const output = document.getElementById("result");
window.__onsiteHeicSmoke = { status: "running" };

async function runSmoke() {
  try {
    const [first, second] = await Promise.all([loadDecoder(), loadDecoder()]);
    if (first !== second) throw new Error("Concurrent loads did not reuse the decoder.");
    const decoder = new first.HeifDecoder();
    if (typeof decoder.decode !== "function" || !first.HEAPU8?.byteLength) {
      throw new Error("The decoder or its WebAssembly memory is not ready.");
    }
    const resource = performance.getEntriesByType("resource").find((entry) => {
      const path = new URL(entry.name).pathname;
      return path.includes("libheif-bundle") && path.endsWith(".mjs");
    });
    if (!resource || new URL(resource.name).origin !== location.origin) {
      throw new Error("The native decoder module was not loaded from the app origin.");
    }
    if (new URL(resource.name).pathname.includes("/.vite/deps/")) {
      throw new Error("The decoder unexpectedly went through dependency prebundling.");
    }
    const production = import.meta.env.PROD;
    if (production && !/libheif-bundle-[\w-]+\.mjs$/.test(new URL(resource.name).pathname)) {
      throw new Error("The production decoder asset was not content-hashed.");
    }
    window.__onsiteHeicSmoke = { status: "passed", production, wasmBytes: first.HEAPU8.byteLength };
    output.dataset.status = "passed";
    output.textContent = `PASS: ${production ? "Production" : "Vite preview"} native browser import, WebAssembly initialization, decoder API, and shared loading.`;
  } catch (error) {
    const detail = safeErrorDetail(error);
    window.__onsiteHeicSmoke = { status: "failed", detail };
    output.dataset.status = "failed";
    output.textContent = `FAIL: ${detail}`;
    console.error(`[onsite-heic-smoke] ${detail}`);
  }
}

void runSmoke();