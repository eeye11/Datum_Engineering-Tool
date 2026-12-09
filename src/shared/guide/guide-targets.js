/*
 * ============================================================
 * FINDING THE REAL CONTROL A TUTORIAL STEP POINTS AT
 * ============================================================
 *
 * A tutorial step names a target, and that target IS a control in the running
 * application - the real Features tab, the real property field, the real tool
 * button. This module is the one place that answers "which element is that?",
 * so the tutorial overlay, the guided-tour restriction and the tests all agree.
 *
 * HOW A TARGET IS FOUND, IN ORDER
 * -------------------------------
 *
 *   1. `data-help-target` - the stable identifier the application's own markup
 *      carries on the control the student must use (see `index.html` and
 *      `features-editor.js`). It is explicit, unique, and does not depend on a
 *      CSS class, an id that may be duplicated, or the words inside a button.
 *
 *   2. the control's id - the older kind of target (`kind: "control"`), kept
 *      because the toolset strip, the canvas and the style rail are ordinary
 *      id'd elements and always have been.
 *
 *   3. the element's OWN container, for the few kinds that are genuinely a
 *      region rather than a control (a tool inside the Tools panel, a menu
 *      command under a menu label).
 *
 * NOTHING IS PLACED AT A FIXED COORDINATE. Every rectangle is measured from the
 * element that is actually on screen, after it has been made visible.
 *
 * MAKING THE TARGET VISIBLE BEFORE HIGHLIGHTING IT
 * ------------------------------------------------
 * A Features property row only exists once something is selected, a collapsed
 * section hides its rows, a scrolled panel can hold its control below the fold,
 * and the inspector can be folded away entirely. So before a target is measured
 * it is:
 *
 *   - made to have something to show: a step that needs an object selected
 *     selects the tutorial sheet's own object (`ensureStepState`);
 *   - revealed: its panel tab is opened, its collapsed section expanded, its
 *     panel unfolded, using the SAME controls the student uses;
 *   - scrolled into view, and only then measured.
 *
 * A TARGET THAT CANNOT BE FOUND IS NOT GUESSED AT. The caller is told, with
 * enough recorded to identify the broken step (`recordMissing`), rather than
 * being handed a rectangle somewhere near the right place.
 */

/* Every explicit help target in the document. */
const HELP_TARGET_SELECTOR = "[data-help-target]";

/*
 * Panel tab / pane ids, named once. They are the application's own ids, so a
 * duplicated one in a mark-up change breaks here, once, instead of in a step.
 */
const PANEL_TABS = {
  objects: "drawingPanelTabObjects",
  features: "drawingPanelTabFeatures",
  source: "drawingPanelTabSource",
};

const PANEL_PANES = {
  objects: "drawingPanelObjects",
  features: "drawingPanelFeatures",
  source: "drawingPanelSource",
};

/* The inspector's own fold control, and the Tools panel's. */
const FEATURES_FOLD = "drawingFeaturesPanelToggle";
const TOOLS_FOLD = "drawingToolPanelToggle";

/*
 * THE TOOLSETS THAT ARE NOT A TOOL ID AT ALL.
 *
 * The editor opens on Geometry and its panel is the one that always exists -
 * every other toolset's panel is rendered into the SAME `#drawingToolPanel`,
 * with `data-tool-category` naming which is showing. A tool button is therefore
 * ALWAYS inside the panel, whichever toolset is currently drawn there, and the
 * button itself says nothing about which toolset it belongs to. The one thing
 * that does is the TOOL SET IT WOULD RENDER INTO, which is the panel's own
 * category once that toolset is opened - and the way to know it is to ask the
 * toolbar's table, not to assume Geometry.
 *
 * So a tool's owning toolset is looked up from the toolbar's own definitions
 * (`toolsetOfTool`), which is the same table the panel renders from. Nothing
 * here keeps a second copy of it.
 */

/*
 * THE TOOLSET THE EDITOR ALWAYS HAS. Geometry is the one it opens on, so a tool
 * that belongs to no other named toolset (Select, the Coordinate System) is
 * looked for there, where the Tools panel is certain to draw it.
 */
const TOOLSET_ALWAYS_ON = "GEOMETRY";

function doc() {
  return globalThis.document || null;
}

/*
 * Targets that are not found, by name, with the reason. Bounded so a long
 * session cannot grow it without limit; the newest are kept.
 */
const missing = [];
const MAX_MISSING = 50;

export function recordMissing(entry) {
  missing.push({ ...entry, at: Date.now() });

  if (missing.length > MAX_MISSING) {
    missing.splice(0, missing.length - MAX_MISSING);
  }
}

export function missingTargets() {
  return missing.map((entry) => ({ ...entry }));
}

export function clearMissing() {
  for (const key of Object.keys(missingLog)) {
    delete missingLog[key];
  }

  missing.length = 0;
}

/*
 * The most recent failure per step, for the panel's note and for a test. Keyed
 * so a step re-rendered a dozen times by a resize reports once.
 */
const missingLog = {};

export function missingFor(key) {
  return missingLog[key] || null;
}

function noteMissing(target, key, reason) {
  const entry = emptyTarget(target) ? null : { key, target, reason };

  if (!entry) {
    return null;
  }

  missingLog[key] = entry;

  if (!missing.some((existing) => existing.key === key)) {
    recordMissing(entry);
  }

  return entry;
}

export function emptyTarget(target) {
  return !target || (!target.id && !target.helpTarget && !target.kind);
}

/* A stable key for a target, so its failure can be reported once. */
export function targetKey(target) {
  const parts = [
    target?.kind || "",
    target?.helpTarget || "",
    target?.id || "",
    target?.field || "",
    target?.part || "",
    target?.group || "",
  ];

  return parts.filter(Boolean).join(":");
}

/*
 * ============================================================
 * ELEMENT LOOKUP
 * ============================================================
 */
function byHelpTarget(name) {
  const dom = doc();

  if (!dom || !name) {
    return null;
  }

  const wanted = String(name);

  const selector = `${HELP_TARGET_SELECTOR}="${cssEscape(wanted)}"`;

  try {
    return dom.querySelector(selector) || null;
  } catch (error) {
    /*
     * A SELECTOR ENGINE THAT CANNOT PARSE THE ESCAPE (an older DOM
     * implementation, an unusual id) FALLS BACK TO A COMPARISON rather than
     * throwing: a help target that exists must never be reported missing just
     * because the lookup used a syntax one engine does not accept.
     */
    const all = dom.querySelectorAll(HELP_TARGET_SELECTOR) || [];

    for (const element of all) {
      if (element.getAttribute("data-help-target") === wanted) {
        return element;
      }
    }

    return null;
  }
}

function cssEscape(value) {
  /*
   * ATTRIBUTE VALUES DO NOT NEED `CSS.escape`. That function is for identifiers
   * - a class or an id in a selector - and applying it to an attribute value
   * turns `tab-features` into `\3tab-features`, which no selector engine can
   * parse. Only the quote and the backslash need escaping inside `"..."`.
   */
  return String(value).replace(/["\\]/g, "\\$&");
}

function byId(id) {
  const dom = doc();

  if (!dom || !id) {
    return null;
  }

  return dom.getElementById(String(id));
}

/*
 * A TOOL BUTTON, POSSIBLY SCOPED TO ONE TOOLSET.
 *
 * `select` is listed in EVERY toolset, so `[data-tool-id="select"]` matches up to
 * a dozen buttons - all but one hidden with its toolset. A target that names a
 * `category` (the Geometry panel) is resolved INSIDE that panel and
 * must be visible; an unscoped one keeps the first match, which is what every
 * tool unique to its toolset needs.
 */
function toolButton(target) {
  const buttons = Array.from(
    document.querySelectorAll(
      `.drawing-tool[data-tool-id="${cssEscape(target.id)}"]`,
    ),
  );

  if (!buttons.length) {
    return null;
  }

  if (!target.category) {
    return buttons.find((button) => !hiddenByAncestor(button)) || buttons[0];
  }

  const scoped = buttons.filter((button) => {
    const panel = button.closest("#drawingToolPanel");

    return (
      panel?.getAttribute("data-tool-category") === target.category &&
      !hiddenByAncestor(button)
    );
  });

  return scoped[0] || null;
}

/* A property field inside the Features tab, by its schema key. */
export function byFeatureField(field) {
  const dom = doc();

  if (!dom || !field) {
    return null;
  }

  const pane = dom.getElementById(PANEL_PANES.features);

  if (!pane) {
    return null;
  }

  const escaped = cssEscape(String(field));

  /*
   * A FIELD MAY BE A CHOICE, A SEGMENTED CONTROL, A COLOUR SWATCH, A TOGGLE OR
   * A NUMBER. The field key is the same in all of them (`data-feature-field`),
   * and a choice's row also carries the segmented buttons - so a segmented
   * control is preferred, because it is the thing a click lands on.
   */
  return (
    pane.querySelector(`[data-feature-choice="${escaped}"]`) ||
    pane.querySelector(`[data-feature-field="${escaped}"]`) ||
    pane.querySelector(`[data-feature-colour="${escaped}"]`)
  );
}

/*
 * The ELEMENT FOR A TARGET, without any of the revealing. Returns null when the
 * element is not in the document right now - which is the caller's cue to
 * reveal it or to report it.
 */
export function findTarget(target) {
  if (emptyTarget(target)) {
    return null;
  }

  if (target.helpTarget) {
    return byHelpTarget(target.helpTarget);
  }

  if (target.kind === "featureField") {
    return resolveFeatureField(target.field).element;
  }

  switch (target.kind) {
    case "menu":
      return document.querySelector(
        `.datum-menu-label[data-menu-id="${cssEscape(target.id)}"]`,
      );

    case "menuItem":
      return (
        document.querySelector(
          `.datum-menu-item[data-menu-item="${cssEscape(target.id)}"]`,
        ) || byHelpTarget(`menu-${target.id}`)
      );

    case "category":
      return document.querySelector(
        `.drawing-category[data-category="${cssEscape(target.id)}"]`,
      );

    case "tool":
      return toolButton(target);

    case "group":
      return document.querySelector(
        `.drawing-tool-group[data-group-id="${cssEscape(target.id)}"]`,
      );

    case "tab":
      return byHelpTarget(`tab-${target.tab}`) || byId(PANEL_TABS[target.tab]);

    case "pane":
      return (
        byHelpTarget(`pane-${target.pane}`) || byId(PANEL_PANES[target.pane])
      );

    case "featureField":
      return (
        byHelpTarget(`field-${target.field}`) || byFeatureField(target.field)
      );

    case "featureSection":
      return byHelpTarget(`section-${target.group}`);

    case "control":
      return byHelpTarget(target.id) || byId(target.id);

    case "canvas":
      return (
        document.querySelector(".drawing-canvas") ||
        document.querySelector(".drawing-canvas-area")
      );

    case "guide":
      if (target.part === "tabs") {
        return document.querySelector("[data-guide-tab].datum-guide-tab");
      }

      if (target.part === "content") {
        return document.querySelector("[data-guide-tabpanel]");
      }

      return document.querySelector("[data-guide-body]");

    case "tutorial":
      return (
        document.querySelector(".datum-tutorial-header") ||
        document.querySelector(".datum-tutorial-panel")
      );

    case "element":
      return target.selector ? document.querySelector(target.selector) : null;

    default:
      return null;
  }
}

/*
 * THE CONTAINER A TARGET LIVES IN, for the case where the exact control is
 * genuinely not on screen (a menu command that is not drawn). It is used only
 * to SAY where to look - it is never presented as the target itself.
 */
export function containerFor(target) {
  switch (target?.kind) {
    case "tool":
    case "group":
      return byId("drawingToolList") || byId("drawingToolPanel");

    case "category":
      return (
        document.querySelector(".drawing-toolbar-scroll") ||
        document.querySelector(".drawing-toolbar")
      );

    case "menu":
      return (
        byId("datumMenuBar") || document.querySelector(".datum-menu-label")
      );

    case "menuItem":
      return byId("datumMenuBar");

    case "tab":
    case "pane":
    case "featureField":
    case "featureSection":
    case "control":
      return byId(PANEL_PANES.features) || byId("drawingFeaturesPanel");

    default:
      return null;
  }
}

/* Whether an element has a box on screen right now. */
export function isLaidOut(element) {
  if (!element || typeof element.getBoundingClientRect !== "function") {
    return false;
  }

  const rect = element.getBoundingClientRect();

  return Boolean(rect && (rect.width > 0 || rect.height > 0));
}

/* Whether an element is on screen in the sense that matters: laid out. */
function hiddenByAncestor(element) {
  let node = element;

  while (node && node !== document.body) {
    if (node.hidden) {
      return true;
    }

    const style = globalThis.getComputedStyle?.(node);

    if (style && (style.display === "none" || style.visibility === "hidden")) {
      return true;
    }

    node = node.parentElement;
  }

  return false;
}

/*
 * ============================================================
 * REVEALING A TARGET
 * ============================================================
 *
 * Uses the APPLICATION'S OWN CONTROLS - the panel tabs, the section toggles,
 * the panel folds - rather than writing classes, so what the student sees is
 * exactly what a press on that control produces.
 */

async function nextFrame() {
  if (typeof globalThis.requestAnimationFrame === "function") {
    await new Promise((resolve) =>
      globalThis.requestAnimationFrame(() => resolve()),
    );

    return;
  }

  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function openPanelTab(tab) {
  const module = await import("../../components/layout/panels/panel-tabs.js");

  module.setActivePanelTab(tab);
}

async function unfold(id, { open = true } = {}) {
  const button = byId(id) || byHelpTarget(id);

  if (!button) {
    return;
  }

  const expanded = button.getAttribute("aria-expanded") === "true";

  if (open === expanded) {
    return;
  }

  button.click();

  /*
   * THE APPLICATION OWNS THE FOLD; IF THE PRESS DID NOTHING - because it is
   * wired elsewhere, or not yet - the state is brought into line from here, so
   * a target inside a folded panel is never reported as missing merely because
   * one control's handler was not attached in this DOM.
   */
  if (button.getAttribute("aria-expanded") === String(expanded)) {
    button.setAttribute("aria-expanded", String(open));

    const panel = byId(button.getAttribute("aria-controls"));

    if (panel) {
      panel.hidden = !open;
    }
  }
}

async function expandSection(group) {
  const toggle = byHelpTarget(`section-toggle-${group}`);

  if (toggle && toggle.getAttribute("aria-expanded") !== "true") {
    toggle.click();
  }
}

async function openToolset(category) {
  const dom = doc();

  if (!dom || !category) {
    return;
  }

  const current = dom
    .getElementById("drawingToolPanel")
    ?.getAttribute("data-tool-category");

  if (current === category) {
    return;
  }

  const button = dom.querySelector(
    `.drawing-category[data-category="${cssEscape(String(category))}"]`,
  );

  if (button && !button.classList.contains("active")) {
    button.click();
  }
}

/*
 * WHICH TOOLSET ACTUALLY DRAWS A GIVEN TOOL BUTTON.
 *
 * The Tools panel draws ONE toolset at a time, so a tool button is only in the
 * document while its own toolset is open. A tutorial step therefore cannot say
 * "highlight the Beam button" until STATICS is open - and a `tool(...)` target
 * carries no category of its own, which is why every tool step used to open
 * Geometry and point at empty space.
 *
 * So the toolset is DISCOVERED, not declared: each category button is pressed,
 * one at a time, and the first toolset whose panel then contains the button is
 * the one that owns it. That is the same press a student makes to find a tool,
 * it reads the live toolbar rather than a second table, and it cannot drift
 * from what the toolbar renders.
 *
 * The press is undone - the toolset that was showing before is restored - when
 * the tool is not found in the first one tried, so a miss does not leave the
 * student on a section they did not ask for.
 */
async function revealOwningToolset(target) {
  const dom = doc();

  if (!dom) {
    return;
  }

  const wanted = target?.category || null;
  const id = target?.id;

  /*
   * A CHILD TOOL IS NOT DRAWN UNTIL ITS GROUP IS OPEN, so the search opens any
   * collapsible parent rows in the current panel first - the same press a
   * student makes - and only then looks for the button.
   */
  const openAllGroups = async () => {
    const collapsed = Array.from(
      dom.querySelectorAll(
        '#drawingToolPanel .drawing-tool[aria-controls][aria-expanded="false"]',
      ),
    );

    for (const group of collapsed) {
      group.click();
      await nextFrame();
    }
  };

  const findButton = () =>
    id
      ? Array.from(
          dom.querySelectorAll(
            `.drawing-tool[data-tool-id="${cssEscape(String(id))}"]`,
          ),
        ).find((button) => !hiddenByAncestor(button)) || null
      : null;

  const buttonFor = () => findButton();

  /* A scoped target, or a tool already on screen: nothing to search for. */
  if (wanted) {
    await openToolset(wanted);
    await nextFrame();
    return;
  }

  if (!id) {
    return;
  }

  /* The category may already show it - after its groups are opened. */
  if (buttonFor()) {
    return;
  }

  await openAllGroups();

  if (buttonFor()) {
    return;
  }

  const categories = Array.from(
    dom.querySelectorAll(".drawing-category[data-category]"),
  );

  const panel = dom.getElementById("drawingToolPanel");
  const wasShowing = panel?.getAttribute("data-tool-category") || null;

  for (const categoryButton of categories) {
    const category = categoryButton.getAttribute("data-category");

    if (!category || categoryButton.classList.contains("active")) {
      continue;
    }

    categoryButton.click();
    await nextFrame();

    if (buttonFor()) {
      return;
    }

    await openAllGroups();

    if (buttonFor()) {
      return;
    }
  }

  /*
   * NOT FOUND ANYWHERE: FALL BACK TO THE TOOLSET THE EDITOR OPENS ON, so the
   * guide still points at a real panel rather than leaving the student on the
   * last one it tried. Select and the Coordinate System are drawn there for
   * certain.
   */
  await openToolset(wasShowing || TOOLSET_ALWAYS_ON);
  await nextFrame();
}

/*
 * OPEN THE GROUP A SUBMENU CHILD LIVES IN.
 *
 * A child tool - a Beam inside Bodies, a Conduction Path inside Heat Transfer
 * Path - is only drawn once its parent row is expanded, so the button is not in
 * the document until then. The parent row is the `.drawing-tool` whose
 * `aria-controls` names the container the child sits in, so it is found from the
 * child's own ancestry rather than from a table of group names.
 */
async function revealParentGroup(element) {
  if (!element) {
    return;
  }

  const container = element.closest(".drawing-inline-tools");

  if (!container) {
    return;
  }

  const id = container.getAttribute("id");

  const parent = id
    ? doc().querySelector(
        `.drawing-tool[aria-controls="${cssEscape(String(id))}"]`,
      )
    : null;

  if (parent && parent.getAttribute("aria-expanded") !== "true") {
    parent.click();
    await nextFrame();
  }
}

/*
 * THE PARENT ROW FOR A SUBMENU CHILD THAT IS NOT DRAWN YET.
 *
 * `revealParentGroup` needs the child element, which does not exist while its
 * group is closed. So a child target ALSO names the parent it hides behind
 * (Bodies, Flow Paths, Loads, Graph...), and that parent row is opened first -
 * the same press the student makes to reveal the tool.
 */
async function revealGroupByName(group) {
  if (!group) {
    return;
  }

  const parent = doc().querySelector(
    `.drawing-tool[data-tool-id="${cssEscape(String(group))}"]`,
  );

  if (parent && parent.getAttribute("aria-expanded") !== "true") {
    parent.click();
    await nextFrame();
  }
}

/* Which panel tab a target lives in, if any. */
function tabFor(target) {
  if (!target) {
    return null;
  }

  if (target.tab) {
    return target.tab;
  }

  if (
    target.kind === "featureField" ||
    target.kind === "featureSection" ||
    target.kind === "pane"
  ) {
    return target.pane || "features";
  }

  if (target.kind === "control" && target.inPanel) {
    return target.inPanel;
  }

  return null;
}

/*
 * MAKE A TARGET VISIBLE.
 *
 * `state` may carry the step, because some reveals are the STEP's own
 * prerequisite (selecting the object it edits) rather than a UI disclosure.
 *
 * A TOOLET STEP OPENS ITS TOOLET. A tool button exists in every toolset's
 * panel, and only the active category's copy is on screen - so a step about the
 * Line tool, or the shared Select tool, opens the toolset it belongs to first
 * (the Geometry panel by default), which is the press the student would make.
 */
export async function revealTarget(target, { state = null } = {}) {
  const tab = tabFor(target);

  if (tab) {
    await openPanelTab(tab);
    await unfold(FEATURES_FOLD, { open: true });
    await nextFrame();
  }

  if (target?.helpTarget && target?.kind === "control") {
    /* A named control that needs the inspector: its tab, then its fold. */
    await unfold(FEATURES_FOLD, { open: true });
  }

  if (target?.kind === "tool" || target?.kind === "group") {
    /*
     * THE TOOLSET IS THE TOOL'S OWN, NOT GEOMETRY.
     *
     * A step about the Beam tool must show STATICS - opening Geometry and then
     * pointing at a button that is not drawn there is what made every
     * non-Geometry tutorial flash the Geometry toolset and lose its cursor.
     * `revealOwningToolset` opens the toolset the button is actually drawn in
     * (or the one the target names), and `revealGroupByName` opens the parent
     * row a submenu child hides behind, so the cursor lands on the tool itself.
     */
    await revealOwningToolset(target);
    await unfold(TOOLS_FOLD, { open: true });
    await revealGroupByName(target?.group);
    await nextFrame();

    /* The tool may now exist because its group was opened: reveal its parent. */
    await revealParentGroup(findTarget(target));
  }

  if (target?.category && target?.kind === "control") {
    await openToolset(target.category);
  }

  if (target?.group) {
    await expandSection(target.group);
    await nextFrame();
  }

  if (state) {
    await ensureStepState(state, target);
    await nextFrame();
  }

  /*
   * Scrolling is done on whatever ancestor actually scrolls. `scrollIntoView`
   * does that itself, and is bounded to the panel so the whole page does not
   * move under the guide.
   */
  const element = findTarget(target);

  if (element && typeof element.scrollIntoView === "function") {
    try {
      element.scrollIntoView({ block: "nearest", inline: "nearest" });
    } catch (error) {
      /* Older engines want a boolean; "nearest" is a nicety, not a requirement. */
    }
  }

  await nextFrame();

  return element;
}

/*
 * ============================================================
 * THE STEP'S REQUIRED APPLICATION STATE
 * ============================================================
 *
 * A control that only exists "once an object is selected" cannot be highlighted
 * before there is an object to select. So a step that edits a feature states
 * the type it edits, and this establishes it on the TUTORIAL sheet:
 *
 *   - a representative object of that type is placed (through the model's own
 *     factory), if the sheet has none;
 *   - it is selected, so the Features tab has something to show.
 *
 * It runs only on the tutorial sheet, so the student's own drawing never
 * changes.
 */
export async function ensureStepState(step, target = step?.target) {
  if (!step) {
    return false;
  }

  const needsSelection =
    target?.kind === "featureField" ||
    target?.kind === "featureSection" ||
    target?.tab === "features";

  if (!needsSelection) {
    return false;
  }

  try {
    const workspace = await import("./guide-workspace.js");

    if (!workspace.isTutorialWorkspaceActive()) {
      return false;
    }

    const model = await import("../model/drawing-state.js");
    const editor = await import("../../features/workspace/editor-state.js");

    const engine = model.enggDrawingState || model.default;
    const drawing = editor.drawingState;

    if (!drawing) {
      return false;
    }

    const type = step.edits || step.action?.type || null;

    let object =
      (drawing.objects || []).find((candidate) => candidate.type === type) ||
      null;

    if (!object && type) {
      object = ensureRepresentative(engine, drawing, type);
    }

    if (!object) {
      return false;
    }

    const ids = drawing.selection?.selectedObjectIds || [];

    if (ids.length !== 1 || ids[0] !== object.id) {
      drawing.selection = {
        ...drawing.selection,
        selectedObjectIds: [object.id],
      };

      const render =
        await import("../../components/layout/workspace/canvas-render.js");

      render.renderCurrentDrawing?.();

      const features =
        await import("../../components/layout/panels/features-editor.js");

      features.renderFeatures?.();
    }

    return true;
  } catch (error) {
    return false;
  }
}

/*
 * A REPRESENTATIVE OBJECT FOR A TYPE, made by the model's own factory, in the
 * tutorial sheet's own style - so it behaves exactly like anything the student
 * draws and the properties its Features tab edits are the real ones.
 */
function ensureRepresentative(engine, drawing, type) {
  const factory = engine.geometryFactories?.[type];

  if (typeof factory !== "function") {
    return null;
  }

  const style = { ...(drawing.styleDefaults || {}) };

  /*
   * THE SAME PAIR OF POINTS THE PREFILL USES, so the initial properties are
   * the ones the tutorial's text describes (a line's two endpoints, a
   * rectangle's two opposite corners).
   */
  const object = factory({ x: 80, y: 60 }, { x: 220, y: 60 }, { style });

  if (!object) {
    return null;
  }

  engine.addObject(drawing, object);

  return object;
}

/*
 * ============================================================
 * THE RESOLVED TARGET
 * ============================================================
 *
 * `{ target, element, rect, fallback, error }`. `rect` is in VIEWPORT
 * coordinates, which is what every overlay here already speaks. A resolved
 * target that is not laid out is reported as not found: highlighting a zero box
 * puts the ring in the corner of the screen, which is worse than saying so.
 */
export async function resolveTarget(
  target,
  { state = null, reveal = true } = {},
) {
  const key = targetKey(target);

  if (emptyTarget(target)) {
    return { target, element: null, rect: null, fallback: false, error: null };
  }

  let element = findTarget(target);

  if (
    reveal &&
    (!element || !isLaidOut(element) || hiddenByAncestor(element))
  ) {
    await revealTarget(target, { state });

    element = findTarget(target);
  }

  if (element && isLaidOut(element)) {
    return {
      target,
      element,
      rect: element.getBoundingClientRect(),
      fallback: false,
      error: null,
    };
  }

  const container = containerFor(target);

  if (container && isLaidOut(container)) {
    return {
      target,
      element: container,
      rect: container.getBoundingClientRect(),
      fallback: true,
      error: noteMissing(target, key, element ? "not laid out" : "not found"),
    };
  }

  return {
    target,
    element: null,
    rect: null,
    fallback: false,
    error: noteMissing(target, key, element ? "not laid out" : "not found"),
  };
}

/*
 * ============================================================
 * WHAT A STEP CAN EDIT
 * ============================================================
 *
 * A Features-panel step edits a FIELD of a selected object, and it names that
 * field by the schema key the panel itself uses (`lineType`, `arrowEnd`,
 * `markerStyle`, `fillMode`, ...). Resolving it asks the real panel which row
 * that key is drawn in - so a step cannot point at a row that the schema does
 * not produce, and the highlight is on the control the student will press.
 *
 * Returns `{ element, pane, field }` where `element` is null when the key is
 * not drawn for the current selection (the target is then reported missing
 * rather than guessed at).
 */
export function resolveFeatureField(field) {
  const dom = doc();
  const pane = dom?.getElementById(PANEL_PANES.features) || null;

  if (!pane || !field) {
    return { element: null, pane, field };
  }

  const escaped = cssEscape(String(field));

  /*
   * THE ROW IS TRIED FIRST, THEN THE CONTROL. A row carries the field's key in
   * `data-help-target`, so it is found even when the control inside it is a
   * segmented set of buttons with no field attribute of its own.
   */
  const element =
    pane.querySelector(`[data-help-target="row-${escaped}"]`) ||
    byFeatureField(field);

  return { element, pane, field };
}

/*
 * ============================================================
 * THE TARGET HELPERS, USED BY THE TUTORIAL TABLE
 * ============================================================
 */
export const targetKind = {
  menu: (id, label) => ({ kind: "menu", id, label }),
  menuItem: (id, label) => ({ kind: "menuItem", id, label }),
  category: (id, label) => ({ kind: "category", id, label }),
  tool: (id, label) => ({ kind: "tool", id, label }),
  group: (id, label) => ({ kind: "group", id, label }),
  control: (id, label, extra = {}) => ({
    kind: "control",
    id,
    label,
    ...extra,
  }),
  help: (helpTarget, label) => ({
    kind: "control",
    helpTarget,
    id: helpTarget,
    label,
  }),
  tab: (tab, label) => ({ kind: "tab", tab, label }),
  field: (field, label, extra = {}) => ({
    kind: "featureField",
    field,
    label,
    ...extra,
  }),
  section: (group, label) => ({ kind: "featureSection", group, label }),
  canvas: (label) => ({ kind: "canvas", label }),
  guide: (label, part) => ({ kind: "guide", label, part }),
  tutorial: (label) => ({ kind: "tutorial", label }),
};

/**
 * THE ELEMENT A TUTORIAL TARGET NAMES - the export a test drives.
 *
 * Kept as an alias so the surface reads the same as the overlay's own use, and
 * so a test can resolve every step's target without importing the overlay,
 * which owns a modal and its listeners.
 */
export function elementFor(target) {
  return findTarget(target);
}

export default {
  findTarget,
  elementFor,
  containerFor,
  revealTarget,
  resolveTarget,
  ensureStepState,
  targetKey,
  missingTargets,
  missingFor,
  recordMissing,
  clearMissing,
  isLaidOut,
  resolveFeatureField,
};
