import { calloutReferenceAt } from "../model/annotations/callout-reference.js";
import { isIndependentTextTool, categoryAllowsText } from "../../../components/layout/toolbar/text-tools.js";
import { activeCategory } from "../../../components/layout/toolbar/tool-menus.js";
/*
 * ========================================================
 * CREATING AN ANNOTATE FEATURE
 * ========================================================
 *
 * One module drives every Annotate tool - Note, Label, Leader, Callout,
 * Arrow, Symbol, Tolerance and Table - so the tools differ only in their
 * KIND and never in how they are made. A Note and a Leader go through the
 * same arming, the same preview, the same snap resolver, the same commit
 * and the same single undo entry; what changes is which fields the commit
 * fills in.
 *
 * TWO INTERACTION STYLES, DECIDED BY THE KIND
 * -------------------------------------------
 * A POINT-PLACED annotation - a note, a symbol, a tolerance, a table - is
 * placed with ONE click. There is no second point, so inventing a drag for
 * it would be a gesture with nothing to say.
 *
 * A GEOMETRIC annotation - a leader, a callout, an arrow - is a start and
 * an end, so it supports BOTH:
 *
 *     click start -> move -> click end        (click-move-click)
 *     press -> drag -> release                (click-drag)
 *
 * The classification is the SAME one the geometry tools use, and it lives
 * in creation-drag.js: the press arms, the first movement past the
 * threshold starts the feature, and the release commits. This module only
 * says which kinds take part (`isGeometricKind`); it does not re-implement
 * the drag.
 *
 * The one thing that had to be decided here is the CLICK-move-click half
 * for a geometric kind: after the first click the tool holds an anchor and
 * the preview follows the cursor, and the second click commits. That is
 * the `annotateStage` below.
 *
 * WHAT IS NEVER WRITTEN UNTIL THE END
 * -----------------------------------
 * Arming and previewing touch only the interaction. The document is
 * written once, on commit, through the ordinary snapshot/add/commit path -
 * so Escape leaves nothing behind, the preview never enters undo history,
 * and one creation is one undoable action.
 */
import enggDrawingState from "../../../shared/model/drawing-state.js";
import enggAnnotate from "../model/annotations/annotate-model.js";
import { resistorGeometryFromDrag } from "../model/thermodynamics/resistor.js";
import { HEAT_TRANSFER_TOOLS, heatTransferTool } from "../model/thermodynamics/heat-transfer.js";
import { renderCurrentDrawing } from "../../../components/layout/workspace/canvas-render.js";
import { drawingState } from "../editor-state.js";
import { renderProperties } from "../../../components/layout/panels/feature-panel.js";
import { hitTestAnnotateTarget } from "../interaction/hit-testing.js";
import { setToolMessage } from "../../../components/layout/toolbar/toolbar-render.js";
import enggFluidsTools from "../model/fluids/fluids-tools.js";

/*
 * The Annotate tools, and the kind each one makes.
 *
 * DERIVED FROM THE MODEL, NOT RESTATED.
 *
 * The eight kinds are already declared once, with their behaviour, in
 * features/annotations/annotate-model.js. Writing the same eight names again
 * here would be a second list to keep in step - and the failure would be
 * silent: a kind added to the model but not to this map would simply have no
 * tool, with nothing to say why.
 *
 * So the tool ids ARE the kind ids, and the map is built from the model's own
 * table. Adding a kind there and a tool to the toolset is then all that is
 * needed; this file cannot fall behind.
 */
export const ANNOTATE_TOOL_KINDS = Object.fromEntries(
  [...Object.keys(enggAnnotate.ANNOTATE_KINDS).map((kind) => [kind, kind]),
    ...Object.keys(HEAT_TRANSFER_TOOLS).map(toolId => [toolId, "arrow"]),
    ["work-arrow", "arrow"], ["electric-work", "arrow"], ["mechanical-work", "arrow"]]
);

const workToolLabels = {
  "electric-work": "Electric Work",
  "mechanical-work": "Mechanical Work"
};

/*
 * ========================================================
 * FLUIDS REUSES THE ANNOTATE KINDS
 * ========================================================
 *
 * The Fluids section's Flow Representation and Fluid Annotations entries are
 * NOT a second annotation system. A Flow Arrow IS the `arrow` kind and a
 * Fluid Property Label IS the `note` kind - the student finds them under
 * Fluids, and what they place is the ordinary Annotate feature, with the
 * ordinary selection, moving, panel, undo and save.
 *
 * The mapping is read FROM the Fluids registry rather than restated here, so
 * a Fluids entry that names a kind cannot disagree with the kind it makes:
 * there is one place that says "Fluid Property Label makes a note", and it is
 * the entry itself.
 */
export function annotateKindFor(toolId) {
  return (
    ANNOTATE_TOOL_KINDS[toolId] ||
    enggFluidsTools.fluidsAnnotateKind(toolId) ||
    null
  );
}

/*
 * Is this one of the Annotate tools?
 *
 * Asked by name, from ONE table, so a tool added to the Annotate toolset
 * and forgotten here is impossible: the two are the same list read twice.
 *
 * A Fluids entry that maps to a kind counts too - it IS an annotate tool in
 * everything but where its button sits - so the click router, the drag router
 * and the preview all reach it through the same predicate.
 */
export function isAnnotateTool(toolId) {
  return Boolean(annotateKindFor(toolId));
}

/*
 * Whether this feature's text is the student's to write.
 *
 * A note, a label, a leader and a callout hold text the student typed, so
 * double-clicking one opens the write box. A symbol renders a library glyph,
 * a tolerance reads its own mode and values, and a table is a grid of cells
 * - none of those is free text, so none of them opens a text editor: they
 * are edited through their own panel rows, which is the honest place for a
 * value that is not a sentence.
 */
export function isEditableAnnotate(object) {
  if (object?.metadata?.thermodynamicsKind === "work-arrow") return true;
  if (!object || object.type !== "annotate") {
    return false;
  }

  return ["note", "label", "leader", "callout"].includes(
    object.annotateKind
  );
}

/*
 * Whether the active Annotate tool places with a single click or takes a
 * start-and-end gesture. The interaction routers ask this rather than
 * listing kinds, so the answer lives with the kind.
 */
export function isGeometricAnnotateTool(toolId) {
  const kind = annotateKindFor(toolId);

  return Boolean(kind) && enggAnnotate.isGeometricKind(kind);
}

/*
 * The instruction an Annotate tool opens with, so the bottom bar says what
 * to do next rather than leaving the previous tool's wording in place.
 */
export function annotateInstruction(toolId) {
  if (toolId === "work-arrow") return "Drag from the arrow tail to where work flows; edit its direction and label in Features";
  if (toolId === "mechanical-work") return "Drag from the shaft end to the fan blades to set size and direction";
  if (toolId === "electric-work") return "Drag diagonally from the lead entry to size the resistor; or click two corners";
  if (workToolLabels[toolId]) {
    return `${workToolLabels[toolId]}: drag from the arrow tail to where the work flows`;
  }
  const heat = heatTransferTool(toolId);
  if (heat) {
    return `${heat.label}: drag from the arrow tail to where the heat flows`;
  }
  const kind = annotateKindFor(toolId);

  if (!kind) {
    return "Specify location";
  }

  if (enggAnnotate.isGeometricKind(kind)) {
    return kind === "arrow"
      ? "Specify arrow start point"
      : "Specify the point to point at";
  }

  return (
    {
      note: "Specify note location",
      label: "Click the point the label refers to",
      symbol: "Specify symbol location",
      tolerance: "Specify tolerance location",
      table: "Specify table location"
    }[kind] || "Specify location"
  );
}

/*
 * The default geometry options for a freshly placed kind.
 *
 * Gathered in one place so the commit below has no per-kind branching
 * beyond this, and so the defaults a new note or table starts with are
 * stated once rather than at each call site.
 */
function defaultsFor(kind) {
  if (kind === "table") {
    return { rows: 3, columns: 3 };
  }

  if (kind === "tolerance") {
    return {
      toleranceMode: "symmetric",
      toleranceValues: { value: 0.1, upper: 0.1, lower: -0.1 }
    };
  }

  return {};
}

/*
 * Commit an Annotate feature from a placement and, for a geometric kind,
 * its two ends.
 *
 * ONE commit path for every kind and both interaction styles, so a leader
 * drawn by dragging and a leader drawn by two clicks produce identical
 * features through identical code - there is no second path for either to
 * drift onto.
 */
export function commitAnnotate(options) {
  const kind = options.kind;

  if (!kind) {
    return null;
  }

  /*
   * INDEPENDENT TEXT IS WRITTEN IN ANNOTATE (OR MATH / ANALYSIS) - see
   * `text-tools.js`. This is the same rule the toolbar, the activation layer,
   * the Insert menu and the Enter key obey, enforced at the ONE place every
   * annotation is actually committed, so a saved shortcut, an automation call
   * or a leftover handler cannot create an unregistered text object in a
   * toolset that does not draw text.
   *
   * THE ARMED TOOL COUNTS. A text tool can only be armed in Annotate or
   * Math / Analysis (the activation layer refuses it elsewhere), so an armed
   * `note` is proof the student is in a category that writes - and the tool's
   * own click path must keep working. What is refused is a text object being
   * committed while some OTHER toolset's tool is running.
   *
   * Engineering text - a dimension's value, a force's magnitude, a beam's name -
   * is not this path and is untouched.
   */
  if (
    isIndependentTextTool(kind) &&
    !categoryAllowsText(activeCategory()) &&
    !isIndependentTextTool(drawingState.activeTool)
  ) {
    setToolMessage("Text is written with the Annotate tools");

    return null;
  }

  const previousObjects =
    enggDrawingState.snapshotDrawing(drawingState);

  /*
   * A LABEL'S NAME COMES FROM THE DRAWING-WIDE A..Z SEQUENCE.
   *
   * Not from the type numbering `addObject` applies by default - that would
   * call it "Label 1". The sequence is read from the LIVE DRAWING STATE, so it
   * is continuous across the whole sheet and the next free letter is taken (see
   * `nextLabelName`). Every other kind keeps its ordinary numbered name.
   */
  const labelName =
    kind === "label" ? enggAnnotate.nextLabelName(drawingState) : undefined;

  const object =
    enggDrawingState.geometryFactories.annotate({
      /*
       * THE DOCUMENT, so the new object takes the quick-access DEFAULT SIZE -
       * the same size the control shows with nothing selected. It is a separate
       * key the factory reads (recognised by its `objects` list), not a spread of
       * the document, so it cannot overwrite any annotate option the tool stated.
       */
      document: drawingState,

      kind,
      text: options.text,
      position: options.position,
      start: options.start,
      end: options.end,

      /*
       * ========================================================
       * A LABEL'S TWO CLICKS ARE ITS ANCHOR AND ITS TEXT
       * ========================================================
       *
       * The first click is the point on the drawing the label names (snapped by
       * the shared snapping system), the second is where the words sit, and the
       * pen runs between them. `start` stores the anchor, `position`/`end` the
       * text - the SAME fields a leader uses for its two ends - so the renderer,
       * the handles, the source writer and the leader drawing all read one pair
       * of points and cannot disagree about them.
       *
       * Both are still editable independently afterwards: the text handle moves
       * the words, the anchor handle moves what the label marks.
       */
      anchor:
        kind === "label"
          ? options.start || options.position
          : null,

      /*
       * A CHOSEN SYMBOL, when the caller supplied one - the Symbol tool's picker
       * passes it here. The model supplies "datum" otherwise, so a symbol
       * added by any other route still has a glyph.
       */
      symbolId: options.symbolId || undefined,

      targetFeatureId: options.targetFeatureId,
      ...defaultsFor(kind),

      /*
       * THE CHOSEN TABLE SIZE WINS OVER THE DEFAULT.
       *
       * Placed AFTER the defaults spread, so the grid picker's rows and columns
       * replace the 3x3 that `defaultsFor` supplies - a `rows: undefined` from a
       * caller that did not choose leaves the default in place.
       */

      ...(Number.isFinite(Number(options.rows)) &&
      Number.isFinite(Number(options.columns))
        ? { rows: options.rows, columns: options.columns }
        : {}),

      name: labelName
    });

  /*
   * A NOTE IS WRITTEN AFTER IT IS PLACED.
   *
   * It starts EMPTY on purpose - the student has not typed anything yet -
   * and the panel's text field is where it gets written. Committing it
   * with placeholder text would put a word on the drawing that the student
   * never chose.
   */
  if (kind === "note") {
    object.text = "";
  }
  if (kind === "callout") {
    if (!String(options.text || "").trim()) {
      const numbers = drawingState.objects.filter(item => item.annotateKind === "callout")
        .map(item => Number(item.text)).filter(Number.isFinite);
      object.text = String(Math.max(0, ...numbers) + 1);
    }
    object.anchorRef = calloutReferenceAt(options.start, drawingState, options.targetFeatureId);
    object.targetFeatureId = object.anchorRef?.featureId || null;
  }

  /*
   * A LABEL STARTS CARRYING ITS OWN NAME.
   *
   * The A..Z sequence letter IS the label's content, so it is seeded as the
   * text. The student may overwrite it through the editor, exactly as before -
   * the name is only the starting content, not a lock.
   */
  if (kind === "label" && labelName) {
    object.text = labelName;
  }

  /*
   * ========================================================
   * A LABEL BELONGS TO THE FEATURE IT NAMES
   * ========================================================
   *
   * The anchor click decided WHAT the label is about (`targetFeatureId`, from
   * the shared hit test). A parented object must ALSO record that as
   * `parentId`, which is the field the Objects tree nests children under and
   * the one the selection and transform code follows: move or rotate the parent
   * and its children come with it. The label's anchor then rides on the parent
   * by construction - its `position` is stored relative to the parent's own
   * frame whenever the parent has one (see the anchor sync in
   * `annotate-anchor.js`), so it keeps pointing at the same place on the body.
   *
   * A label dropped on empty space keeps no parent: there is no feature to
   * belong to, and inventing one would put it under a body it does not name.
   */
  if (kind === "label" && object.targetFeatureId) {
    const belongsTo = drawingState.objects.find(
      (candidate) => candidate.id === object.targetFeatureId,
    );

    if (belongsTo && belongsTo.id !== object.id) {
      object.parentId = belongsTo.id;
    }
  }

  const heat = kind === "arrow" && heatTransferTool(drawingState.activeTool);
  if (kind === "arrow" && drawingState.activeTool === "work-arrow") {
    object.name = "Work Arrow";
    object.text = "W in";
    object.style = { ...object.style, stroke: "#dc2626", align: "center" };
    object.metadata = { ...object.metadata, thermodynamicsKind: "work-arrow", workDirection: "in", mathSymbol: "W", mathSubscript: "in" };
    const start = object.geometry.start, end = object.geometry.end;
    if (start && end) {
      const dx = end.x - start.x, dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const gap = Math.min(1.5, length * 0.045) + 16 / (enggDrawingState.BASE_PIXELS_PER_UNIT * drawingState.camera.zoom);
      object.geometry.position = { x: (start.x + end.x) / 2 - dy / length * gap, y: (start.y + end.y) / 2 + dx / length * gap };
    }
  }
  const workLabel = kind === "arrow" && workToolLabels[drawingState.activeTool];
  if (workLabel) {
    if (drawingState.activeTool === "electric-work" && options.start && options.end) {
      Object.assign(object.geometry, resistorGeometryFromDrag(options.start, options.end));
    }
    object.name = drawingState.activeTool === "electric-work" ? "Resistor" : "Fan";
    object.metadata = { ...object.metadata, thermodynamicsKind: drawingState.activeTool };
  }
  if (heat) {
    object.name = heat.label;
    object.style.stroke = heat.colour;
    object.metadata = { ...object.metadata, thermodynamicsKind: drawingState.activeTool };
  }

  /*
   * WHERE THE WORDS GO, in drawing units. A note is placed at a point; a leader
   * or a callout writes at the far end of its pen; a LABEL writes at its second
   * click, the text position. Both are the model's own positions, so the prompt
   * and the committed text agree.
   */
  const nodePoint =
    kind === "leader" || kind === "callout" || kind === "label"
      ? options.end || options.position
      : options.position;

  enggDrawingState.addObject(drawingState, object);

  enggDrawingState.commitDrawingChange(
    drawingState,
    previousObjects
  );

  enggDrawingState.clearInteraction(drawingState);

  enggDrawingState.selectObject(drawingState, object.id);

  setToolMessage(object.metadata?.thermodynamicsKind === "work-arrow"
    ? "Work arrow placed - edit Direction and Text in Features"
    : heat ? `${heat.label} arrow placed` : workLabel ? `${object.name} placed` : annotatePlacedMessage(kind));

  renderProperties();
  renderCurrentDrawing();

  /*
   * ========================================================
   * A WRITTEN ANNOTATION OPENS ITS EDITOR AS IT IS PLACED
   * ========================================================
   *
   * A note, a label, a leader and a callout are the student's own WORDS, so
   * placing one and then having to go and find its text is a step that exists
   * for no reason: the student has just said where it goes. The editor is
   * therefore opened at once, on the feature just created.
   *
   * IT IS THE SAME EDITOR a double-click opens - `openNoteEditorFor` - so there
   * is one write box for the whole application and both routes into it behave
   * identically. Imported LAZILY because canvas-click.js already reaches the
   * annotate layer, and a static import here would close that loop at load
   * time.
   *
   * The feature is committed BEFORE this runs, so the node has a stable id and
   * is on the sheet while its box is open. Cancelling a NEW, never-written note
   * removes it again (it was placed by mistake); cancelling an edit of existing
   * text restores the text. See `openNoteEditorFor`.
   *
   * THE CLICK IS THE NODE. The editor is the inline prompt, so it is handed the
   * point the student placed the feature at (`nodePoint`) and opens beside that
   * node - with the feature itself drawn on the sheet behind it. It is the same
   * point the model stored, not a screen position, so a later zoom or pan cannot
   * move where the text ends up.
   */
  if (isEditableAnnotate(object) && object.metadata?.thermodynamicsKind !== "work-arrow") {
    /*
     * THE LIVE OBJECT, NOT THE FACTORY'S COPY.
     *
     * `addObject` may store a COPY - it renames and numbers the feature before
     * it inserts it - so the object this function still holds is not
     * necessarily the one in the document. The editor looks its feature up in
     * the drawing to write to it and to place its box, so it is handed the
     * STORED object, found by the stable id. Without this the box was opened on
     * an object the model had never heard of and silently refused to appear.
     */
    const stored =
      drawingState.objects.find((candidate) => candidate.id === object.id) || object;

    openPlacedTextEditor(stored, nodePoint);
  }

  return object;
}

/**
 * Say that a symbol was placed, and KEEP THE TOOL ARMED.
 *
 * The Symbol tool used to hand back to Select after one placement. Every tool
 * in DAETUM ends on a deliberate act - a click on empty canvas, its own button,
 * Escape, or another tool - and placing a feature is not one of them, so a
 * second symbol is placed by the same click that placed the first.
 *
 * THE NAME IS KEPT FOR ITS CALL SITES, not because it returns to Select: it
 * does not, and has not since the tool was made persistent. Renaming it would
 * touch every caller for no behaviour change.
 */
function returnToSelect() {
  setToolMessage("Symbol placed - pick the next symbol to place");

  renderCurrentDrawing();
}

/**
 * Open the on-canvas write box for a just-placed annotation.
 *
 * THE MODULE CYCLE STAYS OPEN, AND THE CALL IS NEVER ONE STEP LATE.
 *
 * `canvas-click.js` already imports this module, so importing it back at the
 * top would close the loop at load time. Instead the module is loaded lazily
 * ONCE, and its function reference is COPIED out and used directly - an ESM
 * namespace object is live and may be inspected before it is initialised, so
 * reading `canvasClickModule.openNoteEditorFor` can be undefined even when the
 * module is fully loaded. The copy cannot be.
 */
let openNoteEditorFor = null;

void import("../interaction/canvas-click.js").then((module) => {
  openNoteEditorFor = module.openNoteEditorFor || null;
});

function openPlacedTextEditor(object, nodePoint) {
  if (openNoteEditorFor) {
    openNoteEditorFor(object, nodePoint);

    return;
  }

  void import("../interaction/canvas-click.js").then((module) => {
    openNoteEditorFor = module.openNoteEditorFor || null;

    openNoteEditorFor?.(object, nodePoint);
  });
}

/*
 * ========================================================
 * ENTER NO LONGER PLACES TEXT
 * ========================================================
 *
 * Enter on an idle canvas used to create a note node here and open its editor.
 * That made the key that finishes a construction, accepts a selection and
 * commits a field ALSO conjure a note, so a stray Enter left an empty node on
 * the sheet. Text has one way in now - the Note tool, or a double-click on a
 * note - and nothing calls a placement from the keyboard.
 */

function annotatePlacedMessage(kind) {
  return (
    {
      note: "Type your note on canvas — Enter finishes; Shift+Enter adds a line",
      label: "Label placed - it will follow its feature",
      leader: "Leader placed",
      callout: "Callout placed",
      arrow: "Arrow placed",
      symbol: "Symbol placed",
      tolerance: "Tolerance placed",
      table: "Table placed - edit its cells in the panel"
    }[kind] || "Annotation placed"
  );
}

/*
 * ========================================================
 * A CLICK WHILE AN ANNOTATE TOOL IS ACTIVE
 * ========================================================
 *
 * Two shapes of tool, two shapes of click sequence:
 *
 * POINT-PLACED (note, symbol, tolerance, table)
 *     one click places it. Before that, a hover only previews.
 *
 * GEOMETRIC (leader, callout, arrow)
 *     click one sets the anchor and arms the preview;
 *     click two commits. Click one on empty space still sets
 *     the anchor, because an arrow genuinely may point from
 *     nowhere to nowhere - it is a free mark.
 *
 * A TARGETED kind (label, leader, callout, tolerance) records the feature
 * under the click so the annotation is ASSOCIATED with it. The association
 * is by feature id from the shared hit test, never by position, so it
 * survives the feature moving.
 */
export function handleAnnotateClick(resolution) {
  const toolId = drawingState.activeTool;
  const kind = annotateKindFor(toolId);

  if (!kind) {
    return false;
  }

  const point =
    resolution?.effectiveConstructionPoint ||
    resolution?.rawPointerPoint;

  if (!point) {
    return false;
  }

  const interaction = drawingState.interaction;

  /*
   * ASKED ONCE. The kind decides both whether this is a two-ended mark and
   * whether it attaches to a feature, and both questions are asked of the
   * same table - so they are answered together here rather than re-derived at
   * each branch below.
   */
  const geometric = enggAnnotate.isGeometricKind(kind);

  const here = { x: point.x, y: point.y };

  /*
   * A GEOMETRIC KIND WHOSE ANCHOR IS ALREADY SET: this click commits it.
   * The anchor was chosen on the previous click and the preview has been
   * following the cursor since. The target is carried over from the anchor -
   * NOT re-picked - because the second click is answered where the TEXT goes,
   * which is very often not on the feature that was pointed at.
   */
  if (geometric && interaction.annotateStage === "anchor" && interaction.annotateStart) {
    commitAnnotate({
      kind,
      start: interaction.annotateStart,
      end: here,
      targetFeatureId: interaction.annotateTarget || null
    });

    return true;
  }

  /*
   * A POINT-PLACED KIND commits on its single click, at the click point.
   */
  if (!geometric) {
    /*
     * ========================================================
     * SYMBOL: CHOOSE FROM THE LIBRARY, THEN PLACE
     * ========================================================
     *
     * The symbol is chosen from the searchable library FIRST - so the student
     * sees the glyph before committing to it - and the choice is held on the
     * interaction (`annotateSymbolId`) until the placement click.
     *
     * A first click with nothing chosen OPENS THE PICKER rather than placing the
     * default; once a symbol is chosen, the next click PLACES it. The tool then
     * STAYS ARMED, exactly as every other creation tool does: the choice is spent
     * with the placement, so the next click opens the picker again and the student
     * can place a second symbol without re-arming the tool. Escape, empty canvas
     * or another tool ends it.
     */
    if (kind === "symbol") {
      const chosen = interaction.annotateSymbolId;

      if (!chosen) {
        void import("../../../shared/ui/editors/symbol-picker.js").then((module) => {
          module.default?.open({
            onPick: (symbolId) => {
              enggDrawingState.setInteraction(drawingState, {
                annotateSymbolId: symbolId
              });

              setToolMessage(
                "Symbol chosen - click the canvas to place it"
              );

              renderCurrentDrawing();
            },

            onCancel: () => {
              setToolMessage(annotateInstruction(drawingState.activeTool));
            }
          });
        });

        return true;
      }

      commitAnnotate({
        kind,
        position: here,
        symbolId: chosen,
        targetFeatureId: null
      });

      /*
       * THE CHOICE IS SPENT WITH THE PLACEMENT, THE TOOL IS NOT. Clearing the
       * symbol means the next click opens the picker rather than silently
       * placing the same glyph again - which is what keeps a stray click from
       * placing a second symbol without the student choosing one.
       */
      enggDrawingState.setInteraction(drawingState, {
        annotateSymbolId: null
      });

      returnToSelect();

      return true;
    }

    if (kind === "table") {
      /*
       * The table's SHAPE is chosen first, from the grid picker, and held on the
       * interaction until the placement click - exactly as the symbol's choice
       * is. The grid is a real preview, so what is placed is what was chosen.
       */
      const chosen = interaction.annotateTableSize;

      if (!chosen) {
        void import("../../../shared/ui/editors/table-picker.js").then((module) => {
          module.default?.open({
            onPick: ({ rows, columns }) => {
              enggDrawingState.setInteraction(drawingState, {
                annotateTableSize: { rows, columns }
              });

              setToolMessage(
                `Table ${rows} x ${columns} - click the canvas to place it`
              );

              renderCurrentDrawing();
            },

            onCancel: () => {
              setToolMessage(annotateInstruction(drawingState.activeTool));
            }
          });
        });

        return true;
      }

      commitAnnotate({
        kind,
        position: here,
        rows: chosen.rows,
        columns: chosen.columns,
        targetFeatureId: null
      });

      enggDrawingState.setInteraction(drawingState, {
        annotateTableSize: null
      });

      return true;
    }

    commitAnnotate({
      kind,
      position: here,
      targetFeatureId: targetFor(kind, point)
    });

    return true;
  }

  /*
   * A GEOMETRIC KIND'S FIRST CLICK: set the anchor and wait. The preview
   * is drawn from this anchor to the cursor by the preview module, so the
   * student sees the leader or arrow before they commit it.
   */
  beginAnnotateAnchor({
    kind,
    point,
    targetFeatureId: targetFor(kind, point)
  });

  return true;
}

/*
 * The feature a targeted kind is about, from the shared hit test.
 *
 * `null` is a normal answer: a leader or callout may point at empty space,
 * and a label is the only one that insists on a target (checked at its
 * creation, not here). Resolved by feature id, so the annotation follows
 * the feature rather than the pixel.
 */
function targetFor(kind, point) {
  if (!enggAnnotate.ANNOTATE_KINDS[kind]?.targeted) {
    return null;
  }

  const target = hitTestAnnotateTarget(point);

  return target ? target.id : null;
}

/*
 * Hold the first end of a geometric annotation and wait for the second.
 *
 * Written to the INTERACTION, so nothing is in the document yet and Escape
 * abandons it with nothing to clean up.
 */
export function beginAnnotateAnchor({ kind, point, targetFeatureId }) {
  enggDrawingState.setInteraction(drawingState, {
    annotateStage: "anchor",
    annotateKind: kind,
    annotateStart: { x: point.x, y: point.y },
    annotateEnd: { x: point.x, y: point.y },
    annotateTarget: targetFeatureId || null
  });

  setToolMessage(
    kind === "label"
      ? "Move to place the label text, click to confirm, Esc to cancel"
      : drawingState.activeTool === "electric-work"
      ? "Move to set resistor width and height, click to place; Esc cancels"
      : drawingState.activeTool === "mechanical-work"
      ? "Move to size the fan, click to place; Esc cancels"
      : kind === "arrow"
      ? "Specify arrow endpoint"
      : "Move to place the text, click to confirm, Esc to cancel"
  );

  renderCurrentDrawing();
}

/*
 * Update the live end of an armed geometric annotation as the cursor
 * moves.
 *
 * Called from the pointer-move pipeline. Writes to the interaction only -
 * a per-frame cursor position is not a document change and must not become
 * a history entry.
 */
export function updateAnnotateAnchorPreview(resolution) {
  const interaction = drawingState.interaction;

  if (
    interaction.annotateStage !== "anchor" ||
    !interaction.annotateStart
  ) {
    return false;
  }

  const point = resolution?.effectiveConstructionPoint;

  if (!point) {
    return false;
  }

  interaction.annotateEnd = { x: point.x, y: point.y };

  return true;
}

/*
 * Complete an armed geometric annotation at a point.
 *
 * The DRAG path arrives here on release - the same function the second
 * click reaches - so both interaction styles commit through one call and
 * cannot produce different geometry.
 */
export function completeAnnotateAt(point) {
  const interaction = drawingState.interaction;

  if (
    interaction.annotateStage !== "anchor" ||
    !interaction.annotateStart
  ) {
    return false;
  }

  const kind = interaction.annotateKind;

  const start = interaction.annotateStart;
  const targetFeatureId = interaction.annotateTarget || null;

  /*
   * THE START OF THE ANCHOR IS THE ANNOTATION'S OWN POINT FOR A KIND THAT
   * IS NOT GEOMETRIC AFTER ALL - which cannot happen, but is guarded so a
   * future kind cannot route itself here and commit a two-ended feature it
   * does not have.
   */
  if (!enggAnnotate.isGeometricKind(kind)) {
    return false;
  }

  commitAnnotate({
    kind,
    start,
    end: { x: point.x, y: point.y },
    targetFeatureId
  });

  return true;
}

/*
 * The creation options a DRAG has established, so creation-drag.js can
 * hand its press and release points to the ONE commit above.
 *
 * A drag begins the anchor on its press and completes on its release; the
 * two halves are `beginAnnotateAnchor` and `completeAnnotateAt` above.
 * This exists so the drag module does not need to know the shape of the
 * interaction - it only knows "this tool takes a start and an end".
 */
export function beginAnnotateDragAnchor(point, targetFeatureId) {
  const kind = annotateKindFor(drawingState.activeTool);

  if (!kind || !enggAnnotate.isGeometricKind(kind)) {
    return false;
  }

  beginAnnotateAnchor({
    kind,
    point,
    targetFeatureId: targetFeatureId || null
  });

  return true;
}

/*
 * Cancel an armed annotation without creating anything.
 */
export function cancelAnnotateAnchor() {
  const interaction = drawingState.interaction;

  if (!interaction.annotateStage) {
    return false;
  }

  enggDrawingState.clearInteraction(drawingState);

  return true;
}

const enggAnnotateCreation = {
  ANNOTATE_TOOL_KINDS,
  isAnnotateTool,
  annotateKindFor,
  isGeometricAnnotateTool,
  annotateInstruction,
  handleAnnotateClick,
  beginAnnotateAnchor,
  beginAnnotateDragAnchor,
  updateAnnotateAnchorPreview,
  completeAnnotateAt,
  commitAnnotate,
  cancelAnnotateAnchor
};

export default enggAnnotateCreation;
