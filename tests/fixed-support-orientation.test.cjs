/*
 * ========================================================
 * A FIXED SUPPORT STANDS ON THE MEMBER'S THICKNESS-END FACE
 * ========================================================
 *
 * A fixed end is where the member STOPS, so its wall must stand across the
 * member's THICKNESS at its END - the cap face - with its hatching running OUT
 * PAST that end, away from the body.
 *
 * It used to be drawn on one of the long SIDE faces: the render point was pushed
 * out along the member's NORMAL by half its depth, so the wall landed on the
 * bottom (or top) face at some station along the member and its hatching pointed
 * straight down. That is not where a fixed end is, and it disagreed with the
 * generated source.
 *
 * These tests pin the corrected behaviour, for the canvas AND the source, on
 * beams of different attitudes and thicknesses - and that the two agree, because
 * the source cannot draw a different symbol than the sheet.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, error } = bootApp();
if (error) throw error;

let state;
let ds;
let frames;
let supportSymbol;
let writer;
let selectionBounds;

before(async () => {
  await whenReady();
  state = require(locate("editor-state.js")).drawingState;
  ds = require(locate("drawing-state.js")).default;
  frames = require(locate("body-frames.js")).default;
  supportSymbol = require(locate("support-symbol.js")).supportSymbol;
  writer = require(locate("statics.js")).staticsSourceWriter;
  selectionBounds = require(locate("selection-transform.js")).selectionBounds;
});

after(() => window.close());

const dot = (a, b) => a.x * b.x + a.y * b.y;

/* Build a beam with a fixed support at one of its ends, return both + the frame. */
function fixedOnBeam(start, end, depth, at) {
  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const beam = ds.geometryFactories.beam(start, end, { geometry: { depth } });
  beam.geometry.depth = depth;
  beam.id = "beam";
  state.objects.push(beam);

  const frame = frames.frameOf(beam);
  const anchor = at === 0 ? frame.start : frame.end;

  const support = ds.geometryFactories["fixed-support"](anchor);
  support.id = "fixed";
  support.parentId = "beam";
  support.geometry.attachment = frames.attachmentFor(frame, anchor);
  state.objects.push(support);

  return { beam, frame, support, anchor };
}

/* The wall's two endpoints and a hatch tip, in world coordinates. */
function fixedParts(support) {
  const sf = frames.supportFrameFor(support, state.objects);
  const symbol = supportSymbol("fixed-support", support.geometry.supportSize, {
    halfDepth: null,
  });
  const worldAt = (u, v) => ({
    x: sf.contact.x + sf.out.x * u + sf.across.x * v,
    y: sf.contact.y + sf.out.y * u + sf.across.y * v,
  });

  const wall = symbol.lines[0];
  const hatch = symbol.lines[1];

  return {
    out: sf.out,
    contact: sf.contact,
    wallA: worldAt(wall.from.u, wall.from.v),
    wallB: worldAt(wall.to.u, wall.to.v),
    hatchTail: worldAt(hatch.from.u, hatch.from.v),
    hatchTip: worldAt(hatch.to.u, hatch.to.v),
  };
}

test("the wall sits on the end cap and keeps the support's own proportions", () => {
  const { beam, support } = fixedOnBeam(
    { x: 0, y: 0 },
    { x: 140, y: 0 },
    12,
    1,
  );
  const parts = fixedParts(support);

  /* The contact is the beam's END point (the cap), not a side face. */
  assert.ok(
    Math.abs(parts.contact.x - beam.geometry.end.x) < 1e-6 &&
      Math.abs(parts.contact.y - beam.geometry.end.y) < 1e-6,
    "contact is the end point",
  );

  /*
   * The wall runs across the member's THICKNESS - along its normal - and keeps
   * the symbol's OWN length. It is NOT stretched to the beam's depth: the
   * support is the same rigid symbol on every beam.
   */
  const wallVector = {
    x: parts.wallB.x - parts.wallA.x,
    y: parts.wallB.y - parts.wallA.y,
  };
  const wallLength = Math.hypot(wallVector.x, wallVector.y);
  const expected = (support.geometry.supportSize || 9) * (16 / 9);

  assert.ok(
    Math.abs(wallLength - expected) < 1e-6,
    `the wall keeps its own length (${expected}), got ${wallLength}`,
  );

  const frame = frames.frameOf(beam);

  /* Across the member, not along it: the wall is parallel to the member's normal. */
  const along = Math.abs(
    dot(
      { x: wallVector.x / wallLength, y: wallVector.y / wallLength },
      frame.tangent,
    ),
  );
  assert.ok(
    along < 1e-6,
    `the wall is across the member, not along it (cos=${along})`,
  );
});

test("the hatching extends OUTWARD, past the end, away from the body", () => {
  /* A left-to-right beam with the support at its RIGHT end. */
  const right = fixedOnBeam({ x: 0, y: 0 }, { x: 140, y: 0 }, 12, 1);
  const r = fixedParts(right.support);

  /* Outward is +x here - the side the body is NOT on. */
  assert.ok(
    r.out.x > 0.99,
    `a right-end fixed support points +x, got ${JSON.stringify(r.out)}`,
  );

  /* The hatch tip is beyond the end face (greater x than the contact). */
  assert.ok(
    r.hatchTip.x > r.contact.x + 1e-6,
    `the hatch runs past the end (+x), tip ${r.hatchTip.x} vs contact ${r.contact.x}`,
  );

  assert.ok(
    dot(r.hatchTip, right.frame.tangent) > dot(r.contact, right.frame.tangent),
    "the hatch tip is further out along the member's axis than the contact",
  );

  /* A left-to-right beam with the support at its LEFT end points the other way. */
  const left = fixedOnBeam({ x: 0, y: 0 }, { x: 140, y: 0 }, 12, 0);
  const l = fixedParts(left.support);

  assert.ok(
    l.out.x < -0.99,
    `a left-end fixed support points -x, got ${JSON.stringify(l.out)}`,
  );
  assert.ok(
    l.hatchTip.x < l.contact.x - 1e-6,
    "the hatch runs past the start (-x)",
  );
});

test("the orientation follows a rotated beam - it is derived, not hardcoded", () => {
  /* A beam running up-right 45 degrees, support at its far end. */
  const { frame, support } = fixedOnBeam(
    { x: 0, y: 0 },
    { x: 100, y: 100 },
    16,
    1,
  );
  const parts = fixedParts(support);

  /* The outward direction is the beam's own tangent, pointing away from the body. */
  assert.ok(
    Math.abs(parts.out.x - frame.tangent.x) < 1e-6 &&
      Math.abs(parts.out.y - frame.tangent.y) < 1e-6,
    "out equals the beam's tangent at its end",
  );

  /* And the hatch tip is further out along that tangent than the contact. */
  assert.ok(
    dot(parts.hatchTip, frame.tangent) >
      dot(parts.contact, frame.tangent) + 1e-6,
    "the hatch runs outward along the rotated tangent",
  );
});

test("the generated source draws the same fixed support as the canvas", () => {
  for (const [start, end, depth, at] of [
    [{ x: 0, y: 0 }, { x: 140, y: 0 }, 12, 1],
    [{ x: 0, y: 0 }, { x: 100, y: 100 }, 16, 0],
    [{ x: 200, y: 40 }, { x: 60, y: 40 }, 20, 1],
  ]) {
    const { support } = fixedOnBeam(start, end, depth, at);
    const parts = fixedParts(support);

    const source = writer(support, {
      state,
      allObjects: state.objects,
      transform: null,
    });
    const pts = [...String(source).matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g)].map(
      (m) => [+m[1], +m[2]],
    );

    /* The source's FIRST command is the wall, from wallA to wallB. */
    assert.ok(
      Math.abs(pts[0][0] - parts.wallA.x) < 1e-2 &&
        Math.abs(pts[0][1] - parts.wallA.y) < 1e-2 &&
        Math.abs(pts[1][0] - parts.wallB.x) < 1e-2 &&
        Math.abs(pts[1][1] - parts.wallB.y) < 1e-2,
      `the wall matches the canvas: source ${JSON.stringify(pts.slice(0, 2))} vs canvas ${JSON.stringify([parts.wallA, parts.wallB])}`,
    );
  }
});

test("pin and roller supports hang below a level beam", () => {
  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const beam = ds.geometryFactories.beam(
    { x: 0, y: 100 },
    { x: 140, y: 100 },
    { geometry: { depth: 12 } },
  );
  beam.id = "level-beam";
  state.objects.push(beam);

  const frame = frames.frameOf(beam);

  for (const type of ["pin-support", "roller-support"]) {
    const support = ds.geometryFactories[type](
      { x: 70, y: 100 },
      { parentId: beam.id },
    );
    support.id = `${type}-test`;
    support.geometry.attachment = frames.attachmentFor(
      frame,
      { x: 70, y: 100 },
    );
    state.objects.push(support);

    const supportFrame = frames.supportFrameFor(support, state.objects);
    const attachmentPoint = frames.attachmentPoint(
      frame,
      support.geometry.attachment,
    );
    const placement = frames.supportPlacement(
      beam,
      attachmentPoint,
      false,
    );

    /*
     * WORLD y GROWS UP, so "downward" is `out.y < -0.999` - the same frame the
     * painter, the selection box and the source all read. `across` runs along
     * the member (here, +x), so the symbol is upright across the beam.
     */
    assert.ok(
      supportFrame &&
        supportFrame.out.y < -0.999 &&
        Math.abs(supportFrame.out.x) < 1e-9,
      `${type} hangs downward, got ${JSON.stringify(supportFrame?.out)}`,
    );
    assert.ok(
      supportFrame &&
        Math.abs(supportFrame.across.x - 1) < 1e-9 &&
        Math.abs(supportFrame.across.y) < 1e-9,
      `${type} base runs along the member, got ${JSON.stringify(supportFrame?.across)}`,
    );
    /*
     * The CONTACT is the beam's LOWER face: half its depth BELOW the centreline
     * (world y grows up, so the lower face is the smaller y), and the symbol
     * hangs further down from there.
     */
    assert.ok(
      placement &&
        Math.abs(placement.render.y - (beam.geometry.start.y - frame.halfDepth)) <
          1e-9,
      `${type} is drawn on the lower face, got ${placement?.render.y}`,
    );
    assert.ok(
      supportFrame.contact.y < beam.geometry.start.y,
      `${type} contact point is beneath the beam's centreline`,
    );
  }
});

test("selection boxes cover attached non-fixed support ink", () => {
  for (const depth of [12, 24, 4]) {
    for (const type of ["pin-support", "roller-support", "smooth-support"]) {
      const beam = ds.geometryFactories.beam(
        { x: 0, y: 100 },
        { x: 140, y: 100 },
        { geometry: { depth } },
      );
      beam.id = `beam-${type}-${depth}`;

      const frame = frames.frameOf(beam);
      const attachment = frames.attachmentFor(frame, { x: 70, y: 100 });
      const support = ds.geometryFactories[type](
        { x: 70, y: 106 },
        { parentId: beam.id, attachment },
      );
      support.id = `support-${type}-${depth}`;

      const box = selectionBounds([beam, support], [support.id], {
        objects: [beam, support],
      });

      assert.ok(box, `${type} selection bounds exist`);

      /*
       * The box sits BENEATH the beam, round the symbol - not over or beside
       * it. Its top edge is the lowest point of the symbol, which is the apex
       * on the lower face (nothing of these symbols reaches above it).
       */
      const inkTop = Math.max(
        ...frames
          .supportInkPoints(support, [beam, support])
          .map((point) => point.y),
      );

      assert.ok(
        Math.abs(box.maxY - inkTop) <= 0.4 + 1e-6,
        `${type} (depth ${depth}) box top sits at the symbol's apex`,
      );
      assert.ok(
        box.maxY < beam.geometry.start.y,
        `${type} (depth ${depth}) box lies beneath the beam`,
      );

      const supportFrame = frames.supportFrameFor(support, [beam, support]);
      const symbol = supportSymbol(type, support.geometry.supportSize);
      /* The frame's OWN `across` - the same one the painter and the box use. */
      const across = supportFrame.across;

      /* EVERY shape the painter draws is inside the box, ink for ink. */
      const corners = [];
      const push = (u, v) =>
        corners.push({
          x:
            supportFrame.contact.x +
            supportFrame.out.x * u +
            across.x * v,
          y:
            supportFrame.contact.y +
            supportFrame.out.y * u +
            across.y * v,
        });

      symbol.lines.forEach((line) => {
        push(line.from.u, line.from.v);
        push(line.to.u, line.to.v);
      });

      symbol.polygons.forEach((polygon) =>
        polygon.points.forEach((point) => push(point.u, point.v)),
      );

      symbol.circles.forEach((circle) => {
        push(circle.centre.u - circle.radius, circle.centre.v - circle.radius);
        push(circle.centre.u + circle.radius, circle.centre.v + circle.radius);
        push(circle.centre.u - circle.radius, circle.centre.v + circle.radius);
        push(circle.centre.u + circle.radius, circle.centre.v - circle.radius);
      });

      corners.forEach((world) => {
        assert.ok(
          world.x >= box.minX - 1e-6 &&
            world.x <= box.maxX + 1e-6 &&
            world.y >= box.minY - 1e-6 &&
            world.y <= box.maxY + 1e-6,
          `${type} (depth ${depth}) ink point is inside its selection box`,
        );
      });
    }
  }
});

test("free support orientations are interpreted as degrees, not radians", () => {
  /*
   * The stored angle is a SCREEN angle in DEGREES: down the sheet is +90, and
   * the factory's 0 ("not turned yet") also means down. In WORLD terms (y
   * grows up) down is -y. Read as radians, 90 meant 90 radians - nowhere near
   * a quarter turn - which is how a free support ended up drawn on its side.
   */
  const cases = [
    [0, { x: 0, y: -1 }],
    [90, { x: 0, y: -1 }],
    [180, { x: -1, y: 0 }],
    [270, { x: 0, y: 1 }],
  ];

  for (const [degrees, expected] of cases) {
    const support = ds.geometryFactories["pin-support"]({ x: 40, y: 40 });
    support.geometry.orientation = degrees;

    const frame = frames.supportFrameFor(support, []);
    const out = frames.freeSupportOut(support.geometry);

    assert.ok(
      Math.abs(out.x - expected.x) < 1e-6 &&
        Math.abs(out.y - expected.y) < 1e-6,
      `${degrees} degrees should point to (${expected.x}, ${expected.y}), got (${out.x}, ${out.y})`,
    );
    assert.ok(
      Math.abs(frame.out.x - expected.x) < 1e-6 &&
        Math.abs(frame.out.y - expected.y) < 1e-6,
      `support frame for ${degrees} degrees matches the expected direction`,
    );
  }
});
