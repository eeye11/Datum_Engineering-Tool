/*
 * ========================================================
 * A DISTRIBUTED LOAD SHOWS ITS SPAN WHILE IT IS BEING CHOSEN
 * ========================================================
 *
 * A Distributed Load placed on a body asks for its region in two clicks: the
 * start, then the end. Until the second click there is no load yet - so the
 * preview of the region being traced is the only sign of it on the sheet, and
 * it has to follow the cursor.
 *
 * These checks read the live preview the canvas would draw after the first
 * click, at two different cursor positions, and prove that:
 *
 *   - a span IS previewed before the end has been placed;
 *   - it starts where the start was clicked and ends at the cursor;
 *   - it moves as the cursor moves;
 *   - it follows the ordinary construction point, so a snap is honoured;
 *   - it is gone (replaced by the arrow field) once both ends exist.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, error } = bootApp();

if (error) throw error;

const CANVAS = { width: 800, height: 600 };

let state;
let ds;
let preview;

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  ds = require(locate("drawing-state.js")).default;
  preview = require(locate("preview.js"));

  const canvas =
    window.document.getElementById("canvas") || window.document.body;
  canvas.getBoundingClientRect = () => ({
    width: CANVAS.width,
    height: CANVAS.height,
    top: 0,
    left: 0,
    right: CANVAS.width,
    bottom: CANVAS.height,
  });
});

after(() => window.close());

const resolutionAt = (point) => ({
  effectiveConstructionPoint: point,
  rawPointerPoint: point,
  snapCandidate: null,
  inference: null,
});

function beginSpanLoad(start) {
  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };
  state.activeTool = "distributed-load";

  /*
   * A body under the click, so the tool takes the body path - the one that
   * asks for the region with two points and used to show nothing.
   */
  const beam = ds.geometryFactories.beam(
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { geometry: { depth: 8 } },
  );
  beam.id = "span-beam";

  state.objects.push(beam);

  ds.setInteraction(state, {
    phase: "distributed-load-start",
    loadSourceId: beam.id,
    loadStart: null,
    loadEnd: null,
    loadDirection: null,
    loadMagnitude: 0,
  });

  /* First click: the start of the region. */
  preview.updatePreview(resolutionAt(start));

  return beam;
}

test("a load's span is previewed after its start is placed", () => {
  const start = { x: 40, y: 0 };

  beginSpanLoad(start);

  /* Nothing is previewed before the start exists - the tool is waiting. */
  assert.equal(state.interaction.preview, null);

  state.interaction.phase = "distributed-load-end";
  state.interaction.loadStart = { ...start };

  preview.updatePreview(resolutionAt({ x: 120, y: 0 }));

  const drawn = state.interaction.preview;

  assert.ok(drawn, "the span is previewed while the end is being chosen");
  assert.equal(drawn.type, "line");
  assert.deepEqual(drawn.geometry.start, start);
  assert.equal(drawn.geometry.end.x, 120);
  assert.equal(drawn.geometry.end.y, 0);
});

test("the span preview follows the cursor", () => {
  const start = { x: 40, y: 0 };

  beginSpanLoad(start);

  state.interaction.phase = "distributed-load-end";
  state.interaction.loadStart = { ...start };

  preview.updatePreview(resolutionAt({ x: 90, y: 0 }));
  const near = { ...state.interaction.preview };

  preview.updatePreview(resolutionAt({ x: 170, y: 0 }));
  const far = { ...state.interaction.preview };

  assert.deepEqual(near.geometry.start, start);
  assert.deepEqual(far.geometry.start, start, "the placed end does not move");
  assert.notEqual(near.geometry.end.x, far.geometry.end.x, "the moving end follows the pointer");
  assert.equal(far.geometry.end.x, 170);
});

test("the span preview ends at the snapping construction point", () => {
  const start = { x: 40, y: 0 };

  beginSpanLoad(start);

  state.interaction.phase = "distributed-load-end";
  state.interaction.loadStart = { ...start };

  /*
   * The resolver snaps the point to a body end; the preview must end there,
   * not at the raw pointer, because that is where the click will land.
   */
  preview.updatePreview({
    ...resolutionAt({ x: 198, y: 3 }),
    effectiveConstructionPoint: { x: 200, y: 0 },
  });

  assert.equal(state.interaction.preview.geometry.end.x, 200);
  assert.equal(state.interaction.preview.geometry.end.y, 0);
});

test("the span preview gives way to the arrow field", () => {
  const start = { x: 40, y: 0 };

  beginSpanLoad(start);

  state.interaction.phase = "distributed-load-end";
  state.interaction.loadStart = { ...start };

  preview.updatePreview(resolutionAt({ x: 140, y: 0 }));

  assert.equal(state.interaction.preview?.type, "line");

  /* Both ends are now in: the region exists and the vector step begins. */
  state.interaction.phase = "distributed-load-vector";
  state.interaction.loadStart = { x: 40, y: 0 };
  state.interaction.loadEnd = { x: 140, y: 0 };

  preview.updatePreview(resolutionAt({ x: 90, y: 30 }));

  const drawn = state.interaction.preview;

  assert.ok(drawn, "the region is previewed in the vector step");
  assert.equal(drawn.type, "load");
  assert.equal(drawn.geometry.start.x, 40);
  assert.equal(drawn.geometry.end.x, 140);
});
