/*
 * Move a support the way a student does: select it, then press and drag from a
 * point INSIDE its selection box that is not on a handle.
 */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  const page = bootApp();
  await whenReady();

  if (page.error) {
    console.error("BOOT", page.error);
  }

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const drag = require(locate("drag.js"));
  const { selectionBounds, selectionBoxOwner } = require(
    locate("selection-transform.js"),
  );
  const { editableHandlesFor, handleAtPoint } = require(locate("handles.js"));

  const canvas = document.querySelector(".drawing-canvas");
  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 900,
    height: 600,
  });
  Object.defineProperty(canvas, "clientWidth", {
    value: 900,
    configurable: true,
  });
  Object.defineProperty(canvas, "clientHeight", {
    value: 600,
    configurable: true,
  });
  canvas.setPointerCapture = () => {};
  canvas.hasPointerCapture = () => false;
  canvas.releasePointerCapture = () => {};

  state.objects = [];
  state.activeTool = "select";
  state.camera = { zoom: 1, panX: 0, panY: 0 };
  state.selection.selectedObjectIds = [];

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

  const free = F["pin-support"](
    { x: 120, y: -40 },
    { engineering: { discipline: "statics", staticsType: "pin-support" } },
  );
  free.id = "free";
  ds.addObject(state, free);

  const screen = (p) =>
    ds.engineeringToScreen(p, { width: 900, height: 600 }, state);
  const event = (p) => {
    const s = screen(p);
    return {
      pointerId: 1,
      button: 0,
      clientX: s.x,
      clientY: s.y,
      shiftKey: false,
    };
  };

  const report = {};

  for (const id of ["pin", "free"]) {
    const object = state.objects.find((o) => o.id === id);
    ds.selectObject(state, id);

    const box = selectionBounds(state.objects, [id], state);
    const handles = editableHandlesFor(object).map((h) => ({
      kind: h.kind,
      ...h.point,
    }));
    const owner = selectionBoxOwner(state.objects, [id], {
      x: (box.minX + box.maxX) / 2,
      y: box.minY,
    }, state);

    /* A point inside the box, on its lower edge beside the symbol - off any grip. */
    const probe = {
      x: box.minX + (box.maxX - box.minX) * 0.15,
      y: box.minY + (box.maxY - box.minY) * 0.1,
    };
    const grip = handleAtPoint(probe);
    const hit = require(locate("hit-testing.js")).objectAtPoint(probe);

    const start = { x: 0, y: 0 };
    const before = JSON.stringify(object.geometry);

    let begun = false;
    let error = null;

    try {
      begun = drag.beginManipulationDrag(event(probe));
      if (begun) {
        drag.updateManipulationDrag(
          event({ x: probe.x + 20, y: probe.y + 10 }),
        );
        drag.finishManipulationDrag(
          event({ x: probe.x + 20, y: probe.y + 10 }),
        );
      }
    } catch (caught) {
      error = String((caught && caught.stack) || caught);
    }

    const live = state.objects.find((o) => o.id === id);

    report[id] = {
      box,
      handles,
      owner: owner?.object?.id || null,
      probe,
      grip: grip?.handle?.kind || null,
      hit: hit?.id || null,
      begun,
      error,
      changed: before !== JSON.stringify(live.geometry),
      geometryBefore: JSON.parse(before),
      geometryAfter: live.geometry,
      dragState: editorStateDrag(),
    };
  }

  function editorStateDrag() {
    const editor = require(locate("editor-state.js")).editorState;
    return (
      editor.manipulationDrag && {
        kind: editor.manipulationDrag.kind,
        pending: editor.manipulationDrag.pending,
        moved: editor.manipulationDrag.moved,
      }
    );
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
