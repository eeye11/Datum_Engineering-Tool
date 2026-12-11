/*
 * ========================================================
 * DIMENSION TOOLS SNAP LIKE EVERY OTHER TOOL
 * ========================================================
 *
 * A dimension's references are POINTS on the sheet - an endpoint, a midpoint,
 * a centre, a point along a span - and choosing between them is what the
 * SHARED snapping pipeline does. Two things were wrong here and both are
 * fixed at the source rather than with a workaround:
 *
 *   - a dimension was offered a member's CENTRELINE, a line it cannot name
 *     an anchor on, and a beam's CENTRE outranked its MIDPOINT in a tie, so
 *     aiming at a midspan midpoint quietly picked the body's centre;
 *   - the click's reference was resolved from the nearest anchor within a
 *     pixel, ignoring which of the shared snap's NAMED points the candidate
 *     actually was - so `endpoint` and `midpoint` could not be told apart.
 *
 * These tests drive the REAL pipeline end to end:
 *
 *     a pointer event  ->  resolvePointerEvent (the shared resolver)
 *                      ->  handleDimensionClick
 *                      ->  the stored reference
 *
 * so they test the path the student's own pointer takes, not a shortcut
 * beside it. What is pinned:
 *
 *   1. an endpoint and a midpoint are DIFFERENT references, told apart by
 *      the shared snap rather than by which anchor is nearest;
 *   2. a centre snaps;
 *   3. empty sheet snaps to the grid, and a click there stores that point;
 *   4. an object snap is preferred over the grid when both are in reach;
 *   5. the reference stays PERSISTENT - moving the geometry keeps it
 *      pointing at the geometry;
 *   6. snapping holds at different zoom levels with no drift;
 *   7. a dimension tool is offered no centreline - points only - while every
 *      other tool keeps it;
 *   8. a beam's midpoint beats its centre when the two coincide.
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
let placement;
let measurement;
let snap;
let canvas;

const CANVAS = { width: 900, height: 600 };

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  pointer = require(locate("pointer.js"));
  placement = require(locate("dimension-placement.js"));
  measurement = require(locate("measurement-core.js")).default;
  snap = require(locate("object-snap.js")).default;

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

function at(point) {
  return model.engineeringToScreen(point, CANVAS, state);
}

/* A pointer event at a WINDOW position, through the real resolver. */
function pointerEvent(screen) {
  return {
    clientX: screen.x,
    clientY: screen.y,
    shiftKey: false,
    button: 0,
    pointerId: 1,
  };
}

function add(object) {
  const previous = model.snapshotDrawing(state);
  const stored = model.addObject(state, object);
  model.commitDrawingChange(state, previous);
  return stored;
}

/* Clear the tool, the drawing and every dimension stage between tests. */
function reset() {
  state.objects = [];
  state.selection.selectedObjectIds = [];
  model.clearInteraction(state);
  state.interaction.dimensionStage = null;
  state.interaction.dimensionFirstRef = null;
  state.interaction.dimensionPickedRefs = null;
  state.camera = { zoom: 1, panX: 0, panY: 0 };
}

test("a dimension click on a line's end snaps to the endpoint, not the raw pointer", () => {
  reset();
  const line = add(
    model.geometryFactories.line({ x: -40, y: 20 }, { x: 40, y: 20 }),
  );
  model.setActiveTool(state, "dimension");

  const end = line.geometry.start;
  const endScreen = at(end);

  /* Six right and five down - a deliberate off-by-a-few aim at the end. */
  const event = pointerEvent({ x: endScreen.x + 6, y: endScreen.y + 5 });
  const resolution = pointer.resolvePointerEvent(event);

  assert.ok(resolution.snapCandidate, "the shared resolver found a snap");
  assert.equal(resolution.snapCandidate.type, "endpoint");

  placement.handleDimensionClick(resolution, event);

  const first = state.interaction.dimensionFirstRef;
  assert.ok(first, "the first reference was recorded");
  assert.equal(first.featureId, line.id);
  assert.equal(
    first.anchor,
    "start",
    "the reference is the line's start anchor, not the raw coordinate",
  );
});

test("an endpoint and a midpoint are different references, chosen by the snap", () => {
  reset();
  const line = add(
    model.geometryFactories.line({ x: -40, y: 0 }, { x: 40, y: 0 }),
  );

  const mid = { x: 0, y: 0 };
  const midScreen = at(mid);
  const resolution = pointer.resolvePointerEvent(
    pointerEvent({ x: midScreen.x + 3, y: midScreen.y + 3 }),
  );

  assert.equal(resolution.snapCandidate?.type, "midpoint");

  const ref = placement.objectWithId(line.id);
  const anchor = measurement.anchorNameAtPoint(
    placement.objectWithId(line.id),
    resolution.snapCandidate.point,
    resolution.snapCandidate.type,
  );
  assert.equal(anchor, "midpoint");

  const atMid = measurement.resolveAnchor(ref, anchor);
  assert.ok(
    Math.abs(atMid.x - mid.x) < 1e-6 && Math.abs(atMid.y - mid.y) < 1e-6,
    "the midpoint anchor is the line's midpoint",
  );
});

test("a dimension snaps to a circle's centre", () => {
  reset();
  const circle = add(model.geometryFactories.circle({ x: 10, y: -20 }, 20));

  const centre = circle.geometry.center;
  const centreScreen = at(centre);
  const resolution = pointer.resolvePointerEvent(
    pointerEvent({ x: centreScreen.x + 3, y: centreScreen.y + 4 }),
  );

  assert.ok(resolution.snapCandidate, "the centre was found");
  assert.equal(resolution.snapCandidate.type, "center");
  assert.equal(resolution.snapCandidate.objectId, circle.id);
});

test("on empty sheet a dimension point snaps to the grid", () => {
  reset();
  model.setActiveTool(state, "dimension");

  /* A point a few units off a grid crossing (spacing 10). */
  const target = { x: 12.1, y: -7.6 };
  const screen = at(target);
  const event = pointerEvent(screen);
  const resolution = pointer.resolvePointerEvent(event);

  assert.equal(resolution.snapCandidate, null, "nothing to snap to out here");

  const placed = resolution.effectiveConstructionPoint;
  assert.ok(
    Math.abs(placed.x - 10) < 1e-6 && Math.abs(placed.y - -10) < 1e-6,
    `expected the (10, -10) grid crossing, got (${placed.x}, ${placed.y})`,
  );

  placement.handleDimensionClick(resolution, event);

  const first = state.interaction.dimensionFirstRef;
  assert.ok(first, "the first reference was recorded");
  assert.equal(first.kind, "canvas-point", "a grid point is a free point");
  assert.ok(
    Math.abs(first.point.x - 10) < 1e-6 &&
      Math.abs(first.point.y - -10) < 1e-6,
    "and the stored point is the snapped one, not the raw cursor",
  );
});

test("an object snap is preferred over the grid when both are in reach", () => {
  reset();
  /* A line's end deliberately NOT on a grid crossing, so the grid would
     move it if the grid ever won. */
  const line = add(
    model.geometryFactories.line({ x: 13.3, y: 7.7 }, { x: 53.3, y: 7.7 }),
  );

  const end = line.geometry.start;
  const endScreen = at(end);
  const resolution = pointer.resolvePointerEvent(
    pointerEvent({ x: endScreen.x + 4, y: endScreen.y + 4 }),
  );

  assert.ok(resolution.snapCandidate, "the endpoint was offered");
  assert.equal(resolution.snapCandidate.type, "endpoint");

  const placed = resolution.effectiveConstructionPoint;
  assert.ok(
    Math.abs(placed.x - end.x) < 1e-6 && Math.abs(placed.y - end.y) < 1e-6,
    "the point is the endpoint, not the grid crossing",
  );
});

test("a dimension stays associated with its geometry when the object moves", () => {
  reset();
  model.setActiveTool(state, "dimension");

  const line = add(
    model.geometryFactories.line({ x: -20, y: 0 }, { x: 20, y: 0 }),
  );

  const startEnd = at(line.geometry.start);
  const endEnd = at(line.geometry.end);

  placement.handleDimensionClick(
    pointer.resolvePointerEvent(pointerEvent(startEnd)),
    pointerEvent(startEnd),
  );
  placement.handleDimensionClick(
    pointer.resolvePointerEvent(pointerEvent(endEnd)),
    pointerEvent(endEnd),
  );

  const refs = state.interaction.dimensionRefs;
  assert.ok(
    Array.isArray(refs) && refs.length === 2,
    "an endpoint pair was taken",
  );

  const record = state.objects.find((object) => object.id === line.id);
  const before = refs.map((ref) =>
    measurement.resolveAnchor(record, ref.anchor),
  );

  /* Move the line 100 units right. */
  const previous = model.snapshotDrawing(state);
  record.geometry.start.x += 100;
  record.geometry.end.x += 100;
  model.commitDrawingChange(state, previous);

  const moved = state.objects.find((object) => object.id === line.id);
  const after = refs.map((ref) => measurement.resolveAnchor(moved, ref.anchor));

  assert.ok(
    Math.abs(after[0].x - (before[0].x + 100)) < 1e-6 &&
      Math.abs(after[1].x - (before[1].x + 100)) < 1e-6,
    "both references followed the geometry",
  );
});

test("an end that sits exactly on a grid crossing is chosen from the object, not the grid", () => {
  reset();
  /* A very short line whose end is on a grid crossing. */
  const line = add(
    model.geometryFactories.line({ x: 0, y: 0 }, { x: 10, y: 0 }),
  );
  const end = line.geometry.end;
  const endScreen = at(end);
  const resolution = pointer.resolvePointerEvent(
    pointerEvent({ x: endScreen.x + 2, y: endScreen.y + 2 }),
  );

  assert.ok(resolution.snapCandidate, "still a snap");
  assert.ok(
    Math.abs(resolution.effectiveConstructionPoint.x - 10) < 1e-6,
    "landed on the end",
  );
});

test("snapping at a different zoom still lands on the grid with no drift", () => {
  reset();

  const target = { x: 12.1, y: -7.6 };

  for (const zoom of [0.5, 1, 2, 4]) {
    state.camera = { zoom, panX: 0, panY: 0 };

    const screen = at(target);
    const resolution = pointer.resolvePointerEvent(pointerEvent(screen));
    const placed = resolution.effectiveConstructionPoint;

    assert.ok(
      Math.abs(placed.x - 10) < 1e-6 && Math.abs(placed.y - -10) < 1e-6,
      `at zoom ${zoom} the point is still the (10, -10) grid crossing, got (${placed.x}, ${placed.y})`,
    );
  }

  state.camera = { zoom: 1, panX: 0, panY: 0 };
});

test("a dimension tool offers no centreline candidate - points only", () => {
  reset();
  const beam = add(
    model.geometryFactories.beam({ x: -30, y: 0 }, { x: 30, y: 0 }),
  );

  /*
   * The shared candidate list is filtered for a dimension tool: a centreline
   * (the line a support or a connection is placed ALONG) is never offered, so
   * a dimension can never be taken to a projected station it cannot name.
   *
   * Aiming a few units along the beam's own axis, away from every named
   * point: a SELECT tool catches the centreline there, a DIMENSION must not.
   * The beam publishes no point-on-entity candidate of its own, so a
   * dimension has nothing to catch and resolves to nothing - which is the
   * honest answer for a click that names no anchor.
   */
  const probe = { x: 17, y: 0 };
  const bounds = { width: CANVAS.width, height: CANVAS.height };

  const asDimension = snap.resolveConstructionPoint(
    { ...probe },
    { ...state, activeTool: "dimension" },
    bounds,
  );
  const asSelect = snap.resolveConstructionPoint(
    { ...probe },
    { ...state, activeTool: "select" },
    bounds,
  );

  assert.notEqual(
    asDimension.snapCandidate?.type,
    "centreline",
    "a dimension takes points, never a line",
  );
  assert.equal(
    asSelect.snapCandidate?.type,
    "centreline",
    "every other tool keeps the centreline it had",
  );
  assert.equal(asSelect.snapCandidate?.objectId, beam.id);
});

test("aiming a dimension at a beam's midpoint snaps to the midpoint, not its centre", () => {
  reset();
  const beam = add(
    model.geometryFactories.beam({ x: -30, y: 0 }, { x: 30, y: 0 }),
  );

  model.setActiveTool(state, "dimension");

  const mid = { x: 0, y: 0 };
  const midScreen = at(mid);
  const resolution = pointer.resolvePointerEvent(pointerEvent(midScreen));

  /*
   * A beam publishes a centre AND a midpoint, which coincide. Equidistant,
   * the explicit measured point wins over the body's portable centre - so the
   * dimension references the beam's midpoint, the point the student aimed at.
   */
  assert.equal(resolution.snapCandidate?.type, "midpoint");
  assert.equal(resolution.snapCandidate?.objectId, beam.id);
});
