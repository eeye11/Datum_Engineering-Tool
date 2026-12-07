/* Move an attached support ACROSS a tilted body: it must stay ON the member. */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const page = { state: require(locate("editor-state.js")).drawingState };
  const state = page.state;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const drag = require(locate("drag.js"));
  const st = require(locate("selection-transform.js"));
  const hitTest = require(locate("hit-testing.js"));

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

  const beam = ds.geometryFactories.beam({ x: 0, y: 0 }, { x: 200, y: 100 });
  beam.id = "b1";
  state.objects.push(beam);
  const frame = frames.frameOf(beam);
  const station = { x: 40, y: 20 };

  let fail = 0;
  const check = (name, ok, detail) => {
    if (!ok) fail++;
    console.log(
      `${ok ? "  ok  " : "  FAIL"} ${name}${ok ? "" : `\n        ${detail}`}`,
    );
  };

  for (const type of [
    "pin-support",
    "roller-support",
    "fixed-support",
    "smooth-support",
  ]) {
    const support = ds.geometryFactories[type](station);
    support.id = type;
    support.parentId = "b1";
    support.geometry.attachment = frames.attachmentFor(frame, station);
    support.geometry.position = frames.supportPlacement(beam, station, false, {
      fixed: type === "fixed-support",
    }).render;
    state.objects.push(support);

    ds.selectObject(state, type);

    const box = st.selectionBounds([support], [type], state);
    const probe = {
      x: box.minX + (box.maxX - box.minX) * 0.5,
      y: box.minY + (box.maxY - box.minY) * 0.2,
    };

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

    const target = { x: 150, y: 75 };
    const begun = drag.beginManipulationDrag(event(probe));
    if (begun) {
      drag.updateManipulationDrag(event(target));
      drag.finishManipulationDrag(event(target));
    }

    const live = state.objects.find((o) => o.id === type);
    const f = frames.supportFrameFor(live, state.objects);
    const onMember = frames.positionOn(frame, f.contact);

    check(`${type}: drag began`, begun, "did not begin");
    check(
      `${type}: contact stays on the member`,
      Math.abs(onMember - frames.positionOn(frame, f.contact)) < 1e-6 &&
        f.contact.y -
          frame.start.y -
          (f.contact.x - frame.start.x) * (100 / 200) <
          1.5,
      `contact ${JSON.stringify(f.contact)} is off the line`,
    );
    check(
      `${type}: moved toward the pointer`,
      frames.positionOn(frame, f.contact) >
        frames.positionOn(frame, station) + 1,
      `station ${frames.positionOn(frame, f.contact)} vs ${frames.positionOn(frame, station)}`,
    );

    state.objects = state.objects.filter((o) => o.id !== type);
  }

  console.log(fail ? `\n${fail} FAILED\n` : "\nall ok\n");
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
