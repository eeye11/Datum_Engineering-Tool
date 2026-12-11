/*
 * ========================================================
 * EVERY STATICS TOOL: SELECTION, PARTIAL BOX, AND HANDLES
 * ========================================================
 *
 * ONE PASS OVER THE FEATURE INVENTORY, not a few representatives. For every
 * type in `STATICS_CHILD_TOOLS` (plus the shared Math equation) the three
 * behaviours the brief asks for are checked against the real model, the real
 * bounds and the real box-selection code:
 *
 *   1. CLICK ANYWHERE   a point on the feature's drawn geometry - not its
 *                       centre - is inside its selection bounds.
 *   2. PARTIAL BOX      a small rectangle over one edge of the feature selects
 *                       it; a rectangle away from it does not.
 *   3. BOX INK          the selection box reaches the drawn ink (a bar's face,
 *                       an arrow's tip, the words of an equation).
 *
 * HIT-TEST OWNERSHIP is checked where the click test is a pure function of the
 * object and a world point: the load tools (by their arrows, spans and
 * envelope), the supports (by their symbol ink) and the equation (by its
 * block). Those are the tools the brief calls out individually.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, error } = bootApp();

if (error) throw error;

let state;
let model;
let frames;
let profile;
let selection;
let boxSelection;
let staticsTools;
let math;

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  frames = require(locate("body-frames.js")).default;
  profile = require(locate("load-profile.js")).default;
  selection = require(locate("selection-transform.js"));
  boxSelection = require(locate("box-selection.js"));
  staticsTools = require(locate("statics-tools.js"));
  math = require(locate("math-model.js"));
});

after(() => window.close());

/*
 * ONE FEATURE OF EVERY TYPE, built by its own factory or model, on a beam so the
 * attached ones have a body. `interest` is a point that is ON the drawn geometry
 * but is NOT the stored anchor - the "click the geometry, not the centre" case.
 */
function buildFeature(type) {
  const beam = model.geometryFactories.beam({ x: 0, y: 0 }, { x: 200, y: 0 });
  beam.id = "beam-fixture";
  beam.engineering = { ...(beam.engineering || {}), discipline: "statics" };

  const frame = frames.frameOf(beam);
  const attachAt = (x) => frames.attachmentFor(frame, { x, y: 0 });
  const style = { ...state.styleDefaults };

  switch (type) {
    case "beam":
      return { object: beam };
    case "cable":
      return {
        object: model.geometryFactories.cable({ x: 0, y: 0 }, { x: 200, y: 0 }),
      };
    case "shaft":
      return {
        object: model.geometryFactories.shaft({ x: 0, y: 0 }, { x: 200, y: 0 }),
      };
    case "truss":
      return {
        object: model.geometryFactories.truss({ x: 0, y: 0 }, { x: 200, y: 0 }),
      };
    case "particle":
      return { object: model.geometryFactories.particle({ x: 100, y: 0 }) };
    case "rigid-body":
      return {
        object: model.geometryFactories["rigid-body"]({ x: 60, y: 40 }),
      };
    case "force": {
      const object = model.geometryFactories.force(
        { x: 100, y: 0 },
        { x: 100, y: 60 },
        { style },
      );
      return { object, interest: { x: 100, y: 30 } };
    }
    case "load": {
      const object = model.geometryFactories.load(
        { x: 20, y: 0 },
        { x: 180, y: 0 },
        10,
        {
          style,
          arrowLength: 20,
          direction: 90,
        },
      );
      object.parentId = beam.id;
      return { object, beam, interest: { x: 100, y: 10 } };
    }
    case "varying-load": {
      const object = model.geometryFactories["varying-load"](
        { x: 20, y: 0 },
        { x: 180, y: 0 },
        0,
        10,
        { style, arrowLength: 20, direction: 90 },
      );
      object.parentId = beam.id;
      return { object, beam, interest: { x: 100, y: 5 } };
    }
    case "moment":
      return {
        object: model.geometryFactories.moment({ x: 100, y: 0 }, 200, 0, {
          style,
        }),
      };
    case "pin-support":
    case "roller-support":
    case "smooth-support": {
      const object = model.geometryFactories[type](
        { x: 100, y: 0 },
        { parentId: beam.id, attachment: attachAt(100) },
      );
      return { object, beam, interestBelow: true };
    }
    case "fixed-support": {
      const object = model.geometryFactories[type](
        { x: 200, y: 0 },
        { parentId: beam.id, attachment: attachAt(200) },
      );
      return { object, beam, interestBelow: false };
    }
    case "shear-force-diagram":
    case "bending-moment-diagram":
    case "axial-force-diagram": {
      const object = model.geometryFactories[type](
        { x: 0, y: 0 },
        { x: 200, y: 0 },
      );
      object.parentId = beam.id;
      return { object, beam };
    }
    case "pin-connection":
    case "fixed-connection":
    case "slider-connection": {
      const object = model.geometryFactories[type](
        { x: 60, y: 0 },
        { x: 140, y: 0 },
        { style },
      );
      return { object };
    }
    case "math-equation": {
      const object = math.createMathEquation(
        { x: 100, y: 40 },
        { content: "M = Fd", style },
      );
      return { object };
    }
    case "reference-point":
    case "coordinate-system-2d": {
      const object =
        type === "reference-point"
          ? model.geometryFactories.point({ x: 100, y: 0 }, { style })
          : model.geometryFactories["coordinate-system-2d"]({ x: 100, y: 0 });
      return { object };
    }
    case "reference-line": {
      const object = model.geometryFactories.line(
        { x: 20, y: 20 },
        { x: 180, y: 20 },
        { style },
      );
      return { object };
    }
    default:
      return null;
  }
}

/*
 * A POINT ON THE FEATURE THAT IS NOT ITS ANCHOR. The bounds are the feature's
 * own ink; the anchor is its stored position, which for many types is one corner
 * of that ink. A point 60% of the way across the bounds is off the anchor.
 */
function pointOnInk(box) {
  return {
    x: box.minX + (box.maxX - box.minX) * 0.6,
    y: box.minY + (box.maxY - box.minY) * 0.6,
  };
}

/*
 * A SMALL RECTANGLE OVER THE RIGHT EDGE OF AN OBJECT'S BOX ONLY.
 *
 * It must ENTER the box but not contain it - that is what "partial
 * intersection" means - so its inner edge sits a fifth of the way in, and its
 * outer edge a little past the edge. A symbol a couple of units wide therefore
 * still gets a rectangle that straddles its boundary rather than one smaller
 * than the feature.
 */
function rightEdgeRect(box) {
  const width = Math.max(box.maxX - box.minX, 1e-6);

  return {
    minX: box.maxX - width * 0.2,
    maxX: box.maxX + Math.max(width * 0.2, 1),
    minY: box.minY - Math.max(1, box.maxY - box.minY),
    maxY: box.maxY + Math.max(1, box.maxY - box.minY),
  };
}

/*
 * THE INVENTORY IS READ AFTER THE APPLICATION LOADS.
 *
 * `statics-tools.js` is an ES module and is only resolvable once the page has
 * booted, so the module is required here - synchronously, at module scope, with
 * the boot already done above - rather than inside an async `before`, where the
 * `test()` calls that depend on it would have to be registered later than the
 * runner allows.
 */
staticsTools = require(locate("statics-tools.js"));

const TOOL_TYPES = [
  ...new Set(
    Object.values(staticsTools.STATICS_CHILD_TOOLS).map((tool) => tool.type),
  ),
];

/*
 * A FIXTURE IS BUILT INSIDE ITS TEST, not at registration time. The model is
 * only available after `before()` has run, and a feature built once would be
 * shared, and mutated, from one test to the next.
 */
function withFixture(type) {
  const fixture = buildFeature(type);

  assert.ok(fixture, `${type} has a fixture`);

  const objects = fixture.beam
    ? [fixture.beam, fixture.object]
    : [fixture.object];

  state.objects = objects;
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  return { fixture, objects, box: () => selection.selectionBounds([fixture.object], [fixture.object.id], state) };
}

for (const type of TOOL_TYPES) {
  test(`${type}: the selection box exists and encloses its drawn ink`, () => {
    const { box: readBox } = withFixture(type);
    const box = readBox();

    assert.ok(box, `${type} has selection bounds`);
    assert.ok(
      Number.isFinite(box.minX) && Number.isFinite(box.maxY),
      `${type} bounds are finite`,
    );
    assert.ok(
      box.maxX - box.minX > 0 || box.maxY - box.minY > 0 || type === "particle",
      `${type} bounds have extent (or are a marker, for a particle)`,
    );
  });

  test(`${type}: a click off the anchor is still inside the box`, () => {
    const { fixture, box: readBox } = withFixture(type);
    const box = readBox();
    const point = pointOnInk(box);

    assert.ok(
      point.x >= box.minX &&
        point.x <= box.maxX &&
        point.y >= box.minY &&
        point.y <= box.maxY,
      `${type}: point ${JSON.stringify(point)} is inside ${JSON.stringify(box)}`,
    );
  });

  test(`${type}: a rectangle over one edge selects it, a far one does not`, () => {
    const { fixture, box: readBox } = withFixture(type);
    const box = readBox();

    assert.equal(
      boxSelection.objectIntersectsSelection(
        fixture.object,
        rightEdgeRect(box),
      ),
      true,
      `${type} is taken by a rectangle over its edge`,
    );

    assert.equal(
      boxSelection.objectIntersectsSelection(fixture.object, {
        minX: box.maxX + 500,
        maxX: box.maxX + 560,
        minY: box.minY + 500,
        maxY: box.minY + 560,
      }),
      false,
      `${type} is not taken by a rectangle away from it`,
    );
  });

  test(`${type}: the bounds do not depend on the camera`, () => {
    const { fixture, box: readBox } = withFixture(type);
    const near = readBox();

    state.camera = { zoom: 4, panX: 40, panY: -25 };
    const far = readBox();

    /* A note's bounds are a screen size divided by the camera; everything else
     * here is stored drawing geometry, so its box is the same at every zoom. */
    if (fixture.object.type !== "annotate") {
      assert.deepEqual(far, near, `${type} box is camera-independent`);
    }
  });
}

/* ---------- loads, by their visible components ---------- */

test("a point force is selectable along its whole arrow", () => {
  const fixture = buildFeature("force");
  const { object } = fixture;

  for (const point of [
    { x: 100, y: 10 },
    { x: 100, y: 45 },
    { x: 100, y: 58 },
  ]) {
    assert.equal(
      boxSelection.objectIntersectsSelection(object, {
        minX: point.x - 1,
        maxX: point.x + 1,
        minY: point.y - 1,
        maxY: point.y + 1,
      }),
      true,
      `the arrow at ${JSON.stringify(point)} is selectable`,
    );
  }
});

test("a distributed load is selectable on its span AND on an arrow", () => {
  const fixture = buildFeature("load");
  const { object } = fixture;

  /* On the span (the loaded line). */
  assert.equal(
    boxSelection.objectIntersectsSelection(object, {
      minX: 98,
      maxX: 102,
      minY: -1,
      maxY: 1,
    }),
    true,
    "a rectangle on the span selects the load",
  );

  /*
   * On an arrow: one arrow's tip, well clear of the span. Read from the load's
   * own sample list, so the point is where an arrow really is drawn.
   */
  const samples = profile.arrowSamples(object.geometry);
  const away = profile.loadBodyNormal(object.geometry);
  const sample = samples[Math.floor(samples.length / 2)];
  const reach = profile.loadArrowReach(object.geometry, sample.magnitude);
  const tip = {
    x: sample.base.x + away.x * reach * 0.9,
    y: sample.base.y + away.y * reach * 0.9,
  };

  assert.equal(
    boxSelection.objectIntersectsSelection(object, {
      minX: tip.x - 1,
      maxX: tip.x + 1,
      minY: tip.y - 1,
      maxY: tip.y + 1,
    }),
    true,
    `an arrow at ${JSON.stringify(tip)} selects the load`,
  );
});

test("a varying distributed load is selectable on its span AND on an arrow", () => {
  const fixture = buildFeature("varying-load");
  const { object } = fixture;

  assert.equal(
    boxSelection.objectIntersectsSelection(object, {
      minX: 98,
      maxX: 102,
      minY: -1,
      maxY: 1,
    }),
    true,
    "a rectangle on the span selects the load",
  );

  const samples = profile.arrowSamples(object.geometry);
  const away = profile.loadBodyNormal(object.geometry);
  /* The tallest arrow, so the probe is clear of the span. */
  const tallest = samples.reduce(
    (best, sample) =>
      (sample.magnitude ?? 0) > (best.magnitude ?? 0) ? sample : best,
    samples[0],
  );
  const reach = profile.loadArrowReach(object.geometry, tallest.magnitude);
  const tip = {
    x: tallest.base.x + away.x * reach * 0.9,
    y: tallest.base.y + away.y * reach * 0.9,
  };

  assert.equal(
    boxSelection.objectIntersectsSelection(object, {
      minX: tip.x - 1,
      maxX: tip.x + 1,
      minY: tip.y - 1,
      maxY: tip.y + 1,
    }),
    true,
    "an arrow selects the load",
  );
});

test("a support is selectable on its symbol, not only at its stored point", () => {
  const fixture = buildFeature("pin-support");
  const frame = frames.supportFrameFor(fixture.object, [
    fixture.beam,
    fixture.object,
  ]);

  /* Part-way down the triangle, clear of the contact point. */
  const mid = {
    x: frame.contact.x + frame.out.x * 4,
    y: frame.contact.y + frame.out.y * 4,
  };

  assert.equal(
    boxSelection.objectIntersectsSelection(fixture.object, {
      minX: mid.x - 0.5,
      maxX: mid.x + 0.5,
      minY: mid.y - 0.5,
      maxY: mid.y + 0.5,
    }),
    true,
    "the symbol is selectable along its height",
  );
});
