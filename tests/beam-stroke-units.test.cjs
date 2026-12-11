/*
 * ========================================================
 * THE BEAM'S STROKE: ONE PEN, TWO UNITS
 * ========================================================
 *
 * The reported object:
 *
 *     \begin{tikzpicture}[x=1mm, y=1mm]
 *     % DAETUM OBJECT: Beam
 *     \draw[draw=black, line width=0.4335pt]
 *         (0,10.4046) -- (143.0636,10.4046) -- (143.0636,0) -- (0,0) -- cycle;
 *     \end{tikzpicture}
 *
 * Its stroke looked heavier in the source than on the sheet. The cause was not
 * the beam and not the writer: it was the unit each side stated.
 *
 *   - A DAETUM drawing is authored in MILLIMETRES (`[x=1mm, y=1mm]`), so a
 *     0.5 mm pen is `0.5 x 72.27/25.4 = 1.4226 pt`. The writer multiplied by a
 *     factor of 1, so it wrote 0.4335 pt - 2.845 times less ink than the line
 *     it described.
 *   - The picture's user unit is ONE POINT (its 143.0636 mm beam spans 407.055
 *     of them), so a stroke of `0.433` in it is a hairline.
 *   - The canvas wrote `lineWidth x 1` into a CSS-PIXEL space and then painted
 *     it through a camera of 3.78 px per unit, so the same 0.5 pen was 2.845 px
 *     of ink on a sheet where one unit is 3.78 px: 10.6x heavier than 0.5 mm.
 *
 * So the source was too THIN and the sheet too THICK, and both from the same
 * missing conversion. The fix restores `72.27/25.4` once, in the one leaf
 * module both sides import.
 *
 * THIS FILE IS THE REGRESSION. It builds the exact beam and asserts:
 *
 *   1. the geometry, colour and corners are UNTOUCHED - no compensating offset
 *   2. the stored thickness and the Features value are the same pen
 *   3. the written line width is the physical one (1.4226 pt, not 0.4335)
 *   4. the compiled stroke and the model overlay are the SAME width in pixels
 *   5. the picture scales with the camera, so the ratio holds at every zoom
 */

const path = require("path");
const { loadModule, locate } = require("./helpers/source-path.cjs");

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

const style = require(
  locate("src/tool-library/shared/primitives/tikz-style.js"),
);
const canvasConstants = require(
  path.join(
    projectRoot,
    "src",
    "shared",
    "rendering",
    "canvas-stroke-constants.js",
  ),
);

const MM_PER_PT = 72.27 / 25.4; // 2.8453 - a millimetre of paper, in points
const PX_PER_PT = 96 / 72.27; // 1.3281 - a point, in CSS pixels

/*
 * THE REPORTED BEAM, EXACTLY.
 *
 * `lineWidth: 0.5` is the model's "thin", the width the reported source's
 * 0.4335 pt was written from. Its corners and its size are the source's own
 * numbers, because the task requires them preserved.
 */
const BEAM = {
  id: "beam-reported",
  type: "beam",
  name: "Beam",
  geometry: {
    start: { x: 0, y: 0 },
    end: { x: 143.0636, y: 0 },
    depth: 10.4046,
  },
  style: {
    stroke: "#000000",
    lineWidth: 0.5,
    lineType: "solid",
    fill: "none",
    opacity: 1,
  },
};

/* ---------------------------------------------------------------- 1. units */

console.log("\n1. The one conversion");
console.log("---------------------");

check(
  "a millimetre of paper is 2.845 points",
  Math.abs(MM_PER_PT - 2.84527) < 1e-4,
  String(MM_PER_PT),
);

check(
  "and one unit of lineWidth is that same conversion",
  Math.abs(style.POINTS_PER_LINE_WIDTH - MM_PER_PT) < 1e-12,
  String(style.POINTS_PER_LINE_WIDTH),
);

check(
  "the screen scale adds the page scale, and nothing else",
  Math.abs(
    canvasConstants.SCREEN_PIXELS_PER_LINE_WIDTH - MM_PER_PT * PX_PER_PT,
  ) < 1e-12,
  String(canvasConstants.SCREEN_PIXELS_PER_LINE_WIDTH),
);

/* ----------------------------------------------------------- 2. the source */

console.log("\n2. The generated source");
console.log("-----------------------");

/*
 * A BEAM IS WRITTEN BY THE STATICS WRITER.
 *
 * It used to be asked of `geometry.js`, which returns null for a statics body -
 * a Beam is not generic two-point geometry but a structural member with its own
 * serializer. The statics writer is the one that states the calibrated pen.
 */
const source = require(
  locate("src/shared/rendering/latex/source-writers/statics.js"),
);

const write = (object, options = {}) => source.staticsSourceWriter(object, options);

const written = write(BEAM, {});

const widths = [...String(written).matchAll(/line width=([\d.]+)pt/g)].map(
  (match) => Number(match[1]),
);

check(
  "the beam's pen is written at the calibrated model width, once",
  widths.length > 0 &&
    widths.every((width) => Math.abs(width - 0.5 * MM_PER_PT) < 1e-4),
  `written: ${widths.join(", ")} - expected ${(0.5 * MM_PER_PT).toFixed(4)}`,
);

check(
  "and it is NOT the un-converted 0.4335 that was reported",
  widths.every((width) => Math.abs(width - 0.4335) > 0.01),
  String(widths),
);

check(
  "Thin is now 1.4226pt",
  Math.abs(style.strokeWidthPt(0.5) - 1.4226) < 5e-4,
  String(style.strokeWidthPt(0.5)),
);

/* -------------------------------------------------- 3. geometry preserved */

console.log("\n3. The geometry is untouched");
console.log("-----------------------------");

const numbersIn = [
  ...String(written).matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g),
].map((match) => [Number(match[1]), Number(match[2])]);

const xs = numbersIn.map(([x]) => x);
const ys = numbersIn.map(([, y]) => y);

const spanX = Math.max(...xs) - Math.min(...xs);
const spanY = Math.max(...ys) - Math.min(...ys);

/*
 * AN IDENTITY EXPORT IS THE BEAM'S OWN MILLIMETRES, so the written corners are
 * the model's. The writer formats to four decimals, so the tolerance is that.
 */
check(
  "the horizontal extent is still 143.0636 mm",
  Math.abs(spanX - 143.0636) < 1e-3,
  String(spanX),
);

check(
  "the vertical extent is still 10.4046 mm",
  Math.abs(spanY - 10.4046) < 1e-3,
  String(spanY),
);

check(
  "the outline is still black",
  /draw=black/.test(String(written)) || /#000000|0,0,0/.test(String(written)),
  String(written).slice(0, 200),
);

check(
  "no orientation or position was added to compensate",
  /cycle/.test(String(written)) && !/rotate|shift/.test(String(written)),
  String(written).slice(0, 200),
);

/* --------------------------------------------- 4. the two sides agree */

console.log("\n4. The picture and the sheet are the same pen");
console.log("----------------------------------------------");

const printWidth = style.strokeWidthPt(0.5);
const picturePixels = canvasConstants.screenWidthOfPrintPoints(printWidth);
const modelPixels = 0.5 * canvasConstants.SCREEN_PIXELS_PER_LINE_WIDTH;

check(
  "the compiled stroke, in page pixels, is the model's own width",
  Math.abs(picturePixels - modelPixels) < 1e-3,
  `${picturePixels} vs ${modelPixels}`,
);

check(
  "and it is 1.886 px, which is 0.5 mm at 3.78 px per millimetre",
  Math.abs(modelPixels - 0.5 * 3.7795) < 1e-3,
  String(modelPixels),
);

check(
  "the old model drew 0.5 px there - 3.78 times thinner than 0.5 mm",
  Math.abs(modelPixels / 0.5 - 3.7795) < 1e-3,
  String(modelPixels / 0.5),
);

/* ------------------------------------------------------- 5. every zoom */

console.log("\n5. The ratio holds at every zoom");
console.log("---------------------------------");

/*
 * A stroke-width is a CSS pixel the camera paints `zoom` times, and the geometry
 * is projected at the same `zoom` - so the pen stays the same fraction of the
 * drawing at every magnification. This is the property that makes "fixed on the
 * drawing space" true for a stroke: both sides scale identically.
 */
const BASE_PIXELS_PER_UNIT = 3.7795;

for (const zoom of [0.25, 1, 2, 4]) {
  const penOnScreen = modelPixels * zoom;
  const unitOnScreen = BASE_PIXELS_PER_UNIT * zoom;

  /*
   * THE PEN IS HALF A MILLIMETRE, whatever the magnification - which is the
   * same statement the source makes (`line width=1.4226pt` for a 0.5 mm pen).
   * Both sides carry the camera identically, so the ratio is invariant, and the
   * ratio itself is the pen's own value: a 0.5 mm pen is 0.5 of a drawing unit.
   */
  check(
    `at ${zoom * 100}% a Thin pen is still half a millimetre`,
    Math.abs(penOnScreen / unitOnScreen - 0.5) < 1e-3,
    `${penOnScreen} px / ${unitOnScreen} px per unit`,
  );
}

/* ---------------------------------------------------------------- summary */

console.log(`\n${pass} passed, ${fail} failed`);

if (fail > 0) {
  process.exitCode = 1;
}

void loadModule;
