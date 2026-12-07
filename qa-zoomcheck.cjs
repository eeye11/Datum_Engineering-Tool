/*
 * At zoom Z, what size is the NOTE drawn at, and what does the box state?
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
  const clicks = require(locate("canvas-click.js"));

  state.objects = [];
  state.selection.selectedObjectIds = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  const canvas = document.querySelector(".drawing-canvas");
  Object.defineProperties(canvas, {
    clientWidth: { value: 900, configurable: true },
    clientHeight: { value: 600, configurable: true },
  });
  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 900,
    height: 600,
    right: 900,
    bottom: 600,
  });

  const previous = model.snapshotDrawing(state);
  const note = model.addObject(
    state,
    model.geometryFactories.annotate({
      kind: "note",
      text: "Zoom me",
      position: { x: 30, y: -15 },
      style: { fontSize: 16, stroke: "#000000" },
    }),
  );
  model.commitDrawingChange(state, previous);
  model.setActiveTool(state, "note");

  for (const zoom of [1, 2]) {
    state.camera.zoom = zoom;

    clicks.openNoteEditorFor(note);
    const box = document.querySelector(".drawing-note-entry");

    renderer.renderDrawing(state, canvas);

    const drawn = [...canvas.querySelectorAll("text")].find((el) =>
      (el.textContent || "").includes("Zoom me"),
    );

    console.log(
      JSON.stringify({
        zoom,
        noteStoredSize: note.style.fontSize,
        drawnFontAttr: drawn ? drawn.getAttribute("font-size") : null,
        drawnTransform: drawn ? drawn.getAttribute("transform") : null,
        boxFontVar: box.style.getPropertyValue("--note-font-size"),
        boxWidthVar: box.style.getPropertyValue("--note-width"),
        boxLeft: box.style.left,
        boxTop: box.style.top,
        drawnX: drawn ? drawn.getAttribute("x") : null,
        drawnY: drawn ? drawn.getAttribute("y") : null,
      }),
    );

    box
      .querySelector("textarea")
      .dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
  }

  window.close();
})();
