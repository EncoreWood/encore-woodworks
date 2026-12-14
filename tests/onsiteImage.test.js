import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isHeicLike, jpegNameFor, photoErrorMessage, safeErrorDetail, HEIC_FAILURE } from "../src/lib/onsiteImage.js";

const file = (name, type) => ({ name, type });

test("HEIC is detected from MIME aliases", () => {
  for (const type of [
    "image/heic",
    "image/heif",
    "image/heic-sequence",
    "image/heif-sequence",
    "IMAGE/HEIC",
  ]) {
    assert.equal(isHeicLike(file("photo", type)), true, type);
  }
});

test("HEIC is detected from the extension when the MIME is blank or generic", () => {
  assert.equal(isHeicLike(file("Kitchen Island.HEIC", "")), true);
  assert.equal(isHeicLike(file("Kitchen Island.HEIC", undefined)), true);
  assert.equal(isHeicLike(file("IMG_0042.heif", "")), true);
  assert.equal(isHeicLike(file("IMG_0042.heic", "application/octet-stream")), true);
  assert.equal(isHeicLike(file("IMG_0042.heic", "binary/octet-stream")), true);
});

test("JPEG and PNG keep working and are never converted", () => {
  assert.equal(isHeicLike(file("photo.jpg", "image/jpeg")), false);
  assert.equal(isHeicLike(file("photo.jpeg", "image/jpeg")), false);
  assert.equal(isHeicLike(file("photo.JPG", "")), false);
  assert.equal(isHeicLike(file("shot.png", "image/png")), false);
  assert.equal(isHeicLike(file("scan.webp", "image/webp")), false);
});

test("a real image MIME wins over a misleading file name", () => {
  assert.equal(isHeicLike(file("weird.heic", "image/jpeg")), false);
});

test("missing or empty files are not HEIC", () => {
  assert.equal(isHeicLike(null), false);
  assert.equal(isHeicLike(undefined), false);
  assert.equal(isHeicLike(file("", "")), false);
});

test("the JPEG derivative keeps the original name", () => {
  assert.equal(jpegNameFor("Kitchen Island.HEIC"), "Kitchen Island.jpg");
  assert.equal(jpegNameFor("IMG_0042.heif"), "IMG_0042.jpg");
  assert.equal(jpegNameFor("a.b.heic"), "a.b.jpg");
  assert.equal(jpegNameFor("no-extension"), "no-extension.jpg");
  assert.equal(jpegNameFor(""), "photo.jpg");
  assert.equal(jpegNameFor(undefined), "photo.jpg");
});

test("each failure gets its own message and none of them asks for a re-upload", () => {
  const importFailed = photoErrorMessage({ code: HEIC_FAILURE.IMPORT });
  const unreadable = photoErrorMessage({ code: HEIC_FAILURE.FORMAT });
  const noPixels = photoErrorMessage({ code: HEIC_FAILURE.DECODE });
  const noEncode = photoErrorMessage({ code: HEIC_FAILURE.ENCODE });
  const download = photoErrorMessage({ code: "photo_fetch_failed" });
  const denied = photoErrorMessage({ response: { status: 403 } });
  const generic = photoErrorMessage(new Error("boom"));

  assert.match(importFailed, /decoder/i);
  assert.match(unreadable, /decoded/i);
  assert.match(noPixels, /decoded/i);
  assert.match(noEncode, /prepared for display/i);
  assert.match(download, /downloaded/i);
  assert.match(denied, /shop staff only/i);
  assert.match(generic, /retry/i);

  // A refused photo is not retryable — it is an access answer, not a failure.
  assert.doesNotMatch(denied, /retry/i);

  for (const message of [importFailed, unreadable, noPixels, noEncode, download, generic]) {
    assert.doesNotMatch(message, /re-upload/i);
    assert.match(message, /retry/i);
  }
});

test("console diagnostics are safe: no links, no paths, bounded length", () => {
  const leaked = safeErrorDetail(
    new Error("fetch failed https://storage.example.com/private/abc.heic?sig=secret while reading /app/data/x.heic")
  );
  assert.doesNotMatch(leaked, /https?:\/\//);
  assert.doesNotMatch(leaked, /sig=secret/);
  assert.doesNotMatch(leaked, /\/app\/|x\.heic/);
  assert.ok(leaked.length <= 160);

  assert.match(safeErrorDetail(new Error("")), /no message/);
  assert.match(safeErrorDetail(null), /^Error: /);
});

test("safe diagnostics retain the real browser import rejection through wrappers", () => {
  const rejection = new TypeError("Failed to fetch dynamically imported module: https://example.com/assets/decoder.mjs?token=secret");
  const wrapped = new Error("The photo decoder could not be loaded.", { cause: rejection });
  const detail = safeErrorDetail(wrapped);
  assert.match(detail, /^TypeError: Failed to fetch dynamically imported module:/);
  assert.doesNotMatch(detail, /token=|https:|example\.com|photo decoder could not be loaded/);
  assert.doesNotMatch(safeErrorDetail(new Error("Cannot read C:\\private\\image.heic")), /private|image\.heic/);
  assert.doesNotMatch(safeErrorDetail(new Error("Cannot read data:image/heic;base64,PRIVATE_BYTES")), /PRIVATE_BYTES/);
});

test("Node codec compatibility only (browser bundling is covered by the browser smoke entry)", async () => {
  const mod = await import("libheif-js/libheif-wasm/libheif-bundle.mjs");
  const factory = mod.default || mod;
  const libheif = await Promise.resolve(typeof factory === "function" ? factory() : factory);
  assert.equal(typeof libheif.HeifDecoder, "function");
  const decoder = new libheif.HeifDecoder();
  assert.equal(typeof decoder.decode, "function");
});

// Point HEIC_FIXTURE at any .heic file to exercise the real decode path, e.g.
//   HEIC_FIXTURE=/path/to/photo.heic node --test tests/onsiteImage.test.js
// No private photo bytes are committed to the repo.
test("a real HEIC decodes to pixels", { skip: !process.env.HEIC_FIXTURE }, async () => {
  const mod = await import("libheif-js/libheif-wasm/libheif-bundle.mjs");
  const factory = mod.default || mod;
  const libheif = await Promise.resolve(typeof factory === "function" ? factory() : factory);
  const bytes = await readFile(process.env.HEIC_FIXTURE);

  const images = new libheif.HeifDecoder().decode(new Uint8Array(bytes));
  assert.ok(images.length > 0, "no image inside the HEIC");

  const image = images[0];
  const width = image.get_width();
  const height = image.get_height();
  assert.ok(width > 0 && height > 0, "decoded size is empty");

  const frame = { data: new Uint8ClampedArray(width * height * 4), width, height };
  const painted = await new Promise((resolve) => image.display(frame, (result) => resolve(!!result)));
  assert.equal(painted, true, "decoder returned no picture");

  let lit = 0;
  for (let i = 0; i < frame.data.length; i += 4) {
    if (frame.data[i] + frame.data[i + 1] + frame.data[i + 2] > 24) lit++;
  }
  assert.ok(lit > width * height * 0.5, "decoded pixels are blank");
  images.forEach((img) => img.free?.());
});