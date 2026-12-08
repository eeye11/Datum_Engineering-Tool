/*
 * ============================================================
 * DO STATICS MOMENTS, SUPPORTS AND CONNECTIONS PLACE ON THE GRID?
 * ============================================================
 *
 * Every Statics child tool takes its points from the SHARED snapping pipeline -
 * the one the Line tool uses - so a moment, a support or a connection must land
 * on the grid when grid snapping is on, and on an existing body's geometry when
 * the pointer is near it.
 *
 * That is a claim about the wiring, not about a formula, and the two ways it
 * can silently stop being true are:
 *
 *   - a Statics tool stops being a CONSTRUCTION TOOL, so the pointer resolver
 *     hands it the raw coordinate and no snap is ever searched;
 *   - the resolver is asked, but its answer is thrown away before the feature
 *     is created.
 *
 * So the tests below drive the real resolver and then the real creation entry
 * points, and read the created feature's own geometry - what the sheet holds,
 * not what an intermediate object held.
 */

const test = require("node:test");
const assert = require("node:assert/strict");

const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

test.after(() => {
  setImmediate(() => process.exit(process.exitCode || 0));
});

/* The camera baseline, from the MODEL rather than retyped: this ratio moved
 * from a flat 3.6 to the paper millimetre, so a copied literal goes stale. */
const PIXELS_PER_UNIT = require(locate("drawing-state.js"))
  .default.BASE_PIXELS_PER_UNIT;
void PIXELS_PER_UNIT;

const CANVAS = {
  left: 0,
  top: 0,
  width: 800,
  height: 600,
  right: 800,
  bottom: 600,
  x: 0,
  y: 0,
};

let page = null;

function ready() {
  if (!page) {
    page = bootApp();

    if (page.error) {
      throw page.error;
    }
  }

  return page;
}

async function modules() {
  ready();
  await whenReady();

  const dom = require(locate("interaction/dom.js"));

  dom.drawingCanvas.getBoundingClientRect = () => CANVAS;
  Object.defineProperty(dom.drawingCanvas, "clientWidth", {
    value: CANVAS.width,
    configurable: true,
  });
  Object.defineProperty(dom.drawingCanvas, "clientHeight", {
    value: CANVAS.height,
    configurable: true,
  });

  return {
    dom,
    state: require(locate("editor-state.js")).drawingState,
    editorState: require(locate("editor-state.js")).editorState,
    precision: require(locate("pointer-precision.js")),
    snap: require(locate("object-snap.js")).default,
    statics: require(locate("../statics/statics-tools.js")),
    creation: require(locate("geometry-creation.js")),
    drawing: require(locate("drawing-state.js")).default,
  };
}

/* A clean sheet: no objects, grid snapping ON at 10 units. */
function reset(m) {
  m.state.objects = [];
  m.state.selection.selectedObjectIds = [];
  m.state.interaction = {
    ...m.state.interaction,
    phase: "idle",
    preview: null,
    points: [],
  };
  m.state.manipulationDrag = null;
  m.editorState.creationDrag = null;
  m.state.history = { past: [], future: [] };
  m.state.grid = { visible: true, spacing: 10, snapToGrid: true };
  m.state.objectSnap = { enabled: true };
  m.state.camera.zoom = 1;
  m.state.camera.panX = 0;
  m.state.camera.panY = 0;
  m.state.activeTool = "select";
  m.precision.setPointerKind("mouse");
}

/* The resolver's answer for a drawing point, exactly as a click would ask it. */
function resolve(m, point, options = {}) {
  return m.snap.resolveConstructionPoint(
    { ...point },
    m.state,
    CANVAS,
    options,
  );
}

test("the pointer resolver puts a free Statics point on the grid", async () => {
  const m = await modules();
  reset(m);

  for (const offsets of [
    { x: 12.4, y: -7.6 },
    { x: 37.5, y: 51.2 },
    { x: -24.9, y: 0.1 },
  ]) {
    const at = resolve(m, offsets).effectiveConstructionPoint;

    /* `-0 % 10` is `-0`, so the remainder is normalised before comparing. */
    const onLattice = (value) => Math.abs(value % 10) < 1e-9;

    assert.ok(onLattice(at.x), `x ${offsets.x} -> ${at.x} is on the lattice`);
    assert.ok(onLattice(at.y), `y ${offsets.y} -> ${at.y} is on the lattice`);
  }

  /* And the lattice is the nearest one, not an arbitrary multiple. */
  const nearest = resolve(m, { x: 12.4, y: -7.6 }).effectiveConstructionPoint;

  /* A rounding through screen scaling can land 1 ulp off; 10 and -10 are right. */
  assert.ok(Math.abs(nearest.x - 10) < 1e-9, `nearest.x=${nearest.x}`);
  assert.ok(Math.abs(nearest.y - -10) < 1e-9, `nearest.y=${nearest.y}`);
});

test("a Moment placed by a click lands on the grid point the click resolved to", async () => {
  const m = await modules();
  reset(m);

  /* The click arrives from the resolver, as the canvas delivers it. */
  const press = resolve(m, { x: 31.7, y: 18.2 });
  const onGrid = press.effectiveConstructionPoint;

  assert.ok(
    Math.abs(onGrid.x - 30) < 1e-9 && Math.abs(onGrid.y - 20) < 1e-9,
    `the click resolved to a grid point (${onGrid.x}, ${onGrid.y})`,
  );

  m.state.activeTool = "moment";
  m.creation.beginOrCompleteGeometry(press);

  const moment = m.state.objects.find((object) => object.type === "moment");

  assert.ok(moment, "the moment was created");
  assert.ok(
    Math.abs(moment.geometry.position.x - onGrid.x) < 1e-9 &&
      Math.abs(moment.geometry.position.y - onGrid.y) < 1e-9,
    "and it sits where the snap put the click",
  );
});

test("a support on a beam takes the point the snap named, not the raw pointer", async () => {
  const m = await modules();
  reset(m);

  /* A beam whose ends are ON the lattice, so its centreline is a snap target. */
  const beam = m.drawing.geometryFactories.beam(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { style: { lineWidth: "thin" } },
  );

  beam.id = "beam-grid-test";
  m.state.objects = [beam];

  /*
   * A POINTER A LITTLE OFF THE MEMBER, inside the snap tolerance. The beam's
   * centreline is the candidate a support attaches to, so the resolved point
   * is ON the centreline - and that is what the support must be built at.
   */
  const press = resolve(m, { x: 40.5, y: 0.8 });
  const onMember = press.effectiveConstructionPoint;

  assert.ok(
    Math.abs(onMember.y) < 1e-6,
    `the click was seated on the member (y=${onMember.y})`,
  );
  assert.ok(
    press.snapCandidate?.objectId === "beam-grid-test",
    `and it named the beam (candidate=${press.snapCandidate?.type})`,
  );

  m.state.activeTool = "pin-support";
  m.creation.beginOrCompleteGeometry(press);

  const support = m.state.objects.find(
    (object) => object.type === "pin-support",
  );

  assert.ok(support, "the support was created");
  assert.equal(
    support.parentId,
    "beam-grid-test",
    "it is attached to the beam the snap named",
  );

  /*
   * THE ATTACHMENT IS ON THE MEMBER. A support stores a position in the body's
   * frame; the fraction must resolve back to the point the click was seated
   * on, which is the resolved point and not the raw cursor.
   */
  const attachment = support.geometry.attachment;
  const along = support.geometry.distanceAlongBody;

  assert.ok(
    Number.isFinite(along) && Math.abs(along - onMember.x) < 0.5,
    `it was built at the snapped station (distance=${along}, snapped x=${onMember.x})`,
  );
  assert.ok(attachment, "and the attachment was recorded");
});

test("a connection's two ends are resolved through the same snap", async () => {
  const m = await modules();
  reset(m);

  const low = m.drawing.geometryFactories.beam(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { style: { lineWidth: "thin" } },
  );

  low.id = "beam-low";

  const high = m.drawing.geometryFactories.beam(
    { x: 60, y: 40 },
    { x: 60, y: 120 },
    { style: { lineWidth: "thin" } },
  );

  high.id = "beam-high";

  m.state.objects = [low, high];

  const first = resolve(m, { x: 60, y: 0.6 });
  const second = resolve(m, { x: 60.5, y: 60.5 });

  /*
   * THE FIRST END IS ON THE LOW BEAM. A point-on-entity snap projects the cursor
   * onto the member's line, so the resolved point keeps the pointer's x and
   * takes the member's row - which is exactly what "seated on the beam" means.
   */
  assert.ok(
    Math.abs(first.effectiveConstructionPoint.y) < 1e-6,
    `the first end is on the low beam (y=${first.effectiveConstructionPoint.y})`,
  );
  /* A projection through screen scaling can land 1 ulp off; 60 is still right. */
  assert.ok(
    Math.abs(first.effectiveConstructionPoint.x - 60) < 1e-9,
    `x=${first.effectiveConstructionPoint.x} is the beam's end`,
  );

  /* The vertical member's centreline is the candidate, so x is exactly 60. */
  assert.ok(
    Math.abs(second.effectiveConstructionPoint.x - 60) < 1e-6,
    `the second end is on the high beam (x=${second.effectiveConstructionPoint.x})`,
  );

  m.state.activeTool = "pin-connection";
  m.creation.beginOrCompleteGeometry(first);
  m.creation.beginOrCompleteGeometry(second);

  const connection = m.state.objects.find(
    (object) => object.type === "pin-connection",
  );

  assert.ok(connection, "the connection was created");
  assert.ok(
    Math.abs(connection.geometry.start.x - 60) < 1e-9 &&
      Math.abs(connection.geometry.start.y) < 1e-9,
    "the first end is the snapped point",
  );
  assert.ok(
    Math.abs(connection.geometry.end.x - 60) < 1e-6,
    `the second end is on the member (x=${connection.geometry.end.x})`,
  );
  assert.equal(
    connection.engineering?.endBodyId,
    "beam-high",
    "and the second body was named by the snap",
  );
});
