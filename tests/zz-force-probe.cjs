const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");
const { window, document, error } = bootApp();
if (error) throw error;

whenReady()
  .then(() => {
    const state = require(locate("editor-state.js")).drawingState;
    const ds = require(locate("drawing-state.js")).default;
    const primitives = require(locate("svg-primitives.js"));
    const NS = "http://www.w3.org/2000/svg";
    const vec = require(locate("vector-render.js"));

    const drawForce = (zoom) => {
      state.camera = { zoom, panX: 0, panY: 0 };
      primitives.setActiveZoom(zoom);
      const svg = document.createElementNS(NS, "svg");
      const force = ds.geometryFactories.force({ x: 0, y: 0 }, { x: 0, y: 40 });
      vec.appendForceArrow(
        svg,
        force,
        state,
        (p) => ds.engineeringToScreen(p, { width: 900, height: 600 }, state),
        force.style || {},
      );
      // Find the arrowhead polygon.
      const poly = svg.querySelector("polygon");
      if (!poly) return { zoom, head: null };
      const pts = poly
        .getAttribute("points")
        .split(" ")
        .map((s) => s.split(",").map(Number));
      const xs = pts.map((p) => p[0]),
        ys = pts.map((p) => p[1]);
      const head = Math.hypot(
        Math.max(...xs) - Math.min(...xs),
        Math.max(...ys) - Math.min(...ys),
      );
      return { zoom, head };
    };

    const r1 = drawForce(1),
      r2 = drawForce(2),
      r4 = drawForce(4);
    console.log(
      "FORCE",
      JSON.stringify([r1, r2, r4]),
      "ratio2/1",
      (r2.head / r1.head).toFixed(3),
      "ratio4/1",
      (r4.head / r1.head).toFixed(3),
    );
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
