/*
 * ============================================================
 * HOW WIDE A STROKE IS SHOWN, AND HOW WIDE IT IS WRITTEN
 * ============================================================
 *
 * ============================================================
 * ONE NUMBER, IN ONE UNIT: THE CANVAS PEN
 * ============================================================
 *
 * One unit of `lineWidth` is ONE DRAWING UNIT of pen - the width the overlay
 * paints it and the width the source states. The canvas never converts a line
 * weight through the paper's millimetre scale (it paints `lineWidth` units of
 * ink directly), so there is no paper length to convert to here. Stating it as
 * `0.1 x (72.27 / 25.4)` made the generated source ten times thinner than the
 * pen on the sheet - the `line width=0.1423pt` against a stroke the canvas drew
 * 1.9 units wide.
 *
 * `tikz-style.js` holds the same value, so there is one statement of it.
 */
export const POINTS_PER_LINE_WIDTH = 1;

/*
 * THE CANVAS'S PIXEL WIDTH FOR ONE UNIT OF `lineWidth`.
 *
 * One drawing unit of pen, and the overlay paints it directly - no further
 * scale, because the canvas does not express a pen in paper points.
 */
export const SCREEN_PIXELS_PER_LINE_WIDTH = POINTS_PER_LINE_WIDTH;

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
