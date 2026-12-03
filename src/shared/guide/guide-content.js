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
const tool = (id, label) =>
  id === "select"
    ? /*
       * SELECT IS THE SHARED TOOL, LISTED IN EVERY TESTSET - so a target by tool
       * id would find the first copy on the page, which may be in a toolset that
       * is hidden. It is resolved inside GEOMETRY's own Tools panel, which is the
       * toolset the editor opens on, so a step about "put the tool away"
       * highlights a control that is really on screen.
       */
      control("select", label, { helpTarget: "tool-select", category: "GEOMETRY" })
    : { kind: "tool", id, label };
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
/* A tool inside a named toolset - for the controls every toolset repeats. */
const toolIn = (category, id, label) => ({ kind: "tool", id, label, category });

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
export const TUTORIALS = {
  workspace: [
    {
      id: "workspace-find-and-draw",
      title: "Find the tools, then draw a line",
      summary:
        "The whole loop: choose a toolset, arm a tool, draw a line on the sheet, then put the tool away.",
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
    {
      id: "workspace-manage",
      title: "Select, inspect and remove an object",
      summary:
        "Select a line you drew, look at its properties, then delete it and bring it back with Undo.",
      prelude: {
        recipe: "line",
        what: "a line to work with",
      },
      steps: [
        {
          target: tool("select", "Select"),
          title: "Return to Select",
          text: "Select is the resting state of the editor, and the only tool that acts on work already drawn.",
          perform: "Click the Select tool.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Select the line",
          text: "Clicking a feature selects it, and its properties appear in this inspector - one row per property.",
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
          target: menu("edit", "Edit"),
          title: "Delete it",
          text: "Delete removes the selected features. It is one history entry, so it can be undone - from Edit, the quick-access Undo button, or Ctrl+Z.",
          perform: "Press Delete, or use Edit \u2192 Delete, to remove the selected line.",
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
  ],

  /*
   * THE GEOMETRY WORKFLOWS.
   *
   * Five learning groups, each teaching the same three stages for the tools it
   * covers: create the object (Stage A), edit it directly on the canvas
   * (Stage B), then edit it through the Features tab (Stage C). The handle and
   * property steps are written from the actual implementation - see
   * `feature-handles.js` for the grips each type offers and `feature-schema.js`
   * for what the Features tab shows - so no step names a control that is not
   * there.
   *
   * These run on the temporary tutorial sheet (`guide-workspace.js`), so the
   * student's own drawing is never touched.
   */
  geometry: [
    {
      id: "geometry-create-a-point",
      title: "Create and edit a point",
      summary:
        "Place a point, drag it to a new position on the canvas, then change its marker style and colour in the Features tab.",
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
          target: tool("point", "Point"),
          title: "Activate the Point tool",
          text: "Pressing Point in the Geometry Tools panel arms it. The status line then asks you to specify a point.",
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
          text: "The selected point shows one grip, exactly on the point itself. Press on that grip and drag: the point follows the pointer, and the status line names any snap it finds. A selected point also shows the rotation handle above it - a point has no outline to turn, so moving it is the only drag that changes it.",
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
          text: "Choose a different Colour. Like the canvas drag, a property change is one undoable edit. Dragging sets the position by eye; the Features tab sets the exact facts on its rows.",
          perform: "Set the point's Colour to something else.",
          gesture: "click",
          action: { kind: "property", type: "point", property: "stroke" },
        },
      ],
    },
    {
      id: "geometry-draw-a-line",
      title: "Draw and edit a line",
      summary:
        "Draw a line, shorten it by dragging an end grip on the canvas, then give it a dashed style and an arrowhead in the Features tab.",
      steps: [
        {
          target: category("GEOMETRY", "GEOMETRY"),
          title: "Open the Geometry tools",
          text: "The Line tool lives in Geometry's Create list, below Point.",
          perform: "Click GEOMETRY in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "GEOMETRY" },
        },
        {
          target: tool("line", "Line"),
          title: "Activate the Line tool",
          text: "Click the Line tool in the Geometry Tools panel. The status line asks for the line's start point once it is armed.",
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
          text: "The selected line shows a square grip at each end, plus a rotation handle above it. Press on the grip at one END and drag it: only that end moves, so the line grows, shrinks or swings about the other end, which stays exactly where it is. The middle of the line carries no grip - press there and drag to move the whole line.",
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
      ],
    },
    {
      id: "geometry-draw-a-shape",
      title: "Draw and customise a shape",
      summary:
        "Draw a triangle, reshape it by moving a vertex, fill it in Features - then draw a rectangle and resize it from a corner grip.",
      steps: [
        {
          target: category("GEOMETRY", "GEOMETRY"),
          title: "Open the Geometry tools",
          text: "Triangle and Rectangle sit together in Geometry's Create list.",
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
          text: "Reshaping is an edit, so switch to the Select tool. Select is the shared tool at the top of the Geometry Tools panel, and the quickest way to it is Escape, which always returns to it.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag one corner grip",
          text: "The selected triangle shows a square grip on each of its three corners, plus a rotation handle above it. Press on ONE corner's grip and drag it: that vertex follows the pointer and the other two corners stay exactly where they are, so the triangle reshapes. There is no edge grip - an edge is a consequence of its two corners.",
          perform: "Press on one corner grip and drag it to a new place.",
          gesture: "drag",
          action: { kind: "change", type: "triangle", handle: { kind: "vertex0", x: 0, y: -0.2 }, drag: { x: 0.08, y: -0.06 } },
        },
        {
          target: featuresTab("Features tab"),
          title: "Open the Features tab",
          text: "Features lists the triangle's Outline Colour, Fill, Fill Colour and Thickness, plus its Transform.",
          perform: "Open the Features tab in the inspector.",
          gesture: "click",
          edits: "triangle",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: field("fillMode", "the triangle's Fill row"),
          edits: "triangle",
          title: "Fill the triangle",
          text: "Set Fill to Solid. The triangle on the sheet is now filled, and the Fill Colour row appears beneath it.",
          perform: "Set the triangle's Fill to Solid.",
          gesture: "click",
          action: { kind: "property", type: "triangle", path: ["style", "fillMode"], to: "solid" },
        },
        {
          target: tool("rectangle", "Rectangle"),
          title: "Switch to the Rectangle tool",
          text: "The next shape is a rectangle. Click the Rectangle tool in the Geometry Tools panel - arming it takes the canvas away from Select, so nothing is edited by accident.",
          perform: "Click the Rectangle tool in the Tools panel.",
          gesture: "click",
          action: { kind: "tool", tool: "rectangle" },
        },
        {
          target: canvas("the drawing area"),
          title: "Click the first corner",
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
          text: "Click 2 of 2: click the opposite corner. This completes the rectangle, which is created and selected. Holding Shift on this click makes it a square. (Pressing at one corner and dragging to the other is the same two points in one gesture.)",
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
          text: "Resizing is an edit, so switch to the Select tool: press Escape, which always returns to it, or press Select at the top of the Geometry Tools panel.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag a corner grip outward",
          text: "The selected rectangle shows a square grip on each of its four corners, plus a rotation handle above it. Press on the grip at the LOWER-RIGHT corner and drag it outwards and down: the corner follows the pointer and the opposite corner stays exactly where it is, so the rectangle grows in both directions. There are no edge grips - a side follows from its two corners.",
          perform: "Press on the lower-right corner grip and drag it outward.",
          gesture: "drag",
          action: { kind: "change", type: "rectangle", handle: { kind: "corner1", x: 0.2, y: -0.15 }, drag: { x: 0.1, y: -0.08 } },
        },
        {
          target: ctl(CONTROLS.lineType),
          edits: "rectangle",
          title: "Give it a dashed outline",
          text: "With the rectangle selected, choose Dashed from the Line type control, or set Style to Dashed in Features. The shape's outline changes and the edit can be undone.",
          perform: "Choose Dashed from the Line type list.",
          gesture: "click",
          action: { kind: "property", type: "rectangle", path: ["style", "lineType"], to: "dashed" },
        },
      ],
    },
    {
      id: "geometry-circle-and-arc",
      title: "Draw a circle and an arc",
      summary:
        "Draw a circle and scale it with its radius grip, then build an arc - both construction methods - and edit its angles in Features.",
      steps: [
        {
          target: category("GEOMETRY", "GEOMETRY"),
          title: "Open the Geometry tools",
          text: "Circle and Arc sit together in Geometry's Create list. Arc carries a caret because it offers two construction methods.",
          perform: "Click GEOMETRY in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "GEOMETRY" },
        },
        {
          target: tool("circle", "Circle"),
          title: "Activate the Circle tool",
          text: "Click the Circle tool in the Geometry Tools panel. The status line asks for the centre of the circle.",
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
          text: "Click 2 of 2: click a point on the rim. The distance between the two clicks is the radius, and this click completes the circle, which is created and selected. (Pressing at the centre and dragging out is the same two points in one gesture.)",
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
          text: "The selected circle shows a grip at its centre and a second grip on the rim, due right of the centre; a rotation handle sits above it. Press on the RIM grip and drag it away from the centre: the radius grows to meet the pointer and the centre stays exactly where it is. Press on the centre grip instead and the whole circle moves, keeping its radius.",
          perform: "Press on the rim grip and drag it outward to enlarge the circle.",
          gesture: "drag",
          action: { kind: "change", type: "circle", handle: { kind: "radius", x: 0.14, y: 0 }, drag: { x: 0.08, y: -0.02 } },
        },
        {
          target: featuresTab("Features tab"),
          title: "Edit the circle in Features",
          text: "Features shows the circle's Outline Colour, Fill, Fill Colour and Thickness. Fill set to Solid fills the circle; an outline colour change is the same edit as choosing a colour on the canvas.",
          perform: "Open the Features tab.",
          gesture: "click",
          edits: "circle",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: tool("arc", "Arc"),
          title: "Switch to the Arc tool",
          text: "The next object is an arc. Click the Arc tool in the Tools panel - its caret opens the two methods: Centrepoint Arc and 3-Point Arc.",
          perform: "Click the Arc tool in the Tools panel to open its method menu.",
          gesture: "click",
          action: { kind: "openGroup", group: "arc", tool: "arc" },
        },
        {
          target: canvas("the drawing area"),
          title: "Centrepoint Arc - click the centre",
          text: "Choose Centrepoint Arc first. Click 1 of 3: click the centre the arc should turn about. Nothing is drawn yet; the status line asks for the arc's start point.",
          perform: "Click the Centrepoint Arc's centre.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "arc",
            method: "centrepoint",
            click: { kind: "point", tool: "arc", type: "arc", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Centrepoint Arc - click the start point",
          text: "Click 2 of 3: click where the arc begins. That fixes the radius (the distance from the centre) and the start angle; the status line then asks for the endpoint.",
          perform: "Click the arc's start point.",
          gesture: "click",
          demoClicks: 2,
          action: {
            kind: "create",
            type: "arc",
            method: "centrepoint",
            click: { kind: "point", tool: "arc", type: "arc", through: 2, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Centrepoint Arc - click the end point",
          text: "Click 3 of 3: click where the arc ends. This click completes the arc - it sweeps from the start angle to this angle at the radius already set - and the arc is created and selected.",
          perform: "Click the arc's end point.",
          gesture: "click",
          action: {
            kind: "create",
            type: "arc",
            method: "centrepoint",
            click: { kind: "point", tool: "arc", type: "arc", through: 3, commits: true },
          },
        },
        {
          target: tool("select", "Select"),
          title: "Switch to the Select tool",
          text: "To edit the arc you have just drawn, press Escape to return to Select. Re-arming Arc would start a new arc instead.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag an arc end grip",
          text: "The selected arc shows a grip at its centre and a grip at EACH END; a rotation handle sits above it. Press on the grip at one end and drag it around the centre: that end re-aims, and the radius and the angle the arc sweeps both change so the arc stays a true arc. The grip at the other end does not move.",
          perform: "Press on one end grip and drag it round the centre.",
          gesture: "drag",
          action: { kind: "change", type: "arc", handle: { kind: "endAngle", x: 0.2, y: 0 }, drag: { x: 0.04, y: 0.1 } },
        },
        {
          target: tool("arc", "Arc"),
          title: "Switch the Arc tool to 3-Point Arc",
          text: "Click the Arc tool again to reopen its menu, then choose 3-Point Arc: it builds the arc through three points on the curve instead of from a centre.",
          perform: "Choose 3-Point Arc from the Arc menu.",
          gesture: "click",
          action: { kind: "openGroup", group: "arc", tool: "arc" },
        },
        {
          target: canvas("the drawing area"),
          title: "3-Point Arc - click the first point",
          text: "Choose 3-Point Arc. Click 1 of 3: click a point the arc passes through at one end. Nothing is drawn yet; the status line asks for a point on the arc.",
          perform: "Click the 3-Point Arc's first point.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "arc",
            method: "three-point",
            click: { kind: "point", tool: "arc", type: "arc", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "3-Point Arc - click the middle point",
          text: "Click 2 of 3: click a second point ON the curve. The arc is now aimed through both points; the status line asks for the last point.",
          perform: "Click the arc's middle point.",
          gesture: "click",
          demoClicks: 2,
          action: {
            kind: "create",
            type: "arc",
            method: "three-point",
            click: { kind: "point", tool: "arc", type: "arc", through: 2, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "3-Point Arc - click the last point",
          text: "Click 3 of 3: click the far end. This completes the arc through all three points. The three must not be in a straight line - if they are, the status line says they are collinear and nothing is created.",
          perform: "Click the arc's last point.",
          gesture: "click",
          action: {
            kind: "create",
            type: "arc",
            method: "three-point",
            click: { kind: "point", tool: "arc", type: "arc", through: 3, commits: true },
          },
        },
        {
          target: featuresTab("Features tab"),
          title: "Check the second arc in the Features tab",
          text: "The 3-Point Arc is created and selected, so the Features tab already shows it - no tool switch is needed. Both arcs are edited the same way once drawn: Colour, Style and Thickness in Features. On the canvas the grips set the shape by eye; the Features rows hold the facts.",
          perform: "Open the Features tab for the selected arc.",
          gesture: "click",
          edits: "arc",
          action: { kind: "panel", panel: "features" },
        },
      ],
    },
    {
      id: "geometry-create-a-polygon",
      title: "Create a polygon",
      summary:
        "Make a regular Polygon by centre or by side, change its side count in Features, then draw a Freeform Polygon vertex by vertex and close it.",
      steps: [
        {
          target: category("GEOMETRY", "GEOMETRY"),
          title: "Open the Geometry tools",
          text: "Polygon and Freeform Polygon sit together in Geometry's Create list. Polygon carries a caret because it offers two methods.",
          perform: "Click GEOMETRY in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "GEOMETRY" },
        },
        {
          target: tool("polygon", "Polygon"),
          title: "Switch to the Polygon tool",
          text: "The next shape is a regular polygon. Click the Polygon tool in the Tools panel - its caret opens the two methods: By Centre and By Sides.",
          perform: "Click the Polygon tool in the Tools panel to open its method menu.",
          gesture: "click",
          action: { kind: "openGroup", group: "polygon", tool: "polygon" },
        },
        {
          target: canvas("the drawing area"),
          title: "Polygon - click the centre",
          text: "Choose By Centre. Click 1 of 2: click the middle of the polygon. Nothing is drawn yet - it anchors the centre - and the status line asks for the polygon's radius.",
          perform: "Choose By Centre, then click the polygon's centre.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "polygon",
            click: { kind: "point", tool: "polygon", type: "polygon", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Polygon - click the radius point",
          text: "Click 2 of 2: click to set the radius and the rotation, and the polygon's preview turns around it. That is the LAST canvas click. (By Sides is the same two clicks, measuring the first side between them instead of a radius.)",
          perform: "Click the polygon's radius point.",
          gesture: "click",
          action: {
            kind: "create",
            type: "polygon",
            click: { kind: "point", tool: "polygon", type: "polygon", through: 2, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Polygon - confirm the number of sides",
          text: "The polygon is not committed by a canvas click: a Number of Sides box appears. Type the count and press OK (or Enter), and the polygon is created. Three or more sides are required - a smaller number is refused and the box resets.",
          perform: "Confirm the Number of Sides prompt to create the polygon.",
          gesture: "click",
          action: {
            kind: "create",
            type: "polygon",
            click: { kind: "point", tool: "polygon", type: "polygon", through: 2, commits: true },
          },
        },
        {
          target: tool("select", "Select"),
          title: "Switch to the Select tool",
          text: "To edit the polygon you have just made, press Escape to return to Select - the shared tool at the top of the Geometry Tools panel.",
          perform: "Press Escape to return to Select.",
          gesture: "click",
          action: { kind: "tool", tool: "select" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag a vertex grip",
          text: "The selected polygon shows a square grip on every vertex, plus a rotation handle above it. The grip on the first vertex sits at the radius point you clicked; the others are the corners the side count produced. Press on ONE vertex's grip and drag it: the polygon re-derives its centre, radius and rotation from the corner you moved, so the whole regular shape follows and its other corners move with it.",
          perform: "Press on one vertex grip and drag it to a new place.",
          gesture: "drag",
          action: { kind: "change", type: "polygon", handle: { kind: "vertex0", x: 0, y: -0.14 }, drag: { x: 0.06, y: -0.06 } },
        },
        {
          target: featuresTab("Features tab"),
          title: "Open the Features tab",
          text: "Features shows the polygon's Number of Sides, Outline Colour, Fill, Fill Colour and Thickness.",
          perform: "Open the Features tab.",
          gesture: "click",
          edits: "polygon",
          action: { kind: "panel", panel: "features" },
        },
        {
          target: field("sides", "the polygon's Number of Sides row"),
          edits: "polygon",
          title: "Change the side count",
          text: "Set Number of Sides to another value - 5 turns the hexagon into a pentagon, with no need to draw it again.",
          perform: "Change Number of Sides.",
          gesture: "click",
          action: { kind: "property", type: "polygon", path: ["geometry", "sides"] },
        },
        {
          target: tool("freeform-polygon", "Freeform Polygon"),
          title: "Switch to the Freeform Polygon tool",
          text: "The Freeform Polygon is not regular: you place each corner yourself. Click the Freeform Polygon tool in the Tools panel - it has no method menu and arms straight away.",
          perform: "Click the Freeform Polygon tool in the Tools panel.",
          gesture: "click",
          action: { kind: "tool", tool: "freeform-polygon" },
        },
        {
          target: canvas("the drawing area"),
          title: "Freeform Polygon - click the first corner",
          text: "Click 1: click the first corner. Nothing is drawn yet; each following click adds the next corner.",
          perform: "Click the freeform polygon's first corner.",
          gesture: "click",
          demoClicks: 1,
          action: {
            kind: "create",
            type: "freeform-polygon",
            click: { kind: "point", tool: "freeform-polygon", type: "freeform-polygon", through: 1, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Freeform Polygon - click the second corner",
          text: "Click 2: click the next corner. The first edge is drawn between the two, and each further click will add another corner and edge.",
          perform: "Click the freeform polygon's second corner.",
          gesture: "click",
          demoClicks: 2,
          action: {
            kind: "create",
            type: "freeform-polygon",
            click: { kind: "point", tool: "freeform-polygon", type: "freeform-polygon", through: 2, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Freeform Polygon - click the third corner",
          text: "Click 3: click the next corner. The outline now has two edges. Three distinct, non-collinear corners are needed before the shape can be closed.",
          perform: "Click the freeform polygon's third corner.",
          gesture: "click",
          demoClicks: 3,
          action: {
            kind: "create",
            type: "freeform-polygon",
            click: { kind: "point", tool: "freeform-polygon", type: "freeform-polygon", through: 3, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Freeform Polygon - click the fourth corner",
          text: "Click 4: click one more corner to finish the outline. A freeform polygon is not a fixed count - this is the last corner this example places, and the next click closes it.",
          perform: "Click the freeform polygon's fourth corner.",
          gesture: "click",
          demoClicks: 4,
          action: {
            kind: "create",
            type: "freeform-polygon",
            click: { kind: "point", tool: "freeform-polygon", type: "freeform-polygon", through: 4, commits: false },
          },
        },
        {
          target: canvas("the drawing area"),
          title: "Freeform Polygon - close on the first corner",
          text: "Click 5: return to the FIRST corner. The ring round it lights up when the pointer is close enough, and that click closes the outline and creates the polygon. (Double-click or Enter also finish it; Backspace takes back the last corner; Escape abandons it.)",
          perform: "Click the first corner again to close the freeform polygon.",
          gesture: "click",
          action: {
            kind: "create",
            type: "freeform-polygon",
            click: { kind: "point", tool: "freeform-polygon", type: "freeform-polygon", through: 5, commits: true },
          },
        },
        {
          target: featuresTab("Features tab"),
          title: "Set it apart with Fill",
          text: "The Freeform Polygon stays selected after it closes, so the Features tab already shows it - no switch to Select is needed. It has Outline Colour, Fill, Fill Colour and Thickness, but no side count, because its corners are where you put them. Set Fill to Solid to fill it.",
          perform: "Set the Freeform Polygon's Fill to Solid.",
          gesture: "click",
          edits: "freeform-polygon",
          action: { kind: "panel", panel: "features" },
        },
      ],
    },
  ],
  annotate: [
    {
      id: "annotate-a-dimension",
      title: "Place a dimension",
      summary:
        "Draw something to measure, then dimension it and hide the dimensions again - without deleting anything.",
      prelude: {
        recipe: "line",
        what: "a line to measure",
      },
      steps: [
        {
          target: category("ANNOTATE", "ANNOTATE"),
          title: "Open Annotate",
          text: "Annotate holds dimensions, text, callouts and tables, grouped by what each one does.",
          perform: "Click ANNOTATE in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "ANNOTATE" },
        },
        {
          target: tool("dimension", "Length"),
          title: "Arm Length",
          text: "The status line asks for the first dimension endpoint.",
          perform: "Click the Length tool.",
          gesture: "click",
          action: { kind: "tool", tool: "dimension" },
        },
        {
          target: canvas("the drawing area"),
          title: "Pick the two endpoints",
          text: "Click near each end of the line. Geometry under the pointer snaps, so the dimension lands exactly on it.",
          perform: "Dimension the line: click its two ends.",
          gesture: "click",
          action: { kind: "create", type: "dimension" },
        },
        {
          target: ctl(CONTROLS.dimensions),
          title: "Hide the dimensions",
          text: "This switch draws dimensions or hides them - it never deletes one, so turning it back on restores every dimension.",
          perform: "Click the Dimensions switch.",
          gesture: "click",
          action: { kind: "setting", group: "display", key: "showDimensions", to: false },
        },
      ],
    },
  ],

  statics: [
    {
      id: "statics-free-body",
      title: "Build a free-body diagram",
      summary:
        "A beam and a point load - the two features a first free-body diagram is made of.",
      steps: [
        {
          target: category("STATICS", "STATICS"),
          title: "Open Statics",
          text: "Statics is organised into Create, Analysis and Reference sections, inside a group of its own.",
          perform: "Click STATICS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "STATICS" },
        },
        {
          target: tool("body", "Bodies"),
          title: "Open Bodies",
          text: "Bodies is a group. Pressing it opens the tools inside it in place, rather than arming anything itself.",
          perform: "Open the Bodies group, then arm the Beam tool inside it.",
          gesture: "click",
          action: { kind: "openGroup", group: "body", tool: "beam" },
        },
        {
          target: tool("beam", "Beam"),
          title: "Arm Beam",
          text: "A Beam is drawn between two points, and the status line says so.",
          perform: "Click the Beam tool.",
          gesture: "click",
          action: { kind: "tool", tool: "beam" },
        },
        {
          target: canvas("the drawing area"),
          title: "Draw the beam",
          text: "Click each end of the beam - or drag from one end to the other. It stays selected afterwards.",
          perform: "Draw a beam on the drawing area.",
          gesture: "drag",
          action: { kind: "create", type: "beam", minLength: 60 },
        },
        {
          target: tool("point-force", "Point Load"),
          title: "Add a point load",
          text: "Open Loads, then arm Point Load. The status line asks which body the force acts on.",
          perform: "Arm the Point Load tool, then click the beam.",
          gesture: "click",
          action: { kind: "create", type: "force" },
        },
      ],
    },
  ],

  dynamics: [],

  fluids: [
    {
      id: "fluids-draw-a-run",
      title: "Draw a pipe run",
      summary:
        "A run is drawn as a sequence of drags, and ends when you say it ends.",
      steps: [
        {
          target: category("FLUIDS", "FLUIDS"),
          title: "Open Fluids",
          text: "Fluids is organised like Statics: Selection, Create, Analysis and Reference.",
          perform: "Click FLUIDS in the toolset row.",
          gesture: "click",
          action: { kind: "category", category: "FLUIDS" },
        },
        {
          target: tool("fluids-flow-paths", "Flow Paths"),
          title: "Open Flow Paths",
          text: "The run and its fittings are grouped here. The group opens in place, listing the tools inside it.",
          perform: "Open the Flow Paths group, then arm Pipe / Duct.",
          gesture: "click",
          action: { kind: "openGroup", group: "fluids-flow-paths", tool: "pipe-duct" },
        },
        {
          target: tool("pipe-duct", "Pipe / Duct"),
          title: "Arm Pipe / Duct",
          text: "The status line asks for the start of the run.",
          perform: "Click the Pipe / Duct tool.",
          gesture: "click",
          action: { kind: "tool", tool: "pipe-duct" },
        },
        {
          target: canvas("the drawing area"),
          title: "Drag out each leg",
          text: "Press at the start of a leg and drag to its end. Repeat for the next leg; the tool stays armed between them.",
          perform: "Drag out a pipe leg on the drawing area.",
          gesture: "drag",
          action: { kind: "create", type: "pipe-duct" },
        },
        {
          target: ctl(CONTROLS.statusBar),
          title: "Finish the path",
          text: "Double-click or press Enter to end the run. Escape discards the leg in progress without writing anything.",
          perform: "Press Enter to finish the run.",
          gesture: "press",
          action: { kind: "finish" },
        },
      ],
    },
  ],

  thermodynamics: [],

  heat: [],

  solid: [],

  controls: [],

  math: [],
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
      "The Snap toggle; detailed settings under Tools → Precision & Snapping",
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
      "The zoom controls in the status bar; View → Zoom In / Zoom Out; the mouse wheel",
    purpose:
      "Changes how large the sheet is drawn, without changing the drawing itself.",
    usage: [
      "The wheel zooms about the pointer, so the point under the cursor stays put.",
      "The − and + buttons step the zoom, and the percentage field can be typed into.",
      "View → Zoom In and Zoom Out step the zoom about the centre of the view.",
    ],
    target: ctl(CONTROLS.zoomValue),
  },
  {
    id: "workspace-pan",
    title: "Pan",
    where: "View → Pan; the Pan tool",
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
      "The Fit button in the quick-access strip; View → Fit to Screen; Ctrl+0",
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
      "Edit → Select All (Ctrl+A) selects every feature on the active sheet.",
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
    where: "Edit → Delete; the Delete or Backspace key",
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
    where: "Tools → Move; the arrow keys with a selection",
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
    where: "Tools → Bring to Front / Forward / Backward / Send to Back",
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
    where: "Tools → Keyboard Shortcuts…",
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
    where: "The inspector's Source tab; Tools → Format Source",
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
      "Help → User Guide opens this guide. Help → Drawing Help, Report a Problem / Feedback and About DAETUM are the other help entries. Tools → Drawing Settings, Precision & Snapping, Measurement & Inspection and Keyboard Shortcuts are the settings pages.",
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
    tutorial: "geometry-circle-and-arc",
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
    tutorial: "geometry-circle-and-arc",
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
    tutorial: "geometry-create-a-polygon",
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
    tutorial: "geometry-create-a-polygon",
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
      "View → Hide Dimensions stops them being drawn without deleting them.",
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
    tips: ["The same size grid is offered by Insert → Table."],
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
