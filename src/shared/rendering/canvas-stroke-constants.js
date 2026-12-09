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
/*
 * ============================================================
 * THE CONVERSION, RE-DERIVED FROM THE COMPILED PICTURE
 * ============================================================
 *
 * MEASURED, not assumed. The reported beam writes `line width=0.4335pt` and
 * compiles to
 *
 *     <svg width="543.316" viewBox="-72 -72 407.487 ...">
 *       <path stroke-width=".433" d="M-72.053-72.053H335v29.604H-72.053Z"/>
 *
 * The picture's user unit is ONE POINT: its 143.0636 mm beam is 407.055 units
 * (x 2.845), and its 0.4335 pt stroke is 0.433 units - no unit suffix, so SVG
 * reads it in the same space as the geometry. The root is `width="543.316"`
 * for a `viewBox` of 407.487, so ONE USER UNIT IS 0.75 CSS PX (96/128), and a
 * point is therefore 0.75 px on that page.
 *
 * A DAETUM DRAWING IS AUTHORED IN MILLIMETRES - 143.0636 units is 143.0636 mm,
 * which is what makes `[x=1mm, y=1mm]` the right picture for it. So:
 *
 *     model lineWidth (mm) x 72.27 / 25.4 = print points
 *
 * THE TWO SCALES ARE DIFFERENT AND BOTH WERE LOST.
 *
 * `72.27 / 25.4` is 2.845: one millimetre of paper is 2.845 points. It was
 * removed from this module on the grounds of being "a spurious tenth", and the
 * factor was set to 1 - which made the source state a 0.5 mm pen as 0.5 pt,
 * 2.845 times thinner than the beam it describes. The screen side then kept
 * the same 1, writing the pt number into a space where it is a CSS pixel, and
 * multiplied by the camera's 3.78 px per unit on top.
 *
 * The beam's stroke was 94.9x too heavy on the sheet and 2.845x too light in
 * the source, at the same time, for the same reason: nobody had written down
 * which unit each side was stating.
 */
export const POINTS_PER_MM = 72.27 / 25.4;

/* One unit of `lineWidth` - which is one drawing millimetre - in points. */
export const POINTS_PER_LINE_WIDTH = POINTS_PER_MM;

/*
 * HOW MANY CSS PIXELS ONE POINT OF PAPER IS ON THE PICTURE'S PAGE.
 *
 * 96 CSS px to the inch over 72.27 pt to the inch. It is the page scale the
 * compiled SVG is published at (`width / viewBox`), and it is what turns the
 * picture's pt stroke into the px the Drawing Space paints.
 */
export const PX_PER_POINT = 96 / 72.27;

/*
 * THE CANVAS'S CSS-PIXEL WIDTH FOR ONE UNIT OF `lineWidth`.
 *
 * One drawing millimetre, in paper points, in page pixels - the same three
 * steps the source takes, so the sheet and its picture weigh the same. The
 * camera then paints this as a DRAWING LENGTH (`zoom` times), which is why a
 * pen keeps its proportion to the geometry at every magnification.
 */
export const SCREEN_PIXELS_PER_LINE_WIDTH = POINTS_PER_LINE_WIDTH * PX_PER_POINT;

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
   * THE PAGE SCALE, applied once: the picture states its stroke in POINTS, and
   * the page the picture is published at is 96 px to the inch. A 2 pt rule is
   * 2.657 px on that page - not 2 px, which is what a 1:1 reading assumed.
   */
  return Math.max(MIN_SCREEN_STROKE_PX, width * PX_PER_POINT);
}

export default {
  POINTS_PER_MM,
  POINTS_PER_LINE_WIDTH,
  PX_PER_POINT,
  SCREEN_PIXELS_PER_LINE_WIDTH,
  MIN_SCREEN_STROKE_PX,
  screenWidthOfPrintPoints,
};
