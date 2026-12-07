/* Probe: beam source WITH the real export transform the drawing uses. */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();
  const ds = require(locate("drawing-state.js")).default;
  const statics = require(locate("source-writers/statics.js"));
  const sync = require(locate("source-synchronization.js"));

  const state = {
    objects: [],
    units: "mm",
    camera: { zoom: 1, panX: 0, panY: 0 },
  };
  const beam = ds.geometryFactories.beam({ x: 0, y: 60 }, { x: 240, y: 60 });
  beam.id = "b1";
  state.objects.push(beam);

  const transform = sync.exportTransformFor(state.objects);
  console.log("export transform factor:", transform?.factor);

  console.log(
    "no transform :",
    statics.serializeStaticsObject(beam, { state }),
  );
  console.log(
    "with transform:",
    statics.serializeStaticsObject(beam, { state, transform }),
  );

  const full = statics.generateStaticsTikz?.(state.objects, { state });
  console.log("generateStaticsTikz:", full);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
