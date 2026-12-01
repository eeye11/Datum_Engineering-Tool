/*
 * ============================================================
 * WHAT A CANVAS STEP'S DEMONSTRATION IS
 * ============================================================
 *
 * A step that asks the student to draw needs to SHOW the drawing: where it
 * starts, which way it goes, how many clicks it takes and what each click
 * leaves on the sheet. This module turns a step's own action into that
 * demonstration, in DRAWING coordinates - never in screen pixels - so the
 * guide's overlay can project it through the live camera and the marks stay on
 * the sheet through any zoom, pan or resize.
 *
 * WHY IT IS DERIVED FROM THE ACTION
 * ---------------------------------
 * A step already states what the student must achieve (`action`). The gesture
 * that achieves it is not a second fact to author - it follows from the tool's
 * real interaction model, which is read from the implementation:
 *
 *   point                     ONE click, placed where the press lands
 *                             (`createPointFeature`, idle branch)
 *   line / rectangle / circle  press-drag-release OR click, click
 *                             (`DRAG_GEOMETRY_TOOLS`; release completes the
 *                             `first-point` phase)
 *   triangle                  THREE corners, in order - the first two may be
 *                             one drag, the third is a click
 *                             (`triangle` branch, `points.length < 2`)
 *   arc, Centrepoint          centre, then start, then end
 *                             (`arc-centre` -> `arc-sweep` -> commit)
 *   arc, 3-Point              three points on the curve
 *                             (`arc-first` -> `arc-second` -> commit)
 *   polygon, By Centre        centre, then a radius point, then the side count
 *   polygon, By Sides         first side's two ends, then the side count
 *                             (`polygon-centre` / `polygon-first`, then the
 *                             Number of Sides prompt)
 *   freeform polygon          a corner per click, closed on the first corner
 *                             (or double-click, or Enter)
 *
 * So a new tutorial step needs no demonstration of its own: it says what it
 * wants, and this table says how that is done, IN ORDER. A type this module
 * does not know returns null, and the step falls back to the ordinary pointer -
 * the honest answer for a step that is not a canvas gesture.
 *
 * THE DEMONSTRATION IS A SEQUENCE, NOT A PICTURE
 * ----------------------------------------------
 * A multi-click tool is not one gesture, so the demonstration is not one path.
 * It is a list of STEPS, each of which is the state after one click:
 *
 *     { clicks: [{ point }, { point }, ...], shape: ... }
 *
 * The overlay walks that list, marking click 1, then drawing the geometry click
 * 1 made and marking click 2, and so on - so the order is unmistakable and the
 * student can see which click they are on. The last step is the click that
 * COMPLETES the object, and the geometry it leaves is the finished object.
 *
 * WHY THE SHAPE SITS WHERE IT DOES
 * --------------------------------
 * The demonstration is placed around the CENTRE OF THE VISIBLE SHEET, in
 * drawing units, and scaled by how much of the sheet is on screen. Two
 * consequences, both wanted:
 *
 *   - it is always visible, whatever the student has panned to;
 *   - it is a sensible SIZE at any zoom, because the size is measured in
 *     drawing units the student can actually see, not in pixels.
 *
 * Points are snapped to the grid the student is drawing on, so the
 * demonstrated gesture lands on the same lattice as a real one would.
 */

/*
 * The demonstration's proportions, in DRAWING UNITS relative to the visible
 * sheet. They are fractions of the visible width/height, so the mark is never
 * a speck at 25% zoom nor a wall at 400%.
 */
const SHAPE = {
  /* A long two-point gesture - a line, a beam, a run. */
  span: { dx: 0.26, dy: 0.16 },

  /* A box - a rectangle, a region, a plot. */
  box: { dx: 0.2, dy: 0.15 },

  /* A radius, from the centre outwards. */
  radius: { dx: 0.14, dy: 0.1 },

  /* An arc's three points, as fractions of the visible width. */
  arc: { dx: 0.2, dy: 0.12 },

  /* A dimension sits just outside the thing it measures. */
  dimension: { dx: 0.26, dy: 0.02 },
};

/*
 * Tools whose gesture is a PRESS AND A DRAG between two points - and which the
 * implementation also accepts as two clicks (`DRAG_CONTINUE_PHASES` holds
 * `first-point`, which both the release and the second click complete).
 */
const TWO_POINT_TYPES = [
  "line",
  "rectangle",
  "beam",
  "pipe-duct",
  "plate",
  "region",
];

/* Shapes whose gesture is the CENTRE and a point on the curve. */
const RADIAL_TYPES = ["circle", "ring", "disk"];

/* Shapes placed at ONE point. */
const POINT_TYPES = ["point", "force", "support", "moment", "node"];

/* Curved shapes built from three points along the curve. */
const ARC_TYPES = ["arc", "reference-arc"];

function snap(value, spacing) {
  if (!Number.isFinite(spacing) || spacing <= 0) {
    return value;
  }

  return Math.round(value / spacing) * spacing;
}

/*
 * THE VIEW, AS THE DEMONSTRATION NEEDS IT.
 *
 * `centre` is the drawing point at the middle of the canvas, and `units` is how
 * many drawing units the canvas spans. Both come from the camera the canvas
 * itself uses, so they cannot disagree with the sheet.
 */
function point(centre, offsetX, offsetY, spacing) {
  return {
    x: snap(centre.x + offsetX, spacing),
    y: snap(centre.y + offsetY, spacing),
  };
}

/* A ring of `sides` vertices around a centre, starting at the top. */
function ring(centre, radius, sides, spacing) {
  return Array.from({ length: sides }, (_, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / sides;

    return {
      x: snap(centre.x + Math.cos(angle) * radius, spacing),
      y: snap(centre.y + Math.sin(angle) * radius, spacing),
    };
  });
}

/*
 * THE SAME POINTS, WITH THE FIRST REPEATED SO THE OUTLINE CLOSES.
 *
 * A polyline draws the edges between consecutive points and stops; a closed
 * shape needs the last edge back to where it began. The closing point is a copy
 * of the first, so it is not a marker the student ever has to click.
 */
function close(points) {
  return points.length > 2 ? [...points, { ...points[0] }] : points;
}

/*
 * ============================================================
 * ONE CREATION, AS AN ORDERED SEQUENCE
 * ============================================================
 *
 * Each entry is one click the tool asks for. `geometry` is what is on the sheet
 * AFTER that click - the outline the tool is drawing with at that moment - so
 * the overlay can show the intermediate shape rather than jumping to the end.
 * `shape` names how to draw that outline: "polyline" (the ring through the
 * points so far), "circle", or null for a bare click with nothing drawn yet.
 *
 * `completes` is true on the click that commits the object.
 */
function sequenceFor(type, centre, width, height, spacing, method) {
  const at = (x, y) => point(centre, x, y, spacing);

  /* ---- One click, nothing drawn: a Point. ------------------------------ */
  if (POINT_TYPES.includes(type)) {
    return {
      kind: "click",
      clicks: [{ point: at(0, 0), geometry: null, shape: null, completes: true }],
    };
  }

  /* ---- Two points: press-drag-release or click-then-click. ------------- */
  if (TWO_POINT_TYPES.includes(type)) {
    const first = at(-width * SHAPE.box.dx, height * SHAPE.box.dy);
    const second = at(width * SHAPE.box.dx, -height * SHAPE.box.dy);

    /*
     * A LINE DRAWS ITSELF BETWEEN THE CLICKS; a rectangle does too (its live
     * preview is the box from the first corner to the pointer). Either way the
     * first click leaves an anchor, and the second leaves the object.
     *
     * A RECTANGLE IS CLOSED ON ITS FINAL CLICK, so the finished picture is the
     * whole box - all four sides - and not two opposite corners joined by a
     * diagonal.
     */
    const box = type === "rectangle" ? close(boxCorners(first, second)) : null;

    return {
      kind: "drag",
      clicks: [
        { point: first, geometry: null, shape: null, completes: false },
        {
          point: second,
          geometry: box || [first, second],
          shape: "polyline",
          completes: true,
        },
      ],
    };
  }

  /* ---- Triangle: three corners, the third completes it. ---------------- */
  if (type === "triangle") {
    const corners = [
      at(0, -height * 0.2),
      at(width * 0.22, height * 0.16),
      at(-width * 0.22, height * 0.16),
    ];

    return {
      kind: "path",
      clicks: [
        { point: corners[0], geometry: null, shape: null, completes: false },
        {
          point: corners[1],
          geometry: corners.slice(0, 2),
          shape: "polyline",
          completes: false,
        },
        {
          point: corners[2],
          /* The third click closes the triangle back to the first corner. */
          geometry: close(corners),
          shape: "polyline",
          completes: true,
        },
      ],
    };
  }

  /* ---- Rectangle: two opposite corners. -------------------------------- */
  if (type === "rectangle") {
    const first = at(-width * SHAPE.box.dx, height * SHAPE.box.dy);
    const second = at(width * SHAPE.box.dx, -height * SHAPE.box.dy);

    return {
      kind: "drag",
      clicks: [
        { point: first, geometry: null, shape: null, completes: false },
        {
          point: second,
          geometry: boxCorners(first, second),
          shape: "polyline",
          completes: true,
        },
      ],
    };
  }

  /* ---- Circle: the centre, then a point on the circumference. ---------- */
  if (RADIAL_TYPES.includes(type)) {
    const middle = at(0, 0);
    const rim = at(width * SHAPE.radius.dx, -height * SHAPE.radius.dy);

    return {
      kind: "drag",
      clicks: [
        { point: middle, geometry: null, shape: null, completes: false },
        {
          point: rim,
          geometry: null,
          shape: "circle",
          centre: middle,
          radius: Math.hypot(rim.x - middle.x, rim.y - middle.y),
          completes: true,
        },
      ],
    };
  }

  /* ---- Arc: both methods, each a three-click construction. ------------- */
  if (ARC_TYPES.includes(type)) {
    const start = at(-width * SHAPE.arc.dx, 0);
    const apex = at(0, height * SHAPE.arc.dy);
    const end = at(width * SHAPE.arc.dx, 0);

    /*
     * THE TWO METHODS ASK FOR DIFFERENT POINTS, SO THE DEMONSTRATION DOES TOO.
     *
     *   Centrepoint  the CENTRE first, then the start point on the rim, then
     *                the end point on the rim (`arc-centre` -> `arc-sweep`).
     *  3-Point       three points ON the curve, in order (`arc-first` ->
     *                `arc-second`).
     *
     * `method` is the construction method the step is about. Without it the
     * sequence would show the centre-click method while the instruction talked
     * about three points on the curve - two different lessons on one sheet.
     */
    const centrepoint = method === "centrepoint";

    const middle = at(0, 0);

    if (centrepoint) {
      return {
        kind: "path",
        clicks: [
          { point: middle, geometry: null, shape: null, completes: false },
          {
            point: start,
            geometry: [start, apex],
            shape: "polyline",
            completes: false,
          },
          {
            point: end,
            geometry: [start, apex, end],
            shape: "arc",
            completes: true,
          },
        ],
      };
    }

    return {
      kind: "path",
      clicks: [
        { point: start, geometry: null, shape: null, completes: false },
        {
          point: apex,
          geometry: [start, apex],
          shape: "polyline",
          completes: false,
        },
        {
          point: end,
          geometry: [start, apex, end],
          shape: "arc",
          completes: true,
        },
      ],
    };
  }

  /* ---- Polygon: two clicks, then the Number of Sides prompt. ---------- */
  if (type === "polygon") {
    const middle = at(0, 0);
    const radius = Math.max(
      Math.abs(width * SHAPE.radius.dx),
      Math.abs(height * SHAPE.radius.dy),
    );

    const rim = at(width * SHAPE.radius.dx, -height * SHAPE.radius.dy);
    const sides = 6;

    /*
     * THE POLYGON IS NOT COMPLETED BY A CANVAS CLICK.
     *
     * Its two canvas points are the centre and the radius (By Centre), and
     * then a dialog asks for the NUMBER OF SIDES - see `openPolygonSidesPrompt`.
     * Confirming that box is the completing action, so the sequence has exactly
     * two clicks and the second one is marked as the last point placed; the
     * instruction names the prompt as the step that finishes it. A third
     * canvas marker would teach a click the tool never waits for.
     */
    return {
      kind: "path",
      clicks: [
        { point: middle, geometry: null, shape: null, completes: false },
        {
          point: rim,
          geometry: ring(middle, radius, sides, spacing),
          shape: "polyline",
          completes: true,
          prompt: true,
        },
      ],
    };
  }

  /*
   * A FREEFORM POLYGON HAS NO FIXED CLICK COUNT - the student places as many
   * corners as the outline needs. Its demonstration shows three corners and the
   * closing click, which is the smallest complete example of the workflow, and
   * the instruction says "each corner in turn" rather than a count.
   */
  if (type === "freeform-polygon") {
    const corners = [
      at(-width * 0.2, -height * 0.12),
      at(width * 0.14, -height * 0.16),
      at(width * 0.2, height * 0.12),
      at(-width * 0.12, height * 0.16),
    ];

    return {
      kind: "path",
      clicks: [
        { point: corners[0], geometry: null, shape: null, completes: false },
        {
          point: corners[1],
          geometry: corners.slice(0, 2),
          shape: "polyline",
          completes: false,
        },
        {
          point: corners[2],
          geometry: corners.slice(0, 3),
          shape: "polyline",
          completes: false,
        },
        {
          point: corners[3],
          geometry: corners,
          shape: "polyline",
          completes: false,
        },
        {
          /* Returning to the first corner closes it. */
          point: corners[0],
          geometry: corners,
          shape: "polyline",
          completes: true,
        },
      ],
    };
  }

  return null;
}

/* The four corners of an axis-aligned box between two opposite corners. */
function boxCorners(first, second) {
  return [
    { x: first.x, y: first.y },
    { x: second.x, y: first.y },
    { x: second.x, y: second.y },
    { x: first.x, y: second.y },
  ];
}

/*
 * ============================================================
 * THE DEMONSTRATION FOR A STEP, OR NULL
 * ============================================================
 *
 * `view` is { centre, units, spacing } in drawing coordinates; see `demoView`
 * in the tutorial overlay, which builds it from the live camera.
 *
 * `upTo` limits the sequence to the first N clicks. The overlay passes the
 * click the CURRENT step's wording names - "click the first corner" shows one
 * marker, "click the opposite corner" shows two - so the picture on the sheet
 * and the words in the panel are always describing the same click. Omitted or
 * zero means the whole sequence.
 */
export function demoFor(step, view) {
  const action = step?.action;

  if (!action || !view?.centre || !view?.units) {
    return null;
  }

  const { centre, units, spacing } = view;

  const width = units.width || 100;
  const height = units.height || 100;

  if (action.kind === "create") {
    const type = String(action.type || "");

    const sequence = sequenceFor(type, centre, width, height, spacing, action.method);

    if (!sequence) {
      /*
       * AN UNKNOWN CREATION TYPE IS NOT GUESSED AT. The ordinary pointer still
       * names the canvas, which is honest; inventing a gesture for a shape
       * whose real interaction this module does not know would teach the wrong
       * thing.
       */
      return null;
    }

    const total = sequence.clicks.length;

    /*
     * HOW MANY CLICKS THIS STEP SHOWS.
     *
     * A tutorial step is ONE CLICK, so the demonstration must show exactly as
     * many clicks as the step's instruction names - no more, no fewer:
     *
     *   action.click.through   the point the tool should hold after this step,
     *                          which IS the click number (see guide-actions)
     *   step.demoClicks        an explicit count, where a step covers several
     *                          clicks that are not numbered individually
     *   0 / absent             the whole sequence
     *
     * Without this, a step saying "click the second corner" drew all three of a
     * triangle's clicks, and the student could not tell which one was asked for.
     */
    const asked = Number(action.click?.through) || Number(step.demoClicks) || 0;

    const limit = asked > 0 ? Math.min(asked, total) : total;

    return {
      kind: sequence.kind,
      clicks: sequence.clicks.slice(0, limit),
      total: asked > 0 ? asked : total,
      /* True when the last shown click is the one that commits the object. */
      complete: sequence.clicks[limit - 1]?.completes === true,
    };
  }

  if (action.kind === "change") {
    /*
     * A DIRECT-MANIPULATION DRAG.
     *
     * The step names the grip being grabbed (`handle`) and the way the student
     * drags it (`drag`), and the demonstration is those two points: the grip as
     * it is now, and the grip after the drag. The overlay draws the grip's
     * marker on the first and an arrow to the second, so the instruction "drag
     * this grip that way" is shown, not described.
     *
     * A step that names no handle is a MOVE of the whole body, which is a press
     * on the object and a drag - so the gesture is the body's centre to a point
     * clear of it.
     */
    const handle = action.handle || null;

    const from = handle
      ? handlePoint(handle, centre, width, height, spacing)
      : point(centre, 0, 0, spacing);

    const to = handle
      ? point(
          centre,
          ((handle.x ?? 0) + (action.drag?.x ?? 0.12)) * width,
          ((handle.y ?? 0) + (action.drag?.y ?? -0.08)) * height,
          spacing,
        )
      : point(centre, width * 0.12, -height * 0.06, spacing);

    return {
      kind: "drag",
      handle,
      clicks: [
        {
          point: from,
          geometry: null,
          shape: null,
          completes: false,
          handle,
        },
        {
          point: to,
          geometry: null,
          shape: null,
          completes: true,
          handle,
        },
      ],
      total: 2,
      complete: true,
    };
  }

  /*
   * Tool, category, property, panel, zoom, setting, source, delete, undo and
   * finish are NOT canvas gestures: they are done on a control, and the ring
   * that marks that control is what teaches them. Nothing is demonstrated on
   * the sheet for those, which is why they fall through to null.
   */
  return null;
}

/*
 * WHERE A NAMED HANDLE SITS, in drawing coordinates.
 *
 * A handle is authored as a fraction of the visible sheet - `x` and `y` are
 * offsets from the centre, so a rectangle's lower-right corner is about
 * `{ x: 0.2, y: -0.15 }`. The step's `drag` is the same kind of offset, added
 * on top to say where the grip ends up. Kept in one place so the marker, the
 * arrow and the instruction cannot disagree about which grip is grabbed.
 */
function handlePoint(handle, centre, width, height, spacing) {
  return point(
    centre,
    (handle.x ?? 0) * width,
    (handle.y ?? 0) * height,
    spacing,
  );
}

export default { demoFor };
