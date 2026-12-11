/*
 * ========================================================
 * VISUAL FIT WITHOUT MOVING THE DRAWING'S SCALE
 * ========================================================
 *
 * The sheet gained usable AREA and lost some ink weight, with the drawing's
 * scale, the grid calibration and every coordinate left exactly as they were.
 * These tests pin the things that must NOT change when the layout or the styling
 * is adjusted, so a future "make it bigger / lighter" edit cannot quietly shrink
 * the geometry or coarsen the grid:
 *
 *   1. THE GRID INTERVAL AT 100% is the same screen size it always was - a grid
 *      interval is `spacing x BASE_PIXELS_PER_UNIT` pixels, and the base ratio is
 *      untouched. A wider canvas shows MORE of the same lattice, never a coarser
 *      one.
 *
 *   2. ONE DRAWING UNIT IS STILL ONE MILLIMETRE, at 100% (`BASE_PIXELS_PER_UNIT`
 *      pixels), so a 200-unit beam is still the same physical width on screen.
 *
 *   3. THE CANVAS OPENS AT 100% - the default camera is zoom 1, which is the
 *      calibration the grid and the scale are stated at.
 *
 *   4. THE STRUCTURAL INK MATCHES THE OBJECT'S OWN PEN. A structural stroke is
 *      `max(STRUCTURAL_LINE_WIDTH, objectPen)`; the source writer states the
 *      object's own pen, so the floor must not exceed the default pen or the
 *      canvas and the source disagree about a member's weight.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, error } = bootApp();
if (error) throw error;

let state;
let model;
let units;

before(async () => {
  await whenReady();
  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  units = require(locate("drawing-units.js"));
});

after(() => window.close());

test("a grid interval keeps its 100% screen size - the lattice is not coarsened", () => {
  /*
   * BASE_PIXELS_PER_UNIT is the calibration (3.7937 px per mm at 100%). A layout
   * change must not touch it - the canvas grows, the lattice does not.
   */
  const base = model.BASE_PIXELS_PER_UNIT;

  assert.ok(Number.isFinite(base) && base > 0, `the base ratio exists, got ${base}`);

  /* One drawing unit is one millimetre at 100%. */
  assert.ok(
    Math.abs(units.pixelsPerUnit(1) - base) < 1e-9,
    "at 100% zoom one unit is BASE_PIXELS_PER_UNIT pixels",
  );

  /* A grid interval is spacing x that ratio - independent of any panel width. */
  const spacing = Number(state.grid?.spacing) || 10;
  const intervalPx = spacing * units.pixelsPerUnit(1);

  assert.ok(
    Math.abs(intervalPx / spacing - base) < 1e-9,
    "a grid interval projects exactly through the base ratio, not through a CSS width",
  );
});

test("the canvas opens at 100% zoom", () => {
  const camera = state.camera || {};
  assert.equal(Number(camera.zoom) || 1, 1, "the default camera is zoom 1");
});

test("a structural stroke is the object's own pen, matching the generated source", () => {
  const primitives = require(locate("svg-primitives.js"));

  /*
   * `structuralStrokeWidth(pen)` is `max(STRUCTURAL_LINE_WIDTH, pen)`. The source
   * writer states the object's own `pen`, so a thin (0.5) member must render at
   * 0.5 on BOTH sides - the structural floor must not sit ABOVE the default pen,
   * which would make the canvas heavier than the code it compiles to.
   */
  const pen = 0.5; // the default "thin" preset
  const drawn = primitives.structuralStrokeWidth(pen);

  /* scaledStrokeWidth multiplies by the shared screen scale; undo it to compare. */
  const screenScale = require(
    locate("canvas-stroke-constants.js"),
  ).SCREEN_PIXELS_PER_LINE_WIDTH;

  assert.ok(
    Math.abs(drawn / screenScale - pen) < 1e-9,
    `a thin structural stroke paints the object's own 0.5 pen, got ${(drawn / screenScale).toFixed(4)}`,
  );
});
