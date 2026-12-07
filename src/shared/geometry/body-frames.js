/* Engineering drawing body frames - the local geometry every attachment reads. */
import { BEAM_HALF_DEPTH, SUPPORT_FACE_CLEARANCE } from "../rendering/latex/symbol-sizes.js";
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
 * `depth: 12` and both the canvas and the source writer draw with. It used to
 * be a private `3` here, which is half the bar the rest of the application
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
        const atStart = positionOn(frame, attachment) <= frame.length / 2;
        const sign = atStart ? -1 : 1;

        /*
         * THE WALL IS ON THE MEMBER'S FACE. The render point is the
         * attachment pushed OUT to the face along the member's normal -
         * so a wall drawn across the face sits exactly on it, not a
         * clearance beyond, and not buried along the centreline.
         */
        const render = {
            x: attachment.x + frame.normal.x * side * frame.halfDepth,
            y: attachment.y + frame.normal.y * side * frame.halfDepth
        };

        return {
            attachment: { ...attachment }, render, side,
            distance: positionOn(frame, attachment), frame,
            orientation: Math.atan2(frame.tangent.y * sign, frame.tangent.x * sign)
        };
    }

    /*
     * The offset from the centreline out to the member's own face, and a little
     * beyond it so a triangular symbol sits clear of the drawn body. A FIXED
     * support sits ON the face - no clearance - because its wall is the end of
     * the member rather than a mark beside it.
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
 *   ATTACHED   the member's outward normal - the side the symbol hangs - and
 *              the CONTACT POINT on the member's face (the render point
 *              stepped back by the clearance). A fixed support's wall sits ON
 *              the face, so its contact is its render point.
 *
 *   FREE       the stored angle, which is a SCREEN angle: down the sheet is
 *              +90 degrees. A support the student has not turned (0) hangs
 *              straight down, so it is drawn upright - apex up, ground below -
 *              exactly as it is under a level member. Any other angle is the
 *              student's own facing, honoured as it is.
 *
 * The result is a unit vector and a contact point, in world coordinates. A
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

        const side = defaultSide(frame, geometry.flipped === true);

        const out = {
            x: frame.normal.x * side,
            y: frame.normal.y * side
        };

        const fixed = object.type === "fixed-support";

        /*
         * THE CONTACT POINT IS THE MEMBER'S FACE, FOR EVERY SUPPORT.
         *
         * `render` is half the member's depth out from its centreline, which IS
         * the face; a fixed support's `render` is the face already (its
         * placement puts it there). The apex - the triangle's tip or the wall's
         * near end - therefore lands ON the face, so the symbol touches the
         * body it supports rather than floating a gap below it.
         */
        const face = render;

        const inset = fixed ? 0 : SUPPORT_CLEARANCE;

        return {
            out,
            /* See the free-support note below: `across` is the base on paper. */
            across: { x: out.y, y: -out.x },
            contact: {
                x: face.x - out.x * inset,
                y: face.y - out.y * inset
            },
            placement
        };
    }

    /* A FREE SUPPORT. Its stored angle is a screen angle; 0 means "down". */
    const stated = Number(geometry.orientation);

    /*
     * A SUPPORT THE STUDENT HAS NOT TURNED IS UPRIGHT.
     *
     * The symbol is drawn by `appendSupportSymbol` from an angle where 0 is
     * ACROSS the sheet (`out = (cos, sin)`), while the symbol's own convention
     * is "0 means down". Treating a stored 0 as `sin(0) = 0` therefore gave a
     * horizontal `out` - a free support laid on its side - so an unturned one
     * takes the "down the sheet" direction here, exactly as the painter does.
     */
    const radians =
        Number.isFinite(stated) && stated !== 0 ? stated : Math.PI / 2;

    const out = { x: Math.cos(radians), y: Math.sin(radians) };

    return {
        out,
        /*
         * `across` IS THE BASE DIRECTION ON PAPER.
         *
         * A world point is `contact + out * u + across * v` with y growing UP,
         * and the painter draws the symbol in SCREEN space (y growing down)
         * before projecting it. To land on the same pixel, the world `across`
         * has its vertical component negated relative to the screen
         * perpendicular - without that, a base that should be horizontal came
         * out mirrored about the symbol's axis.
         */
        across: { x: out.y, y: -out.x },
        contact: { x: render.x, y: render.y },
        placement: null
    };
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
    supportFrameFor
};

export default enggBodyFrames;
