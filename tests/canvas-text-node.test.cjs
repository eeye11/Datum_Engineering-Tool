/* eslint-disable no-console */
/*
 * ========================================================
 * A TEXT NODE IS WRITTEN ON THE DRAWING SPACE
 * ========================================================
 *
 * The Text Node is a NOTE: an empty string, a stable id, and a visible box on
 * the canvas - not a popup, not a sidebar field, not a floating panel. This suite
 * drives the real application, so it checks what a student would see:
 *
 *   - the Note tool places an EMPTY node and opens a box ON the canvas;
 *   - the box is INSIDE the canvas element, so it travels with zoom and pan;
 *   - typing shows on the drawing as it is typed, Enter makes lines,
 *     Ctrl+Enter commits, Escape cancels;
 *   - Escape on a just-placed, never-written node removes it (no orphan);
 *   - the canonical model and the source agree after the commit.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();

if (error) throw error;

let state;
let model;
let canvas;

const CANVAS = { width: 900, height: 600 };

before(async () => {
  await whenReady();

  state = require(locate("editor-state.js")).drawingState;
  model = require(locate("drawing-state.js")).default;

  state.objects = [];
  state.camera = { zoom: 1, panX: 0, panY: 0 };

  canvas = document.querySelector(".drawing-canvas");

  Object.defineProperties(canvas, {
    clientWidth: { value: CANVAS.width, configurable: true },
    clientHeight: { value: CANVAS.height, configurable: true },
  });

  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: CANVAS.width,
    height: CANVAS.height,
    right: CANVAS.width,
    bottom: CANVAS.height,
  });

  canvas.setPointerCapture = () => {};
  canvas.hasPointerCapture = () => false;
  canvas.releasePointerCapture = () => {};
});

after(() => window.close());

/* The window point of a drawing coordinate, through the app's own projection. */
function at(point) {
  const p = model.engineeringToScreen(point, CANVAS, state);

  return {
    pointerId: 19,
    button: 0,
    clientX: p.x,
    clientY: p.y,
    shiftKey: false,
  };
}

function click(event) {
  canvas.dispatchEvent(
    new window.MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      clientX: event.clientX,
      clientY: event.clientY,
      button: 0,
    }),
  );
}

/*
 * THE ONE TEXT BOX.
 *
 * A note is edited in `.drawing-note-entry` - a text box that is a CHILD of the
 * canvas, placed and typeset from the note's own style. A label keeps its
 * separate no-frame presentation (`.drawing-label-entry`), which this suite does
 * not exercise. The old `.drawing-canvas-text-editor` was a second editor beside
 * them; it is gone.
 */
const editorBox = () => document.querySelector(".drawing-note-entry");

const textNodes = () =>
  state.objects.filter(
    (object) => object.type === "annotate" && object.annotateKind === "note",
  );

function lastNote() {
  const nodes = textNodes();

  return nodes[nodes.length - 1] || null;
}

test("the Note tool creates an empty node with a box on the canvas", async () => {
  model.setActiveTool(state, "note");

  model.setInteraction(state, { ...state.interaction, phase: "idle" });

  const event = at({ x: 0, y: 20 });
  const clicks = require(locate("canvas-click.js"));

  clicks.handleCanvasClick(event);
  await new Promise((resolve) => setTimeout(resolve, 10));

  const note = lastNote();

  assert.ok(note, "a note node exists");
  assert.equal(note.text, "", "it starts empty");
  assert.ok(note.id, "it has a stable id");

  const box = editorBox();

  assert.ok(box, "a text box is open");
  /*
   * THE BOX IS PINNED TO THE WINDOW, OVER THE SHEET.
   *
   * It must stay put through a redraw, and the canvas's own children do not - a
   * zoom rebuilds the sheet's layers. So the box is a page-level element, placed
   * by converting the note's canvas point into window pixels.
   */
  assert.equal(box.parentElement, document.body, "the box is pinned to the window");
  assert.equal(box.dataset.mountedOn, "body", "and says so");
  assert.equal(box.style.position || "", "", "positioned by the stylesheet");
  assert.ok(
    box.querySelector("textarea"),
    "the box holds the editable field",
  );

  /*
   * THE BOX IS THE NOTE'S OWN TYPE, at the note's own size - the editor writes
   * it from the object's style, so it cannot be a panel with its own type.
   */
  assert.equal(
    box.style.getPropertyValue("--note-font-size"),
    `${lastNote().style.fontSize}px`,
    "the box is typed at the note's own size",
  );
  assert.equal(
    box.style.getPropertyValue("--note-colour"),
    lastNote().style.stroke,
    "and in the note's own colour",
  );
  assert.equal(
    document.activeElement,
    box.querySelector("textarea"),
    "the caret is in the box",
  );

  /* The box is placed in the window's frame, at the note's own point. */
  assert.ok(parseFloat(box.style.left) > 0, box.style.left);
  assert.ok(parseFloat(box.style.top) > 0, box.style.top);
  assert.ok(
    parseFloat(box.style.left) < window.innerWidth &&
      parseFloat(box.style.top) < window.innerHeight,
    "and inside the window",
  );

  /*
   * AND WHERE THE DRAWN NOTE WILL SIT: a left-aligned note is drawn FROM its own
   * stored placement, so the box's left edge is that anchor's x and its first
   * line is centred on its y.
   *
   * THE NOTE'S OWN POSITION IS READ, not the point that was clicked: a note
   * placed by a click SNAPS to the grid or to a feature, so the click's raw
   * point is not where the note ends up.
   */
  const placed = lastNote().geometry.position;
  const anchor = model.engineeringToScreen(placed, CANVAS, state);

  const origin = canvas.getBoundingClientRect();
  const anchorX = anchor.x + origin.left;
  const anchorY = anchor.y + origin.top;

  assert.ok(
    Math.abs(parseFloat(box.style.left) - anchorX) < 1.5,
    `box left ${box.style.left} vs anchor ${anchorX}`,
  );
  /* Half a line above the anchor, plus the box's own vertical padding: the
   * field is a textarea with padding the drawing stores, and the anchor is
   * the first line's MIDDLE. Read the padding from the box, not retyped. */
  const firstLine = Number.parseFloat(box.style.getPropertyValue("--note-line-height")) / 2;
  const padY = Number.parseFloat(box.style.getPropertyValue("--entry-padding-y")) || 0;
  assert.ok(
    Math.abs(parseFloat(box.style.top) + firstLine + padY - anchorY) < 1.5,
    `box centre ${parseFloat(box.style.top)} + ${firstLine} + ${padY} vs anchor ${anchorY}`,
  );
});

test("typing shows on the drawing as it is typed", () => {
  const box = editorBox();
  const input = box.querySelector("textarea");

  input.value = "Line one";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));

  assert.equal(lastNote().text, "Line one");

  /* A new line needs no commit key press. */
  input.value = "Line one\nLine two";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));

  assert.equal(lastNote().text, "Line one\nLine two");
});

test("Shift+Enter makes a line and does not commit; Enter commits", () => {
  const input = editorBox().querySelector("textarea");

  assert.equal(input.tagName, "TEXTAREA", "the field supports more than one line");

  /*
   * SHIFT+ENTER IS A NEW LINE, AND ONLY A NEW LINE. The field itself inserts
   * it; the editor's key handling must return before it reaches the commit, so
   * the box is still open and the tool is untouched.
   */
  input.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.ok(editorBox(), "Shift+Enter did not close the box");
  assert.equal(state.activeTool, "note", "and did not change the tool");

  /* ENTER COMMITS - the one keyboard every canvas text field shares. */
  input.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(editorBox(), null, "Enter closes the box");
  assert.equal(lastNote().text, "Line one\nLine two", "with the text kept");
});

test("double-click reopens the box, and Escape restores the committed text", async () => {
  const note = lastNote();
  const clicks = require(locate("canvas-click.js"));

  clicks.openNoteEditorFor(note);

  const input = editorBox().querySelector("textarea");

  assert.equal(input.value, "Line one\nLine two", "editing shows the text");

  input.value = "changed";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));

  input.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(editorBox(), null, "Escape closed the box");
  assert.equal(lastNote().text, "Line one\nLine two", "and restored the text");
  assert.equal(textNodes().length, 1, "the node itself was not removed");
});

test("the editing box is the note's own placement and type", async () => {
  /*
   * THE BOX IS THE FINAL NOTE, NOT A PANEL NEAR IT.
   *
   * What the student types must sit exactly where the drawing will put it, in
   * the same type - so this compares the field against the glyphs the RENDERER
   * draws for the same object, rather than against a second idea of where a note
   * goes.
   */
  const clicks = require(locate("canvas-click.js"));
  const renderer = require(locate("renderer.js")).default;

  const note = lastNote();

  /* The note's text is left as it was found, so the later source check still
   * reads the text it committed. */
  const originalText = note.text;

  note.text = "Note placed";

  clicks.openNoteEditorFor(note);

  const box = editorBox();

  assert.ok(box, "the note opens a text box");

  /* The rendered glyphs, at the same camera the box was placed at. */
  const host = document.createElement("div");

  document.body.append(host);

  Object.defineProperties(host, {
    clientWidth: { value: CANVAS.width },
    clientHeight: { value: CANVAS.height },
  });

  host.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: CANVAS.width,
    height: CANVAS.height,
  });

  renderer.renderDrawing(state, host);

  const drawn = [...host.querySelectorAll("text")].find((element) =>
    element.textContent.includes("Note placed"),
  );

  assert.ok(drawn, "the note is drawn");

  const drawnX = Number(drawn.getAttribute("x"));
  const drawnY = Number(drawn.getAttribute("y"));
  const drawnSize = Number.parseFloat(drawn.getAttribute("font-size"));

  const boxFontSize = Number.parseFloat(
    box.style.getPropertyValue("--note-font-size"),
  );
  const boxLineHeight = Number.parseFloat(
    box.style.getPropertyValue("--note-line-height"),
  );

  /*
   * LEFT-ALIGNED TEXT IS DRAWN FROM ITS ANCHOR, so the box's left edge IS that
   * anchor; the anchor is the MIDDLE of the first line, so the box's top is half
   * a line above it.
   */
  assert.ok(
    Math.abs(parseFloat(box.style.left) - drawnX) < 1.5,
    `box left ${box.style.left} vs drawn ${drawnX}`,
  );
  assert.ok(
    Math.abs(parseFloat(box.style.top) + boxLineHeight / 2 - drawnY) < 4,
    `box top ${box.style.top} (line ${boxLineHeight}) vs drawn ${drawnY}`,
  );

  assert.equal(boxFontSize, drawnSize, "and it is typed at the note's own size");
  assert.equal(
    box.style.getPropertyValue("--note-font-family").split(",")[0].trim(),
    drawn.getAttribute("font-family").split(",")[0].trim(),
    "in the note's own family",
  );
  assert.equal(
    box.style.getPropertyValue("--note-colour"),
    drawn.getAttribute("fill"),
    "and in the note's own colour",
  );

  host.remove();

  editorBox()
    .querySelector("textarea")
    .dispatchEvent(
      new window.KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );

  note.text = originalText;
});

test("Escape on a just-placed, never-written node removes it", async () => {
  const clicks = require(locate("canvas-click.js"));
  const before = textNodes().length;

  model.setActiveTool(state, "note");

  clicks.handleCanvasClick(at({ x: 10, y: -10 }));
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(textNodes().length, before + 1, "placed empty");

  const input = editorBox().querySelector("textarea");

  input.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(editorBox(), null, "closed");
  assert.equal(textNodes().length, before, "and the orphan is gone");
});

test("the committed text reaches the source", () => {
  const writer = require(locate("source-writers/annotations.js"));

  const written = writer.annotationSourceWriter(lastNote());

  assert.ok(
    String(written || "").includes("Line one"),
    "the source states the written text",
  );
});

/*
 * THE WORDS MUST NOT LEAVE THEIR BOX.
 *
 * The box is pinned to a point on the SHEET, so a zoom moves where that point
 * is on screen. It used to keep the pixel it was opened at, and the note slid
 * out from under it on the first zoom. This opens a note AWAY from the canvas
 * centre - where a zoom genuinely moves it - zooms in, announces the camera the
 * way a real draw does, and checks the box is still on the drawn anchor.
 */
test("the box follows its note when the camera zooms", () => {
  const { __testAnnounceCamera } = require(locate("canvas-render.js"));
  const clicks = require(locate("canvas-click.js"));
  const renderer = require(locate("renderer.js")).default;

  state.camera.zoom = 1;
  state.camera.panX = 0;
  state.camera.panY = 0;
  state.selection.selectedObjectIds = [];

  const previous = model.snapshotDrawing(state);

  const far = model.addObject(
    state,
    model.geometryFactories.annotate({
      kind: "note",
      text: "Zoom me",
      position: { x: 40, y: -20 },
    }),
  );

  model.commitDrawingChange(state, previous);
  model.setActiveTool(state, "note");

  clicks.openNoteEditorFor(far);

  const box = editorBox();

  assert.ok(box, "the box is open");

  const boxLeftAt = () => parseFloat(box.style.left);

  const before = boxLeftAt();

  /* Twice the magnification: the note's own point doubles its distance out. */
  state.camera.zoom = 2;
  __testAnnounceCamera();

  const after = boxLeftAt();

  assert.notEqual(after, before, "the box moved with the camera");

  /* Where the note is DRAWN at this zoom, read from the renderer itself. */
  const host = document.createElement("div");
  document.body.append(host);
  Object.defineProperties(host, {
    clientWidth: { value: CANVAS.width },
    clientHeight: { value: CANVAS.height },
  });
  host.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: CANVAS.width,
    height: CANVAS.height,
  });

  renderer.renderDrawing(state, host);

  const drawn = [...host.querySelectorAll("text")].find((el) =>
    (el.textContent || "").includes("Zoom me"),
  );

  assert.ok(drawn, "the note is drawn at this zoom");

  const drawnX = Number(drawn.getAttribute("x"));

  /* The box is in window pixels, so the drawn anchor is shifted by the canvas. */
  const origin = canvas.getBoundingClientRect();

  assert.ok(
    Math.abs(after - (drawnX + origin.left)) < 1.5,
    `box left ${after} vs drawn ${drawnX + origin.left} (was ${before} at 100%)`,
  );

  host.remove();

  box
    .querySelector("textarea")
    .dispatchEvent(
      new window.KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );

  state.camera.zoom = 1;
  model.setActiveTool(state, "select");
});
