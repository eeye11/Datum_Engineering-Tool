/*
 * ========================================================
 * A LOAD'S SELECTION BOX IS THE BOX ROUND ITS ARROWS
 * ========================================================
 *
 * A distributed load is drawn as a field of arrows standing off the body and
 * closed by an envelope. Its selection box - the rectangle drawn round it
 * when it is selected, and the rectangle that has to be INSIDE a dragged
 * selection box for the load to be taken - must therefore enclose that field,
 * not the two stored points on the member.
 *
 * These checks build a load from the same model the renderer and the hit test
 * use, then compare `selectionBounds` with the arrows themselves:
 *
 *   - every arrow's base and tip is inside the box (with a small pen margin);
 *   - the box reaches out along the load's direction, beyond the span line;
 *   - nothing extra is claimed: the box is no larger than the field plus the
 *     pen;
 *   - it does not change with the camera, because the geometry is in drawing
 *     units and a box is measured in them;
 *   - a rectangle drawn round the arrows takes the load.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, error } = bootApp();

if (error) throw error;

let ds;
let profile;
let selection;
let boxSelection;

before(async () => {
  await whenReady();

  ds = require(locate("drawing-state.js")).default;
  profile = require(locate("load-profile.js")).default;
  selection = require(locate("selection-transform.js"));
  boxSelection = require(locate("box-selection.js"));

  const { drawingState } = require(locate("editor-state.js"));
  drawingState.camera = { zoom: 1, panX: 0, panY: 0 };
});

after(() => window.close());

/* A uniform 10 kN/m load over 100 units, pushing down, below a level body. */
function uniformLoad() {
  return {
    id: "load-1",
    type: "load",
    name: "Distributed Load 1",
    geometry: {
      start: { x: 0, y: 0 },
      end: { x: 100, y: 0 },
      intensity: 10,
      direction: -90,
      interval: 20,
      normalSide: -1,
      arrowLength: 12,
      points: [
        { t: 0, magnitude: 10 },
        { t: 1, magnitude: 10 },
      ],
    },
    style: { lineWidth: 0.5, stroke: "#000000" },
  };
}

function varyingLoad() {
  const load = uniformLoad();

  load.id = "load-2";
  load.type = "varying-load";
  load.geometry.points = [
    { t: 0, magnitude: 10 },
    { t: 1, magnitude: 0 },
  ];
  load.geometry.intensity = 0;
  load.geometry.startIntensity = 10;
  load.geometry.endIntensity = 0;

  return load;
}

const arrowPoints = (object) => {
  const geometry = object.geometry;
  const away = profile.loadBodyNormal(geometry);
  const points = [];

  profile.arrowSamples(geometry).forEach((sample) => {
    const reach = profile.loadArrowReach(geometry, sample.magnitude);

    points.push(
      { x: sample.base.x, y: sample.base.y },
      {
        x: sample.base.x + away.x * reach,
        y: sample.base.y + away.y * reach,
      },
    );
  });

  return points;
};

for (const [name, make] of [
  ["distributed load", uniformLoad],
  ["varying distributed load", varyingLoad],
]) {
  test(`a ${name}'s box encloses its arrows`, () => {
    const object = make();
    const box = selection.selectionBounds([object], [object.id]);
    const arrows = arrowPoints(object);

    assert.ok(box, "the box exists");
    assert.ok(arrows.length >= 4, "the load draws arrows");

    arrows.forEach((point) => {
      assert.ok(
        point.x >= box.minX - 0.5 &&
          point.x <= box.maxX + 0.5 &&
          point.y >= box.minY - 0.5 &&
          point.y <= box.maxY + 0.5,
        `arrow point ${JSON.stringify(point)} is inside the box`,
      );
    });

    /*
     * It reaches OUT along the load, clear of the span line: the box's lowest
     * edge is the arrow tips, not the body it stands on.
     */
    assert.ok(box.minY < -1, "the box reaches below the span line");
    assert.ok(
      box.minY >= Math.min(...arrows.map((point) => point.y)) - 0.5,
      "and no further than the longest arrow",
    );
  });

  test(`a ${name}'s box is taken by a rectangle drawn round it`, () => {
    const object = make();
    const box = selection.selectionBounds([object], [object.id]);

    const rectangle = {
      minX: box.minX - 2,
      maxX: box.maxX + 2,
      minY: box.minY - 2,
      maxY: box.maxY + 2,
    };

    const taken = boxSelection.featuresInsideSelection([object], rectangle);

    assert.equal(taken.length, 1, "the load is inside the rectangle");
  });

  test(`a ${name}'s box does not depend on the camera`, () => {
    const object = make();
    const { drawingState } = require(locate("editor-state.js"));

    drawingState.camera = { zoom: 1, panX: 0, panY: 0 };
    const near = selection.selectionBounds([object], [object.id], drawingState);

    drawingState.camera = { zoom: 4, panX: 120, panY: -80 };
    const far = selection.selectionBounds([object], [object.id], drawingState);

    drawingState.camera = { zoom: 1, panX: 0, panY: 0 };

    assert.deepEqual(far, near, "zoom and pan do not resize the box");
  });
}

test("a rectangle round the span line alone does not take the load", () => {
  const object = uniformLoad();
  const box = selection.selectionBounds([object], [object.id]);

  /*
   * A thin strip on the member misses the arrows, so it must NOT take the load
   * - otherwise a rectangle could select a load whose field it does not cover.
   */
  const strip = {
    minX: -1,
    maxX: 101,
    minY: -1,
    maxY: 1,
  };

  assert.ok(box.minY < strip.minY, "the load's field is outside the strip");
  assert.equal(boxSelection.featuresInsideSelection([object], strip).length, 0);
});
