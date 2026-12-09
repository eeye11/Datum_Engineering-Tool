/* Validates that every tool referenced in guide-content.js exists in the
 * tool registry, and prints a per-section summary of referenced tools. */
import fs from "fs";
import registry from "../src/tool-library/registry/tool-registry.json" with { type: "json" };

const ids = new Set();
(function walk(node) {
  (node.tools || []).forEach((t) => {
    if (t.kind === "tool" && t.id) ids.add(t.id);
  });
  if (node.kind === "tool" && node.id) ids.add(node.id);
  if (node.id && node.kind === "tool") ids.add(node.id);
  (node.categories || []).forEach(walk);
  (node.groups || []).forEach(walk);
  (node.subgroups || []).forEach(walk);
})(registry);

const groups = new Set();
(function walkG(node) {
  (node.groups || []).forEach((g) => groups.add(g.id));
  (node.subgroups || []).forEach((g) => groups.add(g.id));
  if (node.kind === "group" && node.id) groups.add(node.id);
  if (node.kind === "subgroup" && node.id) groups.add(node.id);
  (node.categories || []).forEach(walkG);
  (node.groups || []).forEach(walkG);
  (node.subgroups || []).forEach(walkG);
})(registry);

const src = fs.readFileSync(
  new URL("../src/shared/guide/guide-content.js", import.meta.url),
  "utf8",
);
const toolRefs = [...src.matchAll(/tool:\s*"([^"]+)"/g)].map((m) => m[1]);
const groupRefs = [...src.matchAll(/group:\s*"([^"]+)"/g)].map((m) => m[1]);

const missingTools = [...new Set(toolRefs)].filter((t) => !ids.has(t));
const missingGroups = [...new Set(groupRefs)].filter((g) => !groups.has(g));

console.log("Distinct tools referenced:", new Set(toolRefs).size);
console.log(
  "Missing tool ids:",
  missingTools.length ? missingTools.join(", ") : "none",
);
console.log(
  "Missing group ids:",
  missingGroups.length ? missingGroups.join(", ") : "none",
);
console.log("Total tool refs:", toolRefs.length);
