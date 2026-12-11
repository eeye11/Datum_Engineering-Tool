/* Engineering drawing body frames - the local geometry every attachment reads. */
import { BEAM_HALF_DEPTH, SUPPORT_FACE_CLEARANCE } from "../rendering/latex/symbol-sizes.js";
import { drawnSupportSize, supportSymbol } from "../rendering/latex/support-symbol.js";
/*
 * A support is attached to a BODY at a point on its centreline, and is
 * drawn on the OUTSIDE of that body. Both halves of that sentence
 * need the body's own local geometry, and both were previously taken
 * from the attachment point itself - which is why a support had to be
 * dropped on the bottom edge of a beam to come out underneath it, and
 * why a support on a rotated beam hung off at a screen-fixed angle.
 *
 * So the local frame is worked out once, here, and everything that
 * attaches to a body reads it:
 *
 *   centreline   the member's own line, from its start to its end
 *   tangent      the direction the member runs
 *   normal       the direction across it - the two possible SIDES
 *   side         which of those two is outside, by engineering
 *                convention
 *   positionOn   how far along the member a point sits
 *
 * This is presentation and attachment geometry, not engineering
 * arithmetic. It knows nothing about what a support IS; it only knows
 * the shape of the thing the support is attached to, which is why the
 * same frame serves a moment, a connection and a load as well.
 */
/*
 * The half-width of a body drawn as a real member, in WORLD units.
 *
 * A beam is drawn with a depth, and its centreline is the middle of
 * that depth - so a support attached to the centreline sits half a
 * depth inside the member, and the symbol has to start from the
 * member's face rather than from the centreline itself.
 *
 * The value is the SHARED table's (`BEAM_HALF_DEPTH` in
 * `rendering/latex/symbol-sizes.js`), which the beam factory stores as
 * `depth: 6` and both the canvas and the source writer draw with. It used to
 * be a private `3` here, which was half the bar the rest of the application
 * drew: a support placed on an un-resized beam was asked to start from a face
 * three units inside the bar it is meant to clear, and a fixed support's wall
 * was buried inside the beam by the same amount.
 *
 * `symbol-sizes.js` is a leaf module with no imports of its own, so reading it
 * here does not drag the renderer - or any DOM - into the source writers that
 * load this one outside a browser.
 */
const DEFAULT_MEMBER_HALF_DEPTH = BEAM_HALF_DEPTH;

/*
 * THE LOCAL FRAME OF A BODY, or null if it has no usable span.
 *
 * A beam, truss, cable, shaft or rigid body all have two ends, and
 * those two ends define the frame. A feature without a span has no
 * centreline to attach to, and the caller is told so rather than
 * being handed a guess.
 */
function frameOf(object) {
    if (!object || !object.geometry) {
        return null;
    }

    const geometry = object.geometry;

    const start = firstDefined(
        geometry.start,
        geometry.position
    );

    const end = geometry.end;

    if (
        !isPoint(start) ||
        !isPoint(end)
    ) {
        return null;
    }

    const dx = end.x - start.x;
    const dy = end.y - start.y;

    const length = Math.hypot(dx, dy);

    if (length <= 1e-9) {
        return null;
    }

    const tangent = {
        x: dx / length,
        y: dy / length
    };

    /*
     * The normal, and the SIGN THAT PUTS "BELOW" IN THE RIGHT
     * PLACE.
     *
     * World y grows UPWARD, and the normal is taken
     * anticlockwise from the tangent, so for a member running left
     * to right the normal points to NEGATIVE y - which is DOWN.
     * That is the correct normal, and it is also why the side has
     * to be chosen by the normal's own sign rather than by a
     * coordinate: for this member the normal is already the side a
     * support belongs on, and negating it would put the symbol
     * above the beam.
     *
     * So the default side is whichever direction actually points
     * down the screen, and it is read from the SIGN rather than
     * from y growing downward - because it does not. Getting this
     * backwards draws every support on the wrong side of its
     * member, which is exactly the fault this whole change exists
     * to remove, so the reasoning is written out rather than
     * abbreviated.
     */
    const normal = {
        x: -tangent.y,
        y: tangent.x
    };

    /*
     * The normal in SCREEN terms, where y grows downward. This is
     * the same vector with its vertical part flipped, and it is
     * what "up" and "down" mean to somebody reading the drawing.
     */
    const screenNormal = {
        x: normal.x,
        y: -normal.y
    };

    return {
        start: { x: start.x, y: start.y },
        end: { x: end.x, y: end.y },
        length,
        tangent,
        normal,
        screenNormal,

        /*
         * How wide the member is drawn, so a support can start at
         * its face rather than at its middle.
         */
        halfDepth: halfDepthOf(object)
    };
}

function isPoint(value) {
    return Boolean(
        value &&
        Number.isFinite(value.x) &&
        Number.isFinite(value.y)
    );
}

function firstDefined(...values) {
    return values.find(
        value => value !== undefined && value !== null
    );
}

function halfDepthOf(object) {
    const geometry = object.geometry || {};

    const depth = Number(geometry.depth);

    if (Number.isFinite(depth) && depth > 0) {
        return depth / 2;
    }

    return DEFAULT_MEMBER_HALF_DEPTH;
}

/*
 * WHERE A BODY'S CENTRELINE IS, for snapping.
 *
 * A whole segment rather than a point, because a centreline is a
 * line: a support is placed by clicking anywhere along it, and a
 * candidate that existed only at the member's ends would make
 * putting a support at midspan - the most common thing anyone does
 * with a support - impossible without two clicks.
 */
function centrelineOf(object) {
    const frame = frameOf(object);

    if (!frame) {
        return null;
    }

    return {
        start: frame.start,
        end: frame.end
    };
}

/*
 * WHICH SIDE IS OUTSIDE.
 *
 * Down the screen, for a member that runs left to right or right
 * to left - which is what a student means by "underneath", and is
 * the convention every statics drawing in existence uses for a
 * support.
 *
 * The test is on the normal's own sign rather than on a Y
 * coordinate, which is what makes it correct for a member that is
 * not horizontal: for one drawn at an angle, "down the screen"
 * resolves to whichever of the two sides faces downward, and the
 * support ends up genuinely outside the member instead of off at a
 * fixed screen offset that may well be inside it.
 */
function defaultSide(
    frame,
    flipped
) {
    if (!frame) {
        return 1;
    }

    /*
     * World y grows upward and the normal points to negative y for
     * a level member, so the side that points DOWN THE SCREEN is
     * the normal's own sign - and for a member running right to
     * left that is the negative, because its normal points the
     * other way.
     *
     * Taking the sign rather than testing `y > 0` is what makes
     * this work for a member at any angle: the question is never
     * "does this direction have a positive y" but "which of the
     * two sides faces downward", and for a steep member one side
     * faces down and the other faces up regardless of the sign of
     * either component.
     */
    const side =
        frame.normal.y < 0 ? 1 : -1;

    return flipped ? -side : side;
}

/*
 * A POINT ALONG THE MEMBER, as a distance from its start.
 *
 * The distance along the member rather than a world coordinate,
 * and that is the difference between an attachment that follows
 * the body and one that floats. Resize the beam and a stored world
 * x lands in a different place on it; a stored distance from the
 * start does not, and the support is still where the student put
 * it.
 */
function positionOn(
    frame,
    point
) {
    if (!frame || !isPoint(point)) {
        return 0;
    }

    return (
        (point.x - frame.start.x) * frame.tangent.x +
        (point.y - frame.start.y) * frame.tangent.y
    );
}

/*
 * THE WORLD POINT A DISTANCE ALONG THE MEMBER IS AT.
 *
 * The inverse of `positionOn`, and the reason the two are kept
 * together: an attachment stored as a distance is only meaningful
 * if it can always be turned back into a point on whatever the
 * member looks like now.
 */
function pointAt(
    frame,
    distanceAlong
) {
    if (!frame) {
        return null;
    }

    return {
        x: frame.start.x + frame.tangent.x * distanceAlong,
        y: frame.start.y + frame.tangent.y * distanceAlong
    };
}

/*
 * WHERE A SUPPORT IS DRAWN, given where it is attached.
 *
 * The two are separate on purpose, and this function is the only
 * place the separation is realised. `attachment` is the point on
 * the centreline that the student clicked and that the snap
 * indicator sits on; `render` is the point the symbol is actually
 * drawn at, which is out past the member's face.
 *
 * Faking this - snapping to the outside edge and drawing an
 * indicator on the centreline - is what this exists to prevent. The
 * two positions are different numbers stored in different places,
 * and the symbol is genuinely attached to the centreline.
 */

/*
 * ATTACHMENTS ARE STORED AS A FRACTION OF THE MEMBER.
 *
 * One rule, and it is a FRACTION - "0.5 is halfway along" - rather
 * than a distance in millimetres. That single choice is what makes
 * every operation behave:
 *
 *   - a RESIZE keeps the attachment at the same place on the member,
 *     because half of a longer member is still half of it;
 *   - a DRAG rewrites the fraction from where the pointer went, so
 *     the attachment still sits under the load it was placed for;
 *   - a member that moves or rotates carries its attachments with no
 *     arithmetic at all.
 *
 * It used to be stored as an ABSOLUTE distance. That was chosen so
 * that a drag would keep the support under its load, and it did - but
 * it made a resize wrong in a way nothing could fix: doubling a beam
 * left a support that had been at the halfway point stranded a
 * quarter of the way along the longer beam. Preserving the fraction
 * had to be bolted on as a special case, which is the sign that the
 * stored value was the wrong shape.
 *
 * So a fraction is stored, and these two functions are the only
 * places the two representations meet. A caller reading an attachment
 * asks for the world point; a caller writing one asks for the
 * fraction. Nothing else needs to know which is which, and a document
 * written before this change is converted when it is read.
 */

/*
 * The stored fraction for a point on the member.
 *
 * Anything unrecognised reads as 0 - the start - rather than being
 * trusted, because an attachment is drawn at whatever this returns and
 * a corrupt value would place it somewhere arbitrary.
 */
function attachmentFraction(frame, attachment) {
    if (!frame || !attachment || typeof attachment !== "object") {
        return 0;
    }

    /*
     * A DOCUMENT WRITTEN BEFORE FRACTIONS.
     *
     * An older attachment carries `attachmentType: "distance"` and a
     * distance in millimetres. It is divided through once, here, on
     * the way in, so a saved sheet opens with its supports where they
     * were put instead of jammed against the far end. The flag is not
     * cleared: re-reading the same value on the same member gives the
     * same fraction, so the conversion is idempotent even though the
     * old marker stays put.
     */
    const stored = attachment.unit === "fraction"
        ? attachment.fraction
        : attachmentTypeIsDistance(attachment)
            ? distanceToFraction(
                frame,
                attachment
            )
            : attachment.fraction;

    const value = Number(stored);

    if (!Number.isFinite(value)) {
        return 0;
    }

    return Math.min(
        1,
        Math.max(0, value)
    );
}

/*
 * The world POINT an attachment is at, on the member as it is now.
 *
 * This is the read every drawing path goes through, so a support, a
 * connection and a load all resolve their place on the member from
 * one place and cannot disagree about it.
 */
function attachmentPoint(frame, attachment) {
    const fraction =
        attachmentFraction(frame, attachment);

    if (!frame) {
        return null;
    }

    return {
        x:
            frame.start.x +
            frame.tangent.x *
                frame.length *
                fraction,
        y:
            frame.start.y +
            frame.tangent.y *
                frame.length *
                fraction
    };
}

/*
 * The stored attachment for a point on the member.
 *
 * Written as a FRACTION and marked as one, so nothing downstream -
 * including a later read of this same object - can mistake it for the
 * millimetre distances this field used to hold.
 */
function attachmentFor(frame, point) {
    if (!frame) {
        return { fraction: 0, unit: "fraction" };
    }

    const fraction =
        frame.length > 1e-9
            ? positionOn(frame, point) / frame.length
            : 0;

    return {
        fraction: Math.min(
            1,
            Math.max(0, fraction)
        ),
        unit: "fraction"
    };
}

function distanceToFraction(frame, attachment) {
    const distance = Number(attachment?.distance);

    if (!Number.isFinite(distance) || frame.length <= 1e-9) {
        return 0;
    }

    return Math.min(
        1,
        Math.max(0, distance / frame.length)
    );
}

function attachmentTypeIsDistance(attachment) {
    /*
     * The old marker, or the absence of the new one. A plain
     * `distance` with no `unit` is an old attachment: everything
     * written since carries `unit: "fraction"`.
     */
    return (
        attachment.unit !== "fraction" &&
        Number.isFinite(Number(attachment.distance))
    );
}

/*
 * ========================================================
 * WHERE A SUPPORT'S SYMBOL IS DRAWN
 * ========================================================
 *
 * Most supports are drawn a CLEARANCE out from the member's face, because a
 * triangle drawn starting exactly on the face looks partly inside the body it
 * supports.
 *
 * A FIXED SUPPORT IS THE EXCEPTION, and it is an exception about MEANING
 * rather than about looks: a fixed end is where the member STOPS. Its wall must
 * sit AT the attachment point - so the member visibly ends against it - rather
 * than a clearance away, which leaves a gap the member appears to pass through.
 *
 * `options.fixed` selects that, and the caller passes it from the feature's own
 * type. Nothing else about the placement changes: the side, the angle and the
 * distance along the body are all the same, so the two kinds of support still
 * agree about which way is out and which end they are on.
 */
function supportPlacement(
    parent,
    attachment,
    flipped,
    options = {}
) {
    const frame = frameOf(parent);

    if (!frame || !isPoint(attachment)) {
        return null;
    }

    const side = defaultSide(frame, flipped);

    if (options.fixed === true) {
        /*
         * A FIXED SUPPORT STANDS ON THE MEMBER'S THICKNESS-END FACE, TURNED.
         *
         * A fixed end is where the member STOPS, so the support's contact line
         * must lie ACROSS the member's THICKNESS at its END - the cap face -
         * not on one of the long side faces, not at the midpoint, and not a
         * clearance away. The symbol is therefore not moved or resized: it is
         * TURNED as one rigid object about its contact point so that `+u` (the
         * direction its hatching runs) points AWAY from the body along the
         * member's own axis, and `+v` (its wall) runs along the member's normal
         * - i.e. across the cap.
         *
         * The attachment is already at an end (the tool snaps a fixed support to
         * the nearest end), but the END ITSELF is what is used here, so a support
         * built into either end gets the right face even if its click drifted.
         * The only positional adjustment is the contact point landing on the cap
         * centre; no symbol length, hatch spacing or spacing is touched.
         */
        const atStart = positionOn(frame, attachment) <= frame.length / 2;

        /* Outward ALONG the member, past the end: `-t` at the start, `+t` at the end. */
        const sign = atStart ? -1 : 1;

        /* The centre of the thickness-end cap: the end point itself. */
        const render = atStart
            ? { x: frame.start.x, y: frame.start.y }
            : { x: frame.end.x, y: frame.end.y };

        /*
         * THE HATCHING'S OUTWARD DIRECTION - away from the body, past the end.
         *
         * A LEVELLED BEAM KEEPS THE CONVENTIONAL SUPPORT: with the member level
         * and the support at its left end, this is the world `-x` the symbol was
         * always drawn with (hatching to decreasing x), and the local frame below
         * turns the symbol so its wall stays upright on paper - exactly the
         * symbol as it was, standing on the beam's thickness end. On any other
         * attitude the same derivation simply carries that turn round with the
         * beam, which is the rigid rotation a fixed end needs.
         */
        const axis = { x: frame.tangent.x * sign, y: frame.tangent.y * sign };

        /*
         * THE WALL'S SPAN - along the member's normal, i.e. across its cap.
         * The sign is chosen so the symbol's local frame is RIGHT-HANDED in
         * world terms (`across` is `axis` turned a quarter the same way
         * `supportFrameFor` turns it), which is what makes the hatching lead the
         * wall rather than trail it.
         */
        const across = { x: -axis.y, y: axis.x };

        return {
            attachment: { ...attachment },
            render,
            side,
            distance: positionOn(frame, attachment),
            frame,
            axis,
            across,
            orientation: Math.atan2(axis.y, axis.x)
        };
    }

    /*
     * The offset from the centreline out to the member's own face, and a little
     * beyond it so a triangular symbol sits clear of the drawn body. (The fixed
     * support returns above, on the member's end cap, with no standoff.)
     */
    const standoff =
        frame.halfDepth +
        SUPPORT_CLEARANCE;

    return {
        attachment: { x: attachment.x, y: attachment.y },
        render: {
            x: attachment.x + frame.normal.x * side * standoff,
            y: attachment.y + frame.normal.y * side * standoff
        },
        side,
        distance: positionOn(frame, attachment),
        frame
    };
}

/*
 * How far clear of the member's face a support is drawn.
 *
 * NO CLEARANCE. A symbol's apex sits exactly ON the member's face, so the
 * triangle touches the body it supports rather than hovering a gap below it.
 * The shared `SUPPORT_FACE_CLEARANCE` owns the figure (it is zero), so this
 * module, the painter and the source writer cannot disagree about it.
 */
const SUPPORT_CLEARANCE = SUPPORT_FACE_CLEARANCE;

/*
 * The angle a support's symbol is drawn at, in radians, measured in
 * SCREEN space.
 *
 * Derived from the member's own normal, so a support on a rotated
 * body is rotated with it. This is what stops a rotated beam from
 * carrying a support that hangs straight down while the beam runs
 * diagonally - the symbol and the member have to agree about which
 * way is out.
 *
 * The symbol is drawn pointing AWAY from the member, so the angle
 * is the direction of the outward normal rather than the member's
 * own direction.
 */
function supportAngle(
    frame,
    flipped
) {
    if (!frame) {
        return 0;
    }

    const side = defaultSide(frame, flipped);

    /*
     * Screen y grows downward, so the outward direction's angle is
     * measured with y negated: a normal pointing up the screen is
     * -90 degrees, not 90, and getting this backwards draws every
     * support into its own body.
     */
    return Math.atan2(
        -frame.normal.y * side,
        frame.normal.x * side
    );
}

/*
 * ========================================================
 * WHICH WAY A SUPPORT'S SYMBOL HANGS, IN WORLD TERMS
 * ========================================================
 *
 * The ONE answer to "where does this support point", asked by the painter, the
 * size grip and the hit test so the symbol and the things that grip it cannot
 * disagree.
 *
 *   ATTACHED   the member's outward direction and the CONTACT POINT on the
 *              member's face (the render point stepped back by the clearance).
 *              A pin, roller and smooth support hang on the LOWER face:
 *              `out` is the member's normal on the side that faces DOWN THE
 *              SHEET, and `across` runs along the member. A fixed support is
 *              the exception - its wall sits on the member's end cap with
 *              `out` along the member axis and `across` across its thickness.
 *
 *   FREE       the stored angle, in DEGREES, read as a WORLD direction and
 *              taken to be the side the symbol HANGS. World y grows UP, so
 *              "down the sheet" is -y and an unturned support - the factory's
 *              0, and what a drawing saved before it was ever turned says -
 *              hangs straight down. This is the same convention the attachment
 *              factory writes and the source writer reads, so a free support
 *              is the same way up in the drawing and in its generated source.
 *
 * `out` and `across` ARE UNIT WORLD VECTORS in the same right-handed sense
 * the painter draws with: a world point is `contact + out * u + across * v`.
 *
 * The result is a unit frame and a contact point, in world coordinates. A
 * support with no usable position answers null.
 */
function supportFrameFor(
    object,
    objects = []
) {
    const geometry = object?.geometry || {};

    const render = geometry.position;

    if (!render || !isPoint(render)) {
        return null;
    }

    const parent = object?.parentId
        ? (objects || []).find((candidate) => candidate.id === object.parentId)
        : null;

    const frame = parent ? frameOf(parent) : null;

    if (frame) {
        /*
         * THE LIVE FACE, not a stored `supportOut`.
         *
         * `supportOut` is written by the Source writer onto its own copy of the
         * object, so the canvas cannot rely on it: reading it left every
         * attached support falling back to the factory's `orientation: 0` and
         * hanging upwards. The placement is recomputed from the member itself,
         * exactly as the painter does.
         */
        const attachment = attachmentPoint(frame, geometry.attachment);

        const placement = attachment
            ? supportPlacement(
                  parent,
                  attachment,
                  geometry.flipped === true,
                  { fixed: object.type === "fixed-support" }
              )
            : null;

        const fixed = object.type === "fixed-support";

        /*
         * OUT AND ACROSS DEPEND ON THE SUPPORT KIND.
         *
         * A TRIANGLE PIN / ROLLER (and a smooth support) hangs ACROSS the
         * member, on its LOWER face: the side is chosen by `defaultSide`, and
         * `flipped` turns it to the other side. `out` is that side of the
         * member's normal and `across` runs ALONG the member.
         *
         * A FIXED support stands on the member's THICKNESS-END FACE, turned as
         * one rigid symbol. Its `out` - the direction the symbol's +u runs,
         * where the hatching goes - is the member's AXIS pointing out PAST the
         * end (the placement's `axis`), and its `across` - the wall's span - is
         * the member's NORMAL, so the wall lies along the cap and the hatching
         * runs away from the body, on any beam attitude and at either end.
         */
        const side = defaultSide(frame, geometry.flipped === true);

        const out = fixed && placement?.axis
            ? { x: placement.axis.x, y: placement.axis.y }
            : { x: frame.normal.x * side, y: frame.normal.y * side };

        const across = fixed && placement?.across
            ? { x: placement.across.x, y: placement.across.y }
            : { x: -out.y, y: out.x };

        /*
         * THE CONTACT POINT IS THE MEMBER'S FACE, FOR EVERY SUPPORT.
         *
         * A triangle rests on a side face (the placement's `render` is half the
         * depth out from the centreline). A FIXED support's placement `render`
         * is the END point itself - the centre of the thickness-end cap - so its
         * wall sits on that cap. THE PLACEMENT IS USED, not the stored
         * `geometry.position`: a support saved before the fixed-end rule changed
         * would otherwise keep its old face, and the canvas would draw it off the
         * beam while the source writer (which recomputes) put it right.
         */
        const face = placement?.render || render;

        const inset = fixed ? 0 : SUPPORT_CLEARANCE;

        return {
            out,
            across,
            contact: {
                x: face.x - out.x * inset,
                y: face.y - out.y * inset
            },
            placement
        };
    }

    /* A FREE SUPPORT answers with `freeSupportOut`, the same rule the writer uses. */
    const out = freeSupportOut(geometry);

    return {
        out,
        across: { x: -out.y, y: out.x },
        contact: { x: render.x, y: render.y },
        placement: null
    };
}

/*
 * THE OUTWARD DIRECTION OF A FREE SUPPORT, in WORLD terms.
 *
 * `orientation` is a SCREEN angle in DEGREES: down the sheet is +90 (the same
 * convention the source writer states), and a stored 0 - the factory's seed -
 * means "not turned yet", which is also down. So an unturned support hangs
 * straight down, upright - apex up, ground below - exactly as it is under a
 * level member, and any other angle is the student's own facing.
 *
 * Screen y grows DOWN and world y grows UP, so the screen `(cos, sin)` is
 * carried into world coordinates with the vertical part negated. Read as
 * radians instead of degrees, the default was a quarter turn the wrong way and
 * a free pin was drawn on its side.
 *
 * This is the ONE definition: `supportFrameFor`, the canvas, the selection box
 * and the hit test all read it - and the source writer states the same rule -
 * so the sheet and its generated code cannot disagree.
 */
function freeSupportOut(geometry) {
    const stated = Number(geometry?.orientation);

    /* "Not turned" and "down" are the same facing, at +90 screen degrees. */
    const degrees =
        Number.isFinite(stated) && stated !== 0 ? stated : 90;

    const radians = (degrees * Math.PI) / 180;

    /* A screen direction, carried into world terms: screen y grows DOWN. */
    return { x: Math.cos(radians), y: -Math.sin(radians) };
}

/*
 * ========================================================
 * A SUPPORT'S INK, IN WORLD COORDINATES
 * ========================================================
 *
 * The points the painter actually draws - the body's shape, its ground and
 * hatching, a roller's wheels, a fixed wall and its hatching - turned into the
 * sheet's own coordinates from the SAME frame and the SAME symbol table the
 * canvas renders. Used by the watchful bits that must agree with the picture:
 *
 *   selection bounds   the square drawn round a selected support
 *   box hit-testing    whether a dragged rectangle covers it
 *
 * A symbol is smooth between its corners (lines, polygons, circles), so the
 * four corners of each shape are not enough on their own; the extremes of a
 * circle are its centre plus/minus its radius on each axis, and a polygon's
 * corners are its vertices. Everything is measured from the shapes, so a new
 * part of a symbol is enclosed without this list being edited.
 *
 * The pen is added as a margin: a stroke is drawn either side of its path, so
 * the ink reaches half a pen beyond the geometry.
 */
function supportInkPoints(object, objects = []) {
    const frame = supportFrameFor(object, objects);

    if (!frame) {
        return null;
    }

    const geometry = object?.geometry || {};

    const symbol = supportSymbol(
        object.type,
        drawnSupportSize(geometry.supportSize)
    );

    const at = (u, v) => ({
        x: frame.contact.x + frame.out.x * u + frame.across.x * v,
        y: frame.contact.y + frame.out.y * u + frame.across.y * v
    });

    const points = [];

    symbol.lines.forEach((line) => {
        points.push(at(line.from.u, line.from.v), at(line.to.u, line.to.v));
    });

    symbol.polygons.forEach((polygon) => {
        polygon.points.forEach((corner) => points.push(at(corner.u, corner.v)));
    });

    symbol.circles.forEach((circle) => {
        const centre = at(circle.centre.u, circle.centre.v);

        /* A circle's extremes are its centre plus/minus its radius on each axis. */
        const reach = Math.abs(Number(circle.radius)) || 0;

        points.push(
            { x: centre.x - reach, y: centre.y - reach },
            { x: centre.x + reach, y: centre.y + reach },
            { x: centre.x - reach, y: centre.y + reach },
            { x: centre.x + reach, y: centre.y - reach }
        );
    });

    if (!points.length) {
        return null;
    }

    return points;
}

/*
 * ========================================================
 * A MEMBER'S SELECTABLE BODY - THE BAR, NOT JUST THE LINE
 * ========================================================
 *
 * A Beam, Cable and Shaft are drawn as a BAR of some depth around their
 * centreline, not as a hairline. Selection used to test only the CENTRELINE,
 * which meant a click or a box had to land within a few pixels of an invisible
 * line down the middle of the member: clicking the visible top or bottom EDGE
 * missed it (the edge is half a depth away, and at higher zoom the click
 * tolerance shrinks below that), and a selection box drawn over most of the
 * bar but not crossing the centreline caught nothing. That is the "you must
 * cover the whole body / click the exact centre" report.
 *
 * These test what is DRAWN: a click anywhere within `halfDepth + tolerance` of
 * the centreline, and a box that touches the bar's rectangle (the centreline
 * grown by `halfDepth`). The geometry is not enlarged - only the test now
 * matches the ink.
 */

/* Distance from a point to a segment, in the sheet's own units. */
function distanceToCenterline(point, frame) {
    const dx = frame.end.x - frame.start.x;
    const dy = frame.end.y - frame.start.y;
    const lengthSquared = dx * dx + dy * dy;

    if (!(lengthSquared > 1e-12)) {
        return Math.hypot(point.x - frame.start.x, point.y - frame.start.y);
    }

    const t = Math.max(
        0,
        Math.min(
            1,
            ((point.x - frame.start.x) * dx + (point.y - frame.start.y) * dy) /
                lengthSquared
        )
    );

    return Math.hypot(
        point.x - (frame.start.x + dx * t),
        point.y - (frame.start.y + dy * t)
    );
}

/*
 * Is a point on the member's DRAWN bar?
 *
 * True within `halfDepth + tolerance` of the centreline - so any point on the
 * bar's body, its faces and its edges counts, not just its middle line.
 */
function memberBodyContainsPoint(object, point, tolerance = 0) {
    if (!object || !point || !isPoint(point)) {
        return false;
    }

    const frame = frameOf(object);

    if (!frame) {
        return false;
    }

    const reach = frame.halfDepth + Math.max(0, Number(tolerance) || 0);

    return distanceToCenterline(point, frame) <= reach;
}

/*
 * Does a box touch the member's DRAWN bar?
 *
 * The bar is the centreline grown by `halfDepth`, so this asks whether the box
 * meets that rectangle - either a cap end, a face, or the body itself. A box
 * that covers part of the bar selects the member; it never has to cover it.
 */
function memberBodyIntersectsBox(object, box) {
    if (
        !object ||
        !box ||
        !Number.isFinite(box.minX) ||
        !Number.isFinite(box.maxX) ||
        !Number.isFinite(box.minY) ||
        !Number.isFinite(box.maxY)
    ) {
        return false;
    }

    const frame = frameOf(object);

    if (!frame) {
        return false;
    }

    /* The four corners of the bar: the centreline ends pushed out by halfDepth. */
    const dx = frame.end.x - frame.start.x;
    const dy = frame.end.y - frame.start.y;
    const length = Math.hypot(dx, dy);

    if (!(length > 1e-9)) {
        return false;
    }

    const nx = (-dy / length) * frame.halfDepth;
    const ny = (dx / length) * frame.halfDepth;

    const corners = [
        { x: frame.start.x + nx, y: frame.start.y + ny },
        { x: frame.end.x + nx, y: frame.end.y + ny },
        { x: frame.end.x - nx, y: frame.end.y - ny },
        { x: frame.start.x - nx, y: frame.start.y - ny },
    ];

    const inside = (p) =>
        p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY;

    if (corners.some(inside)) {
        return true;
    }

    /*
     * A box wholly inside the bar still touches it: test each box corner
     * against the bar's outline, and each bar edge against the box edges.
     */
    const boxCorners = [
        { x: box.minX, y: box.minY },
        { x: box.maxX, y: box.minY },
        { x: box.maxX, y: box.maxY },
        { x: box.minX, y: box.maxY },
    ];

    const side = (a, b, c) =>
        (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

    const withinBar = (p) => {
        let sign = 0;

        for (let i = 0; i < corners.length; i += 1) {
            const c = side(corners[i], corners[(i + 1) % corners.length], p);

            if (Math.abs(c) < 1e-9) {
                continue;
            }

            const s = c > 0 ? 1 : -1;

            if (sign === 0) {
                sign = s;
            } else if (s !== sign) {
                return false;
            }
        }

        return true;
    };

    if (boxCorners.some(withinBar)) {
        return true;
    }

    /* A bar edge crossing a box edge - the remaining way the two can meet. */
    const segmentsCross = (a, b, c, d) => {
        const d1 = side(c, d, a);
        const d2 = side(c, d, b);
        const d3 = side(a, b, c);
        const d4 = side(a, b, d);

        return (
            ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
            ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
        );
    };

    for (let i = 0; i < corners.length; i += 1) {
        const a = corners[i];
        const b = corners[(i + 1) % corners.length];

        for (let j = 0; j < boxCorners.length; j += 1) {
            const c = boxCorners[j];
            const d = boxCorners[(j + 1) % boxCorners.length];

            if (segmentsCross(a, b, c, d)) {
                return true;
            }
        }
    }

    return false;
}

const enggBodyFrames = {
    DEFAULT_MEMBER_HALF_DEPTH,
    SUPPORT_CLEARANCE,
    attachmentFor,
    attachmentFraction,
    attachmentPoint,
    frameOf,
    centrelineOf,
    defaultSide,
    positionOn,
    pointAt,
    supportPlacement,
    supportAngle,
    supportFrameFor,
    supportInkPoints,
    freeSupportOut,
    memberBodyContainsPoint,
    memberBodyIntersectsBox
};

export default enggBodyFrames;
