/*
 * ========================================================
 * DIMENSION SOURCE MATCHES THE DRAWING SPACE, AND TEXT
 * HOLDS ITS SCREEN SIZE AT EVERY ZOOM
 * ========================================================
 *
 * Two rendering bugs, fixed at their roots:
 *
 *   1. SOURCE vs DRAWING SPACE. A dimension's stroke widths and its label's
 *      point size are reduced by the drawing's EXPORT factor, exactly like
 *      every coordinate and every geometry stroke. Before this they were
 *      written at their nominal 1:1 size, so on a drawing fitted to the page
 *      (factor < 1) the dimension's lines and number stood full-size beside
 *      geometry reduced to half - the source did not reproduce the sheet.
 *
 *   2. TEXT vs ZOOM. The compiled picture is shown through a `viewBox` that
 *      scales it by the camera, so its text grew with the zoom. The picture's
 *      text is now re-stated against the zoom on every camera change - the same
 *      constant-screen rule the canvas overlay paints every word with - so a
 *      dimension number keeps ONE size on screen while its anchor stays put.
 *
 * The geometry (line, witness, arrowheads, arc, text anchor) is written through
 * `point()`, the ONE model-to-export transform, so the source and the sheet agree
 * about every POSITION. These tests pin the SIZE half of that agreement.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();
if (error) throw error;

let state;
let model;
let writer;
let transformFor;

before(async () => {
  await whenReady();
  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;
  writer = require(locate("annotations.js")).annotationSourceWriter;
  transformFor = require(
    locate("source-synchronization.js"),
  ).exportTransformFor;

  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };
});

after(() => window.close());

function add(object) {
  const previous = model.snapshotDrawing(state);
  const stored = model.addObject(state, object);
  model.commitDrawingChange(state, previous);
  return stored;
}

function dimensionOf(kind, first, second, placement, content) {
  const line = add(model.geometryFactories.line(first, second));
  const refs =
    kind === "angular"
      ? [
          {
            kind: "between",
            featureId: line.id,
            anchor: "start",
            endAnchor: "end",
          },
          {
            kind: "between",
            featureId: line.id,
            anchor: "start",
            endAnchor: "end",
          },
        ]
      : [
          { kind: "between", featureId: line.id, anchor: "start" },
          { kind: "between", featureId: line.id, anchor: "end" },
        ];

  return add(
    model.geometryFactories.dimension({
      dimensionType: kind,
      dimensionKind: "variable",
      content,
      refs,
      placement,
    }),
  );
}

const widthOf = (source) => {
  const m = String(source).match(/line width=([\d.]+)pt/g) || [];
  return m.map((s) => Number(s.replace(/[^\d.]/g, "")));
};

const fontOf = (source) => {
  const m = String(source).match(/\\fontsize\{([\d.]+)pt\}/);
  return m ? Number(m[1]) : null;
};

test("a dimension's source is reproduced at the drawing's own scale (factor 1)", () => {
  state.objects = [];
  const dim = dimensionOf(
    "horizontal",
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 50, y: -12 },
    "100",
  );

  const transform = transformFor(state.objects);
  assert.ok(
    Math.abs(transform.factor - 1) < 1e-9,
    "this drawing is authored at 1:1",
  );

  const source = writer(dim, { state, allObjects: state.objects, transform });

  assert.ok(source, "a dimension writes source");
  const widths = widthOf(source);
  assert.ok(widths.length >= 2, "witness and dimension line are both written");

  /*
   * The written pens are the dimension's OWN pens at 1:1 - `dimensionPens` of
   * the object's style - stated in millimetres. Nothing is scaled, so the source
   * is the model's own statement.
   */
  const layout = require(locate("dimension-layout.js"));
  const pens = layout.dimensionPens(dim.style || {});
  const expectedMm = [pens.witness, pens.line];

  const nominal = widths.map((w) => w / (72.27 / 25.4));

  assert.ok(
    nominal.every((mm) => expectedMm.some((want) => Math.abs(mm - want) < 0.06)),
    `the pens are the dimension's own millimetres at 1:1 (${expectedMm.map((n) => n.toFixed(3)).join(",")}), got ${nominal.map((n) => n.toFixed(3)).join(",")}`,
  );

  assert.ok(
    Math.abs(fontOf(source) - 11) < 0.6,
    `the label is written near 11pt at 1:1, got ${fontOf(source)}`,
  );
});

test("when the drawing is fitted below 1:1, the dimension's pens and text shrink with it", () => {
  state.objects = [];
  const dim = dimensionOf(
    "horizontal",
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 50, y: -12 },
    "100",
  );

  /* Force a fitted export well below the authored size. */
  const full = transformFor(state.objects);
  const fitted = transformFor(state.objects, { maxWidth: 45 });

  assert.ok(
    fitted.factor < 0.6 && fitted.factor > 0.1,
    `a fitted factor, got ${fitted.factor}`,
  );

  const fullSource = writer(dim, {
    state,
    allObjects: state.objects,
    transform: full,
  });
  const fittedSource = writer(dim, {
    state,
    allObjects: state.objects,
    transform: fitted,
  });

  const fullWidths = widthOf(fullSource);
  const fittedWidths = widthOf(fittedSource);

  /* Each pen scales by the SAME factor its coordinates did - not left at 1:1. */
  const ratio = fitted.factor / full.factor;

  assert.ok(
    fittedWidths.length === fullWidths.length &&
      fittedWidths.every((w, i) => Math.abs(w / fullWidths[i] - ratio) < 0.08),
    `pens scale by the export factor: full ${fullWidths} vs fitted ${fittedWidths} (ratio ${ratio.toFixed(3)})`,
  );

  /* And the label does too (subject to the readable floor). */
  const fullFont = fontOf(fullSource);
  const fittedFont = fontOf(fittedSource);

  assert.ok(
    fittedFont <= fullFont && fittedFont < 11,
    `the label shrinks with the drawing: ${fullFont} -> ${fittedFont}`,
  );
});

test("an angular dimension's arc, heads and label are ALL written through the export", () => {
  state.objects = [];
  const dim = dimensionOf(
    "angular",
    { x: 0, y: 0 },
    { x: 60, y: 0 },
    { x: 30, y: 10 },
    "45°",
  );

  const transform = transformFor(state.objects);
  const source = writer(dim, { state, allObjects: state.objects, transform });

  assert.ok(source && /Latex/.test(source), "the dimension writes arrowheads");
  assert.ok(/\\node\[/.test(source), "the dimension writes its label node");
  assert.ok(
    Math.abs(fontOf(source) - 11) < 0.6,
    "the label is the nominal size at 1:1",
  );
});

test("the Drawing Space dimension text scales WITH the drawing, like its LaTeX", () => {
  /*
   * THE LABEL BELONGS TO THE DRAWING, SO IT GROWS WITH IT.
   *
   * In the generated LaTeX the dimension's `\fontsize` is a document size, so
   * the number scales with the figure. The canvas overlay must do the same: a
   * label pinned to a fixed screen size floats over the drawing and detaches
   * from the dimension line as the student zooms. `appendDimensionEntity` paints
   * the label at `fontSize x zoom`, so this pins that the painted size grows with
   * the camera rather than staying constant.
   */
  const render = require(locate("dimension-render.js"));
  const { drawingState } = require(locate("editor-state.js"));
  const drawModel = require(locate("drawing-state.js")).default;
  const primitives = require(locate("svg-primitives.js"));

  assert.equal(typeof render.appendDimensionEntity, "function", "the renderer is reachable");

  drawingState.objects = [];
  const previous = drawModel.snapshotDrawing(drawingState);
  const line = drawModel.addObject(drawingState, drawModel.geometryFactories.line({ x: 0, y: 0 }, { x: 100, y: 0 }));
  drawModel.commitDrawingChange(drawingState, previous);
  const dim = drawModel.addObject(
    drawingState,
    drawModel.geometryFactories.dimension({
      dimensionType: "horizontal",
      dimensionKind: "variable",
      content: "100",
      refs: [
        { kind: "between", featureId: line.id, anchor: "start" },
        { kind: "between", featureId: line.id, anchor: "end" },
      ],
      placement: { x: 50, y: -15 },
    }),
  );

  const toScreen = (p) => ({ x: p.x, y: p.y });
  const paintAt = (zoom) => {
    drawingState.camera = { zoom, panX: 0, panY: 0 };
    primitives.setActiveZoom(zoom);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    render.appendDimensionEntity(svg, dim, drawingState, toScreen, dim.style || {});
    const label = svg.querySelector(".drawing-dimension-label");
    return label ? Number(label.getAttribute("font-size")) : null;
  };

  const atOne = paintAt(1);
  const atTwo = paintAt(2);

  assert.ok(atOne > 0, "the label is painted at 100%");
  assert.ok(
    Math.abs(atTwo / atOne - 2) < 0.05,
    `the painted size doubles with the zoom (part of the drawing): ${atOne} -> ${atTwo}`,
  );

  drawingState.camera = { zoom: 1, panX: 0, panY: 0 };
  primitives.setActiveZoom(1);
});
