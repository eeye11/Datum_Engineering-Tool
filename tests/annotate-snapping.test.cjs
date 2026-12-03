/*
 * ========================================================
 * ANNOTATE TOOLS SNAP LIKE EVERY OTHER TOOL
 * ========================================================
 *
 * A note, a label, a leader, a callout, an arrow, a symbol, a tolerance and a
 * table are placed by clicks on the sheet - and those clicks used to be taken
 * RAW. That made them the only tools in the application with no snapping at
 * all: a leader put near a corner landed a pixel off it, and a callout meant to
 * sit level with what it names had to be judged by eye.
 *
 * This pins the two properties the fix is about:
 *
 *   1. THE POINT SNAPS TO A FEATURE. A hover a few pixels off a line's end
 *      resolves to that end, because the shared snap search answers it.
 *   2. AND TO THE GRID AWAY FROM ANYTHING. A hover on empty sheet resolves to
 *      the grid, so a mark lands on a whole millimetre rather than between two.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();
if (error) throw error;

let state;
let model;
let pointer;
let canvas;

const CANVAS = { width: 900, height: 600 };

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  pointer = require(locate("pointer.js"));

  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };
  state.grid = { ...(state.grid || {}), visible: true, spacing: 10 };

  canvas = document.querySelector(".drawing-canvas");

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

/* A drawing point, in window pixels - the frame a pointer event carries. */
function at(point) {
  return model.engineeringToScreen(point, CANVAS, state);
}

/*
 * RESOLVE A POINTER AT A WINDOW POSITION, through the tool's real entry point.
 *
 * `resolvePointerEvent` is what a canvas move and a canvas click both go
 * through, so a test that uses it is testing the pipeline the student's own
 * pointer uses - not a shortcut beside it.
 */
function resolveAt(screen) {
  return pointer.resolvePointerEvent({
    clientX: screen.x,
    clientY: screen.y,
    shiftKey: false,
  });
}

test("a note placed beside a line's end snaps onto it", () => {
  const previous = model.snapshotDrawing(state);

  const line = model.addObject(
    state,
    model.geometryFactories.line({ x: -40, y: 20 }, { x: 40, y: 20 }),
  );

  model.commitDrawingChange(state, previous);
  model.setActiveTool(state, "note");

  const end = line.geometry.start;
  const endScreen = at(end);

  /*
   * SIX PIXELS RIGHT AND FIVE DOWN of the line's own end - inside the snap's
   * catch, and exactly the aim a student makes when they mean "on that corner".
   */
  const resolved = resolveAt({ x: endScreen.x + 6, y: endScreen.y + 5 });

  const placed = resolved.effectiveConstructionPoint;

  assert.ok(placed, "the pointer resolved to a point");

  assert.ok(
    Math.abs(placed.x - end.x) < 1e-6 && Math.abs(placed.y - end.y) < 1e-6,
    `expected (${end.x}, ${end.y}), got (${placed.x}, ${placed.y})`,
  );

  assert.ok(
    resolved.snappedPoint,
    "and it was a real snap, not a coincidence of the camera",
  );
});

test("a note placed on empty sheet snaps to the grid", () => {
  const previous = model.snapshotDrawing(state);

  /* One line far from the point we will place on, so only the grid can act. */
  model.addObject(
    state,
    model.geometryFactories.line({ x: -80, y: 80 }, { x: -60, y: 80 }),
  );
  model.commitDrawingChange(state, previous);
  model.setActiveTool(state, "note");

  const spacing = Number(state.grid.spacing) || 10;

  /* A screen point that is deliberately NOT on a grid line. */
  const screen = at({ x: 12.5, y: -37.5 });

  const placed = resolveAt(screen).effectiveConstructionPoint;

  const onGrid = (value) =>
    Math.abs(value / spacing - Math.round(value / spacing)) < 1e-6;

  assert.ok(
    onGrid(placed.x) && onGrid(placed.y),
    `(${placed.x}, ${placed.y}) is not on the ${spacing} grid`,
  );
});

test("a leader's second click aligns to the point it started from", () => {
  model.setActiveTool(state, "callout");

  state.interaction.annotateStage = "anchor";
  state.interaction.annotateStart = { x: 25, y: -5 };
  state.interaction.annotateEnd = null;

  const startScreen = at({ x: 25, y: -5 });

  /*
   * A few pixels to the right and well BELOW the start: the free axis follows
   * the pointer, and the row is pulled to the start's own - which is what makes
   * the pen come out exactly plumb with where it began.
   */
  const placed = resolveAt({ x: startScreen.x + 20, y: startScreen.y + 40 })
    .effectiveConstructionPoint;

  assert.equal(
    Math.round(placed.x * 1000) / 1000,
    25,
    `the leader's second point should stay on x=25, got (${placed.x}, ${placed.y})`,
  );

  assert.ok(
    placed.y !== -5,
    "and its other axis still follows the pointer",
  );

  state.interaction.annotateStage = "idle";
  state.interaction.annotateStart = null;
});
