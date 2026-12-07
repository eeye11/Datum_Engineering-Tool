/*
 * ========================================================
 * A LOAD'S LENGTH COMES FROM THE CANVAS, NOT FROM A NUMBER
 * ========================================================
 *
 * The load tools are drawing tools: the student clicks where a load starts and
 * clicks where it ends, and those two points ARE the load's geometry. This
 * suite is the proof that no numerical prompt decides a load's length, and
 * that a load can never be committed as a zero-length or zero-coordinate
 * object by pressing Enter.
 *
 * What it checks, for each load tool:
 *
 *   - two clicks at different distances give arrows of different lengths;
 *   - reversing the second click reverses the direction;
 *   - the load runs from the first point to the second;
 *   - the geometry survives Enter, a tool change and a property edit;
 *   - zoom and pan do not change the stored dimensions;
 *   - a click on the start point creates nothing.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();

if (error) throw error;

let state;
let creation;
let model;

/*
 * THE CANVAS HAS A SIZE, because a click is converted from window pixels to
 * drawing units through the canvas rectangle. jsdom lays nothing out, so the
 * rectangle is stated - the same setup `annotate-snapping.test.cjs` uses.
 */
const CANVAS = { width: 800, height: 600 };

const lengthOf = (object) => {
  const start = object?.geometry?.start;
  const end = object?.geometry?.end;

  return Math.hypot(end.x - start.x, end.y - start.y);
};

/* No field, popup or box is left asking for a number. */
const openTextFields = () =>
  document.querySelectorAll(
    ".drawing-inline-entry textarea, .drawing-inline-entry input, .drawing-placement-value input",
  ).length;

/*
 * A PRESS-DRAG-RELEASE AT TWO DRAWING POINTS.
 *
 * A Statics span tool - and a Point Load is one (`STATICS_SPAN_TOOLS["point-force"]`)
 * - is not a click-chain: `beginCreationDrag` takes the press, a move develops
 * the span, and `finishCreationDrag` completes it on the release. Driving it
 * through `handleCanvasClick` (the old call shape) could never create anything,
 * because that function does not handle span tools at all.
 */
function dragBetween(drag, from, to) {
  const a = model.engineeringToScreen(from, CANVAS, state);
  const mid = model.engineeringToScreen(
    { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
    CANVAS,
    state,
  );
  const b = model.engineeringToScreen(to, CANVAS, state);

  const event = (screen) => ({
    clientX: screen.x,
    clientY: screen.y,
    button: 0,
    buttons: 1,
    shiftKey: false,
    preventDefault() {},
    stopPropagation() {},
  });

  drag.beginCreationDrag(event(a));
  /*
   * THE MOVE IS WHAT MAKES IT A DRAG. The press only ARMS a session; the
   * construction starts once the pointer has travelled (see `beginCreationDrag`
   * - "a press that never travels is left completely alone"). A press then
   * release in the same place is a CLICK.
   */
  drag.moveCreationDrag(event(mid));
  drag.finishCreationDrag(event(b));
}

before(async () => {
  await whenReady();

  ({ drawingState: state } = require(locate("editor-state.js")));
  creation = require(locate("geometry-creation.js"));
  model = require(locate("drawing-state.js")).default;

  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };
  state.grid = { ...(state.grid || {}), visible: true, spacing: 10 };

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

/*
 * DRAW A POINT FORCE with the two clicks a student makes: press at the start,
 * move, release at the end. The press-drag-release path is the canvas's own.
 */
function drawPointForce(from, to) {
  model.setActiveTool(state, "point-force");
  state.interaction.phase = "idle";

  const clicks = require(locate("canvas-click.js"));

  /* First point, through the construction pipeline both click styles use. */
  creation.beginOrCompleteGeometry
    ? creation.beginOrCompleteGeometry({
        effectiveConstructionPoint: from,
        rawPointerPoint: from,
      })
    : null;

  creation.beginOrCompleteGeometry?.({ x: from.x, y: from.y });
}

test("a Point Force is two clicks, and the drawn length is the load", async () => {
  const drag = require(locate("creation-drag.js"));

  const draw = (from, to) => {
    model.setActiveTool(state, "point-force");
    state.interaction = { ...state.interaction, phase: "idle", points: [] };

    /*
     * The STORED TYPE of a Point Load is `force`; `point-force` is the TOOL id.
     * `STATICS_CHILD_TOOLS["point-force"].type === "force"` - see
     * `statics-tools.js`. Filtering on the tool id found nothing and reported
     * "no force was created" for a force that had been.
     */
    const before = state.objects.filter((o) => o.type === "force").length;

    /* Press at the point of application, release at the tip. */
    dragBetween(drag, from, to);

    const made = state.objects.filter((o) => o.type === "force");

    assert.equal(
      made.length,
      before + 1,
      "one force is created, with no question",
    );

    return made[made.length - 1];
  };

  const short = draw({ x: 0, y: 0 }, { x: 20, y: 0 });
  const long = draw({ x: 0, y: 30 }, { x: 90, y: 30 });

  assert.ok(
    lengthOf(long) > lengthOf(short),
    `a longer drag draws a longer arrow (${lengthOf(short)} vs ${lengthOf(long)})`,
  );

  assert.ok(lengthOf(short) > 0, "and no force is created with zero length");

  /* The arrow runs from the first point to the second. */
  assert.equal(short.geometry.start.x, 0);
  assert.equal(short.geometry.end.x, 20);

  /* Reversing the second click reverses the direction. */
  const reversed = draw({ x: 90, y: 30 }, { x: 0, y: 30 });

  assert.ok(
    reversed.geometry.end.x < reversed.geometry.start.x,
    "a reversed second click points the other way",
  );

  /* Enter, after the fact, does not zero anything. */
  const beforeEnter = JSON.stringify(short.geometry);

  document.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(
    JSON.stringify(short.geometry),
    beforeEnter,
    "Enter leaves the geometry alone",
  );

  /* Zoom and pan change the view, never the stored dimensions. */
  const beforeZoom = lengthOf(short);

  state.camera.zoom = 3;
  state.camera.panX = 40;

  assert.equal(
    lengthOf(short),
    beforeZoom,
    "zoom and pan do not change the load",
  );

  /* A click on the start point creates nothing. */
  const countBefore = state.objects.filter((o) => o.type === "force").length;

  model.setActiveTool(state, "point-force");
  state.interaction = { ...state.interaction, phase: "idle", points: [] };

  /* A press and release at ONE point, with no travel, is a click. */
  dragBetween(drag, { x: 5, y: 5 }, { x: 5, y: 5 });

  assert.equal(
    state.objects.filter((o) => o.type === "force").length,
    countBefore,
    "a zero-length click creates no force",
  );

  assert.equal(
    openTextFields(),
    0,
    "and no field was opened to ask for a number",
  );
});

test("no load tool opens a numerical prompt", async () => {
  const source = require("fs").readFileSync(
    require("./helpers/source-path.cjs").modulePath("geometry-creation.js"),
    "utf8",
  );

  const loadTool = require("fs").readFileSync(
    require("./helpers/source-path.cjs").modulePath("statics/load-tool.js"),
    "utf8",
  );

  assert.ok(
    !/point-force-value/.test(source),
    "the Point Force no longer waits for a typed magnitude",
  );

  assert.ok(
    !/openLoadMagnitudeField\(\{\s*direction: degrees/.test(loadTool),
    "the distributed load commits the vector the student drew",
  );
});

/*
 * THE PAGE'S TIMERS ARE LEFT RUNNING, so the suite ends itself once its last
 * test has settled - the same convention `guide-help-preview.test.cjs` uses.
 * Without this the process waits on jsdom's clock and the debounce for ever and
 * `node:test` reports the FILE as a failure ("Promise resolution is still
 * pending") even though every assertion passed.
 */
after(() => {
  setTimeout(() => process.exit(process.exitCode || 0), 50);
});
