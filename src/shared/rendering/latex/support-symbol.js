/*
 * ============================================================
 * THE SUPPORT SYMBOLS, IN ONE LOCAL FRAME
 * ============================================================
 *
 * THIS MODULE IS THE SINGLE DEFINITION OF WHAT A SUPPORT LOOKS LIKE.
 *
 * Both renderers read it - the canvas painter (`rendering/symbol-render.js`)
 * and the TikZ writer (`latex/source-writers/statics.js`) - so the sheet and
 * its generated source cannot draw two different symbols. They did: the writer
 * drew a triangle 8 units tall where the canvas drew 18, one of them was turned
 * a quarter turn, and a hatch loop overshot its own wall.
 *
 * ============================================================
 * THE LOCAL FRAME
 * ============================================================
 *
 * Every support is described in its OWN 2-D frame, in units of `size`:
 *
 *      +u   "outward"  - away from the member, in the direction the ground
 *                        faces. The symbol hangs along +u.
 *      +v   "across"   - along the member.
 *      origin (0,0)    - THE CONTACT POINT. On an attached support this is the
 *                        member's FACE, on the side the symbol hangs.
 *
 * So (u,v) = (0,0) is the point that touches the beam, +u is downwards into the
 * symbol, and the ground is at the largest u. The caller turns this into world
 * coordinates with the member's own outward normal; this module never sees a
 * world coordinate, a screen direction or a zoom.
 *
 * THAT IS WHAT MAKES "DEFAULT ORIENTATION IS CORRECT" TRUE BY CONSTRUCTION.
 * The triangle is written with its apex at u=0 and its base at u=size, so it
 * points back at the member for ANY member attitude - there is no rotation to
 * apply afterwards, and no 90-degree correction to forget.
 *
 * Every symbol answers `{ lines, polygons, circles }`:
 *
 *   lines      [ { from: {u,v}, to: {u,v}, weight? } ]   weight is a pen
 *              fraction of the feature's own line width
 *   polygons   [ { points: [{u,v}...], closed } ]
 *   circles    [ { centre: {u,v}, radius } ]
 *
 * The canvas strokes them and the writer emits them as TikZ, so there is one
 * list of shapes and two ways of drawing it - not two drawings.
 */

/*
 * THE DEFAULT SIZE: the apex-to-base distance of the triangle, in MODEL units
 * (one unit is one paper millimetre). What the Features tab's Size row and the
 * support's one handle state.
 */
export const SUPPORT_DEFAULT_SIZE = 9;

/* The range a stored support size is held to, in model units. */
export const SUPPORT_MIN_SIZE = 4;
export const SUPPORT_MAX_SIZE = 40;

/*
 * A SUPPORT'S APEX SITS ON THE MEMBER'S FACE - NO CLEARANCE.
 *
 * `supportPlacement` puts a symbol's render point half the member's depth out
 * from the centreline, which IS the member's face. The apex touches that face
 * exactly, so a support reads as standing on the body rather than floating a
 * gap below it. The value was 2, and the apex was stepped back by it, leaving a
 * visible gap between the triangle and the member it supports.
 */
export const SUPPORT_FACE_CLEARANCE = 0;

/*
 * ============================================================
 * THE PROPORTIONS
 * ============================================================
 *
 * All as fractions of `size`, so a support drawn twice as large is twice as
 * large in every part and its shape never changes. The numbers are the
 * conventional symbols at the default size of 9:
 *
 *   triangle     9 tall, 8 wide at its base
 *   ground       10 long, just below the base
 *   hatch        6 ticks, 2.5 long, leaning outwards
 *   rollers      2 wheels of radius 2.5, side by side, under the triangle
 *   smooth       a palm of radius 4, its top on the face
 *   fixed wall   16 tall, hatching 6 deep on the far side
 */
export const SUPPORT_PROPORTIONS = Object.freeze({
  /* The triangle: width at the base, either side of the axis. */
  baseHalfWidth: 4 / 9,

  /* How far below the triangle's base the ground line sits. */
  groundGap: 0.6 / 9,

  /* Half the ground line's length. */
  groundHalfLength: 5 / 9,

  /* Hatching: how many ticks, how long, and how far below the ground. */
  hatchCount: 4,
  hatchLength: 2.2 / 9,
  hatchDrop: 1.6 / 9,
  hatchInset: 0.9 / 9,

  /* A roller's two wheels: radius, and how far apart their centres sit. */
  rollerRadius: 2.5 / 9,
  rollerSpacing: 5 / 9,
  rollerGap: 0.35 / 9,

  /* A smooth support: the palm's radius and the wall it rests against. */
  smoothRadius: 4 / 9,
  smoothWallLength: 9 / 9,
  smoothWallOffset: 0.8 / 9,
  smoothWallThickness: 1.2 / 9,

  /* A fixed support: wall half-length, hatch depth and hatch count. */
  fixedWallHalfLength: 8 / 9,
  fixedHatchLength: 5 / 9,
  fixedHatchCount: 5,

  /* The pen of the hatching, as a fraction of the feature's own width. */
  hatchPen: 0.55,
});

/* A stored support's size, or the conventional one when it has none. */
export function drawnSupportSize(value) {
  const size = Number(value);

  return Number.isFinite(size) && size > 0 ? size : SUPPORT_DEFAULT_SIZE;
}

/* Hold a size a student typed or dragged into the drawable range. */
export function clampSupportSize(value) {
  const size = Number(value);

  if (!Number.isFinite(size) || size <= 0) {
    return SUPPORT_DEFAULT_SIZE;
  }

  return Math.min(SUPPORT_MAX_SIZE, Math.max(SUPPORT_MIN_SIZE, size));
}

/*
 * ============================================================
 * THE FOUR SYMBOLS
 * ============================================================
 *
 * `supportSymbol(type, size)` answers the shapes of one support in its local
 * frame, in model units. It is the ONLY place a support's geometry is written
 * down.
 */
export function supportSymbol(type, sizeValue = SUPPORT_DEFAULT_SIZE) {
  const size = drawnSupportSize(sizeValue);
  const at = (factor) => size * factor;
  const p = SUPPORT_PROPORTIONS;

  const lines = [];
  const polygons = [];
  const circles = [];

  /* A ground line, with its hatching, centred on the support's axis. */
  const ground = (u) => {
    const half = at(p.groundHalfLength);

    lines.push({
      from: { u, v: -half },
      to: { u, v: half },
      weight: 1,
    });

    const count = p.hatchCount;
    const span = half * 2 - at(p.hatchInset) * 2;
    const length = at(p.hatchLength);
    const drop = at(p.hatchDrop);
    const left = -half + at(p.hatchInset);

    for (let index = 0; index <= count; index += 1) {
      const v = left + (span * index) / count;

      /* Every tick leans the same way, and they all hang BELOW the ground. */
      lines.push({
        from: { u, v },
        to: { u: u + drop, v: v + length },
        weight: p.hatchPen,
      });
    }
  };

  if (type === "fixed-support") {
    /*
     * A WALL AT THE MEMBER'S THICKNESS-END FACE.
     *
     * The wall runs ACROSS the member at the contact point - u = 0, which the
     * caller puts at the centre of the beam's end cap - along `v` (the beam's
     * thickness), and its hatching stands on the far side, AWAY from the
     * member, along `+u`. The caller derives `out` from the beam and the end
     * the support is built into, so one drawing serves a left end, a right end
     * and any beam attitude: the whole symbol is simply turned about its
     * contact point.
     */
    /*
     * THE SYMBOL IS RIGID: the wall's half-length is its own proportion of
     * `size`, exactly as every other shape in this module is. It is NOT the
     * member's depth - stretching it to the beam would compress the whole
     * symbol to a thin bar on a slim beam and is a resizing of the student's
     * support, not a rotation of it.
     *
     * The symbol is placed on the member's THICKNESS-END FACE by the caller
     * (`supportPlacement`), which puts the contact point on the cap centre and
     * points `+u` away from the body; only the wall's POSITION and TURN change
     * with the beam, never its length.
     */
    const half = at(p.fixedWallHalfLength);

    lines.push({
      from: { u: 0, v: -half },
      to: { u: 0, v: half },
      weight: 1,
    });

    const count = p.fixedHatchCount;
    const length = at(p.fixedHatchLength);

    for (let index = 0; index <= count; index += 1) {
      const v = -half + ((half * 2) / count) * index;

      lines.push({
        from: { u: 0, v },
        to: { u: length, v: v + length },
        weight: p.hatchPen,
      });
    }

    return { lines, polygons, circles };
  }

  if (type === "smooth-support") {
    /*
     * A ROUNDED CONTACT, AND THE SMOOTH SURFACE IT RESTS AGAINST.
     *
     * The palm's TOP touches the member: its centre is one radius out along
     * +u. The wall runs along the member, tangent to the palm at its FAR side
     * (u = 2r), so the two touch without intersecting, and the tick below
     * marks the wall itself.
     *
     * THERE IS NO LINE THROUGH THE CENTRE. The old symbol drew a 16-unit bar
     * straight across a 4-unit ring - the stray line the sheet showed.
     */
    const radius = at(p.smoothRadius);
    const wallU = radius * 2;
    const wallHalf = at(p.smoothWallLength) / 2;

    circles.push({ centre: { u: radius, v: 0 }, radius });

    /* The surface the palm touches: tangent to it, running across the symbol. */
    lines.push({
      from: { u: wallU, v: -wallHalf },
      to: { u: wallU, v: wallHalf },
      weight: 1,
    });

    /* A short thickening of the wall, so it reads as a surface rather than a tick. */
    lines.push({
      from: { u: wallU, v: -wallHalf },
      to: { u: wallU + at(p.smoothWallThickness), v: -wallHalf },
      weight: p.hatchPen,
    });
    lines.push({
      from: { u: wallU, v: wallHalf },
      to: { u: wallU + at(p.smoothWallThickness), v: wallHalf },
      weight: p.hatchPen,
    });

    /* The ground it stands on. */
    ground(wallU + at(p.smoothWallThickness));

    return { lines, polygons, circles };
  }

  /*
   * PIN AND ROLLER SHARE THE TRIANGLE.
   *
   * The apex is the contact point - u = 0 - and the base is one `size` out, so
   * the triangle points back at the member. Its base is HORIZONTAL in the local
   * frame, which becomes "parallel to the member" in world terms, and its two
   * bottom vertices are symmetric about the axis.
   */
  const halfWidth = at(p.baseHalfWidth);

  polygons.push({
    points: [
      { u: 0, v: 0 },
      { u: size, v: halfWidth },
      { u: size, v: -halfWidth },
    ],
    closed: true,
  });

  if (type === "roller-support") {
    /*
     * TWO WHEELS, SIDE BY SIDE, UNDER THE TRIANGLE'S BASE.
     *
     * Their centres sit on one line ACROSS the symbol - symmetric about the
     * axis - so they are never stacked. The ground clears them by `rollerGap`.
     */
    const radius = at(p.rollerRadius);
    const spacing = at(p.rollerSpacing);
    const centreU = size + radius;

    circles.push({ centre: { u: centreU, v: -spacing / 2 }, radius });
    circles.push({ centre: { u: centreU, v: spacing / 2 }, radius });

    ground(centreU + radius + at(p.rollerGap));

    return { lines, polygons, circles };
  }

  /* A pin: the triangle's base rests on its own ground line. */
  ground(size + at(p.groundGap));

  return { lines, polygons, circles };
}

/*
 * THE SYMBOL'S EXTENT ALONG `u`, for bounds: how far the ink reaches from the
 * contact point. Measured from the shapes themselves, so a new part of a symbol
 * cannot be forgotten here.
 */
export function supportReach(type, sizeValue) {
  const { lines, polygons, circles } = supportSymbol(type, sizeValue);

  let reach = 0;

  const consider = (u) => {
    if (Number.isFinite(u)) {
      reach = Math.max(reach, u);
    }
  };

  lines.forEach((line) => {
    consider(line.from.u);
    consider(line.to.u);
  });

  polygons.forEach((polygon) =>
    polygon.points.forEach((point) => consider(point.u)),
  );

  circles.forEach((circle) => consider(circle.centre.u + circle.radius));

  return reach;
}

/*
 * A SUPPORT'S SYMBOL PROPORTIONS, read by the older callers that still ask for
 * a single figure. Kept because the Fit bounds and the source writer both
 * measure a support from it.
 */
export const SUPPORT_SIZE = 4;
export const SUPPORT_GROUND = 9;
