/*
 * ========================================================
 * LOAD DIRECTION, AND THE POINT LOAD'S OWN PROPERTIES
 * ========================================================
 *
 * The two requirements this pins:
 *
 *   1. Every load has ONE Change Direction action, and it REVERSES the stored
 *      model so the generated TikZ turns with the canvas. Pressing it twice
 *      must restore the first state exactly - not flip to a fixed orientation.
 *
 *   2. A Point Load has NO Magnitude or Direction box in the Features panel.
 *      Its magnitude IS its drawn arrow length and its direction is its arrow;
 *      the undo of both bugs is a second numeric door to a fact the drawing
 *      already states.
 *
 * The loads are the SHARED implementation: Solid Mechanics reuses the same
 * `force`, `load` and `varying-load` types, so one test covers both sections.
 */

const { bootApp } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

let pass = 0;
let fail = 0;

const check = (name, ok, detail) => {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? `\n       ${detail}` : ""}`);
  }
};

const { window, error } = bootApp();

if (error) throw error;

const { drawingState: state } = require(locate("editor-state.js"));
const model = require(locate("drawing-state.js")).default;
const schema = require(locate("feature-schema.js"));
const { staticsSourceWriter } = require(locate("statics.js"));

const directionField = schema.fieldDefinition("loadDirection");

/* Reverse through the SAME field the button writes. */
const reverse = (object) =>
  directionField.write(object, directionField.read(object) === 1 ? 0 : 1);

/*
 * A LOAD IS CREATED WITH THE SHEET'S DEFAULTS, through the same attached-style
 * table the Statics creation path uses - so a fixture here carries the same
 * style fields a real load does (`arrowEnd`, and so the head the source writes).
 */
const loadStyle = {
  ...state.styleDefaults,
  arrowEnd: "filled",
};

state.objects = [];

console.log("\n  every load has the one Change Direction action\n");

const BUILDERS = {
  force: () =>
    model.geometryFactories.force(
      { x: 20, y: 20 },
      { x: 20, y: 90 },
      { style: { ...loadStyle } },
    ),
  load: () =>
    model.geometryFactories.load({ x: 0, y: 0 }, { x: 100, y: 0 }, 5, {
      style: { ...loadStyle },
      direction: -90,
      interval: 20,
    }),
  "varying-load": () =>
    model.geometryFactories["varying-load"](
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      1,
      6,
      { style: { ...loadStyle }, direction: -90, interval: 20 },
    ),
  moment: () =>
    model.geometryFactories.moment(
      { x: 30, y: 30 },
      40,
      "CCW",
      { style: { ...loadStyle } },
    ),
};

check(
  'it is labelled exactly "Change Direction"',
  directionField.label === "Change Direction",
  directionField.label,
);

for (const [type, build] of Object.entries(BUILDERS)) {
  const object = build();

  check(
    `${type}: the action applies to it`,
    directionField.applies(object) === true,
  );

  const untouched = JSON.stringify(object.geometry);
  const sourceBefore = staticsSourceWriter(object);

  const first = reverse(object);
  const sourceReversed = staticsSourceWriter(object);

  check(
    `${type}: the first press reverses it`,
    first === true && directionField.read(object) === 1,
  );

  check(
    `${type}: and the generated TikZ turns with it`,
    sourceBefore !== sourceReversed,
    `${sourceBefore.slice(0, 80)} vs ${sourceReversed.slice(0, 80)}`,
  );

  reverse(object);

  check(
    `${type}: a second press restores the original state`,
    JSON.stringify(object.geometry) === untouched,
    `${JSON.stringify(object.geometry)} vs ${untouched}`,
  );

  check(
    `${type}: and the source is identical again`,
    staticsSourceWriter(object) === sourceBefore,
  );
}

console.log("\n  and what a reversal must not touch\n");

const force = BUILDERS.force();

const magnitude = force.geometry.magnitude;
const position = { ...force.geometry.position };
const lengthBefore = Math.hypot(
  force.geometry.end.x - force.geometry.start.x,
  force.geometry.end.y - force.geometry.start.y,
);

reverse(force);

check(
  "a Point Load keeps its magnitude",
  force.geometry.magnitude === magnitude,
  `${force.geometry.magnitude} vs ${magnitude}`,
);

check(
  "and its application point",
  force.geometry.position.x === position.x &&
    force.geometry.position.y === position.y,
);

check(
  "and the drawn length of its arrow",
  Math.abs(
    Math.hypot(
      force.geometry.end.x - force.geometry.start.x,
      force.geometry.end.y - force.geometry.start.y,
    ) - lengthBefore,
  ) < 1e-9,
);

const varying = BUILDERS["varying-load"]();
const startI =
  varying.geometry.startIntensity ?? varying.geometry.intensityStart;
const endI = varying.geometry.endIntensity ?? varying.geometry.intensityEnd;
const span = JSON.stringify({
  s: varying.geometry.start,
  e: varying.geometry.end,
});

reverse(varying);

check(
  "a Varying Load keeps its span",
  JSON.stringify({ s: varying.geometry.start, e: varying.geometry.end }) ===
    span,
);

check(
  "and its intensity profile is not reversed",
  (varying.geometry.startIntensity ?? varying.geometry.intensityStart) ===
    startI &&
    (varying.geometry.endIntensity ?? varying.geometry.intensityEnd) === endI,
  `${startI}/${endI}`,
);

console.log("\n  a Point Load has no Magnitude or Direction box\n");

const point = BUILDERS.force();

check(
  "the Magnitude row is not shown",
  schema.fieldDefinition("staticsMagnitude").applies(point) === false,
);

check(
  "the Direction number row is not shown",
  schema.fieldDefinition("staticsDirection").applies(point) === false,
);

check(
  "but the underlying magnitude is still stored",
  Number.isFinite(point.geometry.magnitude) && point.geometry.magnitude > 0,
  String(point.geometry.magnitude),
);

/*
 * THE SOURCE STILL STATES A REAL ARROW. `headFor` reads `style.arrowEnd` only
 * when the object has one; a force created with the sheet defaults carries no
 * `arrowEnd`, so the writer falls back to the filled head it always used. The
 * check asks for an arrowHEAD, whatever its spelling (`-{Latex}`, `->`, ...).
 */
const pointSource = staticsSourceWriter(point);

console.log("       (point-load source: " + pointSource + ")");

check(
  "and the source still states a real arrow",
  /-(\{|>|\||\[)/.test(pointSource),
  pointSource,
);

console.log(`\n  ${pass} passed, ${fail} failed\n`);

window.close();

if (fail) {
  process.exitCode = 1;
}
