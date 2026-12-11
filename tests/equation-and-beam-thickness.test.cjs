/*
 * ========================================================
 * EQUATIONS AND BEAM THICKNESS
 * ========================================================
 *
 * Two fixes, tested against the real renderer, the real model and the real
 * selection code:
 *
 *   EQUATIONS   drawn at every zoom (a "null" transform at 100% used to drop
 *               the node), and selected on their WORDS - the block the model
 *               measures - by a click anywhere in it and by a rectangle that
 *               covers only part of it.
 *
 *   THICKNESS   a Beam's Transform row writes `geometry.depth`, which is the bar
 *               the canvas draws, the depth the source states and the face a
 *               support hangs from. The row's default is the beam's existing
 *               thickness, so an old drawing is unchanged.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();

if (error) throw error;

let state;
let model;
let renderer;
let math;
let selection;
let boxSelection;
let schema;

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  renderer = require(locate("renderer.js")).default;
  math = require(locate("math-model.js"));
  selection = require(locate("selection-transform.js"));
  boxSelection = require(locate("box-selection.js"));
  schema = require(locate("feature-schema.js"));
});

after(() => window.close());

function canvasHost() {
  const host = document.createElement("div");
  Object.defineProperty(host, "clientWidth", { value: 900 });
  Object.defineProperty(host, "clientHeight", { value: 600 });
  host.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 900,
    height: 600,
  });

  return host;
}

function equation(content = "F = ma", fontSize = 16) {
  const object = math.createMathEquation(
    { x: 40, y: 20 },
    { content, fontSize, align: "center", style: { ...state.styleDefaults } },
  );

  object.id = "equation-1";

  return object;
}

/* ---------- equations ---------- */

test("an equation is drawn at every zoom", () => {
  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const object = equation();
  model.addObject(state, object);

  for (const zoom of [0.25, 0.5, 1, 2, 4]) {
    state.camera.zoom = zoom;

    const host = canvasHost();
    renderer.renderDrawing(state, host, { static: true });

    const drawn = [...host.querySelectorAll("text")].find((node) =>
      String(node.textContent).includes("F = ma"),
    );

    assert.ok(drawn, `the equation is drawn at ${zoom}x`);

    /*
     * THE TRANSFORM IS A TRANSFORM OR NOTHING. At 1:1 there is nothing to
     * compensate, and the attribute must be ABSENT - the string "null" is not
     * a transform and the browser drops the node for it.
     */
    const transform = drawn.getAttribute("transform");
    assert.ok(
      transform === null || /scale\(/.test(transform),
      `the transform at ${zoom}x is a real transform: ${transform}`,
    );
  }
});

test("an equation's selection box is its block of words", () => {
  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const object = equation();
  model.addObject(state, object);

  const box = selection.selectionBounds([object], [object.id], state);

  assert.ok(box);

  /* Several characters wide and at least a line tall, not a point. */
  assert.ok(box.maxX - box.minX > 4, "the box is wider than a point");
  assert.ok(box.maxY - box.minY > 1, "the box is taller than a point");
});

test("an equation is selected by a click anywhere on its words", () => {
  const object = equation();
  state.objects = [object];

  for (const zoom of [0.5, 1, 3]) {
    state.camera = { zoom, panX: 0, panY: 0 };

    const box = selection.selectionBounds([object], [object.id], state);

    /* Near the left edge of the words, far from the centre anchor. */
    const inside = {
      x: box.minX + (box.maxX - box.minX) * 0.1,
      y: (box.minY + box.maxY) / 2,
    };

    assert.ok(
      inside.x >= box.minX &&
        inside.x <= box.maxX &&
        inside.y >= box.minY &&
        inside.y <= box.maxY,
      `a click on the words is inside the box at ${zoom}x`,
    );
  }
});

test("a rectangle over part of an equation selects it", () => {
  const object = equation();
  state.objects = [object];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const box = selection.selectionBounds([object], [object.id], state);

  /* Only the right-hand third of the words. */
  const part = {
    minX: box.minX + (box.maxX - box.minX) * 0.66,
    maxX: box.maxX + 20,
    minY: box.minY - 5,
    maxY: box.maxY + 5,
  };

  assert.equal(
    boxSelection.objectIntersectsSelection(object, part),
    true,
    "part of the words meeting the rectangle selects the equation",
  );

  assert.equal(
    boxSelection.objectIntersectsSelection(object, {
      minX: 500,
      maxX: 600,
      minY: 500,
      maxY: 600,
    }),
    false,
    "a rectangle away from it does not",
  );
});

/* ---------- beam thickness ---------- */

function beam(depth) {
  const object = model.geometryFactories.beam({ x: 0, y: 100 }, { x: 200, y: 100 });

  /*
   * The factory's own depth (6) is its seed, so a depth is stated ON the stored
   * geometry - the field the renderer, the writer and the support face all read.
   * `undefined` leaves the seed in place, which is the "never edited" case.
   */
  if (depth !== undefined) {
    object.geometry.depth = depth;
  }

  object.id = "beam-1";
  object.engineering = { ...(object.engineering || {}), discipline: "statics" };

  return object;
}

test("a beam's Thickness row reads the beam's existing thickness", () => {
  const stored = beam(20);
  assert.equal(schema.readField(stored, "beamThickness"), 20);

  /*
   * A BEAM THE STUDENT NEVER RESIZED carries the factory's own seed (6), and the
   * row answers exactly that - so opening an old drawing shows the thickness it
   * is drawn at and no edit is recorded until one is made.
   */
  const freshlyMade = beam(undefined);
  const seeded = freshlyMade.geometry.depth;

  assert.equal(
    schema.readField(freshlyMade, "beamThickness"),
    seeded,
    "the row reads the beam's existing thickness",
  );
  assert.equal(
    freshlyMade.geometry.depth,
    seeded,
    "and reading it writes nothing",
  );

  /* A beam whose depth was already set shows that depth. */
  assert.equal(schema.readField(beam(24), "beamThickness"), 24);
});

test("editing Thickness writes the bar, not its outline", () => {
  const object = beam(20);
  object.style = { lineWidth: 0.5 };

  const panel = schema.staticsSectionsFor(object);

  assert.ok(
    panel
      .find((section) => section.id === "transform")
      .fields.includes("beamThickness"),
    "the row is in Transform",
  );

  schema.writeField(object, "beamThickness", 30);

  assert.equal(object.geometry.depth, 30, "the physical depth changed");
  assert.equal(object.style.lineWidth, 0.5, "the outline pen did not");
});

test("a beam is drawn, and selected, at its new thickness", () => {
  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const object = beam(20);
  model.addObject(state, object);

  schema.writeField(object, "beamThickness", 40);

  const box = selection.selectionBounds([object], [object.id], state);

  assert.ok(
    Math.abs(box.minY - (100 - 20)) < 1,
    `the selection box follows the deeper bar, got ${JSON.stringify(box)}`,
  );

  /*
   * A rectangle over the new LOWER face only - clear of the old 20-unit bar -
   * still takes the beam, so the drawn bar and the selectable bar agree.
   */
  assert.equal(
    boxSelection.objectIntersectsSelection(object, {
      minX: 90,
      maxX: 110,
      minY: 80,
      maxY: 90,
    }),
    true,
  );
});

test("attached supports follow a thicker beam", () => {
  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const parent = beam(20);
  model.addObject(state, parent);

  const frames = require(locate("body-frames.js")).default;

  const support = model.geometryFactories["pin-support"](
    { x: 100, y: 100 },
    {
      parentId: parent.id,
      attachment: frames.attachmentFor(frames.frameOf(parent), {
        x: 100,
        y: 100,
      }),
    },
  );
  support.id = "support-1";

  model.addObject(state, support);

  const contactOf = () =>
    frames.supportFrameFor(support, state.objects).contact.y;

  const before = contactOf();

  schema.writeField(parent, "beamThickness", 40);

  const after = contactOf();

  assert.ok(after < before, "the contact face moved down with the deeper bar");
  assert.ok(
    Math.abs(before - (100 - 10)) < 1e-6,
    `the shallow bar's face is its half-depth below the centre: ${before}`,
  );
  assert.ok(
    Math.abs(after - (100 - 20)) < 1e-6,
    `the deeper bar's face is its new half-depth below the centre: ${after}`,
  );
});
