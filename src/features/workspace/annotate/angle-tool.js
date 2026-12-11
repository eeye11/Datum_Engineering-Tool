/* Angle annotations reference actual straight edges, never the pointer's slope. */
import model from "../../../shared/model/drawing-state.js";
import measurement from "../../../shared/geometry/measurement-core.js";
import dimensions from "../model/dimensions/dimension-model.js";
import { dimensionReferenceForFeature, referenceSpan } from "./dimension-inference.js";
import { distanceToSegment } from "../interaction/hit-testing.js";
import { drawingState as state } from "../editor-state.js";
import { commitDimension } from "./dimension-tool.js";
import { renderCurrentDrawing } from "../../../components/layout/workspace/canvas-render.js";
import { setToolMessage } from "../../../components/layout/toolbar/toolbar-render.js";

/*
 * The straight edge under a click.
 *
 * Called two ways, and both must keep working:
 *
 *   angleLineAt(resolution, point, drawing)  - the real pointer path, which
 *       can use the shared snap candidate to name the edge that was aimed at;
 *   angleLineAt(point, drawing)              - a bare point, for a caller that
 *       has no resolution (a headless call, a keyboard path). There is no
 *       snap to read, so the geometric nearest-edge search answers.
 *
 * The two are told apart by shape: a resolution is NOT a point (it carries
 * `snapCandidate` / `effectiveConstructionPoint`, never `x`/`y`), and a point
 * is. So `angleLineAt({x, y})` can never be mistaken for a resolution, and an
 * older single-argument caller keeps the behaviour it had.
 */
export function angleLineAt(first, second, third) {
    let resolution = null;
    let point;
    let drawing = state;

    if (isPointLike(first)) {
        /* angleLineAt(point, drawing) */
        point = first;
        drawing = second || state;
    } else {
        /* angleLineAt(resolution, point, drawing) */
        resolution = first || null;
        point = isPointLike(second)
            ? second
            : resolution?.effectiveConstructionPoint || resolution?.rawPointerPoint;
        drawing = third || state;
    }

    if (!point) {
        return null;
    }

    /*
     * A SHARED SNAP NAMES THE EDGE.
     *
     * The pointer has already resolved through the shared snapping pipeline
     * (`pointer.js`), and an object snap candidate names the feature the
     * student actually aimed at. Using it FIRST is what makes an angle tool
     * pick the edge that snapped rather than the edge that happens to be
     * nearest within an 8 px gap - which on two close, near-parallel edges
     * is the wrong one, silently.
     *
     * It is the same candidate the snap indicator shows and the status line
     * names, so the edge chosen and the point seen are one reading. When there
     * is no snap the geometric nearest-edge search below still answers, so a
     * click on empty ink is unchanged.
     */
    const snapped = snappedAngleEdge(resolution, drawing);

    if (snapped) {
        return snapped;
    }

    /*
     * A SCREEN-SIZED CATCH, converted to drawing units.
     *
     * The intent is "click near the edge", a few screen pixels however far the
     * sheet is zoomed. `BASE_PIXELS_PER_UNIT * zoom` is the live ratio, so 10 px
     * here is 10 px on the glass at any magnification - it is not a fixed number
     * of millimetres that would become unusable when zoomed out.
     */
    let best = null, distance = 10 / (model.BASE_PIXELS_PER_UNIT * (drawing.camera?.zoom || 1));
    for (const object of drawing.objects) {
        if (object.visible === false || ["dimension", "annotation", "annotate"].includes(object.type)) continue;
        const primary = dimensionReferenceForFeature(object, point);
        const names = measurement.anchorOptions(object) || [];
        const candidates = primary?.kind === "line" ? [primary] : names
            .filter(anchor => /^segment\d+Start$/.test(anchor))
            .map(anchor => ({kind:"line",object,featureId:object.id,anchor,endAnchor:anchor.replace(/Start$/,"End")}));
        /*
         * A POLYGON'S SIDES, REGULAR OR IRREGULAR.
         *
         * A regular polygon and a freeform (irregular) polygon are both closed
         * outlines of straight sides, and both publish `vertex{i}` anchors. The
         * closed chain from vertex i to the next is a side, so every side is a
         * candidate - including the one from the last vertex back to the first,
         * which the modulo wraps. This is what lets an angle be taken between
         * two sides of an irregular polygon.
         */
        if (object.type === "polygon" || object.type === "freeform-polygon") {
            const vertices=names.filter(anchor=>/^vertex\d+$/.test(anchor));
            if (vertices.length >= 3) {
                vertices.forEach((anchor,i)=>candidates.push({kind:"line",object,featureId:object.id,anchor,endAnchor:vertices[(i+1)%vertices.length]}));
            }
        }
        for (const ref of candidates) {
            const span = referenceSpan(ref);
            if (!span || Math.hypot(span.end.x-span.start.x,span.end.y-span.start.y)<1e-9) continue;
            const gap = distanceToSegment(point, span.start, span.end);
            if (gap <= distance) { distance=gap; best=ref; }
        }
    }
    return best;
}

/* Whether a value is a plain {x, y} point - never a pointer resolution. */
function isPointLike(value) {
    return Boolean(
        value &&
        Number.isFinite(Number(value.x)) &&
        Number.isFinite(Number(value.y)),
    );
}

/*
 * The straight edge a shared snap candidate names, if it names one.
 *
 * Null when there is no candidate, when it names no drawing feature, or when
 * the feature has no straight edge to measure an angle against - in which case
 * the geometric nearest-edge search answers instead.
 */
function snappedAngleEdge(resolution, drawing) {
    const candidate = resolution?.snapCandidate;

    if (!candidate?.objectId) {
        return null;
    }

    const object = drawing.objects.find((entry) => entry.id === candidate.objectId);

    if (!object || ["dimension", "annotation", "annotate"].includes(object.type)) {
        return null;
    }

    /* The reference the feature offers at the snapped point - a whole span for a
       straight body, the aimed-at segment for a composite - never a guess. */
    const reference = dimensionReferenceForFeature(object, candidate.point);

    return reference?.kind === "line" ? reference : null;
}
const persistent = ref => ({kind:"between",featureId:ref.featureId,anchor:ref.anchor||"start",
    ...(ref.endAnchor ? {endAnchor:ref.endAnchor} : {})});

export function handleAngleClick(point, resolution = null) {
    if (!point) return;
    const interaction = state.interaction;
    if (interaction.dimensionStage === "placement") {
        const probe={type:"dimension",dimensionType:"angular",sourceRefs:interaction.dimensionRefs,placement:point};
        const label=dimensions.formatMeasurement(probe,state);
        commitDimension("angular",interaction.dimensionRefs,point,label||"");
        return;
    }
    const ref=angleLineAt(resolution, point, state);
    if (!ref) { setToolMessage("Pick a straight line or shape edge for the angle"); return; }
    const first=interaction.dimensionFirstRef;
    if (!first) {
        model.setInteraction(state,{dimensionStage:"first",dimensionFirstRef:persistent(ref)});
        setToolMessage("Pick the second line or edge");
    } else {
        const prior=state.objects.find(object=>object.id===first.featureId);
        const a=referenceSpan({...first,object:prior}),b=referenceSpan(ref);
        const dx=a?.end.x-a?.start.x,dy=a?.end.y-a?.start.y;
        const ex=b.end.x-b.start.x,ey=b.end.y-b.start.y;
        if (!a || Math.abs(dx*ey-dy*ex)/Math.hypot(dx,dy)/Math.hypot(ex,ey)<1e-10) {
            setToolMessage("Choose a different, non-parallel edge"); return;
        }
        model.setInteraction(state,{dimensionStage:"placement",dimensionChoice:"angular",
            dimensionRefs:[first,persistent(ref)],dimensionPlacement:{...point}});
        setToolMessage("Move into the angle you want to mark; click to place and label it");
    }
    renderCurrentDrawing();
}
