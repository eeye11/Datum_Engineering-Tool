/*
 * ============================================================
 * THE USER GUIDE'S CONTENT
 * ============================================================
 *
 * WHAT IS DATA AND WHAT IS DERIVED
 * --------------------------------
 * The sections, their descriptions, their tutorials and the authored part of
 * each tool's reference (how it is used after the first click, what the
 * Features panel offers, tips) are DATA - they are teaching material, and
 * nothing in the application holds them.
 *
 * The tool NAMES, their groups, their shortcuts, their opening instruction and
 * the gesture each one takes are NOT here. They are asked of the live registry
 * through `guide-tool-metadata.js`, so the Tool Reference lists exactly the
 * tools the toolbar offers and cannot drift from them. A tool with no authored
 * entry below still appears, described by what the registry says and marked as
 * not yet documented - never with invented behaviour.
 *
 * EVERY TUTORIAL STEP HAS A TARGET
 * --------------------------------
 * A step names `target`, and the overlay highlights that element in the LIVE
 * application:
 *
 *   { kind: "category", id: "GEOMETRY" }  the real toolset button
 *   { kind: "tool", id: "line" }          the real tool button for that id
 *   { kind: "control", id: "drawingGridToggle" }
 *   { kind: "canvas" }                    the drawing area
 *   { kind: "guide" }                     the guide's own tutorial list
 *   { kind: "tutorial" }                  the overlay's own navigation
 *
 * {"menu", id} is still understood for a step about the menu bar itself, but
 * NO TUTORIAL OPENS ON ONE: the tutorial is already open when its steps begin,
 * so a first step that pointed at Help would be pointing at the door the
 * student just came through. The first step always names the real control or
 * canvas action the student has to use.
 *
 * "guide" and "tutorial" are the two targets that are not part of the drawing
 * workspace - they are the guide explaining itself, and both exist the moment
 * the guide is open. A step whose target cannot be found at run time (a
 * collapsed panel, a menu that moved) degrades to the target's own container
 * with a note, rather than pointing at nothing.
 *
 * TUTORIALS NEVER RUN A COMMAND. A step can SHOW where a control is; it cannot
 * press it. That is the rule that makes "a tutorial must not modify the
 * drawing" true by construction rather than by care.
 */

/*
 * ============================================================
 * THE ELEVEN SECTIONS
 * ============================================================
 *
 * In the order the toolset bar shows them, with Workspace & Navigation first
 * because it explains the frame the other ten are drawn in.
 *
 * `category` is the `data-category` the toolset button carries, and it is what
 * the section's Tool Reference reads its tools from. Workspace & Navigation has
 * no category: its reference is the general commands below.
 */
export const SECTIONS = [
  {
    id: "workspace",
    title: "Workspace & Navigation",
    icon: "hand",
    category: null,
    blurb:
      "The canvas, the menus and the commands that move or manage what is drawn.",
    description:
      "How the window is arranged, how to move around the sheet, and the general commands that act on objects rather than create them.",
  },
  {
    id: "geometry",
    title: "Geometry",
    icon: "shapes",
    category: "GEOMETRY",
    blurb:
      "Points, lines, triangles, rectangles, circles, arcs and polygons - with Select and the Coordinate System beside them.",
    description:
      "The eight shapes a drawing is built from: points, lines, triangles, rectangles, circles, arcs, regular polygons and polygons whose corners you place yourself - plus the Select tool and the Coordinate System, which every discipline shares.",
  },
  {
    id: "annotate",
    title: "Annotate",
    icon: "ruler",
    category: "ANNOTATE",
    blurb: "Dimensions, notes, labels, callouts, symbols and tables.",
    description:
      "Measurements and written information placed on the drawing: dimensions that follow the geometry, text and labels, callouts and tables.",
  },
  {
    id: "statics",
    title: "Statics",
    icon: "snap-inference",
    category: "STATICS",
    blurb: "Bodies, loads, supports, connections and beam diagrams.",
    description:
      "Free-body diagrams: bodies, applied loads and moments, supports, connections, and the analysis features that document forces.",
  },
  {
    id: "dynamics",
    title: "Dynamics",
    icon: "arrow-up-right",
    category: "DYNAMICS",
    blurb: "Particles, bodies, kinematics and mechanical elements.",
    description:
      "Motion: particles and rigid bodies, vectors, paths, springs, dampers and pulleys drawn as an engineering sketch.",
  },
  {
    id: "fluids",
    title: "Fluids",
    icon: "grid",
    category: "FLUIDS",
    blurb: "Runs, fittings, equipment and flow diagrams.",
    description:
      "Schematics of flow: pipework runs, fittings, equipment, flow indicators and the profile diagrams drawn beside them.",
  },
  {
    id: "thermodynamics",
    title: "Thermodynamics",
    icon: "maximize-2",
    category: "THERMODYNAMICS",
    blurb: "Process devices, cycles and property diagrams.",
    description:
      "Energy systems: tanks, control volumes, turbines and compressors, heat and work arrows, and the cycles drawn on property axes.",
  },
  {
    id: "heat",
    title: "Heat Transfer",
    icon: "grid",
    category: "HEAT TRANSFER",
    blurb: "Regions, walls, paths, boundaries and thermal circuits.",
    description:
      "Heat flow: regions and walls, conduction, convection and radiation paths, boundary conditions, sources and thermal circuits.",
  },
  {
    id: "solid",
    title: "Solid Mechanics",
    icon: "scan-search",
    category: "SOLID MECHANICS",
    blurb: "Stress elements and boundary stress on a body.",
    description:
      "Stress states: stress elements and the boundary stress drawn on a loaded plate, with their symbolic edge equations.",
  },
  {
    id: "controls",
    title: "Controls",
    icon: "shapes",
    category: "CONTROLS",
    blurb: "Blocks, gains, summing junctions and signal lines.",
    description:
      "Block diagrams: plants, gains, summing junctions and the signal lines that connect them into a system.",
  },
  {
    id: "math",
    title: "Math / Analysis",
    icon: "file-text",
    category: "MATH / ANALYSIS",
    blurb: "Points, vectors, graphs, equations and tangent constructions.",
    description:
      "The mathematical layer: points and vectors, functions drawn as graphs, typeset equations and the tangent and slope constructions derived from them.",
  },
];

export function sectionById(id) {
  return SECTIONS.find((section) => section.id === id) || null;
}

/*
 * ============================================================
 * TARGETS
 * ============================================================
 *
 * One helper per kind, so a tutorial reads as English rather than as object
 * literals, and so the overlay has one place to look for what a kind means.
 *
 * THE HELPERS THAT NAME A CONTROL DO SO BY `data-help-target`, not by a class
 * or an id guessed from the markup: the real Features tab, a property row, a
 * panel fold and the quick-access style controls all carry that attribute, and
 * `guide-targets.js` resolves it to the element the student actually presses.
 */
const menu = (id, label) => ({ kind: "menu", id, label });
const category = (id, label) => ({ kind: "category", id, label });
/*
 * A TOOL BUTTON.
 *
 * `extra` carries the OWNERSHIP a submenu child needs:
 *
 *   group     the parent row it hides behind (Bodies, Flow Paths, Loads,
 *             Graph), so the resolver opens that row before looking for it
 *   category  the toolset it is drawn in, when a tool id is ambiguous
 *
 * A tool that is NOT behind a group needs neither: the resolver opens the
 * toolset the button is drawn in. Select is handled below because it is listed
 * in EVERY toolset, so its copy must be the one on screen.
 */
const tool = (id, label, extra = {}) =>
  id === "select"
    ? /*
       * SELECT IS THE SHARED TOOL, LISTED IN EVERY TESTSET - so a target by tool
       * id would find the first copy on the page, which may be in a toolset that
       * is hidden. It is resolved inside GEOMETRY's own Tools panel, which is the
       * toolset the editor opens on, so a step about "put the tool away"
       * highlights a control that is really on screen.
       */
      control("select", label, { helpTarget: "tool-select", category: "GEOMETRY" })
    : { kind: "tool", id, label, ...extra };
const control = (id, label, extra = {}) => ({
  kind: "control",
  id,
  label,
  ...extra,
});

/*
 * A CONTROL FROM `CONTROLS`, with its stable help target attached. The entry
 * carries both the element's id (for a reader) and the `data-help-target` the
 * element really has (for the resolver) - so the highlight follows the control
 * through any change to its id or its markup.
 */
const ctl = (entry) => ({
  kind: "control",
  id: entry.id,
  label: entry.label,
  ...(entry.helpTarget ? { helpTarget: entry.helpTarget } : {}),
  ...(entry.inPanel ? { inPanel: entry.inPanel } : {}),
});


const canvas = (label) => ({ kind: "canvas", label });

/* The real Features tab button, by its stable help target. */
const featuresTab = (label) =>
  control("tab-features", label, { helpTarget: "tab-features" });

/*
 * A FEATURES PROPERTY ROW, by the schema key the panel draws it under. The row
 * carries `data-help-target="row-<key>"`, so the highlight is on the control
 * the student must change rather than on the panel around it.
 */
const field = (key, label, extra = {}) => ({
  kind: "featureField",
  field: key,
  label,
  ...extra,
});

/*
 * The guide's own screens, as targets. Used by a step that explains the guide
 * itself - the section list, the two tabs, the tutorial's navigation - so a
 * tour of the guide is made of the same steps as a tour of the drawing.
 */
export const GUIDE_TARGETS = {
  list: { kind: "guide", label: "the section list" },
  tabs: { kind: "guide", part: "tabs", label: "the Tutorials and Tool Reference tabs" },
  content: { kind: "guide", part: "content", label: "this section's contents" },
  navigation: { kind: "tutorial", label: "the tutorial navigation" },
};

/*
 * The real, stable ids the highlights are placed on. Named here so a tutorial
 * says "the grid toggle" and the overlay knows which element that is, without
 * either of them repeating a CSS selector.
 */
export const CONTROLS = {
  commandSearch: { id: "drawingCommandSearch", helpTarget: "command-search", label: "Command Search" },
  undo: { id: "drawingUndo", helpTarget: "undo", label: "Undo" },
  redo: { id: "drawingRedo", helpTarget: "redo", label: "Redo" },
  thickness: { id: "drawingThickness", helpTarget: "thickness", label: "Line thickness" },
  colour: { id: "drawingColor", helpTarget: "colour", label: "Drawing colour" },
  lineType: { id: "drawingLineType", helpTarget: "line-type", label: "Line type" },
  grid: { id: "drawingGridToggle", helpTarget: "grid-toggle", label: "Grid" },
  snap: { id: "drawingSnapToggle", helpTarget: "snap-toggle", label: "Snap" },
  dimensions: { id: "drawingDimensionsToggle", helpTarget: "dimensions-toggle", label: "Dimensions" },
  magnitudes: { id: "drawingMagnitudesToggle", helpTarget: "magnitudes-toggle", label: "Magnitudes" },
  fit: { id: "drawingFitView", helpTarget: "fit-view", label: "Fit drawing to view" },
  zoomOut: { id: "drawingZoomOut", helpTarget: "zoom-out", label: "Zoom out" },
  zoomIn: { id: "drawingZoomIn", helpTarget: "zoom-in", label: "Zoom in" },
  zoomValue: { id: "drawingZoomValue", helpTarget: "zoom-value", label: "Zoom percentage" },
  toolsPanel: { id: "drawingToolPanel", helpTarget: "tools-panel", label: "Tools panel" },
  toolList: { id: "drawingToolList", helpTarget: "tool-list", label: "the tool list" },
  inspector: { id: "drawingFeaturesPanel", helpTarget: "inspector", label: "Drawing inspector" },
  objectsTab: { id: "drawingPanelTabObjects", helpTarget: "tab-objects", label: "Objects tab" },
  featuresTab: { id: "drawingPanelTabFeatures", helpTarget: "tab-features", label: "Features tab" },
  sourceTab: { id: "drawingPanelTabSource", helpTarget: "tab-source", label: "Source tab" },
  statusBar: { id: "drawingToolMessage", helpTarget: "status-message", label: "Status line" },

  /*
   * THE FOLD CONTROLS. A target inside a folded inspector or a folded Tools
   * panel has no box at all, so `guide-targets.js` opens the panel from these
   * buttons - the same control the student would press.
   */
  inspectorFold: { id: "drawingFeaturesPanelToggle", helpTarget: "inspector-fold", label: "the inspector's HIDE / SHOW button" },
  toolsFold: { id: "drawingToolPanelToggle", helpTarget: "tools-fold", label: "the Tools panel's fold button" },

  /* The polygon's side-count box, which is what finishes a polygon. */
  polygonPrompt: { id: "polygonSidesInput", helpTarget: "polygon-sides-input", label: "the Number of Sides box" },
  polygonConfirm: { id: "polygonSidesConfirm", helpTarget: "polygon-sides-confirm", label: "the Number of Sides OK button" },
};

/*
 * ============================================================
 * TUTORIALS
 * ============================================================
 *
 * A tutorial is an ordered walkthrough of real work. Each step is one
 * instruction, shown beside the control it names, and the student does the
 * work themselves.
 *
 * TWO KINDS OF STEP
 * -----------------
 *
 *   INFORMATIONAL   `action: null`. Nothing to perform; Next advances it.
 *                   Used only where there is no meaningful interaction - an
 *                   introduction, or the explanation that comes before the
 *                   first thing the student does.
 *
 *   ACTION          `action: {...}`. The student must perform it in the real
 *                   interface. Next stays disabled until the application's
 *                   own state shows the action happened (`guide-actions.js`
 *                   says how each kind is checked), and the guide cursor keeps
 *                   demonstrating until then.
 *
 *     { kind: "category", category: "GEOMETRY" }     a toolset is pressed
 *     { kind: "openGroup", group: "body", tool: "beam" }  its group opened AND
 *                                                     one tool inside armed
 *     { kind: "tool",     tool: "rectangle" }        a tool is armed
 *     { kind: "create",   type: "rectangle" }        an object of that type exists
 *     { kind: "select",   type: "rectangle" }        such an object is selected
 *     { kind: "change",   type: "rectangle" }        its geometry was changed
 *     { kind: "property", property: "fill" }         a property changed
 *     { kind: "setting",  group: "display", key: "showDimensions", to: false }
 *     { kind: "source",   contains: "\\draw" }        the source was edited
 *     { kind: "panel",    panel: "features" }         a tab is showing
 *
 * `perform` is the instruction in the student's own words, and it is what the
 * panel shows while the action is outstanding.
 *
 * A STEP'S TARGET IS WHERE THE CURSOR DEMONSTRATES. It highlights and points
 * at a real control in the running application, and the gated step is what
 * makes that demonstration do actual teaching work: the student watches a real
 * control being pointed at, then uses it.
 *
 * These tutorials run in the TEMPORARY TUTORIAL WORKSPACE (see
 * `guide-workspace.js`), so the student draws for real without touching their
 * own sheet.
 */
/*
 * A CREATION THAT TAKES SEVERAL CLICKS IS TAUGHT IN SEVERAL STEPS.
 *
 * Each step of a multi-click creation is completed by exactly one more click of
 * the tool, so the student can never sit on a step that only a whole gesture
 * can finish. The number of clicks is read from the tool's own interaction in
 * `guide-demo.js`; there are as many steps here as that sequence has clicks.
 *
 * A step's `demoClicks` is the click it is about - the step whose text says
 * "Click 2 of 3" carries `demoClicks: 2` - so the picture on the sheet and the
 * words in the panel always describe the same click.
 */
/*
 * ============================================================
 * ONE OR TWO TUTORIALS PER SECTION, NOT ONE PER TOOL
 * ============================================================
 *
 * A section is a place students work, not a list of buttons, so it is taught
 * as a PLACE. Each section below offers AT MOST TWO tutorials, and each one is a
 * WORKFLOW - open the toolset, make something, change it, finish - rather than a
 * tour of a single button. Related tools are learned together because that is how
 * they are used: a line and the dimension that measures it, a beam with the load
 * that lands on it, a body with the support that holds it.
 *
 * THE SPLIT WHEN THERE ARE TWO is by what the student is DOING, not by which
 * toolset group a command happens to sit in:
 *
 *   the first   MAKING something - the section's core objects, built the way
 *               they are built in practice, and then edited on the sheet
 *   the second  the section's other half - its analysis, its documentation, or
 *               the objects that are placed ON the thing rather than being it
 *
 * A section that is really one job keeps one tutorial. The Tool Reference
 * beside the tutorials still lists every tool the registry offers, so nothing
 * is untaught: a tutorial teaches the WORKFLOW, the reference answers "what is
 * this button" - and neither repeats the other.
 *
 * A SECTION WITH A SINGLE WIDE TOOLSET gets its two tutorials split down the
 * middle of that toolset: Workspace and Geometry, Annotate and Math, each as
 * one round of making and one round of working on what was made.
 */
export const TUTORIALS = {
  /*
   * WORKSPACE & NAVIGATION - the frame the other ten sections are drawn in.
   *
   * Two tours. The first carries ONE object through the whole loop (make it,
   * put the tool away, find it, delete it, undo), because that loop is the same
   * for every tool in DAETUM. The second moves the VIEW only, which is the one
   * thing a student can do without changing the drawing.
   */
  workspace: [
    {
      id: "workspace-find-and-draw",
      title: "Find the tools, draw a line, then manage it",
      summary:
        "The whole loop once: choose a toolset, arm a tool, draw a line, put the tool away, inspect it, delete it and bring it back.",
      steps: [
        {
          target: category("GEOMETRY", "GEOMETRY"),
          title: "Choose the Geometry toolset",
          text: "The toolset row chooses which set of drawing tools the Tools panel lists. It is already on screen, so start here.",
          perform: "Click GEOMETRY in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "GEOMETRY" },
        },
        {
          target: tool("line", "Line"),
          title: "Arm the Line tool",
          text: "Pressing Line arms it. The status line at the bottom of the window then says what the tool wants next.",
          perform: "Click the Line tool in the Geometry tools list.",
          gesture: "click",
          action: { kind: "tool", tool: "line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw a line",
          text: "Press on the sheet and drag to the other end, or click once for each end. Snapping aligns the ends as you go.",
          perform: "Draw a line on the drawing area.",
          gesture: "drag",
          action: { kind: "create", type: "line", minLength: 20 },
        },
        {
          target: tool("select", "Select"),
          title: "Put the tool away",
          text: "Escape, or the Select tool, ends the line and hands the canvas back - the status line confirms it is Select again.",
          perform: "Press Escape, or click the Select tool.",
          gesture: "press",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Select the line",
          text: "In Select, clicking a feature selects it, and its properties appear in the inspector - one row per property.",
          perform: "Click the line in the drawing area.",
          gesture: "click",
          action: { kind: "select", type: "line" },
        },
        {
          target: featuresTab("Features tab"),
          title: "Look at its properties",
          text: "The Features tab edits whatever is selected - its endpoints, length, angle and appearance.",
          perform: "Open the Features tab.",
          gesture: "click",
          edits: "line",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: canvas("the drawing area"),
          title: "Delete it",
          text: "Delete removes the selected features. It is one history entry, so it can be undone - from Edit, the quick-access Undo button, or Ctrl+Z.",
          perform: "Press Delete to remove the selected line.",
          gesture: "press",
          action: { kind: "delete", type: "line" },
        },
        {
          target: ctl(CONTROLS.undo),
          title: "Bring it back",
          text: "Each command is one history entry. Undo steps it back; Redo steps it forward again.",
          perform: "Click Undo.",
          gesture: "click",
          action: { kind: "undo" },
        },
      ],
    },
    {
      id: "workspace-navigate",
      title: "Move around the sheet",
      summary:
        "Zoom about the pointer, zoom in steps, and fit the whole drawing - without touching the drawing itself.",
      steps: [
        {
          target: ctl(CONTROLS.zoomIn),
          title: "Zoom in one step",
          text: "The + button steps the zoom in about the centre of the view. The percentage between the buttons shows the result.",
          perform: "Click the + zoom button.",
          gesture: "click",
          action: { kind: "zoom", direction: "in" },
        },
        {
          target: canvas("the drawing area"),
          title: "Zoom about the pointer",
          text: "The mouse wheel zooms about wherever the pointer is, so the point you are looking at stays where it is.",
          perform: "Use the mouse wheel over the drawing area.",
          gesture: "scroll",
          action: { kind: "zoom", direction: "wheel" },
        },
        {
          target: ctl(CONTROLS.fit),
          title: "Fit the whole drawing",
          text: "Fit sets the zoom and pan so the whole drawing is visible. It changes nothing about the drawing itself.",
          perform: "Click the Fit button.",
          gesture: "click",
          action: { kind: "zoom", direction: "fit" },
        },
        {
          target: ctl(CONTROLS.statusBar),
          title: "Escape returns to Select",
          text: "Escape cancels the tool in progress and hands the canvas back to Select, leaving the view as it is.",
          perform: "Press Escape.",
          gesture: "press",
          action: { kind: "tool", tool: "select" },
        },
      ],
    },
  ],

  /*
   * GEOMETRY - the shapes a drawing is built from.
   *
   * Two tutorials, split by WHAT THE STUDENT IS DOING rather than one per tool,
   * because every shape is edited the same ways (create it, drag a grip, change
   * a Features row). The first takes the two simplest marks - a point and a line
   * - through that whole loop. The second builds the closed shapes (triangle,
   * rectangle, circle), whose placement differs by family: by corners, corner to
   * corner, and by centre.
   */
  geometry: [
    {
      id: "geometry-create-a-point",
      title: "Draw a line, then place a point",
      summary:
        "The two simplest marks: a line drawn end to end and given a dashed style with an arrowhead, then a point placed by one click and styled in Features.",
      steps: [
        {
          target: category("GEOMETRY", "GEOMETRY"),
          title: "Open the Geometry tools",
          text: "Geometry holds the eight Create primitives, listed under its Create heading in the order Point, Line, Triangle, Rectangle, Circle, Arc, Polygon, Freeform Polygon.",
          perform: "Click GEOMETRY in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "GEOMETRY" },
        },
        {
          target: tool("line", "Line"),
          title: "Arm the Line tool",
          text: "The Line tool sits below Point in the Create list. The status line asks for the line's start point once it is armed.",
          perform: "Click the Line tool in the Tools panel.",
          gesture: "click",
          action: { kind: "tool", tool: "line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the line's start point",
          text: "Click 1 of 2: click once where the line should begin. Nothing is drawn yet - the click only anchors the start - and the status line then asks for the line's endpoint.",
          perform: "Click the line's start point on the drawing area.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "line",
            minLength: 20,
            click: { kind: "point", tool: "line", type: "line", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the line's endpoint",
          text: "Click 2 of 2: click the far end. This second click completes the line, which is created and stays selected. (You can also press at the start and drag to the end in one gesture.)",
          perform: "Click the line's endpoint on the drawing area.",
          gesture: "click",
          action: {
            kind: "create",
            type: "line",
            minLength: 20,
            click: { kind: "point", tool: "line", type: "line", through: 2, commits: true },
          },
        },
        {
          target: tool("select", "Select"),
          title: "Switch to the Select tool",
          text: "To edit the line rather than draw another, press Escape (which always returns to Select) or press Select at the top of the Geometry Tools panel - Select is the shared tool, not one of Geometry's shapes.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag one end grip along the line",
          text: "The selected line shows a square grip at each end, plus a rotation handle above it. Press on the grip at one END and drag it: only that end moves, so the line grows, shrinks or swings about the other end, which stays exactly where it is.",
          perform: "Press on one endpoint's grip and drag it to a new place.",
          gesture: "drag",
          action: { kind: "change", type: "line", handle: { kind: "start", x: -0.26, y: 0.16 }, drag: { x: -0.12, y: 0.1 } },
        },
        {
          target: featuresTab("Features tab"),
          title: "Open the Features tab",
          text: "Features lists the line's Appearance - Colour, Style, Thickness, Begin Arrow and End Arrow - and its Transform.",
          perform: "Open the Features tab in the inspector.",
          gesture: "click",
          edits: "line",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: field("lineType", "the line's Style row"),
          edits: "line",
          title: "Set a dashed style",
          text: "Set Style to Dashed. The quick-access Line type control does the same thing to the selection, and either way it is undoable.",
          perform: "Choose Dashed for the line's Style.",
          gesture: "click",
          action: { kind: "property", type: "line", path: ["style", "lineType"], to: "dashed" },
        },
        {
          target: field("arrowEnd", "the line's End Arrow row"),
          edits: "line",
          title: "Add an end arrow",
          text: "Set End Arrow to Open Arrow. The drawing shows an open arrowhead at that end of the line.",
          perform: "Choose Open Arrow for End Arrow.",
          gesture: "click",
          action: { kind: "property", type: "line", path: ["style", "arrowEnd"], to: "open" },
        },
        {
          target: tool("point", "Point"),
          title: "Arm the Point tool",
          text: "The Point tool is the other single-click mark, listed directly above Line. Arming it asks you to specify a point.",
          perform: "Click the Point tool in the Tools panel.",
          gesture: "click",
          action: { kind: "tool", tool: "point" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the point",
          text: "Click once on the sheet. A point is defined by a single click, so it is created straight away and stays selected.",
          perform: "Click on the drawing area to place the point.",
          gesture: "click",
          action: {
            kind: "create",
            type: "point",
            click: { kind: "point", tool: "point", type: "point", through: 1, commits: true },
          },
        },
        {
          target: tool("select", "Select"),
          title: "Switch to the Select tool",
          text: "Only the Select tool moves or edits work already drawn. Select is the shared tool, listed under its own heading at the top of the Geometry Tools panel. Press Escape, which always returns to Select, or press Select there.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag the point on the canvas",
          text: "The selected point shows one grip, exactly on the point itself. Press on that grip and drag: the point follows the pointer, and the status line names any snap it finds.",
          perform: "Press on the point's grip and drag it to a new place.",
          gesture: "drag",
          action: { kind: "change", type: "point", handle: { kind: "position", x: 0, y: 0 }, drag: { x: 0.22, y: -0.12 } },
        },
        {
          target: featuresTab("Features tab"),
          title: "Open the Features tab",
          text: "Features lists the properties of the selected point: its Style (Dot or Cross), its Size (Small, Medium or Large) and its Colour.",
          perform: "Open the Features tab in the inspector.",
          gesture: "click",
          edits: "point",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: field("markerStyle", "the point's Style row"),
          edits: "point",
          title: "Change the marker style",
          text: "Set Style to Cross in the Features tab. The mark on the sheet changes from a dot to a cross.",
          perform: "Choose Cross for the point's Style.",
          gesture: "click",
          action: { kind: "property", type: "point", path: ["style", "markerStyle"], to: "cross" },
        },
        {
          target: field("stroke", "the point's Colour row"),
          edits: "point",
          title: "Change its colour",
          text: "Choose a different Colour. Like the canvas drag, a property change is one undoable edit.",
          perform: "Set the point's Colour to something else.",
          gesture: "click",
          action: { kind: "property", type: "point", property: "stroke" },
        },
        {
          target: tool("arc", "Arc"),
          title: "Arm Arc",
          text: "Arc carries a caret because it offers two construction methods - Centrepoint Arc and 3-Point Arc - opened in place.",
          perform: "Open the Arc menu, then arm an arc method.",
          gesture: "click",
          action: { kind: "openGroup", group: "arc", tool: "arc" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the arc",
          text: "Click the centre, then the start point, then the end point (or three points on the curve in 3-Point mode). The arc is created and stays selected.",
          perform: "Click out the arc's three points.",
          gesture: "click",
          action: { kind: "create", type: "arc" },
        },
        {
          target: tool("polygon", "Polygon"),
          title: "Arm Polygon",
          text: "Polygon also carries a caret, offering By Centre and By Sides; both finish with a Number of Sides prompt.",
          perform: "Open the Polygon menu, then arm a method.",
          gesture: "click",
          action: { kind: "openGroup", group: "polygon", tool: "polygon" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the polygon",
          text: "Click the centre and a radius point, then type the number of sides in the prompt and press OK. Three or more sides are required.",
          perform: "Place the polygon and confirm its side count.",
          gesture: "click",
          action: { kind: "create", type: "polygon" },
        },
        {
          target: tool("freeform-polygon", "Freeform Polygon"),
          title: "Arm Freeform Polygon",
          text: "The Freeform Polygon places each corner yourself - it has no method menu and arms straight away.",
          perform: "Click the Freeform Polygon tool.",
          gesture: "click",
          action: { kind: "tool", tool: "freeform-polygon" },
        },
        {
          target: canvas("the drawing area"),
          title: "Close the freeform polygon",
          text: "Click each corner in turn, then click the first corner again (or double-click, or press Enter) to close the outline.",
          perform: "Click the corners and close on the first.",
          gesture: "click",
          action: { kind: "create", type: "freeform-polygon" },
        },
        {
          target: tool("coordinate-system", "Coordinate System"),
          title: "Place a Coordinate System",
          text: "Under Reference, the Coordinate System orients everything drawn against it. It is a single click.",
          perform: "Click the Coordinate System tool, then the sheet.",
          gesture: "click",
          action: { kind: "openGroup", group: "coordinate-system", tool: "coordinate-system-2d" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click where the origin should be. The axes are placed there and can be edited like any feature.",
          perform: "Click on the drawing area to place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
      ],
    },
    {
      id: "geometry-draw-a-shape",
      title: "Build a triangle, a rectangle and a circle",
      summary:
        "Three closed shapes and the ways to place them - a triangle by its corners, a rectangle corner to corner, and a circle by its centre - then edit them from a grip and the Features tab.",
      steps: [
        {
          target: category("GEOMETRY", "GEOMETRY"),
          title: "Open the Geometry tools",
          text: "Triangle, Rectangle and Circle sit together in Geometry's Create list, in that order.",
          perform: "Click GEOMETRY in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "GEOMETRY" },
        },
        {
          target: tool("triangle", "Triangle"),
          title: "Activate the Triangle tool",
          text: "Click the Triangle tool in the Geometry Tools panel. The status line asks for the first point of the triangle.",
          perform: "Click the Triangle tool in the Tools panel.",
          gesture: "click",
          action: { kind: "tool", tool: "triangle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the first corner",
          text: "Click 1 of 3: click the triangle's first corner. It only anchors the corner - nothing is closed yet - and the status line asks for the second point.",
          perform: "Click the triangle's first corner.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "triangle",
            click: { kind: "point", tool: "triangle", type: "triangle", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the second corner",
          text: "Click 2 of 3: click the next corner. The first edge is drawn between the two, and the status line asks for the third point.",
          perform: "Click the triangle's second corner.",
          gesture: "click",
          demoClicks: 2,
          action: {
            kind: "create",
            type: "triangle",
            click: { kind: "point", tool: "triangle", type: "triangle", through: 2, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the third corner",
          text: "Click 3 of 3: this click completes the triangle - it closes the shape back to the first corner, and the triangle is created and stays selected.",
          perform: "Click the triangle's third corner.",
          gesture: "click",
          action: {
            kind: "create",
            type: "triangle",
            click: { kind: "point", tool: "triangle", type: "triangle", through: 3, commits: true },
          },
        },
        {
          target: tool("select", "Select"),
          title: "Switch to the Select tool",
          text: "Reshaping is an edit, so switch to the Select tool. The quickest way to it is Escape, which always returns to it.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag one corner grip",
          text: "The selected triangle shows a square grip on each of its three corners. Press on ONE corner's grip and drag it: that vertex follows the pointer and the other two corners stay exactly where they are, so the triangle reshapes.",
          perform: "Press on one corner grip and drag it to a new place.",
          gesture: "drag",
          action: { kind: "change", type: "triangle", handle: { kind: "vertex0", x: 0, y: -0.2 }, drag: { x: 0.08, y: -0.06 } },
        },
        {
          target: featuresTab("Features tab"),
          title: "Fill the triangle",
          text: "Features lists the triangle's Outline Colour, Fill, Fill Colour and Thickness. Set Fill to Solid, and the Fill Colour row appears beneath it.",
          perform: "Open the Features tab, then set Fill to Solid.",
          gesture: "click",
          edits: "triangle",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: field("fillMode", "the triangle's Fill row"),
          edits: "triangle",
          title: "Choose a solid fill",
          text: "Set Fill to Solid. The triangle on the sheet is now filled, and the edit is undoable.",
          perform: "Set the triangle's Fill to Solid.",
          gesture: "click",
          action: { kind: "property", type: "triangle", path: ["style", "fillMode"], to: "solid" },
        },
        {
          target: tool("rectangle", "Rectangle"),
          title: "Switch to the Rectangle tool",
          text: "Click the Rectangle tool in the Geometry Tools panel. Arming it takes the canvas away from Select, so nothing is edited by accident.",
          perform: "Click the Rectangle tool in the Tools panel.",
          gesture: "click",
          action: { kind: "tool", tool: "rectangle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the rectangle's first corner",
          text: "Click 1 of 2: click one corner of the rectangle. This is only the anchor, and the status line asks for the opposite corner.",
          perform: "Click the rectangle's first corner.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "rectangle",
            click: { kind: "point", tool: "rectangle", type: "rectangle", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the opposite corner",
          text: "Click 2 of 2: click the opposite corner. This completes the rectangle, which is created and selected. Holding Shift on this click makes it a square.",
          perform: "Click the rectangle's opposite corner.",
          gesture: "click",
          action: {
            kind: "create",
            type: "rectangle",
            click: { kind: "point", tool: "rectangle", type: "rectangle", through: 2, commits: true },
          },
        },
        {
          target: tool("select", "Select"),
          title: "Switch to the Select tool",
          text: "Resizing is an edit, so switch to the Select tool: press Escape, which always returns to it.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag a corner grip outward",
          text: "The selected rectangle shows a square grip on each of its four corners, plus a rotation handle above it. Press on the grip at the LOWER-RIGHT corner and drag it outwards: the corner follows the pointer and the opposite corner stays exactly where it is, so the rectangle grows in both directions.",
          perform: "Press on the lower-right corner grip and drag it outward.",
          gesture: "drag",
          action: { kind: "change", type: "rectangle", handle: { kind: "corner1", x: 0.2, y: -0.15 }, drag: { x: 0.1, y: -0.08 } },
        },
        {
          target: featuresTab("Features tab"),
          title: "Fill the rectangle",
          text: "Features lists the rectangle's Outline Colour, Fill, Fill Colour and Thickness. Set Fill to Solid, and its Fill Colour row appears beneath.",
          perform: "Open the Features tab, then set Fill to Solid.",
          gesture: "click",
          edits: "rectangle",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: field("fillMode", "the rectangle's Fill row"),
          edits: "rectangle",
          title: "Choose a solid fill",
          text: "Set Fill to Solid. The shape on the sheet is now filled - the same edit a colour change would be, and undoable.",
          perform: "Set Fill to Solid.",
          gesture: "click",
          action: { kind: "property", type: "rectangle", path: ["style", "fillMode"], to: "solid" },
        },
        {
          target: tool("circle", "Circle"),
          title: "Switch to the Circle tool",
          text: "The next shape is a circle, whose placement is centre-then-radius rather than corner-to-corner.",
          perform: "Click the Circle tool in the Tools panel.",
          gesture: "click",
          action: { kind: "tool", tool: "circle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the circle's centre",
          text: "Click 1 of 2: click where the centre should be. Nothing is drawn yet - it anchors the centre - and the status line then asks for the radius.",
          perform: "Click the circle's centre.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "circle",
            minLength: 20,
            click: { kind: "point", tool: "circle", type: "circle", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Click a point on the circumference",
          text: "Click 2 of 2: click a point on the rim. The distance between the two clicks is the radius, and this click completes the circle, which is created and selected.",
          perform: "Click a point on the circle's circumference.",
          gesture: "click",
          action: {
            kind: "create",
            type: "circle",
            minLength: 20,
            click: { kind: "point", tool: "circle", type: "circle", through: 2, commits: true },
          },
        },
        {
          target: tool("select", "Select"),
          title: "Switch to the Select tool",
          text: "Editing the circle needs the Select tool, the only tool that acts on work already drawn. Press Escape to return to it.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag the radius grip outward",
          text: "The selected circle shows a grip at its centre and a second grip on the rim. Press on the RIM grip and drag it away from the centre: the radius grows to meet the pointer and the centre stays exactly where it is.",
          perform: "Press on the rim grip and drag it outward to enlarge the circle.",
          gesture: "drag",
          action: { kind: "change", type: "circle", handle: { kind: "radius", x: 0.14, y: 0 }, drag: { x: 0.08, y: -0.02 } },
        },
      ],
    },
  ],

  /*
   * ANNOTATE - a fully dimensioned, labelled detail.
   *
   * Two tutorials that together produce ONE readable drawing: the first makes
   * the measured part, the second writes its explanation onto it. Every command
   * the section offers appears where it belongs in that drawing, not as a
   * parade of lookalike marks.
   */
  annotate: [
    {
      id: "annotate-measure-a-plate",
      title: "Dimension a bracket plate",
      summary:
        "A rectangular plate, measured across and between its ends - and turned at an angle where its edges are not square to the sheet.",
      prelude: { recipe: "rectangle", what: "a plate to dimension" },
      steps: [
        {
          target: category("ANNOTATE", "ANNOTATE"),
          title: "Open Annotate",
          text: "Annotate holds the measurements and the writing that go ON a drawing: Length and Angle, then Text, Callouts, Symbols and Tables.",
          perform: "Click ANNOTATE in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "ANNOTATE" },
        },
        {
          target: tool("dimension", "Length"),
          title: "Arm Length",
          text: "Length is the overall dimension - the distance between two points. The status line asks for the first endpoint.",
          perform: "Click the Length tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dimension" },
        },
        {
          target: canvas("the drawing area"),
          title: "Dimension across the plate",
          text: "Click the two left corners of the plate, then the place above it the dimension line should sit. Snapping lands each end exactly on the corner.",
          perform: "Dimension the plate's width.",
          gesture: "click",
          action: { kind: "create", type: "dimension" },
        },
        {
          target: tool("angle", "Angle"),
          title: "Arm Angle",
          text: "Angle reads the angle between two lines - here, the plate's bottom edge and its right edge, to show the corner is square.",
          perform: "Click the Angle tool.",
          gesture: "click",
          action: { kind: "tool", tool: "angle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Dimension the corner angle",
          text: "Click the bottom edge, then the right edge, then the arc's radius. The angle is drawn inside the corner.",
          perform: "Dimension the plate's corner angle.",
          gesture: "click",
          action: { kind: "create", type: "angle" },
        },
        {
          target: field("dimensionLabelText", "the Length's text row"),
          edits: "dimension",
          title: "Label it 'plate width'",
          text: "With the dimension selected, set its text row so the measurement reads as the quantity it is, not just a number.",
          perform: "Open Features and set the dimension's label text.",
          gesture: "click",
          action: { kind: "property", type: "dimension", property: "dimensionLabelText" },
        },
        {
          target: ctl(CONTROLS.dimensions),
          title: "Hide then restore the dimensions",
          text: "The Dimensions switch draws the measurements or hides them - it never deletes them, so a clean sheet keeps its measurements one press away.",
          perform: "Click the Dimensions switch.",
          gesture: "click",
          action: { kind: "setting", group: "display", key: "showDimensions", to: false },
        },
      ],
    },
    {
      id: "annotate-label-the-plate",
      title: "Label the plate with a title block",
      summary:
        "A note naming the part, a callout pointing at its edge, a symbol on the drawing and a small table of its properties.",
      prelude: { recipe: "rectangle", what: "a plate to label" },
      steps: [
        {
          target: category("ANNOTATE", "ANNOTATE"),
          title: "Open Annotate",
          text: "The written annotations are grouped under Text and Callouts.",
          perform: "Click ANNOTATE in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "ANNOTATE" },
        },
        {
          target: tool("note", "Note / Text"),
          title: "Arm Note / Text",
          text: "A note is free writing - the title of the drawing. It is placed with one click.",
          perform: "Click the Note / Text tool.",
          gesture: "click",
          action: { kind: "tool", tool: "note" },
        },
        {
          target: canvas("the drawing area"),
          title: "Title the drawing",
          text: "Click above the plate and type 'BRACKET PLATE'. It sits clear of the geometry and the dimensions.",
          perform: "Place the title note above the plate.",
          gesture: "click",
          action: { kind: "create", type: "note" },
        },
        {
          target: tool("label", "Label"),
          title: "Arm Label",
          text: "A label names a feature itself - here the plate's material, placed beside it.",
          perform: "Click the Label tool.",
          gesture: "click",
          action: { kind: "tool", tool: "label" },
        },
        {
          target: canvas("the drawing area"),
          title: "Label the material",
          text: "Click beside the plate to place the label and type its text.",
          perform: "Place a material label beside the plate.",
          gesture: "click",
          action: { kind: "create", type: "label" },
        },
        {
          target: tool("callout", "Callout"),
          title: "Arm Callout",
          text: "A callout points at the geometry it describes - a leader with text, used for the plate's edge treatment.",
          perform: "Click the Callout tool.",
          gesture: "click",
          action: { kind: "tool", tool: "callout" },
        },
        {
          target: canvas("the drawing area"),
          title: "Point the callout at the edge",
          text: "Click the plate, then click where the callout's text should sit. It stays attached to the plate it names.",
          perform: "Create a callout on the plate's edge.",
          gesture: "click",
          action: { kind: "create", type: "callout" },
        },
        {
          target: tool("symbol", "Symbol"),
          title: "Arm Symbol",
          text: "A symbol places a drawing-standard mark - here a surface-finish symbol on the plate's face.",
          perform: "Click the Symbol tool.",
          gesture: "click",
          action: { kind: "tool", tool: "symbol" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the symbol",
          text: "Click on the plate's face to place the symbol where the finish applies.",
          perform: "Place a symbol on the plate.",
          gesture: "click",
          action: { kind: "create", type: "symbol" },
        },
        {
          target: tool("table", "Table"),
          title: "Arm Table",
          text: "A table is the drawing's data block - the properties a reader needs but cannot see on the geometry.",
          perform: "Click the Table tool.",
          gesture: "click",
          action: { kind: "tool", tool: "table" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the table",
          text: "Click below the plate for the table's corner. It is edited in Features like any other feature.",
          perform: "Place the properties table under the plate.",
          gesture: "click",
          action: { kind: "create", type: "table" },
        },
      ],
    },
  ],

  /*
   * STATICS - a complete free-body diagram.
   *
   * The first tutorial builds the FBD itself: a beam on two supports with a load
   * and its reactions - the diagram a statics problem begins with. The second
   * adds the analysis and documentation that go beside it.
   */
  statics: [
    {
      id: "statics-free-body",
      title: "Build the free-body diagram of a simply supported beam",
      summary:
        "A beam on a pin and a roller, carrying a load and a moment - the complete diagram a first statics problem needs.",
      steps: [
        {
          target: category("STATICS", "STATICS"),
          title: "Open Statics",
          text: "Statics is organised into Select, Create (Bodies, Loads, Supports, Connections), Analysis and Reference.",
          perform: "Click STATICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "STATICS" },
        },
        {
          target: tool("body", "Bodies"),
          title: "Open Bodies and arm Beam",
          text: "The beam is the body the whole diagram is about. Bodies opens in place; a Beam is drawn between two points.",
          perform: "Open Bodies, then arm Beam.",
          gesture: "click",
          action: { kind: "openGroup", group: "body", tool: "beam" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the beam",
          text: "Click the left end, then the right end. A level beam along the bottom of the sheet leaves room above it for the loads.",
          perform: "Draw the beam.",
          gesture: "click",
          action: { kind: "create", type: "beam", minLength: 60 },
        },
        {
          target: tool("support", "Supports"),
          title: "Open Supports and arm Pin Support",
          text: "A simply supported beam is held by a pin at one end and a roller at the other. The pin takes the reaction in both directions.",
          perform: "Open Supports, then arm Pin Support.",
          gesture: "click",
          action: { kind: "openGroup", group: "support", tool: "pin-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Pin the left end",
          text: "Click the beam's left end. The support snaps onto it and stands for the reaction the problem asks for.",
          perform: "Place a pin support at the beam's left end.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
        {
          target: tool("roller-support", "Roller Support"),
          title: "Arm Roller Support",
          text: "The roller takes the vertical reaction only, so the right end can slide - the standard second support.",
          perform: "Arm Roller Support.",
          gesture: "click",
          action: { kind: "tool", tool: "roller-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Roll the right end",
          text: "Click the beam's right end. Pin plus roller is a determinate beam.",
          perform: "Place a roller support at the beam's right end.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
        {
          target: tool("load", "Loads"),
          title: "Open Loads and arm Point Load",
          text: "The load is what the beam carries. A Point Load is a concentrated force applied at one place.",
          perform: "Open Loads, then arm Point Load.",
          gesture: "click",
          action: { kind: "openGroup", group: "load", tool: "point-force" },
        },
        {
          target: canvas("the drawing area"),
          title: "Apply the point load",
          text: "Click the beam at the point the force acts. The load attaches to the beam and its arrow is drawn downward.",
          perform: "Apply a point load at mid-span.",
          gesture: "click",
          action: { kind: "create", type: "force" },
        },
        {
          target: tool("moment", "Moment"),
          title: "Arm Moment",
          text: "An applied moment turns the body without a force. It is placed with one click.",
          perform: "Click the Moment tool.",
          gesture: "click",
          action: { kind: "tool", tool: "moment" },
        },
        {
          target: canvas("the drawing area"),
          title: "Apply the moment",
          text: "Click the beam near one end to place the turning moment that completes the loading.",
          perform: "Apply a moment to the beam.",
          gesture: "click",
          action: { kind: "create", type: "moment" },
        },
        {
          target: featuresTab("Features tab"),
          title: "Check the load's magnitude",
          text: "Features holds the load's magnitude and direction, so a force drawn by eye is given its exact value.",
          perform: "Open the Features tab for the load.",
          gesture: "click",
          edits: "force",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: tool("distributed-load", "Distributed Load"),
          title: "Add a uniform load",
          text: "A beam also carries its own weight and any uniform load - drawn as a distributed load along part of its length.",
          perform: "Arm Distributed Load, then drag along the beam.",
          gesture: "click",
          action: { kind: "openGroup", group: "load", tool: "distributed-load" },
        },
        {
          target: canvas("the drawing area"),
          title: "Spread the uniform load",
          text: "Drag along the beam's length to spread the load across it.",
          perform: "Apply a distributed load.",
          gesture: "drag",
          action: { kind: "create", type: "load" },
        },
        {
          target: tool("varying-distributed-load", "Varying Distributed Load"),
          title: "Arm Varying Distributed Load",
          text: "A load that changes along the length - a triangular load - is drawn the same way but with a sloped top edge.",
          perform: "Click the Varying Distributed Load tool.",
          gesture: "click",
          action: { kind: "tool", tool: "varying-distributed-load" },
        },
        {
          target: canvas("the drawing area"),
          title: "Apply the varying load",
          text: "Drag along the beam for the varying load.",
          perform: "Apply a varying distributed load.",
          gesture: "drag",
          action: { kind: "create", type: "varying-load" },
        },
        {
          target: tool("fixed-support", "Fixed Support"),
          title: "Arm Fixed Support",
          text: "A fixed support is a cantilever's root - it takes reaction forces AND a reaction moment.",
          perform: "Open Supports, then arm Fixed Support.",
          gesture: "click",
          action: { kind: "openGroup", group: "support", tool: "fixed-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Fix an end",
          text: "Click the beam's left end to clamp it.",
          perform: "Place a fixed support.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
        {
          target: tool("smooth-support", "Smooth Support"),
          title: "Arm Smooth Support",
          text: "A smooth support bears against a surface without friction - a lever resting on a lug.",
          perform: "Click the Smooth Support tool.",
          gesture: "click",
          action: { kind: "tool", tool: "smooth-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Rest it on the beam",
          text: "Click the beam where the smooth contact holds it.",
          perform: "Place a smooth support.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
        {
          target: tool("connection", "Connections"),
          title: "Open Connections and arm Pin Connection",
          text: "A connection joins two members. A pin connection lets them rotate about the joint.",
          perform: "Open Connections, then arm Pin Connection.",
          gesture: "click",
          action: { kind: "openGroup", group: "connection", tool: "pin-connection" },
        },
        {
          target: canvas("the drawing area"),
          title: "Joint two members",
          text: "Click the two places the pinned joint connects.",
          perform: "Place a pin connection.",
          gesture: "click",
          action: { kind: "create", type: "connection" },
        },
        {
          target: tool("fixed-connection", "Fixed Connection"),
          title: "Arm Fixed Connection",
          text: "A fixed connection carries moment as well as force - a welded joint.",
          perform: "Click the Fixed Connection tool.",
          gesture: "click",
          action: { kind: "tool", tool: "fixed-connection" },
        },
        {
          target: canvas("the drawing area"),
          title: "Weld a joint",
          text: "Click the two places the rigid joint connects.",
          perform: "Place a fixed connection.",
          gesture: "click",
          action: { kind: "create", type: "connection" },
        },
        {
          target: tool("slider-connection", "Slider Connection"),
          title: "Arm Slider Connection",
          text: "A slider connection lets the members slide relative to each other - a guided joint.",
          perform: "Click the Slider Connection tool.",
          gesture: "click",
          action: { kind: "tool", tool: "slider-connection" },
        },
        {
          target: canvas("the drawing area"),
          title: "Guide the joint",
          text: "Click the two places the sliding joint connects.",
          perform: "Place a slider connection.",
          gesture: "click",
          action: { kind: "create", type: "connection" },
        },
      ],
    },
    {
      id: "statics-beam-diagrams",
      title: "Document the beam with its diagrams",
      summary:
        "A truss and a cable for the other members, then the shear, moment and axial diagrams drawn under the beam, with the load resolved.",
      prelude: { recipe: "beam", what: "a beam to document" },
      steps: [
        {
          target: category("STATICS", "STATICS"),
          title: "Open Statics",
          text: "The Analysis section documents the beam rather than solving it: the diagrams are the student's own reasoning, drawn.",
          perform: "Click STATICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "STATICS" },
        },
        {
          target: tool("truss", "Truss"),
          title: "Add a truss",
          text: "A truss is a member made of triangulated bars - it carries the frame between the beam and the supports.",
          perform: "Open Bodies, then arm Truss.",
          gesture: "click",
          action: { kind: "openGroup", group: "body", tool: "truss" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the truss",
          text: "Click the truss's two ends; its members are drawn between them.",
          perform: "Draw a truss.",
          gesture: "click",
          action: { kind: "create", type: "truss" },
        },
        {
          target: tool("cable", "Cable"),
          title: "Arm Cable",
          text: "A cable carries only tension - it hangs a load from the beam's end.",
          perform: "Click the Cable tool.",
          gesture: "click",
          action: { kind: "tool", tool: "cable" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the cable",
          text: "Click its two ends, upward from the beam.",
          perform: "Draw a cable.",
          gesture: "click",
          action: { kind: "create", type: "cable" },
        },
        {
          target: tool("rigid-body", "Rigid Body"),
          title: "Arm Rigid Body",
          text: "A rigid body is a block that carries a load without deforming - the bracket the beam is fixed to.",
          perform: "Click the Rigid Body tool.",
          gesture: "click",
          action: { kind: "tool", tool: "rigid-body" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the body",
          text: "Drag its two corners beside the beam.",
          perform: "Draw a rigid body.",
          gesture: "drag",
          action: { kind: "create", type: "rigid-body" },
        },
        {
          target: tool("particle", "Particle"),
          title: "Arm Particle",
          text: "A particle is a point mass - the weight hung on the cable or the beam.",
          perform: "Click the Particle tool.",
          gesture: "click",
          action: { kind: "tool", tool: "particle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the particle",
          text: "Click where the point mass hangs.",
          perform: "Place a particle.",
          gesture: "click",
          action: { kind: "create", type: "particle" },
        },
        {
          target: tool("coordinate-system", "Coordinate System"),
          title: "Arm Coordinate System",
          text: "The coordinate system in Reference sets the axes the diagrams are drawn against.",
          perform: "Click the Coordinate System tool.",
          gesture: "click",
          action: { kind: "tool", tool: "coordinate-system" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click at the beam's left support.",
          perform: "Place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
        {
          target: tool("shear-force-diagram", "Shear Force (SFD)"),
          title: "Arm Shear Force (SFD)",
          text: "The SFD carries a caret because it offers Sketch and Plot modes. Align its box under the beam so the two read together.",
          perform: "Click the Shear Force (SFD) tool.",
          gesture: "click",
          action: { kind: "tool", tool: "shear-force-diagram" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the shear diagram",
          text: "Drag the diagram's box directly under the beam, its ends lined up with the beam's supports.",
          perform: "Draw the shear-force diagram under the beam.",
          gesture: "drag",
          action: { kind: "create", type: "shear-force-diagram" },
        },
        {
          target: tool("bending-moment-diagram", "Bending Moment (BMD)"),
          title: "Arm Bending Moment (BMD)",
          text: "The BMD goes below the shear diagram, on the same vertical alignment, so the two describe the beam in one column.",
          perform: "Click the Bending Moment (BMD) tool.",
          gesture: "click",
          action: { kind: "tool", tool: "bending-moment-diagram" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the moment diagram",
          text: "Drag its box under the shear diagram, aligned with it.",
          perform: "Draw the bending-moment diagram under the shear diagram.",
          gesture: "drag",
          action: { kind: "create", type: "bending-moment-diagram" },
        },
        {
          target: tool("axial-force-diagram", "Axial Force (AFD)"),
          title: "Arm Axial Force (AFD)",
          text: "The AFD shows axial force - it matters for a member in tension or compression, so it is drawn beside the other two.",
          perform: "Click the Axial Force (AFD) tool.",
          gesture: "click",
          action: { kind: "tool", tool: "axial-force-diagram" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axial diagram",
          text: "Drag its box beside the moment diagram, keeping the three diagrams in one block.",
          perform: "Draw the axial-force diagram.",
          gesture: "drag",
          action: { kind: "create", type: "axial-force-diagram" },
        },
        {
          target: tool("resultant", "Resultant"),
          title: "Arm Resultant",
          text: "When a body carries several forces, a Resultant draws their sum as one arrow - the single force that stands for them all.",
          perform: "Click the Resultant tool.",
          gesture: "click",
          action: { kind: "tool", tool: "resultant" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the resultant",
          text: "Click the forces to combine. The resultant is drawn from the same origin as the others.",
          perform: "Draw a resultant of the applied forces.",
          gesture: "click",
          action: { kind: "create", type: "resultant" },
        },
        {
          target: tool("force-components", "Force Components"),
          title: "Arm Force Components",
          text: "Force Components splits one drawn force into its x and y parts, which is how the equilibrium equations are written.",
          perform: "Click the Force Components tool.",
          gesture: "click",
          action: { kind: "tool", tool: "force-components" },
        },
        {
          target: canvas("the drawing area"),
          title: "Resolve a force",
          text: "Click the force on the beam. The components are drawn from the same origin, so the resolved vectors line up with the original.",
          perform: "Resolve a force into its components.",
          gesture: "click",
          action: { kind: "create", type: "force-components" },
        },
        {
          target: tool("reference-point", "Reference Point"),
          title: "Arm Reference Point",
          text: "A Reference Point marks a named position the dimensions and diagrams are measured from - the beam's datum.",
          perform: "Click the Reference Point tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-point" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the datum",
          text: "Click the beam's left support to mark it as the datum for every measurement.",
          perform: "Place a reference point at the left support.",
          gesture: "click",
          action: { kind: "create", type: "reference-point" },
        },
        {
          target: tool("reference-line", "Reference Line"),
          title: "Arm Reference Line",
          text: "A Reference Line is construction geometry - a line to measure from that is not part of the part.",
          perform: "Click the Reference Line tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the reference line",
          text: "Drag a vertical reference line from the datum to the diagrams, so the load's position can be read across them.",
          perform: "Draw a vertical reference line through the datum.",
          gesture: "click",
          action: { kind: "create", type: "reference-line" },
        },
        {
          target: tool("reference-arc", "Reference Arc"),
          title: "Arm Reference Arc",
          text: "A Reference Arc is a construction arc - here the path the beam's ends would follow if it deflected.",
          perform: "Open Reference Arc and arm a method.",
          gesture: "click",
          action: { kind: "openGroup", group: "statics-reference", tool: "reference-arc" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the reference arc",
          text: "Click the centre, then the start and end of the arc.",
          perform: "Draw a reference arc.",
          gesture: "click",
          action: { kind: "create", type: "reference-arc" },
        },
      ],
    },
  ],

  /*
   * DYNAMICS - a vibrating system, drawn as one figure.
   *
   * The first tutorial places the body and the spring-damper that acts on it;
   * the second gives it a velocity and the reference geometry the motion is
   * read against. Both meet in the same picture.
   */
  dynamics: [
    {
      id: "dynamics-bodies-and-motion",
      title: "Model a mass on a spring-damper",
      summary:
        "A rigid body on a spring and a damper - the single-degree-of-freedom system a vibration problem starts from - then a velocity on it.",
      steps: [
        {
          target: category("DYNAMICS", "DYNAMICS"),
          title: "Open Dynamics",
          text: "Dynamics organises its tools into Select, Create (Bodies, Kinematics, Mechanical Elements) and Reference.",
          perform: "Click DYNAMICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "DYNAMICS" },
        },
        {
          target: tool("dynamics-bodies", "Bodies"),
          title: "Open Bodies and arm Rigid Body",
          text: "The mass is an extended body, not a point - a Rigid Body is drawn from one corner to the other.",
          perform: "Open Bodies, then arm Rigid Body.",
          gesture: "click",
          action: { kind: "openGroup", group: "dynamics-bodies", tool: "dynamics-rigid-body" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the mass",
          text: "Drag from one corner of the body to the other, placing it centrally so the elements can reach it from the ground line.",
          perform: "Draw the rigid body.",
          gesture: "drag",
          action: { kind: "create", type: "dynamics-rigid-body" },
        },
        {
          target: tool("dynamics-mechanical", "Mechanical Elements"),
          title: "Open Mechanical Elements and arm Spring",
          text: "A spring is drawn as a zigzag spanning two points - it stands for the elastic restoring force.",
          perform: "Open Mechanical Elements, then arm Spring.",
          gesture: "click",
          action: { kind: "openGroup", group: "dynamics-mechanical", tool: "dynamics-spring" },
        },
        {
          target: canvas("the drawing area"),
          title: "Span the spring from ground to mass",
          text: "Press on the ground line under the mass and release on the body. The spring spans the gap, so moving the body stretches it.",
          perform: "Draw a spring from the ground to the mass.",
          gesture: "drag",
          action: { kind: "create", type: "dynamics-spring" },
        },
        {
          target: tool("dynamics-damper", "Viscous Damper"),
          title: "Arm Viscous Damper",
          text: "The damper adds the viscous force that opposes motion; it is drawn beside the spring as a housing and rod.",
          perform: "Click the Viscous Damper tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dynamics-damper" },
        },
        {
          target: canvas("the drawing area"),
          title: "Attach the damper",
          text: "Span it from the ground to the mass, parallel to the spring - the standard spring-damper pair.",
          perform: "Draw a damper from the ground to the mass.",
          gesture: "drag",
          action: { kind: "create", type: "dynamics-damper" },
        },
        {
          target: tool("dynamics-kinematics", "Kinematics"),
          title: "Open Kinematics and arm Polar Vector",
          text: "Kinematics describes the motion. A Polar Vector is a linear velocity or acceleration drawn from the body.",
          perform: "Open Kinematics, then arm Polar Vector.",
          gesture: "click",
          action: { kind: "openGroup", group: "dynamics-kinematics", tool: "dynamics-polar-vector" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the velocity",
          text: "Press on the mass and drag horizontally, in the direction of travel. Its length is the magnitude.",
          perform: "Draw a velocity vector from the mass.",
          gesture: "drag",
          action: { kind: "create", type: "dynamics-polar-vector" },
        },
        {
          target: tool("dynamics-angular-vector", "Angular Vector"),
          title: "Arm Angular Vector",
          text: "An Angular Vector shows rotation - the body's angular velocity about its centre.",
          perform: "Click the Angular Vector tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dynamics-angular-vector" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the rotation",
          text: "Press at the body's centre and drag out to sweep the rotation symbol.",
          perform: "Draw an angular velocity on the mass.",
          gesture: "drag",
          action: { kind: "create", type: "dynamics-angular-vector" },
        },
      ],
    },
    {
      id: "dynamics-element-and-reference",
      title: "Add a second element and its reference frame",
      summary:
        "A combined spring-damper and a pulley on the same model, with the coordinate system and reference geometry the motion is measured against.",
      prelude: { recipe: "rigid-body", what: "a body to hang elements on" },
      steps: [
        {
          target: category("DYNAMICS", "DYNAMICS"),
          title: "Open Dynamics",
          text: "Mechanical Elements also holds the combined spring-damper and the pulley.",
          perform: "Click DYNAMICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "DYNAMICS" },
        },
        {
          target: tool("dynamics-spring-damper", "Spring-Damper Element"),
          title: "Open Mechanical Elements and arm Spring-Damper",
          text: "The combined element draws the spring and the damper in parallel as one fitting.",
          perform: "Open Mechanical Elements, then arm Spring-Damper Element.",
          gesture: "click",
          action: { kind: "openGroup", group: "dynamics-mechanical", tool: "dynamics-spring-damper" },
        },
        {
          target: canvas("the drawing area"),
          title: "Span the combined element",
          text: "Drag between the body and the ground line, beside the existing elements.",
          perform: "Draw a combined spring-damper.",
          gesture: "drag",
          action: { kind: "create", type: "dynamics-spring-damper" },
        },
        {
          target: tool("dynamics-pulley", "Pulley"),
          title: "Arm Pulley",
          text: "A pulley turns a rope around a wheel; it is placed by dragging out from its centre.",
          perform: "Click the Pulley tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dynamics-pulley" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the pulley above the body",
          text: "Press at the pulley's centre and drag out to set its radius, above the mass so the rope runs up to it.",
          perform: "Place a pulley above the mass.",
          gesture: "drag",
          action: { kind: "create", type: "dynamics-pulley" },
        },
        {
          target: tool("dynamics-particle", "Particle"),
          title: "Open Bodies and arm Particle",
          text: "A Particle is a point mass - the block on the other end of the pulley rope.",
          perform: "Open Bodies, then arm Particle.",
          gesture: "click",
          action: { kind: "openGroup", group: "dynamics-bodies", tool: "dynamics-particle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the counterweight",
          text: "Click beside the pulley to place the point mass the rope carries.",
          perform: "Place a particle as the counterweight.",
          gesture: "click",
          action: { kind: "create", type: "dynamics-particle" },
        },
        {
          target: tool("dynamics-coordinate-system", "Coordinate System"),
          title: "Arm Coordinate System",
          text: "The coordinate system orients the whole figure - the axes the vectors are measured in.",
          perform: "Click the Coordinate System tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dynamics-coordinate-system" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click at the bottom-left of the figure to place the origin.",
          perform: "Place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
        {
          target: tool("dynamics-reference-point", "Reference Point"),
          title: "Arm Reference Point",
          text: "A reference point marks the datum the displacements are measured from.",
          perform: "Click the Reference Point tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dynamics-reference-point" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the datum",
          text: "Click the body's equilibrium position.",
          perform: "Place a reference point at the body's rest position.",
          gesture: "click",
          action: { kind: "create", type: "reference-point" },
        },
        {
          target: tool("dynamics-reference-line", "Reference Line"),
          title: "Arm Reference Line",
          text: "The reference line shows the direction the displacement is measured along.",
          perform: "Click the Reference Line tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dynamics-reference-line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the reference line",
          text: "Drag a horizontal line through the datum.",
          perform: "Draw a horizontal reference line.",
          gesture: "click",
          action: { kind: "create", type: "reference-line" },
        },
        {
          target: tool("dynamics-reference-arc", "Reference Arc"),
          title: "Arm Reference Arc",
          text: "A reference arc is the path a point follows as the pulley turns.",
          perform: "Click the Reference Arc tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dynamics-reference-arc" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the reference arc",
          text: "Place it around the pulley, showing the rope's travel.",
          perform: "Draw a reference arc around the pulley.",
          gesture: "click",
          action: { kind: "create", type: "reference-arc" },
        },
      ],
    },
  ],

  /*
   * FLUIDS - a real piping schematic.
   *
   * THIS IS THE ELBOW AND JUNCTION TUTORIAL. A Pipe / Duct run is drawn leg by
   * leg: each TURN generates an Elbow, and the branch drawn back onto the
   * middle of the run generates a Junction. Those fittings are not placed as
   * separate tools - they are what the run produces - so the student sees them
   * appear where the geometry requires them, and sees them stay attached when
   * the run is edited.
   */
  fluids: [
    {
      id: "fluids-draw-a-run",
      title: "Draw a pipe run with an elbow and a junction",
      summary:
        "A supply line that turns a corner - which makes an elbow - and branches off its middle - which makes a junction - with a flow arrow and a reducer.",
      steps: [
        {
          target: category("FLUIDS", "FLUIDS"),
          title: "Open Fluids",
          text: "Fluids is organised into Select, Create, Analysis and Reference. Pipe / Duct is a surface-level tool in Create.",
          perform: "Click FLUIDS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "FLUIDS" },
        },
        {
          target: tool("pipe-duct", "Pipe / Duct"),
          title: "Arm Pipe / Duct",
          text: "Pipe / Duct is a press-drag-release tool: each leg of the run is drawn from one point to the next, and the tool stays armed between legs.",
          perform: "Click the Pipe / Duct tool.",
          gesture: "click",
          action: { kind: "tool", tool: "pipe-duct" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the first leg",
          text: "Press at the supply point on the left and drag right, drawing the first horizontal leg of the main run.",
          perform: "Drag out the first leg of the run.",
          gesture: "drag",
          action: { kind: "create", type: "pipe-duct" },
        },
        {
          target: canvas("the drawing area"),
          title: "Turn the corner - an elbow appears",
          text: "From the end of the first leg, drag UP. The turn is a supported corner, so DAETUM generates an ELBOW there to join the two legs - no gap, no overlap.",
          perform: "Drag the next leg upward to turn the corner.",
          gesture: "drag",
          action: { kind: "create", type: "pipe-duct" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the header",
          text: "Continue the run horizontally again at the top. A second elbow is generated at the second turn, so the run reads as one continuous pipe.",
          perform: "Drag the top leg across the sheet.",
          gesture: "drag",
          action: { kind: "create", type: "pipe-duct" },
        },
        {
          target: canvas("the drawing area"),
          title: "Branch back onto the run - a junction appears",
          text: "Start a leg on the branch point and drag DOWN so its end lands on the MIDDLE of the lower run. Landing on a run's interior splits it and makes a JUNCTION there, with the branch connected.",
          perform: "Draw a branch whose end lands on the main run.",
          gesture: "drag",
          action: { kind: "create", type: "pipe-duct" },
        },
        {
          target: ctl(CONTROLS.statusBar),
          title: "Finish the run",
          text: "Double-click or press Enter to end the run. The two elbows and the junction remain as fittings of the one pipework.",
          perform: "Press Enter to finish the run.",
          gesture: "press",
          action: { kind: "finish" },
        },
        {
          target: tool("reducer-expander", "Reducer / Expander"),
          title: "Arm Reducer / Expander",
          text: "The branch drops to a smaller bore, which is exactly what a reducer shows - it is placed as its own inline fitting.",
          perform: "Click the Reducer / Expander tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reducer-expander" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the reducer on the branch",
          text: "Click on the branch line, below the junction, so the change of size is marked where it happens.",
          perform: "Place a reducer on the branch.",
          gesture: "click",
          action: { kind: "create", type: "reducer-expander" },
        },
        {
          target: tool("flow-arrow", "Flow Arrow"),
          title: "Open Flow Indicators and arm Flow Arrow",
          text: "A flow arrow shows which way the fluid moves. Pressing on a pipe attaches it to the run.",
          perform: "Open Flow Indicators, then arm Flow Arrow.",
          gesture: "click",
          action: { kind: "openGroup", group: "fluids-flow-indicators", tool: "flow-arrow" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the flow direction",
          text: "Press on the first leg and drag along it. The arrow attaches to the pipe and shows the supply direction.",
          perform: "Draw a flow arrow along the first leg.",
          gesture: "drag",
          action: { kind: "create", type: "flow-arrow" },
        },
        {
          target: canvas("the drawing area"),
          title: "Edit the run - the fittings stay attached",
          text: "Select the run and drag one of its ends a little. The elbows follow their corners and the junction stays on the run, so the pipework never separates.",
          perform: "Select the run and drag an end.",
          gesture: "drag",
          action: { kind: "change", type: "pipe-duct" },
        },
      ],
    },
    {
      id: "fluids-system-with-equipment",
      title: "Add the equipment the pipework serves",
      summary:
        "A reservoir feeding a pump, with a valve, a meter and a section plane - the system drawn around the run, with its profiles.",
      prelude: { recipe: "pipe-duct", what: "a run to build the system around" },
      steps: [
        {
          target: category("FLUIDS", "FLUIDS"),
          title: "Open Fluids",
          text: "Create holds the equipment as surface-level tools: Reservoir / Tank, Pump, Valve and Flow Meter.",
          perform: "Click FLUIDS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "FLUIDS" },
        },
        {
          target: tool("reservoir-tank", "Reservoir / Tank"),
          title: "Arm Reservoir / Tank",
          text: "The reservoir is the source of the system - drawn as a vessel at the start of the run.",
          perform: "Click the Reservoir / Tank tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reservoir-tank" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the reservoir",
          text: "Click at the left of the run, where the supply begins.",
          perform: "Place a reservoir at the supply end.",
          gesture: "click",
          action: { kind: "create", type: "reservoir-tank" },
        },
        {
          target: tool("pump", "Pump"),
          title: "Arm Pump",
          text: "The pump drives the flow. It sits on the run as a schematic symbol.",
          perform: "Click the Pump tool.",
          gesture: "click",
          action: { kind: "tool", tool: "pump" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the pump",
          text: "Click on the first leg, downstream of the reservoir.",
          perform: "Place a pump on the run.",
          gesture: "click",
          action: { kind: "create", type: "pump" },
        },
        {
          target: tool("valve", "Valve"),
          title: "Arm Valve",
          text: "A valve controls the flow - here an isolation valve on the branch.",
          perform: "Click the Valve tool.",
          gesture: "click",
          action: { kind: "tool", tool: "valve" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the valve",
          text: "Click on the branch below the junction.",
          perform: "Place a valve on the branch.",
          gesture: "click",
          action: { kind: "create", type: "valve" },
        },
        {
          target: tool("flow-meter", "Flow Meter"),
          title: "Arm Flow Meter",
          text: "The meter measures the flow; it is drawn in-line on the main run.",
          perform: "Click the Flow Meter tool.",
          gesture: "click",
          action: { kind: "tool", tool: "flow-meter" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the meter",
          text: "Click on the top leg of the run, upstream of where the branches come off.",
          perform: "Place a flow meter on the main run.",
          gesture: "click",
          action: { kind: "create", type: "flow-meter" },
        },
        {
          target: tool("flow-direction-diagram", "Flow Direction Diagram"),
          title: "Arm Flow Direction Diagram",
          text: "An Analysis diagram documents the direction of the whole system; it is the student's own reasoning, drawn.",
          perform: "Click the Flow Direction Diagram tool.",
          gesture: "click",
          action: { kind: "tool", tool: "flow-direction-diagram" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the direction diagram",
          text: "Drag its box beside the run, clear of the pipework.",
          perform: "Draw the flow direction diagram.",
          gesture: "drag",
          action: { kind: "create", type: "flow-direction-diagram" },
        },
        {
          target: tool("flow-profile", "Flow Profile"),
          title: "Arm Flow Profile",
          text: "A flow profile shows velocity across the pipe; it is drawn beside the run it describes.",
          perform: "Click the Flow Profile tool.",
          gesture: "click",
          action: { kind: "tool", tool: "flow-profile" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the flow profile",
          text: "Drag its box under the main run, aligned with the pipe's length.",
          perform: "Draw a flow profile under the run.",
          gesture: "drag",
          action: { kind: "create", type: "flow-profile" },
        },
        {
          target: tool("pressure-profile", "Pressure Profile"),
          title: "Arm Pressure Profile",
          text: "The pressure profile shows how pressure drops along the run - it goes below the flow profile.",
          perform: "Click the Pressure Profile tool.",
          gesture: "click",
          action: { kind: "tool", tool: "pressure-profile" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the pressure profile",
          text: "Drag its box below the flow profile, sharing the same horizontal span.",
          perform: "Draw a pressure profile.",
          gesture: "drag",
          action: { kind: "create", type: "pressure-profile" },
        },
        {
          target: tool("section-plane", "Section Plane"),
          title: "Arm Section Plane",
          text: "A section plane marks where a section is cut through the pipework.",
          perform: "Click the Section Plane tool.",
          gesture: "click",
          action: { kind: "tool", tool: "section-plane" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the section",
          text: "Drag a line across the run at the section location.",
          perform: "Place a section plane across the run.",
          gesture: "drag",
          action: { kind: "create", type: "section-plane" },
        },
        {
          target: tool("coordinate-system", "Coordinate System"),
          title: "Arm Coordinate System",
          text: "The Reference tools orient the schematic; the coordinate system is the axes the layout is drawn against.",
          perform: "Click the Coordinate System tool.",
          gesture: "click",
          action: { kind: "tool", tool: "coordinate-system" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click at the bottom-left of the system.",
          perform: "Place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
        {
          target: tool("reference-point", "Reference Point"),
          title: "Arm Reference Point",
          text: "A reference point marks a named location on the pipework - a tie-in point.",
          perform: "Click the Reference Point tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-point" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the tie-in",
          text: "Click the junction to mark it as the tie-in position.",
          perform: "Place a reference point at the junction.",
          gesture: "click",
          action: { kind: "create", type: "reference-point" },
        },
        {
          target: tool("reference-line", "Reference Line"),
          title: "Arm Reference Line",
          text: "A reference line is construction geometry - a centreline the pipework is laid out on.",
          perform: "Click the Reference Line tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the centreline",
          text: "Drag a horizontal construction line through the main run.",
          perform: "Draw a reference line through the run.",
          gesture: "click",
          action: { kind: "create", type: "reference-line" },
        },
      ],
    },
  ],

  /*
   * THERMODYNAMICS - a plant and its T-s diagram.
   *
   * The first tutorial assembles the physical system (reservoir, turbine,
   * condenser, heat and work); the second draws the property diagram that
   * describes the cycle through it, with the reference geometry beside it.
   */
  thermodynamics: [
    {
      id: "thermodynamics-assemble-a-system",
      title: "Assemble a simple Rankine plant",
      summary:
        "A boiler tank, a turbine, the pipework between them, a condenser and the heat and work arrows - the system a cycle diagram belongs to.",
      steps: [
        {
          target: category("THERMODYNAMICS", "THERMODYNAMICS"),
          title: "Open Thermodynamics",
          text: "Create holds the devices, the control volume, the pistons, the heat and work arrows, and the process diagrams.",
          perform: "Click THERMODYNAMICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "THERMODYNAMICS" },
        },
        {
          target: tool("tank", "Tank"),
          title: "Arm Tank",
          text: "The boiler is a storage volume of high-pressure steam - drawn as a tank on the left of the plant.",
          perform: "Click the Tank tool.",
          gesture: "click",
          action: { kind: "tool", tool: "tank" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the boiler",
          text: "Drag from one corner to the other, at the left of the sheet.",
          perform: "Draw the boiler tank.",
          gesture: "drag",
          action: { kind: "create", type: "tank" },
        },
        {
          target: tool("steady-state-devices", "Steady-State Devices"),
          title: "Open Steady-State Devices and arm Turbine / Compressor",
          text: "The turbine extracts work from the steam; it is the conventional turbine symbol, to the right of the boiler.",
          perform: "Open Steady-State Devices, then arm Turbine / Compressor.",
          gesture: "click",
          action: { kind: "openGroup", group: "steady-state-devices", tool: "turbine-compressor" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the turbine",
          text: "Click to the right of the boiler, level with it.",
          perform: "Place the turbine.",
          gesture: "click",
          action: { kind: "create", type: "turbine-compressor" },
        },
        {
          target: tool("pipe-duct", "Pipe / Duct"),
          title: "Arm Pipe / Duct",
          text: "The steam line between the boiler and the turbine is a Pipe / Duct - a steady-state device drawn as a run.",
          perform: "Click the Pipe / Duct tool.",
          gesture: "click",
          action: { kind: "tool", tool: "pipe-duct" },
        },
        {
          target: canvas("the drawing area"),
          title: "Connect boiler to turbine",
          text: "Drag a short leg from the boiler's outlet to the turbine's inlet.",
          perform: "Draw the steam line between them.",
          gesture: "drag",
          action: { kind: "create", type: "pipe-duct" },
        },
        {
          target: tool("heat-transfer", "Heat Transfer"),
          title: "Open Heat Transfer and arm Heat Entering",
          text: "The boiler takes in heat. Heat Entering is drawn as an arrow into the device.",
          perform: "Open Heat Transfer, then arm Heat Entering.",
          gesture: "click",
          action: { kind: "openGroup", group: "heat-transfer", tool: "heat-entering" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the heat in",
          text: "Drag into the boiler from below it; the arrow shows energy entering the system.",
          perform: "Draw heat entering the boiler.",
          gesture: "drag",
          action: { kind: "create", type: "heat-transfer" },
        },
        {
          target: tool("heat-leaving", "Heat Leaving"),
          title: "Arm Heat Leaving",
          text: "The condenser rejects heat. Heat Leaving points away from the device.",
          perform: "Click the Heat Leaving tool.",
          gesture: "click",
          action: { kind: "tool", tool: "heat-leaving" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the heat out",
          text: "Drag away from the turbine to a condenser space below - the rejected heat.",
          perform: "Draw heat leaving the system.",
          gesture: "drag",
          action: { kind: "create", type: "heat-transfer" },
        },
        {
          target: tool("work", "Work"),
          title: "Open Work and arm Work Arrow",
          text: "The turbine produces shaft work, drawn as a work arrow leaving the device.",
          perform: "Open Work, then arm Work Arrow.",
          gesture: "click",
          action: { kind: "openGroup", group: "work", tool: "work-arrow" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the shaft work",
          text: "Drag from the turbine outwards, showing the work it delivers.",
          perform: "Draw the work output.",
          gesture: "drag",
          action: { kind: "create", type: "work-arrow" },
        },
        {
          target: tool("electric-work", "Electric Work"),
          title: "Arm Electric Work",
          text: "Electric Work is the other kind of work arrow - here the generator output the turbine drives.",
          perform: "Click the Electric Work tool.",
          gesture: "click",
          action: { kind: "tool", tool: "electric-work" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the electrical output",
          text: "Drag out from beside the turbine in the direction the power leaves.",
          perform: "Draw the electric work output.",
          gesture: "drag",
          action: { kind: "create", type: "electric-work" },
        },
        {
          target: tool("control-volume", "Control Volume"),
          title: "Arm Control Volume",
          text: "The control volume marks the boundary the analysis is taken around - the whole plant.",
          perform: "Click the Control Volume tool.",
          gesture: "click",
          action: { kind: "tool", tool: "control-volume" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the boundary",
          text: "Drag a dashed boundary around the boiler and turbine.",
          perform: "Draw the control volume around the plant.",
          gesture: "drag",
          action: { kind: "create", type: "control-volume" },
        },
        {
          target: tool("nozzle-diffuser", "Nozzle / Diffuser"),
          title: "Arm Nozzle / Diffuser",
          text: "A nozzle accelerates the flow and drops its pressure - placed on the exhaust line.",
          perform: "Open Steady-State Devices, then arm Nozzle / Diffuser.",
          gesture: "click",
          action: { kind: "openGroup", group: "steady-state-devices", tool: "nozzle-diffuser" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the nozzle",
          text: "Click on the exhaust line downstream of the turbine.",
          perform: "Place a nozzle on the exhaust.",
          gesture: "click",
          action: { kind: "create", type: "nozzle-diffuser" },
        },
        {
          target: tool("pipe-duct", "Pipe / Duct"),
          title: "Arm Pipe / Duct",
          text: "A Pipe / Duct is a steady-state device too - the return line back to the boiler.",
          perform: "Open Steady-State Devices, then arm Pipe / Duct.",
          gesture: "click",
          action: { kind: "openGroup", group: "steady-state-devices", tool: "pipe-duct" },
        },
        {
          target: canvas("the drawing area"),
          title: "Close the loop",
          text: "Drag the return line from the condenser back to the boiler, closing the circuit.",
          perform: "Draw the return pipe.",
          gesture: "drag",
          action: { kind: "create", type: "pipe-duct" },
        },
      ],
    },
    {
      id: "thermodynamics-process-diagram",
      title: "Draw the cycle on a T-s diagram",
      summary:
        "A process plot with its saturation curve, the path through the states, and a piston-cylinder and mechanical work beside it.",
      steps: [
        {
          target: category("THERMODYNAMICS", "THERMODYNAMICS"),
          title: "Open Thermodynamics",
          text: "Process Diagrams holds the axes, the saturation curve, the path and the constant-property lines.",
          perform: "Click THERMODYNAMICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "THERMODYNAMICS" },
        },
        {
          target: tool("process-plot", "Process Plot"),
          title: "Open Process Diagrams and arm Process Plot",
          text: "The process plot is the box and axes of the property diagram - here temperature against entropy.",
          perform: "Open Process Diagrams, then arm Process Plot.",
          gesture: "click",
          action: { kind: "openGroup", group: "process-diagrams", tool: "process-plot" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Drag out the box for the diagram on the right of the sheet.",
          perform: "Draw the process plot.",
          gesture: "drag",
          action: { kind: "create", type: "process-plot" },
        },
        {
          target: tool("saturation-curve", "Saturation Curve"),
          title: "Arm Saturation Curve",
          text: "The saturation curve bounds the two-phase region - the reference line the cycle is drawn against.",
          perform: "Click the Saturation Curve tool.",
          gesture: "click",
          action: { kind: "tool", tool: "saturation-curve" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the saturation curve",
          text: "Click inside the plot to place the curve in its frame.",
          perform: "Draw the saturation curve.",
          gesture: "click",
          action: { kind: "create", type: "saturation-curve" },
        },
        {
          target: tool("constant-temp-pressure-lines", "Const Temp/Pressure Lines"),
          title: "Arm Const Temp/Pressure Lines",
          text: "The constant-property lines let each state be read against pressure and temperature.",
          perform: "Click the Const Temp/Pressure Lines tool.",
          gesture: "click",
          action: { kind: "tool", tool: "constant-temp-pressure-lines" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the property lines",
          text: "Click inside the plot to place the constant lines.",
          perform: "Draw the constant-property lines.",
          gesture: "click",
          action: { kind: "create", type: "constant-lines" },
        },
        {
          target: tool("process-path", "Process Path"),
          title: "Arm Process Path",
          text: "The path is the cycle itself - the states the fluid passes through, in order.",
          perform: "Click the Process Path tool.",
          gesture: "click",
          action: { kind: "tool", tool: "process-path" },
        },
        {
          target: canvas("the drawing area"),
          title: "Trace the cycle",
          text: "Click the states in order inside the plot: 1, 2, 3, 4 and back. The path joins them.",
          perform: "Draw the cycle's process path.",
          gesture: "click",
          action: { kind: "create", type: "process-path" },
        },
        {
          target: tool("rankine-cycle", "Rankine Cycle"),
          title: "Open Thermodynamic Cycles and arm Rankine Cycle",
          text: "A cycle template lays out the standard states; the Rankine cycle is the plant's own cycle.",
          perform: "Open Thermodynamic Cycles, then arm Rankine Cycle.",
          gesture: "click",
          action: { kind: "openGroup", group: "thermodynamic-cycles", tool: "rankine-cycle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the cycle template",
          text: "Click inside the plot to place the cycle's states for comparison.",
          perform: "Place the Rankine cycle template.",
          gesture: "click",
          action: { kind: "create", type: "rankine-cycle" },
        },
        {
          target: tool("brayton-cycle", "Brayton Cycle"),
          title: "Arm Brayton Cycle",
          text: "A gas-turbine cycle is a Brayton cycle - the same template applied to a different working fluid.",
          perform: "Open Thermodynamic Cycles, then arm Brayton Cycle.",
          gesture: "click",
          action: { kind: "openGroup", group: "thermodynamic-cycles", tool: "brayton-cycle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the Brayton cycle",
          text: "Click inside the plot to place it beside the Rankine cycle.",
          perform: "Place the Brayton cycle template.",
          gesture: "click",
          action: { kind: "create", type: "brayton-cycle" },
        },
        {
          target: tool("otto-cycle", "Otto Cycle"),
          title: "Arm Otto Cycle",
          text: "A spark-ignition engine cycle is an Otto cycle - drawn from the same template.",
          perform: "Click the Otto Cycle tool.",
          gesture: "click",
          action: { kind: "tool", tool: "otto-cycle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the Otto cycle",
          text: "Click inside the plot to place it.",
          perform: "Place the Otto cycle template.",
          gesture: "click",
          action: { kind: "create", type: "otto-cycle" },
        },
        {
          target: tool("diesel-cycle", "Diesel Cycle"),
          title: "Arm the remaining cycle templates",
          text: "The same template family covers the Diesel cycle, a reheat Rankine, a Carnot cycle and a vapour-compression cycle - each is chosen the same way and placed the same way.",
          perform: "Open Thermodynamic Cycles, then arm Diesel Cycle.",
          gesture: "click",
          action: { kind: "openGroup", group: "thermodynamic-cycles", tool: "diesel-cycle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the Diesel cycle",
          text: "Click inside the plot. The reheat, Carnot and vapour-compression templates are placed identically - pick the one the problem asks for.",
          perform: "Place the Diesel cycle template.",
          gesture: "click",
          action: { kind: "create", type: "diesel-cycle" },
        },
        {
          target: tool("carnot-cycle", "Carnot Cycle"),
          title: "Arm Carnot Cycle",
          text: "The Carnot cycle is the idealised reference every real cycle is measured against.",
          perform: "Click the Carnot Cycle tool.",
          gesture: "click",
          action: { kind: "tool", tool: "carnot-cycle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the Carnot cycle",
          text: "Click inside the plot to add it.",
          perform: "Place the Carnot cycle template.",
          gesture: "click",
          action: { kind: "create", type: "carnot-cycle" },
        },
        {
          target: tool("reheat-rankine-cycle", "Ideal Reheat Rankine Cycle"),
          title: "Arm Reheat Rankine Cycle",
          text: "A reheat Rankine cycle adds a second expansion at a higher temperature - a variant of the same plant.",
          perform: "Click the Reheat Rankine Cycle tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reheat-rankine-cycle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the reheat cycle",
          text: "Click inside the plot to place it.",
          perform: "Place the Reheat Rankine cycle template.",
          gesture: "click",
          action: { kind: "create", type: "reheat-rankine-cycle" },
        },
        {
          target: tool("vapor-compression-cycle", "Vapor-Compression Cycle"),
          title: "Arm Vapor-Compression Cycle",
          text: "The refrigeration cycle is a vapour-compression cycle, reversed: heat is pumped rather than produced.",
          perform: "Click the Vapor-Compression Cycle tool.",
          gesture: "click",
          action: { kind: "tool", tool: "vapor-compression-cycle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the refrigeration cycle",
          text: "Click inside the plot to place it.",
          perform: "Place the Vapor-Compression cycle template.",
          gesture: "click",
          action: { kind: "create", type: "vapor-compression-cycle" },
        },
        {
          target: tool("piston-cylinder-stoppers", "Piston Cylinder with Stoppers"),
          title: "Arm Piston Cylinder with Stoppers",
          text: "Stoppers bound the piston's travel - the volume stops changing at a set position.",
          perform: "Open Piston Cylinder, then arm the version with stoppers.",
          gesture: "click",
          action: { kind: "openGroup", group: "piston-cylinder", tool: "piston-cylinder-stoppers" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the bounded piston",
          text: "Drag out the cylinder to the left of the plot.",
          perform: "Draw a piston-cylinder with stoppers.",
          gesture: "drag",
          action: { kind: "create", type: "piston-cylinder-stoppers" },
        },
        {
          target: tool("piston-cylinder", "Piston Cylinder"),
          title: "Arm the plain Piston Cylinder",
          text: "The plain piston-cylinder shows boundary work without a fixed stop - the comparison to the bounded one.",
          perform: "Arm the plain Piston Cylinder.",
          gesture: "click",
          action: { kind: "openGroup", group: "piston-cylinder", tool: "piston-cylinder" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the piston",
          text: "Now the plain piston-cylinder, beside the bounded one.",
          perform: "Draw a plain piston-cylinder.",
          gesture: "drag",
          action: { kind: "create", type: "piston-cylinder" },
        },
        {
          target: tool("mechanical-work", "Mechanical Work"),
          title: "Arm Mechanical Work",
          text: "Mechanical Work is the piston's boundary work, drawn as the arrow the piston does.",
          perform: "Click the Mechanical Work tool.",
          gesture: "click",
          action: { kind: "tool", tool: "mechanical-work" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the boundary work",
          text: "Drag from the piston outwards to show the work it performs.",
          perform: "Draw the mechanical work.",
          gesture: "drag",
          action: { kind: "create", type: "mechanical-work" },
        },
        {
          target: tool("coordinate-system", "Coordinate System"),
          title: "Arm Coordinate System",
          text: "The coordinate system orients the sheet; Reference holds it with the point and line.",
          perform: "Click the Coordinate System tool.",
          gesture: "click",
          action: { kind: "tool", tool: "coordinate-system" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click at the bottom-left of the figure.",
          perform: "Place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
      ],
    },
  ],

  /*
   * HEAT TRANSFER - a wall section and its resistance circuit.
   *
   * The first tutorial draws the physical wall and the heat that crosses it;
   * the second models the same wall as a thermal resistance network, with the
   * markers and reference geometry that annotate it.
   */
  heat: [
    {
      id: "heat-region-and-path",
      title: "Draw a composite wall and the heat crossing it",
      summary:
        "A composite wall with a conduction path through it, its boundary conditions, a fin and the heat rate arrows - one wall section.",
      steps: [
        {
          target: category("HEAT TRANSFER", "HEAT TRANSFER"),
          title: "Open Heat Transfer",
          text: "Create holds the regions and walls, the paths, the arrows, the boundaries, the sources and the circuit.",
          perform: "Click HEAT TRANSFER in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "HEAT TRANSFER" },
        },
        {
          target: tool("composite-wall", "Composite Wall"),
          title: "Arm Composite Wall",
          text: "The wall is made of layers, so it is a composite wall - drawn as one region with its layers.",
          perform: "Click the Composite Wall tool.",
          gesture: "click",
          action: { kind: "tool", tool: "composite-wall" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the wall",
          text: "Drag out the wall at the left of the sheet, tall enough for the layers to read.",
          perform: "Draw the composite wall.",
          gesture: "click",
          action: { kind: "create", type: "composite-wall" },
        },
        {
          target: tool("thermal-region", "Thermal Region"),
          title: "Arm Thermal Region",
          text: "Beside the wall is a plain thermal region - the material on the inner side.",
          perform: "Click the Thermal Region tool.",
          gesture: "click",
          action: { kind: "tool", tool: "thermal-region" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the region",
          text: "Drag out the region beside the wall.",
          perform: "Draw a thermal region.",
          gesture: "drag",
          action: { kind: "create", type: "thermal-region" },
        },
        {
          target: tool("wall-slab", "Wall / Slab"),
          title: "Arm Wall / Slab",
          text: "A slab is a single layer of uniform material - the finish on the inner face.",
          perform: "Click the Wall / Slab tool.",
          gesture: "click",
          action: { kind: "tool", tool: "wall-slab" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the slab",
          text: "Drag a thin slab against the wall's inner face.",
          perform: "Draw a wall slab.",
          gesture: "click",
          action: { kind: "create", type: "wall-slab" },
        },
        {
          target: tool("heat-transfer-path", "Heat Transfer Path"),
          title: "Open Heat Transfer Path and arm Conduction Path",
          text: "Heat conducts across the wall, so it is drawn as a Conduction Path - one of three path geometries.",
          perform: "Open Heat Transfer Path, then arm Conduction Path.",
          gesture: "click",
          action: { kind: "openGroup", group: "heat-transfer-path", tool: "conduction-path" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the conduction path",
          text: "Click through the wall, crossing every layer, in the direction heat flows.",
          perform: "Draw the conduction path across the wall.",
          gesture: "click",
          action: { kind: "create", type: "conduction-path" },
        },
        {
          target: tool("heat-transfer-rate", "Heat Transfer Rate"),
          title: "Open Thermal Transfer Arrow and arm Heat Transfer Rate",
          text: "A rate arrow labels how much heat crosses per second.",
          perform: "Open Thermal Transfer Arrow, then arm Heat Transfer Rate.",
          gesture: "click",
          action: { kind: "openGroup", group: "thermal-transfer-arrow", tool: "heat-transfer-rate" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the rate",
          text: "Drag across the wall, over the conduction path, to show the heat rate.",
          perform: "Draw the heat transfer rate.",
          gesture: "drag",
          action: { kind: "create", type: "heat-transfer-rate" },
        },
        {
          target: tool("heat-flux", "Heat Flux"),
          title: "Arm Heat Flux",
          text: "Heat flux is the rate per unit area - the quantity the wall's conductances are combined for.",
          perform: "Click the Heat Flux tool.",
          gesture: "click",
          action: { kind: "tool", tool: "heat-flux" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the flux",
          text: "Drag a short arrow across the slab's face.",
          perform: "Draw the heat flux.",
          gesture: "drag",
          action: { kind: "create", type: "heat-flux" },
        },
        {
          target: tool("thermal-boundary", "Thermal Boundary"),
          title: "Open Thermal Boundary and arm Fixed Temperature Boundary",
          text: "The inner face is held at a fixed temperature - the driven end of the wall.",
          perform: "Open Thermal Boundary, then arm Fixed Temperature Boundary.",
          gesture: "click",
          action: { kind: "openGroup", group: "thermal-boundary", tool: "fixed-temperature-boundary" },
        },
        {
          target: canvas("the drawing area"),
          title: "Fix the inner face",
          text: "Click along the inner edge to hold it at a fixed temperature.",
          perform: "Mark the fixed-temperature boundary.",
          gesture: "click",
          action: { kind: "create", type: "fixed-temperature-boundary" },
        },
        {
          target: tool("convection-boundary", "Convection Boundary"),
          title: "Arm Convection Boundary",
          text: "The outer face loses heat to the air - a convection boundary.",
          perform: "Click the Convection Boundary tool.",
          gesture: "click",
          action: { kind: "tool", tool: "convection-boundary" },
        },
        {
          target: canvas("the drawing area"),
          title: "Apply convection",
          text: "Click along the outer edge.",
          perform: "Mark the convection boundary.",
          gesture: "click",
          action: { kind: "create", type: "convection-boundary" },
        },
        {
          target: tool("radiation-boundary", "Radiation Boundary"),
          title: "Arm Radiation Boundary",
          text: "The outer face also radiates to its surroundings - a radiation boundary, often beside convection.",
          perform: "Open Thermal Boundary, then arm Radiation Boundary.",
          gesture: "click",
          action: { kind: "openGroup", group: "thermal-boundary", tool: "radiation-boundary" },
        },
        {
          target: canvas("the drawing area"),
          title: "Apply radiation",
          text: "Click along the outer edge again.",
          perform: "Mark the radiation boundary.",
          gesture: "click",
          action: { kind: "create", type: "radiation-boundary" },
        },
        {
          target: tool("adiabatic-boundary", "Adiabatic Boundary"),
          title: "Arm Adiabatic Boundary",
          text: "An insulated edge is adiabatic - no heat crosses it, so it is marked as a boundary rather than a surface.",
          perform: "Click the Adiabatic Boundary tool.",
          gesture: "click",
          action: { kind: "tool", tool: "adiabatic-boundary" },
        },
        {
          target: canvas("the drawing area"),
          title: "Insulate the top edge",
          text: "Click along the top edge of the wall.",
          perform: "Mark the adiabatic boundary.",
          gesture: "click",
          action: { kind: "create", type: "adiabatic-boundary" },
        },
        {
          target: tool("convection-flow", "Convection Flow"),
          title: "Arm Convection Flow",
          text: "Heat leaves the surface by convection - a smooth convection path drawn from the wall into the air.",
          perform: "Open Heat Transfer Path, then arm Convection Flow.",
          gesture: "click",
          action: { kind: "openGroup", group: "heat-transfer-path", tool: "convection-flow" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the convection path",
          text: "Click from the outer face outward, the way heat rises off it.",
          perform: "Draw a convection flow path.",
          gesture: "click",
          action: { kind: "create", type: "convection-flow" },
        },
        {
          target: tool("radiation-path", "Radiation Path"),
          title: "Arm Radiation Path",
          text: "Radiation travels in a wave; a radiation path is drawn as a wave from the surface.",
          perform: "Click the Radiation Path tool.",
          gesture: "click",
          action: { kind: "tool", tool: "radiation-path" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the radiation path",
          text: "Click away from the outer face to draw the radiating wave.",
          perform: "Draw a radiation path.",
          gesture: "click",
          action: { kind: "create", type: "radiation-path" },
        },
        {
          target: tool("fin", "Fin"),
          title: "Arm Fin",
          text: "A fin increases the surface area - here it extends from the wall's outer face.",
          perform: "Click the Fin tool.",
          gesture: "click",
          action: { kind: "tool", tool: "fin" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the fin",
          text: "Drag a fin out from the outer face.",
          perform: "Draw a fin.",
          gesture: "click",
          action: { kind: "create", type: "fin" },
        },
      ],
    },
    {
      id: "heat-thermal-circuit",
      title: "Model the wall as a thermal circuit",
      summary:
        "The same wall as a resistance network: circuit nodes and elements, sources, a contact, the markers and the reference geometry.",
      steps: [
        {
          target: category("HEAT TRANSFER", "HEAT TRANSFER"),
          title: "Open Heat Transfer",
          text: "The circuit is built from nodes and elements; the sources and markers annotate it.",
          perform: "Click HEAT TRANSFER in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "HEAT TRANSFER" },
        },
        {
          target: tool("thermal-circuit-node", "Thermal Circuit Node"),
          title: "Arm Thermal Circuit Node",
          text: "A node is a known temperature the circuit is defined between - the inside and the outside.",
          perform: "Click the Thermal Circuit Node tool.",
          gesture: "click",
          action: { kind: "tool", tool: "thermal-circuit-node" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the inner node",
          text: "Click to the left of the circuit area for the inside temperature.",
          perform: "Place the inside node.",
          gesture: "click",
          action: { kind: "create", type: "thermal-circuit-node" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the outer node",
          text: "Click to the right for the outside temperature.",
          perform: "Place the outside node.",
          gesture: "click",
          action: { kind: "create", type: "thermal-circuit-node" },
        },
        {
          target: tool("thermal-circuit-element", "Thermal Circuit Element"),
          title: "Arm Thermal Circuit Element",
          text: "An element is the resistance between two nodes - the wall's conductance.",
          perform: "Click the Thermal Circuit Element tool.",
          gesture: "click",
          action: { kind: "tool", tool: "thermal-circuit-element" },
        },
        {
          target: canvas("the drawing area"),
          title: "Connect the nodes",
          text: "Drag from one node to the other. The resistor is drawn between them.",
          perform: "Draw a circuit element between the nodes.",
          gesture: "drag",
          action: { kind: "create", type: "thermal-circuit-element" },
        },
        {
          target: tool("thermal-resistance", "Thermal Resistance"),
          title: "Arm Thermal Resistance",
          text: "A resistance is a labelled resistor - one per layer, in series.",
          perform: "Click the Thermal Resistance tool.",
          gesture: "click",
          action: { kind: "tool", tool: "thermal-resistance" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place a layer's resistance",
          text: "Click on the element to place the first layer's resistance.",
          perform: "Place a thermal resistance.",
          gesture: "click",
          action: { kind: "create", type: "thermal-resistance" },
        },
        {
          target: tool("thermal-capacitance", "Thermal Capacitance"),
          title: "Arm Thermal Capacitance",
          text: "A capacitance is the heat stored in a node - it matters when the wall is warming up, not at steady state.",
          perform: "Click the Thermal Capacitance tool.",
          gesture: "click",
          action: { kind: "tool", tool: "thermal-capacitance" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the capacitance",
          text: "Drag from a node to show the capacity it stores.",
          perform: "Draw a thermal capacitance.",
          gesture: "drag",
          action: { kind: "create", type: "thermal-capacitance" },
        },
        {
          target: tool("heat-source", "Heat Source"),
          title: "Open Heat Source / Sink and arm Heat Source",
          text: "A heat source adds energy at a node - a heater inside the wall.",
          perform: "Open Heat Source / Sink, then arm Heat Source.",
          gesture: "click",
          action: { kind: "openGroup", group: "heat-source-sink", tool: "heat-source" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the source",
          text: "Click at a node to place the source there.",
          perform: "Place a heat source.",
          gesture: "click",
          action: { kind: "create", type: "heat-source" },
        },
        {
          target: tool("heat-sink", "Heat Sink"),
          title: "Arm Heat Sink",
          text: "A sink removes energy - the air at the outer node.",
          perform: "Click the Heat Sink tool.",
          gesture: "click",
          action: { kind: "tool", tool: "heat-sink" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the sink",
          text: "Click at the outside node.",
          perform: "Place a heat sink.",
          gesture: "click",
          action: { kind: "create", type: "heat-sink" },
        },
        {
          target: tool("thermal-contact", "Thermal Contact"),
          title: "Arm Thermal Contact",
          text: "A contact is the resistance between two surfaces pressed together.",
          perform: "Click the Thermal Contact tool.",
          gesture: "click",
          action: { kind: "tool", tool: "thermal-contact" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the contact",
          text: "Click between two layers of the wall.",
          perform: "Place a thermal contact.",
          gesture: "click",
          action: { kind: "create", type: "thermal-contact" },
        },
        {
          target: tool("temperature-marker", "Temperature Marker"),
          title: "Arm Temperature Marker",
          text: "A temperature marker labels a known temperature on the drawing.",
          perform: "Click the Temperature Marker tool.",
          gesture: "click",
          action: { kind: "tool", tool: "temperature-marker" },
        },
        {
          target: canvas("the drawing area"),
          title: "Label the inside temperature",
          text: "Click at the inside node.",
          perform: "Place a temperature marker.",
          gesture: "click",
          action: { kind: "create", type: "temperature-marker" },
        },
        {
          target: tool("isotherm", "Isotherm"),
          title: "Arm Isotherm",
          text: "An isotherm is a line of constant temperature through the wall.",
          perform: "Click the Isotherm tool.",
          gesture: "click",
          action: { kind: "tool", tool: "isotherm" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw an isotherm",
          text: "Drag across the wall to mark a temperature line.",
          perform: "Draw an isotherm.",
          gesture: "click",
          action: { kind: "create", type: "isotherm" },
        },
        {
          target: tool("temperature-profile", "Temperature Profile"),
          title: "Arm Temperature Profile",
          text: "The temperature profile plots temperature through the wall - the graphical reading of the circuit beside it.",
          perform: "Click the Temperature Profile tool.",
          gesture: "click",
          action: { kind: "tool", tool: "temperature-profile" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the profile",
          text: "Drag a box beside the wall for the temperature profile.",
          perform: "Draw a temperature profile.",
          gesture: "drag",
          action: { kind: "create", type: "temperature-profile" },
        },
        {
          target: tool("control-volume-boundary", "Control Volume Boundary"),
          title: "Arm Control Volume Boundary",
          text: "The control volume marks the region the energy balance is taken over.",
          perform: "Click the Control Volume Boundary tool.",
          gesture: "click",
          action: { kind: "tool", tool: "control-volume-boundary" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the boundary",
          text: "Drag a dashed boundary around the circuit.",
          perform: "Draw the control volume boundary.",
          gesture: "drag",
          action: { kind: "create", type: "control-volume-boundary" },
        },
        {
          target: tool("coordinate-system", "Coordinate System"),
          title: "Arm Coordinate System",
          text: "The Reference tools orient the drawing; the coordinate system sets its axes.",
          perform: "Click the Coordinate System tool.",
          gesture: "click",
          action: { kind: "tool", tool: "coordinate-system" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click at the bottom-left of the drawing.",
          perform: "Place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
        {
          target: tool("reference-point", "Reference Point"),
          title: "Arm Reference Point",
          text: "A reference point marks a datum the profile is measured from.",
          perform: "Click the Reference Point tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-point" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the datum",
          text: "Click the inner face of the wall.",
          perform: "Place a reference point.",
          gesture: "click",
          action: { kind: "create", type: "reference-point" },
        },
        {
          target: tool("reference-line", "Reference Line"),
          title: "Arm Reference Line",
          text: "A reference line is construction geometry - the direction the profile is read along.",
          perform: "Click the Reference Line tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the reference line",
          text: "Drag a horizontal line through the wall.",
          perform: "Draw a reference line.",
          gesture: "click",
          action: { kind: "create", type: "reference-line" },
        },
      ],
    },
  ],

  /*
   * SOLID MECHANICS - a loaded plate and its stress states.
   *
   * The first tutorial loads the plate on its supports; the second reads the
   * stress at a point and along its edge.
   */
  solid: [
    {
      id: "solid-stress-element",
      title: "Load a simply supported plate",
      summary:
        "A plate on a pin and a roller, carrying a point and a distributed load - the loaded body the stress is read from.",
      steps: [
        {
          target: category("SOLID MECHANICS", "SOLID MECHANICS"),
          title: "Open Solid Mechanics",
          text: "Create holds Beam, Supports and Loads; Analysis holds Stress Element and Boundary Stress.",
          perform: "Click SOLID MECHANICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "SOLID MECHANICS" },
        },
        {
          target: tool("beam", "Beam"),
          title: "Arm Beam",
          text: "The plate is drawn as a beam between its ends - the body the stresses are carried in.",
          perform: "Click the Beam tool.",
          gesture: "click",
          action: { kind: "tool", tool: "beam" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the plate",
          text: "Click each end, across the middle of the sheet.",
          perform: "Draw the plate as a beam.",
          gesture: "click",
          action: { kind: "create", type: "beam", minLength: 60 },
        },
        {
          target: tool("support", "Supports"),
          title: "Open Supports and arm Pin Support",
          text: "The plate rests on a pin at one end and a roller at the other.",
          perform: "Open Supports, then arm Pin Support.",
          gesture: "click",
          action: { kind: "openGroup", group: "support", tool: "pin-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Pin the left end",
          text: "Click the left end of the plate.",
          perform: "Place a pin support.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
        {
          target: tool("roller-support", "Roller Support"),
          title: "Arm Roller Support",
          text: "The roller takes the vertical reaction only.",
          perform: "Click the Roller Support tool.",
          gesture: "click",
          action: { kind: "tool", tool: "roller-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Roll the right end",
          text: "Click the right end.",
          perform: "Place a roller support.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
        {
          target: tool("point-force", "Point Load"),
          title: "Open Loads and arm Point Load",
          text: "A point load at mid-span is the concentrated force the plate bends under.",
          perform: "Open Loads, then arm Point Load.",
          gesture: "click",
          action: { kind: "openGroup", group: "load", tool: "point-force" },
        },
        {
          target: canvas("the drawing area"),
          title: "Load mid-span",
          text: "Click the plate at its centre.",
          perform: "Apply a point load at mid-span.",
          gesture: "click",
          action: { kind: "create", type: "force" },
        },
        {
          target: tool("distributed-load", "Distributed Load"),
          title: "Arm Distributed Load",
          text: "A distributed load spreads over a length - a uniform pressure over the plate.",
          perform: "Click the Distributed Load tool.",
          gesture: "click",
          action: { kind: "tool", tool: "distributed-load" },
        },
        {
          target: canvas("the drawing area"),
          title: "Spread the load",
          text: "Drag along the plate to spread the uniform load over its length.",
          perform: "Apply a distributed load.",
          gesture: "drag",
          action: { kind: "create", type: "load" },
        },
        {
          target: tool("fixed-support", "Fixed Support"),
          title: "Arm Fixed Support",
          text: "A cantilever plate is clamped at one end - a fixed support takes both a reaction force and a moment.",
          perform: "Open Supports, then arm Fixed Support.",
          gesture: "click",
          action: { kind: "openGroup", group: "support", tool: "fixed-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Clamp the plate",
          text: "Click the plate's left end to clamp it.",
          perform: "Place a fixed support.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
        {
          target: tool("smooth-support", "Smooth Support"),
          title: "Arm Smooth Support",
          text: "A smooth support rests against the plate without friction - a simple bearing.",
          perform: "Click the Smooth Support tool.",
          gesture: "click",
          action: { kind: "tool", tool: "smooth-support" },
        },
        {
          target: canvas("the drawing area"),
          title: "Bearing on the plate",
          text: "Click the plate where the smooth bearing holds it.",
          perform: "Place a smooth support.",
          gesture: "click",
          action: { kind: "create", type: "support" },
        },
      ],
    },
    {
      id: "solid-boundary-stress",
      title: "Read the stress on the loaded plate",
      summary:
        "A varying load on the same plate, then a stress element at a point and boundary stress along the edge, with the reference axes.",
      prelude: { recipe: "beam", what: "a loaded plate" },
      steps: [
        {
          target: category("SOLID MECHANICS", "SOLID MECHANICS"),
          title: "Open Solid Mechanics",
          text: "Analysis holds the two stress tools; Create still holds the loads.",
          perform: "Click SOLID MECHANICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "SOLID MECHANICS" },
        },
        {
          target: tool("varying-distributed-load", "Varying Distributed Load"),
          title: "Open Loads and arm Varying Distributed Load",
          text: "A varying load changes along the length - a triangular pressure on the plate.",
          perform: "Open Loads, then arm Varying Distributed Load.",
          gesture: "click",
          action: { kind: "openGroup", group: "load", tool: "varying-distributed-load" },
        },
        {
          target: canvas("the drawing area"),
          title: "Apply the varying load",
          text: "Drag along the plate to spread the varying load.",
          perform: "Apply a varying distributed load.",
          gesture: "drag",
          action: { kind: "create", type: "varying-load" },
        },
        {
          target: tool("stress-element", "Stress Element"),
          title: "Arm Stress Element",
          text: "A stress element is the small square at a point - its four faces carry the normal and shear stresses.",
          perform: "Click the Stress Element tool.",
          gesture: "click",
          action: { kind: "tool", tool: "stress-element" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the element",
          text: "Drag out the element at the point of interest on the plate.",
          perform: "Draw a stress element on the plate.",
          gesture: "drag",
          action: { kind: "create", type: "stress-element" },
        },
        {
          target: featuresTab("Features tab"),
          title: "Set the stresses",
          text: "Features holds the normal and shear stress on each face, so the state is exact rather than drawn by eye.",
          perform: "Open the Features tab for the stress element.",
          gesture: "click",
          edits: "stress-element",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: tool("boundary-stress", "Boundary Stress"),
          title: "Arm Boundary Stress",
          text: "Boundary stress is the distribution along an edge of the body, with its symbolic equation.",
          perform: "Click the Boundary Stress tool.",
          gesture: "click",
          action: { kind: "tool", tool: "boundary-stress" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw it along the edge",
          text: "Click the plate, then drag along the edge that carries the load.",
          perform: "Draw boundary stress along the plate's edge.",
          gesture: "drag",
          action: { kind: "create", type: "boundary-stress" },
        },
        {
          target: tool("coordinate-system", "Coordinate System"),
          title: "Arm Coordinate System",
          text: "The coordinate system sets the axes the stresses are resolved in.",
          perform: "Click the Coordinate System tool.",
          gesture: "click",
          action: { kind: "tool", tool: "coordinate-system" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click at the plate's left support.",
          perform: "Place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
      ],
    },
  ],

  /*
   * CONTROLS - a closed-loop block diagram.
   *
   * One tutorial, because the section is one kind of drawing: a reference, a
   * summing junction, a controller gain, a plant and the feedback path - the
   * loop a control problem is about.
   */
  controls: [
    {
      id: "controls-signal-path",
      title: "Draw a closed-loop control system",
      summary:
        "A reference, a summing junction, a controller gain and a plant, wired into a loop with signal lines - a complete block diagram.",
      steps: [
        {
          target: category("CONTROLS", "CONTROLS"),
          title: "Open Controls",
          text: "Controls lists its five tools directly: Plant, Block, Gain, Sum and Signal Line.",
          perform: "Click CONTROLS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "CONTROLS" },
        },
        {
          target: tool("sum", "Sum"),
          title: "Arm Sum",
          text: "The summing junction is where the reference and the feedback meet - the start of the forward path.",
          perform: "Click the Sum tool.",
          gesture: "click",
          action: { kind: "tool", tool: "sum" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the summing junction",
          text: "Click at the left of the diagram, where the loop begins.",
          perform: "Place a summing junction.",
          gesture: "click",
          action: { kind: "create", type: "sum" },
        },
        {
          target: tool("gain", "Gain"),
          title: "Arm Gain",
          text: "The controller is a gain - it multiplies the error by a constant K.",
          perform: "Click the Gain tool.",
          gesture: "click",
          action: { kind: "tool", tool: "gain" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the controller",
          text: "Click to the right of the sum, in the forward path.",
          perform: "Place the controller gain.",
          gesture: "click",
          action: { kind: "create", type: "gain" },
        },
        {
          target: tool("plant", "Plant"),
          title: "Arm Plant",
          text: "The plant is the system being controlled - the block at the end of the forward path.",
          perform: "Click the Plant tool.",
          gesture: "click",
          action: { kind: "tool", tool: "plant" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the plant",
          text: "Click to the right of the gain.",
          perform: "Place the plant.",
          gesture: "click",
          action: { kind: "create", type: "plant" },
        },
        {
          target: tool("block", "Block"),
          title: "Arm Block",
          text: "A plain block is the sensor in the feedback path - it measures the output.",
          perform: "Click the Block tool.",
          gesture: "click",
          action: { kind: "tool", tool: "block" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the sensor",
          text: "Click below the plant, on the feedback path.",
          perform: "Place a sensor block.",
          gesture: "click",
          action: { kind: "create", type: "block" },
        },
        {
          target: tool("signal-line", "Signal Line"),
          title: "Arm Signal Line",
          text: "Signal lines carry the signal from one block to the next; they snap to the blocks' edges.",
          perform: "Click the Signal Line tool.",
          gesture: "click",
          action: { kind: "tool", tool: "signal-line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Wire the forward path",
          text: "Click the sum, then the gain, then the plant, connecting the forward path in order.",
          perform: "Wire the sum to the gain to the plant.",
          gesture: "click",
          action: { kind: "create", type: "signal-line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Wire the feedback path",
          text: "Click the plant, then the sensor, then back to the sum - the loop is closed.",
          perform: "Wire the feedback path back to the sum.",
          gesture: "click",
          action: { kind: "create", type: "signal-line" },
        },
        {
          target: featuresTab("Features tab"),
          title: "Set the gain value",
          text: "Features holds the gain's value K and the sum's input signs, so the loop is described, not just drawn.",
          perform: "Open the Features tab for the gain.",
          gesture: "click",
          edits: "gain",
          action: { kind: "panel", panel: "features" },
        },
      ],
    },
  ],

  /*
   * MATH / ANALYSIS - a plotted function and its derivative.
   *
   * The first tutorial draws the mathematical objects; the second plots a
   * function and derives the tangent and slope triangle that read its rate of
   * change - the pair a calculus problem asks for.
   */
  math: [
    {
      id: "math-point-vector-equation",
      title: "Place a point, a vector and an equation",
      summary:
        "A point placed by coordinates, a vector from it, and the equation that describes the vector - typeset beside the drawing.",
      steps: [
        {
          target: category("MATH / ANALYSIS", "MATH / ANALYSIS"),
          title: "Open Math / Analysis",
          text: "Create holds Math Point, Math Vector, Graph and Equation / Expression.",
          perform: "Click MATH / ANALYSIS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "MATH / ANALYSIS" },
        },
        {
          target: tool("math-point", "Point"),
          title: "Arm the Math Point",
          text: "A math point is placed by its coordinates, not by eye - the starting point of the vector.",
          perform: "Click the Point tool (Math Point).",
          gesture: "click",
          action: { kind: "tool", tool: "math-point" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the point",
          text: "Click where the point belongs. Its coordinates appear in Features.",
          perform: "Place the point.",
          gesture: "click",
          action: { kind: "create", type: "math-point" },
        },
        {
          target: tool("math-vector", "Vector"),
          title: "Arm the Math Vector",
          text: "A vector is drawn from one point to another and carries a magnitude and direction.",
          perform: "Click the Vector tool (Math Vector).",
          gesture: "click",
          action: { kind: "tool", tool: "math-vector" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the vector",
          text: "Press on the point and drag away; the vector starts exactly on the point.",
          perform: "Draw a vector from the point.",
          gesture: "drag",
          action: { kind: "create", type: "math-vector" },
        },
        {
          target: tool("math-equation", "Equation / Expression"),
          title: "Arm Equation / Expression",
          text: "An equation is typeset on the sheet, not drawn, so its symbols stay mathematical.",
          perform: "Click the Equation / Expression tool.",
          gesture: "click",
          action: { kind: "tool", tool: "math-equation" },
        },
        {
          target: canvas("the drawing area"),
          title: "Write the equation",
          text: "Click beside the vector and type the equation that describes it.",
          perform: "Place an equation beside the vector.",
          gesture: "click",
          action: { kind: "create", type: "math-equation" },
        },
        {
          target: tool("coordinate-system", "Coordinate System"),
          title: "Arm Coordinate System",
          text: "The coordinate system orients the figure, in Reference beside the point and line.",
          perform: "Click the Coordinate System tool.",
          gesture: "click",
          action: { kind: "tool", tool: "coordinate-system" },
        },
        {
          target: canvas("the drawing area"),
          title: "Place the axes",
          text: "Click at the origin of the figure.",
          perform: "Place the coordinate system.",
          gesture: "click",
          action: { kind: "create", type: "coordinate-system" },
        },
        {
          target: tool("reference-point", "Reference Point"),
          title: "Arm Reference Point",
          text: "A reference point marks a named position the figure is measured from.",
          perform: "Click the Reference Point tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-point" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the origin point",
          text: "Click at the coordinate system's origin.",
          perform: "Place a reference point at the origin.",
          gesture: "click",
          action: { kind: "create", type: "reference-point" },
        },
        {
          target: tool("reference-line", "Reference Line"),
          title: "Arm Reference Line",
          text: "A reference line is construction geometry - a line to measure the vector against.",
          perform: "Click the Reference Line tool.",
          gesture: "click",
          action: { kind: "tool", tool: "reference-line" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the reference line",
          text: "Drag a horizontal line through the origin, the axis the vector's angle is read from.",
          perform: "Draw a horizontal reference line.",
          gesture: "click",
          action: { kind: "create", type: "reference-line" },
        },
      ],
    },
    {
      id: "math-graph-and-analysis",
      title: "Plot a function and read its slope",
      summary:
        "A graph in Plot mode drawn from an expression, then a tangent and a slope triangle that read the function's rate of change.",
      steps: [
        {
          target: category("MATH / ANALYSIS", "MATH / ANALYSIS"),
          title: "Open Math / Analysis",
          text: "The Graph tool is the Plot tool: its caret offers Sketch and Plot.",
          perform: "Click MATH / ANALYSIS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "MATH / ANALYSIS" },
        },
        {
          target: tool("math-plot", "Graph"),
          title: "Choose Plot mode",
          text: "Plot draws functions from expressions you type. It is the same object as a sketch, made the other way.",
          perform: "Open the Graph menu and choose Plot.",
          gesture: "click",
          action: { kind: "openGroup", group: "math-plot", tool: "math-plot" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the graph box",
          text: "Drag out the box the axes and curve fill.",
          perform: "Draw the graph.",
          gesture: "drag",
          action: { kind: "create", type: "math-plot", minLength: 60 },
        },
        {
          target: featuresTab("Features tab"),
          title: "Type the function",
          text: "Features holds the graph's functions and its axis ranges. Type an expression such as x^2 and DAETUM plots it.",
          perform: "Open the Features tab and enter a function.",
          gesture: "click",
          edits: "math-plot",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: tool("math-tangent", "Tangent / Normal"),
          title: "Arm Tangent / Normal",
          text: "A tangent is derived from the curve at a point - it is a construction on the graph, not a free line.",
          perform: "Click the Tangent / Normal tool.",
          gesture: "click",
          action: { kind: "tool", tool: "math-tangent" },
        },
        {
          target: canvas("the drawing area"),
          title: "Take a tangent",
          text: "Click the graph, then a point on the curve. The tangent and normal are derived from the curve's slope.",
          perform: "Draw a tangent at a point on the curve.",
          gesture: "click",
          action: { kind: "create", type: "math-tangent" },
        },
        {
          target: tool("math-slope-triangle", "Slope Triangle"),
          title: "Arm Slope Triangle",
          text: "The slope triangle shows rise over run at the same point - the visual reading of the derivative.",
          perform: "Click the Slope Triangle tool.",
          gesture: "click",
          action: { kind: "tool", tool: "math-slope-triangle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Mark the slope",
          text: "Click the curve and two positions along it; the triangle is derived between them.",
          perform: "Draw a slope triangle on the curve.",
          gesture: "click",
          action: { kind: "create", type: "math-slope-triangle" },
        },
      ],
    },
  ],
};
/*
 * ============================================================
 * THE GENERAL COMMANDS (Workspace & Navigation)
 * ============================================================
 *
 * These are not drawing tools, so they do not come from a toolset registry.
 * Each one names the real place it is reached from and is marked tutorial-ready
 * only where a highlight target genuinely exists.
 */
export const WORKSPACE_REFERENCE = [
  {
    id: "workspace-arrangement",
    title: "Window layout",
    where: "Always visible",
    purpose:
      "The header names the document and its unsaved state. Beneath it the menu bar holds the application's commands, and the toolset row chooses which drawing tools are shown.",
    usage: [
      "The Tools panel on the left lists the active toolset's tools, grouped by section.",
      "The drawing area in the middle is the sheet.",
      "The inspector on the right holds Objects (everything drawn), Features (the selection's properties) and Source (the drawing's LaTeX).",
      "The status bar along the bottom states what the armed tool wants next.",
    ],
    target: ctl(CONTROLS.toolsPanel),
  },
  {
    id: "workspace-grid",
    title: "Grid",
    where: "View menu and the quick-access strip",
    purpose:
      "The grid is drawn on the canvas behind the geometry as a guide to size and alignment.",
    usage: [
      "The Grid toggle shows or hides the grid lines.",
      "Showing the grid and snapping to it are separate settings: one does not turn the other on.",
    ],
    target: ctl(CONTROLS.grid),
  },
  {
    id: "workspace-snap",
    title: "Snapping",
    where:
      "The Snap toggle; detailed settings under Tools ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Precision & Snapping",
    purpose:
      "While a tool is armed the pointer snaps to useful points on the drawing - endpoints, midpoints, centres and intersections - and the status line names what it found.",
    usage: [
      "The Snap toggle turns snapping on or off.",
      "Precision & Snapping sets the snap distance and which kinds of point are considered.",
    ],
    target: ctl(CONTROLS.snap),
  },
  {
    id: "workspace-zoom",
    title: "Zoom",
    where:
      "The zoom controls in the status bar; View ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Zoom In / Zoom Out; the mouse wheel",
    purpose:
      "Changes how large the sheet is drawn, without changing the drawing itself.",
    usage: [
      "The wheel zooms about the pointer, so the point under the cursor stays put.",
      "The ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¹ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ and + buttons step the zoom, and the percentage field can be typed into.",
      "View ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Zoom In and Zoom Out step the zoom about the centre of the view.",
    ],
    target: ctl(CONTROLS.zoomValue),
  },
  {
    id: "workspace-pan",
    title: "Pan",
    where: "View ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Pan; the Pan tool",
    purpose:
      "Moves the view across the sheet without moving anything that is drawn.",
    usage: [
      "Arm Pan from the View menu or the tool list, then drag the sheet.",
      "Escape returns to Select without changing the drawing or the view.",
    ],
    target: ctl(CONTROLS.statusBar),
  },
  {
    id: "workspace-fit",
    title: "Fit to view",
    where:
      "The Fit button in the quick-access strip; View ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Fit to Screen; Ctrl+0",
    purpose:
      "Sets the zoom and pan so the whole drawing is visible. It is a one-shot command, not a switch.",
    usage: [
      "Fit does not change the drawing, the selection or the history.",
      "On a blank sheet it simply centres the view.",
    ],
    target: ctl(CONTROLS.fit),
  },
  {
    id: "workspace-select",
    title: "Selection",
    where: "The Select tool, offered first in every toolset",
    purpose:
      "Select is the resting state of the editor. It picks features, and it is the only tool that moves or edits work already drawn.",
    usage: [
      "Click a feature to select it; its properties appear in the Features tab.",
      "Escape from any tool returns to Select.",
    ],
    target: ctl(CONTROLS.inspector),
  },
  {
    id: "workspace-multi-select",
    title: "Multi-selection",
    where: "The drawing area, with Select armed",
    purpose:
      "Selects several features at once so a command can act on all of them.",
    usage: [
      "Dragging on empty canvas draws a selection rectangle; everything it crosses is selected.",
      "Edit ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Select All (Ctrl+A) selects every feature on the active sheet.",
      "The Features tab states when several features are selected together.",
    ],
    target: ctl(CONTROLS.inspector),
  },
  {
    id: "workspace-copy",
    title: "Copy, cut and paste",
    where: "The Edit menu; Ctrl+C, Ctrl+X, Ctrl+V",
    purpose: "Moves or repeats features without redrawing them.",
    usage: [
      "Copy and Cut act on the current selection.",
      "Paste places a copy of what was copied.",
      "The clipboard belongs to the session, not to the document.",
    ],
    target: menu("edit", "Edit"),
  },
  {
    id: "workspace-delete",
    title: "Delete",
    where: "Edit ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Delete; the Delete or Backspace key",
    purpose: "Removes the selected features from the sheet.",
    usage: [
      "Delete acts on the selection; with nothing selected it does nothing.",
      "Ctrl+Z (Undo) brings a deleted feature back.",
    ],
    target: menu("edit", "Edit"),
  },
  {
    id: "workspace-move",
    title: "Moving and nudging features",
    where: "Tools ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Move; the arrow keys with a selection",
    purpose:
      "Repositions features. Features that depend on another - a dimension on a line, a components drawing on a force - follow it.",
    usage: [
      "Move arms a tool that drags the selection to a new place.",
      "The arrow keys nudge the selection one step at a time while the canvas has focus.",
    ],
    target: menu("tools", "Tools"),
  },
  {
    id: "workspace-mirror",
    title: "Mirror, rotate, trim and extend",
    where: "The Tools menu",
    purpose:
      "The modify tools. Each arms a tool, then the drawing area is used to define the mirror line, the angle, or the part to trim.",
    usage: [
      "Mirror reflects the selection about a line you draw.",
      "Rotate turns the selection about a point.",
      "Trim and Extend work on lines against boundaries you pick.",
    ],
    target: menu("tools", "Tools"),
  },
  {
    id: "workspace-order",
    title: "Draw order",
    where: "Tools ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Bring to Front / Forward / Backward / Send to Back",
    purpose:
      "Changes what is painted on top of what. It is purely presentational: it does not change selection, hit testing or geometry.",
    usage: [
      "The commands act on the selection and are unavailable with nothing selected.",
      "A feature sent to the back can still be clicked.",
    ],
    target: menu("tools", "Tools"),
  },
  {
    id: "workspace-undo",
    title: "Undo and redo",
    where:
      "The Edit menu; the Undo and Redo buttons; Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z",
    purpose:
      "Steps an edit back or forward. One edit is one history entry, however many objects the edit touched.",
    usage: [
      "Undo is greyed out when there is nothing to undo, and Redo when there is nothing to redo.",
      "A drag records one entry on release, not one per frame.",
    ],
    target: ctl(CONTROLS.undo),
  },
  {
    id: "workspace-shortcuts",
    title: "Keyboard shortcuts",
    where: "Tools ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Keyboard ShortcutsÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦",
    purpose: "The keys that are actually bound, listed by the application.",
    usage: [
      "Ctrl+N New, Ctrl+S Save, Ctrl+Shift+S Save As, Ctrl+Shift+P Print.",
      "Ctrl+Z Undo, Ctrl+Y Redo, Ctrl+C Copy, Ctrl+X Cut, Ctrl+V Paste, Ctrl+A Select All.",
      "Ctrl+0 Fit to screen; Ctrl+K focuses Command Search; Ctrl+Shift+F formats the source.",
      "Escape cancels what is in progress; Enter finishes a construction; Delete or Backspace removes the selection; the arrow keys nudge it.",
      "A tool with a letter beside it in the Tools panel is armed by pressing that letter.",
    ],
    target: ctl(CONTROLS.commandSearch),
  },
  {
    id: "workspace-command-search",
    title: "Command Search",
    where: "The search field at the left of the quick-access strip; Ctrl+K",
    purpose:
      "Finds any tool, menu command, panel or feature by name and runs it, so a command does not have to be found in its menu first.",
    usage: [
      "Results are the application's own commands, so choosing one does exactly what the menu item does.",
      "A result that cannot run right now says why.",
    ],
    target: ctl(CONTROLS.commandSearch),
  },
  {
    id: "workspace-properties",
    title: "Line thickness, colour and line type",
    where: "The quick-access strip",
    purpose:
      "The three drawing properties applied to newly drawn features, and editable on a selection in the Features tab.",
    usage: [
      "Each control shows the current value and is also reachable with the keyboard.",
      "With a selection, a change applies to what is selected and is undoable.",
    ],
    target: ctl(CONTROLS.thickness),
  },
  {
    id: "workspace-display",
    title: "Dimensions and magnitudes",
    where: "The quick-access strip; View menu",
    purpose:
      "Two independent display switches. Dimensions shows or hides dimension annotations; Magnitudes shows or hides the values written beside arrows.",
    usage: [
      "Hiding is by not drawing, so nothing is deleted - turning the switch back on restores everything exactly as it was.",
      "They are independent, so magnitudes can be hidden while dimensions stay on.",
    ],
    target: ctl(CONTROLS.magnitudes),
  },
  {
    id: "workspace-sheets",
    title: "Sheets",
    where: "The sheet bar beneath the drawing area",
    purpose:
      "A document contains sheets, and each sheet holds its own objects. The editor always shows one sheet at a time.",
    usage: [
      "Switching sheets changes which objects are on screen; the drawing itself is unchanged.",
      "Select All and other selection commands act only on the active sheet.",
    ],
    target: ctl(CONTROLS.objectsTab),
  },
  {
    id: "workspace-objects",
    title: "Objects and Features",
    where: "The inspector's Objects and Features tabs",
    purpose:
      "Objects lists everything drawn on the sheet and selects it; Features edits the properties of whatever is selected.",
    usage: [
      "Clicking a row in Objects selects that feature.",
      "Features is empty until something is selected - that is the honest state, not an error.",
    ],
    target: ctl(CONTROLS.objectsTab),
  },
  {
    id: "workspace-source",
    title: "The Source tab",
    where: "The inspector's Source tab; Tools ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Format Source",
    purpose:
      "The drawing's own LaTeX, editable directly. Changes to the source update the drawing.",
    usage: [
      "The footer states whether the source is up to date and reports any diagnostics.",
      "Ctrl+Shift+F formats the source.",
    ],
    target: ctl(CONTROLS.sourceTab),
  },
  {
    id: "workspace-help",
    title: "Help, settings and About",
    where: "The Help and Tools menus",
    purpose:
      "Help ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ User Guide opens this guide. Help ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Drawing Help, Report a Problem / Feedback and About DAETUM are the other help entries. Tools ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Drawing Settings, Precision & Snapping, Measurement & Inspection and Keyboard Shortcuts are the settings pages.",
    usage: [
      "The guide opens over the current drawing and closes back to it unchanged.",
    ],
    target: menu("help", "Help"),
  },
];

/*
 * ============================================================
 * THE TOOL REFERENCE NOTES
 * ============================================================
 *
 * Keyed by the tool id the toolbar uses, so an entry here is attached to that
 * tool or to nothing at all - it can never become a listing of its own. The
 * NAME, the GROUP, the SHORTCUT and the OPENING INSTRUCTION are added by the
 * view from the live registry; an entry below adds only what the registry
 * cannot know, and skips any field it has nothing true to say about.
 *
 *   context    what the tool's clicks are aimed at (a body, a reference, empty space)
 *   usage      the steps after the first click, in the order they happen
 *   properties what the Features tab offers for the feature it makes
 *   handles    the grips drawn on the selected feature and what each one does
 *   tips       the one or two things that are easy to get wrong
 *
 * A TOOL WITH NO ENTRY IS STILL LISTED, with a clear "not yet documented" note.
 * That is deliberate: a reference that described a tool nobody had checked
 * would be worse than one that says plainly it is not written yet, because the
 * student would trust it and the object on the sheet would not match.
 */
export const TOOL_NOTES = {
  /* ------------------------------------------------------- Geometry */

  /*
   * EACH GEOMETRY ENTRY ANSWERS THE FOUR QUESTIONS THE REFERENCE ASKS, in order:
   * what it makes (purpose), how it is created (usage + construction), the
   * grips it offers on the canvas (handles) and what the Features tab holds
   * (properties). Every line is written from `feature-handles.js` and
   * `feature-schema.js`, so a grip or a row is never named that the selected
   * object does not actually have.
   */
  point: {
    purpose:
      "Marks a single location - a joint, a datum or a corner - as a feature in its own right. It can be selected, moved and dimensioned to.",
    usage:
      "Click anywhere on the sheet to place a point. The tool stays armed, so several can be placed in a row.",
    handles:
      "One grip, exactly on the point itself; dragging it moves the point. A selected point also shows the rotation handle above it, but a point has no outline for a turn to change, so moving is the only drag that alters it.",
    properties:
      "Style (Dot or Cross), Size (Small, Medium or Large), Colour, and the Transform rows.",
    tutorial: "geometry-create-a-point",
    tips: [
      "A point is a feature in its own right: it can be selected, moved and dimensioned to.",
    ],
  },
  line: {
    purpose:
      "Draws a straight segment between two points, as an edge, a leader or a reference line.",
    usage:
      "Click the start, then the end - or press at the start and drag. The line stays selected so its properties open.",
    handles:
      "A grip at each end. Dragging one moves only that end, so the line grows, shrinks or swings about the other end, which stays put; dragging the body moves the whole line. The rotation handle above it turns the line as a whole.",
    properties:
      "Appearance: Colour, Style (Solid, Dashed or Dotted), Thickness, Begin Arrow and End Arrow (None, Open Arrow, Filled Arrow or Bar). Transform rows too.",
    tutorial: "geometry-draw-a-line",
    tips: [
      "While a tool is armed the pointer snaps to endpoints and midpoints; the status line names the snap.",
    ],
  },
  triangle: {
    purpose:
      "Draws a three-sided closed shape from three corners.",
    usage:
      "Click the first corner, then the second, then the third. The second click draws the first edge; the third closes the triangle back to the first corner and commits it.",
    handles:
      "One grip per corner. Dragging a corner grip moves that vertex and leaves the other two where they are. There is no edge grip - an edge follows its two corners. A rotation handle above turns the whole triangle.",
    properties:
      "Outline Colour, Fill (None or Solid), Fill Colour (shown when the fill is solid), Thickness and Transform rows.",
    tutorial: "geometry-draw-a-shape",
    tips: [
      "The triangle is not created until the third corner is placed.",
    ],
  },
  rectangle: {
    purpose:
      "Draws a four-sided closed shape between two opposite corners.",
    usage:
      "Click one corner, then the opposite corner - or drag from one corner to the other. The rectangle is created and selected.",
    handles:
      "A grip at each of the four corners. Dragging one resizes the rectangle about the opposite corner, which stays exactly where it is. There are no edge grips - a side follows its two corners. A rotation handle above turns the whole rectangle.",
    properties:
      "Outline Colour, Fill (None or Solid), Fill Colour (shown when the fill is solid), Thickness and Transform rows.",
    tutorial: "geometry-draw-a-shape",
    tips: [
      "Holding Shift while you place the second corner makes it a square.",
    ],
  },
  circle: {
    purpose:
      "Draws a circle from a centre and a radius.",
    usage:
      "Click the centre, then a point on the circumference - or drag out from the centre.",
    handles:
      "A grip at the centre moves the circle; a grip on the radius, due right of the centre, changes its size. A rotation handle above turns it.",
    properties:
      "Outline Colour, Fill (None or Solid), Fill Colour (shown when the fill is solid), Thickness and Transform rows.",
    tutorial: "geometry-draw-a-shape",
  },
  arc: {
    purpose:
      "Draws a curved segment of a circle, either from a centre or through three points.",
    usage:
      "Open the caret beside Arc and choose a method, then click the points it asks for. Centrepoint Arc takes the centre, the start point and the end point. 3-Point Arc takes three points on the curve; if they are in a straight line the status line says they are collinear and nothing is drawn.",
    construction: [
      "Centrepoint Arc - centre, then start angle, then end angle.",
      "3-Point Arc - a first point, a point it passes through, and the last point.",
    ],
    handles:
      "A grip at the centre and a grip at each end. Dragging an end grip re-aims that end, which changes the radius and the angle the arc sweeps, while the other end stays put. A rotation handle above turns the whole arc.",
    properties:
      "Colour, Style (Solid, Dashed or Dotted), Thickness and Transform rows.",
    tutorial: "geometry-draw-a-shape",
    tips: [
      "The two methods make the same kind of arc and are edited the same way once drawn.",
    ],
  },
  polygon: {
    purpose:
      "Draws a regular polygon - a shape with equal sides and equal angles - with a side count you set.",
    usage:
      "Open the caret beside Polygon and choose By Centre or By Sides. By Centre: click the centre, then a point to set the radius (and rotation). By Sides: click the two ends of the first side. Either way a Number of Sides prompt then appears - confirming it completes the polygon. There is no third canvas click.",
    construction: [
      "By Centre - the middle is fixed and the second click sets the radius and rotation.",
      "By Sides - the first edge is fixed and the shape is built from it.",
    ],
    handles:
      "One grip per vertex. Dragging one re-derives the centre, radius and rotation, so the whole regular polygon follows that corner and its other corners move with it. A rotation handle above turns the whole polygon.",
    properties:
      "Number of Sides - changing it re-draws the same polygon with a different count - plus Outline Colour, Fill, Fill Colour, Thickness and Transform rows.",
    tutorial: "geometry-draw-a-shape",
    tips: [
      "The number of sides must be 3 or more; a smaller value is refused and the prompt is reset.",
    ],
  },
  "freeform-polygon": {
    purpose:
      "Draws a closed shape with corners placed by hand, which is needed when the outline is not regular.",
    usage:
      "Click each corner in turn. To close it, return to the first corner - the ring lights up when the pointer is close enough - or double-click, or press Enter. Escape abandons the whole shape.",
    handles:
      "One grip per corner. Dragging a corner grip moves that single corner; the edges on either side follow it. A rotation handle above turns the whole shape.",
    properties:
      "Outline Colour, Fill (None or Solid), Fill Colour, Thickness and Transform rows - there is no side count, because the corners are where you put them.",
    tutorial: "geometry-draw-a-shape",
    tips: [
      "At least three distinct, non-collinear corners are needed; a smaller shape is refused with a message rather than committed.",
      "While placing corners, Backspace takes back the last one rather than deleting a selected feature.",
    ],
  },
  "coordinate-system": {
    purpose:
      "Places an X-Y axis frame that orients the sheet: an origin, a positive X arm and a positive Y arm, each with an editable label. It is a reference object, not part of the shape it sits beside, and drawing tools snap to its origin and arm ends.",
    usage:
      "Drag from where the origin should sit to set the axes' size. The width of the drag sets the X arm and its height sets the Y arm; the axes stay square (rotation is 0). A drag with no length is refused with a message.",
    handles:
      "A grip at the origin moves the whole frame. A grip at the end of each arm changes that arm's length only, so one axis can be shortened without moving the other.",
    properties:
      "Object holds Name and Fix. Appearance holds Line Style, Outline Colour, Thickness and the three axis labels (X, Y and the optional origin label). Transform holds X Shift, Y Shift and Rotate - Rotate turns both axes about the origin.",
    tips: [
      "The axes' length is set by the drag and by the arm grips; there is no numeric length field, because that would be a second way to say what the canvas already says.",
    ],
  },

  /* ------------------------------------------------------- Annotate */
  dimension: {
    usage:
      "Pick the two references to measure. Geometry under the pointer snaps, so a click lands exactly on it. D or Tab changes what the dimension measures.",
    properties:
      "The measured value (which can be replaced with any text or symbol you type), its placement and its text size.",
    handles:
      "A grip on the dimension line moves where the value is written, without changing what is measured.",
    tips: [
      "A dimension measures the geometry it points at and follows it: move the geometry and the number follows.",
      "Double-clicking a dimension opens its value box - it never asks about scale. A dimension reads the drawing; it never resizes what it measures.",
      "View ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Hide Dimensions stops them being drawn without deleting them.",
    ],
  },
  angle: {
    usage:
      "Pick the first line or edge, then the second. The angle between them is measured.",
    properties: "The measured angle and where its text sits.",
    tips: [
      "Like a length dimension, its text can be replaced with any value or symbol.",
    ],
  },
  note: {
    usage:
      "Choose the Note tool and click empty space to place a text box, then type into it. To rewrite a note already on the drawing, double-click it.",
    properties: "The text, its size, alignment and where it sits.",
    tips: [
      "Enter finishes typing and commits the note; Shift+Enter adds another line.",
      "Enter on the drawing does not create a note - the Note tool does.",
    ],
  },
  label: {
    usage:
      "Click the feature the label belongs to; the label is attached to it.",
    properties: "The label text and where it hangs off its feature.",
    tips: [
      "A label belongs to what it names - move the feature and the label goes with it.",
    ],
  },
  leader: {
    usage:
      "Click the feature to point at, then where the text should sit.",
    properties: "The leader's endpoints and its text.",
    handles:
      "The grip at the text end moves the writing; the point end stays on what it points at.",
  },
  callout: {
    usage:
      "Click the feature to point at, then drag or click to place the bubble. Clicking again places its next point.",
    properties:
      "The bubble's position, its text and the arrowhead at the pointed end.",
    handles:
      "The bubble grip moves the callout; the shoulder grip moves the bend.",
  },
  symbol: {
    usage:
      "Click where the symbol should go, then choose it from the symbol list.",
    properties: "The chosen glyph, its size and its position.",
  },
  table: {
    usage:
      "Choose the number of rows and columns, then click where the table should sit.",
    properties:
      "The cell contents, the column widths and the table's position.",
    tips: ["The same size grid is offered by Insert ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ Table."],
  },

  /* ------------------------------------------------------- Statics */
  particle: {
    usage:
      "Click to place the particle. It is a single point a free-body diagram can be built around.",
    properties: "Position, its label and its appearance.",
    handles: [
      "A grip at the particle moves it. Features attached to it move with it.",
    ],
  },
  "rigid-body": {
    usage:
      "Drag out the body's extent - or click one corner and then the opposite one.",
    properties: "Size, position, rotation and the line style.",
    handles: ["Corner grips resize the body; the rotation grip turns it."],
  },
  beam: {
    usage:
      "Click each end of the beam - or press at one end and drag to the other. The beam stays selected afterwards.",
    properties: "Its endpoints, length, depth and line style.",
    handles: [
      "The end grips extend or shorten the beam; supports and analysis diagrams attached to it follow.",
      "The body grip moves the whole beam, taking everything attached with it.",
    ],
    tips: [
      "A diagram drawn on this beam keeps its place on the beam when the beam's length changes.",
    ],
  },
  truss: {
    usage:
      "Click the first joint, then each further joint. Enter finishes the structure; Escape throws the construction away.",
    properties: "Its joints, members, and the line style.",
    handles: [
      "A grip per joint moves that joint and every member meeting there.",
    ],
    tips: [
      "Escape discards the whole truss in progress, leaving the tool armed for another attempt.",
    ],
  },
  cable: {
    usage: "Click the two points the cable spans - or drag between them.",
    properties: "Its two ends and the line style.",
    handles: ["Grips at each end."],
  },
  "point-force": {
    usage:
      "Choose the body the force acts on, then click where it is applied (or drag out its length).",
    properties:
      "Its magnitude, angle, unit and application point. The arrow's drawn length and its stated value are separate facts.",
    handles: [
      "The arrow's tip grip re-aims and re-sizes the arrow; the tail grip moves where it is applied.",
    ],
    tips: [
      "The arrow is as long as you draw it; its value - 20 N, 5 kN/m - is the label beside it, shown or hidden by the Magnitudes switch.",
      "Changing the value never changes the drawn length, and dragging the arrow never changes the value.",
    ],
  },
  "distributed-load": {
    usage:
      "Choose the body it loads, then drag along the span the load covers.",
    properties: "The span, the load's magnitude and unit, and its intensity.",
    handles: ["Grips at each end of the span."],
    tips: [
      "Escape mid-way discards the load being built and leaves the tool armed.",
    ],
  },
  "varying-distributed-load": {
    usage:
      "Choose the body, then drag along the span and set the two end intensities.",
    properties: "The span, and the value at each end of it.",
    handles: ["End grips; the height grips set each end's intensity."],
  },
  moment: {
    usage:
      "Choose the body, then click the point the moment is applied at; the arrow is sized by the pointer afterwards.",
    properties: "Its magnitude, its unit and its direction of rotation.",
    handles: [
      "The arc's grip changes the moment's size; the centre grip moves its point of application.",
    ],
  },
  "pin-support": {
    usage: "Choose the body to prop, then click the location along it.",
    properties: "Its position along the member and its orientation.",
    handles: ["The support slides along the member it is attached to."],
  },
  "roller-support": {
    usage: "Choose the body to prop, then click the location along it.",
    properties: "Its position along the member and its orientation.",
    handles: ["The support slides along the member it is attached to."],
  },
  "fixed-support": {
    usage: "Choose the body, then click the end that is fixed.",
    properties: "Its position and orientation.",
  },
  "smooth-support": {
    usage: "Choose the body, then click the location along it.",
    properties: "Its position along the member and its orientation.",
  },
  "pin-connection": {
    usage: "Click the two members to connect with a pin.",
    properties: "Its location and orientation.",
  },
  "fixed-connection": {
    usage: "Click the two members to connect rigidly.",
    properties: "Its location and orientation.",
  },
  "slider-connection": {
    usage: "Click the two members to connect with a slider.",
    properties: "Its location, its orientation and its travel.",
  },
  resultant: {
    usage:
      "Click the forces the resultant should sum. It reads the forces you have already drawn and draws their sum.",
    context: "Forces already on the sheet.",
    tips: [
      "It follows its first force, and updates whenever a force it reads is edited.",
      "It draws a vector; it does not report an answer, and nothing in the drawing is solved.",
    ],
  },
  "force-components": {
    usage:
      "Draw a Point Load first, then click that arrow: its horizontal and vertical components are shown.",
    context: "A force already on the sheet.",
    tips: [
      "It follows the force's magnitude, direction and position, so it stays correct as the force is edited.",
    ],
  },
  "shear-force-diagram": {
    usage:
      "Sketch it yourself, or choose Plot and type the equations. First click the member the diagram belongs to, then drag the frame.",
    context: "A member the diagram is drawn against.",
    handles: [
      "End grips stretch the diagram along its member; the body grip moves the frame.",
    ],
    tips: [
      "The diagram follows the member: lengthen the member and the frame lengthens with it.",
      "It is the student's own working drawn on the sheet - DAETUM does not derive the diagram.",
    ],
  },
  "bending-moment-diagram": {
    usage:
      "Sketch it or choose Plot, then click the member and drag the frame.",
    context: "A member the diagram is drawn against.",
    handles: ["End grips stretch the diagram; the body grip moves the frame."],
    tips: [
      "It follows its member's length, exactly as a shear diagram does.",
    ],
  },
  "axial-force-diagram": {
    usage: "Sketch it or choose Plot, then click the member and drag the frame.",
    context: "A member the diagram is drawn against.",
    handles: ["End grips stretch the diagram; the body grip moves the frame."],
    tips: [
      "It follows its member's length, exactly as a shear diagram does.",
    ],
  },
  "reference-point": {
    usage:
      "Click to place a point that is construction rather than final geometry.",
    tips: [
      "Reference geometry is drawn in the construction line type so it reads as a working aid.",
    ],
  },
  "reference-line": {
    usage: "Click its two ends - or drag between them.",
    tips: [
      "It is ordinary line geometry drawn in the construction style; it snaps and is edited like a line.",
    ],
  },
  "reference-arc": {
    usage: "Pick a construction method, then click the points it asks for.",
    tips: [
      "It behaves exactly like an Arc while being built and edited; only the finished feature differs - it is construction geometry.",
    ],
  },

  /* ------------------------------------------------------- Dynamics */
  "dynamics-particle": {
    usage: "Click to place the particle.",
    properties: "Its position and its label.",
  },
  "dynamics-rigid-body": {
    usage: "Drag out the body's extent.",
    properties: "Size, position and rotation.",
    handles: ["Corner grips resize; the rotation grip turns it."],
  },
  "dynamics-polar-vector": {
    usage:
      "Press at the tail and drag to the head. The status line reads out magnitude and angle while you drag.",
    properties: "Its magnitude, angle and unit.",
    handles: [
      "The head grip re-aims and re-sizes it; the tail grip moves it.",
    ],
    tips: [
      "Dragging changes the drawn vector; a typed magnitude is a stated value and does not change what is drawn.",
    ],
  },

  /* ------------------------------------------------------- Fluids */
  "pipe-duct": {
    usage:
      "Drag out each straight leg from its start to its end. The tool stays armed between legs; double-click or Enter finishes the path.",
    properties: "Its segments, their joints and the line style.",
    handles: [
      "A grip per joint moves that corner and both legs meeting it.",
    ],
    tips: [
      "Escape discards the leg in progress, so no ghost geometry is left behind.",
      "A supported corner generates an elbow, which is the same fitting the Elbow tool places.",
    ],
  },
  elbow: {
    usage: "Press at the elbow's corner and drag to set its size.",
    properties: "Its centre, its radius and its orientation.",
    tips: [
      "An elbow drawn by hand and one generated at a pipe corner are the same feature, with the same editing.",
    ],
  },
  junction: {
    usage:
      "Press to place the hub, then drag to set the main run. The distance is not stored; the branches are what make it.",
    properties: "Its branches and their connections.",
  },
  "flow-arrow": {
    usage:
      "Press at the tail and drag to the tip to draw a free arrow - or press on a pipe to give that run a flow direction.",
    properties:
      "Its direction, its stated value and whether it is attached to a run.",
    handles: ["The tip grip re-aims it; the tail grip moves it."],
  },
  "reservoir-tank": {
    usage: "Drag out the vessel's box from one corner to the opposite one.",
    properties: "Its size, its position and its level.",
    handles: ["Corner grips resize the vessel."],
  },
  "flow-direction-diagram": {
    usage:
      "Drag out the frame, then draw the route and its arrows inside it.",
    properties: "Its frame, the arrows drawn in it and its axis labels.",
  },
  "flow-profile": {
    usage:
      "Drag out the plotting frame, then draw the flow curve and its stations.",
    properties:
      "Its axes, the curve drawn in it and the values stated at each station.",
  },
  "pressure-profile": {
    usage:
      "Drag out the plotting frame, then plot the student's own numbers along it.",
    properties: "Its axes, the plotted points and the curve between them.",
  },
  "section-plane": {
    usage:
      "Drag out the trace across the run, then set the viewing direction.",
    properties: "The trace's ends and the two direction arrows.",
    handles: ["A grip at each end of the trace."],
  },

  /* ------------------------------------------------------- Thermodynamics */
  tank: {
    usage:
      "Press at one corner and drag to the opposite corner to draw a closed tank.",
    properties: "Its size, its position and its rotation.",
    handles: ["Corner grips resize the tank; the rotation grip turns it."],
  },
  "control-volume": {
    usage: "Press at one corner and drag to the opposite corner.",
    properties:
      "Its extent - width and height read in Features as numbers or symbols.",
    handles: ["Corner grips resize the control volume."],
  },
  "piston-cylinder": {
    usage:
      "Press and drag to draw the cylinder; the piston's height is adjusted afterwards.",
    properties:
      "Its size, its position and the piston's height, each of which can be a number or a symbol.",
    handles: [
      "The centre dot adjusts the piston height; the corner grips resize the cylinder.",
    ],
    tips: [
      "Piston Cylinder has a second form - Piston Cylinder With Stoppers - offered from its menu; the stoppers' heights are dragged in the same way.",
    ],
  },
  "turbine-compressor": {
    usage:
      "Press at one corner and drag to the opposite one to draw the casing.",
    properties: "Its size, position and rotation.",
    handles: ["Corner grips resize it; the rotation grip turns it."],
  },
  "nozzle-diffuser": {
    usage: "Press at one corner and drag to the opposite one.",
    properties: "Its size, position and rotation.",
    handles: ["Corner grips resize it."],
  },
  "rankine-cycle": {
    usage:
      "Press at one corner and drag to the opposite one to place the cycle schematic.",
    properties: "The cycle's state points and the axes it is drawn on.",
  },
  "thermodynamic-cycles": {
    usage:
      "The cycle tools each place a schematic: Rankine, Reheat Rankine, Brayton, Otto, Diesel, Carnot and the vapour-compression refrigeration cycle. Choose the cycle from the group, then drag out its frame.",
    properties: "The cycle's state points and its axes.",
    tips: [
      "These draw a schematic for the student's own solution; DAETUM does not compute the cycle.",
    ],
  },
  "process-diagrams": {
    usage:
      "Choose a diagram - a Process Plot or a Saturation Curve - then drag out its frame and use the corner dots to resize it.",
    properties: "Its axes and their labels.",
    handles: ["The corner dots resize the frame and edit the axis labels."],
  },
  "process-path": {
    usage:
      "Click inside a process diagram to place the first process state, then each further state.",
    context: "A process diagram already on the sheet.",
  },
  "constant-temp-pressure-lines": {
    usage:
      "Click points on a process diagram to draw the line; Enter finishes it.",
    context: "A process diagram already on the sheet.",
  },
  work: {
    usage:
      "The Work group places arrows for work: a plain Work Arrow, Electric Work or Mechanical Work. Choose the one you mean, then press and drag.",
    properties: "The arrow's direction and its stated value.",
  },
  "heat-transfer": {
    usage:
      "Heat Entering and Heat Leaving place a heat arrow in the direction chosen.",
    properties: "The arrow's direction and its stated value.",
  },

  /* ------------------------------------------------------- Heat Transfer */
  "thermal-region": {
    usage: "Drag to draw the region.",
    properties:
      "Its extent, its position and the temperatures stated in it.",
    handles: ["Corner grips resize the region."],
  },
  "wall-slab": {
    usage: "Drag along the wall to draw it.",
    properties:
      "Its thickness, its properties and the temperatures on each face.",
    handles: [
      "End grips extend the wall along its line; the width grips set its thickness.",
    ],
  },
  "composite-wall": {
    usage: "Drag to draw the composite wall; widen it to add layers.",
    properties: "Its layers, each with its own thickness and properties.",
    handles: [
      "The layer dividers can be dragged to redistribute the layers' thickness.",
    ],
  },
  fin: {
    usage: "Click the base, then drag out the fin.",
    properties: "Its base, height, spacing and count.",
    handles: [
      "The height grip changes the fin's length; the base grip moves it.",
    ],
  },
  "conduction-path": {
    usage: "Click the start, click more points, Enter to finish.",
    handles: [
      "One grip per point; the points can be re-placed without redrawing the path.",
    ],
  },
  "convection-flow": {
    usage:
      "Click the start and the control points of the flow, Enter to finish.",
    handles: ["One grip per point."],
  },
  "radiation-path": {
    usage: "Click the start, then the end of the radiation path.",
    handles: ["A grip at each end."],
  },
  "heat-transfer-rate": {
    usage:
      "Drag to draw the arrow; its stated value is the rate.",
    properties: "Its direction, its value and its unit.",
    handles: ["The tip grip re-aims it; the tail grip moves it."],
  },
  "heat-flux": {
    usage: "Drag to draw the arrow; its stated value is the flux.",
    properties: "Its direction, its value and its unit.",
    handles: ["The tip grip re-aims it; the tail grip moves it."],
    tips: [
      "A flux on a surface is this arrow snapped to the boundary - it reuses the arrow's own geometry and label.",
    ],
  },
  "thermal-boundary": {
    usage:
      "The boundary tools - Fixed Temperature, Convection, Radiation and Adiabatic / Insulated - share one gesture: drag to draw the boundary segment. The variant decides the symbols drawn along it.",
    properties:
      "The boundary's ends, the condition it states and its symbols.",
    handles: ["A grip at each end of the boundary."],
    tips: [
      "Switching the variant replaces the symbol set rather than drawing a second set over the first.",
    ],
  },
  "thermal-contact": {
    usage: "Drag to draw the interface between the two bodies.",
    handles: ["A grip at each end."],
  },
  "heat-source": {
    usage: "Click to place the source.",
    properties: "Its stated rate and its position.",
  },
  "heat-sink": {
    usage: "Click to place the sink.",
    properties: "Its stated rate and its position.",
  },
  "thermal-circuit-node": {
    usage: "Click to place the node.",
  },
  "thermal-resistance": {
    usage:
      "Click to place the resistance; it draws two connection ports.",
    properties: "Its stated resistance and its orientation.",
  },
  "thermal-capacitance": {
    usage:
      "Click to place the capacitance; it draws two connection ports.",
    properties: "Its stated capacitance and its orientation.",
  },
  "temperature-marker": {
    usage: "Click to place the marker.",
    properties: "Its stated temperature and its position.",
  },
  isotherm: {
    usage: "Click points to draw the isotherm; Enter finishes it.",
    handles: ["One grip per point."],
  },
  "control-volume-boundary": {
    usage: "Drag to draw the control volume boundary.",
    handles: ["Corner grips resize it."],
  },
  "temperature-profile": {
    usage:
      "Drag to draw the graph's frame; the vertical axis is temperature.",
    properties: "Its axes, the curve drawn in it and its values.",
    tips: [
      "It is the application's own graph tool with a Heat Transfer preset - not a second plotting engine.",
    ],
  },

  /* ------------------------------------------------------- Solid Mechanics */
  "stress-element": {
    usage:
      "Drag opposite corners to draw a square stress element.",
    properties: "Its rotation, its size and the stress components shown.",
    handles: [
      "The rotation handle turns the element; the corner grips size it.",
    ],
    tips: ["The angle can also be typed into the Features panel."],
  },
  "boundary-stress": {
    usage:
      "Drag out a plate, set its width and height in Features, then enter the edge equations such as x/a or y/b.",
    properties:
      "Width and height - each a number or a symbol - and the equation for each edge.",
    handles: ["Corner grips resize the plate."],
    tips: [
      "Symbolic dimensions are drawn to a schematic scale, so a plate with symbolic sizes is a diagram rather than a to-scale drawing.",
    ],
  },

  /* ------------------------------------------------------- Controls */
  plant: {
    usage:
      "Press to place the plant (or drag out its extent), then set its transfer function.",
    properties: "Its transfer function, its size and position.",
  },
  block: {
    usage:
      "Press to place the block (or drag out its extent), then set its transfer function.",
    properties: "Its transfer function, its size and position.",
  },
  gain: {
    usage: "Click to place the gain block, then set its value.",
    properties: "Its gain and its position.",
  },
  sum: {
    usage:
      "Click to place the summing junction, then set the sign of each input.",
    properties: "Each input's sign and its position.",
  },
  "signal-line": {
    usage:
      "Click an output node to start a signal line, then click each further point; Enter finishes it.",
    properties: "Its points and the arrowhead at its end.",
    handles: ["One grip per point."],
    tips: [
      "The first click must be on a node of a block - the status line asks for an output node.",
    ],
  },

  /* ------------------------------------------------------- Math / Analysis */
  "math-point": {
    usage: "Click to place a point on the sheet.",
  },
  "math-vector": {
    usage:
      "Press at the tail and drag to the head - or click each end.",
    properties: "Its magnitude and direction, read from its two ends.",
    handles: ["The head grip re-aims it; the tail grip moves it."],
  },
  "math-plot": {
    usage:
      "Sketch mode: draw the graph's axes, lines and curves, then Apply. Plot mode: drag out the graph's frame, then add the expressions for DAETUM to draw.",
    properties:
      "The graph's axes, its limits and the expressions or strokes drawn in it.",
    notes:
      "The tool is called Graph in the Tools panel; Sketch and Plot are the two ways of making it, offered from its menu.",
  },
  "math-equation": {
    usage: "Click where the equation should sit, then type it.",
    properties: "The equation's text and its type size.",
  },
  "math-tangent": {
    usage:
      "Click the curve to place the construction on. Tangent / Normal derives the tangent and the normal at that point.",
    context: "A curve already drawn.",
  },
  "math-slope-triangle": {
    usage:
      "Click a straight line, then click the two positions along it that define the triangle.",
    context: "A straight line already drawn.",
  },
};

/*
 * The tutorials a section really offers, and how many steps each has. A
 * tutorial with no steps is not offered - a walkthrough with nothing to walk
 * through would be a promise the guide cannot keep.
 */
export function tutorialsFor(sectionId) {
  return (TUTORIALS[sectionId] || []).filter(
    (tutorial) =>
      Array.isArray(tutorial.steps) && tutorial.steps.length > 0,
  );
}

export function tutorialCountFor(sectionId) {
  return tutorialsFor(sectionId).length;
}

export default {
  SECTIONS,
  TUTORIALS,
  TOOL_NOTES,
  WORKSPACE_REFERENCE,
  CONTROLS,
  GUIDE_TARGETS,
  sectionById,
  tutorialsFor,
  tutorialCountFor,
};
