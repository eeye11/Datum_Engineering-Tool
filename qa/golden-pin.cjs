/* What does the golden canvas paint for a pin support, and where is the beam? */
const fs = require("fs");
const path = require("path");

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "golden-check.json"), "utf8"));
const key = "STATICS/support/pin-support";
const scene = golden[key];

console.log(
  JSON.stringify(
    scene.objects.map((o) => ({
      type: o.type,
      start: o.geometry.start,
      end: o.geometry.end,
      depth: o.geometry.depth,
      position: o.geometry.position,
      attachment: o.geometry.attachment,
    })),
    null,
    1,
  ),
);

const svg = scene.svg;
const overlay = svg.match(/class="drawing-overlay"[\s\S]*?<\/svg>/);
const text = overlay ? overlay[0] : svg;

console.log("--- overlay shapes ---");
text
  .replace(/></g, ">\n<")
  .split("\n")
  .filter((line) => /<(line|polygon|circle|path)\b/.test(line))
  .slice(0, 20)
  .forEach((line) => console.log(line.trim().slice(0, 200)));
