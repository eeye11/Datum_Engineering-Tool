/* Where does the source put a fixed support's wall, against its beam's face? */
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

  for (const [station, type] of [
    [0, "fixed-support"],
    [240, "fixed-support"],
    [50, "pin-support"],
  ]) {
    const support = ds.geometryFactories[type]({ x: station, y: 60 });
    support.id = `${type}-${station}`;
    support.parentId = "b1";
    support.geometry.attachment = frames.attachmentFor(frame, {
      x: station,
      y: 60,
    });
    support.geometry.position = frames.supportPlacement(
      beam,
      { x: station, y: 60 },
      false,
      {
        fixed: type === "fixed-support",
      },
    ).render;
    state.objects.push(support);

    const src = statics
      .serializeStaticsObject(support, { state })
      .split("\n")
      .filter((line) => line.startsWith("\\draw"))
      .map((line) => line.replace(/\\draw\[[^\]]*\]\s*/, ""))
      .slice(0, 4);

    console.log(`${type} @ ${station}: beam face y=${60 - frame.halfDepth}`);
    src.forEach((line) => console.log(`   ${line}`));
    state.objects.pop();
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
