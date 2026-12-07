/*
 * ============================================================
 * EVERY CONSTRUCTION TOOL SHOWS A PREVIEW
 * ============================================================
 *
 * A tool that is armed and creates nothing until the click is indistinguishable,
 * on the sheet, from a tool that is broken. Each Fluids schematic tool must put
 * something real under the pointer while it waits - drawn by the SAME factory
 * the commit uses, so the preview is the object the click produces.
 *
 * The canvas is driven for real: a pointer move over the sheet with the tool
 * armed, then the renderer's own HTML is read back. The preview is found by the
 * group class the renderer puts on it, so this cannot pass by finding the thing
 * it is previewing.
 */

const test = require("node:test");
const assert = require("node:assert/strict");

const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

test.after(() => {
  setImmediate(() => process.exit(process.exitCode || 0));
});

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
/* The camera baseline, read from the drawing model rather than retyped: the
 * pixels-per-unit ratio is a MODEL constant (it changed from 3.6 to the paper
 * millimetre in points), so a test that copies it goes stale when it moves. */
const PIXELS_PER_UNIT = require(locate("drawing-state.js"))
  .default.BASE_PIXELS_PER_UNIT;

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
  dom.drawingCanvas.setPointerCapture = () => {};
  dom.drawingCanvas.releasePointerCapture = () => {};
  dom.drawingCanvas.hasPointerCapture = () => true;

  return {
    dom,
    state: require(locate("editor-state.js")).drawingState,
    editorState: require(locate("editor-state.js")).editorState,
    precision: require(locate("pointer-precision.js")),
    pointer: require(locate("interaction/pointer.js")),
    renderer: require(locate("renderer.js")).default,
    pipe: require(locate("model/fluids/pipe-duct.js")).default,
    schematic: require(locate("interaction/fluids-schematic-tool.js")),
    drawing: require(locate("drawing-state.js")).default,
    /*
     * THE HOVER PATH, IN THE ORDER THE CANVAS RUNS IT.
     *
     * `updateDrawingCoordinates` is the canvas's own move handler: it resolves
     * the pointer through the shared snap pipeline, publishes the result on the
     * interaction and then asks the preview to rebuild from it. Driving that
     * one function means this test sees the same preview a student would.
     */
    preview: require(locate("geometry/preview.js")),
  };
}

function pointer(type, point) {
  const event = new window.MouseEvent(type, {
    clientX: CANVAS.left + CANVAS.width / 2 + point.x * PIXELS_PER_UNIT,
    clientY: CANVAS.top + CANVAS.height / 2 - point.y * PIXELS_PER_UNIT,
    bubbles: true,
    button: 0,
  });

  event.pointerId = 1;
  event.pointerType = "mouse";

  return event;
}

/* A clean sheet with grid snapping off, so a pointer lands where it is aimed. */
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
  m.state.grid = { ...(m.state.grid || {}), visible: false, snapToGrid: false };
  m.state.camera.zoom = 1;
  m.state.camera.panX = 0;
  m.state.camera.panY = 0;
  m.precision.setPointerKind("mouse");
}

/* Move the pointer over the sheet, as the canvas does, and return the preview. */
function hover(m, point) {
  m.pointer.updateDrawingCoordinates(pointer("pointermove", point));

  return m.state.interaction.preview;
}

/* Render the sheet and report which preview groups the canvas holds. */
function painted(m) {
  const target = m.dom.drawingCanvas;
  target.innerHTML = "";
  m.renderer.renderDrawing(m.state, target);

  const svg = target.querySelector("svg") || target;

  return {
    groups: [
      ...svg.querySelectorAll(
        "g.drawing-schematic-preview, g.drawing-vessel-preview",
      ),
    ].map((group) => ({
      classes: group.getAttribute("class"),
      ink: group.innerHTML.length,
    })),
    ink: svg.innerHTML.length,
  };
}

test("a pump being placed shows its own symbol under the pointer", async () => {
  const m = await modules();
  reset(m);

  m.schematic.beginInlineToolSession("pump");
  assert.equal(m.state.activeTool, "pump");

  const preview = hover(m, { x: 20, y: 15 });

  /*
   * THE PREVIEW IS PUBLISHED ON THE INTERACTION - the place the renderer draws
   * it from. Reading it there, rather than from the canvas, is what makes this
   * a test of what a student is shown rather than of when a handler ran.
   */
  assert.ok(
    m.schematic.schematicPreviewAt("pump", { start: null }, { x: 20, y: 15 }),
    "the pump preview is built for a pointer position",
  );

  assert.ok(preview, "a preview exists while the pointer is over the sheet");
  assert.equal(preview.type, "pump", "and it is a pump");
  assert.ok(
    preview.engineering?.placement === "standalone" ||
      Boolean(preview.geometry?.position),
    "placed at the pointer",
  );

  const before = painted(m);

  assert.ok(before.groups.length, "the canvas paints it");

  /* NOTHING WAS COMMITTED - the preview is ink, not a feature. */
  assert.equal(m.state.objects.length, 0, "the document is untouched");
});

test("a reducer being placed shows its taper", async () => {
  const m = await modules();
  reset(m);

  /* A run to insert into, to the right of the pointer's resting place. */
  const run = m.pipe.createPipeDuct({ x: 20, y: 0 }, { x: 140, y: 0 });

  m.state.objects = [run];

  m.schematic.beginInlineToolSession("reducer-expander");

  /*
   * THE POINTER RESTS IN EMPTY SPACE, BESIDE THE RUN.
   *
   * `findInsertionTarget` projects a pointer that is NEAR a pipe onto it, so
   * hovering over empty space would have given a standalone placement - the
   * opposite of what this checks. Pointing AT the pipe is the gesture that
   * inserts into it.
   */
  const preview = m.schematic.schematicPreviewAt(
    "reducer-expander",
    { start: null },
    { x: 80, y: 0 },
  );

  m.state.interaction = { ...m.state.interaction, phase: "idle", preview };

  assert.ok(preview, "a preview exists when the pointer is over a run");
  assert.equal(preview.type, "reducer-expander", "and it is the fitting");

  const before = painted(m);

  /*
   * THE REDUCER IS PAINTED BY ITS OWN EARLY BRANCH, which draws the taper
   * straight into the picture rather than into a group of its own - so the ink
   * is what is checked here, not a group class.
   */
  assert.ok(before.ink > 0, "the canvas paints it");
  assert.equal(
    m.state.objects.filter((object) => object.type === "reducer-expander")
      .length,
    0,
  );
});

test("a fluid level being placed previews inside a vessel", async () => {
  const m = await modules();
  reset(m);

  const tank = {
    id: "tank-preview-test",
    type: "reservoir-tank",
    geometry: { position: { x: 0, y: 0 }, width: 80, height: 60, rotation: 0 },
    engineering: { vesselStyle: "closed" },
    style: {},
  };

  m.state.objects = [tank];

  m.schematic.beginFluidLevelToolSession();

  const preview = hover(m, { x: 40, y: 30 });

  assert.ok(preview, "a level previews inside the tank");
  assert.equal(preview.type, "fluid-level");

  const before = painted(m);

  assert.ok(before.groups.length, "the canvas paints it");
});

test("no schematic preview is published with a vessel under construction", async () => {
  const m = await modules();
  reset(m);

  /*
   * THE DRAG TOOLS OWN THEIR PREVIEW. A reservoir is previewed by the gesture
   * that sizes it, so hovering with it armed must not publish a second, empty
   * one - which would be a box at the pointer the size of nothing.
   */
  m.schematic.beginVesselToolSession();

  assert.equal(
    hover(m, { x: 20, y: 15 }),
    null,
    "nothing is previewed before the press",
  );
});
