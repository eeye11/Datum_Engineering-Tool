const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");
const { window, document, error } = bootApp();
if (error) throw error;
whenReady()
  .then(() => {
    const ds = require(locate("drawing-state.js")).default;
    const sizes = require(locate("symbol-sizes.js"));
    const frames = require(locate("body-frames.js")).default;
    const beam = ds.geometryFactories.beam({ x: 0, y: 0 }, { x: 100, y: 0 });
    const frame = frames.frameOf(beam);
    console.log(
      "NEW BEAM depth",
      beam.geometry.depth,
      "halfDepth",
      frame.halfDepth,
      "BEAM_HALF_DEPTH",
      sizes.BEAM_HALF_DEPTH,
    );
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
