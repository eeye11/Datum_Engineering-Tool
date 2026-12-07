/* Verify: apex on the face, base midpoint = size grip, level + tilted, all types. */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();
  const state = require(locate("editor-state.js")).drawingState;
  const ds = require(locate("drawing-state.js")).default;
  const frames = require(locate("body-frames.js")).default;
  const { supportSymbol } = require(locate("support-symbol.js"));
  const handles = require(locate("handles.js"));

  let fail = 0;
  const check = (name, ok, detail) => {
    if (!ok) fail++;
    console.log(`${ok ? "  ok  " : "  FAIL"} ${name}${ok ? "" : `\n        ${detail}`}`);
  };

  const scenes = [
    ["level", { x: 0, y: 60 }, { x: 240, y: 60 }],
    ["tilted", { x: 0, y: 60 }, { x: 200, y: 160 }],
  ];

  for (const [label, a, b] of scenes) {
    for (const parented of [true, false]) {
      state.objects = [];
      state.selection.selectedObjectIds = [];
      const beam = ds.geometryFactories.beam(a, b);
      beam.id = "b1";
      state.objects.push(beam);
      const frame = frames.frameOf(beam);
      const station = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const where = `${label}/${parented ? "attached" : "free"}`;

      for (const type of ["pin-support", "roller-support", "fixed-support", "smooth-support"]) {
        const support = ds.geometryFactories[type](station);
        support.id = type;
        if (parented) {
          support.parentId = "b1";
          support.geometry.attachment = frames.attachmentFor(frame, station);
          support.geometry.position = frames.supportPlacement(beam, station, false, {
            fixed: type === "fixed-support",
          }).render;
        }
        state.objects.push(support);

        const f = frames.supportFrameFor(support, state.objects);
        const sf = supportSymbol(type, support.geometry.supportSize);
        const at = (u, v) => ({
          x: f.contact.x + f.out.x * u + f.across.x * v,
          y: f.contact.y + f.out.y * u + f.across.y * v,
        });

        const grip = handles.editableHandlesFor(support).find((h) => h.kind === "support-size");
        check(`${where} ${type}: one size grip`, Boolean(grip), "no grip");

        const triangle = sf.polygons[0];

        if (triangle) {
          const apex = at(triangle.points[0].u, triangle.points[0].v);
          check(
            `${where} ${type}: apex sits on the member's face`,
            Math.hypot(apex.x - f.contact.x, apex.y - f.contact.y) < 1e-9,
            `apex ${JSON.stringify(apex)} vs contact ${JSON.stringify(f.contact)}`,
          );

          const p1 = at(triangle.points[1].u, triangle.points[1].v);
          const p2 = at(triangle.points[2].u, triangle.points[2].v);
          const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
          check(
            `${where} ${type}: size grip at the base midpoint`,
            grip && Math.hypot(grip.point.x - mid.x, grip.point.y - mid.y) < 1e-9,
            `grip ${JSON.stringify(grip?.point)} vs mid ${JSON.stringify(mid)}`,
          );
        }

        state.objects.pop();
      }
    }
  }

  console.log(fail ? `\n${fail} FAILED\n` : "\nall ok\n");
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
