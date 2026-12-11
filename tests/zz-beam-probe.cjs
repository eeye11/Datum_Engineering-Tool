const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");
const { window, document, error } = bootApp();
if (error) throw error;

whenReady()
  .then(() => {
    const state = require(locate("editor-state.js")).drawingState;
    const model = require(locate("drawing-state.js")).default;
    const writer = require(locate("statics.js")).staticsSourceWriter;
    const { exportTransformFor } = require(locate("source-synchronization.js"));
    const bodyFrames = require(locate("body-frames.js")).default;

    state.objects = [];
    state.camera = { zoom: 1, panX: 0, panY: 0 };

    function add(o) {
      const p = model.snapshotDrawing(state);
      const s = model.addObject(state, o);
      model.commitDrawingChange(state, p);
      return s;
    }

    for (const depth of [undefined, 8, 16, 30]) {
      state.objects = [];
      const beam = add(
        model.geometryFactories.beam(
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          depth === undefined ? {} : { geometry: { depth } },
        ),
      );
      // Actually set depth explicitly if factory didn't take it.
      if (depth !== undefined) {
        beam.geometry.depth = depth;
      }

      const transform = exportTransformFor(state.objects);
      const src = writer(beam, { state, allObjects: state.objects, transform });
      // Extract y coords from the cycle path.
      const coords = [
        ...String(src).matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g),
      ].map((m) => [Number(m[1]), Number(m[2])]);
      const ys = coords.map((c) => c[1]);
      const srcDepth = ys.length ? Math.max(...ys) - Math.min(...ys) : null;
      const widths = [...String(src).matchAll(/line width=([\d.]+)pt/g)].map(
        (m) => Number(m[1]),
      );

      // What the canvas draws: depth/2 * BASE_PIXELS_PER_UNIT (worldLength at zoom1).
      const storedDepth = Number(beam.geometry.depth);
      const halfDepth =
        Number.isFinite(storedDepth) && storedDepth > 0
          ? storedDepth / 2
          : null;
      const bodyFrame = bodyFrames.halfDepth
        ? bodyFrames.halfDepth(beam)
        : null;

      console.log(
        `DEPTH=${depth || "default"} storedDepth=${storedDepth} srcOutlineDepth(export)=${srcDepth && srcDepth.toFixed(3)} strokeWidths=${widths.join(",")} bodyHalfDepth=${JSON.stringify(bodyFrame)}`,
      );
    }

    // Support: what's its connection point vs beam face?
    state.objects = [];
    const beam = add(
      model.geometryFactories.beam(
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { geometry: { depth: 10 } },
      ),
    );
    beam.geometry.depth = 10;
    const support = add(
      model.geometryFactories["pin-support"]
        ? model.geometryFactories["pin-support"]({ x: 0, y: 0 })
        : {
            type: "pin-support",
            id: "s1",
            geometry: { position: { x: 0, y: 0 } },
          },
    );
    console.log(
      "SUPPORT type",
      support.type,
      "geometry",
      JSON.stringify(support.geometry),
    );
    if (bodyFrames.supportAnchor)
      console.log(
        "SUPPORT ANCHOR",
        JSON.stringify(bodyFrames.supportAnchor(beam, support)),
      );
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
