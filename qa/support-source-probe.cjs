/* Probe 2: the GENERATED SOURCE for the same beam+supports scene. */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const statics = require(locate("source-writers/statics.js"));

  state.objects = [];
  const beam = ds.geometryFactories.beam({ x: 0, y: 60 }, { x: 240, y: 60 });
  beam.id = "b1";
  state.objects.push(beam);

  const frame = frames.frameOf(beam);

  for (const station of [0, 50, 120, 240]) {
    for (const type of ["pin-support", "fixed-support"]) {
      const support = ds.geometryFactories[type]({ x: station, y: 60 });
      support.id = `${type}-${station}`;
      support.parentId = "b1";
      support.geometry.attachment = frames.attachmentFor(frame, {
        x: station,
        y: 60,
      });
      const placement = frames.supportPlacement(
        beam,
        { x: station, y: 60 },
        false,
        {
          fixed: type === "fixed-support",
        },
      );
      support.geometry.position = placement.render;
      if (type === "fixed-support")
        support.geometry.orientation = placement.orientation;
      state.objects.push(support);

      const src = statics.serializeStaticsObject(support, { state });
      console.log(`--- ${type} @ ${station} (face y=54, depth 12) ---`);
      console.log(src);
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
