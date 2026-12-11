const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");
const { window, document, error } = bootApp();
if (error) throw error;

whenReady()
  .then(() => {
    const state = require(locate("editor-state.js")).drawingState;
    const model = require(locate("drawing-state.js")).default;
    const canvas = document.querySelector(".drawing-canvas");
    Object.defineProperties(canvas, {
      clientWidth: { value: 900, configurable: true },
      clientHeight: { value: 600, configurable: true },
    });
    canvas.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 900,
      bottom: 600,
      width: 900,
      height: 600,
    });
    const canvasRender = require(locate("canvas-render.js"));

    const primitives = require(locate("svg-primitives.js"));
    // worldLength in terms of BASE * zoom.
    console.log("BASE_PIXELS_PER_UNIT", model.BASE_PIXELS_PER_UNIT);

    state.objects = [];
    state.camera = { zoom: 1, panX: 0, panY: 0 };
    const add = (o) => {
      const p = model.snapshotDrawing(state);
      const s = model.addObject(state, o);
      model.commitDrawingChange(state, p);
      return s;
    };
    const beam = add(
      model.geometryFactories.beam(
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { geometry: { depth: 20 } },
      ),
    );
    beam.geometry.depth = 20;

    // Force the live overlay to draw the beam (picture absent), then measure its polygon.
    canvasRender.renderCurrentDrawing();
    const overlay = document.querySelector(".drawing-overlay");
    const polys = overlay ? [...overlay.querySelectorAll("polygon")] : [];
    const info = polys.map((p) => {
      const pts = p
        .getAttribute("points")
        .split(" ")
        .map((s) => s.split(",").map(Number));
      const ys = pts.map((a) => a[1]);
      return {
        depthPx: Math.max(...ys) - Math.min(...ys),
        strokeWidth: p.getAttribute("stroke-width"),
      };
    });
    console.log("OVERLAY BEAM POLYS", JSON.stringify(info));

    // Expected: depth (20) * BASE_PIXELS_PER_UNIT (3.7795) = 75.59 px at zoom 1.
    console.log(
      "EXPECTED depthPx",
      (20 * model.BASE_PIXELS_PER_UNIT).toFixed(3),
    );
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
