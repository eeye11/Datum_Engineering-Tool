/*
 * Do the overlay and the compiled picture agree about text size and stroke
 * weight — at 100% AND at 200%?
 */
const { bootApp, whenReady } = require("./tests/helpers/boot-app.cjs");
const { locate } = require("./tests/helpers/source-path.cjs");

const { window, document, error } = bootApp();
if (error) throw error;

(async () => {
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const model = require(locate("drawing-state.js")).default;
  const renderer = require(locate("renderer.js")).default;

  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const previous = model.snapshotDrawing(state);

  /* A line, and a note with text - one of each layer's content. */
  model.addObject(
    state,
    model.geometryFactories.line({ x: -20, y: 0 }, { x: 20, y: 0 }),
  );

  const note = model.geometryFactories.annotate({
    kind: "note",
    text: "Hello",
    position: { x: 0, y: 20 },
    style: { fontSize: 16, stroke: "#000000" },
  });

  model.addObject(state, note);
  model.commitDrawingChange(state, previous);

  const host = document.createElement("div");
  document.body.append(host);
  Object.defineProperties(host, {
    clientWidth: { value: 900 },
    clientHeight: { value: 600 },
  });
  host.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 900,
    height: 600,
  });

  const measure = (zoom) => {
    state.camera.zoom = zoom;
    renderer.renderDrawing(state, host);

    const layers = [...host.querySelectorAll("svg")];

    const rows = [];

    for (const svg of layers) {
      const cls = String(svg.getAttribute("class") || "");
      if (/ruler/.test(cls)) continue;

      /* How much this layer scales its own contents onto the screen. */
      const viewBox = (svg.getAttribute("viewBox") || "")
        .split(/[\s,]+/)
        .map(Number);
      const width = Number(svg.getAttribute("width")) || 0;
      const layerScale = viewBox[2] > 0 ? width / viewBox[2] : 1;

      const text = [...svg.querySelectorAll("text")][0];
      const strokeEl = [...svg.querySelectorAll("[stroke-width]")][0];

      let textScale = 1;
      const match = /scale\(([-\d.e]+)\)/.exec(
        String(text?.getAttribute("transform") || ""),
      );
      if (match) textScale = Number(match[1]);

      rows.push({
        layer: cls,
        layerScale: Math.round(layerScale * 1000) / 1000,
        text: text
          ? {
              size: Number(text.getAttribute("font-size")),
              transform: textScale,
              onScreen:
                Math.round(
                  Number(text.getAttribute("font-size")) *
                    textScale *
                    layerScale *
                    100,
                ) / 100,
            }
          : null,
        stroke: strokeEl
          ? {
              stated: Number(strokeEl.getAttribute("stroke-width")),
              onScreen:
                Math.round(
                  Number(strokeEl.getAttribute("stroke-width")) *
                    layerScale *
                    100,
                ) / 100,
            }
          : null,
      });
    }

    return { zoom, rows };
  };

  console.log(JSON.stringify([measure(1), measure(2)], null, 1));

  host.remove();
  window.close();
})();
