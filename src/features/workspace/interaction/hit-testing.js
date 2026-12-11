/*
 * Hit-testing: which feature is under the pointer.
 */

import enggFeatureGeometry from "../../../shared/geometry/feature-geometry.js";
import { coordinateSystemArms } from "../../../shared/geometry/feature-handles.js";
import enggDrawingState from "../../../shared/model/drawing-state.js";
import enggAnalysisDependencies from "../model/analysis/analysis-dependencies.js";
import enggMathModel from "../math/math-model.js";
import enggLoadProfile from "../model/analysis/load-profile.js";
import enggDrawingRotationalArrow from "../model/analysis/rotational-arrow.js";
import enggJunction from "../model/fluids/junction.js";
import enggAnnotationModel from "../model/annotations/annotation-model.js";
import enggAnnotate from "../model/annotations/annotate-model.js";
import { resistorPoints } from "../model/thermodynamics/resistor.js";
import { stressArrowPaths } from "../../../shared/geometry/stress-element.js";
import { boundaryStressDrawing } from "../../../shared/geometry/boundary-stress.js";
import { selectionBounds, inkOf, inkRuns } from "../../../shared/selection/selection-transform.js";
import { turbineCompressorPoints } from "../model/thermodynamics/turbine-compressor.js";
import { nozzleDiffuserPaths } from "../model/thermodynamics/nozzle-diffuser.js";
import { rankineCycleDiagram } from "../model/thermodynamics/rankine-cycle.js";
import { fanPaths } from "../model/thermodynamics/fan.js";
import { tankPaths } from "../model/thermodynamics/tank.js";
import enggDimensionModel from "../model/dimensions/dimension-model.js";
import { distance, distanceToSegment } from "../../../shared/geometry/points.js";
import { bodyTolerance, minimumTargetRadius } from "./pointer-precision.js";
import { isSignalLine, signalLinePath } from "../../../shared/model/signal-line.js";
import { isProcessDiagram, processDiagramPaths } from "../model/thermodynamics/saturation-curve.js";
import { processPathPoints } from "../model/thermodynamics/process-curves.js";
import { cylinderPoint, isPistonCylinder, pistonFraction, stopperPaths } from "../model/thermodynamics/piston-cylinder.js";
import enggPipeDuct from "../model/fluids/pipe-duct.js";
import { gainTrianglePoints, isControlBlock, isGain, isSum } from "../../../shared/model/plant.js";
import enggFlowArrow from "../model/fluids/flow-arrow.js";
import enggReducer from "../model/fluids/reducer-expander.js";
import enggEquipment from "../model/fluids/inline-equipment.js";
import enggVessel from "../model/fluids/reservoir-tank.js";
import enggFluidLevel from "../model/fluids/fluid-level.js";
import enggFlowArrows from "../model/fluids/flow-arrows.js";
import enggPressureProfile from "../model/fluids/pressure-profile.js";
import enggFlowProfile from "../model/fluids/flow-profile.js";
import enggSectionPlane from "../model/fluids/section-plane.js";
import { polygonContainsPoint } from "../model/fluids/fluids-shared.js";
import { heatContainsPoint, heatObjectPoints } from "../model/heat-transfer/heat-hit.js";

/*
 * THE POINT PRIMITIVES ARE RE-EXPORTED, NOT RE-DEFINED.
 *
 * `distanceToSegment` and `distance` live in core/geometry/points.js. Both
 * used to be written out here AND in dimension-inference AND in the sketch
 * editor, which is three copies of one clamp - and three chances for a hit
 * test and a snap to disagree about whether a click landed on a line.
 *
 * They are re-exported so the modules that already import them from THIS file
 * keep working; the import above is what makes them usable inside it as well,
 * since a re-export does not bring a name into scope.
 */
export { distance, distanceToSegment };
import { drawingCanvas } from "../dom.js";
import { COORDINATE_SYSTEM_TYPE } from "../constants.js";
import { axisLabelPositions } from "../../../shared/geometry/axis-labels.js";
import { drawingState } from "../editor-state.js";
import { momentIsClockwise } from "../../../shared/rendering/vector-render.js";
import { isConnectionType, isSupportType, isAreaType } from "../../../shared/model/feature-types.js";
import enggStaticsLabel from "../../../shared/geometry/statics-label.js";
import enggBodyFrames from "../../../shared/geometry/body-frames.js";
import { supportSymbol, drawnSupportSize } from "../../../shared/rendering/latex/support-symbol.js";

/*
 * ========================================================
 * A SUPPORT'S SYMBOL, WHERE IT IS DRAWN
 * ========================================================
 *
 * A support's ink is not its stored point: the point is the apex that touches
 * the member, and the triangle, the ground, their hatching and a roller's
 * wheels all hang off it. So a click is tested against the DRAWN symbol, read
 * from the same numbers the painter uses, rather than against the one point
 * the object stores.
 *
 * WHICH WAY IT HANGS is asked of `supportFrameFor` - the one answer the size
 * grip and the painter also use - so a click and the grip always land on the
 * triangle that is actually painted.
 */
function supportInkContains(object, point, tolerance) {
    const frame = enggBodyFrames.supportFrameFor(object, drawingState.objects);

    if (!frame || !point) {
        return false;
    }

    const size = drawnSupportSize(object.geometry?.supportSize);
    const symbol = supportSymbol(object.type, size);

    /*
     * THE SAME AXES THE PAINTER DRAWS WITH.
     *
     * `frame.out` points away from the member (for a pin, roller and smooth
     * support, the side that faces down the sheet) and `u` runs out along it,
     * while `frame.across` runs along `v`. The pair comes from the shared frame
     * - the one the painter, the selection box and the size grip also read - so
     * a click is tested against the symbol that is actually painted rather than
     * one rebuilt here with its own sign convention.
     */
    const across = frame.across || { x: frame.out.y, y: -frame.out.x };

    const at = (u, v) => ({
        x: frame.contact.x + frame.out.x * u + across.x * v,
        y: frame.contact.y + frame.out.y * u + across.y * v
    });

    const onSegment = (from, to) =>
        distanceToSegment(point, at(from.u, from.v), at(to.u, to.v)) <= tolerance;

    if (symbol.lines.some((line) => onSegment(line.from, line.to))) {
        return true;
    }

    if (
        symbol.polygons.some((polygon) => {
            const corners = polygon.points.map((corner) => at(corner.u, corner.v));

            if (corners.length >= 3 && pointInPolygon(point, corners)) {
                return true;
            }

            return corners.some((corner, index) =>
                distanceToSegment(point, corner, corners[(index + 1) % corners.length]) <= tolerance
            );
        })
    ) {
        return true;
    }

    return symbol.circles.some((circle) => {
        const centre = at(circle.centre.u, circle.centre.v);

        return Math.abs(distance(point, centre) - circle.radius) <= tolerance ||
            distance(point, centre) <= circle.radius;
    });
}

/* Whether a point lies inside a triangle - the Flow Arrow's pickable area. */
function pointInTriangle(point, a, b, c) {
    if (!point || !a || !b || !c) {
        return false;
    }

    const side = (from, to) => (point.x - to.x) * (from.y - to.y) - (from.x - to.x) * (point.y - to.y);

    const first = side(a, b);
    const second = side(b, c);
    const third = side(c, a);

    const hasNegative = first < 0 || second < 0 || third < 0;
    const hasPositive = first > 0 || second > 0 || third > 0;

    return !(hasNegative && hasPositive);
}

/*
 * The distance from a point to a closed outline.
 *
 * A body made of corners is picked as one shape, so the
 * test is against its whole outline rather than against a
 * single stored anchor point.
 */
function distanceToPolygon(
    point,
    corners
) {
    if (
        !Array.isArray(corners) ||
        corners.length < 2
    ) {
        return Infinity;
    }

    return corners.reduce(
        (nearest, corner, index) => {
            const next =
                corners[
                    (index + 1) %
                        corners.length
                ];

            return Math.min(
                nearest,
                distanceToSegment(
                    point,
                    corner,
                    next
                )
            );
        },
        Infinity
    );
}

function pointInPolygon(point, corners) {
    if (!Array.isArray(corners) || corners.length < 3) {
        return false;
    }

    let inside = false;

    for (let index = 0, previous = corners.length - 1; index < corners.length; previous = index, index += 1) {
        const currentCorner = corners[index];
        const previousCorner = corners[previous];
        const crossesRay =
            (currentCorner.y > point.y) !== (previousCorner.y > point.y) &&
            point.x <
                ((previousCorner.x - currentCorner.x) * (point.y - currentCorner.y)) /
                    (previousCorner.y - currentCorner.y) +
                    currentCorner.x;

        if (crossesRay) {
            inside = !inside;
        }
    }

    return inside;
}

/*
 * ============================================================
 * A CLICK ANYWHERE ON AN OBJECT SELECTS IT
 * ============================================================
 *
 * THE EDGE TESTS BELOW ARE FOR PICKING BETWEEN OBJECTS; THIS IS FOR PICKING
 * ONE. A student clicking inside a shape is clicking the shape - that is what
 * "select" means - and for a long time every closed shape was picked by its
 * EDGES only, so the middle of a rectangle, a triangle or a graph was dead
 * space. The one exception was a filled freeform polygon.
 *
 * It is applied to every CLOSED object, filled or not: a rectangle, a triangle,
 * a polygon, a freeform polygon, a region, a body. A shape that is filled is
 * obviously a surface; an unfilled one is still ONE thing to the eye, and the
 * requirement is that any area within or on an object selects it.
 *
 * IT IS DELIBERATELY NOT APPLIED TO OPEN GEOMETRY - a line, a polyline, an arc,
 * a cable, a load's field, a leader - because an open shape has no interior to
 * be inside of, and a line's bounding rectangle would swallow clicks meant for
 * the drawing around it.
 */
function enclosedByOutline(point, corners, tolerance) {
    if (!Array.isArray(corners) || corners.length < 3) {
        return false;
    }

    if (pointInPolygon(point, corners)) {
        return true;
    }

    /* Within the tolerance of an edge counts as "on the object" too. */
    return corners.some((corner, index) =>
        distanceToSegment(point, corner, corners[(index + 1) % corners.length]) <= tolerance
    );
}

/*
 * ========================================================
 * IS A POINT ON AN ELBOW?
 * ========================================================
 *
 * An elbow is a curved fitting, so it is picked against the CURVE it draws -
 * not against its corner point alone. When a bend radius exists and fits, the
 * curve is sampled from the same `elbowGeometry` the renderer draws with, so
 * what the student sees and what they can click are the same thing.
 *
 * WHEN THERE IS NO DRAWABLE CURVE the elbow still has to be selectable, because
 * it is still a feature with properties to edit. It falls back to the sharp
 * corner itself, which is where the fitting is - so a radius-less elbow remains
 * clickable at the point the two runs meet.
 */
function elbowContainsPoint(
    object,
    point,
    tolerance
) {
    const geometry = object.geometry || {};

    const curves = enggPipeDuct.elbowGeometry(
        geometry.previous,
        geometry.position,
        geometry.next,
        (object.engineering || {}).bendRadius
    );

    if (!curves) {
        return Boolean(
            geometry.position &&
                distance(point, geometry.position) <= tolerance * 2
        );
    }

    const sweep =
        ((curves.endAngle - curves.startAngle + Math.PI * 3) %
            (Math.PI * 2)) -
        Math.PI;

    const steps = 12;

    for (let index = 0; index <= steps; index += 1) {
        const angle = curves.startAngle + (sweep * index) / steps;

        const sample = {
            x: curves.centre.x + curves.radius * Math.cos(angle),
            y: curves.centre.y + curves.radius * Math.sin(angle)
        };

        if (distance(point, sample) <= tolerance) {
            return true;
        }
    }

    /*
     * THE CORNER ITSELF IS PICKABLE. The arc samples leave a wedge of dead
     * space at each end of the bend, and at a sharp corner the two sampled
     * ends are far apart - a click on the corner the fitting sits at is a
     * click on the fitting.
     */
    if (geometry.position && distance(point, geometry.position) <= tolerance * 2) {
        return true;
    }

    return false;
}

/*
 * A rigid body stores the same shape as a rectangle, so
 * every shared rectangle path can treat the two alike.
 * This keeps one geometry implementation rather than a
 * parallel set of rigid-body branches.
 */
export function isRectangleLike(
    object
) {
    return Boolean(
        object &&
        (object.type === "rectangle" ||
            object.type === "rigid-body")
    );
}

/*
 * Is a point on an annotation's words?
 *
 * An annotation has no geometry, so it cannot be picked by proximity to
 * a shape. It is picked the way a reader picks text: by whether the
 * pointer is on the words themselves.
 *
 * The box is worked out from the text the annotation actually shows -
 * asked of the annotation model, so it matches what is drawn, and works
 * before the first render as well as after - and from the font size and
 * line height the renderer uses. A generous margin is added because
 * text is hard to hit with a pointer and a label that cannot be grabbed
 * is a label that cannot be moved, which is the one thing the student
 * most needs to do with it.
 */
function annotationContainsPoint(
    object,
    point
) {
    const placement =
        object.placement;

    if (
        !placement ||
        !Number.isFinite(placement.x) ||
        !Number.isFinite(placement.y)
    ) {
        return false;
    }

    if (object.visible === false) {
        return false;
    }

    const text =
        annotationTextOf(object) || "";

    const fontSize =
        Number(object.style?.fontSize) || 12;

    const lines = String(text)
        .split("\n")
        .filter((line) => line.length > 0);

    if (lines.length === 0) {
        return false;
    }

    const lineHeight = fontSize * 1.2;

    const widest = Math.max(
        ...lines.map((line) => line.length)
    );

    const halfWidth =
        (widest * fontSize * 0.58) / 2 +
        fontSize * 0.5;

    const halfHeight =
        (lines.length * lineHeight) / 2 +
        fontSize * 0.35;

    return (
        Math.abs(point.x - placement.x) <= halfWidth &&
        Math.abs(point.y - placement.y) <= halfHeight
    );
}

/*
 * The text an annotation currently shows.
 *
 * Delegated to the annotation model, which resolves a generated label
 * from its feature and returns a note's own wording. Read here rather
 * than from `object.text`, because for a generated label that field is
 * deliberately empty - the text is derived, and using the stored field
 * would hit-test against nothing at all.
 */
function annotationTextOf(
    object
) {
    try {
        return (
            enggAnnotationModel.textFor(
                object,
                drawingState
            ) || object.text || ""
        );
    } catch (error) {
        return object.text || "";
    }
}

/*
 * ========================================================
 * AN ANNOTATE FEATURE, BY ITS DRAWN FORM
 * ========================================================
 *
 * A note is picked on its words, like a legacy annotation. A LEADER, an
 * ARROW and a TABLE are picked on their LINES as well, because a mark that
 * is mostly a line must be grabbable anywhere along it - a student aiming
 * at a leader's stem means the leader, not the paragraph at its end.
 *
 * The tolerance is a few screen pixels converted to drawing units, so the
 * pick target is the same physical size at any zoom, and it is SMALL: a
 * tight box around what is drawn, never a huge region that a tiny mark
 * would claim (spec 62).
 */
function annotateContainsPoint(object, point) {
    if (object.visible === false) {
        return false;
    }

    const geometry = object.geometry || {};

    const tolerance =
        ANNOTATE_PICK_TOLERANCE_PIXELS /
        Math.max(drawingState.camera.zoom, 0.25);
    if (object.metadata?.thermodynamicsKind === "electric-work") {
        const points = resistorPoints(geometry);
        return points.some((end, index) => index > 0 && distanceToSegment(point, points[index - 1], end) <= tolerance);
    }
    if (object.metadata?.thermodynamicsKind === "mechanical-work") {
        return fanPaths(geometry).some(points => points.some((end, index) =>
            index > 0 && distanceToSegment(point, points[index - 1], end) <= tolerance));
    }

    /*
     * THE WORDS. Every kind has a text box at a placement - the note's
     * prose, a label's tag, a symbol's glyph, a tolerance's value, a
     * callout's box. A kind with no text (an arrow, a bare table) simply
     * matches nothing here and falls through to its geometry.
     */
    const textBox = enggAnnotate.textBoundsOf(object, drawingState);
    if (textBox && point.x >= textBox.minX && point.x <= textBox.maxX &&
        point.y >= textBox.minY && point.y <= textBox.maxY) return true;

    /*
     * THE LINE. A leader, a callout's stem and an arrow are grabbed along
     * their length, within the pick tolerance.
     */
    if (geometry.start && geometry.end) {
        if (
            distanceToSegment(
                point,
                geometry.start,
                geometry.end
            ) <= tolerance
        ) {
            return true;
        }
    }

    /*
     * A TABLE'S GRID. Its box is rows x columns cells, so the pick is the
     * whole rectangle the drawn table occupies.
     */
    if (object.annotateKind === "table" && geometry.position) {
        const width = enggAnnotate.tableWidthOf(object);
        const height = enggAnnotate.tableHeightOf(object);

        const withinX =
            point.x >= geometry.position.x - tolerance &&
            point.x <= geometry.position.x + width + tolerance;

        const withinY =
            point.y >= geometry.position.y - tolerance &&
            point.y <= geometry.position.y + height + tolerance;

        if (withinX && withinY) {
            return true;
        }
    }

    /*
     * A POINT-PLACED MARK WITH NO TEXT - a bare dot or crosshair. Picked
     * within the same small tolerance of its anchor.
     */
    const anchor = geometry.position || geometry.end || geometry.start;
    if (anchor && !annotateTextOf(object)) {
        return distance(point, anchor) <= tolerance;
    }

    return false;
}

/*
 * The text an annotate feature shows, from the model so a symbol's glyph or
 * a tolerance's value is what is measured rather than a stored field.
 */
function annotateTextOf(object) {
    try {
        return enggAnnotate.textOf(object) || object.text || "";
    } catch (error) {
        return object.text || "";
    }
}

/*
 * A tight pick tolerance in SCREEN pixels, converted to drawing units at
 * the call site so it does not vary with zoom.
 */
const ANNOTATE_PICK_TOLERANCE_PIXELS = 6;

/*
 * The feature a targeted annotate tool would attach to, under the pointer.
 *
 * A thin wrapper over the shared hit test, kept here so the creation layer
 * does not reach into the model directly and so "what can a label name"
 * has one answer: whatever the ordinary pick finds, minus the annotations
 * themselves (an annotation is not a feature to hang another off).
 */
export function hitTestAnnotateTarget(point) {
    const object = objectAtPoint(point);

    if (!object) {
        return null;
    }

    if (
        object.type === "annotate" ||
        object.type === "annotation" ||
        object.type === "dimension"
    ) {
        return null;
    }

    return object;
}

/*
 * Is a point on a dimension's drawn graphics?
 *
 * The same reasoning as an annotation, for the same reason: a dimension
 * is a measurement plus a presentation, and the presentation - its
 * dimension line, its text, its witness lines - is what the student
 * aims at when they want to move it.
 *
 * The extent is taken from the dimension's own graphics, so the hit area
 * is exactly the marks on the drawing rather than a box guessed at here.
 */
function dimensionContainsPoint(
    object,
    point,
    tolerancePixels = DIMENSION_PICK_TOLERANCE_PIXELS
) {
    const graphics =
        safeDimensionGraphics(object);

    if (!graphics) {
        return false;
    }

    /*
     * A GENEROUS, INVISIBLE TARGET.
     *
     * Every mark a dimension draws is reachable: the dimension line,
     * the arrowheads at its ends, the witness lines running back to the
     * geometry, the arc of an angular dimension, and the text itself.
     * A student aims at whichever of those they can see, so whichever
     * they aim at has to be pickable.
     *
     * The tolerance is in SCREEN pixels divided by zoom, so it stays
     * the same physical size on the glass at any magnification - and
     * it affects only this test. Nothing is drawn any thicker.
     */
    const tolerance =
        tolerancePixels /
        Math.max(
            drawingState.camera.zoom,
            0.25
        );

    /*
     * The dimension LINE: the main thing a student aims at, and the
     * one that reads as "the dimension" rather than as its number.
     */
    if (
        graphics.line &&
        distanceToSegment(
            point,
            graphics.line[0],
            graphics.line[1]
        ) <= tolerance
    ) {
        return true;
    }

    /*
     * THE TEXT, AS A BOX AROUND THE GLYPHS.
     *
     * The number is drawn as text CENTRED on the frame's centre, so the frame
     * carries a centre and no extent - and testing the point against that centre
     * alone made the label a single-pixel target. The box is built from the
     * label's own measured size (the model's `label`), padded by the tolerance,
     * turned with the frame's angle, so what is pickable is what is drawn.
     */
    if (
        pointInQuad(
            point,
            dimensionTextHitBox(graphics, tolerance)
        )
    ) {
        return true;
    }

    /*
     * The ARC, for an angular dimension, which has no straight line.
     */
    if (
        Array.isArray(graphics.arc) &&
        graphics.arc.length > 1
    ) {
        for (
            let i = 1;
            i < graphics.arc.length;
            i += 1
        ) {
            if (
                distanceToSegment(
                    point,
                    graphics.arc[i - 1],
                    graphics.arc[i]
                ) <= tolerance
            ) {
                return true;
            }
        }
    }

    /*
     * WITNESS LINES last: they are thin and dashed, so claiming them
     * before the line and the text would make the label's edges steal
     * clicks meant for the feature it describes.
     */
    return (graphics.extensions || []).some(
        ([from, to]) =>
            from &&
            to &&
            distanceToSegment(point, from, to) <= tolerance
    );
}

/*
 * THE BOX A DIMENSION'S NUMBER OCCUPIES, in world coordinates.
 *
 * From the model's own measured label (`graphics.label`, in drawing units)
 * around the frame's centre, turned by the frame's angle - so an upright
 * dimension's label is an upright box and a vertical dimension's is the tall
 * one that is drawn. Padded by the pick tolerance, so the number is as easy to
 * hit as the line is.
 *
 * Null when there is no label: a dimension with no text has nothing to click.
 * `pointInQuad` answers false for that.
 */
function dimensionTextHitBox(graphics, tolerance) {
    const frame = graphics?.textFrame;

    const centre = frame
        ? { x: frame.x ?? frame.center?.x, y: frame.y ?? frame.center?.y }
        : null;

    const label = graphics?.label;

    if (
        !label ||
        !centre ||
        !Number.isFinite(centre.x) ||
        !Number.isFinite(centre.y) ||
        !String(graphics.text ?? "").trim()
    ) {
        return null;
    }

    const pad = Number(tolerance) || 0;

    const halfWidth = Math.max(0, Number(label.halfWidth) || 0) + pad;
    const halfHeight = Math.max(0, Number(label.halfHeight) || 0) + pad;

    const radians = ((Number(frame.angle) || 0) * Math.PI) / 180;

    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const corner = (dx, dy) => ({
        x: centre.x + dx * cos - dy * sin,
        y: centre.y + dx * sin + dy * cos,
    });

    return [
        corner(-halfWidth, -halfHeight),
        corner(halfWidth, -halfHeight),
        corner(halfWidth, halfHeight),
        corner(-halfWidth, halfHeight),
    ];
}

/*
 * Whether a point is inside a quadrilateral given in order.
 *
 * Four half-plane tests are exact for a convex quad, which a text box is - and
 * an empty or malformed box answers false rather than being treated as
 * everything.
 */
function pointInQuad(point, quad) {
    if (
        !point ||
        !Array.isArray(quad) ||
        quad.length !== 4 ||
        quad.some((corner) => !corner || !Number.isFinite(corner.x) || !Number.isFinite(corner.y))
    ) {
        return false;
    }

    let sign = 0;

    for (let index = 0; index < 4; index += 1) {
        const a = quad[index];
        const b = quad[(index + 1) % 4];

        const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);

        if (Math.abs(cross) < 1e-12) {
            continue;
        }

        const side = cross > 0 ? 1 : -1;

        if (sign === 0) {
            sign = side;
        } else if (side !== sign) {
            return false;
        }
    }

    return true;
}

/*
 * A dimension's graphics, or null if it cannot be drawn.
 *
 * A dimension whose source has been deleted, or whose measurement
 * cannot be resolved, has no graphics. It must be unpickable rather
 * than throwing during a hit test.
 */
export function safeDimensionGraphics(
    object
) {
    try {
        return (
            enggDimensionModel.graphicsFor(
                object,
                drawingState
            ) || null
        );
    } catch (error) {
        return null;
    }
}

// Match the visible selection frame, including its three-pixel padding.
export function boundarySelectionAtPoint(point) {
    const tolerance = 8 / (enggDrawingState.BASE_PIXELS_PER_UNIT * drawingState.camera.zoom);
    const selected = new Set(drawingState.selection.selectedObjectIds);
    return drawingState.objects.findLast(object => {
        if (!selected.has(object.id) || !object.metadata?.boundaryStress || object.locked || object.visible === false) return false;
        const box = selectionBounds([object], [object.id]);
        return box && point.x >= box.minX - tolerance && point.x <= box.maxX + tolerance &&
            point.y >= box.minY - tolerance && point.y <= box.maxY + tolerance;
    }) || null;
}

/*
 * ========================================================
 * IS THE POINTER ON A RUN OF INK?
 * ========================================================
 *
 * The click test for the shared ink description (`inkOf`): the distance from the
 * pointer to the nearest point or SEGMENT of one run, against the pick
 * tolerance. A run of one point is a mark, and is picked by its distance; a run
 * of more is a path, and is picked anywhere along it.
 *
 * The tolerance is an AIM allowance in drawing units, already divided by the
 * zoom by the caller - nothing here is drawn any thicker for it.
 */
function inkRunNearPoint(run, point, tolerance) {
    if (!Array.isArray(run) || !run.length) {
        return false;
    }

    if (run.length === 1) {
        return distance(point, run[0]) <= tolerance;
    }

    for (let index = 1; index < run.length; index += 1) {
        if (distanceToSegment(point, run[index - 1], run[index]) <= tolerance) {
            return true;
        }
    }

    return false;
}

/*
 * WHETHER A FEATURE'S INK IS A CLOSED OUTLINE, so its interior is pickable.
 *
 * Asked of the TYPE - the shared trait table, plus the heat-transfer shapes
 * that are drawn as rectangles. An open shape (a line, a curve, a span) has no
 * interior, and treating its bounding box as one would let a diagonal line
 * swallow every click inside the rectangle around it.
 */
function isClosedInk(object) {
    return Boolean(
        object &&
            (isAreaType(object.type) ||
                object.type === "freeform-polygon" ||
                object.type === "thermal-region" ||
                object.type === "composite-wall" ||
                object.type === "fin" ||
                object.type === "control-volume")
    );
}

export function objectAtPoint(
    point
) {
    /*
     * THE TOLERANCE IS THE INPUT'S, NOT A CONSTANT.
     *
     * A mouse keeps its established four pixels. A finger is given a target it
     * can actually cover, and a stylus sits between them - so a thin line is as
     * pickable on a tablet as it is with a mouse, without any line becoming
     * visually thicker.
     */
    const tolerance =
        bodyTolerance(
            undefined,
            drawingState.camera.zoom
        );

    /*
     * DIMENSIONS AND ANNOTATIONS ARE PICKED FIRST.
     *
     * A dimension and an annotation are drawn ON TOP of the geometry
     * they describe - a dimension line runs above a beam, its witness
     * lines touch it, its text sits across the middle of it. Deciding
     * the pick by draw order alone means clicking "125 mm" can select
     * the beam underneath, which is never what the student meant: they
     * aimed at the number.
     *
     * So they are tested first, as a class. If one is under the
     * pointer it wins outright, and only if none is does the ordinary
     * geometry scan run.
     *
     * A deliberate departure from z-order, and confined to this pair of
     * types: among dimensions and annotations themselves normal draw
     * order still decides, so overlapping labels behave as they look.
     */
    /*
     * A STATICS OBJECT'S OWN LABEL IS PICKED BY ITS WORDS, BEFORE THE GEOMETRY.
     *
     * The label is PART of the object - not a second feature - so a click on it
     * must select the object it belongs to. It is tested ahead of the shape for
     * the same reason a dimension is: a load's label sits close to its arrows
     * and a force's past its head, so deciding by proximity alone would make
     * the label unclickable and, with it, undraggable - and dragging it is the
     * one gesture that moves it.
     */
    const overlay =
        pickStaticsLabel(point) ||
        pickDerivedMagnitude(point) ||
        pickDimensionOrAnnotation(point);

    if (overlay) {
        return overlay;
    }

    return [
        ...drawingState.objects
    ]
        .reverse()
        .find(
            object => {
                const geometry =
                    object.geometry;

                /*
                 * A HIDDEN OBJECT CANNOT BE CLICKED.
                 *
                 * It is not drawn, so a click where it would have been must
                 * reach whatever is behind it - or nothing, which then means
                 * "empty canvas". Selecting something invisible would be the
                 * worst of both: the student cannot see what they grabbed, and
                 * the thing they meant to click was blocked by it.
                 *
                 * The object stays in the Objects list, where it can be
                 * selected, inspected and shown again - this only stops the
                 * CANVAS from picking it.
                 */
                if (object.visible === false) {
                    return false;
                }

                /*
                 * A PIPE ASSEMBLY IS A CONTAINER, AND IS NEVER PICKED.
                 *
                 * It draws nothing, so there is no ink to aim at - and picking it
                 * by proximity would put an invisible box round the system that
                 * swallows clicks meant for the pipes inside it. It is selected
                 * from its ROW in the Objects tab instead, which is where a
                 * container belongs.
                 */
                if (object.type === "pipe-assembly") {
                    return false;
                }

                /*
                 * AN ANNOTATION IS HIT BY ITS TEXT, not by geometry.
                 *
                 * Every other feature is found by how close the pointer
                 * is to its shape, which is right for a shape and wrong
                 * for a piece of writing: an annotation has no geometry
                 * at all, so the proximity tests below never match it
                 * and a label the student has just placed cannot be
                 * clicked to select, dragged, or edited.
                 *
                 * So the test is the question a reader asks - is the
                 * pointer on the words? - measured against the box the
                 * annotation's own text occupies, at the position it
                 * actually sits.
                 *
                 * Measured from the annotation model rather than from
                 * the DOM so the hit area cannot drift from what is
                 * drawn, and so it works the same before and after the
                 * first render.
                 */
                if (
                    object.type === "annotation"
                ) {
                    return (
                        annotationContainsPoint(
                            object,
                            point
                        )
                    );
                }

                /*
                 * AN ANNOTATE FEATURE IS HIT BY ITS OWN DRAWN FORM - a
                 * text box, a leader line, an arrow, a symbol, a table's
                 * grid - so the test is the one the renderer uses, read
                 * from the model. A leader is caught by the pen, not only
                 * by the words at the end of it, because grabbing a leader
                 * anywhere along it is what a CAD user expects.
                 */
                if (
                    object.type === "annotate"
                ) {
                    return annotateContainsPoint(
                        object,
                        point
                    );
                }

                if (
                    object.type === "dimension"
                ) {
                    return (
                        dimensionContainsPoint(
                            object,
                            point
                        )
                    );
                }

                if (
                    object.type ===
                    "coordinate-system-2d"
                ) {
                    /*
                     * The coordinate system is one feature, so
                     * clicking any of its four arms or its
                     * origin selects that single feature.
                     */
                    if (!geometry.origin) {
                        return false;
                    }

                    return (
                        distance(
                            point,
                            geometry.origin
                        ) <=
                            Math.max(
                                tolerance * 2,
                                minimumTargetRadius(
                                    undefined,
                                    drawingState.camera.zoom
                                )
                            ) ||
                        coordinateSystemArms(
                            geometry
                        ).some(
                            arm =>
                                distanceToSegment(
                                    point,
                                    arm.start,
                                    arm.end
                                ) <= tolerance
                        )
                    );
                }

                /*
                 * A HEAT TRANSFER OBJECT IS PICKED BY ITS OWN DRAWN INK.
                 *
                 * The fifteen Heat Transfer types draw from their own model -
                 * a Wall / Slab as two parallel lines, a Fin as a rotated
                 * rectangle, a Path as a polyline, a symbol as a disc. Their ink
                 * is resolved ONCE, by `inkOf` - the same list the selection
                 * frame is measured from - and the click is the distance to it:
                 * so a click anywhere on the ink selects the object, a click on
                 * the INSIDE of a closed shape does too, and what is clickable
                 * is exactly what is inside the frame the student sees.
                 *
                 * The shape's own model test (`heatContainsPoint`) is kept, so a
                 * click in the body of an open shape - between a wall's two
                 * faces, inside a region - lands on it exactly as before.
                 */
                const heat = heatContainsPoint(object, point, tolerance);

                if (heat !== null) {
                    if (heat === true) {
                        return true;
                    }

                    const runs = inkRuns(inkOf(object, drawingState));

                    if (runs.some((run) => inkRunNearPoint(run, point, tolerance))) {
                        return true;
                    }

                    return false;
                }

                /*
                 * ========================================================
                 * THE FLUIDS PIPE / DUCT RUN
                 * ========================================================
                 *
                 * A RUN IS PICKED ON EITHER OF ITS TWO BOUNDARY LINES. The
                 * student clicks a WALL of the pipe - that is what they see -
                 * and the whole feature is selected. The boundary lines are
                 * generated from the centreline, so testing the centreline for
                 * the click is the same test, and it means the two walls can
                 * never become independently selectable objects: there is one
                 * feature, and one thing to hit.
                 */
                if (object.type === "pipe-duct") {
                    return Boolean(
                        geometry.start &&
                            geometry.end &&
                            distanceToSegment(
                                point,
                                geometry.start,
                                geometry.end
                            ) <= tolerance
                    );
                }

                /*
                 * AN ELBOW IS PICKED ALONG ITS CURVED CENTRELINE, which is
                 * the only place a fitting physically is. The curve is
                 * approximated by its two tangent ends and the corner for the
                 * hit test, so clicking anywhere along the bend selects the
                 * whole fitting.
                 */
                if (object.type === "elbow") {
                    return elbowContainsPoint(object, point, tolerance);
                }

                /*
                 * A JUNCTION IS PICKED AGAINST ITS OWN CONTOUR - the same loop
                 * the canvas draws and the source writes, so what a student can
                 * click is exactly the fitting they can see.
                 */
                if (object.type === "junction") {
                    return enggJunction.junctionContainsPoint(object, point, tolerance);
                }

                /*
                 * ========================================================
                 * A FLOW ARROW IS PICKED ON ITS HEAD, NOT ON ITS PIPE
                 * ========================================================
                 *
                 * The arrow sits ON a run, so a press near it is also near the
                 * pipe. Testing the arrow's own triangle and nothing else is
                 * what keeps the two selectable separately: the head is a small
                 * closed shape, so clicking it selects the arrow and clicking
                 * the wall beside it still selects the pipe.
                 *
                 * The corners come from the model's `flowArrowHead` - the same
                 * three points the canvas draws - so what can be clicked is
                 * exactly what is painted.
                 */
                /*
                 * ========================================================
                 * THE SCHEMATIC TOOLS
                 * ========================================================
                 *
                 * Each is picked by its OWN drawn form, read from its model - so
                 * what can be clicked is exactly what is painted, and a symbol
                 * is never picked by a box that is bigger than its ink.
                 */
                if (enggReducer.isReducerType(object.type)) {
                    const outline = enggReducer.outlineOf(object);

                    return polygonContainsPoint(point, outline, tolerance);
                }

                if (enggEquipment.isEquipmentType(object.type)) {
                    return enggEquipment.equipmentContainsPoint(object, point, tolerance);
                }

                if (enggVessel.isVesselType(object.type)) {
                    /* A vessel is picked by its walls OR anywhere inside it. */
                    return (
                        enggVessel.vesselContainsPoint(object, point, tolerance) ||
                        enggVessel
                            .vesselSegments(object)
                            .some((side) => distanceToSegment(point, side.start, side.end) <= tolerance)
                    );
                }

                if (enggFluidLevel.isFluidLevelType(object.type)) {
                    return enggFluidLevel.levelContainsPoint(object, point, tolerance);
                }

                if (enggFlowArrows.isFlowDirectionType(object.type)) {
                    return enggFlowArrows.directionContainsPoint(object, point, tolerance);
                }

                /*
                 * A FLOW PROFILE IS PICKED INSIDE ITS FRAME, exactly as the
                 * Pressure Profile is - it is the same graph, and a student aiming
                 * at one aims at the whole plot area rather than at a one-pixel
                 * axis.
                 */
                if (enggFlowProfile.isFlowProfileType(object.type)) {
                    const frame = enggFlowProfile.profileFrame(object);

                    if (!frame) {
                        return false;
                    }

                    return (
                        point.x >= frame.position.x - tolerance &&
                        point.x <= frame.position.x + frame.width + tolerance &&
                        point.y >= frame.position.y - tolerance &&
                        point.y <= frame.position.y + frame.height + tolerance
                    );
                }

                if (enggPressureProfile.isPressureProfileType(object.type)) {
                    const frame = enggPressureProfile.profileFrame(object);

                    if (!frame) {
                        return false;
                    }

                    /*
                     * A GRAPH IS PICKED ANYWHERE INSIDE ITS FRAME. Its ink is two
                     * axes and a line, and a student aiming at a graph aims at the
                     * graph - not at a one-pixel axis.
                     */
                    return (
                        point.x >= frame.position.x - tolerance &&
                        point.x <= frame.position.x + frame.width + tolerance &&
                        point.y >= frame.position.y - tolerance &&
                        point.y <= frame.position.y + frame.height + tolerance
                    );
                }

                if (enggSectionPlane.isSectionPlaneType(object.type)) {
                    return enggSectionPlane.sectionContainsPoint(object, point, tolerance);
                }

                /*
                 * A FREE FLOW ARROW IS PICKED ALONG ITS SPAN.
                 */
                if (
                    enggFlowArrows.isFreeFlowArrowType(object.type) &&
                    !object.attachment &&
                    geometry.start &&
                    geometry.end
                ) {
                    return distanceToSegment(point, geometry.start, geometry.end) <= tolerance;
                }

                if (object.type === "flow-arrow") {
                    const shape = enggFlowArrow.flowArrowShape(object);

                    if (!shape) {
                        return false;
                    }

                    /*
                     * THE SHAFT IS PART OF THE SYMBOL. A student grabbing the
                     * line of the arrow is grabbing the arrow, so the stem is
                     * pickable for its whole length - and the head, of course.
                     * The run under it is still picked by clicking BESIDE the
                     * stem, where the pipe's own centreline is.
                     */
                    return (
                        distanceToSegment(point, shape.shaft.start, shape.shaft.end) <= tolerance ||
                        distanceToSegment(point, shape.tip, shape.barbFirst) <= tolerance * 2 ||
                        distanceToSegment(point, shape.barbFirst, shape.barbSecond) <= tolerance * 2 ||
                        distanceToSegment(point, shape.barbSecond, shape.tip) <= tolerance * 2 ||
                        pointInTriangle(point, shape.tip, shape.barbFirst, shape.barbSecond)
                    );
                }

                /*
                 * A Point Force is a vector, so it is picked
                 * along the arrow rather than only at its
                 * application point. Clicking anywhere on
                 * the arrow selects the one force, never a
                 * piece of it.
                 */
                if (object.type === "force") {
                    return (
                        (geometry.start &&
                            geometry.end &&
                            distanceToSegment(
                                point,
                                geometry.start,
                                geometry.end
                            ) <= tolerance) ||
                        (geometry.start &&
                            distance(
                                point,
                                geometry.start
                            ) <=
                                tolerance * 2)
                    );
                }

                /*
                 * A Dynamics Polar Vector is the segment from its tail to
                 * tip. Pick along the shaft and give the endpoints a slightly
                 * wider target so the arrowhead and origin remain easy to
                 * select at normal zoom.
                 */
                if (object?.engineering?.dynamicsType === "dynamics-polar-vector") {
                    return Boolean(
                        geometry.start &&
                            geometry.end &&
                            (
                                distanceToSegment(point, geometry.start, geometry.end) <= tolerance ||
                                distance(point, geometry.start) <= tolerance * 2 ||
                                distance(point, geometry.end) <= tolerance * 2
                            )
                    );
                }

                if (object?.engineering?.dynamicsType === "dynamics-angular-vector") {
                    if (!geometry.center || !(Number(geometry.radius) > 0)) {
                        return false;
                    }

                    if (distance(point, geometry.center) <= tolerance * 2) {
                        return true;
                    }

                    const sweep = Math.min(360, Math.abs(Number(geometry.sweep) || 270));
                    const direction = String(geometry.direction || "ccw").toLowerCase() === "cw" ? -1 : 1;
                    const start = Number(geometry.startAngle) || 0;
                    const segments = Math.max(1, Math.ceil(sweep / 5));

                    for (let index = 1; index <= segments; index += 1) {
                        const previousAngle = start + direction * sweep * (index - 1) / segments;
                        const currentAngle = start + direction * sweep * index / segments;
                        const previous = {
                            x: geometry.center.x + geometry.radius * Math.cos(previousAngle * Math.PI / 180),
                            y: geometry.center.y + geometry.radius * Math.sin(previousAngle * Math.PI / 180)
                        };
                        const current = {
                            x: geometry.center.x + geometry.radius * Math.cos(currentAngle * Math.PI / 180),
                            y: geometry.center.y + geometry.radius * Math.sin(currentAngle * Math.PI / 180)
                        };

                        if (distanceToSegment(point, previous, current) <= tolerance) {
                            return true;
                        }
                    }

                    return false;
                }

                /*
                 * A rigid body is a shape, so it is picked
                 * anywhere inside or on its outline rather
                 * than only at its position anchor. The test
                 * follows whichever shape the body currently
                 * has, so a circular or triangular body is as
                 * easy to click as a rectangular one.
                 */
                if (isRectangleLike(object)) {
                    if (isGain(object)) {
                        const points = gainTrianglePoints(object);

                        return pointInPolygon(point, points) ||
                            distanceToPolygon(point, points) <= tolerance;
                    }

                    const corners = enggFeatureGeometry.definingPoints(
                        geometry,
                        object.type === "rigid-body"
                            ? enggFeatureGeometry.rigidBodyShape(geometry)
                            : "rectangle"
                    );

                    return (
                        (isControlBlock(object) && pointInPolygon(point, corners)) ||
                        distanceToPolygon(point, corners) <= tolerance ||
                        pointInPolygon(point, corners)
                    );
                }

                /*
                 * A Moment is a curved arrow, so it is picked along its
                 * curve.
                 */
                if (object.type === "moment") {
                    return rotationalArrowHit(
                        object,
                        point,
                        tolerance
                    );
                }

                if (
                    object.type ===
                        "support" ||
                    object.type ===
                        "body" ||
                    object.type ===
                        "particle" ||
                    isSupportType(object.type)
                ) {
                    /*
                     * THESE ACT AT A POINT, so they are picked at their position
                     * with the same generous radius as a point.
                     *
                     * A SUPPORT DRAWN WITH A MEMBER IS PICKED WHERE IT IS DRAWN.
                     * The stored position is the symbol's render point, which is
                     * clear of the member, so the point test alone found the symbol
                     * from the middle of its gap but not from the triangle a
                     * student actually aims at. The symbol's own box covers that
                     * triangle, the ground and, for a roller, its wheels - for a
                     * turned symbol as well as an upright one.
                     */
                    if (
                        geometry.position &&
                        distance(
                            point,
                            geometry.position
                        ) <=
                            tolerance * 2
                    ) {
                        return true;
                    }

                    return isSupportType(object.type)
                        ? supportInkContains(object, point, tolerance)
                        : false;
                }

                /*
                 * A DISTRIBUTED LOAD IS A FIELD, AND THE FIELD IS WHAT
                 * YOU AIM AT.
                 *
                 * Neither load is picked at its two stored points, because
                 * almost none of a load's ink is near them: the arrows
                 * stand off the body along its normal and the envelope
                 * closes over the top of them. A load drawn as a row of
                 * arrows is a large, obvious target, and a student clicking
                 * the middle of it - which is where the envelope is - got
                 * the beam behind instead.
                 *
                 * Both branches read the SAME test out of the load module
                 * that the renderer draws from, so what is clickable is
                 * exactly what is visible at the current zoom and Vector
                 * Scale. Testing the arrows here without the envelope would
                 * fix half of it and leave the more obvious half broken.
                 *
                 * The varying load is included because it is the same
                 * picture: a row of arrows and an envelope, drawn from the
                 * same profile, and it was falling through to a test for
                 * `start` and `end` that it does not have.
                 */
                if (object.type === "load" || object.type === "varying-load") {
                    return (
                        enggLoadProfile.loadContainsPoint(
                            geometry,
                            point,
                            tolerance
                        )
                    );
                }

                if (isConnectionType(object.type)) {
                    return (
                        geometry.start &&
                        geometry.end &&
                        distanceToSegment(
                            point,
                            geometry.start,
                            geometry.end
                        ) <= tolerance
                    );
                }

                if (
                    object.type === "load" ||
                    object.type === "varying-load" ||
                    object.type === "beam" ||
                    object.type === "cable" ||
                    object.type === "shaft"
                ) {
                    /*
                     * Spans are picked along their length AND across their
                     * body. A Beam, Cable and Shaft are drawn as a BAR of some
                     * depth, so a click anywhere on the bar - its faces and its
                     * edges - picks it, not only a click near the invisible
                     * centreline. For a load this means any of its rendered
                     * arrows selects the one distributed load.
                     */
                    return (
                        geometry.start &&
                        geometry.end &&
                        enggBodyFrames.memberBodyContainsPoint(
                            object,
                            point,
                            tolerance
                        )
                    );
                }

                /*
                 * A truss the student built is picked on any of
                 * its own members, so clicking a joint or a web
                 * member selects the one Truss. Its members are
                 * rendering of that feature and are never
                 * selectable on their own.
                 */
                if (
                    object.type === "truss" &&
                    Array.isArray(geometry.members) &&
                    geometry.members.length
                ) {
                    return geometry.members.some(
                        member =>
                            distanceToSegment(
                                point,
                                member.start,
                                member.end
                            ) <= tolerance
                    );
                }

                if (object.type === "truss") {
                    return (
                        geometry.start &&
                        geometry.end &&
                        distanceToSegment(
                            point,
                            geometry.start,
                            geometry.end
                        ) <= tolerance
                    );
                }

                if (
                    object.type ===
                    "point"
                ) {
                    /*
                     * A point has no extent, so allow a
                     * slightly wider pick radius than a
                     * line so it stays easy to click.
                     */
                    return (
                        distance(
                            point,
                            geometry.position ||
                                geometry.point ||
                                geometry
                        ) <=
                        tolerance * 2
                    );
                }

                if (
                    object.type ===
                    "line"
                ) {
                    return (
                        distanceToSegment(
                            point,
                            geometry.start,
                            geometry.end
                        ) <=
                        tolerance
                    );
                }

                if (object.metadata?.boundaryStress) {
                    const angle = (Number(geometry.rotation) || 0) * Math.PI / 180;
                    const dx = point.x - geometry.position.x - geometry.width / 2;
                    const dy = point.y - geometry.position.y + geometry.height / 2;
                    const x = dx * Math.cos(angle) + dy * Math.sin(angle);
                    const y = -dx * Math.sin(angle) + dy * Math.cos(angle);
                    if (Math.abs(x) <= geometry.width / 2 && Math.abs(y) <= geometry.height / 2) return true;
                }
                if (object.metadata?.boundaryStress && boundaryStressDrawing(geometry).paths.some(({ points }) =>
                    points.some((end, index) => index > 0 && distanceToSegment(point, points[index - 1], end) <= tolerance))) {
                    return true;
                }
                if (object.metadata?.stressElement && stressArrowPaths(geometry).some(path =>
                    path.some((end, index) => index > 0 && distanceToSegment(point, path[index - 1], end) <= tolerance))) {
                    return true;
                }
                if (
                    object.type ===
                    "circle"
                ) {
                    if (isSum(object)) {
                        return distance(point, geometry.center) <= Number(geometry.radius) + tolerance;
                    }

                    return (
                        Math.abs(
                            distance(
                                point,
                                geometry.center
                            ) -
                            geometry.radius
                        ) <=
                        tolerance
                    );
                }

                if (object.metadata?.thermodynamicsKind === "tank") {
                    return tankPaths(geometry).some(path => path.some((end, index) =>
                        index > 0 && distanceToSegment(point, path[index - 1], end) <= tolerance));
                }
                if (object.metadata?.thermodynamicsKind === "nozzle-diffuser") {
                    return nozzleDiffuserPaths(geometry).some(([start, end]) => distanceToSegment(point, start, end) <= tolerance);
                }
                if (object.metadata?.thermodynamicsKind === "rankine-cycle") {
                    const diagram = rankineCycleDiagram(geometry, object.metadata?.problemData);
                    return diagram.paths.some(path => path.points.some((end, index) => index > 0 && distanceToSegment(point, path.points[index - 1], end) <= tolerance)) ||
                        diagram.labels.some(label => distance(point, label.point) <= tolerance * 3);
                }
                if (object.metadata?.thermodynamicsKind === "turbine-compressor") {
                    const points = turbineCompressorPoints(geometry);
                    return points.some((end, index) => index > 0 && distanceToSegment(point, points[index - 1], end) <= tolerance);
                }
                if (isPistonCylinder(object)) {
                    const level = pistonFraction(geometry);
                    const local = (x, y) => cylinderPoint(geometry, x, y);
                    const segments = [
                        [local(0, 1), local(0, 0)],
                        [local(0, 0), local(1, 0)],
                        [local(1, 0), local(1, 1)],
                        [local(0, level), local(1, level)],
                        [local(0, level - 0.04), local(1, level - 0.04)],
                        [local(0.5, level), local(0.5, 1)]
                    ];
                    for (const path of stopperPaths(geometry)) {
                        for (let index = 1; index < path.length; index++) {
                            segments.push([local(...path[index - 1]), local(...path[index])]);
                        }
                    }
                    return segments.some(([start, end]) => distanceToSegment(point, start, end) <= tolerance);
                }

                if (isProcessDiagram(object)) {
                    return processDiagramPaths(geometry, object).some(path => path.some((start, index) =>
                        index > 0 && distanceToSegment(point, path[index - 1], start) <= tolerance));
                }

                if (
                    isRectangleLike(
                        object
                    )
                ) {
                    const corners = enggFeatureGeometry.definingPoints(
                        geometry,
                        object.type === "rigid-body"
                            ? enggFeatureGeometry.rigidBodyShape(geometry)
                            : "rectangle"
                    );

                    /*
                     * ANYWHERE IN OR ON THE RECTANGLE SELECTS IT.
                     *
                     * It used to be edges only, so a line drawn inside a
                     * rectangle could be reached - but the same rule made the
                     * middle of a rectangle dead space, and clicking inside a
                     * shape is clicking the shape. The requirement is explicit:
                     * any area within an object selects it.
                     *
                     * THE SHAPE IS A POLYGON, not an axis-aligned box: a
                     * rectangle can be rotated, and its stored width/height are
                     * in its own frame. `definingPoints` returns the four corners
                     * the painter draws, so the interior test follows the drawn
                     * shape whatever its rotation.
                     */
                    return enclosedByOutline(point, corners, tolerance);
                }

                if (
                    object.type ===
                        "reference-axis-x-positive" ||
                    object.type ===
                        "reference-axis-x-negative" ||
                    object.type ===
                        "reference-axis-y-positive" ||
                    object.type ===
                        "reference-axis-y-negative"
                ) {
                    /*
                     * Each axis is hit-tested on its own line
                     * segment, so clicking one axis selects
                     * only that axis.
                     */
                    const origin =
                        geometry.origin;

                    if (!origin) {
                        return false;
                    }

                    const length =
                        Number(geometry.axisLength) || 25;

                    const direction =
                        geometry.direction || {
                            x: 1,
                            y: 0
                        };

                    return (
                        distanceToSegment(
                            point,
                            origin,
                            {
                                x:
                                    origin.x +
                                    direction.x * length,

                                y:
                                    origin.y +
                                    direction.y * length
                            }
                        ) <= tolerance
                    );
                }

                if (
                    object.type ===
                    "polygon"
                ) {
                    /*
                     * Hit-test the real edges derived from
                     * the polygon definition, so clicking
                     * any side selects the whole feature.
                     */
                    const vertices =
                        enggDrawingState.polygonVertices(
                            geometry
                        );

                    if (vertices.length < 3) {
                        return false;
                    }

                    /* Anywhere inside the polygon, or on any of its sides. */
                    return enclosedByOutline(point, vertices, tolerance);
                }

                if (
                    object.type ===
                    "triangle"
                ) {
                    /*
                     * Hit-test the three real sides, so
                     * clicking any visible edge selects
                     * the whole triangle as one feature.
                     *
                     * THE INTERIOR IS NOT A HIT TARGET.
                     *
                     * A triangle is its three edges, not a filled region -
                     * DAETUM has no Fill tool - so treating the inside as part
                     * of the feature made the triangle block every click
                     * within its perimeter and hid anything drawn inside it.
                     * Selecting an edge still selects the triangle as one
                     * feature; what the triangle no longer does is swallow the
                     * geometry drawn through it.
                     */
                    const corners =
                        (geometry.points || []).filter(
                            Boolean
                        );

                    if (corners.length < 3) {
                        return false;
                    }

                    /* Anywhere inside the triangle, or on any of its sides. */
                    return enclosedByOutline(point, corners, tolerance);
                }

                if (
                    object.type ===
                    "polyline"
                ) {
                    const pathPoints = isSignalLine(object)
                        ? signalLinePath(object, drawingState.objects)
                        : object.metadata?.thermodynamicsKind === "process-path"
                            ? processPathPoints(geometry)
                            : geometry.points;
                    return pathPoints.some(
                        (
                            current,
                            index
                        ) =>
                            index > 0 &&
                            distanceToSegment(
                                point,
                                pathPoints[
                                    index - 1
                                ],
                                current
                            ) <=
                            tolerance
                    );
                }

                /*
                 * ========================================================
                 * A FREEFORM POLYGON IS A CLOSED REGION
                 * ========================================================
                 *
                 * Its own vertex list is its outline, and the CLOSING edge -
                 * the last vertex back to the first - is a real edge of the
                 * shape, so it must be hit like any other. The generic
                 * polyline branch above only walks consecutive pairs and
                 * would leave that final side dead: clicking on the very edge
                 * that closes the polygon would select nothing.
                 *
                 * A FILLED polygon is also picked from its interior, because
                 * a region painted solid is one thing to the eye and the
                 * student should be able to grab it anywhere inside - exactly
                 * as a filled rectangle or circle is picked. An unfilled one
                 * keeps the outline-only rule, so a large see-through
                 * polygon does not block every click inside it.
                 */
                if (object.type === "freeform-polygon") {
                    const vertices =
                        (geometry.points || []).filter(Boolean);

                    if (vertices.length < 3) {
                        return false;
                    }

                    const filled =
                        Boolean(object.style?.fill) &&
                        object.style.fill !== "none";

                    /*
                     * ANYWHERE IN OR ON THE POLYGON SELECTS IT.
                     *
                     * A filled one has always been picked from inside; an
                     * unfilled one is still one shape to the eye, and clicking
                     * inside a shape selects the shape. `filled` is kept only
                     * to document the earlier rule - the test no longer depends
                     * on it.
                     */
                    void filled;

                    return enclosedByOutline(point, vertices, tolerance);
                }

                if (
                    object.type ===
                    "arc"
                ) {
                    const angle =
                        Math.atan2(
                            point.y -
                                geometry.center.y,
                            point.x -
                                geometry.center.x
                        );

                    const radiusDistance =
                        Math.abs(
                            distance(
                                point,
                                geometry.center
                            ) -
                            geometry.radius
                        );

                    if (
                        radiusDistance >
                        tolerance
                    ) {
                        return false;
                    }

                    return angleOnArc(
                        angle,
                        geometry.startAngle,
                        geometry.endAngle,
                        geometry.sweep
                    );
                }

                /*
                 * AN ANALYSIS OBJECT IS ONE THING, PICKED AS ONE
                 * THING.
                 *
                 * A Force Components draws a force, two components and
                 * often labels; a diagram draws an axis, a background
                 * and a row of source markers. Every one of those is
                 * output of a single feature and none of them is a
                 * separate document object, so a click on any of them
                 * must select the WHOLE analysis object. Exposing the
                 * internals would put a dozen unclickable-looking
                 * fragments in the Features list and let a student
                 * drag a reference marker out of its own diagram.
                 *
                 * The pick is generous - a diagram's axis is a hair
                 * line, and its markers are dots - so the test is on
                 * the axis, the markers, the background region and the
                 * vectors together, and the whole thing is one hit.
                 */
                if (
                    enggAnalysisDependencies
                        .isAnalysisObject(object)
                ) {
                    return analysisObjectHit(
                        object,
                        point,
                        tolerance
                    );
                }

                /*
                 * ========================================================
                 * THE MATH OBJECTS
                 * ========================================================
                 *
                 * Each is picked by its OWN drawn form, read from the same
                 * model the renderer draws from - so what can be clicked is
                 * exactly what is painted, and a graph is picked anywhere
                 * inside its box rather than only on a one-pixel axis.
                 */
                if (object.type === "math-point") {
                    return (
                        geometry.position &&
                        distance(point, geometry.position) <= tolerance * 2
                    );
                }

                if (object.type === "math-vector") {
                    return Boolean(
                        geometry.start &&
                            geometry.end &&
                            (distanceToSegment(point, geometry.start, geometry.end) <= tolerance ||
                                distance(point, geometry.start) <= tolerance * 2 ||
                                distance(point, geometry.end) <= tolerance * 2)
                    );
                }

                /*
                 * A PLOT IS PICKED ANYWHERE INSIDE ITS BOX, and on any of its
                 * curves. The box is the plotting area the student drew, so
                 * aiming at the graph means aiming at the graph - not at a
                 * one-pixel axis - and a curve is part of the same object, so
                 * clicking it selects the plot it belongs to.
                 */
                if (object.type === "math-plot") {
                    const frame = enggMathModel.graphFrame(object);

                    if (
                        frame &&
                        point.x >= frame.position.x - tolerance &&
                        point.x <= frame.position.x + frame.width + tolerance &&
                        point.y >= frame.position.y - tolerance &&
                        point.y <= frame.position.y + frame.height + tolerance
                    ) {
                        return true;
                    }

                    const strokes = enggMathModel.curveStrokes(object);

                    return strokes.some((stroke) =>
                        stroke.some(
                            (current, index) =>
                                index > 0 &&
                                distanceToSegment(point, stroke[index - 1], current) <= tolerance
                        )
                    );
                }

                if (object.type === "math-equation") {
                    /*
                     * AN EQUATION IS PICKED ON ITS TEXT, MEASURED ONCE.
                     *
                     * Its ink is its words, so the target is the block the model
                     * measures (`mathEquationBounds`) - the SAME rectangle the
                     * selection frame and box selection use. This branch used to
                     * work out its own width and height in SCREEN pixels and
                     * compare them to a WORLD point, so the clickable box grew
                     * with the zoom while the words stayed put: at 400% a click
                     * well below the equation could still select it, and at 25%
                     * only a sliver of the words was live. One measurement, in
                     * drawing units, removes the whole class of mismatch.
                     */
                    const ink = enggMathModel.mathEquationBounds(object, drawingState);

                    if (!ink) {
                        return false;
                    }

                    return (
                        point.x >= ink.minX - tolerance &&
                        point.x <= ink.maxX + tolerance &&
                        point.y >= ink.minY - tolerance &&
                        point.y <= ink.maxY + tolerance
                    );
                }

                if (object.type === "math-tangent") {
                    return Boolean(
                        geometry.start &&
                            geometry.end &&
                            distanceToSegment(point, geometry.start, geometry.end) <= tolerance
                    );
                }

                if (object.type === "math-slope-triangle") {
                    const triangle = enggMathModel.slopeTriangleGeometry(geometry.start, geometry.end);

                    if (!triangle) {
                        return false;
                    }

                    return [
                        [triangle.start, triangle.corner],
                        [triangle.corner, triangle.end],
                        [triangle.start, triangle.end]
                    ].some(([from, to]) => distanceToSegment(point, from, to) <= tolerance);
                }

                /*
                 * ========================================================
                 * THE LAST RESORT: THE FEATURE'S OWN DRAWN INK
                 * ========================================================
                 *
                 * Every branch above answers for a feature with a shape the hit
                 * test knows specially. What is left is every OTHER kind - and
                 * the answer for them is the question the requirement states
                 * plainly: is the pointer on any part of the visible geometry?
                 *
                 * `inkOf` is the ONE description of what a feature is drawn
                 * through, and it is the same list the selection frame is
                 * measured from - so a feature that can be selected has a frame
                 * round exactly the ink a click can reach, and there is no kind
                 * that can be boxed but not clicked. The ink is walked as RUNS,
                 * because the drawing lifts the pen between separate marks.
                 *
                 * A closed outline is picked from its interior too: clicking
                 * inside a shape is clicking the shape, and that is the rule the
                 * specific branches above already apply to a rectangle, a
                 * polygon and a region.
                 */
                const runs = inkRuns(inkOf(object, drawingState));

                if (!runs.length) {
                    return false;
                }

                if (runs.some((run) => inkRunNearPoint(run, point, tolerance))) {
                    return true;
                }

                if (isClosedInk(object)) {
                    return runs.some(
                        (run) => run.length >= 3 && pointInPolygon(point, run)
                    );
                }

                return false;
            }
        );
}

/*
 * Is a point on an Analysis object?
 *
 * A DIAGRAM is picked on its own axis, on any of its source markers,
 * or anywhere inside the region it reserves for the solution. The
 * region is the point of it being forgiving: a student's SFD is
 * mostly whitespace, and a diagram that could only be picked on a
 * one-pixel line would be unusable.
 *
 * A FORCE COMPONENTS or a RESULTANT is picked along any of the
 * vectors it draws, because the vectors are all the student can
 * actually see and aim at.
 *
 * The vectors are given a WIDER pick radius than ordinary geometry.
 * They are thin lines and small arrowheads, and a result the student
 * has to hit to the pixel is a result they cannot select. Only the
 * PICK is widened - nothing is drawn any thicker for it.
 */
/*
 * HOW FAR PAST THE BODY A DIAGRAM'S PICKABLE REGION REACHES.
 *
 * Must cover the axis margin the renderer draws beyond the member, plus
 * the arrowhead and the axis label that sit past that. If it is smaller
 * than what is drawn, the part of the frame outside it cannot be clicked
 * - which is how an axis label ends up being something you can read but
 * not select.
 *
 * Kept as one number, and named, rather than folded into the expression,
 * so that a change to the drawn margin has an obvious counterpart here.
 */
const ANALYSIS_FRAME_PICK_MARGIN = 60;

function analysisObjectHit(
    object,
    point,
    tolerance
) {
    const geometry = object.geometry || {};

    if (object.type === "analysis-diagram") {
        const axis =
            geometry.zeroAxis ||
            (geometry.start && geometry.end
                ? { from: geometry.start, to: geometry.end }
                : null);

        if (axis) {
            if (
                distanceToSegment(
                    point,
                    axis.from,
                    axis.to
                ) <= tolerance
            ) {
                return true;
            }
        }

        if (
            Array.isArray(geometry.referencePositions) &&
            geometry.referencePositions.some(
                marker =>
                    marker.position &&
                    distance(
                        point,
                        marker.position
                    ) <= tolerance * 2
            )
        ) {
            return true;
        }

        /*
         * A REFERENCE POINT IS A SMALL MARK, SO IT GETS A TOUCH-SIZED TARGET.
         *
         * The reserved region it sits in is a box the student draws in; the
         * point itself is a dot. With a finger, aiming at the dot must work
         * without the box swallowing the gesture - so the dot's own pick radius
         * grows to a coverable size for the current input, and nothing about
         * the marker's drawn size or its coordinate changes.
         */
        const referenceTarget = minimumTargetRadius(
            undefined,
            drawingState.camera.zoom
        );

        if (
            referenceTarget > 0 &&
            Array.isArray(geometry.referencePositions) &&
            geometry.referencePositions.some(
                marker =>
                    marker.position &&
                    distance(point, marker.position) <= referenceTarget
            )
        ) {
            return true;
        }

        /*
         * The reserved region. Checked as a box rather than as a
         * drawn rectangle because nothing is drawn there - it is
         * space the student is meant to draw in, and an invisible
         * target is the only way it can be both empty and clickable.
         *
         * IT HAS TO COVER WHAT IS DRAWN, OR THE FRAME BECOMES
         * UNSELECTABLE.
         *
         * The right edge used to be the body's own far end, which was
         * right while the axis stopped there. The axis now runs on past
         * the body to leave room for its arrowhead and the "x (m)"
         * label, and both of those sit OUTSIDE the old box - so clicking
         * the label selected nothing at all, which is a feature that
         * cannot be selected by clicking the one thing added to say what
         * it is.
         *
         * So the region is built from the same numbers the frame is drawn
         * from, and extends right to cover the axis margin. If those two
         * ever disagree again the failure is the same one, which is why
         * the values are named here rather than being a bare 90.
         */
        if (axis) {
            const height =
                Number(geometry.drawingHeight) || 90;

            /*
             * The vertical extents are symmetric here, as they were: the
             * drawn frame is not, but the pick region is deliberately
             * generous rather than exact, because a pick target smaller
             * than what the student can see is the failure worth avoiding.
             */
            const left =
                Math.min(axis.from.x, axis.to.x);

            /*
             * RIGHT, TO THE END OF THE AXIS AND ITS LABEL.
             */
            const right =
                Math.max(axis.from.x, axis.to.x) +
                ANALYSIS_FRAME_PICK_MARGIN;

            const top =
                Math.max(
                    axis.from.y,
                    axis.to.y
                ) + height;
            const bottom =
                Math.min(
                    axis.from.y,
                    axis.to.y
                ) - height;

            if (
                point.x >= left - tolerance &&
                point.x <= right + tolerance &&
                point.y >= bottom - tolerance &&
                point.y <= top + tolerance
            ) {
                return true;
            }
        }

        return false;
    }

    const pick = tolerance * 2;

    /*
     * A DECOMPOSITION IS PICKED ON ITS COMPONENTS, NEVER ON THE FORCE IT
     * DECOMPOSES.
     *
     * A Force Components draws the source force's arrow as its `original`,
     * and carries that same arrow in its own `start`/`end` - they are the
     * same segment the source force draws. So a decomposition laid over its
     * force put identical ink on the sheet twice, and a student clicking
     * the force's arrow got whichever of the two the pick happened to reach
     * first.
     *
     * The segments that identify a decomposition are its horizontal and
     * vertical components - the thing the tool was asked to produce. Those
     * are what is tested, and the shared arrow is deliberately left out:
     * clicking the force's own arrow belongs to the force.
     */
    if (object.type === "force-components") {
        const components = [
            geometry.horizontal
                ? [geometry.horizontal.start, geometry.horizontal.end]
                : null,
            geometry.vertical
                ? [geometry.vertical.start, geometry.vertical.end]
                : null
        ].filter(Boolean);

        if (
            components.some(
                ([from, to]) =>
                    distanceToSegment(
                        point,
                        from,
                        to
                    ) <= pick
            )
        ) {
            return true;
        }

        /*
         * The shared origin, which is also where the source force acts -
         * so a student clicking the point itself is choosing the force, and
         * this stays out of it too.
         */
        return false;
    }

    const segments = [
        geometry.start && geometry.end
            ? [geometry.start, geometry.end]
            : null,

        geometry.horizontal
            ? [geometry.horizontal.start, geometry.horizontal.end]
            : null,

        geometry.vertical
            ? [geometry.vertical.start, geometry.vertical.end]
            : null,

        geometry.original
            ? [geometry.original.start, geometry.original.end]
            : null
    ].filter(Boolean);

    if (
        segments.some(
            ([from, to]) =>
                distanceToSegment(
                    point,
                    from,
                    to
                ) <= pick
        )
    ) {
        return true;
    }

    /*
     * The shared origin. Every vector of a decomposition starts there,
     * so it is the one part a student is certain to aim at - and it is
     * also where the source force's own application point is, so
     * clicking the two in turn is a natural way to work.
     */
    /*
     * THE POINT'S OWN MARK GETS A TOUCH-SIZED TARGET.
     *
     * A Point and a Particle are drawn four pixels across. A mouse picks them
     * by their ink, as it always has; a finger is offered a target it can
     * cover. `minimumTargetRadius` is zero for a mouse, so desktop precision is
     * untouched - only the invisible pick radius grows.
     */
    const touchMark = minimumTargetRadius(
        undefined,
        drawingState.camera.zoom
    );

    if (touchMark > 0) {
        const mark =
            geometry.position || geometry.point || null;

        if (
            mark &&
            Number.isFinite(mark.x) &&
            Number.isFinite(mark.y) &&
            distance(point, mark) <=
                Math.max(touchMark, pick)
        ) {
            return true;
        }
    }

    return Boolean(
        geometry.position &&
        distance(
            point,
            geometry.position
        ) <= pick
    );
}

/*
 * Is a point on a Moment's curved arrow?
 *
 * THE SAME ARC THAT IS DRAWN.
 *
 * The test asks enggDrawingRotationalArrow for the arc and then asks
 * that arc whether the point is on it, rather than re-deriving a
 * circle here. That is the whole point of keeping the geometry in one
 * place: a hit test that measured a slightly different arc from the
 * one on screen would make the symbol selectable in places it is not
 * drawn and unselectable where it is, and the gap between those two
 * is exactly the kind of fault a student reports as "it only
 * sometimes works".
 *
 * The pick radius is wider than the drawn line for the same reason a
 * dimension's is: the curve is a thin path and demanding a pixel of
 * accuracy on it is a test of the pointer's steadiness. Only the PICK
 * is widened - the symbol is still drawn as thin as its line weight
 * says, because making it thicker to make it clickable would be
 * changing the drawing to suit the mouse.
 *
 * The position is used for the centre, so a moment moves and its hit
 * area moves with it, and a moment on a beam is picked at the beam,
 * not at the origin of the sheet.
 */
function rotationalArrowHit(
    object,
    point,
    tolerance
) {
    const rotational =
        enggDrawingRotationalArrow;

    if (!rotational) {
        return false;
    }

    const geometry = object.geometry;

    if (
        !geometry.position ||
        !Number.isFinite(geometry.position.x) ||
        !Number.isFinite(geometry.position.y)
    ) {
        return false;
    }

    /*
     * The stored radius is in screen pixels, because that is the
     * space the arc is drawn in. The pointer is still in world units,
     * so the comparison is done in screen space too - converting the
     * point through the same mapping the renderer used - and the
     * tolerance is a screen radius for the same reason.
     */
    /*
     * THE STORED RADIUS IS A DRAWING LENGTH - at whatever zoom the sheet is
     * being looked at, not at a fixed size on the screen.
     *
     * `drawnArcRadius` answers the radius the moment is DRAWN at (its own
     * `arcRadius`, or the shared default) in drawing units, and the camera's
     * scale carries it into the screen space the pointer is measured in - the
     * same conversion `appendRotationalArrow` uses, so a click lands on the arc
     * the student can see. Reading `geometry.arcRadius` raw made a resized
     * moment unpickable: the pointer is compared against an arc in screen space,
     * and an absent radius (an unresized moment) compared against nothing at
     * all.
     */
    const scale =
        enggDrawingState.BASE_PIXELS_PER_UNIT *
        Math.max(drawingState.camera?.zoom || 1, 1e-6);

    const arc =
        rotational.arcFor(
            enggDrawingState.engineeringToScreen(
                geometry.position,
                drawingCanvas.getBoundingClientRect(),
                drawingState
            ),
            momentIsClockwise(geometry),
            rotational.drawnArcRadius(geometry.arcRadius) * scale
        );

    return rotational.arcContainsPoint(
        arc,
        enggDrawingState.engineeringToScreen(
            point,
            drawingCanvas.getBoundingClientRect(),
            drawingState
        ),
        Math.max(
            4,
            tolerance *
                drawingState.camera.zoom
        )
    );
}

/*
 * The dimension or annotation under a point, if any.
 *
 * Tested before ordinary geometry so that clicking what a student can
 * SEE - a number, a dimension line, a label - selects that thing
 * rather than the beam lying underneath it.
 *
 * Reverse order among the two, matching how the rest of the drawing is
 * picked: where two labels overlap, the one drawn last is on top and
 * is what was aimed at.
 */
function pickDimensionOrAnnotation(
    point
) {
    return (
        [
            ...drawingState.objects
        ]
            .reverse()
            .find(
                (object) =>
                    (object.type ===
                        "dimension" ||
                        object.type ===
                            "annotation" ||
                        object.type ===
                            "annotate") &&
                    objectAtPointContains(
                        object,
                        point
                    )
            ) || null
    );
}

/*
 * ========================================================
 * A MAGNITUDE BOX, WHICH IS NOT IN THE DOCUMENT
 * ========================================================
 *
 * A value beside a force is DERIVED from that force, so there is no feature
 * to select - the box is drawn, not stored. But the student can move it,
 * because `F = 100 N` printed across an arrowhead is unreadable and only they
 * know where on a busy sheet there is room for it.
 *
 * So it is picked HERE, from the same derivation the renderer draws from,
 * rather than from a list of its own that could fall out of step with what is
 * on the sheet.
 *
 * A HIT ON THE BOX IS NOT A HIT ON THE FORCE. Clicking the arrow still
 * selects the force - the arrow IS the force - but clicking the number the
 * student deliberately moved out of the way means the number. Resolving both
 * to the feature would make the moved box impossible to move again: every
 * drag would grab the arrow underneath instead.
 *
 * IT REPORTS A PSEUDO-OBJECT, not a document id, because the caller needs to
 * tell "what was clicked" apart from "what may be dragged", and a derived
 * value has neither a features-panel entry nor an undo step of its own.
 */
/*
 * The axis label under the cursor, if any.
 *
 * Newest feature first and, within a feature, the later label first - so where
 * two labels overlap the one drawn on top is the one picked.
 */
function pickAxisLabel(point, padding) {
    const model = enggAnnotationModel;

    if (!model?.drawnTextBounds || !model?.textBoundsContainPoint) {
        return null;
    }

    for (let i = drawingState.objects.length - 1; i >= 0; i -= 1) {
        const object = drawingState.objects[i];

        if (object.type !== COORDINATE_SYSTEM_TYPE) {
            continue;
        }

        const labels = axisLabelPositions(object);

        for (let j = labels.length - 1; j >= 0; j -= 1) {
            const label = labels[j];

            const bounds = model.drawnTextBounds(
                label.text,
                label.position,
                13
            );

            if (
                bounds &&
                model.textBoundsContainPoint(bounds, point, padding)
            ) {
                return {
                    area: bounds.width * bounds.height,
                    id: label.id,
                    type: "axis-label",
                    axis: label.axis,
                    sourceFeatureId: object.id,
                    label
                };
            }
        }
    }

    return null;
}

/*
 * ========================================================
 * A MAGNITUDE LABEL IS PICKED BY ITS TEXT
 * ========================================================
 */
/*
 * The magnitude label under the cursor, if any.
 *
 * A label is DRAWN somewhere the student chose, and that is what they aim at -
 * not the feature it describes. Measuring the text's own box, rather than the
 * annotation's anchor point or the source load's extent, is what makes a moved
 * label reachable: otherwise a box dragged clear of its arrow can never be
 * grabbed again, because every click resolves to the arrow underneath.
 *
 * The box JOINs the feature's extent for the purposes of Fit and export, but
 * for picking it is the box alone that counts.
 *
 * A HIT ON THE BOX IS NOT A HIT ON THE FORCE. Clicking the arrow still
 * selects the force - the arrow IS the force - but clicking the number the
 * student deliberately moved out of the way means the number. Resolving both
 * to the feature would make the moved box impossible to move again: every
 * drag would grab the arrow underneath instead.
 *
 * IT REPORTS A PSEUDO-OBJECT, not a document id, because the caller needs to
 * tell "what was clicked" apart from "what may be dragged", and a derived
 * value has neither a features-panel entry nor an undo step of its own.
 */
export function pickDerivedMagnitude(
    point
) {
    const model =
        enggAnnotationModel;

    if (!model) {
        return null;
    }

    /*
     * THE MARGIN, IN WORLD UNITS.
     *
     * A box of text is not a comfortable thing to hit with a pointer, and
     * a label that cannot be clicked cannot be moved. So the hit box is
     * the rendered text PLUS a few pixels of slack - converted to world
     * units at the current zoom, so the forgiveness is the same to aim at
     * however far the sheet is zoomed while the label keeps its drawing
     * size.
     */
    const padding =
        ANNOTATION_PICK_PADDING_PIXELS /
        Math.max(
            drawingState.camera.zoom,
            0.25
        );

    let best = null;

    /*
     * AXIS LABELS ARE PICKED BY THE SAME RULE, AND FIRST.
     *
     * A coordinate system's X and Y labels are drawing text like any other, so
     * they are picked by measuring the text's own box - the same estimate the
     * renderer lays them out with - rather than by the axis line they sit near.
     * They are considered before annotations because a label the student moved
     * onto a magnitude label should still be grabbable, and the one drawn last
     * is the one on top.
     */
    const axisLabel = pickAxisLabel(point, padding);

    if (axisLabel) {
        best = axisLabel;
    }

    /*
     * Newest feature first, so where two labels overlap the one drawn on
     * top is the one picked - what a click on the topmost thing should
     * do. A plain magnitude box and a profile point's box are handled
     * identically here; only the number of boxes differs.
     */
    for (
        let i =
            drawingState.objects.length -
                1;
        i >= 0;
        i--
    ) {
        const object =
            drawingState.objects[i];

        if (object.visible === false) continue;

        const annotations =
            model.derivedAnnotations(
                object,
                drawingState
            );

        for (const derived of annotations || []) {
            if (!derived || !derived.placement) {
                continue;
            }

            /*
             * THE TEXT'S OWN BOX, from the shared measurement the
             * renderer lays the label out with - never the source load's
             * bounds and never a bare anchor point. Aiming at the letters
             * has to be what selects the letters.
             */
            const bounds =
                model.annotationTextBounds(
                    derived,
                    drawingState
                );

            if (
                !model.textBoundsContainPoint(
                    bounds,
                    point,
                    padding + (object.type === "force" ? 4 / Math.max(drawingState.camera.zoom, 0.25) : 0)
                )
            ) {
                continue;
            }

            /*
             * The smallest box wins, so a short label lying inside the
             * slack of a long one is still reachable.
             */
            const area = bounds
                ? bounds.width * bounds.height
                : 0;

            if (!best || area < best.area) {
                best = {
                    area,
                    id: derived.id,
                    type: "derived-magnitude",
                    sourceFeatureId: object.id,
                    annotationKind:
                        derived.annotationKind,
                    annotation: derived
                };
            }
        }
    }

    return best;
}

/*
 * The slack around a magnitude label's text that still counts as a hit.
 *
 * A few pixels, and deliberately not more: a label should be easy to
 * grab, but a hit box so large that it steals clicks from the geometry
 * beside it would make the drawing harder to work on, not easier.
 */
const ANNOTATION_PICK_PADDING_PIXELS = 5;

/*
 * ========================================================
 * A STATICS LABEL IS PICKED BY ITS OWN WORDS
 * ========================================================
 *
 * The box is measured by `statics-label.js` against the same text size the
 * renderer lays the words out with, so what a student can see is what they can
 * click. An object with an EMPTY label has no ink and is not picked this way:
 * its shape is still selectable, and "no label" must not turn an invisible spot
 * beside every force into a click target.
 */
export function pickStaticsLabel(point) {
    const padding =
        ANNOTATION_PICK_PADDING_PIXELS /
        Math.max(drawingState.camera.zoom, 0.25);

    let best = null;

    for (let i = drawingState.objects.length - 1; i >= 0; i -= 1) {
        const object = drawingState.objects[i];

        if (object.visible === false) continue;

        const box = enggStaticsLabel?.labelBoxOf
            ? enggStaticsLabel.labelBoxOf(object)
            : null;

        if (!box || !box.text) continue;

        if (
            point.x >= box.left - padding &&
            point.x <= box.right + padding &&
            point.y >= box.bottom - padding &&
            point.y <= box.top + padding
        ) {
            const area = (box.right - box.left) * (box.top - box.bottom);

            /* The smallest box wins, so a short label inside a long one is reachable. */
            if (!best || area < best.area) {
                best = { area, id: object.id, type: "statics-label", object };
            }
        }
    }

    return best;
}

/*
 * The wider, invisible target a dimension and an annotation are picked
 * by.
 *
 * A dimension is drawn as a thin line a fraction of a pixel wide with
 * small arrowheads. Demanding a pixel-accurate hit on that is a test of
 * the pointer's steadiness, not of the student's aim, and a dimension
 * that cannot be clicked reliably cannot be moved, edited or deleted.
 *
 * So they are picked within about nine screen pixels of their own
 * geometry, which is the size of a comfortable click target.
 *
 * ONLY the pick is widened. Nothing is drawn any thicker: the rendered
 * dimension is exactly as it was, and the tolerance exists purely so
 * that what is visible is also what is reachable.
 */
const DIMENSION_PICK_TOLERANCE_PIXELS = 9;

/*
 * Is a dimension or annotation within reach of this point?
 */
function objectAtPointContains(
    object,
    point
) {
    if (object.type === "annotation") {
        return annotationContainsPoint(
            object,
            point
        );
    }

    if (object.type === "annotate") {
        return annotateContainsPoint(
            object,
            point
        );
    }

    return dimensionContainsPoint(
        object,
        point,
        DIMENSION_PICK_TOLERANCE_PIXELS
    );
}

function angleOnArc(
    angle,
    startAngle,
    endAngle,
    sweepDirection = null
) {
    const twoPi =
        Math.PI * 2;

    const normalize =
        value =>
            (
                (
                    value %
                    twoPi
                ) +
                twoPi
            ) %
            twoPi;

    const start =
        normalize(
            startAngle
        );

    const end =
        normalize(
            endAngle
        );

    const current =
        normalize(
            angle
        );

    const direction =
        sweepDirection === -1
            ? -1
            : sweepDirection === 1
                ? 1
                : (
                    endAngle >=
                        startAngle
                        ? 1
                        : -1
                );

    const travelled =
        direction > 0
            ? normalize(
                current -
                start
            )
            : normalize(
                start -
                current
            );

    const arcLength =
        direction > 0
            ? normalize(
                end -
                start
            )
            : normalize(
                start -
                end
            );

    if (
        arcLength <
        1e-9
    ) {
        return true;
    }

    return (
        travelled <=
        arcLength +
        1e-9
    );
}

export function objectPoints(
    object
) {
    const geometry =
        object.geometry;

    /*
     * A HEAT TRANSFER OBJECT CONTRIBUTES THE POINTS THAT FRAME IT.
     *
     * A Wall / Slab offers both faces' ends, a Composite Wall its corners and
     * dividers, a path its control points - so a Fit frames the whole object
     * rather than clipping it to a centreline, and a box selection catches the
     * ink that is actually drawn. A null answer means it is not a Heat
     * Transfer object.
     */
    const heat = heatObjectPoints(object);

    if (heat) {
        return heat;
    }

    if (
        object.type ===
        "coordinate-system-2d"
    ) {
        return [
            geometry.origin
        ];
    }

    if (
        object.type ===
        "line"
    ) {
        return [
            geometry.start,
            geometry.end
        ];
    }

    if (
        object.type ===
        "polyline"
    ) {
        return geometry.points;
    }

    /*
     * THE FLUIDS FLOW PATHS.
     *
     * A run contributes BOTH its centrelines' ends AND the ends of its two
     * boundary lines, so a Fit frames the whole width of the pipe rather than
     * clipping it to its centreline. Both sets come from the same geometry, so
     * they cannot disagree.
     *
     * An elbow contributes its corner and its two tangent ends, which is where
     * the fitting physically sits.
     */
    if (
        object.type ===
        "pipe-duct"
    ) {
        const points = [
            geometry.start,
            geometry.end
        ];

        enggPipeDuct
            .boundaryLines(
                geometry.start,
                geometry.end,
                object.engineering || {}
            )
            .forEach((boundary) => {
                points.push(boundary.start, boundary.end);
            });

        return points.filter(Boolean);
    }

    if (
        object.type ===
        "elbow"
    ) {
        const ends = enggPipeDuct.elbowEnds(object);

        return [geometry.position, ...ends.map((end) => end.point)].filter(
            Boolean
        );
    }

    if (
        object.type ===
        "circle"
    ) {
        return [
            geometry.center
        ];
    }

    if (
        object.type ===
        "rectangle"
    ) {
        return [
            geometry.position,

            {
                x:
                    geometry.position.x +
                    geometry.width,

                y:
                    geometry.position.y
            },

            {
                x:
                    geometry.position.x +
                    geometry.width,

                y:
                    geometry.position.y -
                    geometry.height
            },

            {
                x:
                    geometry.position.x,

                y:
                    geometry.position.y -
                    geometry.height
            }
        ];
    }

    if (
        object.type ===
        "arc"
    ) {
        return [
            {
                x:
                    geometry.center.x +
                    Math.cos(
                        geometry.startAngle
                    ) *
                    geometry.radius,

                y:
                    geometry.center.y +
                    Math.sin(
                        geometry.startAngle
                    ) *
                    geometry.radius
            },

            {
                x:
                    geometry.center.x +
                    Math.cos(
                        geometry.endAngle
                    ) *
                    geometry.radius,

                                y:
                                    geometry.center.y +
                                    Math.sin(
                                        geometry.endAngle
                                    ) *
                                    geometry.radius
                            }
                        ];
                    }

                    /*
                     * DIMENSIONS AND ANNOTATIONS.
                     *
                     * These have no geometry of their own in the way a shape
                     * does, so they used to fall through to the empty list and
                     * contribute NOTHING to the drawing's extent. That made Fit
                     * quietly wrong: a dimension is placed deliberately OUTSIDE
                     * the geometry it measures, and an annotation is placed
                     * wherever the student put it, so both are often the
                     * outermost things on the sheet.
                     *
                     * The result was a Fit that framed the geometry and left the
                     * dimension hanging off the edge of the canvas - clipped,
                     * and invisible, which is the one thing a Fit must never do
                     * to content that is really there.
                     *
                     * So both are placed. A dimension contributes its own
                     * presentation position - the offset it was dragged to, NOT
                     * the geometry it measures, because dragging a dimension
                     * must not move the source feature and the extent must
                     * follow the presentation, not the measurement. An
                     * annotation contributes its placement point, together with
                     * the height of its text, because text sits ABOVE the point
                     * it is anchored to and a tall label would otherwise be
                     * half off the top of a fitted view.
                     *
                     * This is the same shared extent function the Fit and the
                     * Drawing References use, so the two cannot disagree about
                     * how big the drawing is.
                     */
                    if (
                        object.type ===
                            "dimension"
                    ) {
                        const offset =
                            geometry.offset ||
                            geometry.placement ||
                            {};

                        return [{
                            x: Number.isFinite(offset.x)
                                ? offset.x
                                : 0,
                            y: Number.isFinite(offset.y)
                                ? offset.y
                                : 0
                        }];
                    }

                    if (
                        object.type ===
                            "annotation"
                    ) {
                        const placement =
                            geometry.placement ||
                            geometry.position ||
                            {};

                        /*
                         * The text's own height, so a tall label is counted
                         * from its anchor rather than hanging out of frame.
                         */
                        const textHeight =
                            Number(
                                geometry.fontSize
                            ) || 12;

                        return [{
                            x: Number.isFinite(placement.x)
                                ? placement.x
                                : 0,
                            y:
                                (Number.isFinite(
                                    placement.y
                                )
                                    ? placement.y
                                    : 0) - textHeight
                        }];
                    }

                    return [];
                }
