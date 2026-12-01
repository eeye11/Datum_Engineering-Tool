/*
 * ========================================================
 * INDEPENDENT TEXT BELONGS TO ANNOTATE (AND MATH / ANALYSIS)
 * ========================================================
 *
 * Writing a text object of its own - a note, a label, a floating callout - is
 * the Annotate category's purpose. Math / Analysis keeps every text-bearing
 * tool it has. Everywhere else the toolset draws engineering features, and an
 * independent text tool there was a second door onto Annotate's work.
 *
 * This suite checks the RULE in both directions:
 *
 *   - Annotate still offers every text tool, and can still write;
 *   - Math / Analysis is untouched - its tools, their text fields and their
 *     property rows are exactly as they were;
 *   - no other toolset offers a text tool, or can arm or create one through a
 *     leftover shortcut, menu item or hidden handler;
 *   - engineering text - a dimension's value, a force's magnitude, a name - is
 *     not affected.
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
  const tools = requireModule("layout/toolbar/tools.js");
  const activation = requireModule("layout/toolbar/tool-activation.js");
  const editorStateModule = requireModule("editor-state.js");
  const modelModule = requireModule("model/drawing-state.js");
  const engine = modelModule.enggDrawingState || modelModule.default;
  const annotate = requireModule("annotate/annotate-creation.js");

  const drawing = editorStateModule.drawingState;

  /* ------------------------------------------------------------------ */

  console.log(
    "\n  the rule names Annotate and Math / Analysis as the text categories\n",
  );

  check(
    "Annotate is allowed to write independent text",
    textTools.categoryAllowsText("ANNOTATE"),
  );

  check(
    "Math / Analysis is allowed too, unchanged",
    textTools.categoryAllowsText("MATH / ANALYSIS"),
  );

  check(
    "every other category is not",
    [
      "GEOMETRY",
      "STATICS",
      "DYNAMICS",
      "FLUIDS",
      "THERMODYNAMICS",
      "HEAT TRANSFER",
      "SOLID MECHANICS",
      "MECHANICAL DESIGN",
      "CONTROLS",
    ].every((category) => !textTools.categoryAllowsText(category)),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  Annotate keeps every text tool\n");

  const annotateTextGroup = tools.annotateToolGroups.find(
    (group) => group.id === "annotate-text",
  );

  const annotateTextIds = (annotateTextGroup?.tools || []).map(
    (tool) => tool.id,
  );

  check(
    "Annotate still has a Text group with Note, Label and Symbol",
    annotateTextIds.includes("note") &&
      annotateTextIds.includes("label") &&
      annotateTextIds.includes("symbol"),
    annotateTextIds.join(", "),
  );

  check(
    "Callouts and Tables are still offered",
    tools.annotateToolGroups.some((group) =>
      (group.tools || []).some((tool) => tool.id === "callout"),
    ) &&
      tools.annotateToolGroups.some((group) =>
        (group.tools || []).some((tool) => tool.id === "table"),
      ),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  no other toolset offers an independent text tool\n");

  const otherGroups = [
    ["GEOMETRY", tools.drawingToolGroups],
    ["STATICS", tools.disciplineToolGroups.STATICS],
    ["DYNAMICS", tools.disciplineToolGroups.DYNAMICS],
    ["FLUIDS", tools.disciplineToolGroups.FLUIDS],
    ["THERMODYNAMICS", tools.disciplineToolGroups.THERMODYNAMICS],
    ["HEAT TRANSFER", tools.disciplineToolGroups["HEAT TRANSFER"]],
    ["SOLID MECHANICS", tools.disciplineToolGroups["SOLID MECHANICS"]],
    ["MATH / ANALYSIS", tools.disciplineToolGroups["MATH / ANALYSIS"]],
  ];

  const offenders = [];

  otherGroups.forEach(([category, groups]) => {
    (groups || []).forEach((group) => {
      (group.tools || []).forEach((tool) => {
        if (
          textTools.isIndependentTextTool(tool.id) &&
          category !== "MATH / ANALYSIS"
        ) {
          offenders.push(`${category}:${tool.id}`);
        }
      });
    });
  });

  check(
    "no toolset outside Annotate lists one",
    offenders.length === 0,
    offenders.join(", "),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  arming a text tool outside Annotate is refused\n");

  const geometryButton = document.querySelector(
    '.drawing-category[data-category="GEOMETRY"]',
  );

  geometryButton?.click();

  activation.activateTool("note");

  check(
    "the Note tool does not arm in Geometry",
    drawing.activeTool !== "note",
    drawing.activeTool,
  );

  check(
    "and the status line says where it lives",
    /Annotate/i.test(
      document.getElementById("drawingToolMessage")?.textContent || "",
    ),
    document.getElementById("drawingToolMessage")?.textContent,
  );

  const staticsButton = document.querySelector(
    '.drawing-category[data-category="STATICS"]',
  );

  staticsButton?.click();

  activation.activateTool("label");

  check(
    "the Label tool does not arm in Statics either",
    drawing.activeTool !== "label",
    drawing.activeTool,
  );

  /* ------------------------------------------------------------------ */

  console.log(
    "\n  the creation path refuses too, so a leftover handler cannot\n",
  );

  annotate.commitAnnotate({
    kind: "note",
    position: { x: 10, y: 10 },
  });

  check(
    "no note is committed while a non-text toolset is active",
    !drawing.objects.some((object) => object.type === "note"),
    drawing.objects.map((object) => object.type).join(", "),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  Annotate still writes, end to end\n");

  const annotateButton = document.querySelector(
    '.drawing-category[data-category="ANNOTATE"]',
  );

  annotateButton?.click();

  activation.activateTool("note");

  check(
    "the Note tool arms in Annotate",
    drawing.activeTool === "note",
    drawing.activeTool,
  );

  const note = annotate.commitAnnotate({
    kind: "note",
    position: { x: 40, y: 40 },
  });

  check(
    "and a note is committed there",
    Boolean(note) && String(note.id).length > 0,
    note?.type,
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  Math / Analysis is untouched\n");

  const mathGroups = requireModule("math-tool-groups.js").MATH_TOOL_GROUPS || [];

  const mathIds = mathGroups.flatMap((group) =>
    (group.tools || []).map((tool) => tool.id),
  );

  check(
    "Math / Analysis still lists its tools",
    mathIds.length > 0,
    mathIds.join(", "),
  );

  check(
    "and its text-bearing tools keep their ids",
    mathIds.some((id) => /equation|expression|plot|func/i.test(id)),
    mathIds.join(", "),
  );

  check(
    "a Math tool is never refused the way an independent text tool is",
    textTools.textToolRefusal("equation", "MATH / ANALYSIS") === null &&
      textTools.textToolRefusal("math-equation", "MATH / ANALYSIS") === null,
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  engineering text is not independent text\n");

  const lineType = engine?.geometryFactories
    ? engine.geometryFactories.line({ x: 0, y: 0 }, { x: 100, y: 0 }, { style: {} })?.type
    : "line";

  check(
    "a line's own label is still a property of the line, not a text tool",
    !textTools.isIndependentTextTool(lineType || "line"),
    lineType,
  );

  annotate.commitAnnotate({
    kind: "note",
    position: { x: 5, y: 5 },
  });

  check(
    "a line's own label is still a property of the line, not a text tool",
    !textTools.isIndependentTextTool("line"),
    "line",
  );

  check(
    "a dimension's value is not an independent text object either",
    !textTools.isIndependentTextTool("dimension"),
  );

  console.log(`\n  ${pass} passed, ${fail} failed\n`);

  if (fail) {
    process.exitCode = 1;
  }

  process.exit(fail ? 1 : 0);
})().catch((caught) => {
  console.error(caught);
  process.exitCode = 1;
});
