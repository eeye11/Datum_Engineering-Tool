/*
 * ============================================================
 * HOW WIDE A STROKE IS SHOWN, AND HOW WIDE IT IS WRITTEN
 * ============================================================
 *
 * ============================================================
 * ONE NUMBER, IN ONE UNIT: A POINT OF PAPER
 * ============================================================
 *
 * These two constants used to disagree with the drawing's own unit. The canvas
 * converted a line weight with a flat 2.4 PIXELS per unit, and the generator
 * wrote 2.4 POINTS per unit - two different lengths, chosen by eye - so a line
 * was one weight on the sheet and another in its own source. One unit of
 * `lineWidth` is now ONE TENTH OF A MILLIMETRE of ink, and both sides convert
 * it the same way:
 *
 *     points = lineWidth x POINTS_PER_LINE_WIDTH        (the source)
 *     pixels = points x 96/72                           (one CSS pixel per 0.75 pt)
 *
 * `POINTS_PER_LINE_WIDTH` is therefore a LENGTH OF PAPER, not a screen figure -
 * which is what makes the sheet and the compiled picture the same drawing.
 *
 * `tikz-style.js` imports the same value, so there is one statement of it.
 */
export const POINTS_PER_LINE_WIDTH = 0.1 * (72.27 / 25.4);

/*
 * THE CANVAS'S PIXEL WIDTH FOR ONE UNIT OF `lineWidth`.
 *
 * A CSS pixel is 1/96 inch and a point is 1/72, so there are 4/3 of them per
 * point. This is that conversion of the paper width above.
 */
export const SCREEN_PIXELS_PER_LINE_WIDTH = POINTS_PER_LINE_WIDTH * (96 / 72);

/* The smallest stroke the sheet paints, so a hairline is still visible. */
export const MIN_SCREEN_STROKE_PX = 0.5;

/*
 * So the constants live in this leaf module, which both sides import:
 *
 *     screen-side   `canvas-render.js`   - print points -> screen pixels
 *     source-side   `tikz-style.js`      - lineWidth   -> print points
 *
 * A leaf with no imports on purpose: the source writers are loaded outside a
 * browser by the tests, and reaching into the canvas renderer for a constant
 * would drag the whole renderer - and its DOM - with them.
 */

/* The model's screen scale: one unit of `lineWidth`, in drawing units. */
/* (kept as a named export so callers can compare the two scales) */

/*
 * The print width, in points, that the canvas shows at the given screen width.
 *
 * Used by the canvas when it adopts a compiled picture: the picture states its
 * strokes in points, the sheet needs them in screen pixels, and this is the ONE
 * conversion between the two. The generator writes `screenWidthOfPrintPoints`'s
 * inverse, so a stroke round-trips unchanged.
 */
export function screenWidthOfPrintPoints(printPoints) {
  const width = Number(printPoints);

  if (!Number.isFinite(width) || width <= 0) {
    return MIN_SCREEN_STROKE_PX;
  }

  /*
   * The inverse of `printPointsOfLineWidth` (tikz-style.js):
   *
   *     print width = lineWidth x SCREEN_PIXELS_PER_LINE_WIDTH  (pt)
   *     screen px   = print width                               (px)
   *
   * The two are the same number, which is the point: a stroke is one width,
   * stated in the unit appropriate to where it is shown.
   */
  return Math.max(MIN_SCREEN_STROKE_PX, width);
}

export default {
  SCREEN_PIXELS_PER_LINE_WIDTH,
  MIN_SCREEN_STROKE_PX,
  screenWidthOfPrintPoints,
};
