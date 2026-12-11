/* eslint-disable no-console */
/*
 * ========================================================
 * GEOMETRY SOURCE WRITERS - ALL NINE TOOLS
 * ========================================================
 *
 * The Source tab is only worth having if the code it shows is the code that
 * draws the picture. These tests drive the real `geometrySourceWriter` with
 * objects of every Geometry type and check that:
 *
 *   1. The TikZ carries the COMMITTED coordinates, not a placeholder.
 *   2. Appearance chosen in Features reaches the source (thickness, dash,
 *      colour, fill, marker style/size, arrow heads, labels).
 *   3. The geometry rules survive writing: an arc keeps its radius and sweep,
 *      a polygon's vertices are the regular polygon, a coordinate system's
 *      axes stay perpendicular, a freeform polygon keeps its own order.
 *   4. A half-built object writes nothing rather than a degenerate command.
 *
 * The writer is pure - it takes an object and returns a string - so it is
 * exercised directly, without a canvas, exactly as the test suite loads every
 * other model module.
 */

const path = require("path");
const { JSDOM } = require("jsdom");

const projectRoot = path.join(__dirname, "..");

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

const { createHarness } = require("./support/harness-renderer.cjs");

createHarness(projectRoot, JSDOM, require);

const { modulePath, loadModule } = require("./helpers/source-path.cjs");

const geometry = loadModule("geometry.js");
const write = geometry.geometrySourceWriter;

/* The one calibration, from the module that owns it - never restated. */
const style = loadModule("src/tool-library/shared/primitives/tikz-style.js");

/* ============================================================ helpers */

function objectOf(type, geometryData, style = {}, extra = {}) {
  return {
    id: `${type}-test`,
    type,
    geometry: geometryData,
    style: { stroke: "#000000", lineWidth: 0.75, lineType: "solid", ...style },
    ...extra,
  };
}

const has = (text, fragment) => typeof text === "string" && text.includes(fragment);

/* ============================================================== Point */

console.log("\nPoint");
console.log("-----");

const dot = write(objectOf("point", { position: { x: 30, y: 40 } }, { markerStyle: "dot", markerSize: "medium" }));

check("a point writes a filled marker at its committed position", has(dot, "(30,40) circle[radius="), dot);
check("and a named coordinate so later commands can refer to it", has(dot, "\\coordinate (pointtest) at (30,40);"), dot);

const cross = write(objectOf("point", { position: { x: 12, y: -8 } }, { markerStyle: "cross", markerSize: "large" }));

check("a cross point writes two perpendicular strokes", (cross.match(/\\draw/g) || []).length === 2, cross);
check("and the cross is centred on the point", has(cross, "(12,-8)") || has(cross, "12,-8"), cross);

const smallDot = write(objectOf("point", { position: { x: 0, y: 0 } }, { markerSize: "small" }));
const largeDot = write(objectOf("point", { position: { x: 0, y: 0 } }, { markerSize: "large" }));

const radiusOf = (text) => Number((text.match(/radius=([\d.]+)/) || [])[1]);

check("the Large marker is drawn larger than the Small one", radiusOf(largeDot) > radiusOf(smallDot), `${radiusOf(largeDot)} vs ${radiusOf(smallDot)}`);

/* =============================================================== Line */

console.log("\nLine");
console.log("----");

const line = write(objectOf("line", { start: { x: 0, y: 0 }, end: { x: 30, y: 10 } }, { lineType: "solid", lineWidth: 0.75 }));

check("a line runs between its two committed endpoints", has(line, "(0,0) -- (30,10)"), line);

const dashedLine = write(objectOf("line", { start: { x: 0, y: 0 }, end: { x: 30, y: 0 } }, { lineType: "dashed" }));
const dottedLine = write(objectOf("line", { start: { x: 0, y: 0 }, end: { x: 30, y: 0 } }, { lineType: "dotted" }));

check("a dashed line writes the dashed option", has(dashedLine, "dashed"), dashedLine);
check("a dotted line writes the dotted option", has(dottedLine, "dotted"), dottedLine);
check("a solid line writes neither", !has(line, "dashed") && !has(line, "dotted"), line);

const thin = write(objectOf("line", { start: { x: 0, y: 0 }, end: { x: 10, y: 0 } }, { lineWidth: "thin" }));
const thick = write(objectOf("line", { start: { x: 0, y: 0 }, end: { x: 10, y: 0 } }, { lineWidth: "thick" }));

const widthOf = (text) => Number((text.match(/line width=([\d.]+)pt/) || [])[1]);

check("a named thickness is written as a pen width", Number.isFinite(widthOf(thin)), thin);
/*
 * THE PEN IS THE PRESET THROUGH THE ONE CALIBRATION.
 *
 * A THIN PEN IS 0.5 mm OF PAPER, WHICH IS 1.4226 pt.
 *
 * One unit of `lineWidth` is one drawing millimetre and the picture is authored
 * `[x=1mm, y=1mm]`, so the printed pen is `0.5 x 72.27/25.4`. The factor was 1
 * for a while, which wrote Thin as 0.5pt - 2.845 times thinner than the line the
 * sheet drew - and this check asserted that. It now reads the calibration from
 * the module rather than restating it, so a future change is a code change and
 * not a second number to remember.
 */
const POINTS_PER_MM = style.POINTS_PER_LINE_WIDTH;

check(
  "and it is the preset's width through the ONE calibration - Thin is 1.4226pt",
  Math.abs(widthOf(thin) - 0.5 * POINTS_PER_MM) < 1e-3 && Math.abs(widthOf(thin) - 1.4226) < 1e-3,
  thin,
);
check("and Thick is wider than Thin", widthOf(thick) > widthOf(thin), `${widthOf(thick)} vs ${widthOf(thin)}`);

const arrowed = write(objectOf("line", { start: { x: 0, y: 0 }, end: { x: 20, y: 0 } }, { arrowStart: "bar", arrowEnd: "filled" }));

check("independent begin and end arrow heads are written", has(arrowed, "|") && has(arrowed, "Latex"), arrowed);
check("and an arrowhead does not move an endpoint", has(arrowed, "(0,0) -- (20,0)"), arrowed);

/* =========================================================== Triangle */

console.log("\nTriangle");
console.log("--------");

const triangle = write(
  objectOf("triangle", {
    points: [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 10, y: 30 },
    ],
  })
);

check("a triangle is a closed path through its three committed vertices", has(triangle, "(0,0)") && has(triangle, "(40,0)") && has(triangle, "(10,30)") && has(triangle, "-- cycle"), triangle);

const filledTriangle = write(
  objectOf(
    "triangle",
    {
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 10, y: 30 },
      ],
    },
    { fillMode: "solid", fill: "#ff0000" }
  )
);

check("a Solid fill writes a fill colour", has(filledTriangle, "fill=daetumCFF0000"), filledTriangle);
check("and the fill colour is defined before it is used", filledTriangle.indexOf("\\definecolor") < filledTriangle.indexOf("\\draw"), filledTriangle);
check("while Fill None leaves it an outline", !has(triangle, "fill=daetum") && !has(triangle, "fill=red"), triangle);

check("a triangle with only two vertices writes nothing", write(objectOf("triangle", { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] })) === null);

/* ========================================================== Rectangle */

console.log("\nRectangle");
console.log("---------");

const rectangle = write(objectOf("rectangle", { position: { x: 10, y: 50 }, width: 30, height: 20, rotation: 0 }));

/*
 * `position` is the TOP-LEFT corner and y grows upward, so the rectangle runs
 * down from it - the canvas draws it there. (This used to expect it written
 * upward, one height above where it is drawn.)
 */
check("a rectangle uses its two committed opposite corners", has(rectangle, "(10,30) rectangle (40,50)"), rectangle);

const rotated = write(objectOf("rectangle", { position: { x: 0, y: 0 }, width: 10, height: 10, rotation: 45 }));

check("a rotated rectangle becomes a closed four-corner path", has(rotated, "-- cycle") && (rotated.match(/\(/g) || []).length >= 4, rotated);

const plant = write(
  objectOf(
    "rectangle",
    { position: { x: 0, y: 10 }, width: 60, height: 30, rotation: 0 },
    { fill: "#D9D9D9", fillMode: "solid" },
    {
      metadata: {
        controlsKind: "plant",
        inputs: 2,
        outputs: 1,
        showNodeLabels: true,
        plantLabel: "Feed Unit",
      },
    },
  ),
);

check("a plant retains its horizontal rectangle outline", has(plant, "(0,-20) rectangle (60,10)"), plant);
check("a plant has the requested gray solid fill", has(plant, "fill=daetumCD9D9D9"), plant);
check("the centered Plant label is larger at twelve points", has(plant, "\\fontsize{12}{14.4}"), plant);
check("the user-selected plant label appears underneath in brackets", has(plant, "{[Feed Unit]}"), plant);
check("plant source includes the component name and left/right node labels", has(plant, "{Plant}") && has(plant, "{Input 1}") && has(plant, "{Input 2}") && has(plant, "{Output 1}"), plant);
check("plant source writes three terminal nodes", (plant.match(/circle\[radius=/g) || []).length === 3, plant);
const inputLabelNode = plant.match(/\\node\[([^\]]*)\] at \(([-\d.]+),([-\d.]+)\) \{Input 1\};/);
const outputLabelNode = plant.match(/\\node\[([^\]]*)\] at \(([-\d.]+),([-\d.]+)\) \{Output 1\};/);
check(
  "input label is below its node and anchored outside the plant box",
  inputLabelNode?.[1].includes("anchor=east") && Number(inputLabelNode[2]) < 0 && Number(inputLabelNode[3]) < 8,
  plant,
);
check(
  "output label is below its node and anchored outside the plant box",
  outputLabelNode?.[1].includes("anchor=west") && Number(outputLabelNode[2]) > 60 && Number(outputLabelNode[3]) < -5,
  plant,
);

const legacyPlant = write(
  objectOf(
    "rectangle",
    { position: { x: 0, y: 10 }, width: 60, height: 30, rotation: 0 },
    { fill: "none", fillMode: "none" },
    { metadata: { controlsKind: "plant", inputs: 1, outputs: 1 } },
  ),
);
check("existing plants with a stored no-fill setting use the requested gray fill", has(legacyPlant, "fill=daetumCD9D9D9"), legacyPlant);

const defaultLabelsPlant = write(
  objectOf(
    "rectangle",
    { position: { x: 0, y: 10 }, width: 60, height: 30, rotation: 0 },
    { fill: "#D9D9D9", fillMode: "solid" },
    { metadata: { controlsKind: "plant", inputs: 1, outputs: 1 } },
  ),
);
check("plants without a saved label preference default to visible node labels", has(defaultLabelsPlant, "{Input 1}") && has(defaultLabelsPlant, "{Output 1}"), defaultLabelsPlant);

const block = write(
  objectOf(
    "rectangle",
    { position: { x: 0, y: 30 }, width: 30, height: 60, rotation: 0 },
    { fill: "#D9D9D9", fillMode: "solid" },
    { metadata: {
        controlsKind: "block",
        inputs: 2,
        outputs: 1,
        showNodeLabels: true,
        blockLabel: "m/s^2",
        blockLowerLabel: "Acceleration",
      } },
  ),
);
check("a Block is a vertically oriented filled rectangle", has(block, "(0,-30) rectangle (30,30)") && has(block, "fill=daetumCD9D9D9"), block);
check("a Block includes its node labels without a Plant title", has(block, "{Input 1}") && has(block, "{Input 2}") && has(block, "{Output 1}") && !has(block, "{Plant}"), block);
check("a Block formats slash as a fraction and caret as an exponent", has(block, "$\\frac{m}{s^{2}}$"), block);
check("a Block lower label remains plain text below the rectangle", has(block, "{Acceleration}") && has(block, "(15,-35)"), block);
check("the Block formula label uses the larger eight-point font", has(block, "\\fontsize{8}{9.6}"), block);

const gain = write(
  objectOf(
    "rectangle",
    { position: { x: -18, y: 15 }, width: 36, height: 30, rotation: 0 },
    { fill: "#D9D9D9", fillMode: "solid" },
    { metadata: { controlsKind: "gain", gainValue: "K" } },
  ),
);
check("a Gain is a filled triangle with its editable center value", has(gain, "(-18,15)") && has(gain, "(18,0)") && has(gain, "{K}"), gain);
check("a Gain has one input on its flat side and one output at its point", has(gain, "(-22,0)") && has(gain, "(22,0)"), gain);

const sum = write(
  objectOf(
    "circle",
    { center: { x: 0, y: 0 }, radius: 18 },
    { fill: "#D9D9D9", fillMode: "solid" },
    { metadata: { controlsKind: "sum", inputs: 2, outputs: 1 } },
  ),
);
check("a Sum is a filled circle with plus signs at its two inputs", has(sum, "circle[radius=") && (sum.match(/\{\+\}/g) || []).length === 2, sum);
check("a Sum's inputs are at the top and left and its output is at the right", has(sum, "(0,22)") && has(sum, "(-22,0)") && has(sum, "(22,0)"), sum);
const signedSum = write(
  objectOf(
    "circle",
    { center: { x: 0, y: 0 }, radius: 18 },
    {},
    { metadata: { controlsKind: "sum", inputs: 2, inputSigns: ["+", "-"] } },
  ),
);
check("a Sum writes each input's selected plus or minus sign", has(signedSum, "{+}") && has(signedSum, "{-}"), signedSum);

console.log("\nSignal Line");
console.log("-----------");

const signalLine = objectOf(
  "polyline",
  { points: [{ x: 0, y: 0 }, { x: 20, y: 0 }] },
  { stroke: "#ff0000" },
  { metadata: { controlsKind: "signal-line" } },
);
const signalLineSource = write(signalLine, { allObjects: [signalLine] });
check("a Signal Line is black and has a directional arrowhead", has(signalLineSource, "->") && !has(signalLineSource, "FF0000"), signalLineSource);

const earlierSignalLine = objectOf(
  "polyline",
  { points: [{ x: 0, y: 0 }, { x: 20, y: 0 }] },
  {},
  { metadata: { controlsKind: "signal-line" } },
);
const laterSignalLine = objectOf(
  "polyline",
  { points: [{ x: 10, y: -10 }, { x: 10, y: 10 }] },
  {},
  { metadata: { controlsKind: "signal-line" } },
);
const crossoverSource = write(earlierSignalLine, { allObjects: [earlierSignalLine, laterSignalLine] });
check("a Signal Line crossover is drawn with a gap in the earlier line", (crossoverSource.match(/\\draw/g) || []).length === 2 && has(crossoverSource, "(8.5,0)") && has(crossoverSource, "(11.5,0)"), crossoverSource);

const sourceBlock = objectOf(
  "rectangle",
  { position: { x: 0, y: 30 }, width: 60, height: 30, rotation: 0 },
  {},
  { id: "source-block", metadata: { controlsKind: "plant", inputs: 1, outputs: 1 } },
);
const targetBlock = objectOf(
  "rectangle",
  { position: { x: 120, y: 30 }, width: 30, height: 60, rotation: 0 },
  {},
  { id: "target-block", metadata: { controlsKind: "block", inputs: 1, outputs: 1 } },
);
const connectedSignalLine = objectOf(
  "polyline",
  { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
  {},
  {
    metadata: {
      controlsKind: "signal-line",
      from: { objectId: "source-block", side: "outputs", index: 0 },
      to: { objectId: "target-block", side: "inputs", index: 0 },
    },
  },
);
const connectedSignalSource = write(connectedSignalLine, {
  allObjects: [sourceBlock, targetBlock, connectedSignalLine],
});
check("a connected Signal Line writes from the output node to the input node", has(connectedSignalSource, "(64,15)") && has(connectedSignalSource, "(116,0)"), connectedSignalSource);

/* ============================================================= Circle */

console.log("\nCircle");
console.log("------");

const circle = write(objectOf("circle", { center: { x: 20, y: 20 }, radius: 15 }));

check("a circle writes its centre and computed radius", has(circle, "(20,20) circle[radius=15]"), circle);

check("a zero-radius circle writes nothing", write(objectOf("circle", { center: { x: 0, y: 0 }, radius: 0 })) === null);

const filledCircle = write(objectOf("circle", { center: { x: 0, y: 0 }, radius: 5 }, { fillMode: "solid", fill: "#00ff00" }));

check("a Solid circle writes its fill", has(filledCircle, "fill=daetumC00FF00"), filledCircle);

/* ================================================================ Arc */

console.log("\nArc");
console.log("---");

/* An arc's angles are stored in DEGREES - what the factories take and what TikZ
 * wants - so they are written as they stand. */
const arc = write(objectOf("arc", { center: { x: 0, y: 0 }, radius: 10, startAngle: 0, endAngle: 90 }));

check("an arc writes its committed radius and sweep", has(arc, "radius=10") && has(arc, "start angle=0") && has(arc, "end angle=90"), arc);
check("and starts at the point on its own circle", has(arc, "(10,0)"), arc);

/* An arc that crosses the 0/360 seam keeps its unwrapped end angle. */
const seamArc = write(objectOf("arc", { center: { x: 0, y: 0 }, radius: 10, startAngle: 350, endAngle: 370 }));

check("an arc across the 0-degree seam keeps its unwrapped angles", has(seamArc, "start angle=350") && has(seamArc, "end angle=370"), seamArc);

check("a degenerate arc writes nothing", write(objectOf("arc", { center: { x: 0, y: 0 }, radius: 10, startAngle: 40, endAngle: 40 })) === null);

/* ============================================================= Polygon */

console.log("\nPolygon");
console.log("-------");

const hexagon = write(objectOf("polygon", { center: { x: 0, y: 0 }, radius: 10, sides: 6, rotation: 0 }));

check("a regular polygon is closed through its derived vertices", has(hexagon, "-- cycle"), hexagon);
check("and the first vertex sits on the circumcircle", has(hexagon, "(10,0)"), hexagon);

const pentagon = write(objectOf("polygon", { center: { x: 0, y: 0 }, radius: 10, sides: 5, rotation: 0 }));

const vertexCount = (text) => (text.match(/\(-?[\d.]+,-?[\d.]+\)/g) || []).length;

check("changing the side count changes the vertex count", vertexCount(pentagon) === 5 && vertexCount(hexagon) === 6, `pentagon ${vertexCount(pentagon)}, hexagon ${vertexCount(hexagon)}`);

/* ==================================================== Freeform Polygon */

console.log("\nFreeform Polygon");
console.log("----------------");

const freeform = write(
  objectOf("freeform-polygon", {
    points: [
      { x: 0, y: 0 },
      { x: 30, y: 4 },
      { x: 22, y: 25 },
      { x: 4, y: 18 },
    ],
  })
);

check("a freeform polygon uses every committed vertex in order", has(freeform, "(0,0)") && has(freeform, "(30,4)") && has(freeform, "(22,25)") && has(freeform, "(4,18)"), freeform);
check("and closes back to the first", has(freeform, "-- cycle"), freeform);

const inOrder = ["(0,0)", "(30,4)", "(22,25)", "(4,18)"]
  .map((token) => freeform.indexOf(token))
  .every((index, at, all) => index >= 0 && (at === 0 || index > all[at - 1]));

check("the vertices keep the order they were drawn in", inOrder, freeform);

check("a freeform polygon with two vertices writes nothing", write(objectOf("freeform-polygon", { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] })) === null);

/* ==================================================== Coordinate System */

console.log("\nCoordinate System");
console.log("-----------------");

const coordinateSystem = write(
  objectOf(
    "coordinate-system-2d",
    {
      origin: { x: 50, y: 50 },
      xPositiveLength: 20,
      xNegativeLength: 20,
      yPositiveLength: 20,
      yNegativeLength: 20,
      xLabel: "x",
      yLabel: "y",
      originLabel: "O",
    },
    { stroke: "#000000", lineWidth: 0.75 }
  )
);

check("a coordinate system writes both axes", (coordinateSystem.match(/--/g) || []).length === 2, coordinateSystem);
check("from its committed origin into one quadrant", has(coordinateSystem, "(50,50) -- (70,50)") && has(coordinateSystem, "(50,50) -- (50,70)"), coordinateSystem);
check(
  "and the axes are exactly perpendicular",
  has(coordinateSystem, "(50,50) -- (70,50)") && has(coordinateSystem, "(50,50) -- (50,70)"),
  "an X arm of constant y and a Y arm of constant x are perpendicular by construction"
);
check("with the axis labels written as nodes", has(coordinateSystem, "{x}") && has(coordinateSystem, "{y}") && has(coordinateSystem, "{O}"), coordinateSystem);

/*
 * A system placed by a drag stores the angle its X arm points in. The code has
 * to describe the same turned cross the canvas draws - and the Y arm has to
 * stay square to the X arm, because both are turned by the same angle. A
 * rotation of 90 degrees is the clearest check: the X arm becomes vertical and
 * the Y arm becomes horizontal, exactly swapping places with the unrotated
 * system's arms.
 */
const turned = write(
  objectOf("coordinate-system-2d", {
    origin: { x: 0, y: 0 },
    rotation: Math.PI / 2,
    xPositiveLength: 20,
    xNegativeLength: 20,
    yPositiveLength: 20,
    yNegativeLength: 20,
    xLabel: "x",
    yLabel: "y",
    originLabel: "O",
  })
);

check(
  "a rotated coordinate system turns its X arm into the Y direction",
  has(turned, "(0,0) -- (0,20)"),
  turned
);

check(
  "and its Y arm into the X direction, staying square to it",
  has(turned, "(0,0) -- (-20,0)"),
  turned
);

const noLabels = write(
  objectOf("coordinate-system-2d", {
    origin: { x: 0, y: 0 },
    xPositiveLength: 20,
    xNegativeLength: 20,
    yPositiveLength: 20,
    yNegativeLength: 20,
    showLabels: false,
  })
);

check("hiding the labels omits them from the source", !has(noLabels, "\\node"), noLabels);

const xOnly = write(
  objectOf("coordinate-system-2d", {
    origin: { x: 0, y: 0 },
    xPositiveLength: 20,
    xNegativeLength: 20,
    yPositiveLength: 20,
    yNegativeLength: 20,
    showYAxis: false,
  })
);

check("hiding the Y axis leaves only the X axis", (xOnly.match(/--/g) || []).length === 1, xOnly);

/* ============================================ unsupported / half-built */

console.log("\nWhat must NOT be written");
console.log("------------------------");

check("an unknown type writes nothing", write(objectOf("not-a-shape", {})) === null);
check("a missing object writes nothing", write(null) === null);
check("a line with no geometry writes a path at the origin rather than throwing", typeof write(objectOf("line", {})) === "string");

/*
 * Each type is given geometry appropriate to it, because a type with no valid
 * geometry is SUPPOSED to write nothing - that is checked above. This asserts
 * that every type the Features spec names is known to the writer; what each
 * one's source contains is checked in its own section.
 */
const wellFormed = {
  point: { position: { x: 1, y: 1 } },
  line: { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
  triangle: { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }] },
  rectangle: { position: { x: 0, y: 0 }, width: 1, height: 1, rotation: 0 },
  circle: { center: { x: 0, y: 0 }, radius: 1 },
  arc: { center: { x: 0, y: 0 }, radius: 1, startAngle: 0, endAngle: 90 },
  polygon: { center: { x: 0, y: 0 }, radius: 1, sides: 3, rotation: 0 },
  "freeform-polygon": { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }] },
  "coordinate-system-2d": {
    origin: { x: 0, y: 0 },
    xPositiveLength: 10,
    xNegativeLength: 10,
    yPositiveLength: 10,
    yNegativeLength: 10,
  },
};

check(
  "the writer knows every Geometry type the Features spec names",
  Object.keys(wellFormed).every(
    (type) => typeof write(objectOf(type, wellFormed[type])) === "string",
  ),
);

console.log(`\n${pass} passed, ${fail} failed`);

if (fail > 0) {
  process.exitCode = 1;
}
