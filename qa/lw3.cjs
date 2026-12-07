/* Compare the pen the CANVAS paints vs the pen the SOURCE states (in stored pt). */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();
  const ds = require(locate("drawing-state.js")).default;
  const statics = require(locate("source-writers/statics.js"));
  const svgPrims = require(locate("svg-primitives.js"));
  const scale = require(locate("canvas-stroke-constants.js"));

  const state = {
    objects: [],
    units: "mm",
    camera: { zoom: 1, panX: 0, panY: 0 },
  };
  const beam = ds.geometryFactories.beam({ x: 0, y: 60 }, { x: 240, y: 60 });
  beam.id = "b1";
  state.objects.push(beam);

  console.log("BASE_PIXELS_PER_UNIT:", ds.BASE_PIXELS_PER_UNIT);
  console.log(
    "canvas scaledStrokeWidth(0.5):",
    svgPrims.scaledStrokeWidth(0.5),
  );
  console.log("canvas STROKE_SCALE:", svgPrims.STROKE_SCALE);
  console.log("POINTS_PER_LINE_WIDTH:", scale.POINTS_PER_LINE_WIDTH);
  console.log(
    "SCREEN_PIXELS_PER_LINE_WIDTH:",
    scale.SCREEN_PIXELS_PER_LINE_WIDTH,
  );

  const src = statics.serializeStaticsObject(beam, { state });
  console.log("source:", src.split("\n")[3]);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
