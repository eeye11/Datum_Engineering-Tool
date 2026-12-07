/* Probe: what TikZ options does styleOptions produce for the standard style? */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();
  const style = require(locate("tikz-style.js"));
  const staticsPrim = require(locate("source-writers/statics-primitives.js"));

  const standard = {
    stroke: "#000000",
    fill: "none",
    lineWidth: 0.5,
    lineType: "solid",
    opacity: 1,
  };
  console.log(
    "strokeOptions(0.5):",
    JSON.stringify(style.strokeOptions(standard)),
  );
  console.log(
    "strokeOptions('thin'):",
    JSON.stringify(style.strokeOptions({ ...standard, lineWidth: "thin" })),
  );
  console.log(
    "statics styleOptions:",
    JSON.stringify(staticsPrim.styleOptions(standard)),
  );
  console.log("POINTS_PER_LINE_WIDTH:", style.POINTS_PER_LINE_WIDTH);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
