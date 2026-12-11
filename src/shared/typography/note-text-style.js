/*
 * Whole-note typography shared by the canvas, editor, and document export.
 *
 * A NOTE'S SIZE IS A CANVAS FONT SIZE - a screen pixel size from the shared
 * typography system - not a paper point size and not a viewport function. This
 * module is the note-shaped view of that system: it adds the note's own family,
 * weight, alignment and indent to the shared size rules, so the canvas, the
 * in-place editor and the source writer all lay the same words out the same way.
 */
import {
  CANVAS_FONT_STACK,
  DEFAULT_CANVAS_FONT_PX,
  FONT_PX_MAX,
  FONT_PX_MIN,
  LINE_SPACING,
  fontSizeOf,
  textHeightEstimate,
  textWidthEstimate,
} from "./canvas-typography.js";
import {
  ISO_LINE_SPACING,
  ISO_ORDINARY_TEXT_HEIGHT,
  ISO_TEXT_COLOUR,
  TEXT_HEIGHT_MAX,
  TEXT_HEIGHT_MIN,
} from "./engineering-lettering.js";

export const NOTE_FONTS = [
  { value: "Arial", label: "Arial (sans serif)" },
  { value: "Times New Roman", label: "Times New Roman (serif)" },
  { value: "Courier New", label: "Courier New (monospace)" },
];
const clamp = (value, fallback, min, max) =>
  Number.isFinite(Number(value))
    ? Math.min(max, Math.max(min, Number(value)))
    : fallback;
export function noteTextStyle(style = {}) {
  const hasHeight = Number.isFinite(Number(style?.height)) && Number(style?.height) > 0;

  return {
    fontFamily: NOTE_FONTS.some((font) => font.value === style.fontFamily)
      ? style.fontFamily
      : "Arial",
    /*
     * ========================================================
     * THE HEIGHT IS A DRAWING-UNIT SIZE (a paper millimetre)
     * ========================================================
     *
     * `height` is the ISO lettering size - 2.5 mm for ordinary annotation, 3.5
     * mm for a heading - and it is what the canvas converts through the camera
     * and the source writer states in millimetres, so the sheet and the compiled
     * figure agree and the text scales with the drawing.
     *
     * `fontSize` (the on-screen pixel size) is still resolved, but only as the
     * LEGACY value: a drawing saved before the height model existed carries it,
     * and it is carried over unchanged so that old text opens exactly as it was
     * drawn. A new object stores `height` and takes it from there.
     */
    height: hasHeight ? clampHeight(style.height) : null,
    /*
     * THE SHARED SIZE RULES, not a second copy of them. `fontSizeOf` clamps
     * into the canvas typography range and answers the 16 px default for an
     * absent or broken value - so a note and a label cannot disagree about
     * what "no size set" means, and the old 12 px floor that quietly
     * promoted a dimension's 11 pt to 12 is gone with it.
     */
    fontSize: fontSizeOf(style?.fontSize, DEFAULT_CANVAS_FONT_PX),
    bold: style.bold === true,
    italic: style.italic === true,
    underline: style.underline === true,
    align: ["left", "center", "right"].includes(style.align)
      ? style.align
      : "left",
    indent: clamp(style.indent ?? 0, 0, 0, 1000),
    lineSpacing: clamp(style.lineSpacing ?? LINE_SPACING, LINE_SPACING, 1, 3),

    /*
     * ========================================================
     * THE REST OF THE SHARED TEXT STYLE
     * ========================================================
     *
     * Rotation, a background fill and its padding are part of ONE style model,
     * read by the canvas, the in-place editor, the Properties sidebar and the
     * source writer - so none of them can hold a different opinion about how a
     * piece of text looks.
     *
     * A TRANSPARENT BACKGROUND IS THE DEFAULT, deliberately: a white rectangle
     * behind every note would be a change to the drawing nobody asked for. A
     * fill appears only when the student enables one.
     */
    rotation: clamp(style.rotation ?? 0, 0, -360, 360),
    background: style.background === true,
    backgroundColour:
      /^#[0-9a-f]{6}$/i.test(String(style.backgroundColour || ""))
        ? style.backgroundColour
        : "#ffffff",
    padding: clamp(style.padding ?? 0, 0, 0, 100),

    /* THE LETTERING'S INK - black unless the student chooses otherwise. */
    stroke: /^#[0-9a-f]{6}$/i.test(String(style.stroke || ""))
      ? style.stroke
      : ISO_TEXT_COLOUR,
  };
}

function clampHeight(value) {
  return Math.min(
    TEXT_HEIGHT_MAX,
    Math.max(TEXT_HEIGHT_MIN, Number(value)),
  );
}

/*
 * ========================================================
 * A STYLE'S TYPE HEIGHT, IN DRAWING UNITS
 * ========================================================
 *
 * THE HEIGHT A PIECE OF TEXT IS SET AT, for any caller that draws or measures
 * it: the stored `height` when there is one, otherwise the legacy `fontSize`
 * converted from canvas pixels into drawing units (one pixel is one paper
 * millimetre here - the calibration the source generator uses), otherwise the
 * ISOLS ordinary height.
 *
 * One function, so the canvas, the editor, the bounds and the writer cannot
 * disagree about how tall a note is.
 */
export function textHeightOf(style = {}, fallback = ISO_ORDINARY_TEXT_HEIGHT) {
  const height = Number(style?.height);

  if (Number.isFinite(height) && height > 0) {
    return clampHeight(height);
  }

  const pixels = Number(style?.fontSize);

  if (Number.isFinite(pixels) && pixels > 0) {
    return clampHeight(pixels);
  }

  return clampHeight(fallback);
}

/*
 * THE PIXELS A NOTE IS DRAWN AT, AT THE CURRENT ZOOM.
 *
 * A DRAWING-UNIT HEIGHT BECOMES SCREEN PIXELS through the camera, so a 2.5 mm
 * lettering is `2.5 x BASE_PIXELS_PER_UNIT x zoom` pixels - it grows and shrinks
 * with the drawing it annotates, exactly like a beam's depth or a support's
 * size, instead of staying put while the geometry magnifies.
 *
 * A LEGACY OBJECT KEEPS ITS OWN LOOK. A drawing saved before the height model
 * carries only `fontSize`, whose first pixel is a screen pixel at 100%; its raw
 * value is therefore returned unscaled, so old text opens exactly as it was
 * drawn rather than being re-interpreted as millimetres.
 */

/*
 * THE POINT SIZES THE SIZE CONTROL OFFERS.
 *
 * A complete, practical ladder rather than a free number field alone: the list
 * is the fast path, and a typed value is still accepted exactly as given - the
 * field validates the RANGE but never replaces a real number with the nearest
 * preset, which would silently change what the student asked for.
 */
export const TEXT_POINT_SIZES = Object.freeze([
  8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64,
]);

/*
 * THE SHARED DEFAULT TEXT STYLE.
 *
 * One answer for every tool that creates text, held in ONE place so a Heat
 * Transfer label and a Note cannot start out differently. It is a DEFAULT only:
 * changing it never rewrites an object that already exists - that object keeps
 * its own stored style, which is the whole point of storing one.
 */
export const DEFAULT_TEXT_STYLE = Object.freeze({
  fontFamily: "Arial",
  fontSize: DEFAULT_CANVAS_FONT_PX,
  height: ISO_ORDINARY_TEXT_HEIGHT,
  bold: false,
  italic: false,
  underline: false,
  align: "left",
  indent: 0,
  lineSpacing: ISO_LINE_SPACING,
  rotation: 0,
  background: false,
  backgroundColour: "#ffffff",
  padding: 0,
  stroke: ISO_TEXT_COLOUR,
});

/*
 * THE USER'S CHOSEN DEFAULT, over the built-in one.
 *
 * `Use as Default` writes here; every new text object reads it. The store is a
 * module variable rather than a feature field because it is a property of HOW
 * the student is working, not of any one drawing - and it deliberately does not
 * touch an object that already exists.
 */
let preferredTextStyle = { ...DEFAULT_TEXT_STYLE };

export function currentDefaultTextStyle() {
  return { ...preferredTextStyle };
}

/*
 * ADOPT A STYLE AS THE DEFAULT FOR NEW TEXT.
 *
 * Only the fields the style model knows are taken, so a caller cannot smuggle
 * an editing artefact (a caret colour, a selection tint) into every future
 * object.
 */
export function setDefaultTextStyle(style = {}) {
  const known = noteTextStyle({ ...preferredTextStyle, ...style });

  preferredTextStyle = { ...known };

  return currentDefaultTextStyle();
}

/* Back to the built-in defaults, for a reset. */
export function resetDefaultTextStyle() {
  preferredTextStyle = { ...DEFAULT_TEXT_STYLE };

  return currentDefaultTextStyle();
}

/*
 * THE PIXELS A NOTE IS DRAWN AT: ITS STATED TYPE SIZE, AT EVERY ZOOM.
 *
 * TWO STYLES, ONE ANSWER. A note made by today's tool states its size as
 * `fontSize` - a canvas pixel size, the value the Features panel edits and the
 * source writes as points. A note from an older drawing states an ISO `height`
 * in millimetres; that is carried over unchanged as the pixels it was drawn at
 * (one drawing unit is one pixel of type, the calibration the editor uses), so
 * an old sheet opens exactly as it looked.
 *
 * `fontSize` WINS, because it is the LIVE control. The panel writes `fontSize`
 * and leaves an old `height` in place; preferring the frozen height here would
 * make the size control a no-op on any note that had one, and the glyphs would
 * disagree with the number the student chose.
 *
 * THE ANSWER IS CONSTANT - it does not depend on the zoom. A text node already
 * divides the camera back out of the glyphs (`textNode` / `textTransform`), so
 * returning a zoom-scaled size here multiplied the type by the camera and then
 * divided it out again only at 100%: at 400% it drew four times its size and at
 * 50% half of it, and a note slid out of the callout box that held it. Leaving
 * the size fixed is what keeps a note and its box together at every zoom - the
 * box is this size divided by the camera, so the two scale in step.
 *
 * The zoom is kept in the signature because it is part of this module's
 * contract; it does not reach the answer. Dark mode does not change it either:
 * the glyph colour is resolved separately by the canvas palette.
 */
export function noteFontPixels(style, zoom = 1) {
  void zoom;

  const typography = noteTextStyle(style);

  /*
   * THE LIVE SIZE WINS, THEN THE ISO HEIGHT, THEN THE SHARED DEFAULT.
   *
   * The Features size control writes `fontSize`, so it must be what the note is
   * drawn at - otherwise the control would appear to do nothing on any note that
   * also carries an ISO `height` (and the factory writes one on every note). The
   * `height` is that same size in the ISO lettering system, and is what a note
   * with no pixel size falls back to.
   *
   * BOTH ARE A DRAWING-UNIT TYPE SIZE - one unit is one pixel of type, the
   * calibration the editor and the source use. Neither is multiplied by the
   * camera: the text node divides the camera back out, so a note is the same
   * size relative to the sheet at every zoom, and its callout box (this size
   * divided by the camera) always holds it.
   */
  const live = Number(style?.fontSize);

  const size =
    Number.isFinite(live) && live > 0
      ? live
      : typography.height !== null
        ? typography.height
        : typography.fontSize;

  return Math.min(FONT_PX_MAX, Math.max(FONT_PX_MIN, size));
}

/* The same estimate the canvas lays the note out with, from the shared system. */
export function noteTextWidth(text, style, fontPixels) {
  const typography = noteTextStyle(style);
  const factor = typography.fontFamily === "Courier New" ? 0.61 : 0.62;

  /*
   * IN THE UNIT THE GLYPHS OCCUPY. `fontPixels` is a canvas font size - a screen
   * pixel size at 100% - so the estimate converts it into the drawing length the
   * type actually takes (see `TEXT_UNIT_DRAWING_UNITS`). Painting the same
   * glyphs puts them through the camera at `fontPixels x zoom` overlay pixels,
   * which at 100% is the same geometry - so the box measured here IS the box
   * around the words at every zoom, and at no zoom is it a fraction of them.
   */
  const longest = String(text ?? "")
    .split("\n")
    .reduce((widest, line) => (String(line).length > widest.length ? String(line) : widest), "");

  return textWidthEstimate(longest, fontPixels ?? typography.fontSize, {
    characterWidth: factor,
    bold: typography.bold,
  });
}

/*
 * THE HEIGHT OF A NOTE'S BLOCK, in drawing units - the same leading the canvas
 * typesets it with, measured from the same style. `lineSpacing` is the note's own
 * (a student may set it); everything else is the shared typography system's.
 */
export function noteTextHeight(text, style, fontPixels) {
  const typography = noteTextStyle(style);

  return textHeightEstimate(text, fontPixels ?? typography.fontSize, {
    lineSpacing: typography.lineSpacing,
  });
}

export { CANVAS_FONT_STACK };

