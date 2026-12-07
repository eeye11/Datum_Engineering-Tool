/* Render the canvas layer (live model) with every Statics support, and write an SVG to look at. */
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
  const statics = require(locate("source-writers/statics.js"));
  const renderer = require(locate("renderer.js")).default;

  state.objects = [];
  state.camera.zoom = 1;
  state.camera.panX = 0;
  state.camera.panY = 0;

  const F = ds.geometryFactories;
  const beam = F.beam({ x: 0, y: 60 }, { x: 240, y: 60 });
  beam.id = "b1";
  beam.style = { ...beam.style, stroke: "#000000" };

  const half = 0; // beam centered on centreline for clarity
  const frame = frames.frameOf(beam);

  const add = (kind, station, fixed) => {
    const support = F[kind](
      { x: station, y: 60 },
      { engineering: { discipline: "statics", staticsType: kind } },
    );
    support.id = `${kind}-${station}`;
    support.parentId = "b1";
    support.style = { ...support.style, stroke: "#000000" };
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
    if (fixed) support.geometry.orientation = placement.orientation;
    state.objects.push(support);
    return support;
  };

  ds.addObject(state, beam);
  add("fixed-support", 0, true);
  add("pin-support", 50);
  add("roller-support", 100);
  add("smooth-support", 150);
  add("fixed-support", 240, true);

  state.selection.selectedObjectIds = [];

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

  state.camera.panX = -1800;
  state.camera.panY = 0;

  renderer.renderDrawing(state, svg);

  const inner = svg.innerHTML;
  svg.setAttribute("viewBox", "0 0 800 220");
  svg.innerHTML = inner;

  fs.writeFileSync(
    path.join(__dirname, "supports-canvas.svg"),
    svg.outerHTML.replace(/var\(--[^)]+\)/g, "#222222"),
  );

  const tikz =
    `\\begin{tikzpicture}[x=1mm,y=1mm]\n` +
    state.objects
      .map((o) => statics.serializeStaticsObject(o, { state }))
      .join("\n") +
    "\n\\end{tikzpicture}";

  fs.writeFileSync(path.join(__dirname, "supports-source.tex"), tikz);

  console.log(JSON.stringify({ objects: state.objects.length }, null, 2));
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
