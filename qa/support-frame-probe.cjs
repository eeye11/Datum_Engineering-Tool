/* Probe: where does a support's DRAWN symbol land relative to its body? */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const { supportSymbol } = require(locate("support-symbol.js"));

  const beam = ds.geometryFactories.beam({ x: 0, y: 60 }, { x: 240, y: 60 });
  const frame = frames.frameOf(beam);

  console.log("beam frame", {
    start: frame.start,
    end: frame.end,
    normal: frame.normal,
    halfDepth: frame.halfDepth,
  });

  for (const station of [0, 50, 120, 240]) {
    for (const type of [
      "pin-support",
      "roller-support",
      "fixed-support",
      "smooth-support",
    ]) {
      const support = ds.geometryFactories[type]({ x: station, y: 60 });
      support.parentId = beam.id;
      support.geometry.attachment = frames.attachmentFor(frame, {
        x: station,
        y: 60,
      });

      const placement = frames.supportPlacement(
        beam,
        { x: station, y: 60 },
        false,
        {
          fixed: type === "fixed-support",
        },
      );

      support.geometry.position = placement.render;
      if (type === "fixed-support")
        support.geometry.orientation = placement.orientation;

      const sf = frames.supportFrameFor(support, [beam, support]);
      const sym = supportSymbol(type, support.geometry.supportSize);

      // World corners of the triangle (apex at u=0, base at u=size)
      const at = (u, v) => ({
        x: sf.contact.x + sf.out.x * u + sf.across.x * v,
        y: sf.contact.y + sf.out.y * u + sf.across.y * v,
      });

      const apex = at(0, 0);
      const poly = sym.polygons[0];
      const pts = poly ? poly.points.map((p) => at(p.u, p.v)) : [];

      console.log(
        JSON.stringify({
          station,
          type,
          faceY: 60 - frame.halfDepth,
          render: placement.render,
          contact: sf.contact,
          out: sf.out,
          apex,
          triangle: pts,
        }),
      );
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
