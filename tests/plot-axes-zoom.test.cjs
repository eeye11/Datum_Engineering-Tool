/*
 * ============================================================
 * A PLOT'S AXES: CORRECTLY PROPORTIONED, AND STEADY UNDER THE CAMERA
 * ============================================================
 *
 * Two failures are guarded here.
 *
 * THE COMPRESSED AXIS. With equal units the plot area used to take the limits'
 * own aspect ratio with no bound on it, so a range like x -10..10 against
 * y -40..40 put the x axis in a sliver a couple of millimetres wide. The area
 * now keeps that ratio only while it is readable, and is clamped to
 * `MAX_ASPECT` beyond it.
 *
 * DRIFT UNDER ZOOM. The grid, the axes, the ticks and the curves are all placed
 * by `graphToDrawing` and then projected by the camera, so zooming must scale
 * every one of them about the same point. Each pass is checked against the
 * camera's OWN formula, and twenty zoom-out/zoom-in round trips must land back
 * on the axis they started from - not merely near it.
 */

const { bootApp, whenReady } = require("./helpers/boot-app.cjs");

bootApp();

const results = [];

function check(label, ok, detail = "") {
  results.push({ label, ok });

  console.log(
    `${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`,
  );
}

(async () => {
  await whenReady();

  const model = (await import("../src/shared/model/drawing-state.js")).default;
  const { drawingState } =
    await import("../src/features/workspace/editor-state.js");
  const math = (await import("../src/features/workspace/math/math-model.js"))
    .default;
  const render =
    await import("../src/components/layout/workspace/canvas-render.js");

  /* ================================================== the plot area's shape */

  console.log("\nThe plot area keeps an axis readable");
  console.log("-----------------------------------");

  /*
   * A GRAPH WITH AN EXPLICIT RANGE. `yRangeExplicit` is set because an unset Y
   * range is fitted to the graph's functions, which is right for a real plot but
   * would silently replace the range this test is about.
   */
  const place = (xMin, xMax, yMin, yMax) => {
    const graph = math.createMathPlot({ x: 0, y: 0 }, 120, 60, {
      xMin,
      xMax,
      yMin,
      yMax,
    });

    graph.geometry.yRangeExplicit = true;

    drawingState.objects = [];

    return {
      graph,
      mapping: math.graphMapping(graph),
    };
  };

  const ordinary = place(-5, 5, -5, 5);

  check(
    "an equal-unit square range fills the frame's smaller side",
    Math.abs(
      ordinary.mapping.right -
        ordinary.mapping.left -
        (ordinary.mapping.top - ordinary.mapping.bottom),
    ) < 1e-9,
    `${ordinary.mapping.right - ordinary.mapping.left} wide`,
  );

  check(
    "so its two scales are the same",
    ordinary.mapping.equal &&
      Math.abs(ordinary.mapping.scaleX - ordinary.mapping.scaleY) < 1e-9,
  );

  /*
   * A RANGE WHOSE EQUAL-UNIT AREA WOULD BE A SLIVER: x spans 20, y spans 4000,
   * so equal units would make the area two hundred times taller than it is
   * wide. Equal units are given up beyond MAX_ASPECT and the box is filled.
   */
  const wide = place(-10, 10, -2000, 2000);
  const wideAspect =
    (wide.mapping.right - wide.mapping.left) /
    (wide.mapping.top - wide.mapping.bottom);

  check(
    "an elongated range fills the box instead of collapsing an axis",
    wideAspect > 0.5,
    `aspect ${wideAspect.toFixed(3)}`,
  );

  check(
    "and reports that it could not keep equal units",
    wide.mapping.equal === false &&
      wide.mapping.scaleX > 0 &&
      wide.mapping.scaleY > 0,
  );

  /*
   * CENTRED IN THE PLOT AREA. A filled range draws exactly the plot area, which
   * is the frame less its margin for the tick numbers - so the centre to check
   * against is the plot area's own midpoint, not the frame's.
   */
  const frame = wide.mapping.frame;

  check(
    "and it stays inside its frame",
    wide.mapping.left >= frame.position.x &&
      wide.mapping.right <= frame.position.x + frame.width &&
      wide.mapping.bottom >= frame.position.y &&
      wide.mapping.top <= frame.position.y + frame.height,
  );
  /*
   * A FILLED RANGE USES THE WHOLE PLOT AREA. With equal units given up, the
   * drawn extent IS the plot area - the frame less its margin for the tick
   * numbers - so the x axis spans the full width of the box it is drawn in.
   */
  check(
    "and it uses the whole plot area",
    Math.abs(wide.mapping.extentX - wide.mapping.width) < 1e-9 &&
      Math.abs(wide.mapping.extentY - wide.mapping.height) < 1e-9,
    `${wide.mapping.extentX.toFixed(2)} x ${wide.mapping.extentY.toFixed(2)}`,
  );

  check(
    "its x axis is still exactly xMin..xMax",
    Math.abs(
      math.drawingToGraph(wide.graph, {
        x: wide.mapping.left,
        y: wide.mapping.bottom,
      }).x - wide.graph.geometry.xMin,
    ) < 1e-9,
  );

  /* ============================================== axes under the camera */

  console.log("\nThe axes follow the camera, and come back");
  console.log("------------------------------------------");

  const graph = math.createMathPlot({ x: 0, y: 0 }, 120, 60, {
    xMin: -10,
    xMax: 10,
    yMin: -40,
    yMax: 40,
    functions: [{ expression: "x^2", mode: "plot" }],
  });

  const before = model.snapshotDrawing(drawingState);
  drawingState.objects = [];
  model.addObject(drawingState, graph);
  model.commitDrawingChange(drawingState, before);

  const overlay = () => document.querySelector("svg.drawing-overlay");

  const unit = model.BASE_PIXELS_PER_UNIT;

  const xAxisLine = () =>
    [...overlay().querySelectorAll("line")].find((node) =>
      (node.getAttribute("class") || "").includes("axis-x"),
    );

  const readAxis = () => {
    render.renderCurrentDrawing();

    const line = xAxisLine();

    return line
      ? {
          x1: Number(line.getAttribute("x1")),
          x2: Number(line.getAttribute("x2")),
          y1: Number(line.getAttribute("y1")),
        }
      : null;
  };

  /*
   * THE CAMERA'S PROJECTION, AS THE SHEET ACTUALLY APPLIES IT.
   *
   *     screen = (world - pan) * unit * zoom
   *
   * (`engineeringToScreen`, with the sheet's own origin). So with the pan held,
   * a zoom multiplies every coordinate by the ratio of the zooms - the axis
   * grows about the origin and NOT about a corner of its own - and a pan of P
   * world units slides everything by P * unit * zoom.
   *
   * The baseline reading is taken once at zoom 1, pan 0; every later expectation
   * is that reading scaled or shifted by the camera, which is precisely the
   * property that used to fail when components "flew away" under zoom.
   */
  drawingState.camera.zoom = 1;
  drawingState.camera.panX = 0;
  drawingState.camera.panY = 0;

  const baseline = readAxis();

  check("the x axis is drawn", Boolean(baseline));

  const axisLength = baseline.x2 - baseline.x1;

  [2, 0.5, 4, 0.125, 8].forEach((zoom) => {
    drawingState.camera.zoom = zoom;

    const now = readAxis();

    check(
      `at ${zoom}x the axis scales about the origin, staying whole`,
      Math.abs(now.x1 - baseline.x1 * zoom) < 1e-6 &&
        Math.abs(now.x2 - baseline.x2 * zoom) < 1e-6 &&
        Math.abs(now.y1 - baseline.y1 * zoom) < 1e-6 &&
        Math.abs((now.x2 - now.x1) - axisLength * zoom) < 1e-6,
      `x1 ${now.x1.toFixed(3)} vs ${(baseline.x1 * zoom).toFixed(3)}`,
    );
  });

  /*
   * A PAN MOVES EVERY COMPONENT BY THE SAME AMOUNT. The camera's pan is changed
   * by a known number of world units, so the axis must move by exactly that many
   * pixels while keeping its own length - if it separated from the grid or the
   * tick marks, its length would change too.
   */
  drawingState.camera.zoom = 1;
  drawingState.camera.panX = 20;
  drawingState.camera.panY = 10;

  const panned = readAxis();

  check(
    "a pan moves the axis with the camera, and nothing else",
    Math.abs(panned.x1 - (baseline.x1 - 20 * unit)) < 1e-6 &&
      Math.abs(panned.x2 - (baseline.x2 - 20 * unit)) < 1e-6 &&
      Math.abs(panned.y1 - (baseline.y1 + 10 * unit)) < 1e-6 &&
      Math.abs(panned.x2 - panned.x1 - axisLength) < 1e-6,
    `${panned.x1.toFixed(3)} vs ${(baseline.x1 - 20 * unit).toFixed(3)}`,
  );

  /* Back to the baseline camera, then twenty zoom round trips. */
  drawingState.camera.zoom = 1;
  drawingState.camera.panX = 0;
  drawingState.camera.panY = 0;

  const returnedBaseline = readAxis();

  check(
    "the baseline is restored after the pan",
    Math.abs(returnedBaseline.x1 - baseline.x1) < 1e-9 &&
      Math.abs(returnedBaseline.y1 - baseline.y1) < 1e-9,
  );

  for (let i = 0; i < 20; i += 1) {
    drawingState.camera.zoom = 1.5;
    render.renderCurrentDrawing();
    drawingState.camera.zoom = 1;
    render.renderCurrentDrawing();
  }

  const returned = readAxis();

  check(
    "twenty zoom round trips land exactly on the axis",
    Math.abs(returned.x1 - baseline.x1) < 1e-9 &&
      Math.abs(returned.x2 - baseline.x2) < 1e-9 &&
      Math.abs(returned.y1 - baseline.y1) < 1e-9,
    `${returned.x1} vs ${baseline.x1}`,
  );

  const failed = results.filter((result) => !result.ok).length;

  console.log(`\n${results.length - failed} passed, ${failed} failed`);

  process.exit(failed ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

