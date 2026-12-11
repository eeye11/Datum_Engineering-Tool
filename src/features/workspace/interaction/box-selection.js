import enggAnnotate from "../model/annotations/annotate-model.js";
/*
 * Box selection: which features a selection rectangle touches.
 */

import enggFeatureGeometry from "../../../shared/geometry/feature-geometry.js";
import enggDrawingState from "../../../shared/model/drawing-state.js";
import enggLoadProfile from "../model/analysis/load-profile.js";
import enggAnnotationModel from "../model/annotations/annotation-model.js";
import enggDimensionModel from "../model/dimensions/dimension-model.js";
import enggDrawingRenderer from "../../../shared/rendering/renderer.js";
import { distance } from "../geometry/construction-geometry.js";
import { drawingState } from "../editor-state.js";
import { isRectangleLike, objectPoints } from "./hit-testing.js";
import { isPointLikeType, isSpanShapedType, isSupportType, isAreaType } from "../../../shared/model/feature-types.js";
import enggVessel from "../model/fluids/reservoir-tank.js";
import enggEquipment from "../model/fluids/inline-equipment.js";
import enggReducer from "../model/fluids/reducer-expander.js";
import enggProfileFrame from "../model/fluids/profile-frame.js";
import enggSectionPlane from "../model/fluids/section-plane.js";
import enggPipeDuct from "../model/fluids/pipe-duct.js";
import enggFlowArrow from "../model/fluids/flow-arrow.js";
import enggFluidLevel from "../model/fluids/fluid-level.js";
import enggFlowArrows from "../model/fluids/flow-arrows.js";
import { inkOf, selectionBounds, inkRuns } from "../../../shared/selection/selection-transform.js";
import enggBodyFrames from "../../../shared/geometry/body-frames.js";
import enggMathModel from "../math/math-model.js";

/*
 * DO TWO AXIS-ALIGNED RECTANGLES MEET?
 *
 * Touching counts, for the same reason a rectangle touching a line's end
 * selects it: the requirement is "any part of the visible geometry intersects
 * the selection rectangle", and a shared edge is part of both.
 */
function rectangleIntersectsRectangle(a, b) {
    return !(
        a.maxX < b.minX ||
        a.minX > b.maxX ||
        a.maxY < b.minY ||
        a.minY > b.maxY
    );
}

function pointInsideSelection(
    point,
    selectionBox
) {
    /*
     * A POINT ON THE BOUNDARY IS INSIDE IT - and the boundary is a floating
     * point edge, so a point computed as `a + (b - a) / 2` against a rectangle
     * with edges at the same numbers can be a unit in the last place outside it.
     * The epsilon is a rounding allowance, not a pick tolerance: it changes no
     * relationship larger than arithmetic error, so a rectangle that touches an
     * object selects it and one a thousandth of a unit away does not.
     */
    const epsilon = 1e-9;

    return (
        point.x >=
            selectionBox.minX - epsilon &&

        point.x <=
            selectionBox.maxX + epsilon &&

        point.y >=
            selectionBox.minY - epsilon &&

        point.y <=
            selectionBox.maxY + epsilon
    );
}

function segmentsIntersect(
    firstStart,
    firstEnd,
    secondStart,
    secondEnd
) {
    const cross = (
        a,
        b,
        c
    ) =>
        (
            b.x -
            a.x
        ) *
        (
            c.y -
            a.y
        ) -
        (
            b.y -
            a.y
        ) *
        (
            c.x -
            a.x
        );

    const onSegment = (
        a,
        point,
        b
    ) =>
        point.x >=
            Math.min(
                a.x,
                b.x
            ) -
            1e-9 &&

        point.x <=
            Math.max(
                a.x,
                b.x
            ) +
            1e-9 &&

        point.y >=
            Math.min(
                a.y,
                b.y
            ) -
            1e-9 &&

        point.y <=
            Math.max(
                a.y,
                b.y
            ) +
            1e-9;

    const c1 =
        cross(
            firstStart,
            firstEnd,
            secondStart
        );

    const c2 =
        cross(
            firstStart,
            firstEnd,
            secondEnd
        );

    const c3 =
        cross(
            secondStart,
            secondEnd,
            firstStart
        );

    const c4 =
        cross(
            secondStart,
            secondEnd,
            firstEnd
        );

    const s1 =
        Math.abs(c1) < 1e-9
            ? 0
            : c1 > 0
                ? 1
                : -1;

    const s2 =
        Math.abs(c2) < 1e-9
            ? 0
            : c2 > 0
                ? 1
                : -1;

    const s3 =
        Math.abs(c3) < 1e-9
            ? 0
            : c3 > 0
                ? 1
                : -1;

    const s4 =
        Math.abs(c4) < 1e-9
            ? 0
            : c4 > 0
                ? 1
                : -1;

    if (
        s1 !== 0 &&
        s2 !== 0 &&
        s1 !== s2 &&
        s3 !== 0 &&
        s4 !== 0 &&
        s3 !== s4
    ) {
        return true;
    }

    if (
        s1 === 0 &&
        onSegment(
            firstStart,
            secondStart,
            firstEnd
        )
    ) {
        return true;
    }

    if (
        s2 === 0 &&
        onSegment(
            firstStart,
            secondEnd,
            firstEnd
        )
    ) {
        return true;
    }

    if (
        s3 === 0 &&
        onSegment(
            secondStart,
            firstStart,
            secondEnd
        )
    ) {
        return true;
    }

    if (
        s4 === 0 &&
        onSegment(
            secondStart,
            firstEnd,
            secondEnd
        )
    ) {
        return true;
    }

    return false;
}

function selectionRectangleEdges(
    selectionBox
) {
    const topLeft = {
        x:
            selectionBox.minX,

        y:
            selectionBox.maxY
    };

    const topRight = {
        x:
            selectionBox.maxX,

        y:
            selectionBox.maxY
    };

    const bottomRight = {
        x:
            selectionBox.maxX,

        y:
            selectionBox.minY
    };

    const bottomLeft = {
        x:
            selectionBox.minX,

        y:
            selectionBox.minY
    };

    return [
        [
            topLeft,
            topRight
        ],

        [
            topRight,
            bottomRight
        ],

        [
            bottomRight,
            bottomLeft
        ],

        [
            bottomLeft,
            topLeft
        ]
    ];
}

function segmentIntersectsSelection(
    start,
    end,
    selectionBox
) {
    if (
        pointInsideSelection(
            start,
            selectionBox
        ) ||
        pointInsideSelection(
            end,
            selectionBox
        )
    ) {
        return true;
    }

    return selectionRectangleEdges(
        selectionBox
    ).some(
        ([edgeStart, edgeEnd]) =>
            segmentsIntersect(
                start,
                end,
                edgeStart,
                edgeEnd
            )
    );
}

function polylineIntersectsSelection(
    points,
    selectionBox
) {
    if (
        !Array.isArray(points) ||
        points.length === 0
    ) {
        return false;
    }

    if (
        points.some(
            point =>
                pointInsideSelection(
                    point,
                    selectionBox
                )
        )
    ) {
        return true;
    }

    for (
        let index = 1;
        index < points.length;
        index += 1
    ) {
        if (
            segmentIntersectsSelection(
                points[index - 1],
                points[index],
                selectionBox
            )
        ) {
            return true;
        }
    }

    return false;
}

function distanceToSelectionRectangle(
    point,
    selectionBox
) {
    const dx =
        Math.max(
            selectionBox.minX -
                point.x,

            0,

            point.x -
                selectionBox.maxX
        );

    const dy =
        Math.max(
            selectionBox.minY -
                point.y,

            0,

            point.y -
                selectionBox.maxY
        );

    return Math.hypot(
        dx,
        dy
    );
}

function circleIntersectsSelection(
    circle,
    selectionBox
) {
    const center =
        circle.center;

    const radius =
        Math.abs(
            circle.radius
        );

    if (
        pointInsideSelection(
            center,
            selectionBox
        )
    ) {
        return true;
    }

    return (
        distanceToSelectionRectangle(
            center,
            selectionBox
        ) <=
        radius
    );
}

/*
 * Whether a closed outline crosses the rectangle.
 *
 * The same test as for an open polyline, with the first point
 * repeated at the end so the closing side is included.
 */
function polygonIntersectsSelection(
    points,
    selectionBox
) {
    if (
        !points ||
        points.length < 3
    ) {
        return false;
    }

    return polylineIntersectsSelection(
        [
            ...points,
            points[0]
        ],
        selectionBox
    );
}

/*
 * Whether the whole selection rectangle lies inside a circle.
 *
 * This is the other direction of a circle intersection, and it
 * matters because a circle that swallows the rectangle has no
 * part of its own outline inside it. Without it, a circle
 * bigger than the whole drawing area could never be selected.
 */
function rectangleInsideCircle(
    circle,
    selectionBox
) {
    const corners = [
        {
            x: selectionBox.minX,
            y: selectionBox.minY
        },
        {
            x: selectionBox.maxX,
            y: selectionBox.minY
        },
        {
            x: selectionBox.maxX,
            y: selectionBox.maxY
        },
        {
            x: selectionBox.minX,
            y: selectionBox.maxY
        }
    ];

    return corners.every(
        corner =>
            distance(
                corner,
                circle.center
            ) <=
            Math.abs(circle.radius)
    );
}

export function arcSelectionPoints(
    geometry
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
        geometry.startAngle;

    const end =
        geometry.endAngle;

    const direction =
        geometry.sweep === -1
            ? -1
            : geometry.sweep === 1
                ? 1
                : (
                    end >= start
                        ? 1
                        : -1
                );

    let sweep =
        direction > 0
            ? normalize(
                end -
                start
            )
            : -normalize(
                end -
                start
            );

    if (
        Math.abs(sweep) <
        1e-9
    ) {
        sweep =
            twoPi;
    }

    const segmentCount =
        Math.max(
            32,
            Math.ceil(
                Math.abs(sweep) /
                (
                    Math.PI /
                    72
                )
            )
        );

    const points = [];

    for (
        let index = 0;
        index <=
            segmentCount;
        index += 1
    ) {
        const angle =
            start +
            sweep *
                (
                    index /
                    segmentCount
                );

        points.push({
            x:
                geometry.center.x +
                Math.cos(angle) *
                    geometry.radius,

            y:
                geometry.center.y +
                Math.sin(angle) *
                    geometry.radius
        });
    }

    return points;
}

function arcIntersectsSelection(
    geometry,
    selectionBox
) {
    return polylineIntersectsSelection(
        arcSelectionPoints(
            geometry
        ),
        selectionBox
    );
}

/*
 * ========================================================
 * DOES THIS FEATURE FALL INSIDE THE SELECTION RECTANGLE?
 * ========================================================
 *
 * The dispatcher every box selection goes through: one feature, one rectangle,
 * true if the feature's DRAWN GEOMETRY meets it. Each feature type is tested the
 * way that type is actually drawn - a span by its segment, a rectangle-like
 * shape by its corners and edges, a load by the body it acts on, a graph feature
 * by its projected ink - and everything else falls back to its defining points.
 *
 * IT WAS CALLED `coordinateSystemIntersectsSelection`, AND THE NAME WAS WRONG.
 * The function has been the general dispatcher for every type since the cases
 * for rectangles, forces, loads and trusses were added to it; the name survived
 * from when a coordinate system was the only caller. Worse, it made the ONE
 * import that matters fail: `selection.js` imports `objectIntersectsSelection`,
 * so the module graph threw a missing-export SyntaxError, `main.js` stopped
 * where it imported `selection.js`, and everything after it - the menu bar, the
 * command search, the drawing editor's own wiring - never ran. The visible
 * symptom was the Engineering Drawing tab doing nothing when clicked, because
 * the section switched but the editor it needs had not finished loading.
 *
 * So the name now states what the function does. The old name is still exported,
 * because it is a public symbol other modules may hold and nothing is gained by
 * breaking them.
 */
export function objectIntersectsSelection(
    object,
    selectionBox
) {
    if (
        !object ||
        !object.geometry ||
        !selectionBox
    ) {
        return false;
    }

    const geometry = object.geometry;

    if (enggAnnotationModel.derivedAnnotations(object, drawingState)
        .some(annotation => annotationBoxIntersectsSelection(annotation, selectionBox))) {
        return true;
    }

    /*
     * A rigid body, and a rectangle, are areas rather than
     * outlines: a rectangle drawn wholly inside a large rigid
     * body is a meaningful selection, so the closed outline is
     * tested as an area first and its edges are the fallback.
     */
    if (isRectangleLike(object)) {
        const corners =
            objectPoints(object);

        if (
            corners.some(
                corner =>
                    pointInsideSelection(
                        corner,
                        selectionBox
                    )
            )
        ) {
            return true;
        }
    }

    /*
     * A Point Force is a vector, so it is intersected along its
     * whole drawn length. The arrow head sits inside the span
     * of that vector, so the shaft is enough to catch a click
     * anywhere on the arrow.
     */
    if (object.type === "force") {
        return (
            (geometry.start &&
                geometry.end &&
                segmentIntersectsSelection(
                    geometry.start,
                    geometry.end,
                    selectionBox
                )) ||

            (geometry.start &&
                pointInsideSelection(
                    geometry.start,
                    selectionBox
                ))
        );
    }

    /*
     * A distributed load is one feature whatever the number of
     * arrows it draws, so the body it loads is what is tested:
     * selecting part of a load's field selects the whole load.
     */
    if (
        object.type === "load" ||
        object.type === "varying-load"
    ) {
        return (
            (geometry.start &&
                geometry.end &&
                segmentIntersectsSelection(
                    geometry.start,
                    geometry.end,
                    selectionBox
                )) ||
            distributedLoadArrowsIntersect(
                geometry,
                selectionBox
            )
        );
    }

    /*
     * A Truss the student built is drawn as its own members, so
     * any member meeting the rectangle selects the one Truss.
     * That is the point of keeping it as one object rather than
     * as a set of lines.
     */
    if (
        object.type === "truss" &&
        Array.isArray(geometry.members) &&
        geometry.members.length
    ) {
        return geometry.members.some(
            member =>
                segmentIntersectsSelection(
                    member.start,
                    member.end,
                    selectionBox
                )
        );
    }

    /*
     * A CHAIN OF SPANS, by trait rather than by name.
     *
     * A polyline and a legacy construction chain are both a sequence of
     * straight segments, and the test is the same for every one of them. The
     * trait is asked rather than listing the types here, because a list is a
     * thing to forget - and forgetting it is what left a polyline box-selectable
     * only by catching one of its own vertices.
     */
    if (
        Array.isArray(geometry.points) &&
        geometry.points.length >= 2
    ) {
        return polylineIntersectsSelection(
            geometry.points,
            selectionBox
        );
    }

    /*
     * A SPAN-SHAPED STATICS BODY.
     *
     * A BEAM, CABLE or SHAFT is drawn as a BAR of some depth, so a box that
     * touches ANY PART of the bar - an end cap, a face, or the body itself -
     * selects it. Testing only the centreline meant a box drawn over most of the
     * member but not crossing its middle caught nothing, which is the
     * "you must cover the whole body" report.
     *
     * A CONNECTION and the other hairline spans are still tested on the line: a
     * connection is drawn as a thin span, so its selectable geometry IS the
     * segment.
     */
    if (
        geometry.start &&
        geometry.end &&
        (object.type === "beam" || object.type === "cable" || object.type === "shaft")
    ) {
        return enggBodyFrames.memberBodyIntersectsBox(object, selectionBox);
    }

    if (
        geometry.start &&
        geometry.end &&
        isSpanShapedType(object.type)
    ) {
        return segmentIntersectsSelection(
            geometry.start,
            geometry.end,
            selectionBox
        );
    }

    /*
     * A POINT HAS NO EXTENT, so it is selected when it is in
     * the rectangle.
     */
    if (object.type === "point") {
        return pointInsideSelection(
            geometry.position ||
                geometry.point ||
                geometry,
            selectionBox
        );
    }

    /*
     * ========================================================
     * A FEATURE PLACED AT A POINT
     * ========================================================
     *
     * A support, a moment, a particle, a reference point, a connection: each is
     * drawn AT a location rather than along a span, and the location is its
     * `position`.
     *
     * THEY REACHED THE FALLBACK AND WERE MISSED. `objectPoints` answers with
     * the points a feature is DEFINED BY, and for several Statics types that is
     * not `geometry.position` - so a rectangle dragged over a support found
     * nothing, and the support could be clicked but not swept up. Testing the
     * placement directly is what makes one rectangle select a beam AND the
     * support sitting on it.
     *
     * Checked BEFORE the fallback so the answer does not depend on what
     * `objectPoints` happens to return for a given type.
     */
    /*
     * A SUPPORT IS TESTED ON THE SYMBOL IT DRAWS, NOT ITS ATTACHMENT.
     *
     * A support is "point-like" in the model - it stores a point - but on the
     * sheet it is a triangle, a ground line, a roller pair or a hatched wall
     * standing OFF the member it carries, so the only part of it near that point
     * is the apex. Testing the point alone meant a rectangle over the symbol
     * - the part the student actually sees, and aims at - found nothing.
     *
     * The bounds come from the model's own ink (`supportInkPoints`: the shapes
     * the painter draws, placed from the same member frame), so any part of the
     * symbol meeting the rectangle selects the support, and a rectangle on the
     * member beside it does not.
     */
    if (isSupportType(object.type)) {
        const ink = enggBodyFrames.supportInkPoints(object, drawingState.objects);

        if (ink && ink.length) {
            const corners = ink.reduce(
                (bounds, point) => ({
                    minX: Math.min(bounds.minX, point.x),
                    maxX: Math.max(bounds.maxX, point.x),
                    minY: Math.min(bounds.minY, point.y),
                    maxY: Math.max(bounds.maxY, point.y),
                }),
                { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
            );

            if (rectangleIntersectsRectangle(corners, selectionBox)) {
                return true;
            }
        }

        /* Fall through: the attachment point still counts, as it always did. */
    }

    /*
     * A FEATURE PLACED AT A POINT, BY TRAIT.
     *
     * `pointLike` is asked of the REGISTRY rather than inferred from "it has a
     * position". That distinction is the whole of this fix: an annotate
     * feature's geometry carries a `position` defaulting to (0, 0) whether or
     * not it is drawn there, so "has a position" was true of a LEADER - and
     * this branch then tested the leader at the origin and returned, before the
     * branch below could test its actual pen. A leader could be clicked but not
     * swept up, and the same was true of an arrow and a callout.
     *
     * A support, a moment, a particle and a reference point really ARE points on
     * the sheet, so they say so in the table and are tested at their placement.
     */
    if (
        isPointLikeType(object.type) &&
        geometry.position &&
        Number.isFinite(geometry.position.x) &&
        Number.isFinite(geometry.position.y)
    ) {
        return pointInsideSelection(geometry.position, selectionBox);
    }

    /*
     * AN EQUATION IS MEASURED AS THE BLOCK OF WORDS IT DRAWS.
     *
     * An equation is a point-like feature in the model - it stores one anchor -
     * but on the sheet it is a rectangle of type several characters wide. Testing
     * only the anchor meant a rectangle had to cover the anchor's exact point to
     * take the equation, and a sweep across the words themselves took nothing.
     *
     * The block is the model's own bounds (`mathEquationBounds`) - the same
     * measurement the selection frame uses - so any part of the words meeting
     * the rectangle selects the equation, and the rectangle and the frame can
     * never disagree about where the words are.
     */
    if (object.type === "math-equation") {
        const ink = enggMathModel.mathEquationBounds(object, drawingState);

        if (ink) {
            return rectangleIntersectsRectangle(ink, selectionBox);
        }
    }

    /*
     * The shapes whose drawn outline is what is tested. The
     * closed loops are built with the first point repeated so
     * the closing side is included, exactly as they are drawn.
     */
    if (object.type === "rectangle") {
        const corners =
            objectPoints(object);

        if (
            polygonIntersectsSelection(
                corners,
                selectionBox
            )
        ) {
            return true;
        }

        return corners.some(
            corner =>
                pointInsideSelection(
                    corner,
                    selectionBox
                )
        );
    }

    if (object.type === "polygon") {
        const points =
            enggDrawingState.polygonVertices(
                geometry
            );

        if (points.length < 3) {
            return false;
        }

        if (
            polygonIntersectsSelection(
                points,
                selectionBox
            )
        ) {
            return true;
        }

        return points.some(
            point =>
                pointInsideSelection(
                    point,
                    selectionBox
                )
        );
    }

    if (object.type === "triangle") {
        const points =
            (geometry.points || []).filter(
                Boolean
            );

        if (points.length < 3) {
            return false;
        }

        if (
            polygonIntersectsSelection(
                points,
                selectionBox
            )
        ) {
            return true;
        }

        return points.some(
            point =>
                pointInsideSelection(
                    point,
                    selectionBox
                )
        );
    }

    if (object.type === "circle") {
        if (
            circleIntersectsSelection(
                geometry,
                selectionBox
            )
        ) {
            return true;
        }

        /*
         * A circle that swallows the whole rectangle counts
         * too: the rectangle is inside the circle, which is a
         * real intersection even though no part of the circle
         * itself is inside it.
         */
        return (
            pointInsideSelection(
                geometry.center,
                selectionBox
            ) ||
            rectangleInsideCircle(
                geometry,
                selectionBox
            )
        );
    }

    if (object.type === "arc") {
        return arcIntersectsSelection(
            geometry,
            selectionBox
        );
    }

    /*
     * A rigid body of any other shape: a circle or a polygon.
     * The outline is tested, and so is containment the other
     * way round, so a small selection inside a big body
     * still finds it.
     */
    if (object.type === "rigid-body") {
        const shape =
            enggFeatureGeometry.rigidBodyShape(
                geometry
            );

        const outline =
            enggFeatureGeometry.definingPoints(
                geometry,
                shape
            );

        if (
            polylineIntersectsSelection(
                [
                    ...outline,
                    outline[0]
                ],
                selectionBox
            )
        ) {
            return true;
        }

        return outline.some(
            point =>
                pointInsideSelection(
                    point,
                    selectionBox
                )
        );
    }

    /*
     * AN ANALYSIS OBJECT IS ONE THING, BOX-SELECTED AS ONE THING.
     *
     * A Force Components and a Resultant were reaching the fallback below,
     * which asks whether any point they are drawn through lies inside the
     * rectangle. A vector drawn horizontally passes through two points and
     * a great many positions between them, so a box drawn around a
     * resultant's middle - which is where a student naturally drags from -
     * found nothing at all, and the feature could be clicked but not swept
     * up.
     *
     * They are tested on their VECTORS, the same way a Point Force is
     * tested on its arrow, and deliberately not on the source force's
     * shared arrow for the reason given in `analysisObjectHit`: that ink
     * belongs to the force, and a box drawn over it should take the force.
     */
    if (
        object.type === "force-components" ||
        object.type === "resultant"
    ) {
        const vectors =
            object.type === "force-components"
                ? [
                      geometry.horizontal,
                      geometry.vertical
                  ]
                : [
                      geometry.start && geometry.end
                          ? {
                                start: geometry.start,
                                end: geometry.end
                            }
                          : null
                  ];

        return vectors
            .filter(Boolean)
            .some(
                vector =>
                    segmentIntersectsSelection(
                        vector.start,
                        vector.end,
                        selectionBox
                    )
            );
    }

    /*
     * ========================================================
     * AN ANALYSIS DIAGRAM: TEST ITS INK, IN WORLD COORDINATES
     * ========================================================
     *
     * The three diagrams - SFD, BMD and AFD - are ONE type,
     * `analysis-diagram`, told apart by `geometry.diagramType`. So they are
     * covered by one case, and they behave identically: that is the requirement
     * that the three must not be three implementations.
     *
     * WHAT IS TESTED IS WHAT IS DRAWN. A plotted diagram is projected by
     * `analysisPlotMarks` - the SAME function the renderer draws from - so a
     * rectangle drawn over the curve covers the curve.
     *
     * A SKETCH IS NOT TESTED HERE. Its strokes are ordinary features, so a box
     * over them catches the strokes themselves - which is what a student
     * expects, and what lets a stroke be selected, moved and deleted on its
     * own.
     */
    if (object.type === "analysis-diagram") {
        return diagramMarks(geometry).some(mark =>
            polylineIntersectsSelection(mark.points, selectionBox)
        );
    }

    /*
     * AN ANNOTATE FEATURE: ITS OWN DRAWN FORM.
     *
     * A leader, a callout and an arrow are LINES with text at one end, so a box
     * that crosses the pen must take the feature even when the words are
     * outside it - which is what a student drawing a rectangle around a leader
     * means. A note, a symbol, a tolerance and a table are drawn at a point, so
     * their own extent is the test.
     *
     * The annotation model owns where each kind is drawn, so this asks it
     * rather than re-deriving the shapes here.
     */
    if (object.type === "annotate") {
        const line =
            geometry.start && geometry.end
                ? segmentIntersectsSelection(
                      geometry.start,
                      geometry.end,
                      selectionBox
                  )
                : false;

        if (line) {
            return true;
        }

        const textBox = enggAnnotate.textBoundsOf(object, drawingState);
        if (textBox && !(textBox.maxX < selectionBox.minX || textBox.minX > selectionBox.maxX ||
            textBox.maxY < selectionBox.minY || textBox.minY > selectionBox.maxY)) return true;
        return annotateExtent(object).some(point => pointInsideSelection(point, selectionBox));
    }

    /*
     * A LEGACY ANNOTATION (a derived magnitude label): selected where its box
     * touches the rectangle, measured from the placement its own model gives.
     */
    if (object.type === "annotation") {
        return annotationBoxIntersectsSelection(object, selectionBox);
    }

    /*
     * A DIMENSION: the lines it is drawn with, plus its own text.
     *
     * `graphicsFor` is the one place that says where a dimension draws - the
     * renderer and the drag both read it - so a rectangle tested against it
     * covers what the student sees, for a linear dimension, an angle and a
     * radius alike, without a case for each.
     */
    if (object.type === "dimension") {
        return dimensionIntersectsSelection(object, selectionBox);
    }

    /*
     * ========================================================
     * THE FLUIDS SCHEMATIC FEATURES
     * ========================================================
     *
     * Every one of these is drawn from a MODEL rather than from a stored start
     * and end, so the generic fallback below - "is one of its DEFINING POINTS
     * inside the rectangle?" - misses the ink a student actually sees. A
     * reservoir dragged round its middle, a profile graph swept across its
     * frame, a pump caught by its circle, a section trace crossed in the middle
     * of its span, a reducer boxed over its taper: each was reachable by a
     * click but NOT by a selection rectangle, which reads as the feature being
     * unselectable.
     *
     * So each asks the same model the renderer draws from, and the rectangle is
     * tested against THAT geometry - the walls, the frame, the symbol's own
     * box, the taper's outline, the trace and its arrows.
     */

    if (enggVessel.isVesselType(object.type)) {
        return vesselIntersectsSelection(object, selectionBox);
    }

    if (
        object.type === "pressure-profile" ||
        object.type === "flow-profile"
    ) {
        const frame = enggProfileFrame.profileFrame(object);

        if (!frame) {
            return false;
        }

        return rectangleFrameIntersectsSelection(
            {
                left: frame.position.x,
                right: frame.position.x + frame.width,
                bottom: frame.position.y,
                top: frame.position.y + frame.height
            },
            selectionBox
        );
    }

    if (enggEquipment.isEquipmentType(object.type)) {
        return equipmentIntersectsSelection(object, selectionBox);
    }

    if (enggReducer.isReducerType(object.type)) {
        return polygonIntersectsSelection(
            enggReducer.outlineOf(object, drawingState.objects),
            selectionBox
        );
    }

    if (enggSectionPlane.isSectionPlaneType(object.type)) {
        const span = enggSectionPlane.sectionSpan(object);

        if (!span) {
            return false;
        }

        return (
            segmentIntersectsSelection(span.start, span.end, selectionBox) ||
            enggSectionPlane
                .sectionArrows(object)
                .some((arrow) =>
                    segmentIntersectsSelection(arrow.start, arrow.end, selectionBox)
                )
        );
    }

    if (enggFluidLevel.isFluidLevelType(object.type)) {
        const segment = enggFluidLevel.levelSegment(object, drawingState.objects);

        return Boolean(
            segment &&
                segmentIntersectsSelection(segment.start, segment.end, selectionBox)
        );
    }

    if (enggFlowArrows.isFreeFlowArrowType(object.type)) {
        return flowArrowIntersectsSelection(object, selectionBox);
    }

    if (enggFlowArrows.isFlowDirectionType(object.type)) {
        return enggFlowArrows
            .directionArrowShapes(object, drawingState.objects)
            .some((shape) =>
                segmentIntersectsSelection(shape.start, shape.end, selectionBox)
            );
    }

    /*
     * A PIPE / DUCT RUN is two walls offset from its centreline, and an ELBOW
     * is an arc between two tangent points. Testing the centreline alone leaves
     * a box drawn over the MIDDLE of a long run catching nothing, because the
     * run's own ends are both outside it.
     */
    if (enggPipeDuct.isPipeDuctType(object.type)) {
        return pipeRunIntersectsSelection(object, selectionBox);
    }

    if (object.type === "elbow") {
        const ends = enggPipeDuct.elbowEnds(object);

        if (ends.length === 2) {
            return segmentIntersectsSelection(
                ends[0].point,
                ends[1].point,
                selectionBox
            );
        }

        return Boolean(
            geometry.position &&
                pointInsideSelection(geometry.position, selectionBox)
        );
    }

    /*
     * ========================================================
     * THE UNIVERSAL TEST: ANY PART OF THE DRAWN INK MEETS THE BOX
     * ========================================================
     *
     * Every branch above answers for a feature with a shape the dispatcher
     * knows specially - a span, a bar, a symbol, a field, a frame. What is left
     * is every OTHER kind, and the answer for them has to be the same question
     * asked of the same ink: does any run of the feature's drawn geometry cross
     * the rectangle, or fall inside it?
     *
     * `inkOf` is the ONE description of what a feature is drawn through - the
     * points the selection frame is measured from - so a rectangle over the ink
     * takes the feature and one beside it does not. It is a set of RUNS,
     * because the ink lifts the pen between shapes: a polygon's closing edge is
     * a real edge, but two unrelated marks must not be joined by an imaginary
     * line across the middle of the box.
     *
     * THE MIDDLE OF A CLOSED SHAPE IS THE SHAPE. A rectangle round a polygon, a
     * thermal region, a body: the interior is part of what is drawn, so a
     * rectangle inside the outline takes it. Without this a box drawn entirely
     * within a large region - which is how a student grabs one - found nothing.
     */
    const runs = inkRuns(inkOf(object, drawingState || {}));

    if (!runs.length) {
        return false;
    }

    if (
        runs.some((run) =>
            run.some((point) => pointInsideSelection(point, selectionBox))
        )
    ) {
        return true;
    }

    if (
        runs.some((run) =>
            polylineIntersectsSelection(run, selectionBox)
        )
    ) {
        return true;
    }

    /*
     * AND THE OTHER WAY ROUND: the rectangle is wholly inside a closed outline.
     *
     * A big region swallows a small drag with none of its own ink inside it,
     * which is still the student selecting the region - the same direction of
     * test a circle has always had.
     */
    if (isClosedInk(object) && runs.length === 1 && runs[0].length >= 3) {
        const outline = runs[0];

        const corners = [
            { x: selectionBox.minX, y: selectionBox.minY },
            { x: selectionBox.maxX, y: selectionBox.minY },
            { x: selectionBox.maxX, y: selectionBox.maxY },
            { x: selectionBox.minX, y: selectionBox.maxY }
        ];

        return corners.every((corner) => polygonContainsPoint(corner, outline));
    }

    return false;
}

/*
 * WHETHER A FEATURE'S INK IS A CLOSED OUTLINE, so its interior is ink too.
 *
 * Asked of the TYPE, from the shared trait table where it exists, plus the
 * heat-transfer shapes that are drawn as rectangles. An open shape - a line, a
 * curve, a span - has no interior, and treating its bounding box as one would
 * make a diagonal line claim the whole rectangle around it.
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

    /*
     * THE PREVIOUS NAME, KEPT AS AN ALIAS.
     *
     * Any module or saved script that reached for the dispatcher under the old name
     * keeps working. It is a thin forwarder rather than a second copy, so the two
     * names can never drift into two behaviours.
     */
    export const coordinateSystemIntersectsSelection =
        objectIntersectsSelection;

/*
 * ========================================================
 * WHICH FEATURES A SELECTION RECTANGLE TOUCHES
 * ========================================================
 *
 * A feature is taken when ANY PART OF ITS DRAWN GEOMETRY meets the dragged
 * rectangle - not only when the whole of it fits inside.
 *
 * THE RULE USED TO BE CONTAINMENT, and that is the one thing it must not be.
 * The brief states it plainly: "select an object whenever any part of its
 * visible geometry intersects the rectangle" and "do not require the entire
 * object to fit inside the selection rectangle". A sweep that demanded full
 * containment made the commonest gesture - a small rectangle dragged across the
 * middle of a beam, a load or a run of pipe - select NOTHING, because the
 * feature's own selection box is longer than the box being dragged. The student
 * then had to enclose the whole feature, which on a full sheet means several
 * screens of dragging for one object.
 *
 * SO THE DECISION IS THE INTERSECTION DISPATCHER'S. `objectIntersectsSelection`
 * above is the one place that knows what each type is DRAWN as - a span by its
 * segment, a bar by its depth, a support by its symbol's ink, a load by its
 * arrow field, a graph by its projected marks, a dimension by its graphics and
 * its number - so asking it here is what makes a sweep agree with a click. A
 * second containment rule written beside it was a second answer to the same
 * question, and it is the answer that was wrong.
 *
 * WHAT IT DOES NOT DO is make a box take more than it touches. The dispatcher
 * tests the ink, so a rectangle beside a feature still takes nothing; a
 * rectangle that merely crosses the empty interior of a selection box takes
 * nothing either, because a selection box is not ink. The `featuresInsideSelection`
 * name is kept because every caller already asks it, and a rename would be
 * churn rather than a fix.
 *
 * A LOCKED feature still follows the box: locking stops a feature being moved
 * by hand (see `drag.js`), and a rectangle is a sweep across the sheet rather
 * than a press on the feature, so the student can still narrow a selection
 * down to a locked part of the drawing.
 *
 * A feature with no measurable ink (a pipe assembly, which draws nothing) is
 * never taken: there is no ink to have been touched.
 */
export function featuresInsideSelection(objects, selectionBox) {
    if (!selectionBox) {
        return [];
    }

    return (objects || []).filter((object) => {
        if (!object || object.visible === false) {
            return false;
        }

        return objectIntersectsSelection(object, selectionBox);
    });
}

/*
 * Whether any part of a distributed load's arrow field meets
 * the rectangle.
 *
 * The arrows stand off the body in the load's own direction, so
 * a rectangle can catch an arrow while missing the body line
 * entirely. The arrows are rendering, not features, so what is
 * tested here is the same field the renderer draws.
 */
function distributedLoadArrowsIntersect(
    geometry,
    selectionBox
) {
    if (
        !geometry ||
        typeof enggLoadProfile ===
            "undefined"
    ) {
        return false;
    }

    const samples =
        enggLoadProfile.arrowSamples(
            geometry
        );

    if (!samples.length) {
        return false;
    }

    const peak =
        enggLoadProfile.peakMagnitude(
            geometry
        );

    if (peak <= 0) {
        return false;
    }

    const direction =
        enggLoadProfile.unitVector(
            enggLoadProfile.loadDirection(
                geometry
            )
        );

    /*
     * The same screen length a drawn arrow reaches, so the
     * test region matches the ink on the canvas at any zoom.
     */
    const reach =
        distributedLoadArrowScreenLength(
            peak,
            enggDrawingState
                .BASE_PIXELS_PER_UNIT *
                (drawingState?.camera?.zoom || 1)
        );

    return samples.some(sample => {
        const tip = {
            x:
                sample.base.x +
                direction.x * reach,
            y:
                sample.base.y +
                direction.y * reach
        };

        return segmentIntersectsSelection(
            sample.base,
            tip,
            selectionBox
        );
    });
}

/*
 * The screen length a distributed load's longest arrow is
 * drawn at.
 *
 * The renderer and the selection test both read it, which is
 * what keeps "what you can select" and "what you can see" the
 * same set of pixels.
 *
 * It follows the arrow's own rule: the magnitude in world units
 * converted at the current zoom. It used to be a fixed ceiling,
 * which meant that once a load was large enough to hit that
 * ceiling the selection test and the fit bounds both stopped
 * growing with the drawing, and a heavier load became impossible
 * to select in the part of its field that had grown past it.
 */
export function distributedLoadArrowScreenLength(
    magnitude,
    scale
) {
    const world = Math.max(
        Math.abs(Number(magnitude) || 0),
        0
    );

    if (world <= 0) {
        return 0;
    }

    return world * Math.max(scale, 1e-6);
}

/*
 * ========================================================
 * THE STROKES A DIAGRAM DRAWS, IN WORLD COORDINATES
 * ========================================================
 *
 * A PLOTTED diagram's curve comes from the renderer's `analysisPlotMarks` - the
 * very function the sheet draws with - so selection and rendering are one
 * geometry, not two.
 *
 * A SKETCH HAS NO MARKS HERE. Its strokes are ordinary Line, Polyline and Arc
 * features, so they are box-selected by the ordinary pass, as the features they
 * are. Reading them out of the diagram as well would test the same ink twice.
 *
 * Every mark is normalised to `{ points: [...] }` here, because a plot mark may
 * be a curve (many points) or a vertical line (two), and the intersection test
 * only cares about the polyline either way.
 */
function diagramMarks(geometry) {
    const renderer = enggDrawingRenderer;

    if (!renderer) {
        return [];
    }

    /*
     * ONLY A PLOT HAS MARKS OF ITS OWN. A sketch's strokes are features, so
     * they are caught by the ordinary pass - but the DIAGRAM still has a frame,
     * and that is what the fallback below tests.
     */
    const marks =
        geometry?.mode === "plot"
            ? renderer.analysisPlotMarks?.(geometry) || []
            : [];

    const normalised = marks
        .map((mark) => ({
            points: mark.points
                ? mark.points
                : [mark.from, mark.to],
        }))
        .filter(
            (mark) =>
                Array.isArray(mark.points) &&
                mark.points.length >= 2
        );

    /*
     * A DIAGRAM WITH NOTHING DRAWN IS STILL A FRAME.
     *
     * An empty SFD draws its axis and its frame - the box the student is about
     * to sketch in - so a rectangle over that box has clearly touched the
     * feature. Returning nothing for it meant an empty diagram was the one thing
     * on the sheet that no selection rectangle could reach, which reads as the
     * tool being broken rather than as there being nothing selected.
     *
     * THE AXIS IS PART OF IT. The frame is a thin outline, so a rectangle drawn
     * across the middle of the graph - where the student actually aims - would
     * miss it. The zero axis runs through that middle and is drawn, so it is
     * tested too.
     *
     * The frame is asked of the SAME function the renderer lays it out with, so
     * the region tested is the region drawn.
     */
    if (!normalised.length) {
        const frame = diagnosticFrame(geometry, renderer);

        const axis =
            geometry?.start && geometry?.end
                ? [{ points: [geometry.start, geometry.end] }]
                : [];

        return [...axis, ...(frame ? [{ points: frame }] : [])];
    }

    return normalised;
}

/*
 * The four corners of a diagram's frame, or null when it has none.
 *
 * `analysisFrameExtents()` is the renderer's own statement of the frame's
 * shape - read with NO arguments, because it describes the frame rather than a
 * particular diagram. Its numbers are SCREEN PIXELS either side of the axis,
 * so they are divided by the world-to-screen scale here to become drawing units
 * - which is what keeps the tested region the same physical box at any zoom.
 */
function diagnosticFrame(geometry, renderer) {
    if (
        typeof renderer.analysisFrameExtents !== "function" ||
        !geometry?.start ||
        !geometry?.end
    ) {
        return null;
    }

    let extents;

    try {
        extents = renderer.analysisFrameExtents();
    } catch (error) {
        return null;
    }

    if (!extents) {
        return null;
    }

    /*
     * The frame's half-height, in world units. `bottom` is the positive one -
     * see the note on the function itself - and falls back to `top` so a shape
     * that reports only one of them still contributes.
     */
    const halfPx = Math.abs(
        Number(extents.bottom ?? extents.top),
    );

    const scale =
        enggDrawingState.BASE_PIXELS_PER_UNIT *
        (drawingState?.camera?.zoom || 1);

    const half = halfPx / Math.max(scale, 1e-6);

    if (!Number.isFinite(half) || half <= 0) {
        return null;
    }

    return [
        { x: geometry.start.x, y: geometry.start.y + half },
        { x: geometry.end.x, y: geometry.end.y + half },
        { x: geometry.end.x, y: geometry.end.y - half },
        { x: geometry.start.x, y: geometry.start.y - half },
        { x: geometry.start.x, y: geometry.start.y + half },
    ];
}

/*
 * THE POINTS THAT BOUND AN ANNOTATE FEATURE.
 *
 * A point-placed kind has one (its placement); a geometric kind has its two
 * ends. The text box is deliberately NOT measured here - the anchor is what a
 * student aims a rectangle at, and measuring a text box would make a small mark
 * claim a screen-sized region.
 */
function annotateExtent(object) {
    const geometry = object?.geometry || {};

    return [geometry.position, geometry.start, geometry.end].filter(
        (point) =>
            point &&
            Number.isFinite(point.x) &&
            Number.isFinite(point.y)
    );
}

/*
 * WHETHER A LEGACY ANNOTATION'S BOX MEETS THE RECTANGLE.
 *
 * The annotation model says where the text sits and how big it is, so its own
 * `annotationTextBounds` is used rather than a second estimate - the same
 * bounds the hit test uses, which is what keeps a click and a rectangle
 * agreeing about how much room a label takes.
 */
function annotationBoxIntersectsSelection(object, selectionBox) {
    const model = enggAnnotationModel;

    if (!model?.annotationTextBounds) {
        return false;
    }

    let bounds;

    try {
        bounds = model.annotationTextBounds(object, drawingState);
    } catch (error) {
        bounds = null;
    }

    if (!bounds) {
        return Boolean(
            object.placement &&
                pointInsideSelection(object.placement, selectionBox)
        );
    }

    /* Two axis-aligned boxes overlap unless one is wholly to a side. */
    return !(
        bounds.maxX < selectionBox.minX ||
        bounds.minX > selectionBox.maxX ||
        bounds.maxY < selectionBox.minY ||
        bounds.minY > selectionBox.maxY
    );
}

/*
 * WHETHER A DIMENSION MEETS THE RECTANGLE.
 *
 * A dimension is drawn as extension lines, an arc or a line, and a text frame -
 * and `graphicsFor` is the one place that says where each of those goes. So the
 * graphics are read and each drawn LINE is tested, plus the text frame.
 */
function dimensionIntersectsSelection(object, selectionBox) {
    const model = enggDimensionModel;

    if (!model?.graphicsFor) {
        return Boolean(
            object.placement &&
                pointInsideSelection(object.placement, selectionBox)
        );
    }

    let graphics;

    try {
        graphics = model.graphicsFor(object, drawingState);
    } catch (error) {
        graphics = null;
    }

    if (!graphics) {
        return Boolean(
            object.placement &&
                pointInsideSelection(object.placement, selectionBox)
        );
    }

    const segments = dimensionSegments(graphics);

    if (
        segments.some(([start, end]) =>
            segmentIntersectsSelection(start, end, selectionBox)
        )
    ) {
        return true;
    }

    /*
     * THE TEXT ITSELF, so a rectangle drawn over "125 mm" takes the dimension
     * even when it misses the extension lines - which is the commonest way a
     * student selects a dimension they can only partly see.
     */
    const frame = graphics.textFrame;

    if (frame) {
        const corners = [
            { x: frame.minX, y: frame.minY },
            { x: frame.maxX, y: frame.minY },
            { x: frame.maxX, y: frame.maxY },
            { x: frame.minX, y: frame.maxY },
        ].filter(
            (corner) =>
                Number.isFinite(corner.x) &&
                Number.isFinite(corner.y)
        );

        if (corners.length === 4) {
            if (corners.some((c) => pointInsideSelection(c, selectionBox))) {
                return true;
            }

            /* Or the whole frame swallows the rectangle. */
            if (
                frame.minX <= selectionBox.minX &&
                frame.maxX >= selectionBox.maxX &&
                frame.minY <= selectionBox.minY &&
                frame.maxY >= selectionBox.maxY
            ) {
                return true;
            }
        }
    }

    return false;
}

/*
 * The line segments a dimension's graphics describe.
 *
 * `graphicsFor` returns different shapes for different dimension types - an
 * angular dimension has an `arc` and `extensions`, a radial one has a `line`,
 * a linear one has `line` and `extensionLines`. Rather than a branch per type,
 * every array of point pairs is collected, which covers each of them and any
 * type added later.
 */
function dimensionSegments(graphics) {
    const segments = [];

    const addPath = (path) => {
        if (!Array.isArray(path) || path.length < 2) {
            return;
        }

        for (let index = 1; index < path.length; index += 1) {
            const start = path[index - 1];
            const end = path[index];

            if (
                start &&
                end &&
                Number.isFinite(start.x) &&
                Number.isFinite(end.x)
            ) {
                segments.push([start, end]);
            }
        }
    };

    addPath(graphics.line);
    addPath(graphics.arc);

    [graphics.extensions, graphics.extensionLines, graphics.witnessLines]
        .filter(Array.isArray)
        .forEach((group) =>
            group.forEach((entry) => {
                if (Array.isArray(entry)) {
                    addPath(entry);
                }
            })
        );

    return segments;
}

/* ============================================================
 * THE FLUIDS HELPERS THE DISPATCHER READS
 * ============================================================
 *
 * Each one turns a feature into the INK it is drawn from - through the same
 * model functions the renderer uses - and then asks the rectangle whether it
 * meets any of it. Nothing here measures a stored anchor: a feature is selected
 * when any part of what is drawn on the sheet falls inside or across the box.
 */

/*
 * A VESSEL: ITS WALLS, ITS LEVEL AND THE PIPES CROSSING IT.
 *
 * The walls are tested as separate segments and as a closed outline, so a box
 * drawn entirely INSIDE a large tank - which is how a student grabs one - still
 * finds it: the outline test covers "the box is inside the feature", the
 * corner test covers "the feature is inside the box", and the segment test
 * covers "they cross".
 */
function vesselIntersectsSelection(vessel, selectionBox) {
    const rect = enggVessel.vesselRect(vessel);

    if (!rect) {
        return false;
    }

    const outline = enggVessel.vesselOutline(vessel);

    if (outline.length >= 3) {
        /* The rectangle inside the vessel, or the vessel inside the rectangle. */
        if (outline.every((corner) => pointInsideSelection(corner, selectionBox))) {
            return true;
        }

        const boxCorners = [
            { x: selectionBox.minX, y: selectionBox.minY },
            { x: selectionBox.maxX, y: selectionBox.minY },
            { x: selectionBox.maxX, y: selectionBox.maxY },
            { x: selectionBox.minX, y: selectionBox.maxY }
        ];

        if (boxCorners.every((corner) => polygonContainsPoint(corner, outline))) {
            return true;
        }

        /* Any wall crossing the rectangle either way. */
        if (
            enggVessel
                .vesselSegments(vessel)
                .some((side) =>
                    segmentIntersectsSelection(side.start, side.end, selectionBox)
                )
        ) {
            return true;
        }
    }

    /* The liquid surface, which is drawn inside the vessel and is part of it. */
    const level = enggVessel.fluidLevelSegment(vessel);

    return Boolean(
        level && segmentIntersectsSelection(level.start, level.end, selectionBox)
    );
}

/* A point inside a closed polygon (even-odd), for the outline containment test. */
function polygonContainsPoint(point, polygon) {
    let inside = false;

    for (
        let index = 0, previous = polygon.length - 1;
        index < polygon.length;
        previous = index, index += 1
    ) {
        const a = polygon[index];
        const b = polygon[previous];

        const crosses = a.y > point.y !== b.y > point.y;

        if (
            crosses &&
            point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1e-12) + a.x
        ) {
            inside = !inside;
        }
    }

    return inside;
}

/*
 * AN INLINE SYMBOL: its own box, from the model's bounds.
 *
 * A symbol is drawn about a centre and rotated, so its box is not axis-aligned;
 * `equipmentBounds` already reports the axis-aligned box that encloses it. The
 * box is tested both ways round, so a small rectangle inside a big symbol and
 * a symbol inside a big rectangle both count.
 */
function equipmentIntersectsSelection(object, selectionBox) {
    const bounds = enggEquipment.equipmentBounds(object);

    if (!bounds) {
        return false;
    }

    return rectangleFrameIntersectsSelection(
        { left: bounds.minX, right: bounds.maxX, bottom: bounds.minY, top: bounds.maxY },
        selectionBox
    );
}

/*
 * TWO AXIS-ALIGNED BOXES: do they overlap?
 *
 * Deliberately generous in both directions - a box wholly inside the other
 * still overlaps it - because "any part of the feature is within the selection
 * box" has to hold for the feature drawn at a POINT as well as one drawn across
 * the sheet.
 */
function rectangleFrameIntersectsSelection(frame, selectionBox) {
    return !(
        frame.right < selectionBox.minX ||
        frame.left > selectionBox.maxX ||
        frame.top < selectionBox.minY ||
        frame.bottom > selectionBox.maxY
    );
}

/*
 * A PIPE / DUCT RUN: its centreline and both walls.
 *
 * The walls are what a student sees, and they sit either side of the
 * centreline; the centreline is what the run IS. Testing both means a box
 * across the middle of a long run takes it, and so does a box over one wall.
 */
function pipeRunIntersectsSelection(object, selectionBox) {
    const geometry = object.geometry || {};

    if (
        geometry.start &&
        geometry.end &&
        segmentIntersectsSelection(geometry.start, geometry.end, selectionBox)
    ) {
        return true;
    }

    return enggPipeDuct
        .boundaryLinesOf(object)
        .some((wall) =>
            segmentIntersectsSelection(wall.start, wall.end, selectionBox)
        );
}

/*
 * A FLOW ARROW: its shaft, its head and - for the free arrow - its span.
 *
 * `flowArrowShape` is the one description the preview and the renderer share,
 * so the tested ink is the drawn ink. A direction annotation has no shape of
 * its own until it is read from its host, which the dispatcher does separately.
 */
function flowArrowIntersectsSelection(object, selectionBox) {
    const shape = enggFlowArrow.flowArrowShape(object);

    if (!shape) {
        /* A free arrow with no shape of its own is still a span. */
        const start = object?.geometry?.start;
        const end = object?.geometry?.end;

        return Boolean(
            start && end && segmentIntersectsSelection(start, end, selectionBox)
        );
    }

    return (
        segmentIntersectsSelection(shape.shaft.start, shape.shaft.end, selectionBox) ||
        polygonIntersectsSelection(
            [shape.tip, shape.barbFirst, shape.barbSecond],
            selectionBox
        )
    );
}
