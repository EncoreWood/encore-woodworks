// Lets the tests import the real backend functions and run them in-process.
//
//   - "npm:@base44/sdk..." resolves to the in-memory client stub
//   - "base44:runtime" resolves to the runtime stub
//   - ".ts" files are read as plain ES modules (the functions contain no type
//     syntax, so nothing has to be stripped)

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("npm:@base44/sdk")) {
    return { url: new URL("./sdkStub.mjs", import.meta.url).href, shortCircuit: true };
  }
  if (specifier === "base44:runtime") {
    return { url: new URL("./runtimeStub.mjs", import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.endsWith(".ts")) {
    const source = await readFile(fileURLToPath(url), "utf8");
    return { format: "module", source, shortCircuit: true };
  }
  return nextLoad(url, context);
}