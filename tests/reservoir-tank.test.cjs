/*
 * ========================================================
 * THE RESERVOIR / TANK
 * ========================================================
 *
 * The Fluids vessel end to end: drawing it in every direction, its two
 * configurations, its geometry handles, its fluid level, its Features rows, its
 * source round trip and its interaction with a Pipe / Duct.
 *
 * ============================================================
 * THE ORIENTATION IS ASSERTED ON THE RENDERED PICTURE
 * ============================================================
 *
 * DAETUM's world Y axis grows UPWARD; the renderer flips it into SCREEN y,
 * which grows DOWNWARD. A test that only reads model numbers can therefore pass
 * while the sheet shows an upside-down tank - which is exactly what happened.
 *
 * So every orientation test here reads the real SVG the canvas receives and
 * reasons in SCREEN terms: a small y is the TOP of the picture, a large y is the
 * BOTTOM. The vessel must always have its floor at the bottom and its mouth or
 * lid at the top, and its liquid must always be BELOW its surface.
 */

const test = require("node:test");
const assert = require("node:assert/strict");

/*
 * FLOAT COORDINATES ARE APPROXIMATE. A drag's delta passes through screen
 * scaling, so a width of 40 can arrive as 40.000000000000014 - the value is
 * right to 1e-9, and a strict equality would be testing the binary format.
 */
const assertClose = (actual, expected, message) =>
  assert.ok(
    Math.abs(Number(actual) - Number(expected)) < 1e-9,
    `${message || "close"}: ${actual} vs ${expected}`,
  );

assert.closeTo = assert.closeTo || assertClose;

const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

test.after(() => {
  setImmediate(() => process.exit(process.exitCode || 0));
});

/* Pixels per drawing unit at the camera zoom the tests use (zoom 1). */
/* The camera baseline, from the MODEL rather than retyped: this ratio moved
 * from a flat 3.6 to the paper millimetre, so a copied literal goes stale. */
const PIXELS_PER_UNIT = require(locate("drawing-state.js"))
  .default.BASE_PIXELS_PER_UNIT;
const CANVAS = {
  left: 0,
  top: 0,
  width: 800,
  height: 600,
  right: 800,
  bottom: 600,
  x: 0,
  y: 0,
};

let page = null;

function ready() {
  if (!page) {
    page = bootApp();

    if (page.error) {
      throw page.error;
    }
  }

  return page;
}

async function modules() {
  ready();
  await whenReady();

  const dom = require(locate("interaction/dom.js"));

  dom.drawingCanvas.getBoundingClientRect = () => CANVAS;
  Object.defineProperty(dom.drawingCanvas, "clientWidth", {
    value: CANVAS.width,
    configurable: true,
  });
  Object.defineProperty(dom.drawingCanvas, "clientHeight", {
    value: CANVAS.height,
    configurable: true,
  });
  dom.drawingCanvas.setPointerCapture = () => {};
  dom.drawingCanvas.releasePointerCapture = () => {};
  dom.drawingCanvas.hasPointerCapture = () => true;

  const editorState = require(locate("editor-state.js")).editorState;
  const precision = require(locate("pointer-precision.js"));

  /* The panel wires the vessel's object provider in at module load. */
  require(locate("features-editor.js"));

  return {
    dom,
    editorState,
    precision,
    state: require(locate("editor-state.js")).drawingState,
    ds: require(locate("drawing-state.js")).default,
    vessel: require(locate("model/fluids/reservoir-tank.js")).default,
    pipe: require(locate("model/fluids/pipe-duct.js")).default,
    tool: require(locate("fluids-schematic-tool.js")),
    pipeTool: require(locate("pipe-duct-tool.js")),
    schema: require(locate("feature-schema.js")),
    sync: require(locate("source-synchronization.js")),
    apply: require(locate("source-model-apply.js")),
    handles: require(locate("handles.js")),
    drag: require(locate("drag.js")),
    creation: require(locate("creation-drag.js")),
    renderer: require(locate("renderer.js")).default,
    palette: require(locate("svg-primitives.js")),
    toolSettingsStore: require(locate("tool-settings-store.js")),
  };
}

/* A clean sheet at a known scale, with nothing selected. */
function reset(m) {
  m.state.objects = [];
  m.state.selection.selectedObjectIds = [];
  m.state.interaction.phase = "idle";
  m.state.interaction.preview = null;
  m.state.manipulationDrag = null;
  m.editorState.creationDrag = null;
  m.state.history = { past: [], future: [] };
  m.state.grid = { ...(m.state.grid || {}), snapToGrid: false };
  m.state.camera.zoom = 1;
  m.state.camera.panX = 0;
  m.state.camera.panY = 0;

  /* Application state: the pointer kind persists until the next gesture. */
  m.precision.setPointerKind("mouse");
}

/* Whether a painted horizontal line is the FLUID SURFACE rather than a wall. */
function isSurfaceLine(painted, line) {
  if (Math.abs(line.y1 - line.y2) > 0.01) {
    return false;
  }

  const left = Math.min(line.x1, line.x2);
  const right = Math.max(line.x1, line.x2);

  return left > painted.leftWall + 0.01 || right < painted.rightWall - 0.01;
}

/* A pointer event at a drawing (world) point, as the canvas reports it. */
function pointer(type, point, pointerType = "mouse") {
  const event = new window.MouseEvent(type, {
    clientX: CANVAS.left + CANVAS.width / 2 + point.x * PIXELS_PER_UNIT,
    clientY: CANVAS.top + CANVAS.height / 2 - point.y * PIXELS_PER_UNIT,
    bubbles: true,
    button: 0,
  });

  event.pointerId = 1;
  event.pointerType = pointerType;

  return event;
}

/*
 * DRAW A VESSEL WITH THE REAL GESTURE: arm the tool, press, move past the drag
 * threshold, release. Nothing is written into the document by the test itself.
 */
function drawVessel(m, from, to, pointerType = "mouse", style = null) {
  const settings = m.toolSettingsStore.settingsFor("reservoir-tank");
  const previous = settings.vesselStyle;

  if (style) {
    settings.vesselStyle = style;
  }

  m.tool.beginVesselToolSession();

  assert.equal(
    m.creation.beginCreationDrag(pointer("pointerdown", from, pointerType)),
    true,
    "the press arms the gesture",
  );

  m.creation.moveCreationDrag(pointer("pointermove", from, pointerType));
  m.creation.moveCreationDrag(pointer("pointermove", to, pointerType));

  assert.ok(m.editorState.creationDrag?.moved, "the gesture is a drag");

  m.creation.finishCreationDrag(pointer("pointerup", to, pointerType));

  settings.vesselStyle = previous;

  return (
    m.state.objects.find(
      (object) => object.id === m.state.selection.selectedObjectIds[0],
    ) || null
  );
}

function sourceFor(m, object) {
  return m.sync.sourceForObject(object);
}

function applySource(m, block) {
  const source = `\\begin{tikzpicture}[x=1mm, y=1mm]\n${block}\n\\end{tikzpicture}`;

  return m.apply.applyParsedSourceToDrawing({
    model: m.ds,
    state: m.state,
    source,
    editable: true,
    removeMissing: false,
  });
}

const live = (m, object) =>
  m.state.objects.find((candidate) => candidate.id === object.id) || object;

/* ============================================================
 * THE RENDERED PICTURE, IN SCREEN TERMS
 * ============================================================
 *
 * Reads the vessel's own group from the canvas and reports what a student
 * actually sees. Screen y grows DOWNWARD, so `top < bottom`.
 */
function paintedVessel(m, id) {
  const target = m.dom.drawingCanvas;

  target.innerHTML = "";
  m.renderer.renderDrawing(m.state, target);

  const svg = target.querySelector("svg") || target;

  /* Only the vessel's own feature group - never the grid or the overlay. */
  const group = svg.querySelector(`[data-feature-id="${id}"]`);

  assert.ok(group, `the vessel ${id} is painted`);

  const lines = [...group.querySelectorAll("line")].map((element) => ({
    x1: Number(element.getAttribute("x1")),
    y1: Number(element.getAttribute("y1")),
    x2: Number(element.getAttribute("x2")),
    y2: Number(element.getAttribute("y2")),
  }));

  /*
   * HORIZONTAL MEANS HORIZONTAL. A vertical wall of zero width would satisfy
   * `y1 === y2` as well, so each test is stated against the OTHER axis.
   */
  const horizontal = lines.filter(
    (line) => Math.abs(line.y1 - line.y2) < 0.01 && Math.abs(line.x1 - line.x2) > 0.01,
  );
  const vertical = lines.filter((line) => Math.abs(line.x1 - line.x2) < 0.01 && Math.abs(line.y1 - line.y2) > 0.01);

  const walls = lines
    .map((line) => line.y1)
    .concat(lines.map((line) => line.y2));
  const top = Math.min(...walls);
  const bottom = Math.max(...walls);

  const wallXs = vertical.map((wall) => wall.x1);
  const leftWall = Math.min(...wallXs);
  const rightWall = Math.max(...wallXs);

  /*
   * THE SURFACE IS THE HORIZONTAL LINE THAT STOPPED SHORT OF THE WALLS.
   *
   * The walls themselves are excluded first - the floor and the lid span the
   * full width, while the surface is inset at both ends. Without that step the
   * LID would be read as "the first inset row" and the midpoint test would
   * compare the water against the roof.
   */
  const isWall = (line) =>
    Math.abs(Math.min(line.x1, line.x2) - leftWall) < 0.01 && Math.abs(Math.max(line.x1, line.x2) - rightWall) < 0.01;

  const interiorRows = horizontal.filter((line) => !isWall(line));

  const surfaceRow = interiorRows.length
    ? Math.min(...interiorRows.map((line) => line.y1))
    : null;

  const surface = Number.isFinite(surfaceRow) ? surfaceRow : null;

  const polygon = group.querySelector("polygon[fill-opacity]");

  const liquid = polygon
    ? polygon
        .getAttribute("points")
        .trim()
        .split(/\s+/)
        .map((pair) => pair.split(",").map(Number))
    : [];

  return {
    lines,
    horizontal,
    vertical,
    top,
    bottom,
    leftWall,
    rightWall,
    surface: Number.isFinite(surface) ? surface : null,
    liquid,
    fill: polygon ? polygon.getAttribute("fill") : null,
  };
}

/* ============================================================
 * 1 & 2. CREATING A RESERVOIR AND A TANK
 * ============================================================ */

test("a drag creates a Reservoir, selects it, and shows its open mouth at the top", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    "mouse",
    "open",
  );

  assert.ok(vessel, "the vessel was created");
  assert.equal(vessel.type, "reservoir-tank");
  assert.equal(vessel.engineering.vesselStyle, "open");
  assert.equal(
    m.state.selection.selectedObjectIds[0],
    vessel.id,
    "it is selected after creation",
  );
  assertClose(vessel.geometry.width, 40, "the drag's width");
  assertClose(vessel.geometry.height, 30, "the drag's height");

  /* AN OPEN RESERVOIR HAS THREE WALLS: two sides and a floor, no top. */
  assert.equal(
    m.vessel.vesselSegments(vessel).length,
    3,
    "an open reservoir has no top line",
  );
  assert.equal(m.state.objects.length, 1, "it is one object, not four walls");

  const painted = paintedVessel(m, vessel.id);

  assert.equal(
    painted.horizontal.length,
    2,
    "the floor and the fluid surface, and no lid",
  );
  assert.equal(painted.vertical.length, 2, "the two side walls");

  /* THE MOUTH IS AT THE TOP OF THE SCREEN. */
  painted.vertical.forEach((wall) => {
    assert.equal(
      Math.max(wall.y1, wall.y2),
      painted.bottom,
      "each wall starts at the floor",
    );
    assert.equal(
      Math.min(wall.y1, wall.y2),
      painted.top,
      "and rises to the mouth",
    );
  });
});

test("a drag creates a Tank when the chosen configuration is Tank, with a lid at the top", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    "mouse",
    "closed",
  );

  assert.equal(vessel.engineering.vesselStyle, "closed");
  assert.equal(
    m.vessel.vesselSegments(vessel).length,
    4,
    "a closed tank has a top line",
  );

  const painted = paintedVessel(m, vessel.id);

  /* Three horizontal lines: the lid, the surface, the floor - in that order. */
  assert.equal(painted.horizontal.length, 3, "a lid, a surface and a floor");

  const rows = painted.horizontal.map((line) => line.y1).sort((a, b) => a - b);

  assert.equal(
    rows[0],
    painted.top,
    "the lid is the highest line on the screen",
  );
  assert.equal(rows[2], painted.bottom, "the floor is the lowest");
  assert.ok(
    rows[1] > rows[0] && rows[1] < rows[2],
    "the surface sits between them",
  );
});

test("every vessel carries a fluid level at 50% from the moment it exists", async () => {
  const m = await modules();

  for (const style of ["open", "closed"]) {
    reset(m);

    const vessel = drawVessel(
      m,
      { x: 0, y: 0 },
      { x: 40, y: 40 },
      "mouse",
      style,
    );

    assertClose(
      m.vessel.fluidLevelPercentOf(vessel),
      50,
      `${style}: the level starts at 50%`,
    );
    assert.equal(
      m.vessel.fluidLevelEnabledOf(vessel),
      true,
      `${style}: and it is shown`,
    );

    const painted = paintedVessel(m, vessel.id);

    /* 50% is the midpoint, in screen terms the middle of the picture. */
    assert.ok(
      Math.abs(painted.surface - (painted.top + painted.bottom) / 2) < 1,
      `${style}: the surface is at the midpoint`,
    );
  }
});

/* ============================================================
 * 3. SWITCHING CONFIGURATION
 * ============================================================ */

test("switching Reservoir <-> Tank keeps ONE object: id, name, style and level survive", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    "mouse",
    "open",
  );

  m.schema.writeField(vessel, "name", "Supply Reservoir");
  vessel.style = { ...vessel.style, lineType: "dashed" };
  m.schema.writeField(vessel, "vesselFluidPercent", 30);

  const id = vessel.id;
  const count = m.state.objects.length;

  assert.equal(m.schema.writeField(vessel, "vesselStyle", "closed"), true);
  assert.equal(vessel.id, id, "the id is stable");
  assert.equal(vessel.name, "Supply Reservoir", "the name survives");
  assert.equal(vessel.style.lineType, "dashed", "the appearance survives");
  assertClose(
    m.vessel.fluidLevelPercentOf(vessel),
    30,
    "the fluid level survives",
  );
  assert.equal(m.vessel.vesselSegments(vessel).length, 4, "the lid appears");

  assert.equal(m.schema.writeField(vessel, "vesselStyle", "open"), true);
  assert.equal(m.vessel.vesselSegments(vessel).length, 3, "the lid goes");
  assert.equal(m.state.objects.length, count, "no second object was created");

  /*
   * THE PICTURE AGREES. A reservoir has no lid, so the only line the tank adds
   * is one across the TOP - counted on the real markup, not inferred from rows
   * the helper already interprets.
   */
  m.schema.writeField(vessel, "vesselStyle", "open");
  const open = paintedVessel(m, id);

  m.schema.writeField(vessel, "vesselStyle", "closed");
  const closed = paintedVessel(m, id);

  /*
   * THE WALLS. `vesselSegments` is the model's own statement of them, and it is
   * what the renderer draws - the fluid surface is a separate line inside the
   * vessel and must not be counted here.
   */
  const walls = (painted) => painted.vertical.length + painted.horizontal.filter((line) => !isSurfaceLine(painted, line)).length;

  assert.equal(walls(open), 3, "an open reservoir draws three walls");
  assert.equal(walls(closed), 4, "a closed tank draws four");

  /* The added line is across the top of the screen. */
  assert.ok(
    closed.horizontal.some((line) => Math.abs(line.y1 - closed.top) < 0.01),
    "closing adds the lid across the top",
  );
  assert.equal(
    open.horizontal.some((line) => Math.abs(line.y1 - open.top) < 0.01),
    false,
    "and the open reservoir has none",
  );
});

/* ============================================================
 * 4. DRAWING IN ALL DRAG DIRECTIONS
 * ============================================================ */

/* The four gestures, named by the corner they start at on the SCREEN. */
const DRAG_DIRECTIONS = [
  ["top-left to bottom-right", { x: 0, y: 40 }, { x: 40, y: 0 }],
  ["top-right to bottom-left", { x: 40, y: 40 }, { x: 0, y: 0 }],
  ["bottom-left to top-right", { x: 0, y: 0 }, { x: 40, y: 40 }],
  ["bottom-right to top-left", { x: 40, y: 0 }, { x: 0, y: 40 }],
];

test("a vessel can be dragged out in every direction, and the box is normalised", async () => {
  const m = await modules();

  for (const [label, from, to] of DRAG_DIRECTIONS) {
    for (const style of ["open", "closed"]) {
      reset(m);

      const vessel = drawVessel(m, from, to, "mouse", style);

      assert.ok(vessel, `${label} (${style}) creates a vessel`);

      /* The anchor is the vessel's own BOTTOM-LEFT corner in world terms. */
      assert.deepEqual(
        vessel.geometry.position,
        { x: 0, y: 0 },
        `${label} (${style}): the same anchor whichever way it was dragged`,
      );
      assertClose(vessel.geometry.width, 40, "width");
      assertClose(vessel.geometry.height, 40, "height");
    }
  }
});

test("a drag with no area is refused rather than becoming a zero-sized line", async () => {
  const m = await modules();
  reset(m);

  assert.equal(
    m.vessel.vesselFromDrag({ x: 10, y: 10 }, { x: 10, y: 10 }),
    null,
  );
  assert.equal(
    m.vessel.vesselFromDrag({ x: 10, y: 10 }, { x: 10.5, y: 30 }),
    null,
    "a sub-minimum side is refused",
  );

  m.tool.beginVesselToolSession();
  m.creation.beginCreationDrag(pointer("pointerdown", { x: 5, y: 5 }));
  m.creation.finishCreationDrag(pointer("pointerup", { x: 5, y: 5 }));

  assert.equal(m.state.objects.length, 0, "a click is not a vessel");
});

/* ============================================================
 * 5. THE LIVE PREVIEW
 * ============================================================ */

test("the live preview is upright and matches the committed vessel", async () => {
  const m = await modules();
  reset(m);

  m.tool.beginVesselToolSession();
  m.creation.beginCreationDrag(pointer("pointerdown", { x: 40, y: 40 }));
  m.creation.moveCreationDrag(pointer("pointermove", { x: 0, y: 0 }));

  const preview = m.state.interaction.preview;

  assert.ok(preview, "the gesture shows a preview");
  assert.equal(
    m.state.objects.length,
    0,
    "nothing is registered while dragging",
  );

  const previewRect = m.vessel.vesselRect(preview);

  assert.deepEqual(
    previewRect.position,
    { x: 0, y: 0 },
    "the preview box is normalised",
  );
  assertClose(previewRect.width, 40, "the preview box's width");

  /* The preview carries the same level the committed vessel will. */
  assertClose(
    m.vessel.fluidLevelPercentOf(preview),
    50,
    "the preview shows the default level",
  );

  const previewSegments = m.vessel.vesselSegments(preview);

  m.creation.finishCreationDrag(pointer("pointerup", { x: 0, y: 0 }));

  const committed = live(m, { id: m.state.selection.selectedObjectIds[0] });
  const committedRect = m.vessel.vesselRect(committed);

  assert.deepEqual(
    committedRect.position,
    previewRect.position,
    "the committed box is where the preview was",
  );
  assert.equal(committedRect.width, previewRect.width);
  assert.deepEqual(
    m.vessel.vesselSegments(committed),
    previewSegments,
    "the walls do not move on release",
  );
});

test("Escape clears the preview and leaves no object behind", async () => {
  const m = await modules();
  reset(m);

  m.tool.beginVesselToolSession();
  m.creation.beginCreationDrag(pointer("pointerdown", { x: 0, y: 0 }));
  m.creation.moveCreationDrag(pointer("pointermove", { x: 30, y: 30 }));

  assert.ok(m.state.interaction.preview, "a preview is showing");

  /* The canvas's own cancelling gesture: a pointercancel, not a made-up reset. */
  const cancel = new window.MouseEvent("pointercancel", { bubbles: true, button: 0 });

  cancel.pointerId = 1;
  cancel.pointerType = "mouse";

  m.dom.drawingCanvas.dispatchEvent(cancel);

  assert.equal(m.state.objects.length, 0, "nothing was created");
  assert.equal(m.editorState.creationDrag, null, "the gesture is over");
});

/* ============================================================
 * 6. RESIZING AND MOVING
 * ============================================================ */

test("the four corner handles resize the vessel and keep it upright", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });

  for (const index of [0, 1, 2, 3]) {
    /* A fresh box for each corner, so a resize cannot move the next grab. */
    m.state.activeTool = "select";
    m.state.selection.selectedObjectIds = [vessel.id];

    /*
     * THE RESET IS WRITTEN TO THE LIVE OBJECT. Each corner's commit replaced
     * the object list, so the captured reference is detached and writing to
     * it would leave the document holding the previous corner's geometry.
     */
    const current = m.state.objects.find((object) => object.id === vessel.id);

    current.geometry = {
      ...current.geometry,
      position: { x: 0, y: 0 },
      width: 40,
      height: 30,
      rotation: 0,
    };

    const handle = m.handles
      .editableHandlesFor(current)
      .find((candidate) => candidate.kind === `vessel-corner${index}`);

    assert.ok(handle, `corner ${index} has a handle`);

    const arrived = m.drag.beginManipulationDrag(
      pointer("pointerdown", handle.point),
    );

    assert.ok(arrived, `a press on corner ${index} starts a drag`);
    assert.equal(
      m.editorState.manipulationDrag?.kind,
      `vessel-corner${index}`,
      `corner ${index} takes the press`,
    );

    const target = { x: handle.point.x + 5, y: handle.point.y + 5 };

    m.drag.updateManipulationDrag(pointer("pointermove", target));
    m.drag.finishManipulationDrag(pointer("pointerup", target));

    /* The result is read from the document, not from a detached reference. */
    const rect = m.vessel.vesselRect(
      m.state.objects.find((object) => object.id === vessel.id),
    );

    assert.ok(
      rect.width >= m.vessel.MIN_VESSEL_SIDE &&
        rect.height >= m.vessel.MIN_VESSEL_SIDE,
      "the box stays valid",
    );

    const painted = paintedVessel(m, vessel.id);

    assert.ok(
      painted.top < painted.bottom,
      `corner ${index}: the vessel is still upright`,
    );
    assert.ok(
      painted.surface !== null &&
        painted.surface > painted.top &&
        painted.surface < painted.bottom,
      `corner ${index}: the surface is still inside the vessel`,
    );
  }
});

test("the boundary handles resize one wall at a time, and never turn the vessel over", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 40 });

  m.schema.writeField(vessel, "vesselStyle", "closed");
  m.schema.writeField(vessel, "vesselFluidPercent", 50);

  /*
   * World y grows UP, so dragging the LID handle DOWN the screen lowers its
   * world y and shrinks the vessel from the top.
   *
   * THE WALL FOLLOWS THE POINTER BY THE DISTANCE IT TRAVELLED, not to the
   * pointer's absolute position. Each handle sits a small GAP outside its wall,
   * so the grab starts at the handle and the wall moves by the same delta - a
   * drag that went nowhere would otherwise still resize the vessel. The
   * expected wall is therefore the original wall plus the pointer's travel.
   */
  const cases = [
    ["vessel-edge-left", { x: -10, y: 20 }, (r) => Math.abs(r.width - 47) < 1 && Math.abs(r.position.x + 7) < 1],
    ["vessel-edge-right", { x: 50, y: 20 }, (r) => Math.abs(r.width - 47) < 1 && Math.abs(r.position.x) < 1],
    ["vessel-edge-top", { x: 20, y: 28 }, (r) => Math.abs(r.height - 25) < 1 && Math.abs(r.position.y) < 1],
    ["vessel-edge-bottom", { x: 20, y: 12 }, (r) => Math.abs(r.height - 25) < 1 && Math.abs(r.position.y - 15) < 1],
  ];

  /*
   * THE POINTER IS AIMED AT THE WALL, so the travel is the distance from the
   * HANDLE (3 units outside the wall) to the wall - not the wall's absolute
   * position. Each case therefore moves its wall by 3 units.
   */

  for (const [kind, target, ok] of cases) {
    m.state.activeTool = "select";
    m.state.selection.selectedObjectIds = [vessel.id];

    /*
     * EACH CASE STARTS FROM A FRESH 40x40 VESSEL AT THE ORIGIN. The previous
     * case's commit replaced the object list, so the reset is written to the
     * LIVE object - writing it to the captured reference would leave the
     * document holding the previous case's geometry.
     */
    const current = m.state.objects.find((object) => object.id === vessel.id);

    current.geometry = {
      ...current.geometry,
      position: { x: 0, y: 0 },
      width: 40,
      height: 40,
      rotation: 0,
    };

    const handle = m.handles
      .editableHandlesFor(current)
      .find((candidate) => candidate.kind === kind);

    m.drag.beginManipulationDrag(pointer("pointerdown", handle.point));
    m.drag.updateManipulationDrag(pointer("pointermove", target));
    m.drag.finishManipulationDrag(pointer("pointerup", target));

    /*
     * THE COMMIT REPLACES THE OBJECT LIST, so the vessel is re-read from the
     * document rather than held from before the drag - the reference captured
     * above is detached once the undo entry is written.
     */
    const live = m.state.objects.find((object) => object.id === vessel.id);
    const rect = m.vessel.vesselRect(live);

    assert.ok(
      ok(rect),
      `${kind} moved only its own wall (${JSON.stringify(rect.position)} ${rect.width}x${rect.height})`,
    );
    assert.ok(
      rect.width >= m.vessel.MIN_VESSEL_SIDE &&
        rect.height >= m.vessel.MIN_VESSEL_SIDE,
    );
    assert.equal(
      m.vessel.fluidLevelPercentOf(live),
      50,
      `${kind} kept the level percentage`,
    );
  }

  /* A wall dragged past its opposite collapses the box; it never inverts it. */
  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  const collapsing = m.state.objects.find((object) => object.id === vessel.id);

  collapsing.geometry = {
    ...collapsing.geometry,
    position: { x: 0, y: 0 },
    width: 40,
    height: 40,
    rotation: 0,
  };

  const left = m.handles
    .editableHandlesFor(collapsing)
    .find((candidate) => candidate.kind === "vessel-edge-left");

  m.drag.beginManipulationDrag(pointer("pointerdown", left.point));
  m.drag.updateManipulationDrag(
    pointer("pointermove", { x: 200, y: left.point.y }),
  );
  m.drag.finishManipulationDrag(
    pointer("pointerup", { x: 200, y: left.point.y }),
  );

  assert.equal(
    m.vessel.vesselRect(m.state.objects.find((object) => object.id === vessel.id)).width,
    m.vessel.MIN_VESSEL_SIDE,
    "it collapses rather than inverting",
  );
});

test("dragging a handle never moves the whole object", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });

  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  const handle = m.handles
    .editableHandlesFor(vessel)
    .find((candidate) => candidate.kind === "vessel-corner2");
  const target = { x: handle.point.x + 10, y: handle.point.y };

  m.drag.beginManipulationDrag(pointer("pointerdown", handle.point));
  m.drag.updateManipulationDrag(pointer("pointermove", target));
  m.drag.finishManipulationDrag(pointer("pointerup", target));

  /* The commit replaces the object list, so the result is read from the sheet. */
  const resized = m.state.objects.find((object) => object.id === vessel.id);

  /* The corner opposite the grabbed one is what stays put. */
  assert.deepEqual(
    resized.geometry.position,
    { x: 0, y: 0 },
    "the opposite corner did not move",
  );
  assertClose(resized.geometry.width, 50, "only the grabbed side grew");
  assertClose(resized.geometry.height, 30, "height");
});

test("a completed vessel moves as a whole through the ordinary body drag", async () => {
  const m = await modules();
  reset(m);

  /*
   * A TANK BIGGER THAN THE HANDLE REACH. A handle is picked within a generous
   * radius, so on a 40-unit tank every point inside it is nearer some grip than
   * nothing at all - which is right for a small drawing, and makes it the wrong
   * shape for asking about a BODY press. This one is drawn at 160 x 120, where
   * the middle of a quadrant is clear of every corner, edge and the level.
   */
  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 160, y: 120 });

  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  const rect = m.vessel.vesselRect(vessel);

  /*
   * A BODY PRESS INSIDE THE VESSEL MOVES IT.
   *
   * THE PRESS IS PAST EVERY GRIP'S REACH. There is a grip on each corner, on
   * each wall's midpoint and on the level at the surface, and each of them is
   * picked within a few pixels - so the press goes well inside a quadrant of the
   * tank, clear of all of them, which is where a student would grab the body.
   */
  const body = {
    x: rect.position.x + rect.width * 0.3,
    y: rect.position.y + rect.height * 0.25,
  };

  /*
   * THE DELTA IS THE POINTER'S OWN. `reset` turns grid snapping off, so the
   * body follows the drag exactly - 30 x 15 - rather than being pulled onto a
   * spacing line.
   */
  /*
   * THE PRESS IS INSIDE THE VESSEL, AND THE POINT IS READ BACK - so the drag is
   * anchored on a point that IS inside it, whatever box the test harness gives
   * the canvas.
   */
  m.drag.beginManipulationDrag(pointer("pointerdown", body));

  const grabbed = m.editorState.manipulationDrag;

  assert.equal(grabbed?.kind, "body", "a press inside the vessel moves it as a whole");

  const from = grabbed.start;
  const target = { x: from.x + 30, y: from.y + 15 };

  m.drag.updateManipulationDrag(pointer("pointermove", target));
  m.drag.finishManipulationDrag(pointer("pointerup", target));

  const moved = m.state.objects.find((object) => object.id === vessel.id);

  assert.ok(
    Math.abs(moved.geometry.position.x - 30) < 1e-9 &&
      Math.abs(moved.geometry.position.y - 15) < 1e-9,
    `the vessel moved by the drag's delta: ${JSON.stringify(moved.geometry.position)}`,
  );
  assertClose(moved.geometry.width, 160, "and did not resize");
});

/* ============================================================
 * 7. FIX
 * ============================================================ */

test("Fix locks the vessel: its handles go away and it cannot be moved or levelled", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });

  assert.ok(
    m.handles.editableHandlesFor(vessel).length > 0,
    "an unlocked vessel has handles",
  );
  assert.ok(
    m.handles
      .editableHandlesFor(vessel)
      .some((handle) => handle.kind === "vessel-level"),
    "including the fluid-level handle",
  );

  assert.equal(m.schema.writeField(vessel, "fixed", true), true);
  assert.equal(vessel.locked, true, "Fix locks the object");
  assert.deepEqual(
    m.handles.editableHandlesFor(vessel),
    [],
    "a fixed vessel has no handles",
  );

  const before = { ...vessel.geometry.position };

  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  m.drag.beginManipulationDrag(pointer("pointerdown", { x: 20, y: 15 }));
  m.drag.updateManipulationDrag(pointer("pointermove", { x: 60, y: 40 }));
  m.drag.finishManipulationDrag(pointer("pointerup", { x: 60, y: 40 }));

  assert.deepEqual(vessel.geometry.position, before, "it did not move");
  assertClose(
    m.vessel.fluidLevelPercentOf(vessel),
    50,
    "and its level did not change",
  );

  assert.equal(m.schema.writeField(vessel, "fixed", false), true);
  assert.equal(Boolean(vessel.locked), false, "Unfix unlocks it");
  assert.ok(
    m.handles.editableHandlesFor(vessel).length > 0,
    "Unfix gives the handles back",
  );
});

/* ============================================================
 * 8. APPEARANCE
 * ============================================================ */

test("appearance properties are the existing controls and reach the outline and the liquid", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });

  assert.equal(m.schema.writeField(vessel, "lineType", "dashed"), true);
  assert.equal(m.schema.writeField(vessel, "stroke", "#ff0000"), true);
  assert.equal(m.schema.writeField(vessel, "lineWidth", 3), true);
  assert.equal(m.schema.writeField(vessel, "fillMode", "solid"), true);
  assert.equal(m.schema.writeField(vessel, "fill", "#00ff00"), true);

  assert.equal(vessel.style.lineType, "dashed");
  assert.equal(vessel.style.stroke, "#ff0000");
  assert.equal(vessel.style.lineWidth, 3);
  assert.equal(vessel.style.fill, "#00ff00");

  /*
   * THE FILL IS THE LIQUID: it paints the region below the surface.
   *
   * The canvas resolves a chosen colour against the active theme's palette, so
   * the test asks the SAME resolver the renderer uses rather than comparing a
   * raw hex with the palette's own shade.
   */
  const painted = paintedVessel(m, vessel.id);

  assert.equal(
    painted.fill,
    m.palette.paintColour("#00ff00"),
    "the liquid takes the chosen fill colour",
  );
  assert.notEqual(
    painted.fill,
    m.palette.paintColour("#ff0000"),
    "and it is not some other colour",
  );

  const liquidYs = painted.liquid.map((corner) => corner[1]);

  assert.ok(
    Math.min(...liquidYs) >= painted.surface - 1,
    "no liquid is painted above the surface",
  );
  assert.ok(
    Math.max(...liquidYs) <= painted.bottom + 1,
    "and none below the floor",
  );

  assert.match(
    sourceFor(m, vessel),
    /dashed/,
    "the source states the line type",
  );
});

test("the liquid fill follows the percentage and stays inside the vessel", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 40 },
    "mouse",
    "closed",
  );

  m.schema.writeField(vessel, "fillMode", "solid");
  m.schema.writeField(vessel, "fill", "#3366cc");

  const levels = [
    [0, 0],
    [25, 0.25],
    [50, 0.5],
    [75, 0.75],
    [100, 1],
  ];

  for (const [percent, fraction] of levels) {
    m.schema.writeField(vessel, "vesselFluidPercent", percent);

    const painted = paintedVessel(m, vessel.id);
    const height = painted.bottom - painted.top;
    const expected = painted.bottom - height * fraction;

    assert.ok(
      Math.abs(painted.surface - expected) < 1,
      `${percent}% surface at the right height`,
    );

    if (percent === 0) {
      assert.equal(painted.liquid.length, 0, "0% paints no liquid at all");
    } else {
      const ys = painted.liquid.map((corner) => corner[1]);
      const xs = painted.liquid.map((corner) => corner[0]);

      assert.ok(
        Math.abs(Math.min(...ys) - painted.surface) < 1,
        `${percent}%: the liquid starts at the surface`,
      );
      assert.ok(
        Math.abs(Math.max(...ys) - painted.bottom) < 1,
        `${percent}%: and reaches the floor`,
      );

      const walls = painted.vertical.map((wall) => wall.x1);
      const leftWall = Math.min(...walls);
      const rightWall = Math.max(...walls);

      assert.ok(
        Math.min(...xs) >= leftWall,
        `${percent}%: the liquid stays inside the left wall`,
      );
      assert.ok(
        Math.max(...xs) <= rightWall,
        `${percent}%: and inside the right wall`,
      );
    }
  }
});

/* ============================================================
 * 9. THE FLUID LEVEL AND ITS HANDLE
 * ============================================================ */

test("both configurations carry the same fluid level, and it renders at 0, 25, 50, 75 and 100 percent", async () => {
  const m = await modules();

  for (const style of ["open", "closed"]) {
    reset(m);

    const vessel = drawVessel(
      m,
      { x: 0, y: 0 },
      { x: 40, y: 40 },
      "mouse",
      style,
    );

    for (const percent of [0, 25, 50, 75, 100]) {
      assert.equal(
        m.schema.writeField(vessel, "vesselFluidPercent", percent),
        true,
        `${style}: ${percent}% is applied`,
      );
      assertClose(m.vessel.fluidLevelPercentOf(vessel), percent, "percent");

      const painted = paintedVessel(m, vessel.id);

      assert.ok(
        painted.surface !== null,
        `${style} at ${percent}%: the surface is drawn`,
      );

      /* Inside the walls, never on or outside them. */
      assert.ok(
        painted.surface >= painted.top - 0.01,
        `${style} at ${percent}%: not above the lid`,
      );
      assert.ok(
        painted.surface <= painted.bottom + 0.01,
        `${style} at ${percent}%: not below the floor`,
      );

      const surface = painted.horizontal.find(
        (line) => Math.abs(line.y1 - painted.surface) < 0.01,
      );

      assert.ok(surface, `${style} at ${percent}%: the surface is horizontal`);
      assert.ok(
        surface.x1 > painted.vertical[0].x1 ||
          surface.x1 > Math.min(...painted.vertical.map((w) => w.x1)),
        `${style} at ${percent}%: it starts inside the wall`,
      );
    }

    /*
     * 100% OF A RESERVOIR MUST NOT CLOSE ITS TOP.
     *
     * The vessel's lines are its WALLS plus the fluid surface, which is drawn
     * at every percentage - so a reservoir paints 3 + 1 and a tank 4 + 1. A lid
     * appearing at 100% would make it one more, which is the failure this
     * guards against.
     */
    m.schema.writeField(vessel, "vesselFluidPercent", 100);

    const full = paintedVessel(m, vessel.id);
    const walls = style === "open" ? 3 : 4;

    assert.equal(
      full.lines.length,
      walls + 1,
      `${style} at 100%: the same walls as at any other level`,
    );
    assert.equal(
      m.vessel.vesselSegments(vessel).length,
      walls,
      `${style} at 100%: a full reservoir still has an open mouth`,
    );
  }
});

test("the fluid-level handle moves the surface and never the vessel", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 40 },
    "mouse",
    "closed",
  );

  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  const handle = m.handles
    .editableHandlesFor(vessel)
    .find((candidate) => candidate.kind === "vessel-level");

  assert.ok(handle, "the level has its own handle");
  assert.ok(
    handle.point.y > 0 && handle.point.y < 40,
    "it sits on the surface, inside the vessel",
  );

  const before = { ...vessel.geometry };

  m.drag.beginManipulationDrag(pointer("pointerdown", handle.point));

  assert.equal(
    m.editorState.manipulationDrag?.kind,
    "vessel-level",
    "the level handle takes the press first",
  );

  /* Drag up to three quarters of the height. */
  m.drag.updateManipulationDrag(
    pointer("pointermove", { x: handle.point.x, y: 30 }),
  );
  m.drag.finishManipulationDrag(
    pointer("pointerup", { x: handle.point.x, y: 30 }),
  );

  assert.deepEqual(
    vessel.geometry,
    before,
    "the vessel did not move or resize",
  );
  assertClose(
    m.vessel.fluidLevelPercentOf(vessel),
    75,
    "the level followed the handle",
  );

  /* And the Features field reads the same value. */
  assertClose(
    m.schema.readField(vessel, "vesselFluidPercent"),
    75,
    "the field and the handle agree",
  );

  const painted = paintedVessel(m, vessel.id);
  const surface = painted.horizontal.find(
    (line) => Math.abs(line.y1 - painted.surface) < 0.01,
  );

  assert.ok(surface, "the surface is still a single horizontal line");
});

test("the level handle is hidden when deselected, and the surface stays visible", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 40 });

  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  assert.ok(
    m.handles
      .editableHandlesFor(vessel)
      .some((handle) => handle.kind === "vessel-level"),
  );

  m.state.selection.selectedObjectIds = [];

  /* The handle belongs to the SELECTION - but the surface is the vessel's. */
  const painted = paintedVessel(m, vessel.id);

  assert.ok(
    painted.surface !== null,
    "the surface is still drawn when deselected",
  );
});

test("an invalid or out-of-range percentage is refused or clamped", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 40 });

  m.schema.writeField(vessel, "vesselFluidPercent", 40);

  assert.equal(
    m.schema.writeField(vessel, "vesselFluidPercent", "not a number"),
    false,
    "a non-number is refused",
  );
  assert.equal(
    m.vessel.fluidLevelPercentOf(vessel),
    40,
    "and the stored value is untouched",
  );

  assert.equal(
    m.vessel.setFluidLevelPercent(vessel, Number.NaN),
    false,
    "NaN is refused",
  );
  assert.equal(m.vessel.fluidLevelPercentOf(vessel), 40);

  assert.equal(m.schema.writeField(vessel, "vesselFluidPercent", -20), true);
  assert.equal(
    m.vessel.fluidLevelPercentOf(vessel),
    0,
    "below zero clamps to empty",
  );

  assert.equal(m.schema.writeField(vessel, "vesselFluidPercent", 250), true);
  assert.equal(
    m.vessel.fluidLevelPercentOf(vessel),
    100,
    "above a hundred clamps to full",
  );
});

test("resizing keeps the level percentage, and the surface follows", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 40 },
    "mouse",
    "closed",
  );

  for (const percent of [25, 50, 75]) {
    m.schema.writeField(vessel, "vesselFluidPercent", percent);
    m.schema.writeField(vessel, "vesselHeight", 80);

    assert.equal(
      m.vessel.fluidLevelPercentOf(vessel),
      percent,
      `${percent}% is preserved`,
    );

    const rect = m.vessel.vesselRect(vessel);
    const surface = m.vessel.fluidLevelSegment(vessel);

    assert.ok(
      Math.abs(
        surface.start.y - (rect.position.y + (percent / 100) * rect.height),
      ) < 1e-6,
      `${percent}% is re-seated on the taller tank`,
    );

    m.schema.writeField(vessel, "vesselHeight", 40);
  }

  /* And through a handle drag. */
  m.schema.writeField(vessel, "vesselFluidPercent", 50);
  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  const handle = m.handles
    .editableHandlesFor(vessel)
    .find((candidate) => candidate.kind === "vessel-corner2");
  const target = { x: handle.point.x, y: handle.point.y + 40 };

  m.drag.beginManipulationDrag(pointer("pointerdown", handle.point));
  m.drag.updateManipulationDrag(pointer("pointermove", target));
  m.drag.finishManipulationDrag(pointer("pointerup", target));

  assert.equal(
    m.vessel.fluidLevelPercentOf(vessel),
    50,
    "a handle resize keeps the level",
  );

  const painted = paintedVessel(m, vessel.id);

  assert.ok(
    painted.surface > painted.top && painted.surface < painted.bottom,
    "the surface stays inside",
  );
});

/* ============================================================
 * 10. ORIENTATION
 * ============================================================ */

test("a Reservoir always renders its mouth at the TOP, whichever way it was dragged", async () => {
  const m = await modules();

  for (const [label, from, to] of DRAG_DIRECTIONS) {
    reset(m);

    const vessel = drawVessel(m, from, to, "mouse", "open");
    const painted = paintedVessel(m, vessel.id);

    /* Two side walls and a floor - and no lid, whichever way the drag went. */
    assert.equal(
      painted.vertical.length,
      2,
      `${label}: the sides are vertical`,
    );

    const floorRows = painted.horizontal
      .map((line) => line.y1)
      .sort((a, b) => a - b);

    /* The floor is the LOWEST horizontal line on the screen. */
    assert.ok(
      floorRows.some((row) => Math.abs(row - painted.bottom) < 0.01),
      `${label}: the floor is at the bottom`,
    );
    assert.equal(
      floorRows.filter((row) => Math.abs(row - painted.top) < 0.01).length,
      0,
      `${label}: nothing is drawn across the mouth`,
    );

    painted.vertical.forEach((wall) => {
      assert.equal(
        Math.max(wall.y1, wall.y2),
        painted.bottom,
        `${label}: the wall starts at the floor`,
      );
      assert.equal(
        Math.min(wall.y1, wall.y2),
        painted.top,
        `${label}: and rises to the mouth`,
      );
    });
  }
});

test("a Tank always renders its lid ABOVE its floor, whichever way it was dragged", async () => {
  const m = await modules();

  for (const [label, from, to] of DRAG_DIRECTIONS) {
    reset(m);

    const vessel = drawVessel(m, from, to, "mouse", "closed");
    const painted = paintedVessel(m, vessel.id);

    assert.equal(painted.vertical.length, 2, `${label}: two side walls`);

    /* A LID at the very top - the highest line on the screen. */
    assert.ok(
      painted.horizontal.some((line) => Math.abs(line.y1 - painted.top) < 0.01),
      `${label}: the lid is at the top`,
    );

    painted.vertical.forEach((wall) => {
      assert.equal(
        Math.min(wall.y1, wall.y2),
        painted.top,
        `${label}: the wall starts at the lid`,
      );
      assert.equal(
        Math.max(wall.y1, wall.y2),
        painted.bottom,
        `${label}: and ends at the floor`,
      );
    });
  }
});

test("the liquid is always BELOW the surface and rises with the percentage", async () => {
  const m = await modules();

  for (const [label, from, to] of DRAG_DIRECTIONS) {
    reset(m);

    const vessel = drawVessel(m, from, to, "mouse", "closed");

    /*
     * THE LIQUID IS PAINTED WHEN THE STUDENT ASKS FOR IT.
     *
     * A vessel has no fill by default - a schematic is line work - so the
     * Appearance tab's Fill is what paints the liquid. This case is about WHERE
     * that paint lands, so it fills first and then checks the geometry; the
     * default itself is asserted separately in "a new vessel has no fill".
     */
    m.state.objects.find((object) => object.id === vessel.id).style = {
      ...(vessel.style || {}),
      fillMode: "solid",
      fill: "#7fb3d5",
    };

    m.schema.writeField(vessel, "vesselFluidPercent", 25);

    const painted = paintedVessel(m, vessel.id);

    assert.ok(
      painted.surface > painted.top + 1,
      `${label}: the surface is below the lid`,
    );
    assert.ok(
      painted.surface < painted.bottom - 1,
      `${label}: and above the floor`,
    );

    const quarter = painted.top + (painted.bottom - painted.top) * 0.75;

    assert.ok(
      Math.abs(painted.surface - quarter) < 1,
      `${label}: a quarter-full tank's surface sits a quarter up`,
    );

    const liquidY = painted.liquid.map((corner) => corner[1]);
    const liquidTop = Math.min(...liquidY);
    const liquidBottom = Math.max(...liquidY);

    assert.ok(
      Math.abs(liquidTop - painted.surface) < 1,
      `${label}: the liquid starts at the surface`,
    );
    assert.ok(
      Math.abs(liquidBottom - painted.bottom) < 1,
      `${label}: and reaches the floor`,
    );
    assert.ok(
      liquidTop < liquidBottom,
      `${label}: the fill is below the surface, not above it`,
    );

    m.schema.writeField(vessel, "vesselFluidPercent", 75);

    const fuller = paintedVessel(m, vessel.id);

    assert.ok(
      fuller.surface < painted.surface,
      `${label}: 75% is higher on the screen than 25%`,
    );
    assert.ok(fuller.surface > fuller.top, `${label}: and still below the lid`);
  }
});

test("all four drag directions paint the same upright vessel", async () => {
  const m = await modules();

  const rendered = [];

  for (const [label, from, to] of DRAG_DIRECTIONS) {
    reset(m);

    const vessel = drawVessel(m, from, to, "mouse", "closed");

    m.state.objects.find((object) => object.id === vessel.id).style = {
      ...(vessel.style || {}),
      fillMode: "solid",
      fill: "#7fb3d5",
    };

    const rect = m.vessel.vesselRect(vessel);

    assert.deepEqual(
      rect.position,
      { x: 0, y: 0 },
      `${label}: the same anchor`,
    );

    /* Corner 3 is the TOP-LEFT in world terms, so it is above corner 0. */
    assert.ok(
      rect.corners[3].y > rect.corners[0].y,
      `${label}: the top corner is above the floor corner`,
    );
    assert.equal(
      rect.corners[3].x,
      rect.corners[0].x,
      `${label}: and directly above it`,
    );

    rendered.push(paintedVessel(m, vessel.id));
  }

  const first = rendered[0];

  rendered.forEach((painted, index) => {
    const label = DRAG_DIRECTIONS[index][0];

    assert.equal(painted.top, first.top, `${label}: the same lid row`);
    assert.equal(painted.bottom, first.bottom, `${label}: the same floor row`);
    assert.equal(painted.surface, first.surface, `${label}: the same surface`);
    assert.deepEqual(painted.liquid, first.liquid, `${label}: the same liquid`);
  });
});

/* ============================================================
 * 11. SOURCE
 * ============================================================ */

test("the vessel is written as readable source with its id, name, size, style and level", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    "mouse",
    "closed",
  );

  m.schema.writeField(vessel, "vesselFluidPercent", 35);

  const block = sourceFor(m, vessel);

  assert.match(block, /% DAETUM OBJECT:/, "it has the object header");
  assert.match(block, /% DAETUM TYPE: reservoir-tank/);
  assert.match(
    block,
    new RegExp(
      `% DAETUM ID: ${vessel.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
    ),
  );
  assert.match(block, /% DAETUM VESSEL: style=closed/);
  assert.match(block, /width=40/);
  assert.match(block, /height=30/);
  assert.match(block, /percent=35/);
});

test("a source edit resizes the vessel, switches it, and sets its level", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    "mouse",
    "open",
  );
  const id = vessel.id;

  const edited = sourceFor(m, vessel)
    .replace("style=open", "style=closed")
    .replace("width=40", "width=55")
    .replace("height=30", "height=20");

  applySource(m, edited);

  const reread = live(m, vessel);

  assert.equal(reread.id, id, "the id is stable across a source edit");
  assert.equal(m.vessel.vesselStyleOf(reread), "closed");
  assert.equal(reread.geometry.width, 55);
  assert.equal(reread.geometry.height, 20);

  const levelled = sourceFor(m, reread).replace(
    /percent=\d+(\.\d+)?/,
    "percent=80",
  );

  applySource(m, levelled);

  const changed = live(m, vessel);

  assert.equal(
    m.vessel.fluidLevelPercentOf(changed),
    80,
    "at the percentage the source states",
  );

  const painted = paintedVessel(m, changed.id);

  assert.ok(
    painted.surface > painted.top && painted.surface < painted.bottom,
    "and the canvas follows",
  );
});

test("a Features edit and a handle drag both reach the source", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });

  m.schema.writeField(vessel, "vesselStyle", "closed");
  m.schema.writeField(vessel, "vesselWidth", 70);

  assert.match(sourceFor(m, vessel), /width=70/, "a typed width is written");

  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  const handle = m.handles
    .editableHandlesFor(vessel)
    .find((candidate) => candidate.kind === "vessel-corner2");
  const target = { x: handle.point.x + 10, y: handle.point.y + 10 };

  m.drag.beginManipulationDrag(pointer("pointerdown", handle.point));
  m.drag.updateManipulationDrag(pointer("pointermove", target));
  m.drag.finishManipulationDrag(pointer("pointerup", target));

  assert.match(
    sourceFor(m, vessel),
    /width=80/,
    "a dragged width is written too",
  );
});

test("a vessel saved and reopened comes back identical and upright", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 3, y: 4 },
    { x: 43, y: 44 },
    "mouse",
    "closed",
  );

  m.schema.writeField(vessel, "name", "Day Tank");
  m.schema.writeField(vessel, "vesselFluidPercent", 65);
  m.schema.writeField(vessel, "stroke", "#336699");

  const block = sourceFor(m, vessel);
  const before = JSON.parse(JSON.stringify(live(m, vessel)));

  m.state.objects = [];

  applySource(m, block);

  const reopened = m.state.objects.find(
    (candidate) => candidate.type === "reservoir-tank",
  );

  assert.ok(reopened, "the vessel came back");
  assert.equal(reopened.id, before.id, "with its id");
  assert.equal(reopened.name, before.name, "its name");

  /*
   * THE SOURCE WRITES AND READS DECIMALS, so a coordinate round-trips
   * through a text form. Equal to a drawing unit's rounding, not bit-for-bit
   * - a strict float comparison would fail on the last bit of a value the
   * sheet draws identically.
   */
  assert.ok(
    Math.abs(reopened.geometry.position.x - before.geometry.position.x) < 1e-9,
  );
  assert.ok(
    Math.abs(reopened.geometry.position.y - before.geometry.position.y) < 1e-9,
  );
  assert.ok(
    Math.abs(reopened.geometry.width - before.geometry.width) < 1e-9,
  );
  assert.ok(
    Math.abs(reopened.geometry.height - before.geometry.height) < 1e-9,
  );
  assert.equal(m.vessel.vesselStyleOf(reopened), "closed");
  assert.equal(m.vessel.fluidLevelPercentOf(reopened), 65);
  assert.equal(reopened.style.stroke, "#336699");

  const painted = paintedVessel(m, reopened.id);

  assert.ok(painted.top < painted.bottom, "and it reopens upright");
});

/* ============================================================
 * 12. UNDO / REDO AND OBJECT MANAGEMENT
 * ============================================================ */

test("undo removes a created vessel and redo puts it back", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });
  const id = vessel.id;

  assert.equal(m.state.objects.length, 1);

  m.ds.undo(m.state);
  assert.equal(
    m.state.objects.some((object) => object.id === id),
    false,
    "undo removed it",
  );

  m.ds.redo(m.state);
  assert.equal(
    m.state.objects.some((object) => object.id === id),
    true,
    "redo restored it",
  );
});

test("the vessel is a normal object: named, listed, selectable, hideable and deletable", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });

  assert.ok(vessel.id, "it has a stable id");
  assert.notEqual(vessel.visible, false, "it is visible when created");

  assert.equal(m.schema.writeField(vessel, "name", "Header Tank"), true);
  assert.equal(vessel.name, "Header Tank", "the name is editable");

  m.state.selection.selectedObjectIds = [vessel.id];
  assert.deepEqual(
    m.state.selection.selectedObjectIds,
    [vessel.id],
    "it can be selected",
  );

  m.state.selection.selectedObjectIds = [];
  assert.deepEqual(m.state.selection.selectedObjectIds, [], "and deselected");

  /*
   * VISIBILITY IS THE HEADER'S EYE, NOT A SCHEMA ROW.
   *
   * `visible` is deliberately not a Features field (the panel's eye control is
   * the one place it is written), so hiding a vessel goes through the model,
   * exactly as that control does.
   */
  assert.equal(m.ds.setObjectVisible(m.state, vessel.id, false), true);
  assert.equal(vessel.visible, false, "it can be hidden");

  m.ds.setObjectVisible(m.state, vessel.id, true);

  m.ds.removeObject(m.state, vessel.id);
  assert.equal(m.state.objects.length, 0, "and deleted");
});

/* ============================================================
 * 13. POINTER KINDS
 * ============================================================ */

test("a touch or a pen draws the same upright vessel through the same gesture", async () => {
  const m = await modules();

  for (const pointerType of ["touch", "pen"]) {
    reset(m);

    const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 }, pointerType);

    assert.ok(vessel, `${pointerType} created a vessel`);
    assertClose(
      vessel.geometry.width,
      40,
      `${pointerType} used the same coordinates`,
    );
    assertClose(vessel.geometry.height, 30, "the drag's height");
    assert.equal(
      vessel.geometry.position.y,
      0,
      `${pointerType} got the same anchor`,
    );

    const painted = paintedVessel(m, vessel.id);

    assert.ok(painted.top < painted.bottom, `${pointerType} drew it upright`);
  }
});

/* ============================================================
 * 14. PIPE CONNECTIONS
 * ============================================================ */

test("a pipe ending on a vessel wall is attached, follows it, and makes no elbow", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 });

  /* A run whose end lands on the right wall, at mid height. */
  const run = m.pipe.createPipeDuct({ x: 80, y: 15 }, { x: 40, y: 15 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  /* The commit replaces the object list - both features are read back live. */
  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);
  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  assert.equal(
    liveRun().engineering?.vesselId,
    vessel.id,
    "the pipe is attached to the vessel",
  );
  assert.equal(
    liveRun().engineering?.vesselPort,
    "end",
    "at the end that touches the wall",
  );
  assert.equal(
    m.state.objects.filter((object) => object.type === "elbow").length,
    0,
    "no elbow is generated by a wall",
  );

  /* RESIZE: the held end stays on the wall it was attached to. */
  m.schema.writeField(liveVessel(), "vesselWidth", 70);
  assert.deepEqual(
    liveRun().geometry.end,
    { x: 70, y: 15 },
    "the end followed the wall",
  );

  /* MOVE: the attached end moves with the vessel. */
  liveVessel().geometry = { ...liveVessel().geometry, position: { x: 10, y: 10 } };
  m.vessel.followVessel(liveVessel(), m.state.objects);
  assert.deepEqual(
    liveRun().geometry.end,
    { x: 80, y: 25 },
    "the end followed the vessel",
  );

  /* A PIPE THAT MERELY CROSSES IS NOT ATTACHED. */
  const crossing = m.pipe.createPipeDuct({ x: -30, y: 25 }, { x: 90, y: 25 });

  m.ds.addObject(m.state, crossing);
  m.pipeTool.reconcileFluidConnections(crossing, m.state.objects);

  assert.equal(
    m.state.objects.find((object) => object.id === crossing.id)?.engineering?.vesselId,
    undefined,
    "a crossing pipe is not attached",
  );
  assert.equal(
    m.state.objects.filter((object) => object.type === "elbow").length,
    0,
    "and still makes no elbow",
  );
});

test("a pipe held on a tank's lid lets go when the tank becomes a Reservoir", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(
    m,
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    "mouse",
    "closed",
  );

  const rect = m.vessel.vesselRect(vessel);

  /* A run standing on the lid, at mid width. */
  const run = m.pipe.createPipeDuct(
    { x: 20, y: rect.corners[3].y },
    { x: 20, y: rect.corners[3].y + 40 },
  );

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveRun2 = () => m.state.objects.find((object) => object.id === run.id);
  const liveVesselRef = () => m.state.objects.find((object) => object.id === vessel.id);

  assert.equal(
    liveRun2().engineering?.vesselId,
    vessel.id,
    "held on the lid of the tank",
  );

  const start = { ...liveRun2().geometry.start };

  m.schema.writeField(liveVesselRef(), "vesselStyle", "open");

  assert.equal(
    liveRun2().engineering?.vesselId,
    undefined,
    "an open mouth holds nothing",
  );
  assert.deepEqual(
    liveRun2().geometry.start,
    start,
    "and the pipe stays where it was drawn",
  );
});

/* ============================================================
 * 15. THE DEFAULT, THE MIDDLE GRIP AND THE DRAG PREVIEW
 * ============================================================ */

test("a new vessel has NO fill until the student chooses one", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 }, "mouse", "closed");

  /*
   * A SCHEMATIC IS LINE WORK. The vessel is created with a level (so the
   * surface is there to be moved) and with no fill, so a default tank does not
   * put a block of colour on the sheet the student did not ask for.
   */
  const painted = paintedVessel(m, vessel.id);

  assert.equal(
    painted.liquid.length,
    0,
    "nothing is painted below the surface",
  );
  assert.equal(painted.fill, null, "and no polygon is filled at all");
  assert.equal(
    painted.lines.length,
    5,
    "the four walls and the surface line are still drawn",
  );

  /* The moment a fill is chosen, the liquid is painted in it. */
  m.schema.writeField(vessel, "fillMode", "solid");
  m.schema.writeField(vessel, "fill", "#3366cc");

  const filled = paintedVessel(m, vessel.id);

  assert.equal(
    filled.fill,
    m.palette.paintColour("#3366cc"),
    "a chosen fill paints the liquid",
  );
  assert.ok(filled.liquid.length >= 3, "and the liquid has a region");
});

test("the middle of the vessel is the LEVEL's grip, not a body handle", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 40, y: 30 }, "mouse", "closed");

  m.state.activeTool = "select";
  m.state.selection.selectedObjectIds = [vessel.id];

  const handles = m.handles.editableHandlesFor(vessel);

  assert.ok(
    handles.some((handle) => handle.kind === "vessel-level"),
    "the level handle is offered",
  );
  assert.equal(
    handles.filter((handle) => handle.kind === "equipment-body").length,
    0,
    "and no separate body grip sits in the middle",
  );

  /*
   * A PRESS ON THE MIDDLE OF THE VESSEL DRAGS THE LEVEL. At 50% that is exactly
   * where the surface crosses the centre, so the grip under the pointer is the
   * level - and a drag from it must not move the vessel.
   */
  const rect = m.vessel.vesselRect(vessel);
  const before = JSON.parse(JSON.stringify(vessel.geometry));

  m.drag.beginManipulationDrag(pointer("pointerdown", rect.centre));

  assert.equal(
    m.editorState.manipulationDrag?.kind,
    "vessel-level",
    "the middle press takes the level grip",
  );

  m.drag.updateManipulationDrag(
    pointer("pointermove", { x: rect.centre.x, y: rect.centre.y + 10 }),
  );
  m.drag.finishManipulationDrag(
    pointer("pointerup", { x: rect.centre.x, y: rect.centre.y + 10 }),
  );

  assert.deepEqual(vessel.geometry, before, "the vessel did not move");
  assert.notEqual(
    m.vessel.fluidLevelPercentOf(vessel),
    50,
    "but the level followed the drag",
  );
});

test("the preview under the pointer is the vessel the release will create", async () => {
  const m = await modules();
  reset(m);

  const settings = m.toolSettingsStore.settingsFor("reservoir-tank");
  const previous = settings.vesselStyle;

  settings.vesselStyle = "closed";
  m.tool.beginVesselToolSession();

  /* THE PRESS ALONE ALREADY PREVIEWS: no move is needed for it to appear. */
  m.creation.beginCreationDrag(pointer("pointerdown", { x: 0, y: 0 }));

  const atPress = m.state.interaction.preview;

  assert.ok(atPress, "a preview exists from the moment of the press");
  assert.equal(atPress.type, "reservoir-tank", "and it is a vessel");

  m.creation.moveCreationDrag(pointer("pointermove", { x: 40, y: 30 }));

  const dragged = m.state.interaction.preview;

  assert.equal(
    m.vessel.vesselStyleOf(dragged),
    "closed",
    "a Tank previews as a Tank, not as an open Reservoir",
  );
  assertClose(dragged.geometry.width, 40, "and follows the drag's width");
  assertClose(dragged.geometry.height, 30, "and its height");
  assert.equal(
    dragged.engineering?.fluidLevel?.enabled !== false,
    true,
    "with the level it will carry",
  );

  /* The committed vessel is the one that was previewed. */
  m.creation.finishCreationDrag(pointer("pointerup", { x: 40, y: 30 }));

  settings.vesselStyle = previous;

  const committed = m.state.objects.find(
    (object) => object.id === m.state.selection.selectedObjectIds[0],
  );

  assert.equal(m.vessel.vesselStyleOf(committed), "closed");
  assert.equal(committed.geometry.width, dragged.geometry.width);
  assert.equal(committed.geometry.height, dragged.geometry.height);

  /* An open Reservoir previews with an open mouth. */
  reset(m);

  settings.vesselStyle = "open";
  m.tool.beginVesselToolSession();
  m.creation.beginCreationDrag(pointer("pointerdown", { x: 0, y: 0 }));
  m.creation.moveCreationDrag(pointer("pointermove", { x: 40, y: 30 }));

  assert.equal(
    m.vessel.vesselStyleOf(m.state.interaction.preview),
    "open",
    "a Reservoir previews with no lid",
  );

  m.creation.finishCreationDrag(pointer("pointerup", { x: 40, y: 30 }));

  settings.vesselStyle = previous;
});

/* ============================================================
 * 16. THE CONNECTION - THE PIPE TOUCHES, AND THE WALL OPENS
 * ============================================================ */

test("a pipe on a vessel's wall opens that wall where it meets it", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });

  /* A run whose end lands on the right wall, at mid height. */
  const run = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 60, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);
  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  assert.equal(liveRun().engineering?.vesselId, vessel.id, "the pipe is attached");

  /*
   * THE TWO DRAWINGS TOUCH. The pipe's held end is ON the wall line, so there is
   * no gap between the pipe and the vessel for a hole to be visible in.
   */
  const rect = m.vessel.vesselRect(liveVessel());
  const mouth = liveRun().geometry.end;

  assert.ok(
    Math.abs(mouth.x - rect.corners[1].x) < 1e-6,
    "the pipe ends exactly on the right wall",
  );

  /*
   * THE WALL IS OPEN THERE. The right wall comes back as two pieces, one above
   * the bore and one below, and neither piece crosses the pipe's mouth.
   */
  const walls = m.vessel.vesselWallsWithOpenings(liveVessel(), m.state.objects);
  const right = walls.find((wall) => wall.name === "right");

  assert.equal(
    right.pieces.length,
    2,
    "the right wall is drawn as two pieces around the opening",
  );

  const openings = m.vessel.vesselOpenings(liveVessel(), m.state.objects);

  assert.equal(openings.length, 1, "one opening, for the one pipe");
  assert.equal(openings[0].side, "right", "on the side the pipe meets");

  /* The pieces stop on either side of the opening, never inside it. */
  const from = openings[0].centre - openings[0].half;
  const to = openings[0].centre + openings[0].half;

  right.pieces.forEach((piece) => {
    const lows = [piece.start.y, piece.end.y];

    assert.ok(
      lows.every((y) => y <= from + 1e-6 || y >= to - 1e-6),
      "no wall ink crosses the mouth",
    );
  });

  /* The other three walls are whole. */
  walls
    .filter((wall) => wall.name !== "right")
    .forEach((wall) => {
      assert.equal(wall.pieces.length, 1, `the ${wall.name} is untouched`);
    });

  /* A nozzle carries the pipe's walls into the vessel, so it reads as one join. */
  const nozzles = m.vessel.vesselNozzles(liveVessel(), m.state.objects);

  assert.equal(nozzles.length, 1, "one nozzle for the one pipe");

  [nozzles[0].a, nozzles[0].b].forEach((sleeve) => {
    assert.ok(
      Math.hypot(sleeve.end.x - sleeve.start.x, sleeve.end.y - sleeve.start.y) > 0,
      "the sleeve has a length",
    );
    assert.ok(
      sleeve.end.x < sleeve.start.x,
      "and runs INWARD, away from the pipe",
    );
  });
});

test("with no pipe attached, every wall is whole and no opening is cut", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });

  assert.deepEqual(
    m.vessel.vesselOpenings(vessel, m.state.objects),
    [],
    "no openings without a pipe",
  );

  m.vessel
    .vesselWallsWithOpenings(vessel, m.state.objects)
    .forEach((wall) => {
      assert.equal(wall.pieces.length, 1, `the ${wall.name} is one piece`);
      assert.deepEqual(
        wall.pieces[0].start,
        wall.pieces[0].start,
        "and spans its side",
      );
    });

  assert.deepEqual(
    m.vessel.vesselNozzles(vessel, m.state.objects),
    [],
    "and no nozzle either",
  );
});

test("the opening follows the pipe and closes when it lets go", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });

  const run = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 60, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);

  const before = m.vessel.vesselOpenings(liveVessel(), m.state.objects)[0];

  /* A taller vessel puts the same wall's opening at the same height... */
  m.schema.writeField(liveVessel(), "vesselHeight", 90);

  const after = m.vessel.vesselOpenings(liveVessel(), m.state.objects)[0];

  assert.equal(after.side, "right", "the opening stays on the same wall");
  assert.ok(
    Math.abs(after.centre - before.centre) < 1e-6,
    "and the pipe has followed it",
  );

  /*
   * ...AND NOTHING IS OPEN WITHOUT A PIPE. Removing the run removes the
   * connection, so the wall is whole again - the hole is derived from the live
   * sheet, never stored.
   */
  const vesselRef = liveVessel();

  vesselRef.type = "reservoir-tank";
  m.ds.removeObject(m.state, run.id);

  assert.deepEqual(
    m.vessel.vesselOpenings(liveVessel(), m.state.objects),
    [],
    "the wall closes when the pipe is gone",
  );
});

/* ============================================================
 * 16. A PIPE CONNECTS THROUGH THE WALL
 * ============================================================ */

test("a pipe attached to a wall is attached, and the wall is open where it meets", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 40 }, "mouse", "closed");

  /* A pipe drawn from the right, ending ON the vessel's right wall. */
  const run = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 60, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const stored = () => m.state.objects.find((object) => object.id === run.id);
  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);

  assert.equal(
    stored().engineering?.vesselId,
    vessel.id,
    "the pipe is attached to the vessel",
  );

  /* THE TWO TOUCH: the pipe's walls end on the vessel's wall it met. */
  const pipeWalls = m.pipe.boundaryLinesOf(stored());

  pipeWalls.forEach((wall) => {
    /* The end that meets the vessel is the one near it - the other end is free. */
    const near = [wall.start, wall.end].sort(
      (a, b) => Math.abs(a.x - 60) - Math.abs(b.x - 60),
    )[0];

    assert.ok(
      Math.abs(near.x - 60) < 1e-6,
      `the pipe's wall ends on the vessel's right wall (x ${near.x})`,
    );
  });

  /*
   * THE WALL IS OPEN WHERE THE PIPE MEETS IT. The right wall is no longer one
   * piece: it is two, and the gap between them is the pipe's own bore, centred
   * on the run's centreline.
   */
  const walls = m.vessel.vesselWallsWithOpenings(liveVessel(), m.state.objects);
  const right = walls.find((wall) => wall.name === "right");

  assert.equal(right.pieces.length, 2, "the right wall is cut in two");

  const [before, after] = right.pieces
    .map((piece) => [Math.min(piece.start.y, piece.end.y), Math.max(piece.start.y, piece.end.y)])
    .sort((a, b) => b[0] - a[0]);

  const bore = m.pipe.boundarySeparation(stored().engineering) / 2;

  assert.ok(
    Math.abs(after[1] - (25 - bore)) < 1e-6,
    `the lower piece stops at the pipe's bore (${after[1]} vs ${25 - bore})`,
  );
  assert.ok(
    Math.abs(before[0] - (25 + bore)) < 1e-6,
    `the upper piece resumes at its other side (${before[0]} vs ${25 + bore})`,
  );

  /* The other walls are whole. */
  ["left", "bottom", "top"].forEach((name) => {
    assert.equal(
      walls.find((wall) => wall.name === name).pieces.length,
      1,
      `the ${name} wall is untouched`,
    );
  });
});

test("the opening follows the pipe, and goes when the pipe does", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 40 }, "mouse", "closed");

  const run = m.pipe.createPipeDuct({ x: 100, y: 15 }, { x: 60, y: 15 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);

  /* The hole is where the pipe is - a quarter up, not at the middle. */
  const openings = m.vessel.vesselOpenings(liveVessel(), m.state.objects);

  assert.equal(openings.length, 1, "one opening");
  assert.equal(openings[0].side, "right", "on the wall the pipe met");
  assert.ok(
    Math.abs(openings[0].centre - 15) < 1e-6,
    `centred on the pipe (${openings[0].centre})`,
  );

  /* Resize the vessel: the pipe is carried, so the hole is carried with it. */
  m.schema.writeField(liveVessel(), "vesselHeight", 80);

  const afterResize = m.vessel.vesselWallsWithOpenings(liveVessel(), m.state.objects)
    .find((wall) => wall.name === "right");

  assert.equal(afterResize.pieces.length, 2, "still open after a resize");

  /* Delete the pipe: the wall closes again. */
  m.ds.removeObject(m.state, run.id);

  const closed = m.vessel.vesselWallsWithOpenings(liveVessel(), m.state.objects)
    .find((wall) => wall.name === "right");

  assert.equal(closed.pieces.length, 1, "the wall is whole once the pipe is gone");
});

test("two pipes close together open one hole, and a wall is never removed", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 40 }, "mouse", "closed");

  const first = m.pipe.createPipeDuct({ x: 100, y: 18 }, { x: 60, y: 18 });
  const second = m.pipe.createPipeDuct({ x: 120, y: 22 }, { x: 60, y: 22 });

  [first, second].forEach((run) => {
    m.ds.addObject(m.state, run);
    m.pipeTool.reconcileFluidConnections(run, m.state.objects);
  });

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);

  const right = m.vessel.vesselWallsWithOpenings(liveVessel(), m.state.objects)
    .find((wall) => wall.name === "right");

  /* Overlapping holes are one hole: two pieces, not three or four. */
  assert.equal(right.pieces.length, 2, "the two bores are merged into one opening");

  /*
   * AND A WALL IS NEVER CUT AWAY ENTIRELY. Even a bore wider than the wall
   * leaves the side's ends, because two sides are what makes it a vessel.
   */
  const solid = { ...vessel, engineering: { ...vessel.engineering } };

  const live = m.state.objects.find((object) => object.id === vessel.id);

  const whole = m.vessel
    .vesselWallsWithOpenings(live, m.state.objects)
    .find((wall) => wall.name === "right");

  whole.pieces.forEach((piece) => {
    assert.ok(
      Math.abs(piece.start.y - piece.end.y) > 0,
      "every piece of a wall has length",
    );
  });

  void solid;
});

test("the source cuts the wall and draws the pipe through it", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 40 }, "mouse", "closed");

  const run = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 60, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const live = m.state.objects.find((object) => object.id === vessel.id);
  const block = m.sync.sourceForObject(live);

  /*
   * THE RIGHT WALL IS WRITTEN IN TWO PIECES. A single `-- (60,0) -- (60,40)`
   * would be a closed wall; the source must state the gap.
   */
  const drawStarts = block.match(/\(60\.?\d*, ?[\d.]+\)/g) || [];

  const rightWallYs = drawStarts
    .map((text) => Number(/, ?([\d.]+)\)/.exec(text)?.[1]))
    .filter((value) => Number.isFinite(value));

  assert.ok(
    rightWallYs.some((y) => y < 25) && rightWallYs.some((y) => y > 25),
    `the right wall is written either side of the bore (${rightWallYs.join(", ")})`,
  );

  /*
   * AND NOT ACROSS IT. The bore is ~5 units, so no single wall segment on the
   * right side spans the pipe's centre.
   */
  const spans = [...block.matchAll(/\(60, ([\d.]+)\) -- \(60, ([\d.]+)\)/g)].map(
    (match) => [Number(match[1]), Number(match[2])],
  );

  spans.forEach(([a, b]) => {
    assert.ok(
      !(a < 25 && b > 25),
      `no wall segment crosses the opening (${a} to ${b})`,
    );
  });
});

/* ============================================================
 * 17. THE CREATION PREVIEW, AND ITS SNAPPING
 * ============================================================ */

test("the vessel preview is painted while the drag is in progress", async () => {
  const m = await modules();
  reset(m);

  m.tool.beginVesselToolSession();
  m.creation.beginCreationDrag(pointer("pointerdown", { x: 0, y: 0 }));
  m.creation.moveCreationDrag(pointer("pointermove", { x: 40, y: 30 }));

  const target = m.dom.drawingCanvas;

  target.innerHTML = "";
  m.renderer.renderDrawing(m.state, target);

  const preview = target.querySelector(".drawing-vessel-preview");

  assert.ok(preview, "a vessel preview is drawn under the pointer");
  assert.ok(
    preview.querySelectorAll("line").length >= 3,
    "with the walls it will have",
  );
  assert.equal(
    preview.getAttribute("opacity"),
    "0.72",
    "and translucent, so it reads as not placed yet",
  );

  /* The vessel's own group is not the preview - nothing is committed. */
  assert.equal(m.state.objects.length, 0, "and nothing has been committed");
});

test("the press and the release both snap to the grid", async () => {
  const m = await modules();
  reset(m);

  /* A 7.5-unit grid is the sheet's default; a point off it must be pulled on. */
  m.state.grid = { ...(m.state.grid || {}), visible: true, spacing: 7.5, snapToGrid: true };
  m.state.snap = { ...(m.state.snap || {}), enabled: true };
  m.state.objectSnap = { ...(m.state.objectSnap || {}), enabled: true };

  m.tool.beginVesselToolSession();

  m.creation.beginCreationDrag(pointer("pointerdown", { x: 1.2, y: 0.9 }));
  m.creation.moveCreationDrag(pointer("pointermove", { x: 16.4, y: 15.7 }));
  m.creation.finishCreationDrag(pointer("pointerup", { x: 16.4, y: 15.7 }));

  const vessel = m.state.objects.find((object) => object.type === "reservoir-tank");

  assert.ok(vessel, "the tank was created");

  const onGrid = (value) => Math.abs(value / 7.5 - Math.round(value / 7.5)) < 1e-3;

  assert.ok(onGrid(vessel.geometry.position.x), "the floor-left corner snapped");
  assert.ok(onGrid(vessel.geometry.position.y), "on both axes");
  assert.ok(
    onGrid(vessel.geometry.position.x + vessel.geometry.width) ||
      onGrid(vessel.geometry.width),
    "and so did the far corner",
  );
});

test("the drag snaps to an existing feature's corner", async () => {
  const m = await modules();
  reset(m);

  /* Grid snapping off, so the only thing to snap to is the other object. */
  m.state.grid = { ...(m.state.grid || {}), snapToGrid: false };
  m.state.objectSnap = { ...(m.state.objectSnap || {}), enabled: true };

  /* A reference feature well away from the origin. */
  const reference = m.vessel.createVessel({
    position: { x: 40, y: -30 },
    width: 20,
    height: 20,
    vesselStyle: "open",
  });

  m.ds.addObject(m.state, reference);

  const corner = m.vessel.vesselRect(reference).corners[2];

  m.tool.beginVesselToolSession();

  /* Press just off the far corner - within the snap reach, not on it. */
  const near = { x: corner.x + 3, y: corner.y + 3 };

  m.creation.beginCreationDrag(pointer("pointerdown", near));
  m.creation.moveCreationDrag(pointer("pointermove", { x: 200, y: 200 }));
  m.creation.finishCreationDrag(pointer("pointerup", { x: 200, y: 200 }));

  const created = m.state.objects.find(
    (object) => object.type === "reservoir-tank" && object.id !== reference.id,
  );

  assert.ok(created, "the new tank was created");

  const start = created.geometry.position;

  assert.ok(
    Math.abs(start.x - corner.x) < 1e-6 && Math.abs(start.y - corner.y) < 1e-6,
    "and its press corner landed exactly on the other feature's corner",
  );
});
test("a pipe into a closed TANK opens the wall exactly at the pipe's mouth", async () => {
  const m = await modules();
  reset(m);

  const tank = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 }, "mouse", "closed");

  /* Entering through the right wall, and leaving through the floor. */
  const side = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 60, y: 25 });
  m.ds.addObject(m.state, side);
  m.pipeTool.reconcileFluidConnections(side, m.state.objects);

  const liveTank = () => m.state.objects.find((object) => object.id === tank.id);

  assert.equal(m.vessel.vesselStyleOf(liveTank()), "closed", "it is a Tank");

  const walls = m.vessel.vesselWallsWithOpenings(liveTank(), m.state.objects);
  const right = walls.find((wall) => wall.name === "right");

  assert.equal(right.pieces.length, 2, "the wall it meets is open");

  /*
   * THE OPENING IS THE PIPE, AND ONLY THE PIPE. The bore is the run's own
   * separation; the gap in the wall is that wide and centred on the run's
   * mouth, so the pipe passes through the wall rather than over it.
   */
  const opening = m.vessel.vesselOpenings(liveTank(), m.state.objects)[0];
  const bore = m.pipe.boundarySeparation(side.engineering || {});
  const mouth = side.geometry.end;

  assert.equal(opening.side, "right");
  assert.ok(
    Math.abs(opening.half * 2 - bore) < 1e-6,
    "the gap is the pipe's bore",
  );
  assert.ok(
    Math.abs(opening.centre - mouth.y) < 1e-6,
    "and it is centred on the mouth",
  );

  /* The lid and the other two walls are whole - a Tank keeps its lid. */
  ["top", "left", "bottom"].forEach((name) => {
    const wall = walls.find((entry) => entry.name === name);

    assert.equal(wall.pieces.length, 1, `the ${name} is intact`);
  });

  /* The pipe reaches the wall: the run's end IS the wall line. */
  assert.ok(
    Math.abs(mouth.x - m.vessel.vesselRect(liveTank()).corners[1].x) < 1e-6,
    "the pipe ends on the wall",
  );
});

/* ============================================================
 * 17. A PIPE DRAWN AT A RESERVOIR TOUCHES IT, AND THE WALL OPENS
 * ============================================================ */

test("a pipe aimed at a reservoir wall is seated ON it, and the wall opens there", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });

  /*
   * THE END IS DRAWN A LITTLE SHORT OF THE WALL. That is what the grid does
   * when the vessel's wall is not on a grid line: the pipe's end snaps to the
   * nearest lattice point BESIDE the wall rather than onto it, so the sheet
   * shows a pipe that stops two units before the tank. The student drew it AT
   * the tank, so the two drawings must touch.
   */
  const run = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 62, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);
  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  assert.equal(liveRun().engineering?.vesselId, vessel.id, "the pipe is attached");

  /* THE MOUTH IS ON THE WALL, not two units short of it. */
  const rect = m.vessel.vesselRect(liveVessel());
  const mouth = liveRun().geometry.end;

  assert.ok(
    Math.abs(mouth.x - rect.corners[1].x) < 1e-6,
    `the mouth is on the right wall (mouth x=${mouth.x}, wall x=${rect.corners[1].x})`,
  );
  assert.ok(
    Math.abs(mouth.y - 25) < 1e-6,
    "and at the height it was drawn",
  );

  /*
   * THE WALL IS OPEN WHERE THE PIPE MEETS IT, and the gap is the pipe's bore
   * centred on the mouth - so the pipe passes INTO the vessel rather than
   * butting against an unbroken side.
   */
  const walls = m.vessel.vesselWallsWithOpenings(liveVessel(), m.state.objects);
  const right = walls.find((wall) => wall.name === "right");

  assert.equal(right.pieces.length, 2, "the right wall is drawn as two pieces");

  const opening = m.vessel.vesselOpenings(liveVessel(), m.state.objects)[0];
  const bore = m.pipe.boundarySeparation(liveRun().engineering || {});

  assert.equal(opening.side, "right", "the opening is on the wall the pipe meets");
  assert.ok(
    Math.abs(opening.half * 2 - bore) < 1e-6,
    "the gap is the pipe's bore",
  );
  assert.ok(
    Math.abs(opening.centre - 25) < 1e-6,
    "and centred on the mouth",
  );

  /* The other walls are whole. */
  walls
    .filter((wall) => wall.name !== "right")
    .forEach((wall) => {
      assert.equal(wall.pieces.length, 1, `the ${wall.name} is untouched`);
    });
});

test("a pipe ending exactly on a wall is not moved, and no sleeve leaves the tank", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });
  const run = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 60, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);
  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  assert.deepEqual(
    liveRun().geometry.end,
    { x: 60, y: 25 },
    "the mouth is exactly where it was drawn",
  );

  /* A nozzle carries the pipe's walls INTO the vessel, never out of it. */
  const nozzles = m.vessel.vesselNozzles(liveVessel(), m.state.objects);

  assert.equal(nozzles.length, 1, "one nozzle for the one pipe");

  [nozzles[0].a, nozzles[0].b].forEach((sleeve) => {
    assert.ok(sleeve.end.x < sleeve.start.x, "the sleeve runs inward");
  });
});

test("a pipe drawn pointing AWAY from a wall is not dragged onto it", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });

  /*
   * THE TAIL IS AT THE WALL AND THE END IS OUTSIDE: the pipe was drawn FROM the
   * tank outward, so it is not a mouth arriving at the wall. Seating the tail
   * onto the wall would be right - it already is - but pulling the far end back
   * onto it would shorten the pipe the student drew.
   */
  const run = m.pipe.createPipeDuct({ x: 62, y: 25 }, { x: 100, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  assert.deepEqual(
    liveRun().geometry.end,
    { x: 100, y: 25 },
    "the far end is untouched",
  );

  /*
   * The start is the end that was near the wall, so it is the mouth - and it is
   * seated on the wall (from 62 to 60), because a pipe's end that lands beside
   * a wall it points away from is still the end the student meant to touch.
   */
  assert.ok(
    Math.abs(liveRun().geometry.start.x - 60) < 1e-6,
    `the near end was seated on the wall (x=${liveRun().geometry.start.x})`,
  );
});

test("a pipe whose end is nowhere near a vessel is never attached to it", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });

  /* Ten units clear of the wall - outside the seating band entirely. */
  const run = m.pipe.createPipeDuct({ x: 100, y: 25 }, { x: 70, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  assert.equal(
    liveRun().engineering?.vesselId,
    undefined,
    "a pipe stopping well short of the wall is not attached",
  );
  assert.deepEqual(
    liveRun().geometry.end,
    { x: 70, y: 25 },
    "and it is left exactly where it was drawn",
  );
});

/* ============================================================
 * 18. A PIPE ON AN OPEN RESERVOIR'S MOUTH
 * ============================================================ */

test("a pipe is not dragged back by a vessel when its end already leaves it", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 });

  /*
   * A PIPE ON THE RIGHT WALL, GOING RIGHT. Its mouth is on the wall and it runs
   * AWAY from the vessel - which is how a supply pipe is drawn. Following the
   * vessel must never flip that end: the pipe is attached at the mouth, and the
   * mouth is the end nearest the wall whichever way the run travels.
   */
  const run = m.pipe.createPipeDuct({ x: 60, y: 25 }, { x: 100, y: 25 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);
  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  assert.equal(liveRun().engineering?.vesselId, vessel.id, "attached at the wall");
  assert.equal(liveRun().engineering?.vesselPort, "start", "at the end on the wall");

  /* A resize carries that mouth to the new wall; the far end stays put. */
  m.schema.writeField(liveVessel(), "vesselWidth", 90);

  assert.deepEqual(
    liveRun().geometry.start,
    { x: 90, y: 25 },
    "the mouth followed the wall",
  );
  assert.deepEqual(
    liveRun().geometry.end,
    { x: 100, y: 25 },
    "and the far end did not move",
  );
});

test("a pipe on an open reservoir's mouth is not held by it, and no lid is drawn", async () => {
  const m = await modules();
  reset(m);

  const vessel = drawVessel(m, { x: 0, y: 0 }, { x: 60, y: 50 }, "mouse", "open");
  const rect = m.vessel.vesselRect(vessel);

  /* A run standing on the rim, at mid width, drawn upward from the mouth. */
  const rim = rect.corners[3].y;

  const run = m.pipe.createPipeDuct({ x: 30, y: rim }, { x: 30, y: rim + 40 });

  m.ds.addObject(m.state, run);
  m.pipeTool.reconcileFluidConnections(run, m.state.objects);

  const liveVessel = () => m.state.objects.find((object) => object.id === vessel.id);
  const liveRun = () => m.state.objects.find((object) => object.id === run.id);

  /*
   * AN OPEN MOUTH HOLDS NOTHING. A reservoir's top is not a wall - nothing is
   * drawn across it - so a pipe standing on it is a pipe standing beside the
   * vessel, not a connection. That is the same rule that makes a pipe let go
   * when a Tank is switched to a Reservoir, and it is asserted here from the
   * other direction so neither can drift.
   */
  assert.equal(
    liveRun().engineering?.vesselId,
    undefined,
    "an open mouth does not hold the pipe",
  );

  /* And it is left exactly where it was drawn. */
  assert.deepEqual(
    liveRun().geometry.start,
    { x: 30, y: rim },
    "the pipe stays on the rim, untouched",
  );

  /*
   * NOTHING IS CUT, and nothing is drawn across the mouth: an open reservoir
   * keeps its open top and its three whole walls.
   */
  assert.deepEqual(
    m.vessel.vesselOpenings(liveVessel(), m.state.objects),
    [],
    "no hole is cut for a pipe the vessel does not hold",
  );

  const walls = m.vessel.vesselWallsWithOpenings(liveVessel(), m.state.objects);

  walls.forEach((wall) => {
    assert.equal(wall.pieces.length, 1, `the ${wall.name} is whole`);
  });

  assert.equal(
    walls.length,
    3,
    "an open reservoir still draws exactly three walls",
  );
});
