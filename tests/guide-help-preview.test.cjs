/*
 * ========================================================
 * THE HELP PREVIEW, THE CURSOR AND THE REAL TARGETS
 * ========================================================
 *
 * The User Guide's tutorials point at the running application. This suite is
 * the proof that they point at the RIGHT things:
 *
 *   - every target resolves to the one real control (its `data-help-target`),
 *     not to a container, not to a canvas rectangle, not to a copy in a
 *     toolset panel that is not on screen;
 *   - a target inside a collapsed or folded panel is REVEALED before it is
 *     highlighted, using the application's own tabs and fold buttons;
 *   - a target that cannot be found is REPORTED, never drawn somewhere else;
 *   - the canvas demonstration is computed from the drawing model and the live
 *     camera - so it moves with a zoom or a pan - and a multi-click creation
 *     shows every click in order;
 *   - an edit step starts from the real object and its real grip.
 *
 * jsdom lays nothing out, so every rectangle is zero. What is checked is
 * WHICH ELEMENT a step resolves to (the property `is` in `resolvesToTarget`)
 * and WHAT the demonstration's points are - both true in a browser as well.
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const { window, document, error } = bootApp();

const requireModule = (name) => require(modulePath(name));

/* Which real element a target names, and nowhere else. */
const describes = (element, attribute) =>
  Boolean(element) && element.getAttribute("data-help-target") === attribute;

(async () => {
  console.log("\n  the application boots\n");

  check("the page boots without a module error", !error, String(error || ""));

  const targets = requireModule("guide-targets.js");
  const content = requireModule("guide-content.js");
  const demo = requireModule("guide-demo.js");
  const drawingPreview = requireModule("guide-drawing.js");
  const userGuide = requireModule("user-guide.js");

  const enggUserGuide = userGuide.default || userGuide.enggUserGuide;

  const find = (target) => targets.findTarget(target);

  /* ------------------------------------------------------------------ */

  console.log("\n  the Features panel carries stable help targets\n");

  check(
    "the Features tab button is addressable by a help target",
    describes(find({ helpTarget: "tab-features" }), "tab-features") &&
      find({ helpTarget: "tab-features" }).dataset.panelTab === "features",
    find({ helpTarget: "tab-features" })?.outerHTML?.slice(0, 80),
  );

  check(
    "and so are the other two tabs",
    describes(find({ helpTarget: "tab-objects" }), "tab-objects") &&
      describes(find({ helpTarget: "tab-source" }), "tab-source"),
  );

  check(
    "the inspector itself and its fold control are addressable",
    describes(find({ helpTarget: "inspector" }), "inspector") &&
      describes(find({ helpTarget: "inspector-fold" }), "inspector-fold"),
  );

  check(
    "the Features PANE is addressable separately from the tab",
    describes(find({ kind: "pane", pane: "features" }), "pane-features"),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  each Features-panel step resolves to the real control\n");

  const featuresSteps = [];

  Object.values(content.TUTORIALS).forEach((tutorials) => {
    tutorials.forEach((tutorial) => {
      tutorial.steps.forEach((step) => {
        if (
          step.target?.kind === "featureField" ||
          step.target?.helpTarget === "tab-features"
        ) {
          featuresSteps.push({ tutorial: tutorial.id, step });
        }
      });
    });
  });

  check(
    "there are Features-panel steps to check",
    featuresSteps.length > 0,
    String(featuresSteps.length),
  );

  const tabSteps = featuresSteps.filter(
    (entry) => entry.step.target.helpTarget === "tab-features",
  );

  check(
    "the step that tells the student to open Features names the real tab button",
    tabSteps.length > 0 &&
      tabSteps.every(
        (entry) =>
          find(entry.step.target)?.dataset.panelTab === "features" &&
          find(entry.step.target)?.getAttribute("role") === "tab",
      ),
    tabSteps.map((entry) => entry.step.title).join(" | "),
  );

  check(
    "no Features step points at the inspector as a whole any more",
    !Object.values(content.TUTORIALS)
      .flat()
      .some((tutorial) =>
        tutorial.steps.some(
          (step) =>
            step.action?.kind === "property" &&
            step.target?.kind === "control" &&
            step.target.id === "drawingFeaturesPanel",
        ),
      ),
  );

  check(
    "every property step names the FIELD it changes, or the quick-access control",
    Object.values(content.TUTORIALS)
      .flat()
      .every((tutorial) =>
        tutorial.steps.every(
          (step) =>
            step.action?.kind !== "property" ||
            step.target?.kind === "featureField" ||
            Boolean(step.target?.helpTarget),
        ),
      ),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  a property row resolves only when it is DRAWN\n");

  /*
   * A Features row exists only for a selected object, so the sheet is given one
   * - through the model, as the tutorial sheet would be - and the row is
   * resolved from the panel the application renders.
   */
  const editorStateModule = requireModule("editor-state.js");
  const model = requireModule("drawing-state.js");

  const drawing = editorStateModule.drawingState;
  const engine = model.enggDrawingState || model.default;

  const line = engine.geometryFactories.line(
    { x: 20, y: 20 },
    { x: 160, y: 20 },
    { style: { ...drawing.styleDefaults } },
  );

  engine.addObject(drawing, line);
  drawing.selection = { ...drawing.selection, selectedObjectIds: [line.id] };

  const features = requireModule("features-editor.js");

  features.renderFeatures();

  const lineTypeRow = find({ kind: "featureField", field: "lineType" });

  check(
    "the line's Style row is found by its field key",
    describes(lineTypeRow, "row-lineType"),
    lineTypeRow?.outerHTML?.slice(0, 90),
  );

  check(
    "and it is the row inside the Features pane, not somewhere else",
    lineTypeRow?.closest("[data-help-target='pane-features']") !== null,
  );

  const arrowRow = find({ kind: "featureField", field: "arrowEnd" });

  check("the End Arrow row is found too", describes(arrowRow, "row-arrowEnd"));

  check(
    "a field the panel does not draw is reported as missing, not guessed at",
    find({ kind: "featureField", field: "__not_a_field__" }) === null,
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the highlight is revealed, not assumed\n");

  const tabFeatures = document.getElementById("drawingPanelTabFeatures");
  const fold = document.getElementById("drawingFeaturesPanelToggle");

  /*
   * THE STUDENT'S SITUATION: the Objects tab is showing, the inspector is
   * there but has nothing to show for an unselected sheet. The row is inside a
   * pane that is `hidden`, so it is not on screen until the guide opens it.
   */
  tabFeatures.parentElement
    .querySelectorAll("[data-panel-tab]")
    .forEach((button) => {
      button.setAttribute(
        "aria-selected",
        String(button.dataset.panelTab === "objects"),
      );
    });

  document.getElementById("drawingPanelFeatures").hidden = true;
  fold.setAttribute("aria-expanded", "false");

  await targets.revealTarget({ kind: "featureField", field: "lineType" }, {});

  check(
    "revealing a Features field opens the Features tab",
    document
      .getElementById("drawingPanelTabFeatures")
      .getAttribute("aria-selected") === "true",
  );

  check(
    "and the pane is showing",
    document.getElementById("drawingPanelFeatures").hidden === false,
  );

  check(
    "and it unfolds a folded inspector with its own fold control",
    fold.getAttribute("aria-expanded") === "true",
  );

  check(
    "so the row is there to be highlighted afterwards",
    describes(
      find({ kind: "featureField", field: "lineType" }),
      "row-lineType",
    ),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  a target that cannot be found is recorded\n");

  targets.clearMissing();

  const ghost = {
    kind: "control",
    helpTarget: "no-such-control",
    label: "Nothing",
  };

  check("it resolves to no element", find(ghost) === null);

  const resolution = await targets.resolveTarget(ghost, { reveal: false });

  check("the resolution says it failed", resolution.element === null);

  check(
    "and the failure is recorded with enough to identify the step",
    resolution.error?.key === targets.targetKey(ghost) &&
      targets.missingFor(targets.targetKey(ghost)) !== null,
    JSON.stringify(resolution.error || null),
  );

  check("no fallback rectangle is invented for it", resolution.rect === null);

  /* ------------------------------------------------------------------ */

  console.log("\n  the canvas demonstration is computed from the camera\n");

  const creation = content.TUTORIALS.geometry
    .find((tutorial) => tutorial.id === "geometry-draw-a-shape")
    .steps.find((step) => /first corner/i.test(step.title));

  const viewAt = (zoom, spacing = 7.5) => ({
    centre: { x: 40, y: 20 },
    units: { width: 400 / zoom, height: 300 / zoom },
    spacing,
  });

  const atOne = demo.demoFor(creation, viewAt(1));
  const atTwo = demo.demoFor(creation, viewAt(2));

  check(
    "a creation step yields one click for its own click",
    atOne?.clicks?.length === 1,
    `${atOne?.clicks?.length} clicks`,
  );

  check(
    "and its geometry is in DRAWING units, not pixels",
    /*
     * THE FIRST CLICK OF AN AXIS-ALIGNED BOX IS at(-w*dx, +h*dy) from the
     * camera centre and snapped to the grid, so at a wider view its x is the
     * larger one - and, being a drawing coordinate, it is a handful of
     * millimetres rather than hundreds of pixels.
     */
    Math.abs(atOne.clicks[0].point.x - 40) < 200 &&
      atOne.clicks[0].point.x >= atTwo.clicks[0].point.x,
    `${atOne?.clicks?.[0]?.point?.x} vs ${atTwo?.clicks?.[0]?.point?.x}`,
  );

  const threePoint = content.TUTORIALS.geometry
    .find((tutorial) => tutorial.id === "geometry-draw-a-shape")
    .steps.filter((step) => /corner/i.test(step.title));

  check(
    "each of the three clicks has its own step, in order",
    threePoint
      .slice(0, 3)
      .every(
        (step, index) =>
          demo.demoFor(step, viewAt(1)).clicks.length === index + 1,
      ),
    threePoint.map((step) => step.title).join(" | "),
  );

  check(
    "so every required click is demonstrated, in the right order",
    demo.demoFor(threePoint[2], viewAt(1)).clicks.length === 3,
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  an edit step starts from the real object\n");

  const outline = drawingPreview.outlineOf(line);

  check(
    "the line's outline is read from the live model",
    outline?.kind === "segment" &&
      outline.start.x === 20 &&
      outline.end.x === 160,
    JSON.stringify(outline),
  );

  const changeStep = content.TUTORIALS.geometry
    .find((tutorial) => tutorial.id === "geometry-create-a-point")
    .steps.find((step) => step.action?.kind === "change" && step.action.type === "line");

  const objectForStep = await drawingPreview.objectForStep(changeStep);

  check(
    "the step finds the line it edits",
    objectForStep?.id === line.id,
    objectForStep?.type,
  );

  const startGrip = await drawingPreview.handlePoint(objectForStep, "start");

  check(
    "and the grip it names is a real handle of that object",
    startGrip && startGrip.x === 20 && startGrip.y === 20,
    JSON.stringify(startGrip),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the real toolset and menu controls are addressable\n");

  check(
    "the toolset button a step names is the real one",
    document
      .querySelector('.drawing-category[data-category="GEOMETRY"]')
      ?.getAttribute("data-help-target") === "category-GEOMETRY",
    document
      .querySelector('.drawing-category[data-category="GEOMETRY"]')
      ?.getAttribute("data-help-target"),
  );

  check(
    "a tool button carries its own help target",
    document
      .querySelector('.drawing-tool[data-tool-id="line"]')
      ?.getAttribute("data-help-target") === "tool-line",
  );

  /*
   * A MENU COMMAND ONLY EXISTS WHILE ITS MENU IS OPEN, so Help is opened first
   * - the same press the student makes.
   */
  document
    .querySelector('.datum-menu-label[data-menu-id="help"]')
    ?.click();

  const helpItem = find({ kind: "menuItem", id: "user-guide" });

  check(
    "a menu command is found by its item id",
    describes(helpItem, "menu-user-guide"),
    helpItem?.className || "not found",
  );

  /* Close it again, so the rest of the suite sees the bar as it left it. */
  document.body.dispatchEvent(
    new window.MouseEvent("pointerdown", { bubbles: true }),
  );

  check(
    "the menu labels carry theirs too",
    describes(find({ kind: "menu", id: "help" }), "menu-label-help"),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  a Select step does not land on a hidden toolset's copy\n");

  const selectTarget = content.TUTORIALS.geometry
    .find((tutorial) => tutorial.id === "geometry-create-a-point")
    .steps.find((step) => /select/i.test(step.title)).target;

  check(
    "the Select step names a help target rather than a bare tool id",
    selectTarget.helpTarget === "tool-select",
    JSON.stringify(selectTarget),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the tutorial owner exposes what a step resolved to\n");

  enggUserGuide.open();

  await wait(60);

  document
    .querySelector('[data-guide-section="geometry"]')
    ?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));

  await wait(60);

  await enggUserGuide.startTutorialById("geometry-create-a-point");

  await wait(500);

  const debug = enggUserGuide.debug?.();

  check(
    "the running tutorial reports its step's resolved target",
    Boolean(debug) && typeof debug.resolved === "boolean",
    JSON.stringify(debug),
  );

  check(
    "the first step points at a real Geometry control",
    debug?.resolvedId === "category-GEOMETRY" ||
      debug?.resolvedId === "tool-line" ||
      debug?.resolvedId === "tool-point",
    debug?.resolvedId,
  );

  await enggUserGuide.closeAndWait?.();

  await wait(200);

  check(
    "closing leaves no overlay, ring or pointer behind",
    !document.querySelector(".datum-tutorial-overlay") &&
      !document.querySelector(".datum-tutorial-demo"),
  );

  check(
    "and the guide is closed",
    !document.querySelector(".datum-guide-dialog"),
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
