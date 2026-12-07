/* Does a support's selection box actually COVER its drawn symbol? */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const st = require(locate("selection-transform.js"));
  const { supportSymbol, supportReach } = require(locate("support-symbol.js"));

  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const beam = ds.geometryFactories.beam({ x: 0, y: 0 }, { x: 200, y: 0 });
  beam.id = "b1";
  state.objects.push(beam);
  const frame = frames.frameOf(beam);

  for (const type of [
    "pin-support",
    "roller-support",
    "fixed-support",
    "smooth-support",
  ]) {
    const pin = ds.geometryFactories[type]({ x: 50, y: 0 });
    pin.id = type;
    pin.parentId = "b1";
    pin.geometry.attachment = frames.attachmentFor(frame, { x: 50, y: 0 });
    pin.geometry.position = frames.supportPlacement(
      beam,
      { x: 50, y: 0 },
      false,
      {
        fixed: type === "fixed-support",
      },
    ).render;
    state.objects.push(pin);

    const box = st.selectionBounds([pin], [pin.id], state);
    const f = frames.supportFrameFor(pin, state.objects);
    const sym = supportSymbol(type, pin.geometry.supportSize);

    const pts = [];
    sym.lines.forEach((l) => {
      pts.push([l.from, l.to]);
    });
    sym.polygons.forEach((p) => pts.push(...p.points.map((q) => [q, q])));
    sym.circles.forEach((c) => {
      pts.push([
        { u: c.centre.u - c.radius, v: c.centre.v },
        { u: c.centre.u + c.radius, v: c.centre.v },
      ]);
      pts.push([
        { u: c.centre.u, v: c.centre.v - c.radius },
        { u: c.centre.u, v: c.centre.v + c.radius },
      ]);
    });

    const world = pts.flat().map((p) => ({
      x: f.contact.x + f.out.x * p.u + f.across.x * p.v,
      y: f.contact.y + f.out.y * p.u + f.across.y * p.v,
    }));

    const ink = {
      minX: Math.min(...world.map((p) => p.x)),
      maxX: Math.max(...world.map((p) => p.x)),
      minY: Math.min(...world.map((p) => p.y)),
      maxY: Math.max(...world.map((p) => p.y)),
    };

    const covers =
      box.minX <= ink.minX + 1e-6 &&
      box.maxX >= ink.maxX - 1e-6 &&
      box.minY <= ink.minY + 1e-6 &&
      box.maxY >= ink.maxY - 1e-6;

    console.log(type, covers ? "COVERS" : "DOES NOT COVER");
    console.log("  box:", box);
    console.log(
      "  ink:",
      ink,
      " reach:",
      supportReach(type, pin.geometry.supportSize),
    );

    state.objects.pop();
  }

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
