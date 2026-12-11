/*
 * ========================================================
 * THE ANGLE TOOL PICKS EDGES THROUGH THE SHARED SNAP
 * ========================================================
 *
 * The Angle tool measured its reference by the raw pointer against each edge
 * with its own 8 px gap - so it did not use the shared snapping pipeline, and
 * could not pick a line whose edge was not the closest thing to the cursor
 * (a polygon's vertex, a line's VERTEX picked from a few pixels off, a
 * feature's END rather than a nearby edge).
 *
 * The fix feeds the SNAP CANDIDATE into the edge search first: a shared snap
 * onto a straight feature names the edge under the cursor, so `pickAngleEdge`
 * takes it wholesale and falls back to the geometric nearest-edge search only
 * when there was no snap. This pins both halves.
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
let canvas;

const CANVAS = { width: 900, height: 600 };

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  pointer = require(locate("pointer.js"));
  placement = require(locate("dimension-placement.js"));
  void placement;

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

function reset() {
  state.objects = [];
  state.selection.selectedObjectIds = [];
  model.clearInteraction(state);
  state.interaction.dimensionStage = null;
  state.interaction.dimensionFirstRef = null;
  state.camera = { zoom: 1, panX: 0, panY: 0 };
}

test("an angle edge is picked from the shared snap, not from an 8 px gap", () => {
  reset();
  const { angleLineAt } = require(locate("angle-tool.js"));

  /* A line whose visible edge is far from where the cursor can snap: the
     line runs horizontally at y = 20, and the student aims near its END. */
  const line = add(
    model.geometryFactories.line({ x: -40, y: 20 }, { x: 0, y: 20 }),
  );

  model.setActiveTool(state, "angle");

  const end = line.geometry.end;
  const endScreen = at(end);

  /* Six right and five down - inside the SHARED snap's 5 px catch for the
     endpoint, which the angle tool must honour. */
  const resolution = pointer.resolvePointerEvent(
    pointerEvent({ x: endScreen.x + 6, y: endScreen.y + 5 }),
  );

  assert.ok(resolution.snapCandidate, "the shared resolver found the endpoint");

  const ref = angleLineAt(resolution, end, state);

  assert.ok(ref, "the angle tool picked an edge");
  assert.equal(ref.featureId, line.id, "it picked the snapped line");
});

test("with no snap the angle tool still picks the nearest edge geometrically", () => {
  reset();
  const { angleLineAt } = require(locate("angle-tool.js"));

  const line = add(
    model.geometryFactories.line({ x: -40, y: 20 }, { x: 40, y: 20 }),
  );
  model.setActiveTool(state, "angle");

  /* Mid-span, well off every named point - no shared snap candidate. */
  const probe = { x: 7.3, y: 21.0 };
  const probeScreen = at(probe);
  const resolution = pointer.resolvePointerEvent(pointerEvent(probeScreen));

  const ref = angleLineAt(resolution, probe, state);

  assert.ok(ref, "the angle tool picked the nearest edge");
  assert.equal(ref.featureId, line.id);
});
