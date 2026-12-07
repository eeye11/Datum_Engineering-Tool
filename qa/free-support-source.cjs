/* The generated source of a free, unturned support must point DOWN (upright on paper). */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const ds = require(locate("drawing-state.js")).default;
  const statics = require(locate("source-writers/statics.js"));

  const make = (orientation) =>
    statics.serializeStaticsObject(
      ds.geometryFactories["pin-support"](
        { x: 50, y: 0 },
        { engineering: { discipline: "statics", staticsType: "pin-support" } },
      ),
    );

  const unturned = make(0);

  const stated = statics.serializeStaticsObject({
    id: "p2",
    type: "pin-support",
    name: "Pin",
    geometry: {
      position: { x: 50, y: 0 },
      orientation: Math.PI / 2,
      flipped: false,
      attachment: { unit: "fraction", fraction: 0 },
    },
    style: { stroke: "#000000", lineWidth: 0.75, lineType: "solid" },
  });

  console.log(
    JSON.stringify({ unturned, identicalToDown: unturned === stated }, null, 2),
  );
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
