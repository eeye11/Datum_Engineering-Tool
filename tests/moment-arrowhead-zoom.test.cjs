/*
 * ========================================================
 * A MOMENT'S ARROWHEAD KEEPS ITS PROPORTION AT EVERY ZOOM
 * ========================================================
 *
 * The moment's arrowhead was sized by fixed SCREEN clamps (`[6 + stroke, 26]` in
 * the painter and `[5, 34]` inside `headPoints`). A clamp in screen pixels holds
 * the head at ONE pixel size while the arc grows or shrinks with the zoom, so
 * the head's apparent size changed against the drawing: it looked tiny on a
 * zoomed-in arc and oversized on a zoomed-out one.
 *
 * The head is now a FRACTION OF THE ARC'S MODEL RADIUS, converted through the
 * same camera scale the arc was drawn at - so `head / arc radius` is the SAME
 * number at every zoom, which is the property this file pins. It also checks
 * that the other symbol painters (a force arrow, a pin support) keep scaling
 * with the drawing, so a future "clamp the size" edit cannot regress one of them
 * the way the moment regressed.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();
if (error) throw error;

const NS = "http://www.w3.org/2000/svg";
const BOUNDS = { width: 900, height: 600 };

let state;
let ds;
let primitives;

before(async () => {
  await whenReady();
  state = require(locate("editor-state.js")).drawingState;
  ds = require(locate("drawing-state.js")).default;
  primitives = require(locate("svg-primitives.js"));
});

after(() => window.close());

function toScreen(point) {
  return ds.engineeringToScreen(point, BOUNDS, state);
}

function setZoom(zoom) {
  state.camera = { zoom, panX: 0, panY: 0 };
  primitives.setActiveZoom(zoom);
}

/* The moment's arc radius and its arrowhead size (as a bounding span), in px. */
function momentHeadAndArc(zoom) {
  setZoom(zoom);

  const drawLoads = require(locate("draw-loads.js"));
  const svg = document.createElementNS(NS, "svg");

  drawLoads.drawMoment({
    svg,
    parentSvg: document.createElementNS(NS, "svg"),
    entity: {
      type: "moment",
      id: "m",
      geometry: { position: { x: 0, y: 0 }, direction: 1, arcRadius: 9 },
      style: {},
    },
    geometry: { position: { x: 0, y: 0 }, direction: 1, arcRadius: 9 },
    style: {},
    toScreen,
  });

  const path = svg.querySelector("path");
  const polygon = svg.querySelector("polygon");

  assert.ok(
    path && polygon,
    `a moment draws an arc and a head at zoom ${zoom}`,
  );

  const arcRadius = Number(
    (path.getAttribute("d").match(/A ([\d.]+) /) || [])[1],
  );
  const points = polygon
    .getAttribute("points")
    .split(" ")
    .map((s) => s.split(",").map(Number));
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const headSize = Math.hypot(
    Math.max(...xs) - Math.min(...xs),
    Math.max(...ys) - Math.min(...ys),
  );

  return { arcRadius, headSize, ratio: headSize / arcRadius };
}

test("the moment arrowhead keeps its proportion to the arc at every zoom", () => {
  const one = momentHeadAndArc(1);
  const two = momentHeadAndArc(2);
  const four = momentHeadAndArc(4);
  const half = momentHeadAndArc(0.5);

  /*
   * The arc itself scales with the zoom (it is a drawing length)...
   */
  assert.ok(two.arcRadius > one.arcRadius * 1.8, "the arc grows with the zoom");
  assert.ok(four.arcRadius > two.arcRadius * 1.8, "and keeps growing");

  /*
   * ...and the head holds the SAME fraction of it - that is the fix. A fixed
   * screen clamp would make these ratios diverge.
   */
  for (const [label, sample] of [
    ["2x", two],
    ["4x", four],
    ["0.5x", half],
  ]) {
    assert.ok(
      Math.abs(sample.ratio - one.ratio) < 0.02,
      `the head is the same fraction of its arc at ${label}: ${one.ratio.toFixed(3)} vs ${sample.ratio.toFixed(3)}`,
    );
  }
});

test("a force arrow's head also scales with the drawing (not pinned to the screen)", () => {
  const vec = require(locate("vector-render.js"));

  const headAt = (zoom) => {
    setZoom(zoom);
    const svg = document.createElementNS(NS, "svg");
    vec.appendVectorArrow(
      svg,
      { x: 0, y: 0 },
      toScreen({ x: 0, y: 40 }),
      "#000",
      { lineWidth: 0.5 },
      "force",
    );
    const polygon = svg.querySelector("polygon");
    assert.ok(polygon, `a force arrow draws a head at zoom ${zoom}`);
    const points = polygon
      .getAttribute("points")
      .split(" ")
      .map((s) => s.split(",").map(Number));
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    return Math.hypot(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    );
  };

  const one = headAt(1);
  const four = headAt(4);

  assert.ok(
    four > one * 3,
    `a force head grows ~4x with a 4x zoom (was pinned before): ${one.toFixed(2)} -> ${four.toFixed(2)}`,
  );
});

test("a pin support's symbol scales with the drawing", () => {
  const { supportSymbol } = require(locate("support-symbol.js"));
  const symbol = supportSymbol("pin-support", 9);

  /* The symbol's own geometry is in model units; its extent must be model, so
   * the painter's worldLength carries it with the camera. */
  const triangle = symbol.polygons[0].points;
  const size = Math.max(...triangle.map((p) => p.u));

  assert.ok(
    size > 0 && size <= 12,
    `the pin triangle is a model size, got ${size}`,
  );
});
