const reg = require("./src/tool-library/registry/tool-registry.json");
const fs = require("fs");

// Collect registered tool ids grouped by section (top-level category)
const sectionTools = {};
const walk = (node, section) => {
  if (node.toolId) {
    (sectionTools[section] = sectionTools[section] || new Set()).add(
      node.toolId,
    );
  } else if (node.id) {
    (sectionTools[section] = sectionTools[section] || new Set()).add(node.id);
  }
  for (const key of [
    "categories",
    "groups",
    "subgroups",
    "tools",
    "children",
  ]) {
    if (Array.isArray(node[key])) node[key].forEach((c) => walk(c, section));
  }
};
let sections = [];
if (Array.isArray(reg)) sections = reg;
else if (reg.categories) sections = reg.categories;
else if (reg.sections) sections = reg.sections;
else {
  console.log("top keys:", Object.keys(reg));
  process.exit(0);
}
sections.forEach((c) => walk(c, c.id || c.name));

const allRegistered = new Set();
const collect = (node) => {
  if (node.kind === "tool" && node.id) allRegistered.add(node.id);
  for (const key of ["groups", "tools", "categories"])
    if (Array.isArray(node[key])) node[key].forEach(collect);
};
reg.categories.forEach(collect);

// scan guide content for tool: "id" and section fields
const s = fs.readFileSync("src/shared/guide/guide-content.js", "utf8");
const re = /tool:\s*"([a-z0-9-]+)"/g;
let m;
const used = [];
while ((m = re.exec(s))) used.push(m[1]);

const unknown = [...new Set(used)].filter((t) => !allRegistered.has(t));
console.log("Registered tools:", allRegistered.size);
console.log("Distinct tools referenced in guide:", new Set(used).size);
console.log("UNKNOWN tool refs:", unknown.length ? unknown : "none");

// per-section usage vs registered
const secRe = /section:\s*"([a-z0-9-]+)"[\s\S]{0,4000}?tool:\s*"([a-z0-9-]+)"/g;
