/*
 * ============================================================
 * ENGINEERING LETTERING - THE DEFAULTS EVERY PIECE OF TEXT STARTS FROM
 * ============================================================
 *
 * ISO 3098-1:2015 ("Technical product documentation - Lettering - Part 1:
 * Currently used character sets") and its CAD companion ISO 3098-5:1997
 * ("... Part 5: CAD lettering of the Latin alphabet, numerals and marks") are
 * the basis for how technical text is normally set:
 *
 *   - UPRIGHT (vertical) lettering by default; sloping lettering is the
 *     exception a draughtsman asks for, never the starting point.
 *   - The CAD font family (Type A/B, the CB variant for CAD) - a plain,
 *     monoline sans-serif with no decorative styling, normal weight and
 *     consistent character proportion and spacing.
 *   - Lettering sizes taken from the standard's height series. Ordinary
 *     annotation (and dimension text) is 2.5 mm; headings and prominent
 *     identifiers are one step up the series at 3.5 mm.
 *   - Line spacing of h + 2d = 1.4 h between lines of the same lettering,
 *     which is what keeps blocks of text legible at drawing scale.
 *
 * TWO THINGS THIS MODULE IS CAREFUL ABOUT
 * ---------------------------------------
 * 1. THE SIZES ARE DRAWING UNITS, NOT SCREEN PIXELS. A height here is a real
 *    millimetre on paper. The canvas converts it to screen pixels through the
 *    camera (so it grows with the zoom, like the geometry it annotates), and
 *    the source writer states it in the same millimetres - which is what makes
 *    the Drawing Space and the compiled TikZ agree.
 *
 * 2. THESE ARE DEFAULTS ONLY. Every value below is what a NEW piece of text
 *    starts with. A drawing saved before this existed keeps the size and look
 *    it was given (see `note-text-style.js`'s migration), and any student can
 *    override every one of these from the Features tab.
 *
 * All measurements are in DRAWING UNITS - DAETUM's model unit, which is one
 * paper millimetre.
 */

/*
 * THE ISO HEIGHT SERIES (ISO 3098-1), in millimetres.
 *
 * `ordinary` is the standard annotation height - dimensions, labels, notes
 * written as ordinary lettering. `heading` is the step above it, used for a
 * prominent identifier or a heading in the same drawing.
 */
export const ISO_LETTERING_HEIGHTS = Object.freeze([
  1.8, 2.5, 3.5, 5, 7, 10, 14, 20,
]);

export const ISO_ORDINARY_TEXT_HEIGHT = 2.5;
export const ISO_HEADING_TEXT_HEIGHT = 3.5;

/* The legal drawing-unit range for an editable height (mm on paper). */
export const TEXT_HEIGHT_MIN = 0.5;
export const TEXT_HEIGHT_MAX = 50;
export const TEXT_HEIGHT_STEP = 0.25;

/*
 * LINE SPACING (ISO 3098-1 §4): the distance between baselines of consecutive
 * lines of the same lettering is h + 2d = 1.4 h, and a paragraph's spacing is
 * 1.4 times that (1.96 h, conventionally written 2 h). DAETUM's renderer
 * multiplies the font height by `lineSpacing`, so the standard's 1.4 h figure
 * is expressed here directly in those terms.
 */
export const ISO_LINE_SPACING = 1.4;
export const ISO_PARAGRAPH_SPACING = 1.4 * 1.4;

/*
 * THE TYPE CB VERTICAL FACE.
 *
 * A browser cannot load an ISO bracket font on demand everywhere, so the face
 * is expressed as a lettering STYLE the renderer understands:
 *
 *   family   - a plain monoline sans: Arial (a metrically close stand-in for
 *              the ISO CB glyph set) is the first choice, with system sans
 *              fallbacks after it.
 *   upright  - vertical lettering (rotation 0, no slant).
 *   weight   - normal. "Consistent character proportions" is what a normal
 *              weight monoline sans gives; bold is the student's own choice.
 *   style    - normal (no italic). Italic is the student's own choice.
 */
export const ISO_TYPE_CB_VERTICAL = Object.freeze({
  fontFace: "CB_VERTICAL",
  label: "ISO Type CB (vertical)",
  fontFamily: "Arial",
  fontStack: 'Arial, Helvetica, "Liberation Sans", sans-serif',
  upright: true,
  italic: false,
  bold: false,
  letterSpacing: 0,
});

/*
 * HIGH-CONTRAST INK.
 *
 * Technical lettering is black on paper. The canvas resolves a theme's own ink
 * for ordinary drawing features, but text must stay readable against the
 * drawing background in either theme, so a text object states its own colour -
 * black by default - rather than inheriting a theme-dependent one.
 */
export const ISO_TEXT_COLOUR = "#000000";

/*
 * THE FORMAT THE BINDING USES IN GENERATED TikZ.
 *
 * `\\sffamily` (the sans family) with no series/shape change is the upright,
 * normal-weight Type CB look. These names are what the source writer writes
 * beside `\\fontsize{...}` so the compiled picture matches the sheet.
 */
export const ISO_TEX_FONT = "\\sffamily";

/* Clamp an editable height into the legal range, in drawing units. */
export function clampTextHeight(value, fallback = ISO_ORDINARY_TEXT_HEIGHT) {
  const height = Number(value);

  if (!Number.isFinite(height) || height <= 0) {
    return fallback;
  }

  return Math.min(TEXT_HEIGHT_MAX, Math.max(TEXT_HEIGHT_MIN, height));
}

/*
 * The nearest height on the standard series - for a control that offers the
 * "step up / step down" of the standard's ladder rather than an arbitrary nudge.
 */
export function nearestIsoHeight(value) {
  const height = clampTextHeight(value);
  let best = ISO_LETTERING_HEIGHTS[0];

  for (const candidate of ISO_LETTERING_HEIGHTS) {
    if (Math.abs(candidate - height) < Math.abs(best - height)) {
      best = candidate;
    }
  }

  return best;
}

/*
 * THE ONE DEFAULT STYLE for a piece of ordinary engineering text.
 *
 * Kept here (and not in the note style module) so the canvas, the source
 * writer and the Features tab all read ONE statement of the default. It is
 * intentionally plain: no background, no underline, no indent, left aligned -
 * the standard's own starting point.
 */
export function isoDefaultTextStyle(overrides = {}) {
  return {
    fontFamily: ISO_TYPE_CB_VERTICAL.fontFamily,
    fontFace: ISO_TYPE_CB_VERTICAL.fontFace,
    height: ISO_ORDINARY_TEXT_HEIGHT,
    bold: false,
    italic: false,
    underline: false,
    align: "left",
    rotation: 0,
    lineSpacing: ISO_LINE_SPACING,
    stroke: ISO_TEXT_COLOUR,
    indent: 0,
    background: false,
    backgroundColour: "#ffffff",
    padding: 0,
    ...overrides,
  };
}

const engineeringLettering = {
  ISO_LETTERING_HEIGHTS,
  ISO_ORDINARY_TEXT_HEIGHT,
  ISO_HEADING_TEXT_HEIGHT,
  TEXT_HEIGHT_MIN,
  TEXT_HEIGHT_MAX,
  TEXT_HEIGHT_STEP,
  ISO_LINE_SPACING,
  ISO_PARAGRAPH_SPACING,
  ISO_TYPE_CB_VERTICAL,
  ISO_TEXT_COLOUR,
  ISO_TEX_FONT,
  clampTextHeight,
  nearestIsoHeight,
  isoDefaultTextStyle,
};

export default engineeringLettering;
