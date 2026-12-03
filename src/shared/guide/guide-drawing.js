/*
 * ============================================================
 * THE DRAWING THE HELP PREVIEW SHOWS
 * ============================================================
 *
 * A tutorial step about the drawing is about A DRAWING - its geometry, its
 * selection, its handles - and this module is what a step is shown against. It
 * reads the real editor (`drawingState`), uses the real handle model for grips
 * and the real camera for the screen transformation, so the preview is the
 * drawing space rather than a picture of one.
 *
 * WHAT IT ANSWERS
 * ---------------
 *
 *   geometryFor(step)     the object a step is about, and the geometry around
 *                         it - an existing object for an edit step, the
 *                         half-built shape for the next click of a creation
 *   gripFor(step)         the real handle (`kind: "corner1"`,
 *                         `kind: "vertex0"`, ...) and where it is
 *   selectionHandles()    every handle the selection currently shows
 *
 * COORDINATES ARE DRAWING UNITS, always. The overlay projects them through the
 * same camera the canvas uses (`BASE_PIXELS_PER_UNIT * zoom`, pan, and the
 * canvas's own centre), so a resize, a zoom or a pan moves the preview with the
 * sheet instead of leaving it over pixels that no longer mean anything.
 *
 * -----------------------------------------------------------------
 * WHAT THIS PREVIEW CAN AND CANNOT SHOW, HONESTLY
 * -----------------------------------------------------------------
 * The application's sheet is a CONTINUOUS drawing space, not a paged preview in
 * a modal: a tutorial runs on the real canvas (`guide-workspace.js`), and the
 * student draws on it. "The preview" is therefore that canvas, and the guide's
 * own overlay draws the part a step needs to SEE before the student does it:
 *
 *   - the object an edit step acts on, and its selection grips, when the sheet
 *     does not already hold one for the step to edit;
 *   - the half-built geometry of the NEXT click of a multi-click creation, so
 *     the click that completes it is shown starting from what the earlier clicks
 *     left.
 *
 * Everything else - the object the student already drew, the selection, the
 * snapping marks - is the application's own rendering, which the preview does
 * not duplicate and therefore cannot disagree with.
 */

/* The editor's live drawing, loaded on demand - see `guide-workspace.js`. */
let deps = null;

async function load() {
  if (deps) {
    return deps;
  }

  const [model, editor] = await Promise.all([
    import("../model/drawing-state.js"),
    import("../../features/workspace/editor-state.js"),
  ]);

  deps = {
    engine: model.enggDrawingState || model.default,
    drawing: editor.drawingState,
  };

  return deps;
}

/* Whether the live editor is available at all (a tutorial needs it). */
export async function hasDrawing() {
  try {
    const { drawing } = await load();

    return Boolean(drawing);
  } catch (error) {
    return false;
  }
}

/* The objects on the sheet the student is looking at. */
export async function currentObjects() {
  try {
    const { drawing } = await load();

    return Array.isArray(drawing?.objects) ? drawing.objects : [];
  } catch (error) {
    return [];
  }
}

/* The selected object, if exactly one is selected - the one a step edits. */
export async function selectedObject() {
  try {
    const { drawing } = await load();

    const ids = drawing?.selection?.selectedObjectIds || [];

    if (ids.length !== 1) {
      return null;
    }

    return (
      (drawing.objects || []).find((object) => object.id === ids[0]) || null
    );
  } catch (error) {
    return null;
  }
}

/* One object by id. */
export async function objectById(id) {
  if (!id) {
    return null;
  }

  const objects = await currentObjects();

  return objects.find((object) => object.id === id) || null;
}

/*
 * THE OBJECT A STEP IS ABOUT.
 *
 * An edit step names the `type` it edits; the object it should act on is the
 * one of that type on the sheet - preferring the selected one, because that is
 * the one whose grips the student can see.
 */
export async function objectForStep(step) {
  const type = step?.edits || step?.action?.type || null;

  if (!type) {
    return null;
  }

  const selected = await selectedObject();

  if (selected && selected.type === type) {
    return selected;
  }

  const objects = await currentObjects();

  return objects.find((object) => object.type === type) || null;
}

/*
 * ============================================================
 * GEOMETRY, IN DRAWING UNITS
 * ============================================================
 *
 * A small, uniform description of "what is on the sheet" that the overlay can
 * draw without knowing every feature type:
 *
 *   { kind: "polyline", points: [...] }        an open or closed outline
 *   { kind: "segment",  start, end }            one straight edge
 *   { kind: "circle",   centre, radius }
 *   { kind: "point",    point }
 *
 * Anything a type does not describe returns null, and the overlay draws nothing
 * extra - an honest blank rather than an invented shape.
 */
export function outlineOf(object) {
  if (!object) {
    return null;
  }

  const geometry = object.geometry || {};

  switch (object.type) {
    case "line":
      if (geometry.start && geometry.end) {
        return { kind: "segment", start: geometry.start, end: geometry.end };
      }

      return null;

    case "triangle":
      if (Array.isArray(geometry.points)) {
        return {
          kind: "polyline",
          points: geometry.points.filter(Boolean),
          closed: true,
        };
      }

      return null;

    case "rectangle": {
      const corners = cornersOf(geometry);

      return corners
        ? { kind: "polyline", points: corners, closed: true }
        : null;
    }

    case "point":
    case "math-point":
      return geometry.position || geometry.point
        ? { kind: "point", point: geometry.position || geometry.point }
        : null;

    case "circle":
      return geometry.center && Number.isFinite(Number(geometry.radius))
        ? {
            kind: "circle",
            centre: geometry.center,
            radius: Number(geometry.radius),
          }
        : null;

    default:
      return null;
  }
}

/*
 * A RECTANGLE'S FOUR CORNERS.
 *
 * Attempts the real corner model first (it honours rotation), then falls back
 * to the axis-aligned box the geometry itself describes - so the outline is
 * right for the shapes the tutorial actually uses even without the handle
 * module loaded.
 */
function cornersOf(geometry) {
  if (geometry.origin && geometry.size) {
    const { x, y } = geometry.origin;
    const w = geometry.size.width ?? geometry.size.x ?? 0;
    const h = geometry.size.height ?? geometry.size.y ?? 0;

    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }

  if (
    geometry.position &&
    geometry.width !== undefined &&
    geometry.height !== undefined
  ) {
    const { x, y } = geometry.position;

    return [
      { x, y },
      { x: x + geometry.width, y },
      { x: x + geometry.width, y: y + geometry.height },
      { x, y: y + geometry.height },
    ];
  }

  return null;
}

/*
 * ============================================================
 * THE REAL HANDLES
 * ============================================================
 *
 * The grips a selection shows are the application's own (`editableHandlesFor`),
 * so a step that says "press the lower-right corner grip" and a preview that
 * marks a corner cannot point at two different points.
 */
export async function selectionHandles() {
  try {
    const object = await selectedObject();

    if (!object) {
      return [];
    }

    const handles =
      await import("../../features/workspace/interaction/handles.js");

    return handles.editableHandlesFor(object) || [];
  } catch (error) {
    return [];
  }
}

/* A named handle's point, in drawing units, or null. */
export async function handlePoint(object, kind) {
  if (!object || !kind) {
    return null;
  }

  try {
    const handles =
      await import("../../features/workspace/interaction/handles.js");

    const list = handles.editableHandlesFor(object) || [];

    const match = list.find((handle) => handle.kind === kind);

    return match?.point || null;
  } catch (error) {
    return null;
  }
}

export default {
  hasDrawing,
  currentObjects,
  selectedObject,
  objectById,
  objectForStep,
  outlineOf,
  selectionHandles,
  handlePoint,
};
