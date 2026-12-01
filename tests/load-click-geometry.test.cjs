/*
 * ========================================================
 * A LOAD'S LENGTH COMES FROM THE CANVAS, NOT FROM A NUMBER
 * ========================================================
 *
 * The load tools are drawing tools: the student clicks where a load starts and
 * clicks where it ends, and those two points ARE the load's geometry. This
 * suite is the proof that no numerical prompt decides a load's length, and
 * that a click defining no vector never commits a zero-length load.
 *
 * It drives `beginOrCompleteGeometry` directly - the function the canvas calls
 * for every construction click - with the resolution each click would produce.
 * A Point Load is a two-point span (`STATICS_SPAN_TOOLS`), so its first click
 * anchors and its second commits a `force`.
 */

const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate, modulePath } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();

if (error) throw error;

let state;
let creation;
let model;

const lengthOf = (object) => {
  const start = object?.geometry?.start;
  const end = object?.geometry?.end;

  return Math.hypot(end.x - start.x, end.y - start.y);
};

const forces = () => state.objects.filter((object) => object.type === "force");

/* A click, in the shape the canvas hands to the construction pipeline. */
const point = (x, y) => ({
  effectiveConstructionPoint: { x, y },
  rawPointerPoint: { x, y },
});

function beginForce(from, to) {
  model.setActiveTool(state, "point-force");
  state.interaction = { ...state.interaction, phase: "idle", points: [] };

  const before = forces().length;

  /* Click 1: the point of application. */
  creation.beginOrCompleteGeometry(point(from.x, from.y));

  /* Click 2: the tip, which completes the arrow. */
  creation.beginOrCompleteGeometry(point(to.x, to.y));

  const made = forces();

  assert.equal(made.length, before + 1, "one force is created, with no question");

  return made[made.length - 1];
}

before(async () => {
  await whenReady();

  ({ drawingState: state } = require(locate("editor-state.js")));
  creation = require(locate("geometry-creation.js"));
  model = require(locate("drawing-state.js")).default;
});

test("the drawn length is the load, and a longer drag draws a longer arrow", () => {
  const short = beginForce({ x: 0, y: 0 }, { x: 20, y: 0 });
  const long = beginForce({ x: 0, y: 30 }, { x: 90, y: 30 });

  assert.ok(
    lengthOf(long) > lengthOf(short),
    `a longer drag draws a longer arrow (${lengthOf(short)} vs ${lengthOf(long)})`,
  );

  assert.ok(lengthOf(short) > 0, "and no force is created with zero length");

  /* The arrow runs from the first point to the second. */
  assert.equal(short.geometry.start.x, 0);
  assert.equal(short.geometry.end.x, 20);
  assert.equal(short.geometry.start.y, 0);
  assert.equal(short.geometry.end.y, 0);
});

test("reversing the second click reverses the direction", () => {
  const forward = beginForce({ x: 90, y: 30 }, { x: 0, y: 30 });
  const reversed = beginForce({ x: 90, y: 30 }, { x: 180, y: 30 });

  const first = forward.geometry.end.x - forward.geometry.start.x;
  const second = reversed.geometry.end.x - reversed.geometry.start.x;

  assert.ok(first < 0 && second > 0, "the two arrows point opposite ways");
});

test("Enter leaves the geometry alone, and zoom or pan does not move it", () => {
  const force = beginForce({ x: 10, y: 10 }, { x: 70, y: 40 });

  const before = JSON.stringify(force.geometry);

  document.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(JSON.stringify(force.geometry), before, "Enter changes nothing");

  const length = lengthOf(force);

  state.camera.zoom = 3;
  state.camera.panX = 40;
  state.camera.panY = -20;

  assert.equal(lengthOf(force), length, "zoom and pan do not change the load");
});

test("a click on the start point creates no force", () => {
  model.setActiveTool(state, "point-force");
  state.interaction = { ...state.interaction, phase: "idle", points: [] };

  const before = forces().length;

  creation.beginOrCompleteGeometry(point(5, 5));
  creation.beginOrCompleteGeometry(point(5, 5));

  assert.equal(forces().length, before, "a zero-length click creates nothing");
});

test("no load tool waits for a number", () => {
  const source = require("fs").readFileSync(modulePath("geometry-creation.js"), "utf8");
  const loadTool = require("fs").readFileSync(modulePath("statics/load-tool.js"), "utf8");

  assert.ok(
    !/point-force-value/.test(source),
    "the Point Force no longer waits for a typed magnitude",
  );

  assert.ok(
    !/openLoadMagnitudeField\(\{\s*direction: degrees/.test(loadTool),
    "the distributed load commits the vector the student drew",
  );

  assert.equal(
    document.querySelectorAll(".drawing-inline-entry input").length,
    0,
    "and nothing is left asking for one",
  );
});
