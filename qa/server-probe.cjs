/* What does the server's compiled SVG say about its coordinate unit? */
const fs = require("fs");
const path = require("path");

const candidates = ["server/tikz.js", "server/render.js", "server/index.js"];
for (const rel of candidates) {
  const full = path.join(__dirname, "..", rel);
  if (fs.existsSync(full)) {
    const text = fs.readFileSync(full, "utf8");
    const hits = text
      .split("\n")
      .map((line, i) => [i + 1, line])
      .filter(([, line]) =>
        /pt\b|72\.27|25\.4|viewBox|width=|standalone|x=|y=/i.test(line),
      );
    console.log(`--- ${rel} (${hits.length} hits) ---`);
    hits
      .slice(0, 60)
      .forEach(([n, line]) => console.log(`${n}: ${line.trim()}`));
  }
}
