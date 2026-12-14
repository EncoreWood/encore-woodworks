import test from "node:test";
import assert from "node:assert/strict";
import { isHeicLike, jpegNameFor, photoErrorMessage } from "../src/lib/onsiteImage.js";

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

test("errors read usefully and never leak a file uri", () => {
  const denied = photoErrorMessage({ response: { status: 403 } });
  assert.match(denied, /shop staff only/i);

  const heic = photoErrorMessage({ code: "heic_decode_failed" });
  assert.match(heic, /HEIC/i);
  assert.match(heic, /re-upload/i);

  const generic = photoErrorMessage(new Error("boom"));
  assert.match(generic, /retry/i);
  assert.doesNotMatch(denied + heic + generic, /https?:\/\//);
});