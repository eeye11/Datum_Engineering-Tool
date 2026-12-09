/*
 * ============================================================
 * THE SHARED AXES, TICKS, LABELS AND GRID PAINTER
 * ============================================================
 *
 * ONE painter for the coordinate system a student sees, used by the sketch
 * editor's canvas, the plot editor's preview and - through a coordinate
 * adapter - the placed graph on the main sheet. If those three could draw the
 * same grid differently, the preview would be a promise the sheet might not
 * keep, so they share this file instead of each carrying its own copy.
 *
 * WHAT IT DRAWS, AND WHAT IT WILL NOT
 * -----------------------------------
 * It draws the COORDINATE SYSTEM: minor grid, major grid, the two axes, the
 * origin mark, ticks and tick numbers. Nothing else. Curves, points and
 * editing aids belong to their own painters, and nothing here reaches into
 * them - which is what makes "the grid must not read heavier than the curves"
 * a property of the ordering rather than of a comment.
 *
 * EVERY LAYER IS INDEPENDENT. The order below is minor grid, major grid, axes,
 * origin, ticks, labels - and each is guarded by its own setting. There is no
 * "if the grid is off, skip the axes" anywhere: turning off any one of the ten
 * controls leaves the other nine exactly as they were.
 *
 * ZOOM INDEPENDENCE. Every stroke is `non-scaling-stroke`, and every font size
 * is a fixed document size. Nothing is multiplied by the viewport's scale, so
 * zooming changes how much of the grid is on screen and never how heavy it is.
 *
 * MODEL UNITS ONLY. Everything is computed from `viewport.scaleX/scaleY` and
 * the visible model rectangle. No function here reads a pixel size except
 * `tickLengthPx`, which is a HAND length for a tick mark, not a coordinate.
 */

import {
  formatTick,
  gridRenderable,
  gridValues,
  normaliseGrid,
  tickIntervalFor,
} from "./sketch-grid.js";
import {
  AUXILIARY_FONT_PX,
  CANVAS_BASELINE,
  CANVAS_FONT_STACK,
  MATH_FONT_STACK,
  SECONDARY_FONT_PX,
} from "../typography/canvas-typography.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgElement(name, attributes = {}) {
  if (!globalThis.document) {
    return null;
  }

  const element = globalThis.document.createElementNS(SVG_NS, name);

  Object.entries(attributes).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== "") {
      element.setAttribute(key, String(value));
    }
  });

  return element;
}

/*
 * DASH PATTERNS FOR A GRID STYLE.
 *
 * `null` means solid - the attribute is then omitted rather than set to
 * "none", which is not a valid `stroke-dasharray` value everywhere.
 */
function dashFor(style) {
  if (style === "dashed") {
    return "5 4";
  }

  if (style === "dotted") {
    return "1 3";
  }

  return null;
}

/*
 * The toScreen a caller must supply is a MODEL point -> PIXEL function. That is
 * the only thing this module needs from a viewport, which is what lets the
 * placed graph on the sheet pass its own adapter: it has a transform rather
 * than an editor viewport, and the painter does not care which it is.
 */
function defaultToScreen(viewport) {
  return (point) =>
    typeof viewport?.toScreen === "function"
      ? viewport.toScreen(point)
      : { x: point.x, y: point.y };
}

/* The visible model rectangle a painter draws against. */
function visibleOf(viewport) {
  return (
    viewport?.visible ||
    viewport?.bounds || {
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
    }
  );
}

/*
 * ============================================================
 * DRAW THE COORDINATE SYSTEM INTO `layer`
 * ============================================================
 *
 *   layer      an SVG element to append to
 *   grid       raw settings; normalised here, so a caller may pass a partial
 *   viewport   { visible, scaleX, scaleY, toScreen? }
 *   options    { className, include, skip }
 *
 * `include` restricts the drawing to a subset of layers - the placed-graph
 * path uses it, because a student who asked for the axes in the export usually
 * did not ask for the editor's working grid. `skip` is the inverse and exists
 * for symmetry so a caller can express either preference.
 *
 * Returns { drawn, suppressed } where `suppressed` names the layers that were
 * wanted but are not renderable at this scale - so a caller can say why a grid
 * is missing rather than leaving the student guessing.
 */
export function drawAxesAndGrid(
  layer,
  grid,
  viewport,
  { className = "sketch", include = null, skip = null, toScreen = null, zoom = 1, fontFamily = null, colours = null } = {},
) {
  if (!layer) {
    return { drawn: [], suppressed: [] };
  }

  const settings = normaliseGrid(grid);
  const visible = visibleOf(viewport);

  /*
   * THE CAMERA, READ BEFORE THE GRID DECIDES WHAT IS READABLE.
   *
   * `gridRenderable` answers "are these lines far enough apart to read?" in
   * SCREEN pixels, so it is told the zoom the surface is showing at. It used to
   * be asked at 1:1, which hid a grid that would have been readable once the
   * student zoomed in and never let one come back.
   */
  const view = Number(zoom) > 0 ? Number(zoom) : 1;

  const renderable = gridRenderable(settings, viewport, { zoom: view });

  /*
   * ONE INTERVAL PER AXIS, USED BY EVERY LAYER.
   *
   * The minor grid, the major grid, the ticks and the numbers are all placed at
   * multiples of these two numbers, so a grid line, the tick that marks it and
   * the number beside that tick are at the SAME coordinate. Reading the stored
   * interval directly for one layer and a derived one for another is how a
   * grid came to disagree with its own labels.
   */
  const spanX = visible.xMax - visible.xMin;
  const spanY = visible.yMax - visible.yMin;

  const step = {
    x: tickIntervalFor(spanX, settings.majorX),
    y: tickIntervalFor(spanY, settings.majorY),
  };

  const spacing = {
    x: step.x / settings.minorDivisions,
    y: step.y / settings.minorDivisions,
  };

  const mapPoint = toScreen || defaultToScreen(viewport);

  /*
   * THE CAMERA, AS TEXT SEES IT.
   *
   * Every label this painter emits is CANVAS TEXT: a screen size, placed at a
   * projected point, with the camera's scale divided back out of the glyphs (see
   * `textTransform`). `view` (read above) defaults to 1 - a graph handed no
   * camera (the sketch editor draws a fixed one) draws at 1:1, which is exactly
   * what it did before and is still the right answer.
   */
  const transform = view === 1 ? null : `scale(${Math.round((1 / view) * 1e6) / 1e6})`;

  /*
   * THE SAME RESOLVED-OR-TOKEN RULE FOR TEXT. A tick number and an axis name
   * take their fill from the theme's own text token, so a dark theme's numbers
   * are pale on the charcoal sheet rather than light mode's grey.
   */
  const labelFill = (kind) =>
    typeof palette[kind] === "string" && palette[kind]
      ? palette[kind]
      : kind === "axis"
        ? "var(--datum-axis, rgba(0, 0, 0, 0.58))"
        : "var(--datum-muted, rgba(0, 0, 0, 0.55))";

  /*
   * THE ANCHORED CAMERA COMPENSATION.
   *
   * `translate(anchor) scale(1/zoom)` is the shared `textTransform` applied with
   * the label's own point as the anchor, written out here so this painter stays
   * independent of the renderer's text node. At 1:1 there is no transform.
   */
  const axisTransform = (at) =>
    `translate(${at.x} ${at.y}) scale(${Math.round((1 / view) * 1e6) / 1e6})`;

  const drawn = [];
  const suppressed = [];

  const wanted = (name) => {
    if (Array.isArray(include) && !include.includes(name)) {
      return false;
    }

    if (Array.isArray(skip) && skip.includes(name)) {
      return false;
    }

    return true;
  };

  const push = (element) => {
    if (element) {
      layer.appendChild(element);
    }
  };

  /* One line across the visible rectangle, in model coordinates. */
  /*
   * A LINE CARRIES ITS OWN STROKE, NOT ONLY A CLASS.
   *
   * The editor's canvas styles `sketch-grid-major` from CSS, and the sheet's
   * canvas does not - it paints strokes as ATTRIBUTES and styles only what the
   * renderer emits. Emitting both means one painter serves both surfaces.
   *
   * THE SHEET CANNOT RESOLVE A CSS VARIABLE, SO IT IS TOLD WHICH VALUE.
   *
   * `var(--datum-grid-major)` is the theme's own token and is correct on any
   * surface the DOM paints - the editors included - because the browser
   * resolves it against the element's cascade. A drawing written to a
   * standalone SVG, or read by a test with no stylesheet, has no cascade to
   * resolve it against, so `colours` lets a caller state the resolved values for
   * the active theme instead. Either way each theme's own palette is what is
   * used; nothing here hard-codes a light or a dark value.
   */
  const palette = colours || {};
  const themeStroke = (kind, fallback) =>
    typeof palette[kind] === "string" && palette[kind] ? palette[kind] : fallback;

  const strokeFor = (kind) =>
    kind.startsWith("grid-minor")
      ? themeStroke("minorGrid", "var(--datum-grid-minor, rgba(0, 0, 0, 0.06))")
      : kind.startsWith("grid-major")
        ? themeStroke("majorGrid", "var(--datum-grid-major, rgba(0, 0, 0, 0.13))")
        : themeStroke("axis", "var(--datum-axis, rgba(0, 0, 0, 0.58))");

  const widthFor = (kind) =>
    kind.startsWith("axis") ? 1.4 : 1;

  const line = (from, to, kind, { dash = null, opacity = null } = {}) => {
    const a = mapPoint(from);
    const b = mapPoint(to);

    push(
      createSvgElement("line", {
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        class: `${className}-${kind}`,
        stroke: strokeFor(kind),
        "stroke-width": widthFor(kind),
        "stroke-dasharray": dash,
        "stroke-opacity": opacity === null ? null : opacity,
        "vector-effect": "non-scaling-stroke",
      }),
    );
  };

  /* ---- minor grid ------------------------------------------------------ */
  if (settings.showMinorGrid && wanted("minorGrid")) {
    if (renderable.minor) {
      const dash = dashFor(settings.minorStyle);

      gridValues(visible.xMin, visible.xMax, spacing.x).forEach((value) => {
        line(
          { x: value, y: visible.yMin },
          { x: value, y: visible.yMax },
          "grid-minor",
          { dash, opacity: settings.minorOpacity },
        );
      });

      gridValues(visible.yMin, visible.yMax, spacing.y).forEach((value) => {
        line(
          { x: visible.xMin, y: value },
          { x: visible.xMax, y: value },
          "grid-minor",
          { dash, opacity: settings.minorOpacity },
        );
      });

      drawn.push("minorGrid");
    } else {
      suppressed.push("minorGrid");
    }
  }

  /* ---- major grid ------------------------------------------------------ */
  if (settings.showMajorGrid && wanted("majorGrid")) {
    if (renderable.major) {
      const dash = dashFor(settings.majorStyle);

      gridValues(visible.xMin, visible.xMax, step.x).forEach(
        (value) => {
          line(
            { x: value, y: visible.yMin },
            { x: value, y: visible.yMax },
            "grid-major",
            { dash, opacity: settings.majorOpacity },
          );
        },
      );

      gridValues(visible.yMin, visible.yMax, step.y).forEach(
        (value) => {
          line(
            { x: visible.xMin, y: value },
            { x: visible.xMax, y: value },
            "grid-major",
            { dash, opacity: settings.majorOpacity },
          );
        },
      );

      drawn.push("majorGrid");
    } else {
      suppressed.push("majorGrid");
    }
  }

  /*
   * THE AXES, THROUGH ZERO, AND ONLY WHEN ZERO IS IN VIEW.
   *
   * A graph of y = 2..8 has no y = 0 in it, so its x-axis is not inside the
   * plotting area and is not drawn - rather than being pushed onto an edge,
   * which would claim the value exists there. Its TICKS AND NUMBERS still are
   * drawn, on the nearest edge (see "tick marks" below).
   */
  const xAxisInView = visible.yMin <= 0 && visible.yMax >= 0;
  const yAxisInView = visible.xMin <= 0 && visible.xMax >= 0;

  /*
   * WHERE A TICK STANDS WHEN ITS AXIS IS OUT OF VIEW.
   *
   * The ticks of x are placed along y = 0 when zero is visible, and otherwise
   * along whichever horizontal edge is nearest the values they stand for - the
   * bottom when the range lies above zero, the top when it lies below. That is
   * the axis's honest place here: it would be outside the frame, so its scale
   * is drawn on the frame's edge rather than the value being moved to one.
   */
  const xTickAt = () =>
    xAxisInView ? 0 : visible.yMin > 0 ? visible.yMin : visible.yMax;

  const yTickAt = () =>
    yAxisInView ? 0 : visible.xMin > 0 ? visible.xMin : visible.xMax;

  if (settings.showXAxis && wanted("xAxis")) {
    if (xAxisInView) {
      line({ x: visible.xMin, y: 0 }, { x: visible.xMax, y: 0 }, "axis-x");

      drawn.push("xAxis");
    } else {
      suppressed.push("xAxis");
    }
  }

  if (settings.showYAxis && wanted("yAxis")) {
    if (yAxisInView) {
      line({ x: 0, y: visible.yMin }, { x: 0, y: visible.yMax }, "axis-y");

      drawn.push("yAxis");
    } else {
      suppressed.push("yAxis");
    }
  }

  /* ---- the origin mark ------------------------------------------------- */
  if (settings.showOrigin && wanted("origin") && xAxisInView && yAxisInView) {
    const at = mapPoint({ x: 0, y: 0 });

    const mark = createSvgElement("circle", {
      cx: at.x,
      cy: at.y,
      r: 2.5,
      class: `${className}-origin`,
      fill: strokeFor("axis"),
      stroke: "none",
      "vector-effect": "non-scaling-stroke",
    });

    if (mark) {
      mark.setAttribute("data-origin", "true");
    }

    push(mark);
    drawn.push("origin");
  }

  /*
   * THE SIDE A TICK AND ITS NUMBER STAND ON. `inside`, `outside` and `both`;
   * the marks and the numbers read it from here so they cannot choose
   * differently - an inside x axis once drew 5 px marks INTO the plot while its
   * numbers stayed below, so the axis appeared to hide its own scale.
   */
  const direction = settings.tickDirection;

  /* ---- tick marks ------------------------------------------------------ */
  if (settings.showTicks && wanted("ticks")) {
    const length = settings.tickLengthPx;

    /*
     * A TICK IS A HAND LENGTH, so it is measured in PIXELS from the axis and
     * not in model units.
     */
    /*
     * THE SCREEN DIRECTION OF "TOWARD THE NUMBERS" on each axis.
     *
     * The x numbers hang BELOW a horizontal axis: in the SVG's frame y grows
     * downward, so that is +1. The y numbers sit to the LEFT of a vertical axis,
     * so that is -1 in x. Reading these once, rather than typing a sign into each
     * layer, is what keeps a tick and its number on the same side.
     */
    const towardsNumbers = { x: 1, y: -1 };

    /*
     * THE FAR END OF A TICK, as a signed offset in the axis's own screen
     * direction:
     *
     *   inside   [0, toward]              the side the numbers are on
     *   outside  [0, away]                the side the plot is on
     *   both     [-length/2, +length/2]   either side of the axis line
     *
     * A MARK THAT SITS ON A FRAME EDGE GROWS INWARD ONLY. On an axis that is out
     * of view the mark stands on the nearest edge of the plotting area, and half
     * of an outside tick there would fall off it - so the three directions are
     * the same on that edge, and differ on a real axis.
     */
    const offsetFor = (axis, onEdge) => {
      const toward = towardsNumbers[axis];

      if (onEdge || direction === "inside") {
        return [0, toward * length];
      }

      if (direction === "both") {
        return [(-toward * length) / 2, (toward * length) / 2];
      }

      return [0, -toward * length];
    };

    /*
     * AN AXIS THAT IS NOT IN VIEW STILL NEEDS A MARK ON EVERY TICK, WHERE ITS
     * NUMBERS ARE - so the ticks of a positive-only graph are drawn along its
     * bottom edge rather than disappearing with the axis they belong to.
     */

    if (settings.showXAxis) {
      /* The x tick stands VERTICALLY, so it is a length of screen y. */
      const [from, to] = offsetFor("x", !xAxisInView);

      gridValues(visible.xMin, visible.xMax, step.x).forEach((value) => {
        const at = mapPoint({ x: value, y: xTickAt() });

        push(
          createSvgElement("line", {
            x1: at.x,
            y1: at.y + from,
            x2: at.x,
            y2: at.y + to,
            class: `${className}-tick`,
            stroke: strokeFor("tick"),
            "stroke-width": widthFor("tick"),
            "vector-effect": "non-scaling-stroke",
          }),
        );
      });

      drawn.push("ticks");
    }

    if (settings.showYAxis) {
      /* The y tick stands HORIZONTALLY, so it is a length of screen x. */
      const [from, to] = offsetFor("y", !yAxisInView);

      gridValues(visible.yMin, visible.yMax, step.y).forEach((value) => {
        const at = mapPoint({ x: yTickAt(), y: value });

        push(
          createSvgElement("line", {
            x1: at.x + from,
            y1: at.y,
            x2: at.x + to,
            y2: at.y,
            class: `${className}-tick`,
            stroke: strokeFor("tick"),
            "stroke-width": widthFor("tick"),
            "vector-effect": "non-scaling-stroke",
          }),
        );
      });

      drawn.push("ticks");
    }
  }

  /* ---- numeric tick labels --------------------------------------------- */
  /*
   * INDEPENDENT OF THE MARKS. Numbers can be shown without ticks and ticks
   * without numbers; neither implies the other. Zero is skipped because the
   * origin is drawn as its own mark, and a "0" beside it is noise.
   */
  if (settings.showTickLabels && wanted("tickLabels")) {
    const label = (x, y, text, anchor) => {
      /*
       * A TICK NUMBER IS AUXILIARY CANVAS TEXT - a shared role, at a screen
       * size - not a number chosen here. The node is placed at the projected
       * point and its type divided back out of the camera, so the number reads
       * at 12 px whatever the zoom; its OFFSET (the +14 / -8 handed in by the
       * caller) is deliberately a screen distance for the same reason.
       */
      const element = createSvgElement("text", {
        x,
        y,
        class: `${className}-tick-label`,
        "text-anchor": anchor,
        "dominant-baseline": CANVAS_BASELINE,
        /* A fill attribute, for the same reason the lines have a stroke. */
        fill: labelFill("tick"),
        "font-size": Math.round(AUXILIARY_FONT_PX * view * 1000) / 1000,
        "font-family": fontFamily || CANVAS_FONT_STACK,
        ...(transform ? { transform } : {}),
      });

      if (element) {
        element.textContent = text;
      }

      push(element);
    };

    /*
     * A NUMBER STANDS ON THE SIDE THE TICK DOES NOT FILL.
     *
     * An OUTSIDE tick lies between the axis and its numbers, so the number 14 px
     * below (or 8 px to the left) sits just clear of the tick's far end. An
     * INSIDE tick lies on the plot's side instead, so its number must cross to
     * the axis's OTHER side - otherwise a 5 px mark and a 9 px gap would overlap
     * and the number would lie across the axis it belongs to.
     */

    if (settings.showXAxis) {
      /*
       * OUTSIDE: under the axis, or above a top edge that carries the numbers.
       * INSIDE: on the far side of the axis from the tick.
       */
      const below = direction === "inside"
        ? !(xAxisInView || visible.yMin > 0)
        : xAxisInView || visible.yMin > 0;

      gridValues(visible.xMin, visible.xMax, step.x).forEach((value) => {
        if (value === 0 && xAxisInView && yAxisInView) {
          return;
        }

        const at = mapPoint({ x: value, y: xTickAt() });

        label(at.x, below ? at.y + 14 : at.y - 10, formatTick(value, settings), "middle");
      });
    }

    if (settings.showYAxis) {
      /*
       * OUTSIDE: left of the axis, or right of a left edge that carries them.
       * INSIDE: on the far side of the axis from the tick.
       */
      const toLeft = direction === "inside"
        ? !(yAxisInView || visible.xMin > 0)
        : yAxisInView || visible.xMin > 0;

      gridValues(visible.yMin, visible.yMax, step.y).forEach((value) => {
        if (value === 0 && xAxisInView && yAxisInView) {
          return;
        }

        const at = mapPoint({ x: yTickAt(), y: value });

        label(
          toLeft ? at.x - 8 : at.x + 8,
          at.y + 4,
          formatTick(value, settings),
          toLeft ? "end" : "start",
        );
      });
    }

    drawn.push("tickLabels");
  }

  /* ---- axis labels ------------------------------------------------------ */
  /*
   * AN AXIS NAME SITS INSIDE THE PLOT, JUST BACK FROM THE END OF ITS AXIS, so
   * it is never clipped by the frame and never collides with the tick numbers
   * - which hang the OTHER side of the axis. The name follows its axis when the
   * axis is out of view: the x name goes to the horizontal edge that carries
   * the numbers, and the y name to the vertical one.
   */
  if (settings.showAxisLabels && wanted("axisLabels")) {
    if (settings.showXAxis && String(settings.xAxisLabel ?? "").trim()) {
      const at = mapPoint({ x: visible.xMax, y: xTickAt() });
      const below = xAxisInView || visible.yMin > 0;
      const anchorAt = { x: at.x - 4, y: below ? at.y - 6 : at.y + 12 };

      const element = createSvgElement("text", {
        x: anchorAt.x,
        y: anchorAt.y,
        class: `${className}-axis-label`,
        "text-anchor": "end",
        "dominant-baseline": CANVAS_BASELINE,
        fill: labelFill("axis"),
        "font-size": Math.round(SECONDARY_FONT_PX * view * 1000) / 1000,
        "font-style": "italic",
        "font-family": MATH_FONT_STACK,
        ...(axisTransform ? { transform: axisTransform(anchorAt) } : {}),
      });

      if (element) {
        element.textContent = settings.xAxisLabel;
      }

      push(element);
    }

    if (settings.showYAxis && String(settings.yAxisLabel ?? "").trim()) {
      const at = mapPoint({ x: yTickAt(), y: visible.yMax });
      const toLeft = yAxisInView || visible.xMin > 0;
      const anchorAt = { x: toLeft ? at.x + 8 : at.x - 8, y: at.y + 4 };

      const element = createSvgElement("text", {
        x: anchorAt.x,
        y: anchorAt.y,
        class: `${className}-axis-label`,
        "text-anchor": toLeft ? "start" : "end",
        "dominant-baseline": CANVAS_BASELINE,
        fill: labelFill("axis"),
        "font-size": Math.round(SECONDARY_FONT_PX * view * 1000) / 1000,
        "font-style": "italic",
        "font-family": MATH_FONT_STACK,
        ...(axisTransform ? { transform: axisTransform(anchorAt) } : {}),
      });

      if (element) {
        element.textContent = settings.yAxisLabel;
      }

      push(element);
    }

    drawn.push("axisLabels");
  }

  return { drawn, suppressed };
}

/*
 * THE LAYERS A PLACED GRAPH PUTS IN ITS FINAL DRAWING.
 *
 * `includeInOutput` decides whether the coordinate system is geometry the
 * student wants on the sheet, and the individual preview toggles stay exactly
 * as they are - so hiding the grid to inspect a curve never removes it from
 * the export, and including the axes never forces the working grid in.
 */
export const OUTPUT_LAYERS = Object.freeze([
  "xAxis",
  "yAxis",
  "origin",
  "majorGrid",
  "minorGrid",
  "ticks",
  "tickLabels",
  "axisLabels",
]);

export default {
  OUTPUT_LAYERS,
  drawAxesAndGrid,
};
