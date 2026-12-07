/*
 * Render the canvas with every support: two free supports placed by the factory
 * (unturned default) and two attached to a beam, with the size grips shown.
 */
const fs = require("fs");
const path = require("path");
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const { editableHandlesFor } = require(locate("handles.js"));
  const renderer = require(locate("renderer.js")).default;

  state.objects = [];
  state.camera.zoom = 1;
  state.camera.panX = 0;
  state.camera.panY = 0;
  state.selection.selectedObjectIds = [];

  const F = ds.geometryFactories;
  const clean = (object) => {
    object.style = { ...object.style, stroke: "#000000" };
    return object;
  };

  const beam = clean(F.beam({ x: 0, y: 60 }, { x: 240, y: 60 }));
  beam.id = "b1";
  ds.addObject(state, beam);

  const frame = frames.frameOf(beam);

  const attach = (kind, station, fixed) => {
    const support = clean(
      F[kind](
        { x: station, y: 60 },
        { engineering: { discipline: "statics", staticsType: kind } },
      ),
    );
    support.id = `${kind}-${station}`;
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
        fixed: Boolean(fixed),
      },
    );
    support.geometry.position = placement.render;
    ds.addObject(state, support);
    return support;
  };

  attach("pin-support", 40);
  attach("roller-support", 110);
  attach("smooth-support", 180);

  /* Two FREE supports: one just the factory's own output, one turned. */
  const freePin = clean(
    F["pin-support"](
      { x: 60, y: -40 },
      { engineering: { discipline: "statics", staticsType: "pin-support" } },
    ),
  );
  freePin.id = "free-pin";
  ds.addObject(state, freePin);

  const freeRoller = clean(
    F["roller-support"](
      { x: 150, y: -40 },
      { engineering: { discipline: "statics", staticsType: "roller-support" } },
    ),
  );
  freeRoller.id = "free-roller";
  ds.addObject(state, freeRoller);

  /* Everything selected, so every size grip is drawn. */
  state.selection.selectedObjectIds = state.objects.map((object) => object.id);

  const grips = state.objects
    .filter((object) => object.type.endsWith("-support"))
    .map((object) => ({
      id: object.id,
      at: editableHandlesFor(object).map((handle) => ({
        kind: handle.kind,
        x: Number(handle.point.x.toFixed(2)),
        y: Number(handle.point.y.toFixed(2)),
      })),
      position: object.geometry.position,
      contactInset: object.geometry.contactInset,
      supportOut: object.geometry.supportOut,
    }));

  const svg = globalThis.document.createElementNS(
    "http://www.w3.org/2000/svg",
    "svg",
  );
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", "1600");
  svg.setAttribute("height", "440");
  svg.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 800,
    height: 220,
    right: 800,
    bottom: 220,
  });

  /* The canvas is 800x220 CSS px; the camera puts world (x,y) at
   * (400 + (x - panX) * s, 110 - (y - panY) * s) with s = 3.78 * zoom. */
  state.camera.zoom = 1.8 / 3.78;
  state.camera.panX = 120;
  state.camera.panY = 10;

  renderer.renderDrawing(state, svg);

  const inner = svg.innerHTML;
  svg.setAttribute("viewBox", "0 0 800 220");
  svg.innerHTML = inner;

  fs.writeFileSync(
    path.join(__dirname, "supports-canvas.svg"),
    svg.outerHTML.replace(/var\([^)]+\)/g, "#222222"),
  );

  console.log(JSON.stringify({ grips }, null, 2));
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
