/*
 * Keyboard shortcuts.
 */

import enggDrawingState from "../../../shared/model/drawing-state.js";
import enggPlotEditor from "../../../shared/ui/editors/plot-editor.js";
import enggNoteEditor from "../../../shared/ui/editors/note-editor.js";
import enggSketchEditor from "../../../shared/ui/editors/sketch-editor.js";
import enggPlacementSession from "./placement-session.js";
import { drawToolDefinitions } from "../../../components/layout/toolbar/tools.js";
import { cycleAnnotationKind } from "../annotate/annotation-tool.js";
import { nudgeSelection } from "./arrow-movement.js";
import { renderCurrentDrawing } from "../../../components/layout/workspace/canvas-render.js";
import { copySelectionToClipboard, cutSelectionToClipboard, pasteFromClipboard } from "../commands/clipboard-commands.js";
import { deleteSelectedObjects } from "../commands/delete-command.js";
import { cycleDimensionChoice } from "../annotate/dimension-placement.js";
import { FILE_ACTIONS } from "../commands/document-commands.js";
import { drawingState, editorState } from "../editor-state.js";
import { renderProperties } from "../../../components/layout/panels/feature-panel.js";
import { cancelInteraction, deselectIfJustCreated, finishActiveConstruction } from "./selection.js";
import { activateTool, performRedo, performUndo } from "../../../components/layout/toolbar/tool-activation.js";
import { activeCategory, closeCoordinateSystemMenu } from "../../../components/layout/toolbar/tool-menus.js";
import { renderEngineeringTools, setToolMessage } from "../../../components/layout/toolbar/toolbar-render.js";
import { cancelTrussConstruction } from "../statics/truss-tool.js";
import enggMathEquationEditor from "../math/math-equation-editor.js";
import enggMathSketch from "../math/math-sketch.js";
import { fitDrawingToView } from "../../../components/layout/workspace/viewport.js";
import { ROUTE_PHASE, ELBOW_PHASE, cancelRouteConstruction, cancelElbowConstruction } from "./pipe-duct-tool.js";
import { removeLastFreeformVertex } from "../geometry/geometry-creation.js";
import { formatDrawingSource } from "../commands/source-commands.js";
import { beginTextNodeAt } from "../annotate/annotate-creation.js";
import { categoryAllowsText } from "../../../components/layout/toolbar/text-tools.js";
import { openNoteEditorFor } from "./canvas-click.js";

/*
 * THE SELECTED TEXT NODE, if the selection is one a student can write into.
 * A note is the free-text kind; a generated annotation's text is a reading of
 * its feature, so it is not offered here.
 */
function activeTextNode() {
    const selected = drawingState.selectedObjects?.length
        ? drawingState.selectedObjects[drawingState.selectedObjects.length - 1]
        : null;

    const object = selected && typeof selected === "object"
        ? selected
        : drawingState.objects.find(candidate => candidate.id === selected);

    /*
     * A node WITH TEXT is written into; an empty one is a node the student has
     * not written yet, so Enter is still "place another one". That keeps Enter
     * from resurrecting a stale empty node instead of making a new one.
     */
    if (
        object &&
        object.type === "annotate" &&
        object.annotateKind === "note" &&
        String(object.text || "").length
    ) {
        return object;
    }

    return null;
}

/*
 * WHERE THE POINTER LAST WAS, in drawing units.
 *
 * The canvas keeps the pointer's sheet position in editor state as it moves,
 * so Enter places the text under the cursor - the same point a click would have
 * used - rather than at a guessed corner.
 */
function pointerPlacementPoint() {
    const at = editorState.pointerPosition || editorState.lastPointerPosition;

    if (
        at &&
        Number.isFinite(Number(at.x)) &&
        Number.isFinite(Number(at.y))
    ) {
        return { x: Number(at.x), y: Number(at.y) };
    }

    return null;
}

/*
 * Wire this part of the editor to the page. Called once, at start-up,
 * by editor/index.js.
 */
export function installKeyboardShortcuts() {
    globalThis.document.addEventListener(
        "keydown",
        event => {
            const activeElement =
                globalThis.document.activeElement;

            const editable =
                [
                    "INPUT",
                    "TEXTAREA",
                    "SELECT"
                ].includes(
                    activeElement?.tagName
                ) ||
                activeElement?.isContentEditable;

            if (
                !editable &&
                event.ctrlKey &&
                event.key.toLowerCase() ===
                    "z"
            ) {
                event.preventDefault();

                if (
                    event.shiftKey
                ) {
                    performRedo();
                } else {
                    performUndo();
                }

                return;
            }
            if (
                !editable &&
                event.ctrlKey &&
                event.key.toLowerCase() ===
                    "y"
            ) {
                event.preventDefault();

                performRedo();

                return;
            }

            /*
             * Copy, paste and cut.
             *
             * They act on whatever is selected, through the same
             * selection the rest of the drawing uses, and they are
             * refused while a panel field has focus so typing a
             * value is never mistaken for a command.
             *
             * They are handled before the tool shortcuts, so a
             * construction in progress cannot swallow them, and a
             * half-finished shape is never cut in half by a stray
             * keypress.
             */
            if (
                !editable &&
                event.ctrlKey &&
                drawingState.interaction.phase ===
                    "idle"
            ) {
                const key =
                    event.key.toLowerCase();

                if (key === "c") {
                    event.preventDefault();

                    if (copySelectionToClipboard()) {
                        const count =
                            editorState.drawingClipboard
                                .features.length;

                        setToolMessage(
                            count === 1
                                ? "Copied 1 feature"
                                : `Copied ${count} features`
                        );
                    }

                    return;
                }

                if (key === "v") {
                    event.preventDefault();

                    pasteFromClipboard();

                    return;
                }

                if (key === "x") {
                    event.preventDefault();

                    cutSelectionToClipboard();

                    return;
                }
            }

            /*
             * File shortcuts.
             *
             * These are the conventional bindings, and they are handled
             * before the tool shortcuts for the same reason the clipboard
             * ones are: a construction in progress must never swallow a
             * file command, and Ctrl+S in the middle of drawing a beam
             * should save the drawing rather than do nothing.
             *
             * They are refused while a field has focus, for the same
             * reason: a user typing "s" into a name field must not
             * trigger a save.
             *
             * Print and Open are deliberately NOT bound to a bare
             * Ctrl+P / Ctrl+O here. Both are intercepted by the browser
             * itself before this handler ever sees them, and a shortcut
             * that sometimes works and sometimes opens the browser's own
             * dialog is worse than one the user reaches through the
             * menu. They are bound to combinations the browser does not
             * claim, and both are on the File menu.
             */
            if (!editable && event.ctrlKey) {
                const key =
                    event.key.toLowerCase();

                if (key === "s") {
                    event.preventDefault();

                    if (event.shiftKey) {
                        FILE_ACTIONS["save-as"]();
                    } else {
                        FILE_ACTIONS.save();
                    }

                    return;
                }

                if (key === "n") {
                    event.preventDefault();

                    FILE_ACTIONS.new();

                    return;
                }

                if (key === "p" && event.shiftKey) {
                    event.preventDefault();

                    FILE_ACTIONS.print();

                    return;
                }
            }

            /*
             * Ctrl+0 is the CAD convention for fitting the drawing,
             * and it is the one view shortcut worth having by muscle
             * memory: it is the key a user reaches for when a zoom
             * has lost the drawing.
             *
             * It is bound to the same function as the Fit button, so
             * it cannot behave differently from what is on screen.
             */
            if (
                !editable &&
                event.ctrlKey &&
                (
                    event.key === "0" ||
                        event.code === "Digit0" ||
                        event.code === "Numpad0"
                )
            ) {
                event.preventDefault();

                fitDrawingToView();

                return;
            }

            if (
                !editable &&
                event.ctrlKey &&
                event.key.toLowerCase() ===
                    "a"
            ) {            event.preventDefault();

                enggDrawingState.clearInteraction(
                    drawingState
                );

                drawingState.selection
                    .boxSelectionIds = [];

                drawingState.selection
                    .hoveredObjectId = null;

                enggDrawingState.setActiveTool(
                    drawingState,
                    "select"
                );

                enggDrawingState.selectObjects(
                    drawingState,
                    drawingState.objects.map(
                        object =>
                            object.id
                    )
                );

                setToolMessage(
                    "All components selected"
                );

                renderEngineeringTools(
                    activeCategory()
                );

                renderProperties();
                renderCurrentDrawing();

                return;
            }

            /*
             * FORMAT SOURCE, FROM ANYWHERE.
             *
             * Ctrl+Shift+F is not a browser binding and not a text-editing
             * binding, so it works with the editor focused - which is where the
             * student is when they want it. It is not conditional on a
             * construction being idle: formatting the text cannot disturb a
             * drawing in progress, because it changes no statement.
             */
            if (
                event.ctrlKey &&
                event.shiftKey &&
                event.key.toLowerCase() ===
                    "f"
            ) {
                event.preventDefault();

                formatDrawingSource();

                return;
            }

            /*
             * D changes WHAT a dimension measures.
             *
             * Handled only while a dimension is armed, so it never
             * shadows D for anything else. Tab is accepted as well because
             * cycling a choice is what Tab means everywhere else in the
             * application, and a student should not have to discover a
             * second key.
             */
            if (
                (event.key === "d" ||
                    event.key === "D" ||
                    event.key === "Tab") &&
                (drawingState.interaction
                    .dimensionRefs?.length ||
                    drawingState.interaction
                        .annotationKind)
            ) {
                event.preventDefault();

                if (
                    drawingState.interaction
                        .annotationKind
                ) {
                    cycleAnnotationKind();
                } else {
                    cycleDimensionChoice();
                }

                return;
            }

            /*
             * ========================================================
             * ESCAPE: ONE PATH, IN A FIXED ORDER
             * ========================================================
             *
             * Escape means "cancel what is in progress", and what counts as
             * "in progress" depends on how far the student got. Rather than
             * adding a branch per tool as each one is built - which is how a
             * tool added tomorrow ends up with no Escape at all - the order is
             * stated once here:
             *
             *   1. A DIALOG closes first. The note and plot editors preview the
             *      student's half-typed text or equations onto the sheet, so they
             *      own the key while they are open.
             *   2. AN IN-PROGRESS CONSTRUCTION is discarded next - a truss, a
             *      pipe leg, an elbow, a half-built shape.
             *   3. THE TOOL ITSELF is then cancelled, which returns to Select.
             *
             * Steps 2 and 3 are the SAME cancellation for every tool: a
             * construction that keeps temporary state registers a rollback, and
             * `cancelInteraction()` clears the interaction, the preview, the
             * popups and the tool. There is deliberately no per-section rule.
             */
            if (
                event.key ===
                "Escape"
            ) {
                event.preventDefault();

                closeCoordinateSystemMenu();

                /*
                 * A DIALOG GOES FIRST. The editors hold the keyboard while they
                 * are open - they preview the student's half-typed equations or
                 * their in-progress strokes onto the sheet - so Escape has to
                 * close them before anything on the canvas is considered, or
                 * they would sit there stranded with nothing to cancel behind
                 * them.
                 *
                 * THE CREATION DIMENSION POPUP IS ONE OF THESE. It is a dialog
                 * for exactly the same reason the others are: it is the last
                 * step of building a feature, it owns Enter and Escape while it
                 * is open, and nothing on the canvas may act behind its back.
                 *
                 * THE SKETCH EDITOR IS ONE OF THEM, and it is offered FIRST.
                 * It consumes a first Escape to abandon an unfinished stroke or
                 * erase - which is what the student almost always means when
                 * they press it mid-drawing - and only closes on a second one.
                 * Offering the plot editor first would close the wrong dialog.
                 *
                 * Each returns true only if it actually consumed the key, so a
                 * dialog that is not open falls through rather than swallowing
                 * the Escape the canvas needs.
                 */

                if (
                    enggSketchEditor?.handleEscape?.()
                ) {
                    return;
                }

                /*
                 * A SKETCH WAITING TO BE PLACED IS CANCELLED NEXT.
                 *
                 * It is not a dialog - the editor has already closed - but it
                 * is an unfinished operation, and Escape is what abandons one.
                 * The placement preview goes, the tool returns to Select, and
                 * nothing is committed: the student asked to stop, and stopping
                 * means stopping.
                 */
                if (
                    enggPlacementSession?.cancelPlacement?.()
                ) {
                    return;
                }

                /*
                 * THE NOTE EDITOR ESCAPES TOO. It is the same kind of
                 * dialog as the others - it owns Escape while it is
                 * open - so it is offered the key the same way, before
                 * the plot editor.
                 */
                if (
                    enggNoteEditor?.handleEscape?.()
                ) {
                    return;
                }

                if (
                    enggPlotEditor?.handleEscape?.()
                ) {
                    return;
                }

                /*
                 * THE INLINE EQUATION EDITOR OWNS ESCAPE WHILE IT IS OPEN.
                 *
                 * It is anchored to the drawing and previews the mathematics
                 * onto the sheet, so it is a dialog in exactly the sense the
                 * others are - and Escape must close it before anything on the
                 * canvas is considered.
                 */
                if (
                    enggMathEquationEditor?.closeEquationEditor?.()
                ) {
                    return;
                }

                /*
                 * A MATH STROKE IN PROGRESS IS THROWN AWAY, and the tool stays
                 * armed - the same two-step rule every other construction
                 * follows. Nothing was written to the document, so dropping the
                 * session is the rollback.
                 */
                if (
                    enggMathSketch?.cancelMathStroke?.()
                ) {
                    editorState.creationDrag = null;

                    renderCurrentDrawing();

                    return;
                }

                /*
                 * A truss in progress is the one operation that is
                 * explicitly reversible mid-way: Esc throws the
                 * whole construction away, including the automatic
                 * cleanup, so the drawing the student made before
                 * pressing Enter is still what they get back.
                 *
                 * THE TOOL IS LEFT ARMED: what Escape discards is the
                 * CONSTRUCTION, not the tool. Pressing Escape again, or clicking
                 * empty canvas, is what returns to Select - the same two-step
                 * rule every other construction follows.
                 */
                if (
                    drawingState.interaction
                        .phase ===
                        "truss-construct"
                ) {
                    cancelTrussConstruction();
                    return;
                }

                /*
                 * A PIPE / DUCT LEG IN PROGRESS IS THROWN AWAY THE SAME WAY.
                 *
                 * The leg being dragged is temporary state, so Escape leaves
                 * no ghost geometry, no orphaned elbow and no half-built path -
                 * nothing has been written to the document until the release.
                 * That is the same guarantee the Truss makes, reached through
                 * the same key.
                 */
                if (
                    drawingState.interaction.phase === ROUTE_PHASE ||
                    drawingState.interaction.fluidsTool === "pipe-duct"
                ) {
                    editorState.creationDrag = null;

                    cancelRouteConstruction();
                    return;
                }

                /*
                 * THE SAME GUARANTEE FOR AN ELBOW: nothing is written until
                 * the release, so Escape only drops the fitting being dragged.
                 * The tool stays armed for the next fitting, as above.
                 */
                if (
                    drawingState.interaction.phase === ELBOW_PHASE ||
                    drawingState.interaction.fluidsTool === "elbow"
                ) {
                    editorState.creationDrag = null;

                    cancelElbowConstruction();
                    return;
                }

                cancelInteraction();

                return;
            }

            /*
             * Typing wins over every shortcut.
             *
             * This is checked BEFORE anything that reacts to Enter,
             * because Enter is also the key that finishes a
             * construction and clears a selection. An annotation
             * being typed, a dimension's value being entered, a
             * sheet being renamed, a Features-panel field being
             * edited - in all of them Enter belongs to the text, and
             * a construction finishing itself mid-sentence is a
             * corruption rather than a convenience.
             *
             * THE CREATION DIMENSION FIELD IS SUCH A FIELD. Enter there
             * confirms the size and commits the feature, and the popup
             * is not a form input as far as this document is concerned
             * - `editable` is decided from the EVENT TARGET, and the
             * popup's input is not one of the elements that check
             * recognises. Without the test below, the very Enter that
             * confirmed "500 mm" carried on into "finish the
             * construction", which then ran a DESELECT on the feature
             * that had just been created, and the Features panel
             * reverted to the tree - so the value the student had
             * entered appeared to vanish the moment they confirmed it.
             *
             * The cost of this ordering is that Enter cannot finish
             * a construction while a field happens to have focus.
             * That is the right trade: the user is typing, and
             * clicking the canvas is how they hand focus back.
             */
            if (
                editable
            ) {
                return;
            }

            /*
             * Enter means "done" for anything being built.
             *
             * Previously only a truss and a distributed load
             * honoured it, so a student half-way through a polyline,
             * a polygon, a coordinate system or a distributed load
             * had no single key that said "commit this and stop".
             * Every other construction had to be finished by a
             * click on some particular spot, which meant knowing
             * where that spot was.
             *
             * So this is now one rule, not a list of rules: if a
             * construction is running and it can be completed, Enter
             * completes it and the drawing returns to its normal
             * resting state.
             *
             * The finishers are asked whether they can complete,
             * and one that cannot (a truss with too few members, a
             * polygon with no points yet) is simply left alone.
             * Refusing is better than committing something the
             * student did not mean, and better than silently
             * cancelling: nothing happens and the construction is
             * still there to carry on with.
             *
             * After that, Enter on a feature that was just created
             * and is still selected is a DESELECT. A feature stays
             * selected after it is drawn so the next click has
             * something to refer to, and that is a useful state -
             * but it means the drawing frequently opens with
             * something highlighted. Enter says "I can see it, I
             * accept it" without touching it. It never moves,
             * edits or recreates anything.
             */
            if (event.key === "Enter") {
                const finished = finishActiveConstruction();

                if (finished) {
                    event.preventDefault();
                    return;
                }

                /*
                 * ENTER ON AN IDLE CANVAS PLACES A TEXT NODE - IN ANNOTATE.
                 *
                 * A student writing beside a drawing should not have to change
                 * tool to add a line of text. The node is created empty at the
                 * pointer's last place on the sheet and its box is opened on the
                 * canvas - the SAME node and the SAME editor the Note tool
                 * creates and opens (see `beginTextNodeAt`).
                 *
                 * INDEPENDENT TEXT IS ANNOTATE'S (and Math's; see
                 * `text-tools.js`). A Geometry, Statics or Fluids constructor
                 * has no text tool to reach, so this key does not conjure one
                 * there: the student opens Annotate to write. The refusal is
                 * silent rather than a message, because the key is also the
                 * one that deselects just below.
                 *
                 * ONLY WHEN NOTHING ELSE WANTS THE KEY: a running construction
                 * is completed first, and a selected note is written into (or
                 * deselected) before a new one is made.
                 */
                if (
                    !editorState.modifySession &&
                    !editorState.pendingPlacement &&
                    categoryAllowsText(activeCategory())
                ) {
                    const selectedNote = activeTextNode();

                    if (selectedNote) {
                        event.preventDefault();
                        openNoteEditorFor(selectedNote);
                        return;
                    }

                    const at = pointerPlacementPoint();

                    if (at && beginTextNodeAt(at)) {
                        event.preventDefault();
                        return;
                    }
                }

                if (deselectIfJustCreated()) {
                    event.preventDefault();
                    return;
                }
            }

            /*
             * BACKSPACE TAKES THE LAST VERTEX BACK WHILE A POLYGON IS DRAWN.
             *
             * This is the undo of "where was my last corner", and it is
             * checked BEFORE the delete branch below because in this state
             * Backspace must not delete a selected feature - a student
             * placing vertices is correcting the shape, not the drawing.
             * The construction's own points are the only thing it touches,
             * and it consumes the key only when there was a vertex to take
             * back, so Backspace with nothing placed still behaves as it
             * always has.
             */
            if (
                event.key === "Backspace" &&
                drawingState.activeTool === "freeform-polygon" &&
                removeLastFreeformVertex()
            ) {
                event.preventDefault();
                return;
            }

            /*
             * ========================================================
             * THE ARROW KEYS MOVE THE SELECTION
             * ========================================================
             *
             * One step in the requested direction, through the shared
             * movement system - which decides what the step means for each
             * feature (free, attached, fixed, derived) rather than the key
             * deciding it here. See arrow-movement.js.
             *
             * IT IS CHECKED AFTER THE `editable` GUARD ABOVE, so an arrow key
             * while a Features field has focus moves the CARET - typing a
             * value must never nudge the drawing behind the field. And it is
             * refused while a construction is running, because the arrow then
             * belongs to that tool and not to the selection.
             */
            if (
                event.key === "ArrowUp" ||
                event.key === "ArrowDown" ||
                event.key === "ArrowLeft" ||
                event.key === "ArrowRight"
            ) {
                const moving = {
                    ArrowUp: "up",
                    ArrowDown: "down",
                    ArrowLeft: "left",
                    ArrowRight: "right"
                }[event.key];

                if (
                    drawingState.selection.selectedObjectIds
                        .length &&
                    drawingState.interaction.phase === "idle"
                ) {
                    event.preventDefault();

                    nudgeSelection(moving);

                    return;
                }
            }

            /*
             * Delete and Backspace.
             */
            if (
                event.code ===
                    "Delete" ||
                event.key ===
                    "Delete" ||
                event.key ===
                    "Backspace"
            ) {
                /*
                 * Backspace deletes too, because it is the key a
                 * user reaches for by habit, and refusing it while
                 * Delete works makes the tool feel half-finished.
                 *
                 * It is only a shortcut when nothing is selected:
                 * Backspace is the field-editing key, so with a
                 * feature selected it deletes that, and with a value
                 * being typed it is already excluded above.
                 */
                if (
                    event.key ===
                        "Backspace" &&
                    !drawingState.selection
                        .selectedObjectIds.length
                ) {
                    return;
                }

                event.preventDefault();

                deleteSelectedObjects();

                return;
            }

            const shortcut =
                event.key.toUpperCase();

            const tool =
                drawToolDefinitions.find(
                    candidate =>
                        candidate.shortcut ===
                        shortcut
                );

            if (tool) {
                activateTool(
                    tool.id
                );
            }
        }
    );
}
