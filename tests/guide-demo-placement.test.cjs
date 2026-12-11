/*
 * ============================================================
 * THE GUIDE CURSOR KNOWS WHAT IS ALREADY DRAWN
 * ============================================================
 *
 * A demonstration is a worked example of the NEXT click. It used to be drawn
 * around the view's centre every time, so once the earlier steps of a tutorial
 * had put objects there, the cursor appeared to point at the wrong place - it
 * sat on top of work already done. That is what these checks guard: the demo
 * is placed clear of what is on the sheet, and a step mid-construction still
 * continues from the tool's own pending point.
 */

const { bootApp, whenReady } = require("./helpers/boot-app.cjs");

bootApp();

const results = [];

function check(label, ok, detail = "") {
  results.push(ok);
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`,
  );
}

(async () => {
  await whenReady();

  const modelModule = await import("../src/shared/model/drawing-state.js");
  const model = modelModule.enggDrawingState || modelModule.default;
  const { drawingState } =
    await import("../src/features/workspace/editor-state.js");
  const guide = await import("../src/shared/guide/guide-tutorial.js");

  const view = {
    centre: { x: 0, y: 0 },
    units: { width: 200, height: 140 },
    spacing: 10,
  };

  const camera = {
    panX: 0,
    panY: 0,
    perUnit: 3.78,
    zoom: 1,
    grid: { spacing: 10 },
  };

  const place = (x1, y1, x2, y2) => {
    drawingState.objects = [];

    model.addObject(
      drawingState,
      model.geometryFactories.line(
        { x: x1, y: y1 },
        { x: x2, y: y2 },
        { style: { ...drawingState.styleDefaults } },
      ),
    );

    drawingState.interaction = {};
  };

  /* ================================================== an empty sheet */

  console.log("\nOn an empty sheet the demo sits at the view centre");
  console.log("---------------------------------------------------");

  drawingState.objects = [];
  drawingState.interaction = {};

  const empty = await guide.demoCentre(
    { action: { kind: "create" } },
    view,
    camera,
  );

  check(
    "an empty sheet keeps the centre",
    empty.x === 0 && empty.y === 0,
    JSON.stringify(empty),
  );

  /* ================================================== work already drawn */

  console.log("\nWith work on the sheet the demo moves clear of it");
  console.log("--------------------------------------------------");

  place(-30, 0, 30, 0);

  const beside = await guide.demoCentre(
    { action: { kind: "create" } },
    view,
    camera,
  );

  const onTheLine = Math.abs(beside.x) < 30 && Math.abs(beside.y) < 8;

  check(
    "the demo does not land on the line already drawn",
    !onTheLine,
    JSON.stringify(beside),
  );

  check(
    "and it stays near the view, not off the sheet",
    Math.abs(beside.x) <= view.units.width &&
      Math.abs(beside.y) <= view.units.height,
    JSON.stringify(beside),
  );

  /* A different object in a different place moves the demo elsewhere. */
  place(-140, 60, -100, 60);

  const farObject = await guide.demoCentre(
    { action: { kind: "create" } },
    view,
    camera,
  );

  check(
    "a clear centre is used again when the drawn object is elsewhere",
    farObject.x === 0 && farObject.y === 0,
    JSON.stringify(farObject),
  );

  /* ================================================== mid-construction */

  console.log("\nA step mid-construction continues from the pending point");
  console.log("---------------------------------------------------------");

  drawingState.objects = [];
  drawingState.interaction = { points: [{ x: 12, y: -40 }] };

  const continuation = await guide.demoCentre(
    { action: { kind: "create" } },
    view,
    camera,
  );

  check(
    "the demo anchors on the tool's own pending point",
    continuation.x === 12 && continuation.y === -40,
    JSON.stringify(continuation),
  );

  const failed = results.filter((ok) => !ok).length;

  console.log(`\n${results.length - failed} passed, ${failed} failed`);

  process.exit(failed ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
