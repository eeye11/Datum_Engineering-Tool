/* What markup does the golden canvas draw for a fixed support? */
const fs = require("fs");
const path = require("path");

const golden = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "golden-check.json"), "utf8"),
);
const key = "STATICS/support/fixed-support";
const svg = golden[key].svg;

const match = svg.match(/class="drawing-overlay"[\s\S]*?<\/svg>/);
const text = match ? match[0] : svg;

const lines = text
  .replace(/></g, ">\n<")
  .split("\n")
  .filter((line) => /<(line|polygon|circle|path)\b/.test(line));

console.log(`objects: ${golden[key].objects.length}`);
lines.slice(0, 24).forEach((line) => console.log(line.trim().slice(0, 220)));
