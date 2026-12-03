/*
 * Pointer events on the canvas, and closing menus on outside clicks.
 */

import enggDrawingState from "../../../shared/model/drawing-state.js";
import enggAnnotate from "../model/annotations/annotate-model.js";
import { isIdleForEditing } from "../annotate/annotation-tool.js";
import { finishProcessPath, isProcessPlotTool } from "../thermodynamics/process-path.js";
import { installAxisLabelEditor } from "../thermodynamics/axis-label-editor.js";
import { beginCreationDrag, finishCreationDrag, moveCreationDrag } from "./creation-drag.js";
import { handleCanvasClick, openNoteEditorFor, openTableCellEditorFor, syncSelectionInteraction } from "./canvas-click.js";
import { isEditableAnnotate } from "../annotate/annotate-creation.js";
import { openDimensionValuePrompt } from "../annotate/dimension-tool.js";
import { renderCurrentDrawing } from "../../../components/layout/workspace/canvas-render.js";
import { pickColourFromFeature } from "../../../components/layout/panels/colour-picker.js";
import { isConstructionTool } from "../../../components/layout/toolbar/construction-tools.js";
import { drawingCanvas, drawingCoordinates } from "../dom.js";
import { beginManipulationDrag, finishManipulationDrag, updateManipulationDrag } from "./drag.js";
import { drawingState, editorState } from "../editor-state.js";
import { objectAtPoint, boundarySelectionAtPoint } from "./hit-testing.js";
import { cancelManipulationDrag } from "./handles.js";
import { updateDrawingCoordinates } from "./pointer.js";
import { beginAnnotationDrag, beginSelectionDrag, cancelInteraction, finishFreeformPolygonByDoubleClick, finishPolyline, finishSelectionDrag, updateSelectionDrag } from "./selection.js";
import { canvasPointFromEvent } from "../../../components/layout/toolbar/tool-activation.js";
import { isHeatPolyTool, heatPathIsOpen, finishHeatPath } from "./heat-transfer-tool.js";
import { closeCoordinateSystemMenu } from "../../../components/layout/toolbar/tool-menus.js";
import { setToolMessage } from "../../../components/layout/toolbar/toolbar-render.js";
import { finishTrussConstruction } from "../statics/truss-tool.js";
import { zoomAtCanvasPoint } from "../../../components/layout/workspace/viewport.js";
import { ROUTE_PHASE, ELBOW_PHASE, finishRouteConstruction, finishElbowConstruction } from "./pipe-duct-tool.js";
import { allowsDirectManipulation } from "./direct-manipulation.js";
import { handleAtPoint, isConstructionInProgress } from "./handles.js";
import { isDerivedFeature } from "../../../shared/model/feature-types.js";
import { pickStaticsLabel } from "./hit-testing.js";
import { openStaticsLabelEditor } from "../statics/statics-label-editor.js";
import { selectionBounds, selectionCorners, selectionMembers } from "../../../shared/selection/selection-transform.js";
import { movePlacement, placementPending } from "./placement-session.js";
import * as textTools from "../../../components/layout/toolbar/text-tools.js";

// Use the same unsnapped hit targets as dragging, so the cursor shows
// exactly where a press can move the selection.
function updateManipulationCursor(event) {
    let cursor = "";
    if (allowsDirectManipulation() && !editorState.modifySession && !isConstructionInProgress() && !event.shiftKey) {
        const drag = editorState.manipulationDrag;
        const point = canvasPointFromEvent(event, false);
        const selectedIds = drawingState.selection.selectedObjectIds;
        const hit = handleAtPoint(point);
        const object = objectAtPoint(point);
        const movable = item => item && !item.locked && !isDerivedFeature(item);
        const bounds = selectedIds.length > 1 && selectionBounds(drawingState.objects, selectedIds);
        const specialHandle = hit && /^(piston-height|stopper-height|process-label-|process-bend-)/.test(hit.handle.kind);
        if (drag) {
            cursor = drag.kind === "body" ? "move" : "crosshair";
        } else if (bounds && !specialHandle && selectionMembers(drawingState.objects, selectedIds).every(movable)) {
            const tolerance = 9 / (enggDrawingState.BASE_PIXELS_PER_UNIT * drawingState.camera.zoom);
            const corner = selectionCorners(bounds).findIndex(value => Math.hypot(value.x - point.x, value.y - point.y) <= tolerance);
            if (corner >= 0) cursor = corner % 2 === 0 ? "nesw-resize" : "nwse-resize";
            else if (point.x >= bounds.minX && point.x <= bounds.maxX && point.y >= bounds.minY && point.y <= bounds.maxY) cursor = "move";
        }
        if (!cursor && !isDerivedFeature(object) && !object?.locked) {
            if (hit && movable(hit.object)) {
                const kind = hit.handle.kind;
                if (/^corner[0-3]$/.test(kind)) cursor = Number(kind.slice(-1)) % 2 === 0 ? "nwse-resize" : "nesw-resize";
                else if (["piston-height", "stopper-height"].includes(kind)) cursor = "ns-resize";
                else if (["position", "center", "origin"].includes(kind) || kind.startsWith("process-label-")) cursor = "move";
                else cursor = "crosshair";
            } else if (movable(object)) {
                cursor = selectedIds.includes(object.id) || ["dimension", "annotate"].includes(object.type) ? "move" : "pointer";
            }
        }
    }
    drawingCanvas.style.cursor = cursor;
}

/*
 * Wire this part of the editor to the page. Called once, at start-up,
 * by editor/index.js.
 */
export function installCanvasEvents() {
    if (
        drawingCanvas
    ) {
        installAxisLabelEditor();
        drawingCanvas.addEventListener("mouseleave", () => {
            drawingCanvas.classList.remove("drawing-can-move");
        });
        drawingCanvas.addEventListener(
            "mousemove",
            updateDrawingCoordinates
        );

        /*
         * A PEN AND A FINGER MOVE WITHOUT A MOUSE EVENT.
         *
         * `mousemove` is synthesized from a touch or a pen only after the
         * pointer has been pressed - so while a multi-click construction is
         * running on a tablet, the preview's last edge (and its closing edge
         * back to the first vertex) would freeze between taps, and a stylus
         * hovering over the canvas would show no preview at all. Driving the
         * same update from `pointermove` makes every kind of pointer follow
         * the shape. It is the SAME function the mouse path calls, so the two
         * cannot describe different geometry, and a leading pass over a mouse
         * move is harmless: it reads the event's own position and rewrites
         * the interaction from it.
         */
        drawingCanvas.addEventListener(
            "pointermove",
            event => {
                if (event.pointerType && event.pointerType !== "mouse") {
                    updateDrawingCoordinates(event);
                }
            }
        );

        drawingCanvas.addEventListener(
            "click",
            event => {
                /*
                 * ========================================================
                 * A DOUBLE-CLICK'S SECOND CLICK IS NOT A VERTEX
                 * ========================================================
                 *
                 * The browser delivers a double-click as `click` (detail 1),
                 * `click` (detail 2), then `dblclick`. Both clicks reach the
                 * click router, so a polygon drew a vertex for EACH - and
                 * then the double-click finished the shape, leaving two
                 * vertices (and a zero-length edge) where the student made
                 * one. Dropping those after the fact would be a repair; the
                 * second click is simply not a placement, so it is never
                 * handed to the tool in the first place.
                 *
                 * `detail` is the browser's own count of successive clicks
                 * at one point, and it is the same number for a mouse, a pen
                 * and a finger - so a double-TAP is covered by the same test
                 * and needs no separate listener or timer.
                 *
                 * EVERY OTHER TOOL IS UNAFFECTED. This is a single click
                 * router with one guard in front of it, not a second set of
                 * listeners; a Line's second click of a double-click still
                 * behaves exactly as it always has.
                 */
                if (
                    (event.detail || 0) > 1 &&
                    drawingState.activeTool === "freeform-polygon"
                ) {
                    return;
                }

                handleCanvasClick(event);
            }
        );
        drawingCanvas.addEventListener("click", updateManipulationCursor);
        drawingCanvas.addEventListener("pointermove", updateManipulationCursor);
        drawingCanvas.addEventListener("pointerup", event => {
            queueMicrotask(() => updateManipulationCursor(event));
        });
        drawingCanvas.addEventListener("pointerleave", () => {
            drawingCanvas.style.cursor = "";
        });

        drawingCanvas.addEventListener(
            "dblclick",
            event => {
                /*
                 * A DIMENSION OR ANNOTATION EDITS ITSELF.
                 *
                 * Checked FIRST, and ahead of every other double-click
                 * rule, for two reasons.
                 *
                 * It is the right behaviour: a double-click is the
                 * application's "open this" gesture, and a dimension's
                 * editor should be reachable by double-clicking the
                 * dimension itself rather than by hunting through the
                 * Features panel.
                 *
                 * And it is a guard. Double-clicks on the canvas were
                 * reaching tool-specific rules - finishing a polyline,
                 * finishing a truss - and a dimension under the cursor
                 * could draw one of those in instead of doing what was
                 * asked. Routing dimensions to their own handler, and
                 * stopping the event there, means no later rule can
                 * reinterpret a double-click that landed on one.
                 *
                 * Only while nothing is being constructed: a double-click
                 * during a live construction belongs to that construction.
                 */
                if (
                    event.detail > 1 &&
                    isIdleForEditing()
                ) {
                    const pointed =
                        objectAtPoint(
                            canvasPointFromEvent(
                                event,
                                false
                            )
                        );

                    /*
                     * A DIMENSION OPENS ON A DIRECT DOUBLE-CLICK.
                     *
                     * Double-clicking the number IS the request to change it,
                     * so a dimension needs no prior selection: the gesture is
                     * unambiguous, and requiring a selecting click first would
                     * put the value one step further away than it needs to be.
                     *
                     * THIS DOES NOT MOVE THE DIMENSION. Opening the editor only
                     * reports the value; only a press-and-drag changes where
                     * the number sits.
                     */
                    if (pointed?.type === "dimension") {
                        event.preventDefault();
                        event.stopPropagation();

                        /*
                         * ONE CLICK EDITS THE NUMBER, TWO EDITS IT TOO.
                         *
                         * The in-page field opens over the glyphs themselves
                         * (see dimension-text-editor.js) - there is no dialog,
                         * no popup and no second window - so the second click
                         * of a double-click is simply another way in. The
                         * dimension's identity and geometry are untouched.
                         */
                        openDimensionValuePrompt(pointed);

                        return;
                    }

                    /*
                     * ANNOTATION STILL NEEDS ITS SELECTING CLICK FIRST.
                     *
                     * A note is placed and then written into, and almost
                     * every interaction with one is a click or a drag to move
                     * it - so an UNSELECTED one only selects on the first of
                     * the pair, and the second double-click opens the editor.
                     * That is the distinction which keeps a stray click from
                     * opening a dialog nobody asked for.
                     */
                    if (
                        (pointed?.type === "annotation" ||
                            isEditableAnnotate(pointed)) &&
                        !drawingState.selection
                            .selectedObjectIds.includes(
                                pointed.id
                            )
                    ) {
                        /*
                         * Deliberately NOT stopping the event. The click that
                         * selected the annotation has done its job, and letting
                         * the first click of the pair stand as an ordinary
                         * selection is what makes the second one meaningful.
                         */
                        return;
                    }

                    if (pointed?.type === "annotation") {
                        event.preventDefault();
                        event.stopPropagation();

                        /*
                         * The annotation's editor is the note editor.
                         * openNoteEditorFor refuses a GENERATED annotation,
                         * whose text is not writable, and returns false for one
                         * - the double-click is then swallowed rather than
                         * reinterpreted, which is the honest outcome for a
                         * thing that cannot be opened.
                         */
                        openNoteEditorFor(pointed);

                        return;
                    }

                    /*
                     * AN ANNOTATE FEATURE'S TEXT OPENS THE SAME WAY.
                     *
                     * A note, a label, a leader and a callout hold text the
                     * student wrote, so double-clicking one opens the write
                     * box - the same gesture and the same editor a legacy
                     * annotation uses. A symbol, a tolerance and a table
                     * render from fields of their own rather than from free
                     * text, so they are left to the panel and the double-click
                     * falls through rather than opening an editor for
                     * something that is not text.
                     */
                    /*
                     * A TABLE CELL EDITS IN PLACE, LIKE A WORD-PROCESSOR TABLE.
                     *
                     * Double-clicking a table opens the editor for the CELL
                     * under the cursor - not for the table as a whole - so the
                     * student types into the cell they pointed at without
                     * hunting through the panel. The cell is found from the
                     * table's own geometry (`tableCellAt`), so the editor and the
                     * drawn grid cannot disagree about which cell was hit.
                     *
                     * The write box is the SAME one a note uses, so a cell is
                     * edited the same way as every other piece of text in the
                     * application.
                     */
                    if (
                        pointed?.type === "annotate" &&
                        pointed.annotateKind === "table"
                    ) {
                        const cellPoint = canvasPointFromEvent(event, false);

                        const cellIndex = enggAnnotate?.tableCellAt?.(
                            pointed,
                            cellPoint
                        );

                        if (
                            Number.isInteger(cellIndex) &&
                            cellIndex >= 0
                        ) {
                            event.preventDefault();
                            event.stopPropagation();

                            openTableCellEditorFor(pointed, cellIndex);

                            return;
                        }
                    }

                    if (isEditableAnnotate(pointed)) {
                        event.preventDefault();
                        event.stopPropagation();

                        openNoteEditorFor(pointed);

                        return;
                    }

                    /*
                     * A STATICS LABEL IS WRITTEN WHERE IT IS DRAWN.
                     *
                     * The label is PART of its object - one row, one selection,
                     * one undo entry - so double-clicking the words opens the
                     * one inline field ON those words, and what is typed is
                     * written to the object's own `label`. There is no second
                     * popup and no separate preview: the field IS the text.
                     */
                    const staticsLabel = pickStaticsLabel(
                        canvasPointFromEvent(event, false)
                    );

                    /*
                     * A LABEL IS EDITED IN ANNOTATE (OR MATH / ANALYSIS).
                     *
                     * Writing an object's label is typing text, and independent
                     * text belongs to those two categories (see `text-tools.js`).
                     * Double-clicking a load's or a body's label in another toolset
                     * therefore does nothing here rather than opening a text field
                     * - the object's own values are edited in its Features tab.
                     */
                    if (
                        staticsLabel &&
                        textTools.categoryAllowsText(
                            document.querySelector(".drawing-category.active")?.dataset
                                ?.category
                        )
                    ) {
                        event.preventDefault();
                        event.stopPropagation();

                        openStaticsLabelEditor(staticsLabel.object);

                        return;
                    }
                }

                /*
                 * THE FREEFORM POLYGON IS FINISHED BY A DOUBLE-CLICK, AND THE
                 * POINT THE STUDENT DOUBLE-CLICKED IS ITS LAST VERTEX.
                 *
                 * A double-click is two `click` events and then a `dblclick`,
                 * so by the time this runs the FIRST of the pair has already
                 * been handled as an ordinary click and placed a vertex at
                 * that spot. That is precisely why this does not place one
                 * itself: adding the double-click's point again would give
                 * the shape a duplicate final vertex, and an extra edge of
                 * zero length that no student drew.
                 *
                 * It closes instead - the last vertex back to the first -
                 * through the same commit the closing click and Enter use, so
                 * all three ways of finishing produce the identical polygon.
                 */
                if (
                    drawingState.activeTool === "freeform-polygon"
                ) {
                    event.preventDefault();

                    /*
                     * NO POSITION IS PASSED. A `dblclick` event carries
                     * `detail: 0` and no useful click count, so the finisher
                     * must not try to place or compare a vertex from it - the
                     * clicks that made up the gesture have already placed the
                     * last vertex, and the finisher only closes the shape.
                     */
                    finishFreeformPolygonByDoubleClick();
                    return;
                }

                if (
                    drawingState.activeTool === "polyline"
                ) {
                    event.preventDefault();

                    finishPolyline();
                    return;
                }

                /*
                 * A HEAT TRANSFER PATH IS FINISHED BY A DOUBLE-CLICK.
                 *
                 * The path was already committed segment by segment (each drag
                 * that continued it appended to the same object), so finishing
                 * only FORGETS the continuation: the next drag starts a wholly
                 * new path, exactly as it does for a Pipe / Duct.
                 */
                if (isHeatPolyTool(drawingState.activeTool) && heatPathIsOpen()) {
                    event.preventDefault();

                    finishHeatPath(drawingState.activeTool);
                    return;
                }
                if (isProcessPlotTool(drawingState.activeTool)) {
                    event.preventDefault();
                    finishProcessPath();
                    return;
                }

                /*
                 * A truss is finished by double-clicking, which is
                 * the only explicit "I am done" a progressive
                 * construction needs. The click that precedes it has
                 * already placed the last member, so by the time the
                 * double-click arrives there is nothing left to
                 * discard.
                 */
                if (
                    drawingState.activeTool ===
                        "truss" &&
                    drawingState.interaction
                        .phase ===
                        "truss-construct"
                ) {
                    event.preventDefault();

                    finishTrussConstruction();
                    return;
                }

                /*
                 * A PIPE / DUCT PATH IS FINISHED THE SAME WAY, by a
                 * double-click - the one explicit "I am done" a progressive
                 * drawing needs. Each run is already committed, so nothing is
                 * left to discard: finishing only clears the continuation, and
                 * the tool stays armed for a fresh path.
                 *
                 * The test is the ARMED FLUIDS TOOL, not the phase, because a
                 * run is committed on release and the phase is therefore idle
                 * between legs - which is exactly when a student would
                 * double-click to say they are done.
                 */
                if (
                    drawingState.activeTool === "pipe-duct" ||
                    drawingState.interaction.fluidsTool ===
                        "pipe-duct" ||
                    drawingState.interaction.phase === ROUTE_PHASE
                ) {
                    event.preventDefault();

                    finishRouteConstruction();
                    return;
                }

                /*
                 * THE ELBOW TOOL IS FINISHED THE SAME WAY, and for the same
                 * reason: it commits on release, so a double-click between
                 * fittings is the student saying they are done.
                 */
                if (
                    drawingState.activeTool === "elbow" ||
                    drawingState.interaction.fluidsTool === "elbow" ||
                    drawingState.interaction.phase === ELBOW_PHASE
                ) {
                    event.preventDefault();

                    finishElbowConstruction();
                    return;
                }

                /*
                 * The Distributed Load is also finished explicitly,
                 * and with Enter rather than a double-click, because a
                 * double-click is two more points along the body. The
                 * guard is here as well so a stray double-click
                 * during construction never commits a half-drawn
                 * load.
                 */
                if (
                    drawingState.interaction
                        .phase ===
                        "distributed-load-build" &&
                    !drawingState.interaction
                        .distributedLoadHasProfile
                ) {
                    return;
                }
            }
        );

        /*
         * Direct manipulation takes priority over box
         * selection: a press on a handle or on the body of a
         * selected object starts a geometry drag, otherwise
         * the press falls through to box selection.
         */
        drawingCanvas.addEventListener(
            "pointerdown",
            event => {
                /*
                 * An armed eyedropper pre-empts every other
                 * canvas interaction, so it works no matter
                 * which tool happens to be active.
                 */
                if (editorState.eyedropperActive) {
                    event.preventDefault();
                    event.stopPropagation();

                    pickColourFromFeature(
                        event
                    );

                    return;
                }

                /*
                 * A MAGNITUDE LABEL IS GRABBED BY ITS OWN TEXT.
                 *
                 * The text of "500 N" is a direct-manipulation target: a
                 * press on it SELECTS the label and BEGINS moving it in one
                 * gesture. This is tried before a creation tool's own press, so
                 * dragging a number never starts a new feature through it; a
                 * press that is not on a label falls straight through.
                 */
                if (
                    beginAnnotationDrag(
                        event
                    )
                ) {
                    return;
                }

                /*
                 * A CREATION IS STARTED BY THE PRESS.
                 *
                 * For a tool that takes its two points from one gesture,
                 * the press IS the first point - so the feature begins
                 * here, the pointer move updates its preview through the
                 * existing pipeline, and the release commits it. Attempted
                 * before direct manipulation and selection because a
                 * creation tool's press is its own input, not a selection;
                 * a press that lands on an existing feature is left to
                 * those handlers by the tool question itself.
                 */
                if (
                    beginCreationDrag(
                        event
                    )
                ) {
                    /*
                     * PIPE / DUCT AND POLAR VECTOR CAPTURE THE POINTER FOR
                     * THEIR DRAGS.
                     *
                     * A run is defined by press, drag and release - and the
                     * release must commit even when the pointer has travelled
                     * off the canvas element while dragging. Pointer capture
                     * is how every other drag in the application keeps its
                     * release: the element that captured the pointer keeps
                     * receiving its move and up events wherever the cursor
                     * goes.
                     *
                     * Both are completed by one drag and have no first-click
                     * workflow. The other geometry and Statics tools defer
                     * their press, so a press that never travels stays an
                     * ordinary click and capture would redirect that click.
                     */
                    if (
                        drawingState.activeTool === "pipe-duct" ||
                        drawingState.activeTool === "dynamics-polar-vector" ||
                        editorState.freeformTrace
                    ) {
                        try {
                            drawingCanvas.setPointerCapture(
                                event.pointerId
                            );
                        } catch {}
                    }

                    return;
                }

                if (
                    beginManipulationDrag(
                        event
                    )
                ) {
                    return;
                }

                beginSelectionDrag(
                    event
                );
            }
        );

        drawingCanvas.addEventListener(
            "pointermove",
            event => {
                /*
                 * A SKETCH WAITING TO BE PLACED FOLLOWS THE POINTER.
                 *
                 * It is checked first, because while a placement is pending
                 * the pointer is choosing WHERE the finished sketch goes - not
                 * hovering, not dragging, not selecting. The preview is
                 * recomputed from the cursor and the page grid on every move,
                 * so the student sees the exact position the click will use.
                 */
                if (placementPending()) {
                    movePlacement(
                        canvasPointFromEvent(event, false)
                    );

                    updateDrawingCoordinates(
                        event
                    );

                    return;
                }

                if (!editorState.manipulationDrag && !editorState.creationDrag) {
                    const point = canvasPointFromEvent(event, false);
                    const target = drawingState.activeTool === "select" ? boundarySelectionAtPoint(point) || objectAtPoint(point) : null;
                    drawingCanvas.classList.toggle("drawing-can-move", Boolean(target && !target.locked &&
                        (target.metadata?.boundaryStress || ["coordinate-system-2d", "derived-magnitude", "axis-label"].includes(target.type) || drawingState.selection.selectedObjectIds.includes(target.id))));
                }
                /*
                 * A DRAG-TO-CREATE KEEPS ITS PREVIEW LIVE.
                 *
                 * The ordinary `mousemove` listener already redraws the
                 * construction preview, but that is a MOUSE event - a pen or
                 * a touch pointer produces `pointermove` without it. Driving
                 * the same update from here means the preview follows every
                 * kind of pointer, and it is the same function the mouse
                 * path calls, so the two cannot describe different geometry.
                 */
                if (editorState.creationDrag) {
                    /*
                     * TOLD HOW FAR THE POINTER HAS TRAVELLED, so the gesture can
                     * be classified as a click or a drag on release. The preview
                     * itself is updated by the same call below, unchanged.
                     */
                    moveCreationDrag(event);

                    updateDrawingCoordinates(
                        event
                    );

                    return;
                }

                if (editorState.manipulationDrag) {
                    updateManipulationDrag(
                        event
                    );

                    return;
                }



                updateSelectionDrag(
                    event
                );
            }
        );

        drawingCanvas.addEventListener(
            "pointerup",
            event => {
                /*
                 * GIVE THE POINTER BACK FIRST, WHATEVER THE RELEASE DOES.
                 *
                 * Pipe-duct and Polar Vector presses capture the pointer so
                 * their drags survive leaving the canvas. The capture is
                 * released HERE, before the gesture is classified, so neither
                 * path can leave the canvas holding a capture after release.
                 */
                if (
                    drawingCanvas.hasPointerCapture(
                        event.pointerId
                    )
                ) {
                    try {
                        drawingCanvas.releasePointerCapture(
                            event.pointerId
                        );
                    } catch {}
                }

                /*
                 * A DRAG-TO-CREATE ENDS AT THE RELEASE.
                 *
                 * The final cursor position is the second point, so the
                 * feature is committed here rather than waiting for a
                 * second click. Tried first, because the gesture belongs
                 * to the creation and must not be reinterpreted as the
                 * end of a selection or manipulation drag.
                 */
                if (
                    finishCreationDrag(
                        event
                    )
                ) {
                    /*
                     * The browser will fire a `click` for this same
                     * release. It is a consequence of the gesture that has
                     * just committed a feature, not a new first point, so
                     * it is marked consumed and the click handler drops it
                     * instead of starting a second construction.
                     */
                    editorState.creationDragConsumedClick =
                        true;

                    return;
                }

                if (editorState.manipulationDrag) {
                    finishManipulationDrag(
                        event
                    );

                    return;
                }

                finishSelectionDrag(
                    event
                );
            }
        );

        /*
         * A CANCELLED POINTER GESTURE RELEASES THE CREATION PRESS.
         *
         * The browser cancels a pointer when the system takes it away - a
         * touch that becomes a scroll, a pen leaving range, a window losing
         * focus. Without this the session stayed armed, and the NEXT pointerup
         * anywhere would be read as the release of a gesture that had already
         * been abandoned: a stray click would complete a half-drawn feature.
         *
         * Nothing is committed. The construction itself is left as the press
         * left it, so the student can carry on with a second click or press
         * Escape to cancel - which is the same state a click leaves.
         */
        drawingCanvas.addEventListener(
            "pointercancel",
            event => {
                if (editorState.manipulationDrag) {
                    cancelManipulationDrag();
                    renderCurrentDrawing();
                }
                drawingCanvas.classList.remove("drawing-object-moving", "drawing-can-move");
                editorState.creationDrag = null;

                /*
                 * A CANCELLED DRAG MUST NOT KEEP THE CAPTURE.
                 *
                 * Pipe-duct and Polar Vector presses capture the pointer; if
                 * the gesture is cancelled before release the capture has to
                 * be dropped here, or the canvas would keep swallowing that
                 * pointer's events and the next gesture would never begin.
                 */
                if (
                    event &&
                    drawingCanvas.hasPointerCapture(
                        event.pointerId
                    )
                ) {
                    try {
                        drawingCanvas.releasePointerCapture(
                            event.pointerId
                        );
                    } catch {}
                }
            }
        );

        /*
         * POINTER RELEASE OUTSIDE CANVAS.
         *
         * If pointer capture was interrupted or the release arrived on window,
         * finish the creation drag reliably so the gesture is never discarded.
         */
        window.addEventListener(
            "pointerup",
            event => {
                if (editorState.creationDrag && event.target !== drawingCanvas) {
                    if (
                        drawingCanvas.hasPointerCapture(
                            event.pointerId
                        )
                    ) {
                        try {
                            drawingCanvas.releasePointerCapture(
                                event.pointerId
                            );
                        } catch {}
                    }

                    if (
                        finishCreationDrag(
                            event
                        )
                    ) {
                        editorState.creationDragConsumedClick =
                            true;
                    }
                }
            }
        );

        drawingCanvas.addEventListener(
            "wheel",
            event => {
                event.preventDefault();

                zoomAtCanvasPoint(
                    drawingState.camera.zoom *
                        (
                            event.deltaY < 0
                                ? 1.1
                                : 0.9
                        ),
                    event
                );
            },
            {
                passive: false
            }
        );

        drawingCanvas.addEventListener(
            "pointerdown",
            event => {
                /*
                 * THE MIDDLE BUTTON PANS, WHATEVER TOOL IS ARMED.
                 *
                 * This is the navigation an engineering CAD user already has in
                 * their hands: press the wheel, move, release. It has to work
                 * WITHOUT selecting the Pan tool first, because the whole point
                 * of it is that looking around never interrupts what you are
                 * doing - and it must not steal the tool's own click, so the
                 * event is stopped only for the button that pans.
                 *
                 * The LEFT button keeps its meaning: it belongs to the armed
                 * tool, and to Pan only when Pan is the armed tool.
                 */
                const middle = event.button === 1;

                const panning =
                    middle ||
                    drawingState.activeTool === "pan";

                if (!panning) {
                    return;
                }

                /*
                 * The browser's own middle-click behaviours - autoscroll on
                 * Windows, paste on Linux - are suppressed, because the middle
                 * button is being used for something here.
                 */
                if (middle) {
                    event.preventDefault();
                }

                drawingCanvas.setPointerCapture(
                    event.pointerId
                );

                editorState.panSession = {
                    x: event.clientX,
                    y: event.clientY,

                    /*
                     * Remembered so the release can tell a middle-drag pan
                     * from a Pan-tool pan: a middle click must not leave the
                     * Pan tool armed afterwards.
                     */
                    middle
                };

                setToolMessage(
                    "Pan view"
                );
            }
        );

        drawingCanvas.addEventListener(
            "pointermove",
            event => {
                if (!editorState.panSession) {
                    return;
                }

                const deltaX =
                    event.clientX -
                    editorState.panSession.x;

                const deltaY =
                    event.clientY -
                    editorState.panSession.y;

                const scale =
                    enggDrawingState.BASE_PIXELS_PER_UNIT *
                    drawingState.camera.zoom;

                enggDrawingState.panCamera(
                    drawingState,

                    drawingState.camera.panX -
                        deltaX /
                        scale,

                    drawingState.camera.panY +
                        deltaY /
                        scale
                );

                editorState.panSession = {
                    x:
                        event.clientX,

                    y:
                        event.clientY
                };

                renderCurrentDrawing();
            }
        );

        drawingCanvas.addEventListener(
            "pointerup",
            event => {
                /*
                 * This handler only manages panning. It must
                 * not overwrite the status message when no pan
                 * was in progress, otherwise a completed drag
                 * or Modify step would be replaced by a stale
                 * instruction.
                 */
                if (!editorState.panSession) {
                    return;
                }

                if (
                    drawingCanvas.hasPointerCapture(
                        event.pointerId
                    )
                ) {
                    drawingCanvas.releasePointerCapture(
                        event.pointerId
                    );
                }

                editorState.panSession = null;

                setToolMessage(
                    drawingState.activeTool ===
                        "coordinate-system-2d"
                        ? "Specify origin"

                        : drawingState.activeTool ===
                            "line"
                            ? "Specify line start point"

                        : "Ready"
                );
            }
        );

        drawingCanvas.addEventListener(
            "mouseleave",
            () => {
                drawingCoordinates.textContent =
                    "X: 0.0 Y: 0.0 mm";

                enggDrawingState.setInteraction(
                    drawingState,
                    {
                        snapCandidate:
                            null,

                        inference:
                            null,

                        /*
                         * AND THE POINTER'S OWN POSITION, so the crosshair the
                         * overlay draws from it is not left behind at the edge
                         * the pointer went out through.
                         */
                        rawPointerPoint: null
                    }
                );

                syncSelectionInteraction();

                renderCurrentDrawing();
            }
        );
    }

    globalThis.document.addEventListener(
        "pointerdown",
        event => {
            if (
                !editorState.coordinateSystemMenu
            ) {
                return;
            }

            const clickedMenu =
                editorState.coordinateSystemMenu.contains(
                    event.target
                );

            const clickedAnchor =
                editorState.coordinateSystemMenuAnchor?.contains(
                    event.target
                );

            if (
                !clickedMenu &&
                !clickedAnchor
            ) {
                closeCoordinateSystemMenu();
            }
        }
    );

    window.addEventListener(
        "resize",
        closeCoordinateSystemMenu
    );

    /*
     * Clicking anywhere outside the drawing canvas cancels
     * the active tool.
     *
     * The click still reaches its own target, so the user
     * can click another toolbar button and have that tool
     * activate normally; this only guarantees the previous
     * tool does not stay running behind it.
     */
    globalThis.document.addEventListener(
        "pointerdown",
        event => {
            /*
             * Nothing to do when no tool is running.
             */
            if (
                !editorState.modifySession &&
                !editorState.activeGlobalTool &&
                !isConstructionTool(
                    drawingState.activeTool
                )
            ) {
                return;
            }

            const target =
                event.target;

            /*
             * Clicks on the canvas are the tool's own input,
             * so they are left alone.
             */
            if (
                drawingCanvas.contains(
                    target
                )
            ) {
                return;
            }

            /*
             * Clicks on a toolbar or panel button are handled
             * by that button, which activates its own tool and
             * cancels this one.
             */
            if (
                target.closest &&
                target.closest("button")
            ) {
                return;
            }

            /*
             * Clicks inside the Features panel, a popup, or the text box being
             * typed into are part of the operation, not a cancellation.
             *
             * THE PANEL IS MATCHED BY ITS CONTAINER, not by the element the
             * old property page lived in: that element no longer exists, and
             * `drawingProperties.contains(target)` would have thrown on every
             * outside click. The inspector as a whole is the thing to test -
             * clicking Objects, Features or Source is never a reason to cancel
             * the tool the student is holding.
             *
             * AND THE ON-DRAWING TEXT BOX COUNTS. A note's field is a child of
             * the canvas, so a press in it is `drawingCanvas.contains(target)`
             * and is already spared above - but a field mounted on the page (no
             * canvas, or an anchor with no canvas frame) would otherwise cancel
             * the very tool that just opened it.
             */
            if (
                target.closest?.(
                    ".drawing-inspector, .drawing-polygon-prompt, " +
                    ".drawing-note-entry, .drawing-label-entry, .drawing-inline-entry"
                )
            ) {
                return;
            }

            cancelInteraction();
        }
    );

    window.addEventListener(
        "scroll",
        closeCoordinateSystemMenu,
        true
    );
}
