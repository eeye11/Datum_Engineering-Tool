/* Why is the attached pin's box owner null, and why does the grip claim the press? */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const st = require(locate("selection-transform.js"));
  const { handleAtPoint, editableHandlesFor } = require(locate("handles.js"));

  state.objects = [];
  state.activeTool = "select";
  state.camera = { zoom: 1, panX: 0, panY: 0 };
  state.selection.selectedObjectIds = [];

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

  console.log("pin position:", pin.geometry.position);

  const box = st.selectionBounds([pin], [pin.id], state);
  console.log("box:", box);

  const probe = {
    x: box.minX + (box.maxX - box.minX) * 0.15,
    y: box.minY + (box.maxY - box.minY) * 0.1,
  };
  console.log("probe:", probe);

  const owner = st.selectionBoxOwner(state.objects, ["pin"], probe);
  console.log("owner:", owner && { id: owner.object.id, box: owner.box });

  const handles = editableHandlesFor(pin);
  console.log(
    "handles:",
    handles.map((h) => ({ kind: h.kind, p: h.point })),
  );

  const grip = handleAtPoint(probe);
  console.log(
    "grip:",
    grip && {
      kind: grip.handle.kind,
      id: grip.object.id,
      distance: grip.distance,
    },
  );

  const hit = require(locate("hit-testing.js")).objectAtPoint(probe);
  console.log("hit:", hit && hit.id);

  // Is the support still considered a child of the beam?
  const group = require(locate("statics-hierarchy.js")).default;
  console.log(
    "childrenOf b1:",
    group.childrenOf(state.objects, "b1").map((o) => o.id),
  );

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
