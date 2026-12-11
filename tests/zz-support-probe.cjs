const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");
const { window, document, error } = bootApp();
if (error) throw error;

whenReady()
  .then(() => {
    const state = require(locate("editor-state.js")).drawingState;
    const model = require(locate("drawing-state.js")).default;
    const bodyFrames = require(locate("body-frames.js")).default;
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

    // Build a pin support attached to the beam at its start, on the underside.
    let support;
    try {
      support = add(
        model.geometryFactories["pin-support"](
          { x: 0, y: 0 },
          { parentId: beam.id, attachment: { station: 0, side: -1 } },
        ),
      );
    } catch (e) {
      console.log("SUPPORT FACTORY ERR", e.message);
      support = add({
        type: "pin-support",
        id: "s1",
        parentId: beam.id,
        geometry: { position: { x: 0, y: -10 } },
        attachment: { station: 0, side: -1 },
      });
    }
    console.log(
      "SUPPORT",
      support.type,
      JSON.stringify(support.geometry),
      "attach",
      JSON.stringify(support.attachment),
    );

    const frame = bodyFrames.frameOf(beam);
    console.log(
      "FRAME",
      JSON.stringify(frame && { halfDepth: frame.halfDepth, ...frame }),
    );
    const attach = bodyFrames.attachmentPoint(
      frame,
      support.attachment || { station: 0, side: -1 },
    );
    console.log("ATTACHMENT POINT (model)", JSON.stringify(attach));
    const placement = bodyFrames.supportPlacement(
      beam,
      support.attachment || { station: 0, side: -1 },
    );
    console.log("SUPPORT PLACEMENT", JSON.stringify(placement));
    console.log("SUPPORT_CLEARANCE", bodyFrames.SUPPORT_CLEARANCE);

    // Now draw and measure the beam polygon vs support contact.
    canvasRender.renderCurrentDrawing();
    const overlay = document.querySelector(".drawing-overlay");
    const beamPoly = overlay ? overlay.querySelector("polygon") : null;
    const polys = overlay ? [...overlay.querySelectorAll("polygon")] : [];
    console.log("POLY COUNT", polys.length);
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
