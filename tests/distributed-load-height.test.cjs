/*
 * ========================================================
 * A DISTRIBUTED LOAD KEEPS THE HEIGHT IT WAS DRAWN AT
 * ========================================================
 *
 * The distributed load used to collapse to nothing the moment it was
 * committed: its arrows are drawn at `drawnHeight * intensity / peak`, and a
 * load whose intensity was not a number yet (Unknown, or never given) has a
 * peak of zero - so every arrow was drawn at zero length and the load
 * disappeared. This is the proof that the height the student pulled out is
 * kept whatever the intensity says, and that no intensity text is printed.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { error } = bootApp();

if (error) throw error;

let profile;
let model;
let statics;

before(async () => {
  await whenReady();

  profile = require(locate("load-profile.js")).default;
  model = require(locate("drawing-state.js")).default;
  statics = require(locate("statics.js"));
});

test("a load with no intensity still draws its arrows at the drawn height", () => {
  const load = model.geometryFactories.load(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    0,
    { arrowLength: 12 },
  );

  assert.equal(
    profile.loadArrowHeight(load.geometry),
    12,
    "the drawn height is the click's",
  );

  assert.equal(
    profile.loadArrowReach(load.geometry, 0),
    12,
    "and an unknown intensity draws the full height, not nothing",
  );

  assert.equal(
    profile.loadArrowReach(load.geometry, null),
    12,
    "the same for a missing value",
  );
});

test("a varying load still scales its arrows by intensity", () => {
  const varying = model.geometryFactories.load(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    5,
    { arrowLength: 20, startIntensity: 1, endIntensity: 5 },
  );

  varying.type = "varying-load";

  assert.equal(
    profile.loadArrowReach(varying.geometry, 5),
    20,
    "the peak reaches the full height",
  );

  assert.equal(
    profile.loadArrowReach(varying.geometry, 1),
    4,
    "and a fifth of the peak reaches a fifth of it",
  );
});

test("no intensity text is printed on a distributed load", () => {
  const uniform = model.geometryFactories.load(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    25,
    { arrowLength: 12, loadUnit: "kN/m" },
  );

  const source = statics.serializeStaticsObject(uniform);

  assert.doesNotMatch(
    source,
    /node[^\n]*\{[^}]*25[^}]*\}/,
    "the intensity is not written on the sheet",
  );
  assert.doesNotMatch(source, /kN\/m/, "nor its unit");
});

test("the canvas derives no value box for a load or a force", () => {
  /*
   * THE `0.0 kN/m` BOX THE STUDENT SAW was not the source - it was the canvas's
   * derived magnitude annotation. Neither a load nor a force has a natural
   * magnitude kind any more, so nothing is derived for either, whatever the
   * display setting says.
   */
  const annotations = require(locate("annotation-model.js")).default;

  const drawing = model.createDrawingState();

  const load = model.geometryFactories.load(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    0,
    { arrowLength: 12 },
  );

  const force = model.geometryFactories.force(
    { x: 0, y: 0 },
    { x: 0, y: -50 },
    {},
  );

  drawing.objects.push(load, force);

  assert.equal(
    annotations.derivedAnnotations(load, drawing).length,
    0,
    "a load derives no `0.0 kN/m` box",
  );

  assert.equal(
    annotations.derivedAnnotations(force, drawing).length,
    0,
    "and a force derives no `F` box",
  );
});

test("the load's own label is still written when the student gave one", () => {
  const uniform = model.geometryFactories.load(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    25,
    { arrowLength: 12 },
  );

  uniform.label = "w";

  assert.match(
    statics.serializeStaticsObject(uniform),
    /\{w\}/,
    "the student's words survive",
  );
});

/*
 * THE PAGE'S OWN TIMERS ARE LEFT RUNNING by the booted application - the
 * source-render debounce, jsdom's clock. `npm test` uses the default per-file
 * timeout and needs the process to end when every check has been made, so it is
 * closed here rather than left waiting for timers that will never be idle.
 */
after(() => {
  setTimeout(() => process.exit(process.exitCode || 0), 0).unref?.();
});
