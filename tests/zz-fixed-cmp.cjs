const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");
const { window, document, error } = bootApp();
if (error) throw error;

whenReady()
  .then(() => {
    const state = require(locate("editor-state.js")).drawingState;
    const ds = require(locate("drawing-state.js")).default;
    const frames = require(locate("body-frames.js")).default;
    const { supportSymbol } = require(locate("support-symbol.js"));
    const writer = require(locate("statics.js")).staticsSourceWriter;

    const cases = [
      {
        name: "level",
        start: { x: 0, y: 0 },
        end: { x: 140, y: 0 },
        depth: 12,
        at: 1,
      },
      {
        name: "tilted",
        start: { x: 0, y: 0 },
        end: { x: 100, y: 100 },
        depth: 16,
        at: 0,
      },
      {
        name: "right-to-left",
        start: { x: 200, y: 40 },
        end: { x: 60, y: 40 },
        depth: 20,
        at: 1,
      },
    ];

    for (const c of cases) {
      state.objects = [];
      state.camera = { zoom: 1, panX: 0, panY: 0 };
      const beam = ds.geometryFactories.beam(c.start, c.end, {
        geometry: { depth: c.depth },
      });
      beam.geometry.depth = c.depth;
      beam.id = "b";
      state.objects.push(beam);
      const frame = frames.frameOf(beam);
      const attachPt = c.at === 0 ? frame.start : frame.end;
      const support = ds.geometryFactories["fixed-support"](attachPt);
      support.id = "s";
      support.parentId = "b";
      support.geometry.attachment = frames.attachmentFor(frame, attachPt);
      state.objects.push(support);

      const sf = frames.supportFrameFor(support, state.objects);
      const sym = supportSymbol("fixed-support", support.geometry.supportSize);
      const worldAt = (u, v) => ({
        x: sf.contact.x + sf.out.x * u + sf.across.x * v,
        y: sf.contact.y + sf.out.y * u + sf.across.y * v,
      });
      // Wall endpoints (lines[0] is the wall from u=0).
      const wall = sym.lines[0];
      const wallA = worldAt(wall.from.u, wall.from.v);
      const wallB = worldAt(wall.to.u, wall.to.v);
      // Hatch tip of first hatch line (lines[1]).
      const hatch = sym.lines[1];
      const hatchTip = worldAt(hatch.to.u, hatch.to.v);

      const src = writer(support, {
        state,
        allObjects: state.objects,
        transform: null,
      });
      // Pull the first 3 coordinate pairs from source (wall + hatch).
      const pts = [...String(src).matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g)].map(
        (m) => [+m[1], +m[2]],
      );

      console.log(
        c.name,
        JSON.stringify({
          canvas: { out: sf.out, contact: sf.contact, wallA, wallB, hatchTip },
          sourceFirstPts: pts.slice(0, 4),
        }),
      );
    }
    process.exit(0);
  })
  .catch((e) => {
    console.log("ERR", e.stack);
    process.exit(1);
  });
