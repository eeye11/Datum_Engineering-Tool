/*
 * ========================================================
 * A MOMENT IS A CURVED ARC ABOUT ITS POINT - AND NOTHING ELSE
 * ========================================================
 *
 * The moment is the simplest symbol in Statics: a curved arc around the point
 * the student clicked, with an arrowhead at its end. Three presentation
 * decisions belong to it, and this file pins all three:
 *
 *   1. ONE SIZE, DECLARED ONCE. The arc's radius lives in `symbol-sizes.js`,
 *      and the canvas, the generated source and the fit bounds all read it -
 *      so a moment cannot be one size on screen and another in its source. A
 *      moment carrying its own `arcRadius` keeps exactly that size.
 *
 *   2. A READABLE DEFAULT. The default was a tight 7 until the symbol was
 *      redrawn as a plain curved arrow; it is now 16, large enough that the
 *      curve, its opening and its head read as one rotational symbol.
 *
 *   3. NO EXTRA INK. There used to be a small filled dot at the arc's centre
 *      and a derived `M = ...` box beside it. Neither is drawn now: the arc
 *      encircles the point it turns about, and the moment's value is stated in
 *      the Features tab rather than printed on the sheet.
 */

const fs = require("fs");

const { locate, rendererSource } = require("./helpers/source-path.cjs");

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

const rotational = fs.readFileSync(locate("rotational-arrow.js"), "utf8");
const renderer = rendererSource();
const attachment = fs.readFileSync(locate("statics-attachment.js"), "utf8");

const symbolSizes = fs.readFileSync(locate("symbol-sizes.js"), "utf8");

console.log("\n  the default size is ONE number, shared with the writer\n");

/*
 * THE DEFAULT IS 16, AND IT LIVES IN `symbol-sizes.js`.
 *
 * The arc radius is not a drawing-only constant: the Statics source writer,
 * the model's bounds and the canvas renderer all draw the same arc, so the
 * default is declared once and the arrow module reads it.
 */
check(
  "the default radius is 16, declared once for writer and canvas",
  /MOMENT_DEFAULT_RADIUS\s*=\s*16\b/.test(symbolSizes) &&
    /MOMENT_DEFAULT_RADIUS/.test(rotational),
  "the arrow module and the source writer must read the same default",
);

check(
  "the arrow's bounds still contain the default",
  /MIN_ARC_RADIUS_PX\s*=\s*\d+\b/.test(rotational) &&
    /MAX_ARC_RADIUS_PX\s*=\s*\d+\b/.test(rotational) &&
    Number(symbolSizes.match(/MOMENT_DEFAULT_RADIUS\s*=\s*(\d+)/)?.[1]) >=
      Number(rotational.match(/MIN_ARC_RADIUS_PX\s*=\s*(\d+)/)?.[1]) &&
    Number(symbolSizes.match(/MOMENT_DEFAULT_RADIUS\s*=\s*(\d+)/)?.[1]) <=
      Number(rotational.match(/MAX_ARC_RADIUS_PX\s*=\s*(\d+)/)?.[1]),
  "the default must sit inside the range a stored radius is clamped to",
);

check(
  "a user-set radius is still honoured, not overwritten by the default",
  /clampArcRadius[\s\S]{0,400}?Number\.isFinite\(radius\)/.test(rotational),
);

console.log("\n  the head follows the arc it terminates\n");

check(
  "the head is sized from the arc's radius",
  /headSize[\s\S]{0,200}arc\.radius/.test(renderer),
  "a fixed pixel head does not grow with the symbol",
);

/*
 * The head must never be wider than the arc's own opening. The gap is a
 * quarter of the circle (GAP_RADIANS above), so a head of at most a third of
 * the radius lands well inside it - the ceiling below is what guarantees that.
 */
check(
  "and it stays inside the arc's opening",
  /Math\.min\(\s*\d+\s*,\s*arc\.radius\s*\*/.test(renderer),
);

check(
  "the head's own size is clamped to a readable range",
  /Math\.max\(\s*\d+\s*,\s*Math\.min\(\s*\d+\s*,\s*Number\(headSizePx\)/.test(
    rotational,
  ),
);

console.log("\n  nothing but the arc and its head is drawn\n");

const momentPainter = renderer.slice(
  renderer.indexOf("export function drawMoment"),
  renderer.indexOf("export function drawUniformLoad"),
);

check(
  "the moment painter draws no centre dot",
  !/centreDotRadius/.test(momentPainter) &&
    !/createSvgElement\("circle"/.test(momentPainter),
  "the dot was removed when the symbol became a plain curved arc",
);

check(
  "and no derived value text",
  !/appendDerivedMagnitude/.test(momentPainter),
  "a moment's value belongs in the Features tab, not on the sheet",
);

console.log("\n  nothing else about a moment changed\n");

check(
  "the attachment writer is untouched by the size change",
  /arcRadius/.test(attachment) === false ||
    /arcRadius[\s\S]{0,200}position/.test(attachment),
);

console.log(`\n  ${pass} passed, ${fail} failed\n`);

if (fail) {
  process.exitCode = 1;
}
