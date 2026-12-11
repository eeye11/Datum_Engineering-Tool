const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");
const { window, document, error } = bootApp();
if (error) throw error;

whenReady()
  .then(() => {
    const state = require(locate("editor-state.js")).drawingState;
    const ds = require(locate("drawing-state.js")).default;
    const primitives = require(locate("svg-primitives.js"));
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

    const NS = "http://www.w3.org/2000/svg";
    const draw = (zoom) => {
      state.objects = [];
      state.camera = { zoom, panX: 0, panY: 0 };
      primitives.setActiveZoom(zoom);
      const prev = ds.snapshotDrawing(state);
      const moment = ds.addObject(
        state,
        ds.geometryFactories.moment(
          { x: 0, y: 0 },
          { direction: 1, arcRadius: 9 },
        ),
      );
      ds.commitDrawingChange(state, prev);

      // Build the overlay by hand for this one entity.
      const svg = document.createElementNS(NS, "svg");
      const drawLoads = require(locate("draw-loads.js"));
      drawLoads.drawMoment({
        svg,
        parentSvg: document.createElementNS(NS, "svg"),
        entity: moment,
        geometry: moment.geometry,
        style: moment.style || {},
        toScreen: (p) =>
          ds.engineeringToScreen(p, { width: 900, height: 600 }, state),
      });

      const path = svg.querySelector("path");
      const poly = svg.querySelector("polygon");
      const arcRadiusAttr = path
        ? Number((path.getAttribute("d").match(/A ([\d.]+) /) || [])[1])
        : null;
      // Head length ~ distance from tip to base midpoint: use bbox of polygon.
      let headH = null;
      if (poly) {
        const pts = poly
          .getAttribute("points")
          .split(" ")
          .map((s) => s.split(",").map(Number));
        const xs = pts.map((p) => p[0]),
          ys = pts.map((p) => p[1]);
        headH = Math.hypot(
          Math.max(...xs) - Math.min(...xs),
          Math.max(...ys) - Math.min(...ys),
        );
      }
      return {
        zoom,
        arcRadius: arcRadiusAttr,
        headH,
        ratio: arcRadiusAttr ? headH / arcRadiusAttr : null,
      };
    };

    for (const z of [1, 2, 4, 0.5]) console.log(JSON.stringify(draw(z)));
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
