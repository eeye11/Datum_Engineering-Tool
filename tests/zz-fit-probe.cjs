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
    const strokeConst = require(locate("canvas-stroke-constants.js"));
    const style = require(locate("tikz-style.js"));
    const units = require(locate("drawing-units.js"));

    console.log("BASE_PIXELS_PER_UNIT", model.BASE_PIXELS_PER_UNIT);
    console.log(
      "SCREEN_PIXELS_PER_LINE_WIDTH",
      strokeConst.SCREEN_PIXELS_PER_LINE_WIDTH,
    );
    console.log(
      "thin pen px at 100% =",
      (0.5 * strokeConst.SCREEN_PIXELS_PER_LINE_WIDTH).toFixed(3),
    );
    console.log(
      "very-thin pen px =",
      (0.35 * strokeConst.SCREEN_PIXELS_PER_LINE_WIDTH).toFixed(3),
    );
    console.log("pixelsPerUnit zoom1 =", units.pixelsPerUnit(1).toFixed(4));

    state.objects = [];
    state.camera = { zoom: 1, panX: 0, panY: 0 };
    const add = (o) => {
      const p = model.snapshotDrawing(state);
      const s = model.addObject(state, o);
      model.commitDrawingChange(state, p);
      return s;
    };
    add(model.geometryFactories.line({ x: 0, y: 0 }, { x: 100, y: 0 })); // default thin
    add(
      model.geometryFactories.beam(
        { x: 0, y: 30 },
        { x: 100, y: 30 },
        { geometry: { depth: 20 } },
      ),
    );

    canvasRender.renderCurrentDrawing();
    const overlay = document.querySelector(".drawing-overlay");
    const stroked = overlay
      ? [...overlay.querySelectorAll("line, polygon, path, polyline")].slice(
          0,
          8,
        )
      : [];
    console.log(
      "STROKES",
      stroked
        .map((e) => e.tagName + ":" + e.getAttribute("stroke-width"))
        .join(", "),
    );

    // Grid spacing on screen at 100%: spacing * pixelsPerUnit.
    const spacing = state.grid?.spacing;
    console.log(
      "grid spacing (units)",
      spacing,
      "screen px",
      (spacing * units.pixelsPerUnit(1)).toFixed(3),
    );
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
