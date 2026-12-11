/*
 * ========================================================
 * DIMENSIONING THE ANGLE OF AN IRREGULAR POLYGON
 * ========================================================
 *
 * An irregular (freeform) polygon is a closed outline of straight sides, and a
 * student dimensioning its angle means TWO SIDES. Two things stopped that from
 * working at all:
 *
 *   - a freeform polygon was not registered with the measurement layer, so it
 *     published no vertices and no sides - not a single side could be selected;
 *   - a regular polygon published vertices but no segments, so its sides were
 *     not straight references either.
 *
 * Both are fixed at the source: `polygon` and `freeform-polygon` now publish a
 * CLOSED chain of `vertex{i}` and `segment{i}Start/End/Mid` anchors, and the
 * angle tool searches both shapes' sides.
 *
 * These tests drive the real click path - canvas click -> angle handler -> the
 * interaction - and assert the two visible outcomes the student needs:
 *
 *   1. each side can be selected (the reference names its side);
 *   2. after the two sides are clicked the measurement is COMPLETE, moves to
 *      placement, and its preview follows the cursor.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();
if (error) throw error;

let state;
let model;
let measurement;
let canvas;

const CANVAS = { width: 900, height: 600 };

const OUTLINE = [
  { x: -40, y: -30 },
  { x: 30, y: -35 },
  { x: 45, y: 10 },
  { x: 5, y: 40 },
  { x: -35, y: 20 },
];

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  measurement = require(locate("measurement-core.js")).default;

  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };
  state.grid = { ...(state.grid || {}), visible: true, spacing: 10 };
  state.objectSnap = { ...(state.objectSnap || {}), enabled: true };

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

function add(object) {
  const previous = model.snapshotDrawing(state);
  const stored = model.addObject(state, object);
  model.commitDrawingChange(state, previous);
  return stored;
}

function reset() {
  state.objects = [];
  state.selection.selectedObjectIds = [];
  model.clearInteraction(state);
  state.interaction.dimensionStage = null;
  state.interaction.dimensionFirstRef = null;
  state.camera = { zoom: 1, panX: 0, panY: 0 };
}

function clickEvent(point) {
  const screen = model.engineeringToScreen(point, CANVAS, state);
  return {
    clientX: screen.x,
    clientY: screen.y,
    shiftKey: false,
    button: 0,
    pointerId: 1,
    detail: 1,
    target: canvas,
    preventDefault() {},
    stopPropagation() {},
  };
}

test("an irregular polygon publishes a closed chain of vertices and sides", () => {
  reset();
  const polygon = add(model.geometryFactories["freeform-polygon"](OUTLINE));

  const names = measurement.anchorOptions(polygon) || [];

  /* Every vertex is a reference, and every side is a start/end pair. */
  for (let index = 0; index < OUTLINE.length; index += 1) {
    assert.ok(names.includes(`vertex${index}`), `vertex ${index} is published`);
  }

  /*
   * The chain is CLOSED, so there are as many sides as vertices - the last
   * side runs from the final vertex back to the first.
   */
  for (let index = 0; index < OUTLINE.length; index += 1) {
    assert.ok(
      names.includes(`segment${index}Start`) &&
        names.includes(`segment${index}End`),
      `side ${index} is published`,
    );
  }

  const start = measurement.resolveAnchor(polygon, "segment0Start");
  const end = measurement.resolveAnchor(polygon, "segment0End");

  assert.ok(
    Math.abs(start.x - OUTLINE[0].x) < 1e-6 &&
      Math.abs(start.y - OUTLINE[0].y) < 1e-6,
    "the first side starts at the first vertex",
  );
  assert.ok(
    Math.abs(end.x - OUTLINE[1].x) < 1e-6 &&
      Math.abs(end.y - OUTLINE[1].y) < 1e-6,
    "and ends at the second",
  );
});

test("both sides of an irregular polygon can be picked for an angle, and the preview appears", () => {
  reset();
  const { handleCanvasClick } = require(locate("canvas-click.js"));

  const polygon = add(model.geometryFactories["freeform-polygon"](OUTLINE));
  model.setActiveTool(state, "angle");

  /* Midpoints of two adjoining sides, where a student aims. */
  const sideOneMid = {
    x: (OUTLINE[0].x + OUTLINE[1].x) / 2,
    y: (OUTLINE[0].y + OUTLINE[1].y) / 2,
  };
  const sideTwoMid = {
    x: (OUTLINE[1].x + OUTLINE[2].x) / 2,
    y: (OUTLINE[1].y + OUTLINE[2].y) / 2,
  };

  handleCanvasClick(clickEvent(sideOneMid));

  const held = state.interaction.dimensionFirstRef;
  assert.ok(held, "the first side was selected");
  assert.equal(held.featureId, polygon.id);

  handleCanvasClick(clickEvent(sideTwoMid));

  const refs = state.interaction.dimensionRefs;

  assert.ok(
    Array.isArray(refs) && refs.length === 2,
    "both sides are referenced",
  );
  assert.equal(state.interaction.dimensionChoice, "angular");
  assert.equal(
    state.interaction.dimensionStage,
    "placement",
    "the measurement is complete",
  );

  /*
   * AND THE PREVIEW FOLLOWS THE CURSOR.
   *
   * In placement the placement point tracks the pointer, so the dimension the
   * student sees is the one they will commit.
   */
  const { updatePreview } = require(locate("preview.js"));
  const pointer = require(locate("pointer.js"));

  const inside = { x: 8, y: -6 };
  updatePreview(pointer.resolvePointerEvent(clickEvent(inside)));

  const placement = state.interaction.dimensionPlacement;
  assert.ok(placement, "the placement follows the pointer");
  assert.ok(
    Math.abs(placement.x - inside.x) < 6 &&
      Math.abs(placement.y - inside.y) < 6,
    `the preview is at the cursor, got (${placement.x}, ${placement.y})`,
  );

  assert.ok(
    document.querySelector(".drawing-dimension-preview"),
    "a dimension preview is drawn",
  );
});

test("a regular polygon's side is selectable too", () => {
  reset();
  const { angleLineAt } = require(locate("angle-tool.js"));

  const polygon = add(
    model.geometryFactories.polygon({ x: 0, y: 0 }, 30, 5, 0),
  );
  const vertices = measurement
    .anchorOptions(polygon)
    .filter((name) => /^vertex\d+$/.test(name));

  assert.ok(vertices.length >= 5, "a regular polygon publishes its vertices");

  /* A point on the side between vertex 0 and vertex 1. */
  const a = measurement.resolveAnchor(polygon, vertices[0]);
  const b = measurement.resolveAnchor(polygon, vertices[1]);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

  const ref = angleLineAt(null, mid, state);

  assert.ok(ref, "the side was found");
  assert.equal(ref.featureId, polygon.id);
  assert.equal(ref.kind, "line");
});
