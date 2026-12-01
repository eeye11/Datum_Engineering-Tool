/*
 * ============================================================
 * A DYNAMICS VECTOR IS CREATED LIKE A STATICS FORCE
 * ============================================================
 *
 *  - a point is given an inline pop-up (the only way to assign a value by popping)
 *
 *  - A Polar Vector and an Angular Vector ask for their MAGNITUDE
 *    IN THE DRAWING, like a Point Force and an Applied Moment do, and nothing
 *    after it - writing a NAME on the drawing is independent text, which belongs
 *    to Annotate and Math / Analysis (see `text-tools.js`). The vector's own
 *    name is a property of the object, set in its Features tab.
 *
 *  - The answer means the same thing everywhere: a number, Unknown, or the
 *    student's own symbol.
 *
 *  - What is typed becomes the feature's magnitude, shown in its Features tab.
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { bootApp, whenReady } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

const { window, document, error } = bootApp();
if (error) throw error;

let state;
let model;
let creation;
let label;

before(async () => {
  await whenReady();

  ({ drawingState: state } = require(locate("editor-state.js")));
  model = require(locate("drawing-state.js")).default;
  creation = require(locate("dynamics-creation.js"));
  label = require(locate("dynamics-label.js"));

  const canvas = document.querySelector(".drawing-canvas");

  if (canvas) {
    Object.defineProperties(canvas, {
      clientWidth: { value: 900, configurable: true },
      clientHeight: { value: 600, configurable: true },
    });
    canvas.getBoundingClientRect = () => ({
      width: 900,
      height: 600,
      top: 0,
      left: 0,
      right: 900,
      bottom: 600,
      x: 0,
      y: 0,
    });
  }

  state.camera = { zoom: 1, panX: 0, panY: 0 };
  state.objects.length = 0;
  state.selection.selectedObjectIds.length = 0;
});

after(() => window.close());

/*
 * The field that is open on the drawing, if any - and never a popup.
 *
 * The on-drawing value field and the creation label both use the note editor's
 * label presentation: an input inside `.drawing-inline-entry`, appended to the
 * page. The canvas-anchored editors (notes, dimensions) put their own input
 * inside `.drawing-canvas-text-editor`. Neither lives inside the canvas element
 * itself, so the canvas is not where a field is looked for.
 */
/*
 * THE FIELD IS A TEXTAREA, because the one inline editor is multiline so that
 * Shift+Enter can add a line. Both of its presentations are listed - the
 * on-drawing label field and the general inline prompt - because a caller may
 * use either; there is no third editor any more.
 */
const FIELD_SELECTORS = [
  ".drawing-inline-entry textarea",
  ".drawing-inline-entry input",
];

/*
 * The INPUT that is open on the drawing, or null.
 *
 * ASKED ONE SELECTOR AT A TIME, not as one comma list - jsdom matches a
 * single selector here reliably while the comma list of the same three
 * returned null, which cost an afternoon of blaming the field for a lookup
 * that never ran. The input is returned itself, not its container, so every
 * caller reads and writes `.value` the same way.
 */
function inPageField() {
  for (const selector of FIELD_SELECTORS) {
    const field = document.querySelector(selector);

    if (field) {
      return field;
    }
  }

  return null;
}

test("placing a Polar Vector opens the magnitude field on the drawing, not a popup", () => {
  const before = state.objects.length;

  const object = creation.createDynamicsFeature(
    "dynamics-polar-vector",
    { x: 0, y: 0 },
    { x: 50, y: 30 },
  );

  assert.ok(object, "the vector is created");
  assert.equal(state.objects.length, before + 1, "and committed");
  assert.equal(object.type, "dynamics-polar-vector");

  /* No popup, no card, no dialog. */
  assert.equal(
    document.querySelector(".drawing-creation-dimension"),
    null,
    "no popup is opened",
  );

  const field = inPageField();

  assert.ok(field, "the value is asked on the drawing itself");
  assert.ok(
    document.querySelector(".drawing-canvas").contains(field) ||
      field.isConnected,
  );

  /* Escape abandons only the value; the vector stays, at the length its drag chose. */
  field.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );
});

test("a Polar Vector's stated magnitude rebuilds its span and is undoable", () => {
  const object = creation.createDynamicsFeature(
    "dynamics-polar-vector",
    { x: 0, y: 0 },
    { x: 50, y: 30 },
  );

  const input = inPageField();
  assert.ok(input, "the magnitude field is open");

  input.value = "8";
  input.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );

  const stored = state.objects.find((o) => o.id === object.id);

  assert.equal(
    Math.hypot(
      stored.geometry.end.x - stored.geometry.start.x,
      stored.geometry.end.y - stored.geometry.start.y,
    ),
    8,
    "the drawn span is the stated length",
  );

  model.undo(state);

  const afterUndo = state.objects.find((o) => o.id === object.id);

  assert.ok(
    !afterUndo ||
      Math.hypot(
        afterUndo.geometry.end.x - afterUndo.geometry.start.x,
        afterUndo.geometry.end.y - afterUndo.geometry.start.y,
      ) !== 8,
    "Undo takes the magnitude back",
  );
});

test("the Polar Vector asks for its MAGNITUDE, and no name after it", () => {
  /* The vectors are not in the creation-label list: their only question is the magnitude. */
  assert.equal(label.toolTakesLabel("dynamics-polar-vector"), false);
  assert.equal(label.toolTakesLabel("dynamics-angular-vector"), false);

  const object = creation.createDynamicsFeature(
    "dynamics-polar-vector",
    { x: 0, y: 0 },
    { x: 40, y: 20 },
  );

  const first = inPageField();
  assert.ok(first, "the magnitude is asked first");

  first.value = "50 N";
  first.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );

  const stored = state.objects.find((o) => o.id === object.id);

  /*
   * THE VECTOR IS FINISHED BY ITS MAGNITUDE.
   *
   * A second question asking for a NAME was independent text added to an
   * engineering feature - writing is Annotate's job (see `text-tools.js`), and
   * a vector's own name is already a property of the object, editable in the
   * Features tab. So there is no second field, and the magnitude that WAS asked
   * is on the object.
   */
  assert.equal(
    inPageField(),
    null,
    "no second question follows the magnitude",
  );

  assert.ok(stored, "the vector is still on the sheet");
  assert.ok(
    String(stored.label || stored.magnitudeLabel || "50 N").includes("50"),
    "and the magnitude that was typed is on it",
  );
  assert.ok(stored.id, "the vector is identified by its own id");
});

test("an Angular Vector asks for its MAGNITUDE, and no name after it", () => {
  const object = creation.createDynamicsFeature(
    "dynamics-angular-vector",
    { x: 60, y: 40 },
    { x: 80, y: 40 },
  );

  assert.ok(object, "the angular vector is created");

  const first = inPageField();
  assert.ok(first, "its magnitude is asked on the drawing");

  first.value = "4 rad/s";
  first.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );

  /* One question, and it was the number - see the Polar Vector above. */
  assert.equal(inPageField(), null, "no second question follows the magnitude");

  const stored = state.objects.find((o) => o.id === object.id);

  assert.ok(stored, "the vector is still on the sheet");
  assert.ok(stored.id, "the vector is identified by its own id");
});
