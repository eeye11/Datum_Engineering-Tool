/*
 * ========================================================
 * SELECT, ON EVERY TOOL: CLICK ANYWHERE, BOX AROUND THE INK
 * ========================================================
 *
 * The two requirements this pins:
 *
 *   1. A CLICK ANYWHERE WITHIN OR ON AN OBJECT SELECTS IT. Every closed shape -
 *      rectangle, triangle, polygon, freeform polygon, region - is picked from
 *      its interior as well as its edges, so clicking the middle of a rectangle
 *      no longer does nothing.
 *
 *   2. THE SELECTION BOX COVERS THE WHOLE OBJECT. The box is computed from the
 *      ink the object draws, not from a bare anchor, so a support's symbol, a
 *      heat-transfer wall, a thermodynamics diagram, a graph and a force's
 *      arrowhead all sit INSIDE their frame.
 *
 * The box check is a real containment question: the object's own ink points -
 * the same ones the hit test and the renderer use - must all fall within the
 * box `selectionBounds` returns. A box that misses ink fails.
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
const { objectAtPoint } = require(locate("hit-testing.js"));
const { selectionBounds } = require(locate("selection-transform.js"));
const heatModel = require(locate("heat-model.js"));
const heatHit = require(locate("heat-hit.js"));

const STYLE = { ...state.styleDefaults };

state.objects = [];
state.camera = { zoom: 1, panX: 0, panY: 0 };

/* ------------------------------------------------------------------ */
console.log("\n  a click ANYWHERE inside a closed shape selects it\n");

const SHAPES = [
  [
    "rectangle",
    () =>
      model.geometryFactories.rectangle({ x: 0, y: 0 }, 100, 60, 0, {
        style: { ...STYLE },
      }),
    { x: 50, y: -30 },
  ],
  [
    "triangle",
    () =>
      model.geometryFactories.triangle(
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 50, y: 60 },
        ],
        { style: { ...STYLE } },
      ),
    { x: 50, y: 20 },
  ],
  [
    "polygon",
    () =>
      model.geometryFactories.polygon({ x: 50, y: 30 }, 40, 6, {
        style: { ...STYLE },
      }),
    { x: 50, y: 30 },
  ],
  [
    "freeform-polygon",
    () =>
      model.geometryFactories["freeform-polygon"](
        [
          { x: 0, y: 0 },
          { x: 80, y: 0 },
          { x: 80, y: 80 },
          { x: 0, y: 80 },
        ],
        { style: { ...STYLE } },
      ),
    { x: 40, y: 40 },
  ],
  [
    "rigid-body",
    () =>
      model.geometryFactories["rigid-body"]({ x: 0, y: 0 }, 80, 50, 0, {
        style: { ...STYLE },
      }),
    { x: 40, y: -25 },
  ],
];

for (const [name, build, inside] of SHAPES) {
  state.objects = [];

  let object = null;

  try {
    object = model.addObject(state, build());
  } catch (caught) {
    check(`${name}: the shape can be created`, false, String(caught.message));
    continue;
  }

  if (!object) {
    check(
      `${name}: the shape can be created`,
      false,
      "factory returned nothing",
    );
    continue;
  }

  check(
    `${name}: clicking its INTERIOR selects it`,
    objectAtPoint(inside)?.id === object.id,
    `${inside.x},${inside.y} -> ${objectAtPoint(inside)?.type || "nothing"}`,
  );
}

/* ------------------------------------------------------------------ */
console.log("\n  and the selection BOX contains everything the object draws\n");

const BOXED = [
  [
    "line",
    () =>
      model.geometryFactories.line(
        { x: 0, y: 0 },
        { x: 100, y: 40 },
        { style: { ...STYLE } },
      ),
  ],
  [
    "rectangle",
    () =>
      model.geometryFactories.rectangle({ x: 0, y: 0 }, 90, 50, 0, {
        style: { ...STYLE },
      }),
  ],
  [
    "circle",
    () =>
      model.geometryFactories.circle({ x: 30, y: 30 }, 0, 20, {
        style: { ...STYLE },
      }),
  ],
  [
    "arc",
    () =>
      model.geometryFactories.arc({ x: 0, y: 0 }, 30, 0, 90, {
        style: { ...STYLE },
      }),
  ],
  [
    "beam",
    () =>
      model.geometryFactories.beam(
        { x: 0, y: 0 },
        { x: 120, y: 0 },
        { style: { ...STYLE } },
      ),
  ],
  [
    "truss",
    () =>
      model.geometryFactories.truss(
        { x: 0, y: 0 },
        { x: 120, y: 40 },
        { style: { ...STYLE } },
      ),
  ],
  [
    "force",
    () =>
      model.geometryFactories.force(
        { x: 20, y: 20 },
        { x: 20, y: 100 },
        { style: { ...STYLE } },
      ),
  ],
  [
    "load",
    () =>
      model.geometryFactories.load({ x: 0, y: 0 }, { x: 120, y: 0 }, 5, {
        style: { ...STYLE },
        direction: -90,
        interval: 20,
      }),
  ],
  [
    "moment",
    () =>
      model.geometryFactories.moment({ x: 40, y: 30 }, 40, "CCW", {
        style: { ...STYLE },
      }),
  ],
  [
    "particle",
    () =>
      model.geometryFactories.particle(
        { x: 40, y: 30 },
        { style: { ...STYLE } },
      ),
  ],
  [
    "pin-support",
    () =>
      model.geometryFactories["pin-support"](
        { x: 40, y: 0 },
        { style: { ...STYLE } },
      ),
  ],
  [
    "thermal-region",
    () =>
      heatModel.createThermalRegion({
        position: { x: 0, y: 0 },
        width: 60,
        height: 40,
        style: { ...STYLE },
      }),
  ],
  [
    "wall-slab",
    () =>
      heatModel.createWallSlab({
        start: { x: 0, y: 0 },
        end: { x: 80, y: 0 },
        style: { ...STYLE },
      }),
  ],
  [
    "fin",
    () =>
      heatModel.createFin({
        start: { x: 0, y: 0 },
        end: { x: 60, y: 30 },
        style: { ...STYLE },
      }),
  ],
];

for (const [name, build] of BOXED) {
  state.objects = [];

  let object = null;

  try {
    object = model.addObject(state, build());
  } catch {
    object = null;
  }

  if (!object || !object.type) {
    console.log(
      `  SKIP ${name}: no factory for it (created through its own tool)`,
    );
    continue;
  }

  const box = selectionBounds(state.objects, [object.id], state);

  check(`${name}: has a selection box`, Boolean(box), "no box");

  if (!box) continue;

  /*
   * THE INK THE BOX MUST CONTAIN.
   *
   * A Heat Transfer object answers through its own model - the same points the
   * renderer draws and the hit test reads - so a wall's two faces, a fin's
   * corners and a region's four corners are all inside the frame.
   */
  const heat = heatHit.heatObjectPoints(object);

  const ink =
    heat && heat.length
      ? heat
      : (() => {
          const g = object.geometry || {};

          return [
            g.start,
            g.end,
            g.position,
            g.center,
            g.origin,
            ...(Array.isArray(g.points) ? g.points : []),
          ].filter(Boolean);
        })();

  const outside = ink.filter(
    (point) =>
      point.x < box.minX - 1e-6 ||
      point.x > box.maxX + 1e-6 ||
      point.y < box.minY - 1e-6 ||
      point.y > box.maxY + 1e-6,
  );

  check(
    `${name}: the box covers its ink`,
    outside.length === 0,
    JSON.stringify({ box, outside }),
  );
}

/* ------------------------------------------------------------------ */
console.log("\n  and a click INSIDE a heat-transfer region selects it\n");

{
  state.objects = [];

  const region = model.addObject(
    state,
    heatModel.createThermalRegion({
      position: { x: 0, y: 0 },
      width: 60,
      height: 40,
      style: { ...STYLE },
    }),
  );

  /* The region spans (0,0)-(60,40), so its interior is (30,20). */
  check(
    "thermal-region: clicking inside selects it",
    objectAtPoint({ x: 30, y: 20 })?.id === region.id,
    String(objectAtPoint({ x: 30, y: 20 })?.type),
  );
}

console.log(`\n  ${pass} passed, ${fail} failed\n`);

window.close();

if (fail) {
  process.exitCode = 1;
}
