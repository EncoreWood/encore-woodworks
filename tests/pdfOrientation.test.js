// Focused synthetic tests for per-page PDF orientation and the coordinate
// frame mapping used by the plan viewer.
//
//   node tests/pdfOrientation.test.js
//
// The PDF.js cases build tiny real PDFs in memory (raw, uncompressed objects),
// then run the *actual* pdfjs-dist text pipeline over them — real text matrices
// and real intrinsic /Rotate — so the detector is exercised against the same
// numbers the app receives.

import assert from "node:assert/strict";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  CANON_ROTATION,
  analyzeTextItems,
  desiredRotation,
  docKeyFromUrl,
  invertDelta,
  loadOverrides,
  mapPoint,
  mapRect,
  normalizeAngle,
  saveOverrides,
  snapToAxis,
  textDirectionAngle,
} from "../src/lib/pdfOrientation.js";

// ── Tiny PDF writer ──────────────────────────────────────────────────────────

// Each page: { width, height, rotate, texts: [{ text, x, y, matrix }] }
function buildPdf(pages) {
  const objects = []; // 1-based
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = add("<< /Type /Catalog /Pages 2 0 R >>");
  assert.equal(catalogId, 1);
  const pagesId = add(""); // filled in once kids are known
  const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  const pageIds = [];
  for (const page of pages) {
    const content = (page.texts || [])
      .map((t) => {
        const m = t.matrix || [1, 0, 0, 1];
        const tm = `${m[0]} ${m[1]} ${m[2]} ${m[3]} ${t.x ?? 72} ${t.y ?? 700}`;
        const escaped = String(t.text).replace(/([()\\])/g, "\\$1");
        return `BT /F1 ${t.size ?? 18} Tf ${tm} Tm (${escaped}) Tj ET`;
      })
      .join("\n");
    const contentId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const rotate = page.rotate ? ` /Rotate ${page.rotate}` : "";
    const pageId = add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}]${rotate} ` +
        `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(out.length);
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

async function readPages(bytes) {
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: false }).promise;
  const result = [];
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 }); // intrinsic /Rotate applied once
    const text = await page.getTextContent();
    result.push({ page, viewport, items: text.items });
  }
  await doc.destroy();
  return result;
}

// The app's own decision path, end to end, for one page.
function decide(entry) {
  const intrinsic = normalizeAngle(entry.page.rotate || 0);
  const analysis = analyzeTextItems(entry.items, entry.viewport.transform);
  const { rotation, source } = desiredRotation(intrinsic, analysis);
  return { intrinsic, analysis, rotation, source };
}

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error });
  }
}
async function testAsync(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error });
  }
}

const H = [1, 0, 0, 1]; // text reading right
const UP = [0, 1, -1, 0]; // text reading up the page (screen 270)
const DOWN = [0, -1, 1, 0]; // text reading down the page (screen 90)
const FLIP = [-1, 0, 0, -1]; // upside down (screen 180)

const LONG = "KITCHEN ELEVATION NORTH WALL";
const LONG2 = "BASE CABINETS AND UPPER CABINETS";

// ── Geometry helpers ─────────────────────────────────────────────────────────

test("normalizeAngle wraps into 0–360", () => {
  assert.equal(normalizeAngle(-90), 270);
  assert.equal(normalizeAngle(450), 90);
  assert.equal(normalizeAngle(0), 0);
});

test("snapToAxis accepts right angles and rejects skewed text", () => {
  assert.equal(snapToAxis(2), 0);
  assert.equal(snapToAxis(88), 90);
  assert.equal(snapToAxis(182), 180);
  assert.equal(snapToAxis(271), 270);
  assert.equal(snapToAxis(45), null);
  assert.equal(snapToAxis(120), null);
});

test("textDirectionAngle composes text matrix with the viewport", () => {
  const identity = [1, 0, 0, -1, 0, 792];
  const dir = (m) => normalizeAngle(textDirectionAngle({ transform: m }, identity));
  assert.equal(dir(H), 0);
  assert.equal(dir(UP), 270);
  assert.equal(dir(DOWN), 90);
  assert.equal(dir(FLIP), 180);
});

test("dimension numerals and single letters are not evidence", () => {
  const identity = [1, 0, 0, -1, 0, 792];
  const items = [
    { str: "24 1/2", transform: H },
    { str: "13 5/16\"", transform: H },
    { str: "W", transform: H },
    { str: "  ", transform: H },
  ];
  const analysis = analyzeTextItems(items, identity);
  assert.equal(analysis.reliable, false);
  assert.equal(desiredRotation(0, analysis).rotation, 0);
});

test("competing directions are rejected", () => {
  const identity = [1, 0, 0, -1, 0, 792];
  const items = [
    { str: LONG, transform: H },
    { str: LONG2, transform: UP },
  ];
  const analysis = analyzeTextItems(items, identity);
  assert.equal(analysis.reliable, false);
  assert.equal(desiredRotation(0, analysis).source, "authored");
});

test("weak evidence is rejected", () => {
  const identity = [1, 0, 0, -1, 0, 792];
  const analysis = analyzeTextItems([{ str: "PLAN", transform: H }], identity);
  assert.equal(analysis.reliable, false);
});

test("mapRect/mapPoint round-trip at every angle", () => {
  const rect = { x: 0.12, y: 0.34, w: 0.2, h: 0.08 };
  for (const delta of [0, 90, 180, 270]) {
    const there = mapRect(rect, delta);
    const back = mapRect(there, invertDelta(delta));
    for (const key of ["x", "y", "w", "h"]) {
      assert.ok(Math.abs(back[key] - rect[key]) < 1e-9, `${key} @${delta}`);
    }
  }
  const point = { x: 0.2, y: 0.7 };
  for (const delta of [0, 90, 180, 270]) {
    const there = mapPoint(point, delta);
    const back = mapPoint(there, invertDelta(delta));
    assert.ok(Math.abs(back.x - point.x) < 1e-9);
    assert.ok(Math.abs(back.y - point.y) < 1e-9);
  }
});

test("90° clockwise maps top-left to top-right", () => {
  assert.deepEqual(mapPoint({ x: 0, y: 0 }, 90), { x: 1, y: 0 });
  assert.deepEqual(mapPoint({ x: 0, y: 0 }, 270), { x: 0, y: 1 });
  assert.deepEqual(mapPoint({ x: 0, y: 0 }, 180), { x: 1, y: 1 });
  const r = mapRect({ x: 0, y: 0, w: 0.5, h: 0.25 }, 90);
  assert.deepEqual(r, { x: 0.75, y: 0, w: 0.25, h: 0.5 });
});

test("annotation round trip survives rotation and zoom", () => {
  // A stored (canonical) pin at 30% across, 40% down a page.
  const stored = { x: 0.3, y: 0.4 };
  for (const delta of [0, 90, 180, 270]) {
    for (const [w, h] of [
      [595, 842],
      [842, 595],
      [1200, 1697],
    ]) {
      const shown = mapPoint(stored, delta);
      const pixels = { x: shown.x * w, y: shown.y * h };
      // Pointer lands on those pixels → inverse back to storage space.
      const back = mapPoint({ x: pixels.x / w, y: pixels.y / h }, invertDelta(delta));
      assert.ok(Math.abs(back.x - stored.x) < 1e-9, `x ${delta} ${w}x${h}`);
      assert.ok(Math.abs(back.y - stored.y) < 1e-9, `y ${delta} ${w}x${h}`);
    }
  }
});

// ── Overrides ────────────────────────────────────────────────────────────────

test("manual overrides persist per page and per document, without URL secrets", () => {
  const memory = new Map();
  globalThis.localStorage = {
    getItem: (k) => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => memory.set(k, String(v)),
    removeItem: (k) => memory.delete(k),
  };

  const url = "https://cdn.example.com/files/plan-abc123.pdf?token=SUPERSECRET&expires=99";
  const key = docKeyFromUrl(url);
  assert.equal(docKeyFromUrl("https://cdn.example.com/files/plan-abc123.pdf?token=OTHER"), key);
  assert.notEqual(docKeyFromUrl("https://cdn.example.com/files/plan-zzz999.pdf"), key);

  saveOverrides(key, { 2: 270, 5: 90 });
  const loaded = loadOverrides(key);
  assert.deepEqual(loaded, { 2: 270, 5: 90 });
  assert.equal(loadOverrides(docKeyFromUrl("https://cdn.example.com/files/other.pdf")).length, undefined);

  // Reset page 2 back to Auto, keep page 5 manual.
  const next = { ...loaded };
  delete next[2];
  saveOverrides(key, next);
  assert.deepEqual(loadOverrides(key), { 5: 90 });

  // Nothing written may contain the token or the query string.
  const dump = [...memory.entries()].map(([k, v]) => `${k}=${v}`).join("|");
  assert.ok(!dump.includes("SUPERSECRET"));
  assert.ok(!dump.includes("token="));
  assert.ok(!dump.includes("?"));
  delete globalThis.localStorage;
});

test("corrupt override storage never throws", () => {
  globalThis.localStorage = {
    getItem: () => "{not json",
    setItem: () => {
      throw new Error("quota");
    },
    removeItem: () => {},
  };
  assert.deepEqual(loadOverrides("abc"), {});
  saveOverrides("abc", { 1: 90 }); // must not throw
  delete globalThis.localStorage;
});

// ── Real PDF.js cases ────────────────────────────────────────────────────────

async function main() {
  // 1. Sideways landscape drawing on a portrait page — the reported case.
  await testAsync("sideways landscape drawing on a portrait page opens upright", async () => {
    const bytes = buildPdf([
      {
        width: 612,
        height: 792,
        texts: [
          { text: LONG, x: 120, y: 300, matrix: UP },
          { text: LONG2, x: 160, y: 300, matrix: UP },
        ],
      },
    ]);
    const [entry] = await readPages(bytes);
    const { analysis, rotation, source } = decide(entry);
    assert.equal(analysis.reliable, true);
    assert.equal(analysis.angle, 270);
    assert.equal(rotation, 90, "rotating 90° clockwise turns upward text to reading right");
    assert.equal(source, "auto");
  });

  // 2. Already upright portrait page stays upright.
  await testAsync("upright portrait page stays upright", async () => {
    const bytes = buildPdf([
      { width: 612, height: 792, texts: [{ text: LONG, x: 72, y: 700, matrix: H }] },
    ]);
    const [entry] = await readPages(bytes);
    const { rotation, source } = decide(entry);
    assert.equal(rotation, 0);
    assert.equal(source, "auto");
  });

  // 3. Already upright landscape page stays upright.
  await testAsync("upright landscape page stays upright", async () => {
    const bytes = buildPdf([
      { width: 792, height: 612, texts: [{ text: LONG, x: 72, y: 540, matrix: H }] },
    ]);
    const [entry] = await readPages(bytes);
    const { rotation } = decide(entry);
    assert.equal(rotation, 0);
  });

  // 4. Both 90° directions.
  await testAsync("text reading down the page rotates 270°", async () => {
    const bytes = buildPdf([
      { width: 612, height: 792, texts: [{ text: LONG, x: 300, y: 700, matrix: DOWN }] },
    ]);
    const [entry] = await readPages(bytes);
    const { analysis, rotation } = decide(entry);
    assert.equal(analysis.angle, 90);
    assert.equal(rotation, 270);
  });

  // 5. 180°.
  await testAsync("upside-down text rotates 180°", async () => {
    const bytes = buildPdf([
      { width: 612, height: 792, texts: [{ text: LONG, x: 400, y: 300, matrix: FLIP }] },
    ]);
    const [entry] = await readPages(bytes);
    const { analysis, rotation } = decide(entry);
    assert.equal(analysis.angle, 180);
    assert.equal(rotation, 180);
  });

  // 6. Intrinsic /Rotate is honoured exactly once.
  await testAsync("intrinsic /Rotate is applied once, not twice", async () => {
    const bytes = buildPdf([
      {
        width: 612,
        height: 792,
        rotate: 90,
        texts: [{ text: LONG, x: 300, y: 700, matrix: H }],
      },
    ]);
    const [entry] = await readPages(bytes);
    assert.equal(entry.page.rotate, 90);
    const { intrinsic, analysis, rotation } = decide(entry);
    assert.equal(intrinsic, 90);
    // The intrinsic turn makes horizontal text point down on screen…
    assert.equal(analysis.angle, 90);
    // …so the upright viewport rotation is 0, undoing the author's turn.
    assert.equal(rotation, 0);
  });

  await testAsync("intrinsic /Rotate 270 with text already turned the same way needs no extra turn", async () => {
    const bytes = buildPdf([
      {
        width: 612,
        height: 792,
        rotate: 270,
        // Authored reading down the page, so the 270° intrinsic turn leaves it reading right.
        texts: [{ text: LONG, x: 300, y: 700, matrix: DOWN }],
      },
    ]);
    const [entry] = await readPages(bytes);
    const { analysis, rotation } = decide(entry);
    assert.equal(analysis.angle, 0); // intrinsic turn already made it read right
    assert.equal(rotation, 270);
  });

  await testAsync("intrinsic /Rotate 270 with text reading up the page corrects to 90", async () => {
    const bytes = buildPdf([
      {
        width: 612,
        height: 792,
        rotate: 270,
        texts: [{ text: LONG, x: 120, y: 300, matrix: UP }],
      },
    ]);
    const [entry] = await readPages(bytes);
    const { analysis, rotation } = decide(entry);
    assert.equal(analysis.angle, 180); // the author's turn left it reading left
    assert.equal(rotation, 90);
  });

  // 7. Mixed orientation packet — each page decided on its own.
  await testAsync("mixed-orientation packet is decided per page", async () => {
    const bytes = buildPdf([
      { width: 612, height: 792, texts: [{ text: LONG, x: 120, y: 300, matrix: UP }] },
      { width: 612, height: 792, texts: [{ text: LONG, x: 72, y: 700, matrix: H }] },
      { width: 612, height: 792, texts: [{ text: LONG, x: 400, y: 300, matrix: FLIP }] },
    ]);
    const entries = await readPages(bytes);
    assert.equal(entries.length, 3);
    const rotations = entries.map((e) => decide(e).rotation);
    assert.deepEqual(rotations, [90, 0, 180]);
  });

  // 8. Scan / no text stays as authored.
  await testAsync("scan with no text layer stays as authored", async () => {
    const bytes = buildPdf([
      { width: 612, height: 792, texts: [] },
      { width: 792, height: 612, rotate: 90, texts: [] },
    ]);
    const entries = await readPages(bytes);
    const first = decide(entries[0]);
    const second = decide(entries[1]);
    assert.equal(first.analysis.reliable, false);
    assert.equal(first.rotation, 0);
    assert.equal(second.rotation, 90, "author's /Rotate is kept, not guessed from shape");
  });

  // 9. Dimension callouts only (a real plan sheet often is mostly numbers).
  await testAsync("numeric dimension sheets are not guessed from shape", async () => {
    const bytes = buildPdf([
      {
        width: 612,
        height: 792,
        texts: [
          { text: "24 1/2", x: 100, y: 600, matrix: H },
          { text: "13 5/16", x: 100, y: 560, matrix: H },
          { text: "96", x: 100, y: 520, matrix: H },
          { text: "18 3/4", x: 100, y: 480, matrix: H },
        ],
      },
    ]);
    const [entry] = await readPages(bytes);
    const { analysis, rotation } = decide(entry);
    assert.equal(analysis.reliable, false);
    assert.equal(rotation, 0);
  });

  // 10. Predominant direction wins over a minority of rotated labels.
  await testAsync("predominant direction wins over a few rotated labels", async () => {
    const bytes = buildPdf([
      {
        width: 612,
        height: 792,
        texts: [
          { text: LONG, x: 120, y: 300, matrix: UP },
          { text: LONG2, x: 160, y: 300, matrix: UP },
          { text: "BASE CABINETS", x: 200, y: 300, matrix: UP },
          { text: "TALL", x: 300, y: 300, matrix: H },
        ],
      },
    ]);
    const [entry] = await readPages(bytes);
    const { analysis, rotation } = decide(entry);
    assert.equal(analysis.reliable, true);
    assert.equal(analysis.angle, 270);
    assert.equal(rotation, 90);
  });

  // 11. The turn the viewer applies for each detected page angle.
  test("display turn relative to the 90° storage frame", () => {
    const turn = (rotation) => normalizeAngle(rotation - CANON_ROTATION);
    assert.equal(turn(90), 0); // already the legacy frame — nothing moves
    assert.equal(turn(0), 270);
    assert.equal(turn(180), 90);
    assert.equal(turn(270), 180);
  });

  // 12. Existing storage frame: a page that already displayed at 90 keeps its
  //     stored overlays exactly where they were.
  test("a page already displayed at 90° keeps stored overlays unmoved", () => {
    const stored = { x: 0.25, y: 0.5, w: 0.1, h: 0.2 };
    const delta = normalizeAngle(CANON_ROTATION - CANON_ROTATION);
    assert.equal(delta, 0);
    assert.deepEqual(mapRect(stored, delta), stored);
  });

  const failed = results.filter((r) => !r.ok);
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}`);
    if (!r.ok) console.log(`      ${r.error?.message}`);
  }
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
}

main();