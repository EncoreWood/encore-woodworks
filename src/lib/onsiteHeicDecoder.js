// This is the browser ESM bundle of the installed libheif, including its WASM.
// Reference it as a static asset so neither Vite's optimizer nor Rollup can
// rewrite its Emscripten environment detection. Vite emits a same-origin,
// content-hashed .mjs asset in production; there is no CDN or converter service.
const browserDecoderUrl = new URL(
  "../../node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs",
  import.meta.url,
).href;

export default async function onsiteHeicDecoder() {
  // The URL is the static Vite asset reference above, not caller-controlled input.
  const { default: createDecoder } = await import(/* @vite-ignore */ browserDecoderUrl);
  if (typeof createDecoder !== "function") {
    throw new TypeError("The browser HEIC module did not export its factory.");
  }
  const decoder = await createDecoder();
  if (typeof decoder?.HeifDecoder !== "function" || !decoder.HEAPU8?.byteLength) {
    throw new Error("The browser HEIC WebAssembly decoder did not initialise.");
  }
  return decoder;
}