const test = require("node:test");
const assert = require("node:assert/strict");

/*
 * A FIXED support stands on the member's THICKNESS-END FACE, turned as one
 * rigid symbol: its contact point is the centre of the end cap, `out` (the
 * hatching) runs away from the body along the member's axis, and `across` (the
 * wall) runs along the member's normal - across the cap.
 *
 * The symbol itself is not moved, resized, compressed or relocated to the
 * member's midpoint: only its position on the cap and its turn come from the
 * beam.
 */
test("fixed walls sit on the member's thickness-end face, turned about their contact", async () => {
  const { default: frames } =
    await import("../src/shared/geometry/body-frames.js");

  for (const end of [
    { x: 100, y: 0 },
    { x: 60, y: 80 },
  ]) {
    const start = { x: 0, y: 0 };
    const beam = { type: "beam", geometry: { start, end } };
    const frame = frames.frameOf(beam);

    for (const [attachment, sign] of [
      [{ x: end.x * 0.1, y: end.y * 0.1 }, -1],
      [{ x: end.x * 0.9, y: end.y * 0.9 }, 1],
    ]) {
      const placement = frames.supportPlacement(beam, attachment, false, {
        fixed: true,
      });
      const cap = sign < 0 ? frame.start : frame.end;

      /* The attachment stays where the user pinned it. */
      assert.deepEqual(placement.attachment, attachment);

      /* The contact point is the centre of the thickness-end cap. */
      assert.ok(
        Math.abs(placement.render.x - cap.x) < 1e-9 &&
          Math.abs(placement.render.y - cap.y) < 1e-9,
        "the contact sits on the end cap",
      );

      /*
       * The hatching runs AWAY from the body, past that end: `out` is the
       * member's tangent multiplied by the outward sign.
       */
      assert.ok(
        Math.abs(placement.axis.x - frame.tangent.x * sign) < 1e-9 &&
          Math.abs(placement.axis.y - frame.tangent.y * sign) < 1e-9,
        "the hatching points away from the body along the member",
      );

      /* The wall spans the member's normal - across its cap. */
      const along =
        placement.across.x * frame.tangent.x +
        placement.across.y * frame.tangent.y;
      assert.ok(
        Math.abs(along) < 1e-9,
        "the wall is across the member, not along it",
      );
      assert.ok(
        Math.abs(Math.hypot(placement.across.x, placement.across.y) - 1) < 1e-9,
        "the wall's direction is a unit vector",
      );

      /* The stored orientation (a screen-frame turn) still faces out. */
      const dot =
        Math.cos(placement.orientation) * end.x +
        Math.sin(placement.orientation) * end.y;
      assert.ok(
        dot * sign > 0,
        "hatching points into the wall, away from the span",
      );
    }
  }
});

test("the fixed support is never relocated to the midpoint or resized to the beam", async () => {
  const { default: frames } =
    await import("../src/shared/geometry/body-frames.js");
  const { supportSymbol, SUPPORT_DEFAULT_SIZE } =
    await import("../src/shared/rendering/latex/support-symbol.js");

  const beam = {
    type: "beam",
    geometry: { start: { x: 0, y: 0 }, end: { x: 140, y: 0 }, depth: 12 },
  };
  const placement = frames.supportPlacement(beam, { x: 140, y: 0 }, false, {
    fixed: true,
  });

  /* On the cap at the end - not halfway along the beam. */
  assert.ok(
    Math.abs(placement.render.x - 140) < 1e-9,
    `contact x ${placement.render.x}`,
  );
  assert.ok(
    Math.abs(placement.render.y - 0) < 1e-9,
    `contact y ${placement.render.y}`,
  );

  /*
   * THE SYMBOL IS RIGID. Its wall half-length and hatch count are their own
   * proportions of `size`, whatever the beam's depth - a thin beam does not
   * compress the support.
   */
  const symbol = supportSymbol("fixed-support", SUPPORT_DEFAULT_SIZE);

  const wall = symbol.lines[0];
  const wallLength = Math.abs(wall.to.v - wall.from.v);

  assert.ok(
    Math.abs(wallLength - (SUPPORT_DEFAULT_SIZE * 16) / 9) < 1e-9,
    `the wall keeps its own length (${wallLength}), not the beam's depth`,
  );

  assert.equal(
    symbol.lines.length,
    1 + 6,
    "one wall line plus six hatch ticks (five intervals), as the symbol always had",
  );
});
