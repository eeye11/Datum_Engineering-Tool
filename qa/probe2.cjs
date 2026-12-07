/* What does the pointer resolver return, for a schematic press? */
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
  const vessel = require(locate("model/fluids/reservoir-tank.js")).default;
  const tool = require(locate("fluids-schematic-tool.js"));
  const pointerApi = require(locate("interaction/pointer.js"));
  const schematic = require(locate("interaction/schematic-tools.js"));

  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera.zoom = 1;
  state.camera.panX = 0;
  state.camera.panY = 0;

  state.grid = { visible: true, spacing: 7.5, snapToGrid: true };
  state.snap = { enabled: true, spacing: 1 };
  state.objectSnap = { enabled: true };

  const pointer = (point) =>
    Object.assign(
      new globalThis.MouseEvent("pointerdown", {
        clientX: CANVAS.width / 2 + point.x * 3.6,
        clientY: CANVAS.height / 2 - point.y * 3.6,
        bubbles: true,
        button: 0,
      }),
      { pointerId: 1, pointerType: "mouse" },
    );

  tool.beginVesselToolSession();

  console.log("activeTool:", state.activeTool);
  console.log("isSchematicTool:", schematic.isSchematicTool(state.activeTool));

  const grid = pointerApi.resolvePointerEvent(pointer({ x: 1.2, y: 0.9 }));

  console.log("GRID:", JSON.stringify(grid.effectiveConstructionPoint));

  state.grid = { visible: true, spacing: 7.5, snapToGrid: false };

  const reference = vessel.createVessel({
    position: { x: 40, y: -30 },
    width: 20,
    height: 20,
    vesselStyle: "open",
  });

  ds.addObject(state, reference);

  const corner = vessel.vesselRect(reference).corners[2];
  const object = pointerApi.resolvePointerEvent(
    pointer({ x: corner.x + 3, y: corner.y + 3 }),
  );

  console.log("corner:", JSON.stringify(corner));
  console.log("OBJECT:", JSON.stringify(object.effectiveConstructionPoint));

  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
