import annotate from "../../features/workspace/model/annotations/annotate-model.js";
import geometry from "../geometry/feature-geometry.js";
import { boundaryStressDrawing } from "../geometry/boundary-stress.js";
import { stressArrowPaths } from "../geometry/stress-element.js";
import { resistorPoints } from "../../features/workspace/model/thermodynamics/resistor.js";
import { fanPaths } from "../../features/workspace/model/thermodynamics/fan.js";
import { processPathPoints } from "../../features/workspace/model/thermodynamics/process-curves.js";
import { DYNAMICS_OWN_TYPES } from "../../features/workspace/dynamics/dynamics-hierarchy.js";
import annotations from "../../features/workspace/model/annotations/annotation-model.js";
import enggPipeDuct from "../../features/workspace/model/fluids/pipe-duct.js";
import enggFlowArrow from "../../features/workspace/model/fluids/flow-arrow.js";
import enggReducer from "../../features/workspace/model/fluids/reducer-expander.js";
import enggEquipment from "../../features/workspace/model/fluids/inline-equipment.js";
import enggVessel from "../../features/workspace/model/fluids/reservoir-tank.js";
import enggFluidLevel from "../../features/workspace/model/fluids/fluid-level.js";
import enggFlowArrows from "../../features/workspace/model/fluids/flow-arrows.js";
import enggPressureProfile from "../../features/workspace/model/fluids/pressure-profile.js";
import enggSectionPlane from "../../features/workspace/model/fluids/section-plane.js";
import enggMathModel from "../../features/workspace/math/math-model.js";
import enggDimensionModel from "../../features/workspace/model/dimensions/dimension-model.js";
import { isSupportType } from "../model/feature-types.js";
import enggBodyFrames from "../geometry/body-frames.js";
import { POINT_MARKER_SIZES, BEAM_HALF_DEPTH } from "../rendering/latex/symbol-sizes.js";
import enggDrawingRotationalArrow from "../../features/workspace/model/analysis/rotational-arrow.js";
import enggFlowProfile from "../../features/workspace/model/fluids/flow-profile.js";
import { heatObjectPoints } from "../../features/workspace/model/heat-transfer/heat-hit.js";
import { tankPaths } from "../../features/workspace/model/thermodynamics/tank.js";
import { turbineCompressorPoints } from "../../features/workspace/model/thermodynamics/turbine-compressor.js";
import { nozzleDiffuserPaths } from "../../features/workspace/model/thermodynamics/nozzle-diffuser.js";
import { rankineCycleDiagram } from "../../features/workspace/model/thermodynamics/rankine-cycle.js";
import {
    cylinderPoint,
    isPistonCylinder,
    pistonFraction,
    stopperPaths
} from "../../features/workspace/model/thermodynamics/piston-cylinder.js";
import {
    isProcessDiagram,
    processDiagramPaths
} from "../../features/workspace/model/thermodynamics/saturation-curve.js";
import {
    SUPPORT_PROPORTIONS,
    supportReach,
    supportSymbol,
    drawnSupportSize
} from "../rendering/latex/support-symbol.js";

/*
 * ========================================================
 * THE HIGHLIGHT BOX MEASURES WHAT IS DRAWN
 * ========================================================
 *
 * A box around the selected features has to fit THEIR INK, and no other
 * feature's. For most shapes the defining points are the ink - the ends of a
 * line, the corners of a rectangle.
 *
 * A PIPE / DUCT IS NOT. Its authoritative geometry is a CENTRELINE, and the two
 * walls that are drawn sit half a spacing either side of it. Measured from the
 * centreline, a horizontal pipe's box would be a flat line with no height at
 * all - drawn ON the pipe rather than around it - so the walls are written out
 * here as the points the box must contain. The elbow is the same problem round
 * a different curve: its arcs are outside the corner, so the corner and the
 * two adjoining ends are not enough.
 *
 * Only the SELECTED objects' geometry is read, so unselected features can never
 * stretch or shift the box.
 */
function flowPathPoints(object, state = {}) {
    const g = object.geometry || {};

    if (object.type === "pipe-duct") {
        const centreline = enggPipeDuct.trimmedCentreline(object) || g;

        if (!centreline?.start || !centreline?.end) {
            return [];
        }

        return enggPipeDuct
            .boundaryLines(centreline.start, centreline.end, object.engineering || {})
            .flatMap((wall) => [wall.start, wall.end]);
    }

    if (object.type === "elbow") {
        const engineering = object.engineering || {};

        const curves = enggPipeDuct.elbowGeometry(
            g.previous,
            g.position,
            g.next,
            engineering.bendRadius,
            enggPipeDuct.elbowLegs(object)
        );

        const ends = enggPipeDuct.elbowEnds(object).map((end) => end.point);

        if (!curves) {
            return [
                ...(g.previous && g.next ? [g.previous, g.position, g.next] : [g.position]),
                ...ends
            ].filter(Boolean);
        }

        /*
         * THE BOX HOLDS BOTH WALL ARCS - the sampled points of each, plus the
         * fitting's own ends. Sampling the ARCS rather than expanding a bounding
         * circle keeps the box around the ink: a circle's corners can sit a long
         * way from the quarter of it actually drawn, which made a fitting look
         * selected along its whole square.
         */
        const half =
            Math.max(
                enggPipeDuct.boundarySeparation(engineering),
                Number(engineering.startSeparation) || 0,
                Number(engineering.endSeparation) || 0
            ) / 2;

        const sweep =
            ((curves.endAngle - curves.startAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

        const steps = 12;

        const sampled = Array.from({ length: steps + 1 }, (_, index) => {
            const angle = curves.startAngle + (sweep * index) / steps;

            return [1, -1].map((side) => {
                const radius = curves.radius + side * half;

                return {
                    x: curves.centre.x + radius * Math.cos(angle),
                    y: curves.centre.y + radius * Math.sin(angle)
                };
            });
        }).flat();

        return [...sampled, ...ends].filter(
            (point) => point && Number.isFinite(point.x) && Number.isFinite(point.y)
        );
    }

    /*
     * A FLOW ARROW'S INK IS ITS SHAFT AND ITS HEAD.
     *
     * An arrow stores an anchor and a direction; its geometry's defining points
     * are a single anchor, which would draw a box with no extent. The shape the
     * canvas paints - the shaft's two ends and the head's three corners, from
     * the same `flowArrowShape` - is what the box fits. Selecting one arrow
     * therefore highlights that arrow along its whole length, not the pipe
     * under it and not a fragment of it.
     */
    if (object.type === "flow-arrow") {
        /*
         * A FREE ARROW IS ITS TWO ENDS; an attached one is its drawn shape.
         * The distinction is the ATTACHMENT, not the type - both are arrows.
         */
        if (!object.attachment && g.start && g.end) {
            return [g.start, g.end];
        }

        const shape = enggFlowArrow.flowArrowShape(object);

        return shape
            ? [shape.shaft.start, shape.shaft.end, shape.tip, shape.barbFirst, shape.barbSecond]
            : [];
    }

    /*
     * THE SCHEMATIC OBJECTS' INK.
     *
     * Each is measured from the SAME geometry its renderer draws - the taper's
     * four corners, a vessel's four corners, a symbol's own box - so the
     * selection box fits what is on the sheet rather than a stored anchor.
     */
    if (enggReducer.isReducerType(object.type)) {
        return enggReducer.outlineOf(object);
    }

    if (enggEquipment.isEquipmentType(object.type)) {
        const box = enggEquipment.equipmentBounds(object);

        return box
            ? [
                  { x: box.minX, y: box.minY },
                  { x: box.maxX, y: box.maxY }
              ]
            : [];
    }

    if (enggVessel.isVesselType(object.type)) {
        return enggVessel.vesselRect(object)?.corners || [];
    }

    if (enggFluidLevel.isFluidLevelType(object.type)) {
        const segment = enggFluidLevel.levelSegment(object);

        return segment ? [segment.start, segment.end] : [];
    }

    if (enggFlowArrows.isFlowDirectionType(object.type)) {
        return enggFlowArrows.directionArrowShapes(object).flatMap((shape) => [shape.start, shape.end]);
    }

    if (enggPressureProfile.isPressureProfileType(object.type)) {
        const frame = enggPressureProfile.profileFrame(object);

        return frame
            ? [
                  { x: frame.position.x, y: frame.position.y },
                  { x: frame.position.x + frame.width, y: frame.position.y + frame.height }
              ]
            : [];
    }

    /* A flow profile is the same frame model as the pressure profile. */
    if (enggFlowProfile.isFlowProfileType(object.type)) {
        const frame = enggFlowProfile.profileFrame(object);

        return frame
            ? [
                  { x: frame.position.x, y: frame.position.y },
                  { x: frame.position.x + frame.width, y: frame.position.y + frame.height }
              ]
            : [];
    }

    if (enggSectionPlane.isSectionPlaneType(object.type)) {
        const span = enggSectionPlane.sectionSpan(object);

        if (!span) {
            return [];
        }

        return [span.start, span.end, ...enggSectionPlane.sectionArrows(object).flatMap((arrow) => [arrow.start, arrow.end])];
    }

    /*
     * THE MATH OBJECTS' INK.
     *
     * Each is measured from the SAME geometry its renderer draws - a plot's
     * box, a triangle's three corners - so the selection box fits what is on
     * the sheet rather than a stored anchor. A plot's box already encloses its
     * curves, so the box is the whole of its ink.
     */
    if (object.type === "math-plot") {
        const frame = enggMathModel.graphFrame(object);

        return frame
            ? [
                  { x: frame.position.x, y: frame.position.y },
                  { x: frame.position.x + frame.width, y: frame.position.y + frame.height }
              ]
            : [];
    }

    if (object.type === "math-slope-triangle") {
        return [g.start, g.end, g.corner].filter(Boolean);
    }

    /*
     * THE MATH POINTS AND EQUATIONS.
     *
     * A math point and an equation are drawn from an anchor and a size, and had
     * no box of their own - the `point` / `math-point` pair above covers the
     * first, but an EQUATION's ink is its text, several lines high. The box is
     * sized from the same font estimate the hit test and the renderer use.
     */
    if (object.type === "math-equation") {
        const anchor = g.position;

        if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) {
            return null;
        }

        const size = Number(object.engineering?.fontSize) || 16;
        const lines = String(object.engineering?.content ?? "").split("\n");
        const longest = lines.reduce((most, line) => Math.max(most, line.length), 0);
        const width = Math.max(size, longest * size * 0.6);
        const height = Math.max(size, lines.length * size * 1.25);
        const align = object.engineering?.align || "center";

        const left =
            align === "left"
                ? anchor.x
                : align === "right"
                  ? anchor.x - width
                  : anchor.x - width / 2;

        return [
            { x: left, y: anchor.y - height / 2 },
            { x: left + width, y: anchor.y + height / 2 }
        ];
    }

    return null;
}

/*
 * The points a dimension is DRAWN through, from the model's own graphics.
 *
 * Reached through the installed model rather than by an import, the way the
 * rest of the view layer reaches it, so this module stays free of a cycle with
 * the dimension model (which imports the drawing state).
 */
function dimensionBoundsPoints(object, state) {
    const model = enggDimensionModel;

    if (!model || typeof model.graphicsFor !== "function") {
        return [];
    }

    try {
        const graphics = model.graphicsFor(object, state);

        if (!graphics) return [];

        const points = [
            ...(graphics.line || []),
            ...(graphics.arc || []),
            ...(graphics.extensions || []).flat(),
            graphics.leader?.from,
            graphics.leader?.to,
            ...(graphics.arrowheads || []).map((head) => head.at),
        ].filter(Boolean);

        /*
         * THE NUMBER'S OWN BOX JOINS THEM. It stands off the dimension line, and
         * on a long label it is the outermost part of the dimension - so a box
         * measured without it would be smaller than the ink and would frame the
         * label rather than the dimension.
         */
        const frame = graphics.textFrame;
        const width = Number(frame?.width) || 0;
        const height = Number(frame?.height) || 0;

        if (frame && Number.isFinite(Number(frame.x)) && Number.isFinite(Number(frame.y))) {
            points.push(
                { x: frame.x - width / 2, y: frame.y - height / 2 },
                { x: frame.x + width / 2, y: frame.y + height / 2 }
            );
        }

        return points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
    } catch {
        return [];
    }
}

export function selectionBounds(objects, selectedIds, state = {}) {
    const ids = new Set(selectedIds);
    const points = objects.filter(object => ids.has(object.id)).flatMap(object => {
        const g = object.geometry || {};
        if (object.type === "annotate") return annotate.boundsOf(object, state);

        /*
         * THE BOX IS AROUND THE FEATURE'S INK, WHICH INCLUDES ITS DEPTH.
         *
         * A Beam, a Shaft and a Cable are drawn as bars either side of their
         * centreline, and a Truss carries its chords likewise - so a box built
         * from two endpoints is a FLAT rectangle that runs through the middle
         * of the member rather than round it. A student dragging a rectangle
         * round a beam to move it then finds the beam's own box edge lying on
         * the centreline, and grabbing the visible member does nothing.
         *
         * The half-depths are the ones the renderer draws with (the Source
         * writer states the same numbers), so the box encloses the ink.
         */
        const memberBox = memberInkBox(object, g);
        if (memberBox) return [memberBox.min, memberBox.max];

        /*
         * A SUPPORT AND ITS SYMBOL ARE DRAWN IN THEIR OWN FRAME.
         *
         * A support's stored geometry is a POINT - where its apex touches the
         * member - and its triangle, its rollers, its ground and their hatching
         * all hang off that point, so measuring the stored point gave a box of
         * no size that framed nothing. The symbol's own reach along `out` and
         * `across` (the same numbers the renderer and the Source writer draw
         * from) is what the box has to contain.
         *
         * A moment is the same shape of problem - an arc of its drawn radius
         * about its application point - and so is a particle, whose marker is a
         * world radius round its point.
         */
        const symbolBox = symbolInkBox(object, state);
        if (symbolBox) return [symbolBox.min, symbolBox.max];

        const ink = flowPathPoints(object, state);
        if (ink) return ink;

        /*
         * A HEAT TRANSFER OBJECT'S INK, from its own model.
         *
         * The fifteen heat types have no entry here, so selecting one drew a box
         * round its stored anchor - or nothing at all - while the object on the
         * sheet was a wall, a fin or a region several times that size. The points
         * come from the SAME module the hit test and the renderer use, so the box
         * encloses exactly the ink that can be clicked.
         */
        const heat = heatObjectPoints(object);
        if (heat && heat.length) return heat;

        /*
         * THE THERMODYNAMICS DIAGRAMS.
         *
         * A tank, a nozzle, a turbine casing, a cycle diagram and a process
         * plot are each drawn from their own path model and store only a frame
         * point, so they had no box at all. Each returns the corners of the ink
         * its own painter draws.
         */
        const thermo = thermodynamicsInkPoints(object);
        if (thermo && thermo.length) return thermo;
        if (object.type === "truss" && g.members?.length) {
            return g.members.flatMap(member => [member.start, member.end]).filter(Boolean);
        }
        if (object.metadata?.boundaryStress) {
            const drawing = boundaryStressDrawing(g);
            return geometry.rectangleCorners(g).concat(drawing.paths.flatMap(path => path.points), drawing.labels.map(label => label.point));
        }
        if (object.metadata?.stressElement) return geometry.rectangleCorners(g).concat(stressArrowPaths(g).flat());
        if (object.type === "pipe-duct") {
            const centreline = enggPipeDuct.trimmedCentreline(object) || g;
            if (!centreline?.start || !centreline?.end) return [];
            return enggPipeDuct
                .boundaryLines(centreline.start, centreline.end, object.engineering || {})
                .flatMap((wall) => [wall.start, wall.end]);
        }
        if (object.metadata?.thermodynamicsKind === "electric-work") return resistorPoints(g);
        if (object.metadata?.thermodynamicsKind === "mechanical-work") return fanPaths(g).flat();
        if (["circle", "arc"].includes(object.type) && g.center) {
            return [{ x: g.center.x - g.radius, y: g.center.y - g.radius },
                { x: g.center.x + g.radius, y: g.center.y + g.radius }];
        }
        /*
         * A DIMENSION'S BOUNDS ARE WHAT IT DRAWS, NOT ITS PLACEMENT POINT.
         *
         * A dimension stores one point (the dimension line's placement) and
         * generates everything else, so measuring it from its stored geometry
         * gave a ONE-POINT box - a small square at the dimension line's own
         * point, which is what an earlier selection frame was drawing over the
         * value. The drawn extent - both witness lines, the dimension line, the
         * arc or leader, and the number - is the honest box, and it is the one
         * the Fit, the print and the selection frame all want.
         */
        if (object.type === "dimension") {
            return dimensionBoundsPoints(object, state);
        }
        if (object.metadata?.thermodynamicsKind === "process-path") return processPathPoints(g);
        if (DYNAMICS_OWN_TYPES.has(object.type)) {
            return [g.start, g.end, g.center, g.position].filter(Boolean)
                .concat(
                    g.center && Number.isFinite(Number(g.radius))
                        ? [
                              { x: g.center.x - Number(g.radius), y: g.center.y - Number(g.radius) },
                              { x: g.center.x + Number(g.radius), y: g.center.y + Number(g.radius) }
                          ]
                        : []
                );
        }
        return [...geometry.definingPoints(g, object.type), ...(object.placement ? [object.placement] : [])];
    }).filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (state) {
        for (const object of objects.filter(object => ids.has(object.id))) {
            for (const annotation of annotations.derivedAnnotations(object, state)) {
                const box = annotations.annotationTextBounds(annotation, state);
                if (box) points.push({ x: box.minX, y: box.minY }, { x: box.maxX, y: box.maxY });
            }
        }
    }
    if (!points.length) return null;
    return {
        minX: Math.min(...points.map(point => point.x)), maxX: Math.max(...points.map(point => point.x)),
        minY: Math.min(...points.map(point => point.y)), maxY: Math.max(...points.map(point => point.y))
    };
}

/*
 * THE BOX A SYMBOL DRAWN FROM A POINT OCCUPIES.
 *
 * A support's ink hangs off the point its apex touches, a moment's is an arc
 * about its application point, and a particle's is a marker round its centre -
 * so the stored geometry alone measures none of them. Each returns the corners
 * of a box just big enough to hold its ink, from the SAME numbers the renderer
 * and the Source writer draw with. Null for anything else, so the caller falls
 * through to its own measurement.
 */
/*
 * THE BOX ROUND A MEMBER DRAWN AS A BAR: its two ends, widened by the depth it
 * is drawn at either side of its centreline.
 *
 * The half-depth is the shared one the canvas and the Source writer both read
 * (`BEAM_HALF_DEPTH` unless the member stores its own), so the box round a
 * beam is the box round the bar a student can see - not a line through it.
 * Nothing else is measured here; every other feature falls through to its own
 * ink.
 */
function memberInkBox(object, g) {
    if (!["beam", "shaft", "cable", "truss"].includes(object?.type)) {
        return null;
    }

    const start = g?.start;
    const end = g?.end;

    if (
        !start ||
        !end ||
        !Number.isFinite(start.x) ||
        !Number.isFinite(start.y) ||
        !Number.isFinite(end.x) ||
        !Number.isFinite(end.y)
    ) {
        return null;
    }

    /* A TRUSS'S MEMBERS ARE ITS INK, AND THE SPAN IS ONLY THE FALLBACK. */
    const segments =
        object.type === "truss" && Array.isArray(g.members) && g.members.length
            ? g.members.filter((member) => member?.start && member?.end)
            : [{ start, end }];

    if (!segments.length) {
        return null;
    }

    const stored = Number(g.depth);
    const half =
        object.type === "beam"
            ? Number.isFinite(stored) && stored > 0
                ? stored / 2
                : BEAM_HALF_DEPTH
            : object.type === "shaft"
              ? Number.isFinite(Number(g.diameter)) && Number(g.diameter) > 0
                  ? Number(g.diameter) / 2
                  : 4
              : object.type === "cable"
                ? 1.5
                : 1;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    segments.forEach(({ start: from, end: to }) => {
        [from, to].forEach((point) => {
            minX = Math.min(minX, point.x - half);
            minY = Math.min(minY, point.y - half);
            maxX = Math.max(maxX, point.x + half);
            maxY = Math.max(maxY, point.y + half);
        });
    });

    return {
        min: { x: minX, y: minY },
        max: { x: maxX, y: maxY }
    };
}

/*
 * THE RADIUS A MOMENT'S ARC IS DRAWN AT, read through the arc's own model so
 * the box round it is the box round the curve the canvas paints.
 */
function drawnArcRadiusFor(arcRadius) {
    const model = enggDrawingRotationalArrow;

    if (model && typeof model.drawnArcRadius === "function") {
        return model.drawnArcRadius(arcRadius);
    }

    const stored = Number(arcRadius);

    return Number.isFinite(stored) && stored > 0 ? stored : 16;
}

/*
 * THE INK A THERMODYNAMICS DIAGRAM DRAWS.
 *
 * Each of these is drawn from its own path model - the tank's outline, a
 * turbine casing, a nozzle, a cycle diagram, a piston and its stoppers, a
 * process plot's frame and curves - and stores only a frame anchor. Measuring
 * that anchor gave a box of no size, so selecting one of these objects drew no
 * frame round it. The points below are the same ones the hit test uses, so the
 * box encloses exactly what can be clicked.
 */
function thermodynamicsInkPoints(object) {
    const geometry = object?.geometry || {};
    const kind = object?.metadata?.thermodynamicsKind;

    if (kind === "tank") {
        return tankPaths(geometry).flat();
    }

    if (kind === "nozzle-diffuser") {
        return nozzleDiffuserPaths(geometry).flat();
    }

    if (kind === "rankine-cycle") {
        const diagram = rankineCycleDiagram(geometry, object.metadata?.problemData);

        return [
            ...diagram.paths.flatMap((path) => path.points),
            ...diagram.labels.map((label) => label.point)
        ];
    }

    if (kind === "turbine-compressor") {
        return turbineCompressorPoints(geometry);
    }

    if (isPistonCylinder(object)) {
        const level = pistonFraction(geometry);
        const local = (x, y) => cylinderPoint(geometry, x, y);
        const points = [
            local(0, 0),
            local(0, 1),
            local(1, 0),
            local(1, 1),
            local(0, level),
            local(1, level)
        ];

        stopperPaths(geometry).forEach((path) =>
            path.forEach(([x, y]) => points.push(local(x, y)))
        );

        return points;
    }

    if (isProcessDiagram(object)) {
        return processDiagramPaths(geometry, object).flat();
    }

    return null;
}

function symbolInkBox(object, state) {
    const g = object?.geometry || {};

    if (isSupportType(object.type)) {
        const anchor = g.position;

        if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) {
            return null;
        }

        const size = drawnSupportSize(g.supportSize);

        /*
         * WHERE THE INK ACTUALLY HANGS, from the one frame the painter, the
         * size grip and the hit test all read - so a free (unconnected)
         * support is framed around the symbol that is drawn, and an attached
         * one around the symbol on its member's face.
         */
        const supportFrame = enggBodyFrames.supportFrameFor(object, state?.objects);

        const origin = supportFrame?.contact || anchor;

        /*
         * THE AXES OF THE SYMBOL. `out` is away from the member and `across`
         * runs along the base; the base's own direction on paper is the same
         * vector the painter uses (vertical component negated, because world y
         * grows up and screen y down).
         */
        let out;
        let across;

        if (supportFrame) {
            out = supportFrame.out;
            across = { x: out.y, y: -out.x };
        } else {
            const radians = Number(g.orientation) === 0 || !Number.isFinite(Number(g.orientation))
                ? Math.PI / 2
                : (Number(g.orientation) * Math.PI) / 180;

            out = { x: Math.cos(radians), y: Math.sin(radians) };
            across = { x: out.y, y: -out.x };
        }

        /*
         * THE BOX IS THE SYMBOL'S OWN INK, MEASURED FROM THE SHAPES.
         *
         * The triangle's base is only half the drawing: a roller's wheels, a
         * pin's ground line and its hatching, a fixed support's wall and a
         * smooth support's palm and wall all reach further, in both `u` and
         * `v`. Measuring the box from the triangle's proportions alone left the
         * ground and the hatching OUTSIDE the square - the box did not cover the
         * object it framed. So every shape the painter draws is walked, and the
         * box is drawn round all of it.
         */
        const symbol = supportSymbol(object.type, size);

        const corners = [];

        const push = (u, v) => {
            corners.push({
                x: origin.x + out.x * u + across.x * v,
                y: origin.y + out.y * u + across.y * v
            });
        };

        symbol.lines.forEach((line) => {
            push(line.from.u, line.from.v);
            push(line.to.u, line.to.v);
        });

        symbol.polygons.forEach((polygon) =>
            polygon.points.forEach((corner) => push(corner.u, corner.v))
        );

        symbol.circles.forEach((circle) => {
            const centre = { u: circle.centre.u, v: circle.centre.v };

            push(centre.u - circle.radius, centre.v - circle.radius);
            push(centre.u + circle.radius, centre.v + circle.radius);
        });

        if (!corners.length) {
            return null;
        }

        return {
            min: {
                x: Math.min(...corners.map((point) => point.x)),
                y: Math.min(...corners.map((point) => point.y))
            },
            max: {
                x: Math.max(...corners.map((point) => point.x)),
                y: Math.max(...corners.map((point) => point.y))
            }
        };
    }

    if (object?.type === "moment") {
        const centre = g.position || g.start;

        if (!centre || !Number.isFinite(centre.x) || !Number.isFinite(centre.y)) {
            return null;
        }

        const radius = drawnArcRadiusFor(g.arcRadius);

        return {
            min: { x: centre.x - radius, y: centre.y - radius },
            max: { x: centre.x + radius, y: centre.y + radius }
        };
    }

    if (object?.type === "particle") {
        const centre = g.position;

        if (!centre || !Number.isFinite(centre.x) || !Number.isFinite(centre.y)) {
            return null;
        }

        const radius =
            Number.isFinite(Number(g.markerRadius)) && Number(g.markerRadius) > 0
                ? Number(g.markerRadius)
                : 5;

        return {
            min: { x: centre.x - radius, y: centre.y - radius },
            max: { x: centre.x + radius, y: centre.y + radius }
        };
    }

    if (object?.type === "point" || object?.type === "math-point") {
        const centre = g.position || g.point || g;

        if (!centre || !Number.isFinite(centre.x) || !Number.isFinite(centre.y)) {
            return null;
        }

        const radius = POINT_MARKER_SIZES[object.style?.markerSize] || POINT_MARKER_SIZES.medium;

        return {
            min: { x: centre.x - radius, y: centre.y - radius },
            max: { x: centre.x + radius, y: centre.y + radius }
        };
    }

    return null;
}

export function selectionCorners(box) {
    return [{ x: box.minX, y: box.maxY }, { x: box.maxX, y: box.maxY },
        { x: box.maxX, y: box.minY }, { x: box.minX, y: box.minY }];
}

export function selectionMembers(objects, selectedIds) {
    const ids = new Set(selectedIds);
    let count;
    do {
        count = ids.size;
        for (const object of objects) if (ids.has(object.parentId)) ids.add(object.id);
    } while (ids.size !== count);
    return objects.filter(object => ids.has(object.id));
}

/*
 * ========================================================
 * HOW MUCH INK A FEATURE HAS - THE SMALLEST THING UNDER THE POINT
 * ========================================================
 *
 * Several features can be under one press: a support hangs off a beam, a
 * moment sits on a member, a label overlaps the arrow it names. Hit testing
 * already decides WHICH ink a click landed on, but once something is
 * SELECTED the move target is the whole selection box - so a press anywhere
 * inside that box moves the selection, and the check below asks only "is some
 * smaller feature under this point?" to prefer the precise pick.
 *
 * The measure is the feature's own drawn span, not a box: a beam is long, a
 * support is a couple of units out from its face, a moment is an arc, a
 * particle is a dot. Anything the table does not name is large, so an
 * unfamiliar feature never steals a press from the one the student selected.
 */
export function inkExtentOf(object) {
    const g = object?.geometry || {};
    const span = (a, b) =>
        a && b && Number.isFinite(a.x) && Number.isFinite(b.x)
            ? Math.hypot(b.x - a.x, b.y - a.y)
            : 0;

    switch (object?.type) {
        case "particle":
        case "point":
        case "math-point":
        case "annotation":
            return 0;

        case "math-equation":
        case "temperature-marker":
        case "heat-source-sink":
        case "thermal-circuit-node":
        case "thermal-circuit-element":
            return 1;

        case "pin-support":
        case "roller-support":
        case "fixed-support":
        case "smooth-support":
        case "moment":
        case "flow-arrow":
            return 1;

        case "circle":
            return Math.abs(Number(g.radius) || 0) * 2;

        case "math-vector":
        case "math-tangent":
        case "section-plane":
        case "thermal-arrow":
        case "thermal-boundary":
        case "thermal-contact":
        case "wall-slab":
        case "isotherm":
        case "load":
        case "varying-load":
        case "line":
        case "force":
        case "pin-connection":
        case "fixed-connection":
        case "slider-connection":
        case "connection":
        case "elbow":
        case "pipe-duct":
        case "cable":
        case "shaft":
        case "beam":
            return span(g.start, g.end);

        default:
            return Infinity;
    }
}

/*
 * ========================================================
 * WHICH FEATURE'S BOX OWNS A PRESS
 * ========================================================
 *
 * Every feature carries a selection box, so the WHOLE box is a place the
 * feature can be grabbed from — press anywhere on a selected beam and it
 * moves, press inside a shared symbol's frame and it moves. The boxes of
 * neighbouring features OVERLAP, though: a support's box stands off a beam's
 * face and so does a moment's, a graph's frame runs across a run of pipe. A
 * press in the overlap must belong to the SMALLEST feature whose box holds
 * it, so a symbol in the middle of a member is movable without first
 * selecting the member - and a press outside every box still starts the
 * rectangle selection below it.
 *
 * Returns null when the press is outside every selected box.
 *
 * `state` IS PASSED THROUGH TO THE BOUNDS.
 *
 * It used to be omitted, so this measured each feature WITHOUT the drawing - and
 * a support's ink is placed from its member, which only the state knows. The box
 * tested here was therefore a DIFFERENT box from the one on screen (a free
 * support's frame rather than the attached one), and a press plainly inside the
 * drawn square found no owner at all. The state is what makes "the box" one
 * answer for the renderer, the hit test and this.
 */
export function selectionBoxOwner(objects, selectedIds, point, state) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        return null;
    }

    const ids = new Set(selectedIds || []);
    let best = null;

    for (const object of objects || []) {
        if (!ids.has(object?.id) || object.locked === true) {
            continue;
        }

        const box = selectionBounds([object], [object.id], state);

        if (!box) {
            continue;
        }

        const inside =
            point.x >= box.minX &&
            point.x <= box.maxX &&
            point.y >= box.minY &&
            point.y <= box.maxY;

        if (!inside) {
            continue;
        }

        const area = Math.max(0, box.maxX - box.minX) * Math.max(0, box.maxY - box.minY);

        if (!best || area < best.area) {
            best = { object, box, area };
        }
    }

    return best;
}

const lengthKeys = new Set(["width", "height", "radius", "length", "depth", "xPositiveLength", "xNegativeLength", "yPositiveLength", "yNegativeLength"]);
const relativeOffsetKeys = new Set(["magnitudeOffset", "pointOffsets", "supportValueOffsets"]);

// Apply one uniform transform to the original snapshot on every frame.
// Fractions (piston and stopper positions), angles and engineering values stay intact.
export function transformSelectionObject(original, anchor, scale = 1, dx = 0, dy = 0) {
    const object = structuredClone(original);
    const transform = (value, relative = false) => {
        if (!value || typeof value !== "object") return;
        if (Number.isFinite(value.x) && Number.isFinite(value.y)) {
            value.x = relative ? value.x * scale : anchor.x + (value.x - anchor.x) * scale + dx;
            value.y = relative ? value.y * scale : anchor.y + (value.y - anchor.y) * scale + dy;
        }
        for (const [key, child] of Object.entries(value)) {
            if (["magnitudeOffset", "pointOffsets", "supportValueOffsets"].includes(key) && child) {
                // Label offsets are vectors relative to their moving anchors.
                const scaleOffset = offset => {
                    if (!offset || typeof offset !== "object") return;
                    for (const [axis, component] of Object.entries(offset)) {
                        if ((axis === "x" || axis === "y") && Number.isFinite(component)) offset[axis] *= scale;
                        else if (component && typeof component === "object") scaleOffset(component);
                    }
                };
                scaleOffset(child);
            }
            else if (lengthKeys.has(key) && Number.isFinite(child)) value[key] = child * scale;
            else if (child && typeof child === "object") transform(child, relative || relativeOffsetKeys.has(key));
        }
    };
    transform(object.geometry);
    transform(object.placement);
    return object;
}
