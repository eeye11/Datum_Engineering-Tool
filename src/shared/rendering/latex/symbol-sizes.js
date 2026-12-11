/*
 * ============================================================
 * THE DRAWN SIZE OF A SYMBOL, IN ONE PLACE
 * ============================================================
 *
 * Several objects are larger than their own coordinates: a beam is a bar of some
 * depth, a support is a triangle with a ground line, a truss has a chord depth, a
 * label reaches past the point it is anchored to.
 *
 * Those sizes are needed TWICE - once by the source writer, to draw the symbol,
 * and once by the bounds calculation, to know how much room the drawing needs.
 * Stated twice they drift, and the drift is visible as a figure whose own label
 * is clipped by its frame.
 *
 * So this leaf module owns the numbers and both read them from here. They are
 * MODEL UNITS - how big the mark is drawn relative to the sheet - and the export
 * scales them with everything else.
 *
 * NO IMPORTS, deliberately: the writers are loaded outside a browser by the
 * tests and the bounds module must not drag them in.
 */

/* A beam is a slim bar this many units either side of its centreline. */
export const BEAM_HALF_DEPTH = 3;

/*
 * A truss chord's depth, either side of its span.
 *
 * THE CANVAS'S OWN VALUE (`draw-members.js`), which the source writer also uses.
 * It was 25 here while both of those drew 12, so Fit-All reserved a band more
 * than twice as tall as the truss actually occupies and the export scale was
 * computed from that inflated rectangle.
 */
export const TRUSS_DEPTH = 12;

/* A particle's marker radius. */
export const PARTICLES_RADIUS = 1;

/*
 * A Point's marker radius, in MODEL units, by the size the Features panel
 * stores.
 *
 * The canvas (`entities/draw-geometry.js`) and the source writer
 * (`source-writers/geometry.js`) both draw a Point's marker, and they used to
 * read two different numbers - the panel's `markerSize` name on one side and a
 * private `pointSize` default on the other - so a point was one size on the
 * sheet and another in its own generated code. This is the one table.
 */
export const POINT_MARKER_SIZES = Object.freeze({
    small: 1.2,
    medium: 2,
    large: 3
});

/*
 * A moment's arc, when the object stores no radius of its own.
 *
 * The canvas's rotational-arrow default (`enggDrawingRotationalArrow`), which the
 * Statics writer draws with; the bounds must not use a different arc.
 *
 * RAISED FROM 7, THEN 12, TO 16. A moment is read as a curved arrow around
 * the point it acts at, and at 7 it was a tight little loop that competed with
 * the member it sat on - hard to tell from a stray mark beside a beam. 16 is
 * the size at which the curve, the gap it leaves and the head at its end all
 * read clearly as one rotational symbol while still sitting well inside a
 * member's own depth. It is the SHARED default, so the sheet, the generated
 * source and the fit bounds all move together, and a moment that already has
 * an `arcRadius` of its own keeps exactly that size.
 */
export const MOMENT_DEFAULT_RADIUS = 16;

/*
 * A support's triangle half-extent, and the ground line it stands on.
 *
 * READ FROM THE WRITER (`supportFrame` in `statics.js`), which is the one place
 * a support's symbol is stated: the triangle's base is 4 either side of its
 * anchor and the hatching runs 4.5 further out, so the symbol reaches about
 * 8.5 in its `out` direction and 4 across.
 *
 * The bounds module measures that SHAPE (outward from the anchor) rather than a
 * circle around it; these numbers exist so the two cannot drift.
 */
/*
 * A SUPPORT'S TRIANGLE-PROPORTION NUMBERS.
 *
 * THE HALF-EXTENT IS NOW THE `size` BELOW, and the ground line is `9` units
 * from it. These two are the OLD fixed half-extent (4) and ground length (9),
 * kept as NAMED CONSTANTS because the bounds module still measures a support's
 * symbol from them - so a fitted view reserves the room the ink takes rather
 * than a guess. The symbol itself scales from these figures rather than from
 * these constants directly.
 */
export const SUPPORT_SIZE = 4;
export const SUPPORT_GROUND = 9;

/*
 * A support's apex stands this far off the member's FACE, in model units.
 *
 * ZERO, deliberately: the apex touches the body it supports. A clearance left a
 * visible gap between the triangle and the member - the support looked like it
 * was floating below the body rather than propped against it. Both boundaries
 * need the number - the model to place the symbol, the source writer to draw it
 * - and the writer cannot import the body-frame module, so it is stated here
 * once.
 */
export const SUPPORT_FACE_CLEARANCE = 0;

/*
 * HOW FAR A LABEL REACHES FROM THE POINT IT IS ANCHORED TO, in model units.
 *
 * A text node is anchored at a coordinate and grows AWAY from it - up, right,
 * or both, depending on the anchor - so its ink is not at the coordinate. A
 * label is about one line high; this is a little more, to allow for a wide or a
 * two-line one, and it is a bound rather than a measurement: too small clips,
 * too large wastes a little room.
 */
export const LABEL_REACH = 6;

/*
 * A SHAFT'S RADIUS when the object states no diameter.
 *
 * It is drawn size, so it scales with the export; the CANVAS's own default is
 * the same figure, which is what keeps the sheet and the export the same shape.
 */
export const SHAFT_DEFAULT_RADIUS = 4;

/*
 * ============================================================
 * A SUPPORT'S SYMBOL: ONE SET OF PROPORTIONS, ONE SIZE
 * ============================================================
 *
 * THE TRIANGLE'S HEIGHT IS THE SIZE. `size` - what the student's Size row and
 * the support's one handle state - is the distance from the SYMBOL'S APEX (the
 * point that touches the member) to the BASE the triangle stands on. Everything
 * else is a fixed fraction of it, so a support drawn twice as large is twice as
 * large in every part and its shape never changes.
 *
 * These ratios are the CONVENTIONAL support at 9 units, which is what every
 * support drew before sizes were editable:
 *
 *   apex           at(0)                    touches the member
 *   base           at(size)                 the triangle's foot, `size` out
 *   half-width     size * 4 / 9             the base spreads this either way
 *   ground         size * 9 / 9 = size      the ground line's length
 *   rollers        radius size * 1.5 / 9    a roller support's two wheels
 *
 * THE WRITER AND THE CANVAS READ THE SAME NUMBERS FROM HERE.
 *
 * That is the whole point of them being a table in a leaf module. They used to
 * be written out twice - a 4-unit half-base in `statics.js` and a 9-unit
 * half-extent in `symbol-render.js` - so the support on the sheet was LESS THAN
 * HALF the size of the one in its own generated code, with its apex buried
 * inside the member instead of on its face. One table, read by both, cannot
 * do that.
 */
export const SUPPORT_DEFAULT_SIZE = 9;

/* Every part of the symbol, as a fraction of its size. */
export const SUPPORT_PROPORTIONS = Object.freeze({
    /* The base spreads this far either side of the axis, at the default size. */
    halfWidth: 4 / 9,

    /* The ground line's length, at the default size. */
    ground: 1,

    /* A roller's wheel radius. */
    rollerRadius: 1.5 / 9,

    /* How far beyond the base the rollers and their rail sit. */
    rollerDrop: 3.5 / 9,

    /* A smooth support's contact circle, and the stem above it. */
    smoothRadius: 4 / 9,
    smoothStem: 16 / 9,

    /* A fixed support's wall, either side of its end. */
    wallHalfWidth: 16 / 9,
    wallHatchDrop: 9 / 9,

    /* The hatching's stroke spacing. */
    hatchStep: 5 / 9,
});

/* The range a stored support size is held to, in model units. */
export const SUPPORT_MIN_SIZE = 4;
export const SUPPORT_MAX_SIZE = 40;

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

export default {
    BEAM_HALF_DEPTH,
    TRUSS_DEPTH,
    PARTICLES_RADIUS,
    MOMENT_DEFAULT_RADIUS,
    SUPPORT_SIZE,
    SUPPORT_GROUND,
    SUPPORT_FACE_CLEARANCE,
    SUPPORT_DEFAULT_SIZE,
    SUPPORT_PROPORTIONS,
    SUPPORT_MIN_SIZE,
    SUPPORT_MAX_SIZE,
    LABEL_REACH,
    SHAFT_DEFAULT_RADIUS,
    clampSupportSize,
    drawnSupportSize
};
