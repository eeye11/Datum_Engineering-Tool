/*
 * Constants and defaults shared across the editor.
 */

import { drawingState } from "./editor-state.js";

/*
 * HOW HEAVY A LOAD'S SHAFT AND ITS HEAD ARE.
 *
 * ONE DEFAULT FOR EVERY LOAD TOOL. A Point Force used to start at a special
 * 1.6 while a Distributed Load began at the sheet's general weight, so a point
 * load dropped beside a distributed one on the same sheet was visibly heavier
 * - two arrows of one kind drawn as two different weights. The head followed
 * the shaft (`distributedLoadHeadSize` is a multiple of the shaft width), so a
 * heavier shaft also meant a larger head. Both differences are gone: a NEW
 * load of any kind starts at this one weight, and its head follows from it.
 *
 * THE VALUE IS THE DEFAULT, NEVER A FLOOR. `staticsForceLineWidth` reads it
 * only for a load that has no width of its own; an existing load keeps the
 * width it was drawn with, and a Features-panel change still wins.
 *
 * IT IS STATED ONCE, HERE. The creation path (`staticsAttachedStyle`), the
 * canvas (`arrowHeadSize` and `forceHeadLength` in `vector-render.js`), and the
 * TikZ writer (`statics.js`) all read this same number, which is what keeps
 * the sheet and its generated source agreeing about how heavy a load is.
 *
 * `LOAD_LINE_WIDTH` is in model width units (one unit is one point of ink - see
 * `POINTS_PER_LINE_WIDTH`).
 *
 * THE HEAD IS NOT A CONSTANT: a load's head is five times its own shaft width,
 * bounded by the arrow's length (`distributedLoadHeadSize`). Since every load
 * now starts from the same shaft width, every load finishes in the same head.
 */
export const LOAD_LINE_WIDTH = 0.5;

/* The old name, kept for readers that still ask for a force's width by it. */
export const FORCE_LINE_WIDTH = LOAD_LINE_WIDTH;

export const COORDINATE_SYSTEM_TYPE = "coordinate-system-2d";

export const COORDINATE_SYSTEM_LENGTH = 25;

export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/*
 * The default line weight for a Statics tool's features.
 *
 * A Point Force gets its own heavier weight; every other Statics
 * feature uses the drawing's general default. Naming the choice
 * here keeps the creation path from having to know which tools
 * are drawn heavier.
 */
export function staticsForceLineWidth(
        toolId
    ) {
        /*
         * A FORCE IS DRAWN AT THE SAME WEIGHT AS ANY OTHER FEATURE.
         *
         * This used to return a special weight for a Point Force,
         * chosen on the grounds that a force is a symbol and a symbol
         * needs more presence than an outline. It was a mistake twice
         * over.
         *
         * Once, because the number it returned was not the sheet's
         * default: a force drew at 0.5 while a Line drew at 1.2, so
         * the same configured thickness produced two different-looking
         * strokes and "the default thickness" meant different numbers
         * for different features. A student setting a line to 0.5 and
         * drawing a force next to a line would see them at visibly
         * different weights with identical settings.
         *
         * Twice, because the special weight was a floor as well as a
         * default: it was returned regardless of the width already
         * chosen, so a force drawn at the sheet's own 1.2 came out at
         * 0.5 - the opposite of the intention. A force looked
         * THINNER than ordinary geometry, which is the one thing this
         * was supposed to prevent.
         *
         * So a force is given no special treatment at all. It is drawn
         * at the sheet's current line weight, exactly as a Line is, and
         * a force that wants more presence gets a Features-panel line
         * width like every other feature.
         *
         * A LOAD GETS ITS OWN STARTING WEIGHT, though - that is a DEFAULT,
         * not an override. `LOAD_LINE_WIDTH` is the value a NEW load of any
         * kind is created with (a Point Force, a Distributed Load, a Varying
         * Distributed Load); it never rewrites a load that already has a
         * width, and a Features-panel change still wins.
         *
         * ONE WEIGHT FOR EVERY LOAD TOOL is what keeps a point load and the
         * distributed load beside it from disagreeing: the head is a multiple
         * of the shaft, so matching shafts is also what makes the heads match.
         */
        return isLoadToolWeight(toolId)
            ? LOAD_LINE_WIDTH
            : drawingState.styleDefaults?.lineWidth ?? 1.2;
    }

/*
 * The tools whose ink is a load's arrow, and so share one starting weight.
 *
 * The two distributed tools are built through `staticsAttachedStyle` with
 * their own ids, which is why they are named here rather than recognised by
 * their stored type: this function is asked at CREATION, from a tool id.
 */
const LOAD_TOOL_IDS = new Set([
    "point-force",
    "distributed-load",
    "varying-distributed-load"
]);

function isLoadToolWeight(toolId) {
    return LOAD_TOOL_IDS.has(toolId);
}

/*
 * Default size of a newly created rigid body, in mm. The
 * student resizes it afterwards from the Features panel
 * or by dragging its corner handles.
 */
/*
 * The starting size of a new Rigid Body.
 *
 * Deliberately small: a body is a starting outline to be sized
 * and shaped, so a large default would fill the canvas and need
 * shrinking before it could be used.
 */
export const RIGID_BODY_WIDTH = 50;

export const RIGID_BODY_HEIGHT = 30;
