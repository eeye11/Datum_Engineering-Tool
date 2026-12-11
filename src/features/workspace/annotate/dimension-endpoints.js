/* Endpoint picking for the authored Dimension tool. Endpoint references are
 * taken from the SHARED snap candidate when one resolved, so the point a
 * dimension is measured from is exactly the point the student saw snap.
 * The nearest-anchor search here is the fallback for a click with no snap
 * (loaded from stale state, a headless caller); edge fractions follow later
 * geometry edits, while empty canvas stays free. */
import measurement from "../../../shared/geometry/measurement-core.js";
import { pixelsPerUnit } from "../../../shared/geometry/drawing-units.js";

/*
 * A SCREEN-SIZED CATCH, CONVERTED TO DRAWING UNITS.
 *
 * The tolerance is eight pixels on screen whatever the zoom - so it is divided
 * by the LIVE pixels-per-unit ratio rather than by a copy of it. The ratio is
 * the drawing's own scale (see `drawing-units.js`); a literal here would silently
 * stop matching it the moment that scale is adjusted.
 */
function catchRadius(state) {
    return 8 / pixelsPerUnit(state.camera?.zoom || 1);
}

export function dimensionEndpointAt(point, state, resolution) {
    /*
     * A SHARED SNAP IS THE REFERENCE.
     *
     * The pointer already resolved through the shared snapping pipeline (see
     * `pointer.js`), and an object snap candidate names the feature AND the
     * kind of point it is - an endpoint, a midpoint, a centre - which is
     * exactly what a dimension reference needs. Reading it here, before the
     * nearest-anchor search, is what makes `endpoint to midpoint` a different
     * dimension from `endpoint to endpoint`: the two clicks genuinely resolve
     * to different anchors instead of both landing on whichever anchor is
     * nearest within a pixel.
     *
     * The candidate is the SAME one shown by the snap indicator and the same
     * one the status line names, so what is previewed and what is stored are
     * one reading. Its own world `point` is the snapped position - the exact
     * point on the nearest segment for a point-on-entity snap - so a
     * reference that cannot be named from it falls back to a canvas point at
     * that exact spot rather than to a guessed anchor.
     */
    const candidate = resolution?.snapCandidate;

    const snapped = snappedDimensionReference(candidate, state);

    if (snapped) {
        return snapped;
    }

    const radius = catchRadius(state);
    let best = null;
    let bestDistance = radius;
    const objects = state.objects.filter(object => object.visible !== false &&
        !["dimension", "annotation", "annotate"].includes(object.type));
    for (const object of objects) {
        for (const anchor of measurement.anchorOptions(object) || []) {
            const at = measurement.resolveAnchor(object, anchor);
            if (!at) continue;
            const distance = Math.hypot(point.x - at.x, point.y - at.y);
            if (distance <= bestDistance) {
                bestDistance = distance;
                best = {featureId:object.id, anchor, kind:"between"};
            }
        }
    }
    if (best) return best;
    for (const object of objects) {
        const names = measurement.anchorOptions(object) || [];
        const spans = [];
        if (names.includes("start") && names.includes("end")) spans.push(["start", "end", null]);
        for (const name of names) {
            const match = /^segment(\d+)Start$/.exec(name);
            if (match) spans.push([name, `segment${match[1]}End`, match[1]]);
        }
        for (const [startName, endName, index] of spans) {
            const a = measurement.resolveAnchor(object, startName);
            const b = measurement.resolveAnchor(object, endName);
            if (!a || !b) continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const lengthSquared = dx * dx + dy * dy;
            if (!lengthSquared) continue;
            const t = Math.max(0, Math.min(1, ((point.x-a.x)*dx+(point.y-a.y)*dy)/lengthSquared));
            const distance = Math.hypot(point.x-a.x-t*dx, point.y-a.y-t*dy);
            if (distance <= bestDistance) {
                bestDistance = distance;
                best = {kind:"between", featureId:object.id,
                    anchor:index === null ? `pointOnEntity@${t}` : `edgePoint@${index}@${t}`};
            }
        }
    }
    return best || {kind:"canvas-point", point:{x:point.x,y:point.y}};
}

/*
 * The reference a shared snap candidate names.
 *
 * Null when there is no candidate, when it names no drawing feature, or when
 * the feature it names cannot be resolved from the snap to an anchor - in
 * which case the caller falls back to its own nearest-anchor search and the
 * click still lands on the geometry under the cursor.
 *
 * A snap onto empty geometry (an intersection, a point on a construction
 * entity) is kept as a CANVAS POINT at the snapped coordinate: it is a real
 * place the student chose, and refusing it would drop the point back on the
 * raw pointer, a few pixels off the snap they saw.
 */
function snappedDimensionReference(candidate, state) {
    if (!candidate || !candidate.point) {
        return null;
    }

    const object = candidate.objectId
        ? state.objects.find(entry => entry.id === candidate.objectId)
        : null;

    if (!object || ["dimension", "annotation", "annotate"].includes(object.type)) {
        return null;
    }

    /*
     * The anchor is resolved by the measurement layer from the SNAP's own
     * kind and position - one reading, not a second guess - so a midpoint
     * snap stores the midpoint anchor and a centre snap stores the centre.
     */
    const anchor = measurement.anchorNameAtPoint(object, candidate.point, candidate.type);

    if (anchor) {
        return {kind:"between", featureId:object.id, anchor};
    }

    return {kind:"canvas-point", point:{x:candidate.point.x, y:candidate.point.y}};
}

export function endpointPosition(ref, state) {
    return ref.kind === "canvas-point" ? ref.point : measurement.resolveAnchor(
        state.objects.find(object => object.id === ref.featureId), ref.anchor);
}

export function endpointDimensionType(first, second, state) {
    const a = endpointPosition(first, state), b = endpointPosition(second, state);
    const tolerance = 6 / pixelsPerUnit(state.camera?.zoom || 1);
    if (Math.abs(a.y - b.y) <= tolerance) return "horizontal";
    if (Math.abs(a.x - b.x) <= tolerance) return "vertical";
    return "aligned";
}
