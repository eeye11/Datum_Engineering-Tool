/* eslint-disable no-console */
/*
 * ========================================================
 * ZOOM POLICY ACROSS THE WHOLE DRAWING
 * ========================================================
 *
 * Three behaviours must hold at EVERY zoom, for every tool, because they are
 * the three a student judges the drawing by:
 *
 *   1. GEOMETRY SCALES WITH THE VIEW and its stored coordinates never change.
 *      A span drawn at 100% must be exactly twice as wide at 200%.
 *   2. TEXT SCALES WITH THE VIEW, like every other mark. A label is twice as
 *      wide at 200% as at 100%, and half as wide at 50%; its ANCHOR is a
 *      drawing position and follows the geometry.
 *   3. STROKES KEEP THEIR STATED WEIGHT. A pen chosen in Features does not
 *      thicken with the camera.
 *
 * Plus two invariants that protect the document:
 *
 *   4. Zoom and pan NEVER write to the source or to object geometry.
 *   5. Repeated zooming in and out returns to exactly the same rendering.
 *
 * These are asserted against the REAL renderer's SVG output, so a change to a
 * shared primitive - text, stroke, arrow marker - fails here rather than in a
 * screenshot somewhere.
 */
const path = require("path");
const { bootApp } = require("./helpers/boot-app.cjs");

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

const url = (p) =>
  new URL("file://" + path.join(__dirname, "..", "src", p).replace(/\\/g, "/"))
    .href;

process.on("uncaughtException", (error) => {
  fail++;
  console.log(
    `  FAIL (uncaught) ${error && error.stack ? error.stack : error}`,
  );
  process.exitCode = 1;
});

(async () => {
  bootApp();
  await new Promise((resolve) => setTimeout(resolve, 80));

  const model = (await import(url("shared/model/drawing-state.js"))).default;
  const { drawingState } = await import(
    url("features/workspace/editor-state.js")
  );
  const renderer = (await import(url("shared/rendering/renderer.js"))).default;
  const sync = await import(
    url("shared/rendering/latex/source-synchronization.js")
  );
  const writers = await import(
    url("shared/rendering/latex/source-writers/index.js")
  );
  const managerMod = await import(
    url("shared/rendering/latex/drawing-source-manager.js")
  );
  const viewport = await import(url("components/layout/workspace/viewport.js"));

  writers.installSourceWriters(sync);

  const host = document.createElement("div");
  Object.defineProperty(host, "clientWidth", { value: 900 });
  Object.defineProperty(host, "clientHeight", { value: 600 });
  host.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 900,
    height: 600,
  });

  const style = () => ({ ...drawingState.styleDefaults });

  const drawAt = (zoom) => {
    drawingState.camera.zoom = zoom;
    host.innerHTML = "";
    renderer.renderDrawing(drawingState, host, { static: true });
    return host.querySelector("svg") || host;
  };

  /* ---------- a small mixed diagram: shape, vector, text ---------------- */

  drawingState.objects = [];
  model.addObject(
    drawingState,
    model.geometryFactories.line(
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { style: style() },
    ),
  );
  model.addObject(
    drawingState,
    model.geometryFactories.force(
      { x: 0, y: 60 },
      { x: 80, y: 60 },
      { style: style() },
    ),
  );
  model.addObject(drawingState, {
    type: "annotate",
    name: "Note",
    annotateKind: "note",
    geometry: { position: { x: 40, y: 110 } },
    style: { ...style(), fontSize: 16 },
    /* The annotate model reads a note's words from `text`. */
    text: "Label text",
  });

  const lineSpan = (svg) => {
    const line = [...svg.querySelectorAll("line")].find(
      (node) =>
        Math.abs(
          Number(node.getAttribute("y1")) - Number(node.getAttribute("y2")),
        ) < 1e-6,
    );

    return line
      ? Math.abs(
          Number(line.getAttribute("x2")) - Number(line.getAttribute("x1")),
        )
      : null;
  };



  console.log(
    "\n  geometry scales with the view, its stored data does not move\n",
  );

  const storedBefore = JSON.stringify(
    drawingState.objects.map((object) => object.geometry),
  );

  const base = lineSpan(drawAt(1));

  [0.25, 0.5, 2, 4].forEach((zoom) => {
    const span = lineSpan(drawAt(zoom));

    check(
      `the drawn span is ${zoom}x at ${zoom * 100}%`,
      span !== null && Math.abs(span / base - zoom) < 0.02,
      `span ${span}, base ${base}`,
    );
  });

  check(
    "the stored geometry is untouched by any zoom",
    JSON.stringify(drawingState.objects.map((object) => object.geometry)) ===
      storedBefore,
  );

  console.log(
    "\n  text scales with the view, its anchor follows the drawing\n",
  );

  /*
   * A TEXT NODE's `font-size` is in DRAWING units and the camera paints it, so
   * the ATTRIBUTE is constant at every zoom - the whole point is that the node
   * is NOT counter-scaled (no `scale(1 / zoom)`), so it grows and shrinks on
   * screen exactly as the geometry does.
   */
  const textSizes = [0.25, 0.5, 1, 2, 4].map((zoom) => {
    const svg = drawAt(zoom);
    const note = [...svg.querySelectorAll("text")].find((node) =>
      String(node.textContent).includes("Label text"),
    );

    return note
      ? { size: Number(note.getAttribute("font-size")), transform: note.getAttribute("transform") }
      : null;
  });

  check(
    "no text node carries a camera counter-scale",
    textSizes.every((entry) => entry && !String(entry.transform || "").includes("scale(")),
    JSON.stringify(textSizes.map((entry) => entry && entry.transform)),
  );

  /*
   * A NOTE IS PAINTED `size * zoom` in the pixel overlay, so its stated size
   * grows with the zoom by the same factor the geometry does. The 100% size is
   * non-zero, and the size is PROPORTIONAL to the zoom - which is what makes it
   * shrink on zoom-out like everything else.
   */
  const baseSize = textSizes[2]?.size;
  const zooms = [0.25, 0.5, 1, 2, 4];

  check(
    "text pixels scale with the zoom, proportionally",
    baseSize > 0 &&
      textSizes.every(
        (entry, index) =>
          entry && Math.abs(entry.size - baseSize * zooms[index]) < baseSize * 0.05,
      ),
    JSON.stringify(textSizes.map((entry) => entry && entry.size)),
  );

  const anchorAt = (zoom) => {
    const svg = drawAt(zoom);
    const note = [...svg.querySelectorAll("text")].find((node) =>
      String(node.textContent).includes("Label text"),
    );

    return note ? Number(note.getAttribute("x")) : null;
  };

  const anchor100 = anchorAt(1);
  const anchor200 = anchorAt(2);

  check(
    "the text's anchor is a drawing position, so it moves with the geometry",
    anchor100 !== null &&
      anchor200 !== null &&
      Math.abs(anchor200 - 450 - (anchor100 - 450) * 2) < 1.5,
    `${anchor100} -> ${anchor200}`,
  );

  console.log("\n  a stroke keeps its stated weight\n");

  const strokeRows = [0.5, 1, 2].flatMap((weight) => {
    drawingState.objects = [];
    model.addObject(
      drawingState,
      model.geometryFactories.line(
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        {
          style: { ...style(), lineWidth: weight },
        },
      ),
    );

    return [0.25, 1, 4].map((zoom) => {
      const svg = drawAt(zoom);
      const line = svg.querySelector("line");
      const width = line ? Number(line.getAttribute("stroke-width")) : null;

      return { weight, zoom, strokeWidth: width };
    });
  });

  strokeRows.forEach((row) => {
    /*
     * A PEN IS A DRAWING LENGTH, LIKE EVERY OTHER LENGTH ON THE SHEET.
     *
     * `lineWidth` used to be converted by a flat 2.4 PIXELS per unit - a pixel
     * figure - so a 1-unit pen was 2.4 px on the canvas while the source stated
     * 1 mm (2.845 pt) for the same line. The sheet and its own generated code
     * therefore drew different weights.
     *
     * The pen now goes through the SAME scale as every coordinate
     * (`BASE_PIXELS_PER_UNIT`), so it is stated in the one unit the drawing uses
     * - millimetres of paper - and keeps its proportion to the geometry at every
     * magnification. The expected value is therefore the constant, not a
     * literal, so this test cannot check a ratio the renderer no longer uses.
     */
    /*
     * A PEN IS A DRAWING LENGTH, AND THE CAMERA CARRIES IT ONCE.
     *
     * `stroke-width` is emitted in DRAWING units, so the browser paints it
     * `zoom` times over - exactly as it paints the coordinates. The width in the
     * attribute is therefore CONSTANT at every zoom, and the width on the SCREEN
     * grows with the drawing, which is what keeps a line's proportion to the
     * geometry it outlines unchanged.
     *
     * The assertion is the one that matters: the weight is identical at 25%, at
     * 100% and at 400%. It used to be divided by the zoom, which made a line
     * thinner as the student zoomed IN.
     */
    /*
     * A PEN IS A DRAWING LENGTH, AND THE CANVAS STATES IT IN THE DRAWING'S
     * OWN PIXELS.
     *
     * `lineWidth` is one drawing unit, converted by the SAME scale the geometry
     * uses (`SCREEN_PIXELS_PER_LINE_WIDTH`, the millimetre-of-paper-to-page-pixel
     * factor). The `stroke-width` attribute is that value and is CONSTANT at
     * every zoom - the camera paints it `zoom` times, so the pen keeps its
     * proportion to the geometry at every magnification.
     *
     * The assertion is the one that matters: the stated width is exactly
     * `weight x SCREEN_PIXELS_PER_LINE_WIDTH`, the same at 25%, 100% and 400%.
     * It used to be divided by the zoom, which made a line thinner as the
     * student zoomed IN.
     */
    const canvasStroke = require(
      path.join(__dirname, "..", "src", "shared", "rendering", "canvas-stroke-constants.js"),
    );

    const expected = row.weight * canvasStroke.SCREEN_PIXELS_PER_LINE_WIDTH;

    check(
      `weight ${row.weight} at ${row.zoom}x states ${expected.toFixed(2)} units`,
      Math.abs(row.strokeWidth - expected) < 0.05,
      `stated ${row.strokeWidth}`,
    );
  });

  console.log("\n  zoom and pan never write to the document\n");

  drawingState.objects = [];
  model.addObject(
    drawingState,
    model.geometryFactories.circle({ x: 120, y: 40 }, 25, { style: style() }),
  );

  const manager = managerMod.activeSourceManager();
  sync.reconcileSourceWithObjects(manager, drawingState.objects, {
    state: drawingState,
  });

  const sourceBefore = manager.getSource();
  const geometryBefore = JSON.stringify(
    drawingState.objects.map((object) => object.geometry),
  );

  [400, 25, 200, 100, 50].forEach((percent) =>
    viewport.updateDrawingZoom(percent),
  );
  viewport.panByScreenDelta(300, -120);
  viewport.panByScreenDelta(-90, 55);
  viewport.panByScreenDelta(1400, -800);

  check(
    "the source is identical after a burst of zoom and pan",
    manager.getSource() === sourceBefore,
  );
  check(
    "the object geometry is identical after a burst of zoom and pan",
    JSON.stringify(drawingState.objects.map((object) => object.geometry)) ===
      geometryBefore,
  );

  console.log("\n  repeated zooming has no cumulative drift\n");

  const snapshot = (zoom) => {
    const svg = drawAt(zoom);
    return svg.innerHTML;
  };

  const pristine = snapshot(1);

  [4, 0.25, 2, 0.5, 4, 1].forEach((zoom) => snapshot(zoom));

  check(
    "returning to 100% renders exactly as the first visit did",
    snapshot(1) === pristine,
  );

  console.log(`\n  ${pass} passed, ${fail} failed\n`);

  if (fail) {
    process.exitCode = 1;
  }

  /*
   * THE PROCESS IS ENDED HERE, NOT LEFT TO DRAIN. jsdom's visual clock keeps
   * timers scheduled forever, so the event loop would never go idle and a test
   * runner (and CI with it) would wait indefinitely after the report is
   * complete. The exit code was already set above.
   */
  process.exit(fail ? 1 : 0);
})();
