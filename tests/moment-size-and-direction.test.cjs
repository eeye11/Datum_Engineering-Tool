/*
 * ========================================================
 * THE APPLIED MOMENT'S SIZE AND DIRECTION
 * ========================================================
 *
 * Two controls, one section, and no change to what a moment IS.
 *
 *   Size       a numeric radius, stored as `geometry.arcRadius` - the field the
 *              source writer, the canvas, the hit test and the fit bounds
 *              already read - so it is a DRAWING length and holds still under
 *              zoom and pan.
 *   Direction  `geometry.direction` flipped between "CW" and "CCW" by a button
 *              that is labelled Reverse Direction and states the current sense.
 *
 * The contract:
 *
 *   the magnitude never moves       50 N-m is 50 N-m whatever the size
 *   the position never moves        reversing is not a rotation or a move
 *   the section order is preserved  Object -> Appearance -> Transform
 *   no Label row for a moment       one naming control, as the model says
 *   the direction survives edits    it is the stored word, not a display
 *   the panel renders both rows     inside the ONE Transform section
 */

const fs = require("fs");
const { JSDOM } = require("jsdom");

const { locate } = require("./helpers/source-path.cjs");

let pass = 0;
let fail = 0;

const check = (name, ok, detail) => {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? `\n       ${detail}` : ""}`);
  }
};

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
});

global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.Element = dom.window.Element;

const state = require(locate("drawing-state.js")).default;
const schema = require(locate("feature-schema.js"));
const arrow = require(locate("rotational-arrow.js")).default;

const momentOf = () =>
  state.geometryFactories.moment({ x: 10, y: 20 }, 50, "CCW", {
    engineering: { plane: "XY", discipline: "statics", staticsType: "moment" },
  });

console.log("\n  the three sections, in order, with the moment's own rows\n");

{
  const groups = schema.groupsFor(momentOf());

  check(
    "Object, then Appearance, then Transform",
    groups.map((group) => group.heading).join(" > ") ===
      "Object > Appearance > Transform",
    groups.map((group) => group.heading).join(" > "),
  );

  const object = groups.find((group) => group.id === "object");
  const transform = groups.find((group) => group.id === "transform");

  check(
    "Object holds Name and Fix",
    object.fields.some((field) => field.key === "name") &&
      object.fields.some((field) => field.key === "fixed"),
  );

  check(
    "and NO Label row - the name is its one naming control",
    !object.fields.some((field) => field.key === "label"),
    JSON.stringify(object.fields.map((field) => field.key)),
  );

  check(
    "Size is in Transform and Change Direction in Object",
    transform.fields.some((field) => field.key === "momentSize") &&
      object.fields.some((field) => field.key === "loadDirection"),
    `${transform.fields.map((field) => field.key)} | ${object.fields.map((field) => field.key)}`,
  );

  check(
    "after X, Y and Rotate - the shared rows are drawn before them",
    transform.transform === true,
  );
}

console.log("\n  the SIZE is a drawing length, not a physical one\n");

{
  const moment = momentOf();

  check(
    "an unresized moment reads the shared default",
    schema.readField(moment, "momentSize") === 16,
    String(schema.readField(moment, "momentSize")),
  );

  check(
    "a new value is stored on the geometry",
    schema.writeField(moment, "momentSize", 24) &&
      moment.geometry.arcRadius === 24,
    String(moment.geometry.arcRadius),
  );

  check(
    "and the magnitude is untouched",
    moment.geometry.magnitude === 50,
    String(moment.geometry.magnitude),
  );

  check(
    "a zero is refused",
    schema.writeField(moment, "momentSize", 0) === false,
  );

  check(
    "a negative is refused",
    schema.writeField(moment, "momentSize", -4) === false,
  );

  check(
    "anything that is not a number is refused",
    schema.writeField(moment, "momentSize", "large") === false,
  );

  check(
    "an over-large value is clamped into the drawable range",
    schema.writeField(moment, "momentSize", 10000) &&
      moment.geometry.arcRadius === arrow.MAX_ARC_RADIUS_PX,
    String(moment.geometry.arcRadius),
  );

  check(
    "the source writer states it in the same units the canvas draws",
    /arcRadius/.test(fs.readFileSync(locate("statics.js"), "utf8")),
  );
}

console.log("\n  the DIRECTION is the stored word, flipped by the Change Direction button\n");

/*
 * THE ACTION IS NOW SHARED BY EVERY LOAD (`loadDirection`), and it is labelled
 * "Change Direction" exactly - see `load-direction.test.cjs`. Its two states
 * are 0 (anticlockwise) and 1 (clockwise); the stored word is still the model's
 * own `geometry.direction`, so the renderer and the writer are unaffected.
 */
const LOAD_DIRECTION = "loadDirection";

{
  const moment = momentOf();

  check(
    "a new moment turns anticlockwise",
    schema.readField(moment, LOAD_DIRECTION) === 0 &&
      moment.geometry.direction === "CCW",
    String(moment.geometry.direction),
  );

  check(
    "one press reverses it",
    schema.writeField(moment, LOAD_DIRECTION, 1) &&
      moment.geometry.direction === "CW",
    String(moment.geometry.direction),
  );

  check(
    "and the renderer reads that word",
    arrow.momentIsClockwise(moment.geometry) === true,
  );

  check(
    "and nothing else about the moment changed",
    moment.geometry.magnitude === 50 &&
      moment.geometry.position.x === 10 &&
      moment.geometry.position.y === 20,
  );

  check(
    "a legacy `clockwise` flag is read as a direction",
    schema.readField(
      { type: "moment", geometry: { clockwise: true } },
      LOAD_DIRECTION,
    ) === 1,
  );

  check(
    "and the old flag does not survive against a new word",
    (() => {
      const legacy = {
        type: "moment",
        geometry: { clockwise: true, direction: "CCW" },
      };

      schema.writeField(legacy, LOAD_DIRECTION, 1);

      return (
        legacy.geometry.clockwise === undefined &&
        arrow.momentIsClockwise(legacy.geometry) === true
      );
    })(),
  );
}

console.log("\n  the two controls do not disturb each other\n");

{
  const moment = momentOf();

  schema.writeField(moment, "momentSize", 30);
  schema.writeField(moment, LOAD_DIRECTION, 1);

  check(
    "size then direction leaves the size alone",
    moment.geometry.arcRadius === 30 && moment.geometry.direction === "CW",
  );

  schema.writeField(moment, "momentSize", 12);

  check(
    "direction then size leaves the direction alone",
    moment.geometry.arcRadius === 12 && moment.geometry.direction === "CW",
  );

  check(
    "reversing twice returns the original sense",
    (schema.writeField(moment, LOAD_DIRECTION, 0),
    schema.writeField(moment, LOAD_DIRECTION, 1),
    moment.geometry.direction === "CW"),
  );
}

console.log("\n  the panel RENDERS both rows, in the one Object section\n");

{
  const moment = momentOf();
  const panel = require(locate("features-editor.js"));
  const markup = panel.featuresMarkupForSelection([moment]);

  check("the Size row is drawn", /row-label">Size</.test(markup));

  /*
   * THE ACTION IS IN THE OBJECT SECTION, beside the moment's name - the same
   * place every other load has it - so "Change Direction" and the Size row are
   * in the same panel but not the same heading. What matters is that both are
   * drawn and that the action is the shared one.
   */
  check(
    "the Change Direction button is drawn",
    /Change Direction/.test(markup),
  );
  check(
    "and it is the shared load action, not a moment-only one",
    /data-feature-toggle="loadDirection"/.test(markup),
    markup.match(/data-feature-toggle="[^"]*"/)?.[0],
  );
  check(
    "and the current sense is stated beside it",
    /class="dfp-direction-state"[^>]*>anticlockwise</.test(markup),
    markup.match(/dfp-direction-state[^<]*</)?.[0],
  );
  check(
    "no Label row is drawn for a moment",
    !/row-label">Label</.test(markup),
  );
  check("the Name row IS drawn", /row-label">Name</.test(markup));

  const headings = [...markup.matchAll(/dfp-section-heading">([^<]+)</g)].map(
    (match) => match[1],
  );

  check(
    "the sections are Object, Appearance, Transform",
    headings.join(" > ") === "Object > Appearance > Transform",
    headings.join(" > "),
  );

  check(
    "and Size is in Transform while Change Direction is in Object",
    (() => {
      const transform = markup.slice(
        markup.indexOf('data-feature-group="transform"'),
        markup.indexOf('data-feature-group="', markup.indexOf('data-feature-group="transform"') + 1),
      );
      const objectAt = markup.indexOf('data-feature-group="object"');
      const object = markup.slice(objectAt, markup.indexOf('data-feature-group="', objectAt + 1));

      return /row-label">Size</.test(transform) && /Change Direction/.test(object);
    })(),
  );
}

console.log(`\n  ${pass} passed, ${fail} failed\n`);

if (fail) {
  process.exitCode = 1;
}
