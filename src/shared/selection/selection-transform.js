import annotate from "../../features/workspace/model/annotations/annotate-model.js";
import enggDrawingState from "../model/drawing-state.js";
import { analysisFrameExtents } from "../../features/workspace/model/analysis/analysis-frame.js";
import { textHeightEstimate, textWidthEstimate } from "../typography/canvas-typography.js";

/*
 * ========================================================
 * A LABEL OF CANVAS TEXT, AS INK
 * ========================================================
 *
 * `textBlockInk` centres a SQUARE the size of the type on its anchor, which is
 * right for a glyph or a marker and too coarse for a line of words: it ignores
 * how many characters the words have and which way they are anchored, so the
 * box round a math point's label depended on nothing but its font size.
 *
 * This measures the WORDS - their width from the shared character-width
 * estimate and their height from the type itself, both in the drawing unit the
 * glyphs occupy - and places the box by the anchor the painter uses (`start`
 * for a label beside a point, `middle` for a block centred on it).
 */
function textRunInk(at, text, sizePx, anchor = "start") {
    if (!pointIs(at)) {
        return [];
    }

    const content = String(text ?? "");

    if (!content.trim()) {
        return [];
    }

    const width = textWidthEstimate(content, sizePx);
    const height = textHeightEstimate(content, sizePx);

    const left = anchor === "middle" ? at.x - width / 2 : anchor === "end" ? at.x - width : at.x;

    const top = at.y - height / 2;

    return [
        { x: left, y: top },
        { x: left + width, y: top },
        { x: left + width, y: top + height },
        { x: left, y: top + height }
    ];
}

/*
 * The size a math point's label is PAINTED at (`drawMathPoint`), so the ink box
 * is the box round the drawn words rather than round an assumed size.
 */
const POINT_LABEL_FONT_PX = 12;

/* A math point's own drawn label, as ink - a short identifier at the drawn size. */
function pointLabelInk(at, sizePx, anchor = "start", label = "P") {
    /*
     * THE WORDS THE POINT ACTUALLY DRAWS. `drawMathPoint` paints the point's own
     * label - its name, its coordinates, a custom sentence - beginning at the
     * offset. Measuring a sample string under-covered a name longer than one
     * character and over-covered a point with no label, so the label itself is
     * measured where the caller can supply it.
     */
    return textRunInk(at, label, sizePx, anchor);
}

/*
 * A BLOCK OF TYPE, AS INK.
 *
 * An equation, an axis name, a tick number - text is several pixels TALL, and
 * the character-width estimate is not centred on its path (a <text> paints
 * above and to the right of its anchor at `y`), so measuring the path alone
 * left the lower half of every glyph outside the frame and unreachable by a
 * click. Padding the anchor by the size makes the frame cover what is drawn.
 *
 *   BLOCK  a text box centred on its anchor (`mathEquationBounds` does that) or
 *          on its baseline (a label, a free note). Required, because the text
 *          is drawn: a bounds that missed it would leave the words unpickable.
 *
 *   PATCH  the two corners of a box that encloses the glyphs, which is what the
 *          box measurement contains without growing by a line's height. A
 *          `math-point`'s optional label is drawn BESIDE a mark whose size is
 *          the real definition - the dot must not pull the box over a line.
 */
function textBlockInk(at, sizePx, mode = "block") {
    if (!pointIs(at)) {
        return [];
    }

    const scale =
        (enggDrawingState.BASE_PIXELS_PER_UNIT || 1) *
        (Number(selectionCamera?.()?.zoom) || 1);

    const half = Math.max(0, sizePx) / Math.max(scale, 1e-6) / 2;

    if (mode === "patch") {
        return [
            { x: at.x - half, y: at.y - half },
            { x: at.x + half, y: at.y + half }
        ];
    }

    return [
        { x: at.x - half, y: at.y - half },
        { x: at.x + half, y: at.y - half },
        { x: at.x + half, y: at.y + half },
        { x: at.x - half, y: at.y + half },
        { x: at.x - half, y: at.y - half }
    ];
}

/* Whether a stored point is a real coordinate, for the ink builders below. */
function pointIs(at) {
    return Boolean(
        at &&
            Number.isFinite(at.x) &&
            Number.isFinite(at.y)
    );
}

/*
 * THE BOX A TEXT-PLACED MARK DRAWES, around a placement point.
 *
 * An annotation (a note, a leader's tag, a symbol's glyph) draws its words at a
 * point, and the words are several lines high. Its own model measures the box,
 * but the annotation model sits UNDER this one (it imports nothing from it), so
 * the measurement cannot be taken from it here - the size is read from the same
 * style the canvas paints with, and the box is what a normal text estimate
 * would give.
 */
function textPlacedInk(at, style, defaultPx = 12) {
    if (!pointIs(at)) {
        return [];
    }

    return textBlockInk(at, Number(style?.fontSize) || defaultPx);
}

void textPlacedInk;

/*
 * A POINT'S MARK, AS INK: a disc about its anchor, from its own stored size.
 */
function pointMarkerInk(at, radius) {
    if (!pointIs(at)) {
        return [];
    }

    const reach = Math.max(0, Number(radius) || 0);

    return [
        { x: at.x - reach, y: at.y - reach },
        { x: at.x + reach, y: at.y + reach }
    ];
}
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
import enggLoadProfile from "../../features/workspace/model/analysis/load-profile.js";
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
    const points = inkPoints(
        objects
            .filter(object => ids.has(object.id))
            .flatMap(object => inkOf(object, state))
    );

    /*
     * THE MAGNITUDE LABELS A FEATURE CARRIES JOIN ITS FRAME.
     *
     * A derived label is drawn, not stored, so it is not an object and its ink
     * is not in `inkOf` - but it IS drawn beside the feature, and a frame that
     * stopped short of it would leave the label outside the box the student is
     * dragging the feature by. Its own text bounds are used, from the same model
     * the hit test reads, so the frame and the label's pick area agree.
     */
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

    /*
     * A LOAD IS NOT A SYMBOL - `inkOf` measures its body line and every drawn
     * arrow itself, because a load's ink is a set of separate shafts rather
     * than one box. This function therefore answers nothing for it, so the
     * caller's own branch is the only description of a load's ink.
     */

    if (isSupportType(object.type)) {
        /*
         * THE BOX IS THE SYMBOL'S OWN INK, MEASURED FROM THE SHAPES.
         *
         * The triangle's base is only half the drawing: a roller's wheels, a
         * pin's ground line and its hatching, a fixed support's wall and a
         * smooth support's palm and wall all reach further, in both `u` and
         * `v`. Measuring the box from the triangle's proportions alone left the
         * ground and the hatching OUTSIDE the square - the box did not cover the
         * object it framed.
         *
         * `supportInkPoints` walks every shape the painter draws, in the SAME
         * frame the painter, the size grip and the hit test all read, and
         * answers them in WORLD coordinates - so the box is drawn round the
         * symbol that is actually on the sheet: an attached one on its member's
         * face (or a fixed one on the member's end cap) and a free one wherever
         * it was placed. It must NOT build its own axes: an `across` reversed
         * here mirrored the box about the symbol's axis, so the square appeared
         * beside the support rather than over it.
         */
        const ink = enggBodyFrames.supportInkPoints(object, state?.objects);

        if (!ink || !ink.length) {
            return null;
        }

        /*
         * THE STROKE IS PART OF THE INK. A pen is drawn either side of its
         * path, so the square is handed the width of the line it encloses - a
         * margin, never a relocation.
         */
        const margin = supportStrokeMargin(object);

        return {
            min: {
                x: Math.min(...ink.map((point) => point.x)) - margin,
                y: Math.min(...ink.map((point) => point.y)) - margin
            },
            max: {
                x: Math.max(...ink.map((point) => point.x)) + margin,
                y: Math.max(...ink.map((point) => point.y)) + margin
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

    /*
     * AN EQUATION IS A BLOCK OF TYPE, AND ITS BOX IS THAT BLOCK.
     *
     * An equation stores one point - its anchor - so measuring the stored
     * geometry gave a box of NO SIZE (or, for a `math-point`, a marker dot),
     * and the selection frame appeared as a pinprick beside words several
     * characters wide. The model's own bounds (`mathEquationBounds`) measure the
     * text from the SAME size, alignment and turn the canvas paints it with, at
     * the current camera, so the frame is exactly the block of glyphs at every
     * zoom - and it moves with the equation because the anchor is the equation's
     * own stored position.
     *
     * A `math-point` keeps the point marker it draws; only the equation needs a
     * text block.
     */
    if (object?.type === "math-equation") {
        const box = enggMathModel.mathEquationBounds(
            object,
            { camera: state?.camera || {} }
        );

        if (
            box &&
            Number.isFinite(box.minX) &&
            Number.isFinite(box.maxX) &&
            Number.isFinite(box.minY) &&
            Number.isFinite(box.maxY)
        ) {
            return { min: { x: box.minX, y: box.minY }, max: { x: box.maxX, y: box.maxY } };
        }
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

/*
 * THE POINTS A DISTRIBUTED LOAD DRAWS: every arrow's base and its tip.
 *
 * Read from the load's own model - `arrowSamples` is the sample list the
 * renderer walks, and `loadArrowReach` is the height each arrow is drawn at -
 * so the box is the box round the arrows on the sheet, in drawing units. The
 * envelope joins the tips and the bases, so their extremes are the field's
 * extremes; nothing is added that is not drawn.
 *
 * A load whose model is not loaded yet, or which has no arrows to draw,
 * answers null and the caller falls back to its own measurement of the span.
 */
function loadInkPoints(geometry) {
    if (
        !geometry ||
        !enggLoadProfile ||
        typeof enggLoadProfile.arrowSamples !== "function"
    ) {
        return null;
    }

    const samples = enggLoadProfile.arrowSamples(geometry);

    if (!Array.isArray(samples) || !samples.length) {
        return null;
    }

    const away =
        enggLoadProfile.loadBodyNormal(geometry) ||
        enggLoadProfile.unitVector(enggLoadProfile.loadDirection(geometry));

    /*
     * ONE RUN PER ARROW - base to tip, so a click on a shaft is a click on the
     * load, and the gap between two arrows is NOT ink. Returns the arrows;
     * the envelope and the body line are assembled by the caller.
     */
    return samples
        .map((sample) => {
            const reach = enggLoadProfile.loadArrowReach(geometry, sample.magnitude);

            return [
                { x: sample.base.x, y: sample.base.y },
                {
                    x: sample.base.x + away.x * reach,
                    y: sample.base.y + away.y * reach
                }
            ];
        })
        .filter((arrow) => arrow.every((point) => Number.isFinite(point?.x) && Number.isFinite(point?.y)));
}

/*
 * How far a support's STROKE reaches beyond the geometry `supportInkPoints`
 * measures, in world units - half a pen on every side, so a selection box (and
 * a rectangle test) covers the drawn square rather than the paths inside it.
 *
 * The pen is the drawing's own `lineWidth` (0.5 by default), which is what the
 * painter converts with `scaledStrokeWidth`, plus a hair for the round/butt
 * cap and for the hatch pen's lean. It is a margin, never a relocation: the
 * box is still the ink's rectangle, only handed the width of its line.
 */
function supportStrokeMargin(object) {
    const pen = Number(object?.style?.lineWidth);

    return (Number.isFinite(pen) && pen > 0 ? pen : 0.5) * 0.75;
}

export function selectionCorners(box) {
    return [{ x: box.minX, y: box.maxY }, { x: box.maxX, y: box.maxY },
        { x: box.maxX, y: box.minY }, { x: box.minX, y: box.minY }];
}

/*
 * ========================================================
 * THE INK A FEATURE IS DRAWN THROUGH, IN ORDER
 * ========================================================
 *
 * A hit test and a box selection ask the same question two ways - is the
 * pointer ON the ink, and does the rectangle CROSS it - and both have to be
 * asked against the SAME points, or a feature can be clickable where it cannot
 * be swept up and swept up where it cannot be clicked.
 *
 * So the points come from here, and the selection box is measured from them:
 * the box IS this list's extremes. Anything that is drawn - a spine, a snake's
 * tail, an arrowhead's stroke, a dimension's witness line - is in the list, and
 * `breakInk` starts a new run where the drawing lifts the pen (an outline's
 * corner, a curve's jump), so a box is not credited with crossing a gap.
 *
 * THE ORDER MATTERS, and it is the order the marker is drawn in. Consecutive
 * points are joined when the ink is tested, so two points that are NOT joined
 * (an outline's last corner back to its first, a snake's tail across to its
 * next bend) must be separated by a break, or a rectangle in the middle of the
 * empty box would claim the feature.
 */
export const INK_BREAK = Object.freeze({ inkBreak: true });

/* Begins a new run of ink - a place the drawing lifts the pen. */
export function breakInk() {
    return INK_BREAK;
}

/* A point list sorted into its runs of consecutive ink. */
export function inkRuns(points) {
    const runs = [];
    let current = [];

    (Array.isArray(points) ? points : []).forEach((entry) => {
        if (entry === INK_BREAK || entry?.inkBreak === true) {
            if (current.length) {
                runs.push(current);
            }

            current = [];
            return;
        }

        if (
            entry &&
            Number.isFinite(entry.x) &&
            Number.isFinite(entry.y)
        ) {
            current.push({ x: entry.x, y: entry.y });
        }
    });

    if (current.length) {
        runs.push(current);
    }

    return runs;
}

/* Every ink point, breaks removed, for measuring a box. */
export function inkPoints(points) {
    return inkRuns(points).flat();
}

/*
 * A CLOSED OUTLINE, as ordered ink.
 *
 * The corner list a shape draws is its ink, in order, closed - so the closing
 * edge is a real edge and the middle of the outline is a real part of the
 * shape. Kept as one function so a click, a box and the selection frame all
 * close the same way.
 */
export function closedOutline(corners) {
    const valid = (Array.isArray(corners) ? corners : []).filter(
        (entry) => entry && Number.isFinite(entry.x) && Number.isFinite(entry.y)
    );

    return valid.length >= 2 ? [...valid, { ...valid[0] }] : valid;
}

/*
 * EVERY POINT A FEATURE IS DRAWN THROUGH - the ONE source of its ink.
 *
 * `selectionBounds` measures this list; `inkOf` hands it to the hit test and
 * the box selection. It used to be a private branch inside one function with
 * five public copies of the same dispatch beside it (hit testing, box
 * selection, fit, print and the frame), each free to describe a feature
 * differently - and the ones that did were a click that missed the ink its own
 * box was drawn round. Now there is one answer.
 *
 * `points` may contain `inkBreak` entries, which start a new run.
 */
export function inkOf(object, state = {}) {
    if (!object) {
        return [];
    }

    const g = object.geometry || {};

    if (object.type === "annotate") {
        const model = annotate;

        if (!model || typeof model.boundsOf !== "function") {
            return [];
        }

        /*
         * THE MARKS' OWN POINTS, PLUS THE WORDS THEY DRAW.
         *
         * `boundsOf` is the outline a mark occupies - a leader's ends, a note's
         * corner, a table's frame - but the tag of a label, the note's prose and
         * a symbol's glyph are TEXT, drawn beside their anchor and several
         * drawing units tall. The text's own box is added from the annotation
         * model (`textBoundsOf`), which measures it in the SAME units the canvas
         * paints it in and at the SAME anchor - the note's indent, the label's
         * own placement - so the frame is exactly the block of glyphs, at every
         * zoom, for every kind and every alignment.
         */
        const drawn = model
            .boundsOf(object, state)
            .filter((point) => pointIs(point));

        /*
         * `boundsOf` ALREADY INCLUDES `textBoundsOf` when the model provides
         * it, so the words are only added here when they are not - keeping the
         * one measurement in one place and never counting it twice.
         */
        const words =
            typeof model.textBoundsOf === "function"
                ? []
                : textBlockInk(
                      object.geometry?.position ||
                          object.geometry?.end ||
                          object.geometry?.start ||
                          null,
                      Number(object.style?.fontSize) || 14
                  );

        return words.length ? [...drawn, breakInk(), ...words] : drawn;
    }

    const memberBox = memberInkBox(object, g);

    if (memberBox) {
        /*
         * A MEMBER'S BAR, AS A RECTANGLE.
         *
         * A beam's ink is a bar of some depth, so its box is a closed outline:
         * a click anywhere on the bar hits it, a drag over any edge of it takes
         * it, and its interior is the member itself - which is real, because
         * the bar is filled with the member.
         */
        return closedOutline([
            { x: memberBox.min.x, y: memberBox.min.y },
            { x: memberBox.max.x, y: memberBox.min.y },
            { x: memberBox.max.x, y: memberBox.max.y },
            { x: memberBox.min.x, y: memberBox.max.y }
        ]);
    }

    const symbolBox = symbolInkBox(object, state);

    /*
     * A SYMBOL'S BOX, NOT ITS SHAPE. These are small marks with no path of
     * their own - a moment's arc, a particle's dot, a lumped symbol's bounding
     * box - and the box is the most honest description of their ink there is.
     * The two corners are returned as a run, so they join into the box's
     * diagonal rather than being two separate dots.
     */
    if (symbolBox) {
        /*
         * A LUMPED SYMBOL'S BOX, AS A RECTANGLE.
         *
         * A moment's arc, a particle's dot and a support's symbol are drawn
         * INSIDE a box about their anchor, and the box's four corners are what
         * that ink occupies - not its diagonal. A rectangle meets a selection
         * rectangle whenever any part of it does, so a drag over one edge of a
         * moment's frame takes it, while the box's empty middle does not claim
         * ink that is not there.
         */
        const { min, max } = symbolBox;

        return closedOutline([
            { x: min.x, y: min.y },
            { x: max.x, y: min.y },
            { x: max.x, y: max.y },
            { x: min.x, y: max.y }
        ]);
    }

    /*
     * AN EQUATION IS A BLOCK OF TYPE.
     *
     * Its ink is the words it draws, measured by its own model from the size,
     * alignment and turn the canvas paints it with - so the run is the glyph
     * block's outline (closed, because the block is what a click inside it
     * means) and the run's centre is where the text's own line height is, which
     * is what the anchor's text box covers.
     */
    if (object?.type === "math-equation") {
        /*
         * THE WORDS THEMSELVES ARE THE INK, and the model's own bounds are
         * exactly that block - measured in the drawing units the painter sets
         * the type to (`mathEquationBounds`). The block's outline is closed,
         * because the block is what a click inside it means.
         */
        const bounds = enggMathModel.mathEquationBounds(object, state);

        if (
            bounds &&
            Number.isFinite(bounds.minX) &&
            Number.isFinite(bounds.maxX) &&
            Number.isFinite(bounds.minY) &&
            Number.isFinite(bounds.maxY)
        ) {
            return closedOutline([
                { x: bounds.minX, y: bounds.minY },
                { x: bounds.maxX, y: bounds.minY },
                { x: bounds.maxX, y: bounds.maxY },
                { x: bounds.minX, y: bounds.maxY }
            ]);
        }
    }

    const flowPaths = flowPathPoints(object, state);

    if (flowPaths) {
        return flowPaths;
    }

    /*
     * A LOAD'S INK IS ITS BODY LINE AND EVERY ARROW ON IT - not an envelope
     * round the field. The arrows are what the student sees, and a click on any
     * drawn arrow, or on the loaded span itself, selects the one load. The body
     * line is a RUN of its own: a strip along the span is where the load acts,
     * and the envelope joining the arrow tips is a separate mark that no single
     * run spans.
     */
    if (object?.type === "load" || object?.type === "varying-load") {
        const ink = loadInkPoints(object.geometry || {});

        if (ink && ink.length) {
            const body =
                object.geometry?.start && object.geometry?.end
                    ? [object.geometry.start, object.geometry.end]
                    : [];

            return [
                ...body,
                ...ink.flatMap((arrow) => [breakInk(), ...arrow])
            ];
        }
    }

    const heat = heatObjectPoints(object);

    if (heat && heat.length) {
        return closedRunsForHeat(object, heat);
    }

    const thermo = thermodynamicsInkPoints(object);

    if (thermo && thermo.length) {
        return thermo;
    }

    if (object.type === "truss" && g.members?.length) {
        return g.members
            .filter((member) => member?.start && member?.end)
            .flatMap((member) => [breakInk(), member.start, member.end]);
    }

    if (object.metadata?.boundaryStress) {
        const drawing = boundaryStressDrawing(g);

        return [
            ...closedOutline(geometry.rectangleCorners(g)),
            ...drawing.paths.flatMap((path) => [breakInk(), ...path.points]),
            ...drawing.labels.map((label) => label.point)
        ];
    }

    if (object.metadata?.stressElement) {
        return [
            ...closedOutline(geometry.rectangleCorners(g)),
            ...stressArrowPaths(g).flatMap((path) => [breakInk(), ...path])
        ];
    }

    if (object.type === "pipe-duct") {
        const centreline = enggPipeDuct.trimmedCentreline(object) || g;

        if (!centreline?.start || !centreline?.end) {
            return [];
        }

        return [
            centreline.start,
            centreline.end,
            ...enggPipeDuct
                .boundaryLines(centreline.start, centreline.end, object.engineering || {})
                .flatMap((wall) => [breakInk(), wall.start, wall.end])
        ];
    }

    if (object.metadata?.thermodynamicsKind === "electric-work") {
        return resistorPoints(g);
    }

    if (object.metadata?.thermodynamicsKind === "mechanical-work") {
        return fanPaths(g).flatMap((path) => [breakInk(), ...path]);
    }

    if (["circle", "arc"].includes(object.type) && g.center) {
        return [
            { x: g.center.x - g.radius, y: g.center.y - g.radius },
            { x: g.center.x + g.radius, y: g.center.y + g.radius }
        ];
    }

    if (object.type === "dimension") {
        return dimensionBoundsPoints(object, state);
    }

    if (object.metadata?.thermodynamicsKind === "process-path") {
        return processPathPoints(g);
    }

    if (object.type === "math-point") {
        /*
         * A POINT'S MARK IS A SCREEN-SIZED DOT, so its box is a small square
         * about the anchor. Measured from the anchor alone it had NO SIZE at
         * all, which is a frame the student cannot see and a click that has to
         * be pixel-exact; the marker's own radius is what it really occupies.
         *
         * ITS LABEL is drawn beside it at a canvas size, so the ink runs on
         * to cover that too - a label hanging outside the frame whose own
         * feature is selected is the "box does not cover the object" report.
         */
        const at = g.position;

        if (!pointIs(at)) {
            return [];
        }

        const radius =
            Number.isFinite(Number(object.style?.pointSize)) && Number(object.style.pointSize) > 0
                ? Number(object.style.pointSize)
                : 4;

        const mark = pointMarkerInk(at, radius);

        /* ITS LABEL is drawn beside it at `12` canvas px, so the ink runs on to
         * cover exactly that box - `pointLabelInk` measures the words the same
         * way, in the same drawing unit, at the same offset.
         */
        return String(object.label ?? "").trim()
            ? [
                  ...mark,
                  breakInk(),
                  ...pointLabelInk(
                      {
                          x: at.x + (Number(g.labelOffset?.x) || 8),
                          y: at.y + (Number(g.labelOffset?.y) || -8)
                      },
                      POINT_LABEL_FONT_PX,
                      "start",
                      String(object.label)
                  )
              ]
            : mark;
    }

    if (object.type === "math-tangent") {
        /*
         * A CONSTRUCTION IS A LINE, AND ITS CONTACT POINT IS A DOT ON IT - but
         * the dot is part of the ink, so it is a second run rather than being
         * left out of the frame that is drawn round the same points.
         */
        return [
            ...(g.start && g.end ? [g.start, g.end] : []),
            breakInk(),
            ...(g.contact ? [g.contact] : [])
        ];
    }

    if (object.type === "math-plot") {
        const frame = enggMathModel.graphFrame(object);

        return frame
            ? closedOutline([
                  { x: frame.position.x, y: frame.position.y },
                  { x: frame.position.x + frame.width, y: frame.position.y },
                  { x: frame.position.x + frame.width, y: frame.position.y + frame.height },
                  { x: frame.position.x, y: frame.position.y + frame.height }
              ])
            : [];
    }

    if (object.type === "analysis-diagram") {
        /*
         * THE DIAGRAM'S AXIS, PLUS ITS RESERVED REGION AND ITS STATION MARKS.
         *
         * A diagram is mostly the space it reserves: the student aims at the
         * middle of it, where the solution is about to be drawn. The frame that
         * is drawn round the diagram is exactly that space, so it is the ink -
         * and the axis and the source marks are drawn inside it. Without the
         * frame the box was a flat line along the zero axis and the middle of
         * the diagram was dead space.
         */
        const points = [];

        if (g.start && g.end) {
            points.push(g.start, g.end);
        }

        const frame = analysisFrameCorners(g);

        if (frame) {
            points.push(breakInk(), ...closedOutline(frame));
        }

        (g.referencePositions || []).forEach((marker) => {
            if (marker?.position) {
                points.push(breakInk(), marker.position);
            }
        });

        if (g.zeroAxis?.from && g.zeroAxis?.to) {
            points.push(breakInk(), g.zeroAxis.from, g.zeroAxis.to);
        } else if (g.axis?.from && g.axis?.to) {
            points.push(breakInk(), g.axis.from, g.axis.to);
        }

        return points;
    }

    if (DYNAMICS_OWN_TYPES.has(object.type)) {
        const points = [g.start, g.end, g.center, g.position].filter(
            (point) => point && Number.isFinite(point.x) && Number.isFinite(point.y)
        );

        if (g.center && Number.isFinite(Number(g.radius))) {
            points.push(
                { x: g.center.x - Number(g.radius), y: g.center.y - Number(g.radius) },
                { x: g.center.x + Number(g.radius), y: g.center.y + Number(g.radius) }
            );
        }

        return points;
    }

    /*
     * EVERYTHING ELSE IS ITS DEFINING GEOMETRY, IN ORDER - which is the right
     * answer for a span (two ends), an outline (its corners in order) and a
     * vertex list (its points in order). A placement, when there is one, is the
     * words a point-placed mark draws.
     */
    const defined = geometry.definingPoints(g, object.type);

    if (object.placement) {
        return [...defined, object.placement];
    }

    return defined;
}

/*
 * THE BOX A DIAGRAM RESERVES, from the same frame the renderer lays out.
 *
 * The frame is a band about the axis - its half-height is the region's share of
 * the diagram - so the reserved box is the axis grown by that band. Reading it
 * here, from the ONE place that states it, keeps the click, the box and the
 * drawing the same shape.
 */
function analysisFrameCorners(g) {
    if (
        !g?.start ||
        !g?.end ||
        !Number.isFinite(g.start.x) ||
        !Number.isFinite(g.end.x)
    ) {
        return null;
    }

    let half;

    try {
        const extents = analysisFrameExtents();

        half = Number(extents?.bottom ?? extents?.top);
    } catch {
        half = NaN;
    }

    if (!Number.isFinite(half) || half <= 0) {
        return null;
    }

    /*
     * ONLY THE ORDINATE BAND IS THE FRAME. The renderer's `axisExtensionPx` is
     * how far the AXIS runs past the body, which is a label's room rather than
     * a band of the frame - growing the frame by it as well left the diagram's
     * box a wide band past both of its ends, framing empty white paper.
     */

    /*
     * THE BAND IS A SCREEN MEASUREMENT. The renderer states it in pixels, and
     * the box is in drawing units - so it is divided by the camera's scale,
     * exactly as the renderer's own frame is. With no camera to read (a model
     * check) it is taken at zoom 1, which is where it was drawn.
     */
    const scale =
        (enggDrawingState.BASE_PIXELS_PER_UNIT || 1) *
        (Number(selectionCamera?.()?.zoom) || 1);

    const band = half / Math.max(scale, 1e-6);

    return [
        { x: g.start.x, y: g.start.y + band },
        { x: g.end.x, y: g.end.y + band },
        { x: g.end.x, y: g.end.y - band },
        { x: g.start.x, y: g.start.y - band }
    ];
}

/*
 * THE CAMERA A BOX IS MEASURED AT, when the caller knows it.
 *
 * A diagram's reserved band is stated by the renderer in SCREEN pixels, so a
 * box measured without the camera would be that many drawing units - a band
 * twice as tall at 200% as at 100%, and a frame that no longer matched the one
 * on the sheet. The canvas registers its own camera here once, so a caller that
 * does not pass a state still measures at the zoom the student is looking at.
 */
let selectionCamera = null;

export function setSelectionCamera(reader) {
    selectionCamera = typeof reader === "function" ? reader : null;
}

/*
 * A HEAT TRANSFER OBJECT'S INK, AS RUNS.
 *
 * Its model answers the CORNERS of what it draws - an outline's corners, a
 * span's two ends - and those corners are in order. A closed outline is closed
 * here so its last side is real ink; an open span is left open.
 */
function closedRunsForHeat(object, points) {
    const closed = [
        "thermal-region",
        "composite-wall",
        "fin",
        "control-volume"
    ].includes(object.type);

    if (!closed) {
        return points;
    }

    return closedOutline(points.map((point) => ({ x: point.x, y: point.y })));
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
 * feature can be grabbed from â€” press anywhere on a selected beam and it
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

