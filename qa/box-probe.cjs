/* What does selectionBounds report for each object type, and does the box fit its ink? */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const { selectionBounds } = require(locate("selection-transform.js"));
  const { renderedBounds } = require(locate("viewport.js"));

  state.objects = [];
  state.camera.zoom = 1;
  state.camera.panX = 0;
  state.camera.panY = 0;

  const F = ds.geometryFactories;
  const beam = F.beam({ x: 0, y: 0 }, { x: 200, y: 0 });
  beam.id = "b1";
  ds.addObject(state, beam);

  const frame = frames.frameOf(beam);

  const pin = F["pin-support"](
    { x: 50, y: 0 },
    { engineering: { discipline: "statics", staticsType: "pin-support" } },
  );
  pin.id = "pin";
  pin.parentId = "b1";
  pin.geometry.attachment = frames.attachmentFor(frame, { x: 50, y: 0 });
  pin.geometry.position = frames.supportPlacement(
    beam,
    { x: 50, y: 0 },
    false,
  ).render;
  ds.addObject(state, pin);

  const moment = F.moment({ x: 80, y: 0 }, 10, "CCW", {});
  moment.id = "m1";
  ds.addObject(state, moment);

  const report = {};
  for (const id of ["pin", "m1", "b1"]) {
    const object = state.objects.find((o) => o.id === id);
    const box = selectionBounds(state.objects, [id], state);
    const ink = renderedBounds(object, 1);
    const inkBox = {
      minX: Math.min(...ink.map((p) => p.x)),
      maxX: Math.max(...ink.map((p) => p.x)),
      minY: Math.min(...ink.map((p) => p.y)),
      maxY: Math.max(...ink.map((p) => p.y)),
      count: ink.length,
    };
    report[id] = { box, inkBox };
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
