/* Renders a closed Tank with two connected pipes, so the join can be looked at. */
const fs = require("fs");
const path = require("path");
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

const CANVAS = {
  left: 0,
  top: 0,
  width: 800,
  height: 600,
  right: 800,
  bottom: 600,
};

(async () => {
  bootApp();
  await whenReady();

  const dom = require(locate("interaction/dom.js"));

  dom.drawingCanvas.getBoundingClientRect = () => CANVAS;
  Object.defineProperty(dom.drawingCanvas, "clientWidth", {
    value: 800,
    configurable: true,
  });
  Object.defineProperty(dom.drawingCanvas, "clientHeight", {
    value: 600,
    configurable: true,
  });

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const vesselModel = require(locate("model/fluids/reservoir-tank.js")).default;
  const pipe = require(locate("model/fluids/pipe-duct.js")).default;
  const pipeTool = require(locate("pipe-duct-tool.js"));
  const renderer = require(locate("renderer.js")).default;

  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera.zoom = 2.2;
  state.camera.panX = 0;
  state.camera.panY = 0;

  const tank = vesselModel.createVessel({
    position: { x: -30, y: -20 },
    width: 60,
    height: 50,
    vesselStyle: "closed",
    style: { stroke: "#000000", lineWidth: 0.8 },
  });

  ds.addObject(state, tank);

  const side = pipe.createPipeDuct({ x: 70, y: 5 }, { x: 30, y: 5 });
  ds.addObject(state, side);
  pipeTool.reconcileFluidConnections(side, state.objects);

  const base = pipe.createPipeDuct({ x: -10, y: -40 }, { x: -10, y: -20 });
  ds.addObject(state, base);
  pipeTool.reconcileFluidConnections(base, state.objects);

  state.selection.selectedObjectIds = [];

  const svg = globalThis.document.createElementNS(
    "http://www.w3.org/2000/svg",
    "svg",
  );

  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("viewBox", "-700 -300 1400 600");
  svg.setAttribute("width", "1400");
  svg.setAttribute("height", "600");

  renderer.renderDrawing(state, svg);

  fs.writeFileSync(
    path.join(__dirname, "tank.svg"),
    svg.outerHTML.replace(/var\(--[^)]+\)/g, "#222222"),
  );

  console.log("written");
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
