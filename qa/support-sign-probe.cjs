/* Compare CANVAS frame vs SOURCE frame for a support on a TILTED body. */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const { supportSymbol } = require(locate("support-symbol.js"));

  state.objects = [];
  const beam = ds.geometryFactories.beam({ x: 0, y: 60 }, { x: 200, y: 160 });
  beam.id = "b1";
  state.objects.push(beam);
  const frame = frames.frameOf(beam);
  const station = { x: 100, y: 110 };

  for (const type of ["pin-support", "roller-support", "smooth-support"]) {
    const support = ds.geometryFactories[type](station);
    support.id = type;
    support.parentId = "b1";
    support.geometry.attachment = frames.attachmentFor(frame, station);
    const placement = frames.supportPlacement(beam, station, false);
    support.geometry.position = placement.render;
    state.objects.push(support);

    const f = frames.supportFrameFor(support, state.objects);
    const sym = supportSymbol(type, support.geometry.supportSize);
    const at = (framePt, u, v) => ({
      x: framePt.contact.x + framePt.out.x * u + framePt.across.x * v,
      y: framePt.contact.y + framePt.out.y * u + framePt.across.y * v,
    });

    const canvas = sym.polygons[0]?.points.map((p) => at(f, p.u, p.v));

    // Source (statics.js): anchor = stored position (render), across = (-out.y, out.x)
    const src = {
      contact: support.geometry.position,
      out: f.out,
      across: { x: -f.out.y, y: f.out.x },
    };
    const source = sym.polygons[0]?.points.map((p) => at(src, p.u, p.v));

    console.log(
      type,
      "\n  beam face mid:", JSON.stringify(f.contact),
      "\n  canvas apex :", JSON.stringify(canvas?.[0]),
      "\n  source apex :", JSON.stringify(source?.[0]),
      "\n  delta apex  :", JSON.stringify({
        x: +(source[0].x - canvas[0].x).toFixed(3),
        y: +(source[0].y - canvas[0].y).toFixed(3),
      }),
      "\n  base canvas:", JSON.stringify(canvas?.slice(1)),
      "\n  base source:", JSON.stringify(source?.slice(1)),
    );
    state.objects.pop();
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
