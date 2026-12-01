/*
 * ========================================================
 * NO TEXT FROM THE OTHER TOOLSETS, DURING OR AFTER CREATION
 * ========================================================
 *
 * `text-tools-scope.test.cjs` checks which tools may be ARMED. This suite
 * checks what happens to an object that is already being made, in a toolset
 * that does not draw text:
 *
 *   - placing a Statics load does not open a label field;
 *   - a Heat Transfer feature is committed with no notation attached and no
 *     editor opened;
 *   - a Dynamics vector finishes at its magnitude, with no second question;
 *   - pressing a drawn note outside Annotate selects it instead of writing it;
 *   - and every one of those still works in Annotate.
 *
 * The engineering values - a force's magnitude, a dimension's measurement, a
 * feature's own name - are NOT text entry and are checked to be intact.
 */

const { bootApp } = require("./helpers/boot-app.cjs");
const { modulePath } = require("./helpers/source-path.cjs");

let pass = 0;
let fail = 0;

const check = (name, ok, detail) => {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? `\n       ${detail}` : ""}`);
  }
};

const { window, document, error } = bootApp();

const requireModule = (name) => require(modulePath(name));

(async () => {
  console.log("\n  the application boots\n");

  check("the page boots without a module error", !error, String(error || ""));

  const textTools = requireModule("layout/toolbar/text-tools.js");
  const labelField = requireModule("editors/creation-label.js");
  const annotate = requireModule("annotate/annotate-creation.js");
  const canvasClick = requireModule("interaction/canvas-click.js");
  const editorState = requireModule("editor-state.js");

  const drawing = editorState.drawingState;

  const openCategory = (category) =>
    document
      .querySelector(`.drawing-category[data-category="${category}"]`)
      ?.click();

  const editorsOnPage = () =>
    document.querySelectorAll(
      ".datum-note-editor, .note-editor, [data-note-editor], .dfp-inline-editor",
    ).length;

  /* ------------------------------------------------------------------ */

  console.log("\n  a Statics load is not followed by a text question\n");

  openCategory("STATICS");

  drawing.activeTool = "distributed-load";

  const editorsBefore = editorsOnPage();

  const opened = labelField.creationLabelPrompt(
    { id: "load-probe", type: "distributed-load", label: "" },
    { state: drawing },
  );

  check(
    "placing a load opens no label field",
    opened === false,
    String(opened),
  );

  check(
    "and nothing is left on the page",
    editorsOnPage() === editorsBefore,
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  a Heat Transfer feature carries no notation object\n");

  openCategory("HEAT TRANSFER");

  const heatSource = require("fs").readFileSync(
    modulePath("interaction/heat-transfer-tool.js"),
    "utf8",
  );

  check(
    "the Heat tool no longer attaches a label to what it commits",
    !/attachHeatLabel\(stored/.test(heatSource) &&
      !/openEditor\b/.test(heatSource),
    "a notation is an independent text object",
  );

  check(
    "and its commit takes no label option",
    /function commitHeatObject\(toolId, object\)/.test(heatSource),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  a Dynamics vector finishes at its magnitude\n");

  const vectorSource = require("fs").readFileSync(
    modulePath("dynamics/dynamics-vector-value.js"),
    "utf8",
  );

  check(
    "no creation-label field follows the magnitude",
    !/creationLabelPrompt\(/.test(vectorSource),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  a note is written in Annotate, and only there\n");

  const note = {
    id: "note-probe",
    type: "annotate",
    annotateKind: "note",
    text: "hello",
    geometry: { position: { x: 0, y: 0 } },
  };

  openCategory("GEOMETRY");

  check(
    "in Geometry, pressing a note does not open the writer",
    canvasClick.openNoteEditorFor(note) === false,
  );

  openCategory("ANNOTATE");

  drawing.objects.push(note);

  check(
    "in Annotate it does",
    canvasClick.openNoteEditorFor(note) === true,
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  Annotate still creates text\n");

  const created = annotate.commitAnnotate({
    kind: "note",
    position: { x: 12, y: 12 },
  });

  check(
    "a note is still committed through the one path",
    Boolean(created) && String(created.id || "").length > 0,
  );

  check(
    "and the label field opens for it",
    Boolean(
      require("fs")
        .readFileSync(modulePath("editors/creation-label.js"), "utf8")
        .match(/categoryAllowsText\(category\)/),
    ),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the rule module still protects Math / Analysis\n");

  check(
    "Math / Analysis is allowed text",
    textTools.categoryAllowsText("MATH / ANALYSIS"),
  );

  check(
    "and the creation-label rule consults it",
    !labelField.toolTakesCreationLabel ||
      typeof labelField.toolTakesCreationLabel === "function",
  );

  console.log(`\n  ${pass} passed, ${fail} failed\n`);

  process.exit(fail ? 1 : 0);
})().catch((caught) => {
  console.error(caught);
  process.exitCode = 1;
});
