/* Does selectionBounds([pin]) contain the probe that selectionBoxOwner rejects? */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const st = require(locate("selection-transform.js"));

  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const beam = ds.geometryFactories.beam({ x: 0, y: 0 }, { x: 200, y: 0 });
  beam.id = "b1";
  state.objects.push(beam);
  const frame = frames.frameOf(beam);

  const pin = ds.geometryFactories["pin-support"]({ x: 50, y: 0 });
  pin.id = "pin";
  pin.parentId = "b1";
  pin.geometry.attachment = frames.attachmentFor(frame, { x: 50, y: 0 });
  pin.geometry.position = frames.supportPlacement(
    beam,
    { x: 50, y: 0 },
    false,
  ).render;
  state.objects.push(pin);

  const withState = st.selectionBounds([pin], [pin.id], state);
  const withoutState = st.selectionBounds([pin], [pin.id]);

  console.log("with state   :", withState);
  console.log("without state:", withoutState);

  const probe = {
    x: withState.minX + (withState.maxX - withState.minX) * 0.15,
    y: withState.minY + (withState.maxY - withState.minY) * 0.1,
  };
  console.log("probe:", probe);

  const inside = (b) =>
    probe.x >= b.minX &&
    probe.x <= b.maxX &&
    probe.y >= b.minY &&
    probe.y <= b.maxY;

  console.log(
    "inside(with state):",
    inside(withState),
    " inside(no state):",
    inside(withoutState),
  );

  const ownerWith = st.selectionBoxOwner(state.objects, ["pin"], probe, state);
  const ownerWithout = st.selectionBoxOwner(state.objects, ["pin"], probe);
  console.log(
    "ownerWith:",
    Boolean(ownerWith),
    " ownerWithout:",
    Boolean(ownerWithout),
  );

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
