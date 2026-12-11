/*
 * ========================================================
 * BEAM THICKNESS AND SUPPORT CONNECTION, ACROSS THE THREE VIEWS
 * ========================================================
 *
 * Two faults, both traced to one root each and fixed there:
 *
 *   1. BEAM THICKNESS. The canvas projected the beam's ENDPOINTS at
 *      `BASE_PIXELS_PER_UNIT * zoom` pixels per unit, but added the beam's
 *      DEPTH through `worldLength`, which multiplied by the bare `zoom`. So a
 *      20-unit beam drew 20 px tall on a sheet where its own outline spans
 *      `20 * BASE_PIXELS_PER_UNIT` px - every symbol (beam depth, support size,
 *      joint radius) was `BASE_PIXELS_PER_UNIT` times too small against the
 *      drawing, and the generated source disagreed with the sheet about how
 *      thick the member is. `worldLength` now converts with the SAME
 *      `cameraScale()` the coordinates use, so the canvas, the source and the
 *      compiled picture state one thickness.
 *
 *   2. SUPPORT SEPARATION. The support apex sits exactly on the beam's FACE
 *      (`SUPPORT_FACE_CLEARANCE` is zero), so there is no gap to bridge - but a
 *      decorative "stem" was drawn from the attachment (on the CENTRELINE,
 *      inside the beam) out to the symbol. On the sheet that reads as a
 *      separation line crossing the member; the generated source writes only the
 *      symbol. The stem is now drawn only when a real clearance exists, so the
 *      Drawing Space connects the support cleanly to the beam.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();
if (error) throw error;

let state;
let model;
let canvasRender;
let writer;
let transformFor;

const CANVAS = { width: 900, height: 600 };

before(async () => {
  await whenReady();
  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  canvasRender = require(locate("canvas-render.js"));
  writer = require(locate("statics.js")).staticsSourceWriter;
  transformFor = require(
    locate("source-synchronization.js"),
  ).exportTransformFor;

  const canvas = document.querySelector(".drawing-canvas");
  Object.defineProperties(canvas, {
    clientWidth: { value: CANVAS.width, configurable: true },
    clientHeight: { value: CANVAS.height, configurable: true },
  });
  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    right: CANVAS.width,
    bottom: CANVAS.height,
    width: CANVAS.width,
    height: CANVAS.height,
  });
});

after(() => window.close());

function add(object) {
  const previous = model.snapshotDrawing(state);
  const stored = model.addObject(state, object);
  model.commitDrawingChange(state, previous);
  return stored;
}

function reset() {
  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };
}

/* The beam polygon the live overlay draws, as { heightPx, strokeWidth }. */
function overlayBeamPolygon() {
  canvasRender.renderCurrentDrawing();
  const overlay = document.querySelector(".drawing-overlay");
  const polys = overlay ? [...overlay.querySelectorAll("polygon")] : [];
  const poly = polys[0];
  if (!poly) return null;
  const points = poly
    .getAttribute("points")
    .split(" ")
    .map((s) => s.split(",").map(Number));
  const ys = points.map((p) => p[1]);
  return {
    heightPx: Math.max(...ys) - Math.min(...ys),
    strokeWidth: Number(poly.getAttribute("stroke-width")),
    points,
  };
}

test("a beam's drawn depth matches its source depth, through the camera", () => {
  for (const zoom of [1, 2, 0.5]) {
    reset();
    state.camera = { zoom, panX: 0, panY: 0 };
    const beam = add(
      model.geometryFactories.beam(
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { geometry: { depth: 20 } },
      ),
    );
    beam.geometry.depth = 20;

    const drawn = overlayBeamPolygon();
    assert.ok(drawn, `the beam is drawn at zoom ${zoom}`);

    /* One drawing unit is BASE_PIXELS_PER_UNIT * zoom overlay pixels. */
    const expected = 20 * model.BASE_PIXELS_PER_UNIT * zoom;

    assert.ok(
      Math.abs(drawn.heightPx - expected) < 0.5,
      `at zoom ${zoom} the beam is ${expected.toFixed(2)} px deep, got ${drawn.heightPx.toFixed(2)}`,
    );
  }
});

test("a beam's source outline states the same depth the canvas draws", () => {
  reset();
  const beam = add(
    model.geometryFactories.beam(
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { geometry: { depth: 20 } },
    ),
  );
  beam.geometry.depth = 20;

  const transform = transformFor(state.objects);
  const source = writer(beam, { state, allObjects: state.objects, transform });

  /* In export space the outline's Y span is depth * factor. */
  const coords = [...String(source).matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g)].map(
    (m) => Number(m[2]),
  );
  const sourceDepth = Math.max(...coords) - Math.min(...coords);

  assert.ok(
    Math.abs(sourceDepth - 20 * transform.factor) < 0.05,
    `the source states ${(20 * transform.factor).toFixed(3)} units of depth, got ${sourceDepth.toFixed(3)}`,
  );

  /* And the canvas draws that same depth, in its own pixels. */
  const drawn = overlayBeamPolygon();
  assert.ok(
    Math.abs(drawn.heightPx - 20 * model.BASE_PIXELS_PER_UNIT) < 0.5,
    `the canvas draws the same 20-unit depth, got ${drawn.heightPx.toFixed(2)} px`,
  );
});

test("a support connects to the beam with no separation line through the body", () => {
  reset();
  const beam = add(
    model.geometryFactories.beam(
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { geometry: { depth: 20 } },
    ),
  );
  beam.geometry.depth = 20;

  const support = add(
    model.geometryFactories["pin-support"](
      { x: 0, y: -10 },
      { parentId: beam.id, attachment: { fraction: 0, unit: "fraction" } },
    ),
  );
  support.parentId = beam.id;
  support.attachment = { fraction: 0, unit: "fraction" };
  support.geometry.flipped = false;

  canvasRender.renderCurrentDrawing();
  const overlay = document.querySelector(".drawing-overlay");
  const lines = overlay ? [...overlay.querySelectorAll("line")] : [];

  /*
   * THE DECORATIVE STEM IS GONE. It was a thin `stroke-opacity=0.75` line from
   * the centreline attachment out to the symbol, drawn only by the canvas and
   * never by the source - the separation line the student saw.
   */
  const stems = lines.filter(
    (line) => line.getAttribute("stroke-opacity") === "0.75",
  );
  assert.equal(
    stems.length,
    0,
    `no support stem line is drawn, found ${stems.length}`,
  );

  /* And the source states the support without any stem either. */
  const transform = transformFor(state.objects);
  const source = writer(support, {
    state,
    allObjects: state.objects,
    transform,
  });
  assert.ok(source && /draw=/.test(source), "the support writes its symbol");
});
