/*
 * ============================================================
 * THE ACTIVE TUTORIAL
 * ============================================================
 *
 * A tutorial is its own view over the drawing: a compact header, one
 * instruction, and a one-time visual guide that points at the real control the
 * student must use. The student performs the action; the tutorial validates it
 * and moves on by itself.
 *
 * THE FOUR PARTS
 * --------------
 *
 *   header     the tutorial's name, "Step 2 of 6", a progress bar, the device
 *              dropdown and Cancel - and nothing else
 *   panel      one step: its title, its instruction for the chosen device, a
 *              short "your turn" line, and any correction
 *   guide      a pointer that travels ONCE to the target and then stops,
 *              leaving the target outlined
 *   spotlight  the surrounding workspace dimmed, with the target left at full
 *              brightness
 *
 * THERE IS NO NEXT BUTTON BETWEEN STEPS. A step is left when its action is
 * done, and only then. The single exception is the last step, which offers
 * Done after its action succeeds - so the student decides when to leave.
 *
 * THE POINTER GUIDES; IT NEVER ACTS.
 * --------------------------------
 * It cannot click, tap, drag, arm a tool, create an object or change a
 * property. Every part of this overlay is `pointer-events: none` except the
 * header and the panel, so the real control underneath is what the student
 * presses - and the demonstration is a moving mark, not an automation.
 *
 * WHY THE GUIDANCE HAPPENS ONCE
 * -----------------------------
 * A loop that repeats forever competes with the instruction and turns a lesson
 * into a distraction. One pass draws the eye to the target; the outline that
 * stays behind says "here it is" for as long as the step lasts.
 *
 * IT IS MEASURED, NOT GUESSED
 * ---------------------------
 * A target is a real element in the running application, found by the same ids
 * the toolbar and the menu bar already use, and measured with
 * `getBoundingClientRect`. Nothing is placed at a fixed coordinate, so the
 * highlight is right at any window size, panel width and zoom.
 */

import {
  deviceSelectHtml,
  currentMode,
  onModeChange,
  optionFor,
} from "./guide-device.js";
import { instructionFor, taskFor, gestureLabel } from "./guide-wording.js";
import { demoFor } from "./guide-demo.js";
import {
  findTarget,
  containerFor,
  revealTarget,
  ensureStepState,
  isLaidOut,
  targetKey,
  missingFor,
  emptyTarget,
} from "./guide-targets.js";
import {
  objectForStep,
  outlineOf,
  currentObjects,
  handlePoint,
  selectionHandles,
} from "./guide-drawing.js";

/*
 * How long the pointer's arrival emphasis lasts, once. It is shorter than the
 * pulse the sheet plays so the two read as one gesture rather than two effects.
 */
const POINTER_TRAVEL_MS = 420;

/*
 * How often the action is checked. Polling is deliberate: the checks read the
 * model, and the model has no single "something changed" event that covers an
 * armed tool, a property edit and a new object alike. A short interval against
 * in-memory state is cheaper and far less fragile than subscribing to five
 * subsystems, and it stops dead when the tutorial does.
 *
 * IT IS SHORT BECAUSE IT IS THE LATENCY THE STUDENT FEELS. However quickly the
 * check itself runs, a step cannot be recognised before the next poll - so this
 * interval is the floor on "I did it ... did it notice?". Reading a handful of
 * fields from in-memory state is trivial work, and the interval is cleared the
 * moment the step completes.
 */
const ACTION_POLL_MS = 80;

/*
 * How long a completed step is shown before the next one appears.
 *
 * Long enough to read the tick that confirms the step and to see the change on
 * the sheet, short enough that it does not feel like waiting. It is a pause, not
 * a timeout: nothing is being loaded, so it does not need to be generous.
 */
const ADVANCE_DELAY_MS = 260;

/*
 * ============================================================
 * WHERE A DEMONSTRATION HAPPENS - IN DRAWING COORDINATES
 * ============================================================
 *
 * A canvas step is not a control on a toolbar: it is a piece of WORK at a place
 * on the sheet, and the guide has to show WHERE and HOW BIG before the student
 * can repeat it. That place is stored on the step as drawing coordinates (see
 * `guide-demo.js`), and is turned into screen pixels here through the SAME
 * camera the canvas itself uses:
 *
 *     screen.x = width / 2 + (x - panX) * k
 *     screen.y = height / 2 - (y - panY) * k
 *     k = BASE_PIXELS_PER_UNIT * zoom
 *
 * Nothing is hard-coded: the rect is measured after every layout change, so a
 * resize, a zoom or a pan moves the demonstrated path with the sheet instead of
 * leaving it pointing at pixels that no longer mean anything.
 */

/* The camera's own dimensions, read from the element that draws it. */
function canvasFrame() {
  const canvas = document.querySelector(".drawing-canvas");

  if (!canvas) {
    return null;
  }

  const rect = canvas.getBoundingClientRect();

  if (!rect.width || !rect.height) {
    return null;
  }

  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/* The live camera and the pixels-per-drawing-unit ratio. */
async function cameraOf() {
  try {
    const [model, editor] = await Promise.all([
      import("../model/drawing-state.js"),
      import("../../features/workspace/editor-state.js"),
    ]);

    const engine = model.enggDrawingState || model.default;

    const drawing = editor.drawingState;

    if (!drawing?.camera) {
      return null;
    }

    const perUnit = engine.BASE_PIXELS_PER_UNIT || 3.6;

    return {
      zoom: drawing.camera.zoom || 1,
      panX: drawing.camera.panX || 0,
      panY: drawing.camera.panY || 0,
      perUnit,
      grid: drawing.grid || {},
    };
  } catch (error) {
    return null;
  }
}

/*
 * THE VIEW `guide-demo.js` BUILDS A DEMONSTRATION FROM.
 *
 * The centre of the canvas in DRAWING coordinates, and how many drawing units
 * it spans - both from the camera, so the demonstration is sized in the units
 * the student is actually drawing in. The grid spacing is the one the sheet
 * snaps to, so the demonstrated points land on the same lattice a real drag
 * would.
 */
function demoView(frame, camera) {
  const scale = camera.perUnit * camera.zoom;

  const width = frame.width / scale;
  const height = frame.height / scale;

  const spacing = camera.grid?.snapToGrid === false ? 0 : camera.grid?.spacing;

  return {
    centre: { x: camera.panX, y: camera.panY },
    units: { width, height },
    spacing: Number.isFinite(Number(spacing)) && Number(spacing) > 0 ? Number(spacing) : 0,
  };
}

/* A drawing point, in viewport pixels. */
function toScreen(point, frame, camera) {
  const scale = camera.perUnit * camera.zoom;

  return {
    x: frame.left + frame.width / 2 + (point.x - camera.panX) * scale,
    y: frame.top + frame.height / 2 - (point.y - camera.panY) * scale,
  };
}

/*
 * ============================================================
 * FINDING A TARGET
 * ============================================================
 *
 * The lookup itself lives in `guide-targets.js`, so the overlay, the restriction
 * and the tests all resolve a step's target the same way. What remains here is
 * the part that must run against the OVERLAY's own layout: measuring, measuring
 * again after a reveal, and reporting a target that genuinely cannot be found.
 */

/*
 * THE CONTROL THAT STANDS FOR A TARGET THAT IS NOT ON SCREEN.
 *
 * Some steps point at an element that only exists when something is open: a
 * tool button inside a collapsed group, a Features row before anything is
 * selected, a menu command that is not drawn. Highlighting "the canvas" for
 * those is wrong - the drawing area lies UNDER the menu bar, so the ring lands
 * on the menu row and a step about a tool appears to point at Help.
 *
 * So each kind of target has a CONTAINER that genuinely holds it, and that is
 * what is outlined when the exact control cannot be found. The instruction
 * still says what to do; the ring says where to look for it. The container is
 * never presented as the target: `guide-targets.js` records the miss, and the
 * panel says the control could not be found.
 */
function fallbackTarget(target) {
  return containerFor(target);
}

/*
 * A target's rectangle, in viewport coordinates.
 *
 * A hidden element measures as a zero box, which would put the ring in the
 * corner of the screen, so an element that is not laid out is treated as
 * missing and the caller falls back.
 */
function rectOf(element) {
  if (!element || typeof element.getBoundingClientRect !== "function") {
    return null;
  }

  if (!isLaidOut(element)) {
    return null;
  }

  const rect = element.getBoundingClientRect();

  if (!rect) {
    return null;
  }

  /*
   * NOTHING IS MEASURED OFF-SCREEN EITHER. A control scrolled out of its panel
   * is made visible by `holeForStep` before it is measured, so finding it here
   * means it really is on the page; one that is still entirely above or below
   * the viewport is reported as missing rather than ringed where nobody looks.
   */
  if (rect.bottom < 0 || rect.top > window.innerHeight) {
    return null;
  }

  return rect;
}

/* The pad a ring would use if nothing were in its way. */
const DEFAULT_PAD = 6;

/*
 * GROW A RECTANGLE - BUT NEVER ONTO ITS NEIGHBOURS.
 *
 * The pad is what makes the ring read as sitting AROUND the control rather than
 * on it, so a few pixels are wanted. The menu bar and the toolset strip are
 * tightly packed, though: a 6px pad around one label reaches into the next one,
 * and a step about "the menu bar" appeared to be pointing at Tools.
 *
 * So the padding shrinks to fit the gap that is actually there. The ring still
 * hugs the control it names, and it cannot be read as naming the one beside it.
 */
function inflate(rect, by = DEFAULT_PAD) {
  const pad = Math.max(1, Math.min(by, roomAround(rect)));

  return {
    left: rect.left - pad,
    top: rect.top - pad,
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
    right: rect.right + pad,
    bottom: rect.bottom + pad,
  };
}

/*
 * THE CLEARANCE AROUND A RECT, as half the smallest gap to a sibling control.
 *
 * Half, because the pad grows on ONE side and the neighbour's own edge is
 * on the other - a pad equal to the whole gap would meet it exactly, and a
 * pixel of rounding would overlap it.
 */
function roomAround(rect) {
  const siblings = document.querySelectorAll(
    ".datum-menu-label, .drawing-category, .drawing-tool, .datum-menu-item",
  );

  let room = Infinity;

  siblings.forEach((sibling) => {
    const other = sibling.getBoundingClientRect();

    if (!other.width || !other.height) {
      return;
    }

    /* Itself, and anything containing or contained by it, is not a neighbour. */
    if (
      (other.left <= rect.left && other.right >= rect.right &&
        other.top <= rect.top && other.bottom >= rect.bottom) ||
      (rect.left <= other.left && rect.right >= other.right &&
        rect.top <= other.top && rect.bottom >= other.bottom)
    ) {
      return;
    }

    /* The gap on each axis; only an overlap on the OTHER axis makes it a
       neighbour worth respecting. */
    const overlapsVertically = other.top < rect.bottom && other.bottom > rect.top;
    const overlapsHorizontally = other.left < rect.right && other.right > rect.left;

    if (overlapsVertically) {
      room = Math.min(room, Math.abs(other.left - rect.right), Math.abs(rect.left - other.right));
    }

    if (overlapsHorizontally) {
      room = Math.min(room, Math.abs(other.top - rect.bottom), Math.abs(rect.top - other.bottom));
    }
  });

  return Number.isFinite(room) ? Math.floor(room / 2) : DEFAULT_PAD;
}

/*
 * ============================================================
 * THE OVERLAY'S PIECES
 * ============================================================
 */
let overlay = null;
let scrim = null;
let ring = null;
let header = null;
let panel = null;
let pointer = null;
let liveRegion = null;

let tutorial = null;
let stepIndex = 0;
let currentStep = null;
let handlers = {};

/*
 * THE STATE OF THE STEP BEING SHOWN.
 *
 *   "pending"  the action is outstanding
 *   "done"     the student performed it, and the step is leaving
 *
 * `advancing` is the guard that makes one action advance ONE step. A poll can
 * fire twice before a re-render, and a completed step must not be processed
 * twice - so the flag is set before anything asynchronous happens and is only
 * cleared when the next step has been rendered.
 */
let stepState = { status: "pending", baseline: null, feedback: null };
let advancing = false;

let actionTimer = null;
let advanceTimer = null;

let resizeObserver = null;
let unsubscribeMode = null;

/*
 * THE RECTANGLE LAST DRAWN, so a layout notification that changes nothing can
 * be ignored - see `onLayoutChange`. It is cleared whenever a step is rendered,
 * because a new step always needs its own first measurement.
 */
let lastHole = null;

/*
 * A LAYOUT REDRAW ALREADY SCHEDULED. A resize can fire dozens of times a
 * second and a panel scroll once per notch; the flag makes them ONE redraw per
 * frame instead of a queue of them fighting each other.
 */
let layoutPending = false;

/* The canvas demonstration: its own layer, its own timers, its own geometry. */
let demoLayer = null;
let demoTimers = [];
let demoRun = 0;

function totalSteps() {
  return tutorial?.steps?.length || 0;
}

function isFinalStep() {
  return stepIndex === totalSteps() - 1;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* The current device mode, read through one function so it cannot drift. */
function mode() {
  return currentMode();
}

/* The step's instruction, worded for the device in hand. */
function stepText(step) {
  return instructionFor(step?.text || "", mode(), step);
}

function stepTask(step) {
  return taskFor(step, mode());
}

/*
 * ============================================================
 * THE TUTORIAL IS ALREADY OPEN, SO HELP IS NEVER THE TARGET
 * ============================================================
 *
 * The route into a tutorial is Help -> User Guide -> section -> tutorial, so by
 * the time its steps run the door has already been walked through. A step that
 * points at (or hands the first press to) the Help label sends the student back
 * to the menu they just left, and every tutorial used to begin with one.
 *
 * The authored table no longer contains such a step (see `guide-content.js`),
 * and this is the runtime half of the same rule: whatever arrives, a Help menu
 * target is replaced by the first step's own real control, so a stale or future
 * definition cannot reintroduce the highlight.
 */
function isHelpMenuTarget(target) {
  if (!target) {
    return false;
  }

  if (target.kind === "menu") {
    return /^(help|user-?guide)$/i.test(String(target.id || ""));
  }

  return /^menu(-label)?-(help|user-?guide)$/i.test(String(target.helpTarget || ""));
}

function tutorialStep(index) {
  const step = tutorial?.steps?.[index] || null;

  if (!step || !isHelpMenuTarget(step.target)) {
    return step;
  }

  const replacement = (tutorial.steps || []).find(
    (candidate) => candidate !== step && candidate?.target && !isHelpMenuTarget(candidate.target),
  );

  return replacement ? { ...step, target: replacement.target } : step;
}

/*
 * ============================================================
 * THE SPOTLIGHT
 * ============================================================
 *
 * Four strips around the target leave a genuine hole, so the control is at full
 * brightness and the student can see exactly what the instruction means. A
 * single `box-shadow: 0 0 0 9999px` ring would darken the target too, which
 * defeats the point.
 */
function applyScrim(hole) {
  const { left, top, right, bottom } = hole;

  scrim.querySelector("[data-scrim-top]").style.cssText =
    `left:0;top:0;width:100%;height:${Math.max(0, top)}px;`;

  scrim.querySelector("[data-scrim-bottom]").style.cssText =
    `left:0;top:${bottom}px;width:100%;bottom:0;`;

  scrim.querySelector("[data-scrim-left]").style.cssText =
    `left:0;top:${top}px;width:${Math.max(0, left)}px;height:${Math.max(0, bottom - top)}px;`;

  scrim.querySelector("[data-scrim-right]").style.cssText =
    `left:${right}px;top:${top}px;right:0;height:${Math.max(0, bottom - top)}px;`;
}

function applyRing(hole) {
  ring.style.left = `${hole.left}px`;
  ring.style.top = `${hole.top}px`;
  ring.style.width = `${hole.width}px`;
  ring.style.height = `${hole.height}px`;
}

/* The viewport rectangle of an element, or null when it has no box. */
function roundOf(element) {
  const rect = element?.getBoundingClientRect?.();

  return rect && (rect.width || rect.height)
    ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
    : null;
}

/*
 * ============================================================
 * WHERE THE PANEL SITS
 * ============================================================
 *
 * The instruction panel belongs along the TOP edge of the workspace - above the
 * drawing, beside the header - because that is the one strip of the window that
 * is never the thing being pointed at. It is centred there, and clamped inside
 * the viewport so it cannot be pushed off either edge.
 *
 * When the target IS in that top strip (a menu label, a toolset button), the
 * panel moves to just below it rather than covering it - the one case where the
 * "always at the top" rule would hide the very control being taught.
 */
function placePanel(hole) {
  const margin = 16;

  panel.style.left = "-9999px";
  panel.style.top = `${margin}px`;

  const size = panel.getBoundingClientRect();

  const panelWidth = size.width || 420;
  const panelHeight = size.height || 160;

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  const headerRect = header?.getBoundingClientRect();

  /*
   * THE PANEL SITS DIRECTLY UNDER THE HEADER BAR - AND UNDER THE MENU ROW.
   *
   * That strip is the one place in the window that is never the thing being
   * pointed at - the canvas is below it and the tools are at the sides - so the
   * panel lives there by default. Two rows are excluded rather than one: the
   * tutorial header, and the application's own menu/toolset rail beneath it,
   * which a step about "the toolbar" is pointing INTO. When the target itself
   * is in that strip the panel moves below or above it instead.
   */
  const rail =
    document.querySelector(".drawing-top-rail") ||
    document.querySelector(".drawing-menu-controls-bar");

  const railBottom = rail?.getBoundingClientRect?.().bottom || 0;

  const topBand = Math.max(
    margin,
    Math.round(Math.max(headerRect?.bottom || 0, railBottom)) + 10,
  );

  const overlapsTopBand =
    hole.top < topBand + panelHeight + margin &&
    hole.bottom > topBand &&
    hole.left < viewportWidth &&
    hole.right > 0;

  /*
   * A CANVAS STEP MUST NOT COVER THE SHEET.
   *
   * A step about the drawing area asks the student to DRAG on it, and a panel
   * floating in the top band of the canvas would swallow exactly the gesture it
   * is teaching - the press would land on the panel and the drawing step would
   * read as "no rectangle was made". So a canvas step keeps its instruction in
   * the HEADER's band, above the drawing, and never over it.
   */
  const targetIsCanvas = currentStep?.target?.kind === "canvas";

  let left = viewportWidth / 2 - panelWidth / 2;
  let top = topBand;

  /* The top of the sheet, measured, so the panel can be held above it. */
  const canvasTop = targetIsCanvas
    ? roundOf(document.querySelector(".drawing-canvas"))?.top
    : null;

  if (targetIsCanvas && Number.isFinite(canvasTop)) {
    /*
     * ABOVE THE SHEET IF IT FITS, otherwise just inside its top edge - never
     * across the middle of it, which is where the demonstration and the
     * student's own drag happen.
     */
    top = canvasTop - panelHeight - margin;

    if (top < topBand) {
      top = Math.max(topBand, canvasTop + margin);
    }
  }

  if (overlapsTopBand && !targetIsCanvas && hole.top < topBand + panelHeight + margin) {
    /*
     * THE TARGET IS IN THAT STRIP. The panel goes BELOW it, on the other side of
     * the target from the top of the window - which is always where there is
     * room, because the drawing is beneath everything.
     */
    top = hole.bottom + margin;
  }

  /* A target under the panel is never left covered: the panel moves down. */
  const wouldCover =
    !targetIsCanvas &&
    top < hole.bottom &&
    top + panelHeight > hole.top &&
    left < hole.right &&
    left + panelWidth > hole.left;

  if (wouldCover) {
    const below = hole.bottom + margin;

    if (below + panelHeight < viewportHeight - margin) {
      top = below;
    }
  }

  left = Math.min(Math.max(margin, left), viewportWidth - panelWidth - margin);
  top = Math.min(Math.max(margin, top), viewportHeight - panelHeight - margin);

  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

/*
 * ============================================================
 * THE VISUAL GUIDE
 * ============================================================
 *
 * A pointer that travels once from the instruction panel to the target, then
 * stops and stays put. Its SHAPE says which device is in hand: an angled arrow
 * with a halo around its tip for a mouse, a fingertip with a contact halo for a
 * touchscreen.
 *
 * IT IS A HELP CURSOR, NOT THE STUDENT'S POINTER, and it is drawn so nobody
 * confuses the two: academic gold on a dark green outline, a thin ringed halo
 * around the tip that is empty in the middle, and one brief emphasis on arrival.
 * The real pointer is left entirely alone - this marks never move it.
 *
 * WHICH WAY THE TIP POINTS MATTERS. The mark is placed so its TIP sits on the
 * target, not its middle: a help cursor whose point is over the button names
 * the button, and one whose centre is over the button names nothing. The tip
 * offset is declared here, in one place, and the sheet uses the same numbers.
 *
 * IT RUNS ONCE. There is no interval and no loop - `guideOnce` is called when a
 * step appears and when the layout changes, and nothing repeats it.
 */

/* Where the tip sits inside the mark, in mark pixels, per device. */
const POINTER_TIP = { laptop: 5, touch: 17 };

/* The mark's box, in pixels. Kept in step with `.datum-tutorial-pointer-dot`. */
const POINTER_SIZE = { laptop: 34, touch: 42 };

function pointerMarkup(modeName) {
  const touch = modeName === "touch";

  /*
   * THE HALO IS A SEPARATE ELEMENT from the arrow so it can stay circular and
   * centred on the tip while the arrow itself is angled - one SVG would have to
   * rotate the ring with the cursor, which no help cursor does.
   */
  const halo = `<span class="datum-tutorial-pointer-halo" aria-hidden="true"></span>`;

  return `
    <span class="datum-tutorial-pointer-trail" aria-hidden="true"></span>
    ${halo}
    <span class="datum-tutorial-pointer-dot" aria-hidden="true">
      ${
        touch
          ? /* A fingertip, angled like a stylus, pointing down-right. */
            `<svg viewBox="0 0 24 24" width="42" height="42" focusable="false">
               <g transform="rotate(-18 12 12)">
                 <path d="M12 3.4c2.4 0 4.2 1.9 4.2 4.3v6.1a4.2 4.2 0 0 1-8.4 0V7.7c0-2.4 1.8-4.3 4.2-4.3z"
                   fill="none" stroke="var(--datum-tutorial-pointer-outline)" stroke-width="2.9" stroke-linejoin="round"/>
                 <path d="M12 3.4c2.4 0 4.2 1.9 4.2 4.3v6.1a4.2 4.2 0 0 1-8.4 0V7.7c0-2.4 1.8-4.3 4.2-4.3z"
                   fill="currentColor" stroke="#FFFFFF" stroke-width=".8"/>
                 <circle cx="12" cy="19.4" r="2.1" fill="currentColor" stroke="#FFFFFF" stroke-width=".6"/>
               </g>
             </svg>`
          : /* An arrow cursor, angled the way a pointer is held, tip at 3,3. */
            `<svg viewBox="0 0 24 24" width="34" height="34" focusable="false">
               <path d="M3 3l6.6 17.2 2.5-6.7 6.7-2.5z"
                 fill="none" stroke="var(--datum-tutorial-pointer-outline)"
                 stroke-width="2.4" stroke-linejoin="round"/>
               <path d="M3 3l6.6 17.2 2.5-6.7 6.7-2.5z" fill="currentColor"
                 stroke="#FFFFFF" stroke-width=".7" stroke-linejoin="round"/>
               <path d="M5.4 6.2L8.5 14.3" fill="none" stroke="var(--datum-tutorial-pointer-outline)"
                 stroke-width="1" stroke-linecap="round" opacity=".4"/>
             </svg>`
      }
    </span>
  `;
}

/*
 * DRAW THE GUIDE FOR ONE STEP.
 *
 * THE MARK TRAVELS. It starts where it finished the previous step - so the
 * student watches one pointer move around the interface, the way a person's
 * runs - and eases to the new target's centre, overshooting nothing, then
 * stops. Only the very first step of a tutorial has no previous position to
 * come from, and that one starts at the instruction panel.
 *
 * IT IS ANIMATED BY SCRIPT, NOT BY A CSS TRANSITION. A transition on
 * `left`/`top` starts whenever the value changes, so a step change during a
 * journey would race the previous transition and the distance would be walked
 * at the wrong speed. One frame loop, cancelled by `pointerRun`, gives one
 * journey, at one pace, with one end - and lets the arrival be announced from
 * the same place the movement ends.
 */

/*
 * WHERE THE MARK IS RIGHT NOW, in viewport pixels, or null before the first
 * journey. Every journey starts from here; every journey ends by writing here.
 */
let pointerAt = null;

/* Identifies the current journey; an older frame loop sees a different run. */
let pointerRun = 0;

function guideOnce(hole, { animate = true } = {}) {
  if (!pointer) {
    return;
  }

  const run = (pointerRun += 1);

  const device = mode();

  /*
   * THE MARK IS ONLY REBUILT WHEN THE DEVICE CHANGED. Re-running `innerHTML`
   * on every step would replace the node the frame loop is moving - and would
   * drop its opacity classes, which is what made the mark appear to fade in at
   * each destination rather than fly to it.
   */
  const deviceChanged = pointer.dataset.mode !== device;

  pointer.dataset.mode = device;

  if (!pointer.firstElementChild || deviceChanged) {
    pointer.innerHTML = pointerMarkup(device);
  }

  const shape = markGeometry(device);

  pointer.style.setProperty("--datum-tutorial-tip-x", `${shape.offset}px`);
  pointer.style.setProperty("--datum-tutorial-tip-y", `${shape.offset}px`);

  const panelRect = panel.getBoundingClientRect();

  const centre = {
    x: hole.left + hole.width / 2,
    y: hole.top + hole.height / 2,
  };

  /*
   * WHERE IT SETS OFF FROM.
   *
   * The place it was left; failing that - the first step of a tutorial - the
   * bottom of the instruction panel, which is where its words come from. It is
   * clamped into the window so a journey never starts off-screen.
   */
  const from = pointerAt || {
    x: Math.min(Math.max(panelRect.left + panelRect.width / 2, 24), window.innerWidth - 24),
    y: Math.min(Math.max(panelRect.top + panelRect.height, 24), window.innerHeight - 24),
  };

  const to = clampToViewport(centre);

  /* A fresh step shows the mark at once; there is nothing to fade in. */
  pointer.classList.add("datum-tutorial-pointer-live");
  pointer.classList.remove("datum-tutorial-pointer-arrived");

  const arrive = () => {
    if (run !== pointerRun) {
      return;
    }

    pointerAt = { x: to.x, y: to.y };

    pointer?.classList.add("datum-tutorial-pointer-arrived");
    ring?.classList.add("datum-tutorial-ring-arrived");
  };

  /*
   * A LAYOUT CHANGE PLACES THE MARK; IT DOES NOT WALK IT THERE AGAIN. The
   * student has already been shown the target, and replaying the journey on
   * every resize would be a distraction rather than a demonstration.
   */
  if (!animate) {
    placeMarkAt(to, shape);
    arrive();

    return;
  }

  animateMark(from, to, shape, run, arrive);
}

/* The mark's own box, so its TIP can be put exactly on the target. */
function markGeometry(device) {
  const size = POINTER_SIZE[device] ?? POINTER_SIZE.laptop;
  const half = size / 2;
  const tip = POINTER_TIP[device] ?? POINTER_TIP.laptop;

  return { size, half, tip, offset: tip - half };
}

/* Put the mark's position so its tip sits on `point`. */
function placeMarkAt(point, shape) {
  if (!pointer) {
    return;
  }

  pointer.style.left = `${point.x + shape.half - shape.tip}px`;
  pointer.style.top = `${point.y + shape.half - shape.tip}px`;
}

/* Keeping a journey inside the window, so it never runs off the edge. */
function clampToViewport(point) {
  return {
    x: Math.min(Math.max(point.x, 8), Math.max(8, window.innerWidth - 8)),
    y: Math.min(Math.max(point.y, 8), Math.max(8, window.innerHeight - 8)),
  };
}

/*
 * THE JOURNEY ITSELF.
 *
 * A pointer motor: it accelerates out of the start, cruises, and settles onto
 * the target - the curve a hand makes, and the reason the movement reads as a
 * person rather than as a tween. The distance decides the duration (a short hop
 * must not crawl), within bounds so nothing feels rushed or sluggish.
 */
function animateMark(from, to, shape, run, done, { guard = () => true } = {}) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);

  const duration = Math.min(
    1100,
    Math.max(320, POINTER_TRAVEL_MS + distance * 0.55),
  );

  const started = performance.now();

  /* A tiny arc, so the path is not a mechanical straight line. */
  const bend = Math.min(38, distance * 0.12);
  const normal = distance
    ? { x: -(to.y - from.y) / distance, y: (to.x - from.x) / distance }
    : { x: 0, y: 0 };

  const frame = (now) => {
    if (run !== pointerRun || !pointer || !guard()) {
      return;
    }

    const t = Math.min(1, Math.max(0, (now - started) / duration));

    /* Ease out, with a gentle start rather than a jerk. */
    const eased = t * t * (3 - 2 * t);

    const bow = Math.sin(Math.PI * t) * bend;

    placeMarkAt(
      {
        x: from.x + (to.x - from.x) * eased + normal.x * bow,
        y: from.y + (to.y - from.y) * eased + normal.y * bow,
      },
      shape,
    );

    if (t < 1) {
      requestAnimationFrame(frame);

      return;
    }

    placeMarkAt(to, shape);

    done();
  };

  requestAnimationFrame(frame);
}

/* Whether a step is one the sheet can demonstrate - see `guide-demo.js`. */
function hasDemo(step) {
  return Boolean(
    step?.action &&
      demoFor(step, { centre: { x: 0, y: 0 }, units: { width: 1, height: 1 } }),
  );
}

/*
 * ============================================================
 * THE CANVAS DEMONSTRATION
 * ============================================================
 *
 * A step that asks for WORK on the sheet - draw a line, drag a rectangle,
 * place a point - cannot be taught by pointing at a button. The student has to
 * see WHERE and HOW BIG, so the help cursor acts the gesture out: it travels
 * from the demonstrated start to the demonstrated end, leaves a faint trail
 * behind it, and the two endpoints stay marked afterwards.
 *
 * IT DRAWS NOTHING. The path is a separate, absolutely-positioned overlay: an
 * SVG line, two rings and the same pointer mark used everywhere else. No mouse
 * event is dispatched, no tool is armed, no object is created, and the canvas
 * itself is never touched - the student does the work, and only the student.
 *
 * IT HAPPENS ONCE. `runDemo` is called when a step is rendered and when the
 * layout changes (redrawn in place then, not replayed). Every frame is cancelled
 * on the next step, on a mode change and on teardown, so nothing is left
 * running behind a tutorial that has moved on.
 */

function clearDemoTimers() {
  demoTimers.forEach((timer) => {
    window.clearTimeout(timer);
    window.clearInterval(timer);
  });

  demoTimers = [];
}

function clearDemo() {
  demoRun += 1;

  clearDemoTimers();

  if (demoLayer) {
    demoLayer.remove();
  }

  demoLayer = null;
}

/* The element that carries one demonstration shape. */
function demoElement(cls) {
  const node = document.createElement("div");
  node.className = cls;
  node.setAttribute("aria-hidden", "true");
  demoLayer.append(node);

  return node;
}

/*
 * THE DEMONSTRATION STARTS BELOW THE INSTRUCTION PANEL.
 *
 * The panel sits at the top of the sheet for a canvas step, and a gesture
 * demonstrated underneath it would have its first half hidden behind the
 * words. The start point is therefore pushed below the panel's bottom edge
 * whenever the natural one would fall behind it.
 *
 * A SEQUENCE ANCHORED TO THE DRAWING IS NOT MOVED. Once the clicks are anchored
 * on the student's own pending point (or on the object's real grip) they are at
 * the only place that is correct, and shifting them would put the demonstration
 * off the geometry it is about - so the panel moves instead, which `placePanel`
 * already does when the target is on the sheet.
 */
async function demoPoints(step, frame, camera) {
  if (!step?.action || !frame || !camera) {
    return null;
  }

  const shape = await demoShape(step, frame, camera);

  if (!shape || !shape.clicks.length) {
    return null;
  }

  shape.outline = projectOutline(shape.object, frame, camera);

  if (shape.anchored) {
    return shape;
  }

  const panelRect = panel?.getBoundingClientRect();

  /*
   * THE SEQUENCE IS PLACED IN THE FREE AREA OF THE SHEET, not wherever the
   * camera's centre happens to fall.
   *
   * The instruction panel sits over the top of the drawing, so a demonstration
   * built around the camera's centre can land behind it - and a marker hidden
   * under the card is exactly the one the step is pointing at. So the whole
   * sequence is first translated so that its HIGHEST point clears the panel,
   * then translated again if it would run off the bottom of the window.
   *
   * Both shifts move every click together, so the geometry of the demonstration
   * is preserved: only where it sits changes, never how it is shaped.
   */
  const points = shape.clicks.flatMap((click) => click.geometry || [click.point]);

  const top = Math.min(...points.map((vertex) => vertex.y));
  const bottom = Math.max(...points.map((vertex) => vertex.y));

  const MARGIN = 30;

  const floor = panelRect && panelRect.height ? panelRect.bottom + MARGIN : 0;

  let dy = 0;

  if (top < floor) {
    dy = floor - top;
  }

  const viewportBottom = window.innerHeight - MARGIN;

  if (bottom + dy > viewportBottom) {
    /*
     * A SEQUENCE TALLER THAN THE FREE SPACE IS CENTRED IN IT rather than pushed
     * off the edge. It cannot be shown in full, and half of it on screen is
     * worth more than all of it below the fold.
     */
    const free = viewportBottom - floor;
    const height = bottom - top;

    dy = free > height
      ? floor - top
      : floor + (free - height) / 2 - top;
  }

  if (dy) {
    shape.clicks = shape.clicks.map((click) => shiftClick(click, dy));
  }

  return shape;
}

/* One click's points, moved down the screen by `dy`. */
function shiftClick(click, dy) {
  const drop = (vertex) =>
    vertex ? { x: vertex.x, y: vertex.y + dy } : vertex;

  return {
    ...click,
    point: drop(click.point),
    centre: drop(click.centre),
    geometry: click.geometry ? click.geometry.map(drop) : null,
  };
}

/*
 * WHERE THE DEMONSTRATION SHOULD BE DRAWN, IN DRAWING COORDINATES.
 *
 * THE GUIDE CURSOR MUST KNOW WHAT IS ALREADY ON THE SHEET. A demonstration is
 * a worked example of the next click; if it is always drawn around the view's
 * centre, then after a few steps the objects the student has already made sit
 * exactly there, and the cursor appears to point at the wrong place - or to
 * draw through a pipe that is already drawn. That is the "the cursor looks
 * wrong" report.
 *
 * So the demonstration is placed where the next click is actually going to
 * land:
 *
 *   1. MID-CONSTRUCTION, the tool already holds a point, and the demonstration
 *      belongs THERE - it continues the run the student is drawing.
 *   2. OTHERWISE on clear sheet, near the view's centre but moved off every
 *      existing tutorial object, so it does not overlap what is drawn.
 *
 * The avoidance is an outward spiral from the centre: the first clear spot wins,
 * which keeps the example close to where the student is looking while never
 * landing on top of the work already done.
 */
export async function demoCentre(step, view, camera) {
  /* Continuation of a construction: the tool's own pending point. */
  try {
    const editor = await import("../../features/workspace/editor-state.js");
    const points = editor.drawingState?.interaction?.points;

    if (
      step?.action?.kind === "create" &&
      Array.isArray(points) &&
      points.length &&
      Number.isFinite(Number(points[points.length - 1]?.x))
    ) {
      const last = points[points.length - 1];

      return { x: Number(last.x), y: Number(last.y) };
    }
  } catch (error) {
    /* No editor yet: fall through to the clear-sheet search. */
  }

  const centre = view.centre;
  const occupied = await occupiedRects();

  if (!occupied.length) {
    return centre;
  }

  /*
   * A STEP THAT PLACES A SQUARE, ROUGHLY A TENTH OF THE VIEW. Anything the
   * demonstration draws is about this big, so a spot is "clear" when this box
   * around it touches none of the objects already on the sheet.
   */
  const reach = Math.max(
    view.units.width * 0.12,
    view.units.height * 0.12,
    (Number(view.spacing) || 0) * 4,
    8,
  );

  const stepSize = reach * 1.5;

  const clear = (x, y) =>
    !occupied.some(
      (rect) =>
        Math.abs(x - rect.x) < rect.halfW + stepSize &&
        Math.abs(y - rect.y) < rect.halfH + stepSize,
    );

  if (clear(centre.x, centre.y)) {
    return centre;
  }

  /* Outward spiral: rings of candidate points, nearest first. */
  for (let ring = 1; ring <= 8; ring += 1) {
    const radius = reach * ring;

    for (let angle = 0; angle < 360; angle += 45) {
      const radians = (angle * Math.PI) / 180;

      const x = centre.x + Math.cos(radians) * radius;
      const y = centre.y + Math.sin(radians) * radius;

      if (clear(x, y)) {
        return { x, y };
      }
    }
  }

  return centre;
}

/*
 * THE BOXES THE TUTORIAL'S OBJECTS ALREADY OCCUPY, in drawing coordinates.
 *
 * A best-effort read: an object that cannot be measured is skipped rather than
 * refused, so one odd feature cannot stop the demonstration from being placed.
 */
async function occupiedRects() {
  const rects = [];

  const add = (object) => {
    const box = boundsOfObject(object);

    if (box) {
      rects.push(box);
    }
  };

  try {
    /*
     * THE SHEET THE STUDENT IS DRAWING ON. A tutorial runs on its own scratch
     * sheet, but `drawingState.objects` is that sheet either way - it is the
     * objects the canvas is showing, which is exactly what the demonstration
     * must keep clear of. (Reading only the tutorial workspace missed the
     * objects once the workspace flag was not set, so the demo sat on them.)
     */
    const editor = await import("../../features/workspace/editor-state.js");
    const objects = editor.drawingState?.objects;

    if (Array.isArray(objects)) {
      objects.forEach(add);
    }

    /* A prelude object lives on the workspace and may not be in the sheet yet. */
    const workspace = await import("./guide-workspace.js");

    workspace.tutorialObjects().forEach(add);
  } catch (error) {
    return rects;
  }

  return rects;
}

/* A feature's own extent, as a centre and a half-size, or null. */
function boundsOfObject(object) {
  const points = [];

  const push = (point) => {
    if (point && Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y))) {
      points.push({ x: Number(point.x), y: Number(point.y) });
    }
  };

  const geometry = object?.geometry || {};

  [
    geometry.position,
    geometry.start,
    geometry.end,
    geometry.center,
    geometry.point,
  ].forEach(push);

  if (Array.isArray(geometry.points)) geometry.points.forEach(push);

  if (!points.length) {
    return null;
  }

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const radius = Math.abs(Number(geometry.radius)) || 0;
  const width = Math.abs(Number(geometry.width)) || 0;
  const height = Math.abs(Number(geometry.height)) || 0;

  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    halfW: Math.max((maxX - minX) / 2, radius, width / 2, 2),
    halfH: Math.max((maxY - minY) / 2, radius, height / 2, 2),
  };
}

/*
 * THE DEMONSTRATION, CONVERTED TO SCREEN PIXELS.
 *
 * THE CREATION OF A MULTI-CLICK SHAPE IS SHOWN FROM THE CLICKS THE STUDENT HAS
 * ALREADY MADE. `demoFor` produces the sequence in the middle of the sheet;
 * `anchorCreation` then moves the click THIS step is about onto the real tool's
 * next point (`drawingState.interaction.points`), so the second click of a line
 * starts from where the student actually clicked, with the first point marked
 * where it really is. The geometry drawn between them is the same geometry
 * `applyGeometry` would draw, so what the step shows and what the student's
 * own click leaves cannot describe two different shapes.
 */
/*
 * THE DEMONSTRATION FOR A MEASUREMENT OR AN ANNOTATION, ON THE REAL GEOMETRY.
 *
 * Returns null for anything that is not a click-on-existing-geometry create, so
 * `demoShape` falls back to the ordinary gesture demonstration.
 */
async function annotationSpec(step, frame, camera) {
  const action = step?.action;

  if (action?.kind !== "create" || !ANNOTATION_TYPES.has(String(action.type))) {
    return null;
  }

  const subject = await measurementSubject();

  if (!subject) {
    return null;
  }

  const outline = outlineOf(subject);

  if (!outline) {
    return null;
  }

  const anchors = anchorsOf(outline);

  if (!anchors.length) {
    return null;
  }

  /*
   * WHAT THE STEP POINTS AT:
   *
   *   a dimension  the first two corners - the ends it measures between
   *   an angle     the two edges, shown by their midpoints
   *   anything else at the first corner, which is where it attaches
   */
  const type = String(action.type);

  let picks;

  if (type === "dimension") {
    picks = anchors.slice(0, 2);
  } else if (type === "angle") {
    picks = anchors.slice(0, 2);
  } else {
    picks = anchors.slice(0, 1);
  }

  return {
    kind: "points",
    total: picks.length,
    complete: false,
    /*
     * THE PICKS ARE ON THE GEOMETRY, so they must not be shifted to clear the
     * panel - moving them would put the demonstration off the corners it is
     * pointing at. `demoPoints` leaves an anchored sequence where it is.
     */
    anchored: true,
    clicks: picks.map((point) => ({
      point: toScreen(point, frame, camera),
      completes: false,
      prompt: false,
      handle: null,
      shape: null,
      centre: null,
      geometry: null,
    })),
  };
}

/* The tool types that are placed ON existing geometry rather than new space. */
const ANNOTATION_TYPES = new Set([
  "dimension",
  "angle",
  "note",
  "label",
  "callout",
  "symbol",
  "leader",
  "table",
  "arrow",
  "tolerance",
]);

/*
 * THE OBJECT A MEASUREMENT IS ABOUT.
 *
 * The Feature (what a step edits) is preferred; otherwise the first object on
 * the sheet that is not itself an annotation - measuring a dimension would be
 * measuring a number rather than the drawing.
 */
async function measurementSubject() {
  try {
    const objects = await currentObjects();

    return (
      objects.find((object) => object.type === "rectangle") ||
      objects.find((object) => object.type === "line") ||
      objects.find(
        (object) =>
          !ANNOTATION_TYPES.has(object.type) &&
          object.type !== "dimension" &&
          object.type !== "annotation",
      ) ||
      null
    );
  } catch (error) {
    return null;
  }
}

/* An outline's corners and ends, in drawing units. */
function anchorsOf(outline) {
  if (!outline) {
    return [];
  }

  if (outline.kind === "segment") {
    return [outline.start, outline.end].filter(Boolean);
  }

  if (Array.isArray(outline.points)) {
    return outline.points.filter(Boolean);
  }

  if (outline.kind === "circle") {
    const { centre, radius } = outline;

    return [
      { x: centre.x - radius, y: centre.y },
      { x: centre.x + radius, y: centre.y },
    ];
  }

  if (outline.kind === "point") {
    return [outline.point];
  }

  return [];
}

async function demoShape(step, frame, camera) {
  /*
   * THE STEP DECIDES HOW MANY CLICKS TO SHOW, and `demoFor` reads it from the
   * step's own `action.click.through` (or `demoClicks`) - so the picture and the
   * instruction always describe the same click. See `guide-demo.js`.
   *
   * THE DEMONSTRATION IS PLACED BESIDE WHAT IS ALREADY DRAWN. A demonstration
   * is a worked example of the NEXT click, and the next click should land on
   * clear sheet - not on top of the objects the earlier steps already made. So
   * the view's centre is moved to a point that avoids them (see
   * `demoCentre`), and a step mid-construction still anchors on the tool's own
   * pending point.
   */
  const view = demoView(frame, camera);

  view.centre = await demoCentre(step, view, camera);

  /*
   * A MEASUREMENT OR A LABEL IS DRAWN ON THE GEOMETRY IT DESCRIBES.
   *
   * `demoFor` has no gesture for a dimension, an angle or a callout - those are
   * placed on points that already exist, and the canvas is told nothing that can
   * be snapped to by a demo in the middle of empty sheet. So for these the
   * demonstration is drawn ON THE SUBJECT'S OWN ANCHORS: the plate's corners
   * for its length, its two edges for its angle, its edge for a callout. The
   * student is shown exactly the corner to click, which is what makes the
   * dimension snap to the geometry instead of landing near it.
   */
  const annotation = await annotationSpec(step, frame, camera);

  const spec = annotation || demoFor(step, view);

  if (!spec) {
    return null;
  }

  const scale = camera.perUnit * camera.zoom;

  const shape = {
    kind: spec.kind,
    total: spec.total || (spec.clicks ? spec.clicks.length : 0),
    complete: Boolean(spec.complete),
    handle: spec.handle || null,
    anchored: Boolean(spec.anchored),
    clicks: (spec.clicks || []).map((click) => ({
      point: toScreen(click.point, frame, camera),
      completes: Boolean(click.completes),
      prompt: Boolean(click.prompt),
      handle: click.handle || null,
      shape: click.shape || null,
      centre: click.centre ? toScreen(click.centre, frame, camera) : null,
      radius: typeof click.radius === "number" ? click.radius * scale : null,
      geometry: Array.isArray(click.geometry)
        ? click.geometry.map((vertex) => toScreen(vertex, frame, camera))
        : null,
    })),
  };

  if (step?.action?.kind === "change") {
    await anchorDrag(step, shape, frame, camera);
  } else if (step?.action?.kind === "create") {
    await anchorCreation(step, shape, frame, camera);
  }

  return shape;
}

/*
 * A CREATION STEP, ANCHORED ON THE TOOL'S REAL NEXT POINT.
 *
 * The first click is the tool's own first pending point when it already has
 * one; the current click is the next point along the demonstrated gesture,
 * moved so it starts at that point. Markers for earlier clicks are drawn where
 * those clicks really landed.
 */
async function anchorCreation(step, shape, frame, camera) {
  const through =
    Number(step?.action?.click?.through) || Number(step?.demoClicks) || 0;

  if (through <= 1) {
    return;
  }

  let points = [];

  try {
    const editor = await import("../../features/workspace/editor-state.js");

    points = Array.isArray(editor.drawingState?.interaction?.points)
      ? editor.drawingState.interaction.points.filter(Boolean)
      : [];
  } catch (error) {
    return;
  }

  if (!points.length) {
    return;
  }

  const first = points[0];

  const start = shape.clicks[0]?.point;

  const dx = first.x - (start?.x ?? first.x);
  const dy = first.y - (start?.y ?? first.y);

  shape.anchored = true;

  shape.clicks = shape.clicks.map((click, index) => {
    /* Marker `index` is click `index + 1`; the ones already made sit on their
       own points. */
    if (index < through - 1 && points[index]) {
      return {
        ...click,
        point: toScreen(points[index], frame, camera),
        centre: null,
        geometry: null,
      };
    }

    return {
      ...click,
      point: { x: click.point.x + dx, y: click.point.y + dy },
      centre: click.centre ? { x: click.centre.x + dx, y: click.centre.y + dy } : null,
      geometry: click.geometry
        ? click.geometry.map((vertex) => ({ x: vertex.x + dx, y: vertex.y + dy }))
        : null,
    };
  });
}

/*
 * A DRAG STEP, ANCHORED ON THE REAL OBJECT AND THE REAL GRIP.
 *
 * The object's own outline, its real handles and the named grip come from
 * `guide-drawing.js` - the same handle model the canvas draws and hit-tests - so
 * a step saying "press the lower-right corner grip" marks the corner the
 * student would actually find there. When there is no object of that type yet
 * (a step is shown before the object exists) the demonstrated gesture is left as
 * the middle-of-sheet shape `guide-demo.js` produced.
 */
async function anchorDrag(step, shape, frame, camera) {
  let object = null;

  try {
    object = await objectForStep(step);
  } catch (error) {
    return;
  }

  if (!object) {
    return;
  }

  shape.object = outlineOf(object);
  shape.objectType = object.type;
  shape.anchored = true;

  const kind = step?.action?.handle?.kind;

  if (kind) {
    const grip = await handlePoint(object, kind);

    if (grip) {
      const from = toScreen(grip, frame, camera);

      const dx = from.x - shape.clicks[0].point.x;
      const dy = from.y - shape.clicks[0].point.y;

      shape.clicks = shape.clicks.map((click) => ({
        ...click,
        point: { x: click.point.x + dx, y: click.point.y + dy },
      }));

      shape.grip = from;
    }
  }

  shape.handles = (await selectionHandles().catch(() => []))
    .filter((handle) => handle?.point)
    .map((handle) => ({ kind: handle.kind, point: toScreen(handle.point, frame, camera) }));
}

/* A drawing outline, projected to the screen. */
function projectOutline(outline, frame, camera) {
  if (!outline) {
    return null;
  }

  if (outline.kind === "polyline") {
    return {
      ...outline,
      points: outline.points.map((vertex) => toScreen(vertex, frame, camera)),
    };
  }

  if (outline.kind === "segment") {
    return {
      kind: "segment",
      start: toScreen(outline.start, frame, camera),
      end: toScreen(outline.end, frame, camera),
    };
  }

  if (outline.kind === "circle") {
    return {
      kind: "circle",
      centre: toScreen(outline.centre, frame, camera),
      radius: outline.radius * camera.perUnit * camera.zoom,
    };
  }

  if (outline.kind === "point") {
    return { kind: "point", point: toScreen(outline.point, frame, camera) };
  }

  return null;
}

export { projectOutline };

/*
 * DRAW THE GEOMETRY ONE CLICK HAS LEFT ON THE SHEET.
 *
 * DERIVED from the click's own `geometry`, so an intermediate picture cannot
 * describe a different shape from the click beside it:
 *
 *   a circle              centre plus radius (the second click of a Circle)
 *   a polyline            the open edges through the placed points so far
 *   an arc                the curve through its three points
 *   nothing               no outline yet - the first click of most tools
 *
 * The pair that matches is shown and the rest are hidden, so a step never keeps
 * a stale ring from the step before it.
 */
function applyGeometry(click, layer) {
  const { ringInk, ringGold, circleInk, circleGold } = layer;

  const geometry = Array.isArray(click?.geometry) ? click.geometry : null;

  const isCircle = click?.shape === "circle" && click.centre;

  const showRing = Boolean(geometry && geometry.length > 1 && !isCircle);

  const pointsAttr = showRing
    ? geometry.map((vertex) => `${vertex.x},${vertex.y}`).join(" ")
    : "";

  [ringInk, ringGold].forEach((element) => {
    element.hidden = !showRing;
    element.setAttribute("points", pointsAttr);
  });

  [circleInk, circleGold].forEach((element) => {
    element.hidden = !isCircle;

    if (isCircle) {
      element.setAttribute("cx", String(click.centre.x));
      element.setAttribute("cy", String(click.centre.y));
      element.setAttribute("r", String(Math.max(1, click.radius || 1)));
    }
  });
}

/*
 * A MARKER THAT SPEAKS THE DEVICE'S LANGUAGE.
 *
 * A mouse press is a ring round a point; a finger or stylus leaves a filled
 * disc, as a real touch does. Neither is a cursor and neither pretends to act.
 */
function placeDemoMarker(node, point, label) {
  node.style.left = `${point.x}px`;
  node.style.top = `${point.y}px`;
  node.dataset.label = label;
  node.dataset.mode = mode();
}

/*
 * RUN THE DEMONSTRATION FOR ONE STEP.
 *
 * `animate` is false when the step is being REDRAWN rather than entered - a
 * resize or a zoom keeps the mark where the gesture ended instead of acting it
 * out a second time.
 */
function runDemo(step, { animate = true } = {}) {
  clearDemo();

  if (!overlay || !hasDemo(step)) {
    return Promise.resolve();
  }

  const frame = canvasFrame();

  if (!frame) {
    return Promise.resolve();
  }

  const run = demoRun;

  /*
   * THE JOURNEY AND THE GESTURE ARE ONE ANIMATION SEQUENCE.
   *
   * `animateMark` moves the SAME pointer the guide moves, so its cancellation
   * is shared with `pointerRun`; the demo's own run id is added as a second
   * guard so a step change cancels either half. Without the shared id the
   * journey's frames - which belong to the pointer - would never see the demo's
   * run change and would keep pushing the mark after the step had moved on.
   */
  const pointerJourney = (pointerRun += 1);

  const alive = () => run === demoRun && pointerJourney === pointerRun;

  demoLayer = document.createElement("div");
  demoLayer.className = "datum-tutorial-demo";
  demoLayer.setAttribute("aria-hidden", "true");

  /* The trail goes underneath the markers; the pointer goes on top. */
  const trail = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  trail.setAttribute("class", "datum-tutorial-demo-trail");
  trail.setAttribute("focusable", "false");
  demoLayer.append(trail);

  const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  line.setAttribute("class", "datum-tutorial-demo-line");
  line.setAttribute("fill", "none");
  trail.append(line);

  /*
   * THE GOLD RULE, OVER THE INK ONE. Two elements rather than one stroke with a
   * `paint-order`: the pair is what keeps the path visible on a white sheet and
   * on the dark canvas, and both are drawn from the same dash offset so they
   * never disagree about how much of the gesture has happened.
   */
  const gold = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  gold.setAttribute("class", "datum-tutorial-demo-line datum-tutorial-demo-gold");
  gold.setAttribute("fill", "none");
  trail.append(gold);

  /*
   * THE GEOMETRY THE CLICKS LEAVE, EACH AS AN INK/GOLD PAIR.
   *
   * An open polyline for the edges between the points placed so far, and a
   * circle for a radial tool. The pair the current click does not use is
   * hidden, so a circle step never keeps a stale ring from the one before it.
   */
  const ringInk = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  ringInk.setAttribute("class", "datum-tutorial-demo-outline");
  ringInk.setAttribute("fill", "none");
  trail.append(ringInk);

  const ringGold = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  ringGold.setAttribute("class", "datum-tutorial-demo-outline datum-tutorial-demo-gold");
  ringGold.setAttribute("fill", "none");
  trail.append(ringGold);

  const circleInk = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circleInk.setAttribute("class", "datum-tutorial-demo-outline");
  circleInk.setAttribute("fill", "none");
  trail.append(circleInk);

  const circleGold = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circleGold.setAttribute("class", "datum-tutorial-demo-outline datum-tutorial-demo-gold");
  circleGold.setAttribute("fill", "none");
  trail.append(circleGold);

  const layer = { ringInk, ringGold, circleInk, circleGold };

  /* The numbered click markers, one per click, in creation order. */
  const numbered = [];

  overlay.append(demoLayer);

  const draw = async () => {
    if (run !== demoRun || !demoLayer) {
      return null;
    }

    const current = canvasFrame();

    const camera = await cameraOf();

    if (run !== demoRun || !demoLayer || !camera) {
      return null;
    }

    const sequence = await demoPoints(step, current, camera);

    if (!sequence || !sequence.clicks.length || run !== demoRun || !demoLayer) {
      return null;
    }

    trail.setAttribute("width", String(window.innerWidth));
    trail.setAttribute("height", String(window.innerHeight));

    /*
     * THE OBJECT THE STEP IS ABOUT, when it is about an existing one. Its
     * outline and its real grips are drawn from the drawing model, so an edit
     * step shows the shape it actually edits and the grip it actually grabs.
     */
    if (sequence.outline) {
      drawOutline(sequence.outline, trail);
    }

    (sequence.handles || []).forEach((handle) => {
      const grip = demoElement("datum-tutorial-demo-handle");

      grip.dataset.kind = handle.kind;
      placeDemoMarker(grip, handle.point, `Grip ${handle.kind}`);
    });

    /*
     * A NUMBER FOR EVERY CLICK THE TOOL WILL ASK FOR, not just the ones the
     * instruction has reached yet: the order has to be visible, and the
     * earlier clicks stay on the sheet as "done" markers. The last one the
     * step is about is emphasised; the completing click has its own ring.
     */
    sequence.clicks.forEach((click, index) => {
      const marker = demoElement("datum-tutorial-demo-marker");
      marker.classList.add("datum-tutorial-demo-click");
      marker.dataset.index = String(index + 1);

      if (click.completes) {
        marker.classList.add("datum-tutorial-demo-final");
      }

      if (index === sequence.clicks.length - 1) {
        marker.classList.add("datum-tutorial-demo-current");
      }

      placeDemoMarker(
        marker,
        click.point,
        click.completes
          ? `Click ${index + 1}, which completes the shape`
          : `Click ${index + 1}`,
      );

      numbered.push(marker);
    });

    /* The geometry the last shown click leaves, until the walk replaces it. */
    applyGeometry(sequence.clicks[sequence.clicks.length - 1], layer);

    return { ...sequence, layer, numbered };
  };

  if (!animate) {
    draw().then((sequence) => {
      if (!sequence || !demoLayer || run !== demoRun) {
        return;
      }

      demoLayer.classList.add("datum-tutorial-demo-shown");
      demoLayer.classList.add("datum-tutorial-demo-arrived");
      demoLayer.dataset.mode = mode();

      /* Every click is shown as complete, and the last is where it rests. */
      numbered.forEach((marker) =>
        marker.classList.add("datum-tutorial-demo-done"),
      );

      const resting = sequence.clicks[sequence.clicks.length - 1].point;

      placePointerAt(resting);
      pointerAt = { x: resting.x, y: resting.y };

      pointer?.classList.add("datum-tutorial-pointer-arrived");
      ring?.classList.add("datum-tutorial-ring-arrived");
    });

    return;
  }

  draw().then((sequence) => {
    if (!sequence || !demoLayer || run !== demoRun) {
      return;
    }

    demoLayer.classList.add("datum-tutorial-demo-shown");
    demoLayer.classList.add(`datum-tutorial-demo-${mode()}`);

    /* The mark is on screen for the whole demonstration, not faded in. */
    pointer.classList.add("datum-tutorial-pointer-live");
    pointer.classList.remove("datum-tutorial-pointer-arrived");

    const device = mode();
    const shape = markGeometry(device);

    pointer.dataset.mode = device;

    if (!pointer.firstElementChild) {
      pointer.innerHTML = pointerMarkup(device);
    }

    pointer.style.setProperty("--datum-tutorial-tip-x", `${shape.offset}px`);
    pointer.style.setProperty("--datum-tutorial-tip-y", `${shape.offset}px`);

    const journeyFrom = pointerAt || {
      x: Math.min(Math.max(panel.getBoundingClientRect().left + 40, 24), window.innerWidth - 24),
      y: Math.min(Math.max(panel.getBoundingClientRect().bottom, 24), window.innerHeight - 24),
    };

    const clicks = sequence.clicks;

    /*
     * WALK THE CLICKS, ONE AT A TIME.
     *
     * Click 1 is a travel-and-press; every later click travels from the one
     * before it, and the geometry grows at each. The walk stops on the LAST
     * CLICK THE STEP IS ABOUT, which is the one its instruction names - so the
     * pointer is left on the click the student is asked for, never on the end
     * of an object they have not been told to finish.
     */
    const stepThrough = (index) => {
      if (!alive() || !demoLayer) {
        return;
      }

      const click = clicks[index];

      if (!click) {
        return;
      }

      /* The marker being aimed at is the emphasised one from here on. */
      numbered.forEach((marker, position) => {
        marker.classList.toggle("datum-tutorial-demo-current", position === index);
        marker.classList.toggle("datum-tutorial-demo-done", position < index);
      });

      const arrive = () => {
        if (!alive() || !demoLayer) {
          return;
        }

        numbered[index]?.classList.add("datum-tutorial-demo-pressed");

        applyGeometry(click, layer);

        pointerAt = { x: click.point.x, y: click.point.y };

        /* A short beat to read what the click left, then the next click. */
        window.setTimeout(() => {
          if (!alive() || !demoLayer) {
            return;
          }

          if (index + 1 < clicks.length) {
            stepThrough(index + 1);

            return;
          }

          /* The end of the walk: it rests on the click being asked for. */
          demoLayer.classList.add("datum-tutorial-demo-arrived");
          pointer?.classList.add("datum-tutorial-pointer-arrived");
          ring?.classList.add("datum-tutorial-ring-arrived");
        }, CLICK_BEAT_MS);
      };

      const from = index === 0
        ? journeyFrom
        : { x: clicks[index - 1].point.x, y: clicks[index - 1].point.y };

      animateMark(from, click.point, shape, pointerJourney, arrive, {
        guard: alive,
      });
    };

    stepThrough(0);
  });
}

/*
 * THE OBJECT'S OWN OUTLINE, DRAWN UNDER THE GESTURE.
 *
 * It is the geometry the step is about, projected through the live camera - a
 * thin, quiet line, so the student sees WHICH object the instruction means
 * without the preview competing with the application's real drawing beneath it.
 */
function drawOutline(outline, trail) {
  const svgNs = "http://www.w3.org/2000/svg";

  if (outline.kind === "polyline") {
    const line = document.createElementNS(svgNs, "polyline");

    line.setAttribute("class", "datum-tutorial-demo-object");
    line.setAttribute("fill", "none");
    line.setAttribute(
      "points",
      outline.points.map((vertex) => `${vertex.x},${vertex.y}`).join(" "),
    );

    trail.append(line);

    return;
  }

  if (outline.kind === "segment") {
    const path = document.createElementNS(svgNs, "line");

    path.setAttribute("class", "datum-tutorial-demo-object");
    path.setAttribute("x1", String(outline.start.x));
    path.setAttribute("y1", String(outline.start.y));
    path.setAttribute("x2", String(outline.end.x));
    path.setAttribute("y2", String(outline.end.y));

    trail.append(path);

    return;
  }

  if (outline.kind === "circle") {
    const circle = document.createElementNS(svgNs, "circle");

    circle.setAttribute("class", "datum-tutorial-demo-object");
    circle.setAttribute("fill", "none");
    circle.setAttribute("cx", String(outline.centre.x));
    circle.setAttribute("cy", String(outline.centre.y));
    circle.setAttribute("r", String(Math.max(1, outline.radius || 1)));

    trail.append(circle);
  }
}

/* A short beat between clicks, long enough to see what one click left. */
const CLICK_BEAT_MS = 260;

/* The mark's box is centred on its position, so it is offset by the tip. */
function placePointerAt(point) {
  if (!pointer || !point) {
    return;
  }

  pointer.style.transition = "none";
  placeMarkAt(point, markGeometry(mode()));
}

/*
 * THE POINTER'S TRAVEL.
 *
 * Every hop in the demonstration is a straight move from one click to the next
 * and is driven by `animateMark` - the same mover the pointer's ordinary
 * journey uses - so there is one animation implementation, not two. The old
 * path-sweeping version is gone: a multi-click tool is a series of clicks, and
 * sweeping a single curve across the sheet told the student the wrong story.
 */

/*
 * ============================================================
 * RENDERING A STEP
 * ============================================================
 */

/*
 * THE HOLE FOR A STEP, MEASURED ONCE AND USED EVERYWHERE.
 *
 * Four places need it - the step's first render, a layout change, a completed
 * action and a mode change - and four copies of the fallback arithmetic is four
 * chances for one of them to point somewhere else. It is written once here.
 *
 * The order is: the real control, then its container, then a conservative
 * rectangle deliberately BELOW the menu bar rather than under it.
 *
 * A MISSING TARGET IS NOT HELD STILL. When even the container cannot be found
 * the hole follows the CONTROL THE STEP ASKS THE STUDENT TO USE NEXT - the
 * drawing area for a drawing step, the status line for a keyboard step - so the
 * overlay never sits on a rectangle that was invented at a fixed coordinate.
 */
async function holeForStep(step, { reveal = false } = {}) {
  const target = step?.target;

  /*
   * REVEAL FIRST, THEN MEASURE. A target inside a collapsed section, a closed
   * tab, a folded panel or a scrolled list has no box until the application's
   * own controls have opened and scrolled it into view - so the reveal happens
   * before the first measurement, not as a second attempt afterwards.
   */
  if (reveal && target) {
    await revealTarget(target, { state: step });
  }

  const element = findTarget(target);

  const fallback = element ? null : fallbackTarget(target);

  const measured =
    rectOf(element) ||
    rectOf(fallback) ||
    rectOf(structuralTarget(step)) || {
      left: 24,
      top: 140,
      width: Math.max(160, window.innerWidth - 48),
      height: Math.max(120, window.innerHeight - 260),
      right: window.innerWidth - 24,
      bottom: window.innerHeight - 120,
    };

  return inflate(measured, 6);
}

/*
 * WHERE A STEP'S ACTION HAPPENS WHEN ITS TARGET CANNOT BE RESOLVED.
 *
 * Derived from what the step DOES rather than from a fixed rectangle: a drawing
 * step happens on the drawing area, a keyboard step is confirmed by the status
 * line. It is a last resort for an instruction whose control has gone, and the
 * panel says plainly that the control could not be found.
 */
function structuralTarget(step) {
  if (step?.target?.kind === "canvas" || step?.action?.kind === "create") {
    return document.querySelector(".drawing-canvas");
  }

  if (step?.gesture === "press") {
    return document.getElementById("drawingToolMessage");
  }

  return null;
}

/*
 * ============================================================
 * SHOWING A STEP
 * ============================================================
 *
 * ONE ORDER, EVERY TIME, so the instruction, the preview, the cursor, the
 * highlight and the permitted interaction all describe the same step:
 *
 *   1. the step is chosen, and the previous step's work is taken down;
 *   2. the drawing the step is about is put on the sheet, and the application
 *      state the step needs (a selection for a Features row) is established;
 *   3. the target is revealed - tab opened, section expanded, scrolled into
 *      view - and measured only once the layout has settled;
 *   4. the header, the panel and the instruction are rendered from that step;
 *   5. the restriction is set from the REAL target's rectangle;
 *   6. the demonstration is drawn from the drawing model through the camera;
 *   7. the cursor is calculated from the same coordinates, and
 *   8. the action watch is started.
 *
 * A step change is asynchronous now because the reveal is - so a render that
 * has been superseded (the student pressed Previous twice, a step completed
 * while a tab was opening) is abandoned instead of drawing over a newer one.
 */
let renderRun = 0;

async function renderStep({ animate = true } = {}) {
  if (!tutorial) {
    return;
  }

  const run = (renderRun += 1);

  const fresh = (currentStep = tutorialStep(stepIndex));

  if (!fresh) {
    return;
  }

  /*
   * THE PREVIOUS STEP'S WORK GOES FIRST. Its demonstration, its scrim, its ring
   * and its action watch all belong to an instruction that is no longer on
   * screen, and leaving any of them behind is how a tutorial ends up pointing
   * at two controls at once.
   */
  stopActionWatch();
  clearDemo();

  stepState = { status: "pending", baseline: null, feedback: null };
  advancing = false;
  lastHole = null;

  if (advanceTimer !== null) {
    window.clearTimeout(advanceTimer);
    advanceTimer = null;
  }

  pointer?.classList.remove("datum-tutorial-pointer-done");
  ring?.classList.remove("datum-tutorial-ring-done", "datum-tutorial-ring-arrived");

  /* 2 - the drawing and the state the step needs. */
  await prepareStep(fresh);

  if (run !== renderRun || !overlay) {
    return;
  }

  /* 3 - the target, revealed and measured. */
  const hole = await holeForStep(fresh, { reveal: true });

  if (run !== renderRun || !overlay) {
    return;
  }

  lastHole = hole;

  /* 4 - the words. */
  renderHeader();
  renderPanel();
  placePanel(hole);

  /* 5 - the restriction, from the real rectangle. */
  applyScrim(hole);
  applyRing(hole);

  /*
   * 6 - THE SHEET'S OWN PART OF THE STEP.
   *
   * A canvas step is demonstrated from the drawing model; a control step is
   * pointed at. `hasDemo` decides, and only one of the two is ever running.
   */
  if (hasDemo(fresh)) {
    await runDemo(fresh, { animate, run });
  } else {
    pointer.dataset.mode = mode();
    pointer.innerHTML = pointerMarkup(mode());
    guideOnce(hole, { animate });
  }

  if (run !== renderRun || !overlay) {
    return;
  }

  /* 8 - the action watch. */
  startActionWatch();

  announce(
    `Step ${stepIndex + 1} of ${totalSteps()}. ${fresh.title}. ${stepText(
      fresh,
    )}`,
  );
}

/*
 * STEP 2: THE DRAWING AND THE STATE A STEP NEEDS.
 *
 * A step about an object shows THAT object; a step about a Features row needs
 * something selected for the row to exist at all.
 */
async function prepareStep(step) {
  const target = step?.target;

  if (!target || emptyTarget(target)) {
    return;
  }

  const needsObject =
    target.kind === "featureField" ||
    target.kind === "featureSection" ||
    Boolean(step?.edits);

  /*
   * THE OBJECT A FEATURES ROW IS ABOUT.
   *
   * A step that edits an object's property needs THAT object selected, or the row
   * it points at is not drawn - and the preview needs it on the sheet with its
   * real grips, so the canvas shows the effect of the change the step teaches.
   * `ensureStepState` places a representative object of the type on the TUTORIAL
   * sheet, through the model's own factory, and selects it.
   */
  if (needsObject) {
    try {
      await ensureStepState(step, target);
    } catch (error) {
      /* A step whose context cannot be prepared reports through its target. */
    }
  }
}

/*
 * THE HEADER: the tutorial's name, the count, the progress, the device control
 * and Cancel. Compact by design - it is a title bar, not a dashboard.
 */
function renderHeader() {
  const count = totalSteps();
  const progress = Math.round((stepIndex / count) * 100);

  header.innerHTML = `
    <div class="datum-tutorial-header-main">
      <span class="datum-tutorial-eyebrow">Tutorial</span>
      <h2 class="datum-tutorial-title">${escapeHtml(tutorial.title)}</h2>
    </div>

    <div class="datum-tutorial-header-progress">
      <span class="datum-tutorial-counter" data-tutorial-counter>
        Step ${stepIndex + 1} of ${count}
      </span>
      <span class="datum-tutorial-progress" role="progressbar"
        aria-valuemin="0" aria-valuemax="${count}" aria-valuenow="${stepIndex}"
        aria-label="Tutorial progress">
        <span class="datum-tutorial-progress-fill" style="width:${progress}%"></span>
      </span>
    </div>

    ${deviceSelectHtml({ id: "datumTutorialDevice", className: "datum-device-compact" })}

    <button type="button" class="datum-tutorial-exit" data-tutorial-exit>
      Cancel
    </button>
  `;

  bindDeviceSelect(header);
}

/*
 * THE INSTRUCTION PANEL: what to do, for this device, plus the one line that
 * says the work is the student's.
 */
function renderPanel() {
  const step = currentStep;
  const gated = Boolean(step.action);
  const done = stepState.status === "done";

  /*
   * A TARGET THAT COULD NOT BE RESOLVED IS SAID, NOT HIDDEN.
   *
   * `guide-targets.js` records every miss with the step it happened on; if this
   * step is one of them the panel says so plainly. The old note offered a guess
   * ("may need its panel open first"), which is indistinguishable from the guide
   * being broken - and a student checking a panel that was never the problem is
   * worse off than one told the guide cannot find the control.
   */
  const missing = Boolean(missingFor(targetKey(step.target)));

  const targetLabel = step.target?.label
    ? ` on ${step.target.label}`
    : "";

  panel.innerHTML = `
    <div class="datum-tutorial-panel-head">
      <h3 class="datum-tutorial-step-title">${escapeHtml(step.title)}</h3>
      <span class="datum-tutorial-gesture">${escapeHtml(
        gestureLabel(step.gesture, mode()),
      )}</span>
    </div>

    <p class="datum-tutorial-step-text">${escapeHtml(stepText(step))}</p>

    ${
      gated && !done
        ? `<p class="datum-tutorial-task" data-tutorial-task>
             <span class="datum-tutorial-task-label">Your turn</span>
             ${escapeHtml(stepTask(step))}
           </p>`
        : ""
    }

    <p class="datum-tutorial-feedback" data-tutorial-feedback hidden></p>

    ${
      done && !isFinalStep()
        ? `<p class="datum-tutorial-success" data-tutorial-success>
             Done - moving on.
           </p>`
        : ""
    }

    ${
      done && isFinalStep()
        ? `<div class="datum-tutorial-finish" data-tutorial-finish>
             <p class="datum-tutorial-complete" data-tutorial-complete>
               <strong>Tutorial complete.</strong>
               Every step is done - nothing in your own drawing has changed.
             </p>
             <button type="button"
               class="datum-tutorial-button datum-tutorial-button-primary"
               data-tutorial-done>
               Done
             </button>
           </div>`
        : ""
    }

    ${
      missing && targetLabel
        ? `<p class="datum-tutorial-note" data-tutorial-target-missing="${escapeHtml(
             targetKey(step.target),
           )}">
             This step points at ${escapeHtml(
               step.target.label,
             )}, and that control is not on screen. The instruction below still says what to do.
           </p>`
        : ""
    }

    ${
      !gated
        ? `<div class="datum-tutorial-finish">
             ${
               isFinalStep()
                 ? `<p class="datum-tutorial-complete">
                      That is the whole tutorial. Nicely worked.
                    </p>`
                 : ""
             }
             <button type="button"
               class="datum-tutorial-button datum-tutorial-button-primary"
               data-tutorial-${isFinalStep() ? "done" : "continue"}>
               ${isFinalStep() ? "Done" : "Continue"}
             </button>
           </div>`
        : ""
    }

    <!--
      PREVIOUS, WHEREVER THERE IS SOMETHING TO GO BACK TO.

      It is NOT a way forward - a step is left by doing it - so it cannot
      bypass an action. What it is for is the student who wants to re-read the
      step they just did, which is exactly as valid a need in a tutorial as in
      a book. It is absent on the first step because there is nothing behind it.
    -->
    ${
      stepIndex > 0
        ? `<div class="datum-tutorial-back">
             <button type="button" class="datum-tutorial-button"
               data-tutorial-previous>&larr; Previous step</button>
           </div>`
        : ""
    }
  `;

  panel
    .querySelector("[data-tutorial-previous]")
    ?.addEventListener("click", previousStep);

  if (stepState.feedback) {
    setFeedback(stepState.feedback, "wrong");
  }

  panel
    .querySelector("[data-tutorial-done]")
    ?.addEventListener("click", finish);

  /*
   * ON A FINAL, INFORMATIONAL STEP THE BUTTON IS DONE, and Done ends the
   * tutorial - there is no later step for Continue to reach.
   */
  panel
    .querySelector("[data-tutorial-continue]")
    ?.addEventListener("click", continueInformational);
}

/* A one-line message under the instruction, replaced in place. */
function setFeedback(message, tone = "info") {
  stepState.feedback = message;

  const slot = panel?.querySelector("[data-tutorial-feedback]");

  if (!slot) {
    return;
  }

  slot.dataset.tone = message ? tone : "none";
  slot.textContent = message || "";
  slot.hidden = !message;
}

/*
 * ============================================================
 * WATCHING FOR THE ACTION
 * ============================================================
 *
 * The checks are in `guide-actions.js`; this is the loop that asks them and the
 * one place that reacts. An informational step needs no watching - it has
 * nothing to validate, so it is advanced when the student is ready, by the
 * single control the header offers for that purpose.
 */
async function startActionWatch() {
  stopActionWatch();

  if (!currentStep?.action) {
    return;
  }

  const actions = await import("./guide-actions.js");

  if (!overlay || !currentStep?.action) {
    return;
  }

  /*
   * A BASELINE THAT CANNOT BE TAKEN IS STILL A BASELINE.
   *
   * The watch used to `await` this unconditionally, so one throw - a module
   * that was not ready, a listener that threw on an unexpected event - rejected
   * the whole function: no baseline, no interval, and a step that could never
   * be validated. A null baseline makes the checks treat everything as
   * outstanding, which is the safe direction: the student performs the action
   * and it is still recognised, rather than the tutorial going quiet.
   */
  try {
    stepState.baseline = await actions.baseline();
  } catch (error) {
    stepState.baseline = null;
  }

  if (!overlay || !currentStep?.action) {
    return;
  }

  const tick = async () => {
    if (!currentStep?.action || !overlay || advancing) {
      return;
    }

    let result;

    try {
      result = await actions.check(currentStep.action, stepState.baseline);
    } catch (error) {
      /* A check that cannot read the model is "not yet", never "done". */
      return;
    }

    if (!result || !overlay || advancing) {
      return;
    }

    if (result.done) {
      markStepComplete(result);
      return;
    }

    /*
     * A CORRECTION IS SAID ONCE PER KIND OF MISTAKE, not on every poll - a
     * panel that re-rendered itself several times a second would be unreadable.
     */
    if (result.wrong && result.wrong !== stepState.feedback) {
      setFeedback(result.wrong, "wrong");
    } else if (!result.wrong && stepState.feedback) {
      setFeedback(null);
    }
  };

  actionTimer = window.setInterval(tick, ACTION_POLL_MS);

  /* Once immediately, so an action already satisfied does not wait a tick. */
  tick();
}

function stopActionWatch() {
  if (actionTimer !== null) {
    window.clearInterval(actionTimer);
    actionTimer = null;
  }
}

/*
 * THE STUDENT DID IT.
 *
 * The step is marked done ONCE - `advancing` is set before anything else
 * happens, so a second poll that arrives while the panel is re-rendering cannot
 * advance the tutorial twice. The step is then shown briefly as complete and
 * the tutorial moves on by itself.
 *
 * The LAST step does not advance: it shows its completion state and the Done
 * button, so the student decides when to leave.
 */
function markStepComplete(result = {}) {
  if (advancing || stepState.status === "done") {
    return;
  }

  advancing = true;

  stopActionWatch();

  stepState.status = "done";
  stepState.feedback = null;

  pointer?.classList.add("datum-tutorial-pointer-done");
  ring?.classList.add("datum-tutorial-ring-done");

  renderPanel();

  /* The panel changed height when the success line appeared. */
  holeForStep(currentStep).then((hole) => {
    if (overlay) {
      placePanel(hole);
    }
  });

  announce(`Done. ${currentStep.title} is complete.`);

  void result;

  if (isFinalStep()) {
    /*
     * THE FINAL STEP WAITS FOR DONE, AND SAYS SO. It is not left
     * automatically - the student decides when to go back to the tutorial list -
     * and the button is brought into view and focused so it is found by mouse,
     * by keyboard and by a screen reader alike. Escape is never required.
     */
    advancing = false;

    const done = panel.querySelector("[data-tutorial-done]");

    done?.focus({ preventScroll: true });

    /*
     * BROUGHT INTO VIEW, WHERE THE BROWSER CAN DO IT. jsdom has no layout, so
     * the call is guarded - focusing alone is enough for a screen reader and
     * for a keyboard student in a test DOM.
     */
    if (typeof done?.scrollIntoView === "function") {
      done.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    announce(
      `Tutorial complete. ${currentStep.title} is done. Press Done to return to the tutorial list.`,
    );

    return;
  }

  advanceTimer = window.setTimeout(() => {
    advanceTimer = null;

    if (!overlay) {
      return;
    }

    stepIndex += 1;

    renderStep();
  }, ADVANCE_DELAY_MS);
}

/*
 * GO BACK A STEP.
 *
 * The step is shown again from the beginning, with its action re-armed against
 * what the drawing looks like NOW - so nothing is carried over from the visit
 * before, and a student who goes back and forward has to do the work again.
 */
function previousStep() {
  if (advancing || stepIndex === 0) {
    return;
  }

  stopActionWatch();

  if (advanceTimer !== null) {
    window.clearTimeout(advanceTimer);
    advanceTimer = null;
  }

  stepIndex -= 1;

  renderStep({ animate: false });
}

/*
 * AN INFORMATIONAL STEP.
 *
 * Nothing to validate, so the student moves on with a single control. It is the
 * ONLY case with a forward button, and it exists because a step that asks
 * nothing cannot be completed by doing something.
 */
function continueInformational() {
  if (advancing || !currentStep || currentStep.action) {
    return;
  }

  /* The final informational step is left with Done, not Continue. */
  if (isFinalStep()) {
    finish();

    return;
  }

  advancing = true;

  stepIndex += 1;

  renderStep();
}

/*
 * ============================================================
 * NAVIGATION AND THE END
 * ============================================================
 */
function finish() {
  const done = handlers.onFinish;

  teardown();

  done?.();
}

function exitTutorial() {
  const exit = handlers.onExit;

  teardown();

  exit?.();
}

/* An accessible announcement; a screen reader cannot see where the ring is. */
function announce(message) {
  if (!liveRegion) {
    return;
  }

  liveRegion.textContent = "";

  requestAnimationFrame(() => {
    if (liveRegion) {
      liveRegion.textContent = message;
    }
  });
}

/*
 * ============================================================
 * THE DEVICE CONTROL
 * ============================================================
 *
 * Both screens build the same control from `guide-device.js`, and both wire it
 * the same way: a change is the student's own choice, so it is respected and
 * never overwritten by detection for the rest of the session.
 */
function bindDeviceSelect(root) {
  const select = root?.querySelector("[data-device-select]");

  if (!select) {
    return;
  }

  select.value = mode();

  select.addEventListener("change", () => {
    import("./guide-device.js")
      .then((device) => {
        device.setMode(select.value, { fromStudent: true });
      })
      .catch(() => {});
  });
}

/*
 * THE MODE CHANGED - from the dropdown, or from a mouse or finger being used
 * while the tutorial runs.
 *
 * The step is NOT restarted: its instruction is re-worded, the pointer is
 * re-drawn in the other shape, and the action watch keeps its baseline - so a
 * student halfway through a drag is not made to begin again.
 */
function onModeChanged() {
  if (!overlay || !currentStep) {
    return;
  }

  renderHeader();
  renderPanel();

  pointer.dataset.mode = mode();
  pointer.innerHTML = pointerMarkup(mode());

  /*
   * THE GUIDE IS REDRAWN, NOT REPLAYED. The student is already looking at the
   * target, so a second journey would be noise; the mark is simply placed and
   * the outline kept. The target is revealed again first, because a change of
   * device is a change of what the student is holding - the panel may have
   * folded itself in the meantime, and a highlight on a control that has been
   * folded away is the same bug as one on the wrong control.
   */
  redrawForLayout().then((element) => {
    if (!overlay || !currentStep) {
      return;
    }

    ring.classList.toggle(
      "datum-tutorial-ring-arrived",
      stepState.status === "done" || Boolean(element),
    );
  });

  announce(`Instructions updated for ${optionFor(mode()).short}.`);
}

/*
 * RE-MEASURE AND RE-PLACE EVERYTHING, WITHOUT MOVING THE STUDENT ALONG.
 *
 * One function for a resize, a scroll, a panel that opened or folded, and a
 * change of device - because all four change WHERE the target is and none of
 * them changes WHICH target it is. It reveals the target again (a panel that
 * scrolled or folded may have taken it out of reach), then re-places the panel,
 * the restriction, the ring, the demonstration and the mark from the one
 * measurement they all share.
 */
async function redrawForLayout({ reveal = true } = {}) {
  if (!overlay || !currentStep) {
    return null;
  }

  const hole = await holeForStep(currentStep, { reveal });

  if (!overlay || !currentStep) {
    return null;
  }

  lastHole = hole;

  applyScrim(hole);
  applyRing(hole);
  placePanel(hole);

  if (hasDemo(currentStep)) {
    await runDemo(currentStep, { animate: false });
  } else {
    guideOnce(hole, { animate: false });
  }

  return findTarget(currentStep.target);
}

/*
 * ============================================================
 * MOUNT / TEARDOWN
 * ============================================================
 */
function mount() {
  overlay = document.createElement("div");
  overlay.className = "datum-tutorial-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "false");
  overlay.setAttribute("aria-label", "Tutorial");

  overlay.innerHTML = `
    <div class="datum-tutorial-scrim" aria-hidden="true">
      <div class="datum-tutorial-scrim-part" data-scrim-top></div>
      <div class="datum-tutorial-scrim-part" data-scrim-bottom></div>
      <div class="datum-tutorial-scrim-part" data-scrim-left></div>
      <div class="datum-tutorial-scrim-part" data-scrim-right></div>
    </div>

    <div class="datum-tutorial-ring" aria-hidden="true"></div>

    <header class="datum-tutorial-header" data-tutorial-header></header>

    <section class="datum-tutorial-panel" data-tutorial-panel
      aria-live="polite" aria-atomic="true"></section>

    <div class="datum-tutorial-pointer" aria-hidden="true"></div>

    <div class="datum-tutorial-live" role="status" aria-live="polite"></div>
  `;

  document.body.appendChild(overlay);

  scrim = overlay.querySelector(".datum-tutorial-scrim");
  ring = overlay.querySelector(".datum-tutorial-ring");
  header = overlay.querySelector("[data-tutorial-header]");
  panel = overlay.querySelector("[data-tutorial-panel]");
  pointer = overlay.querySelector(".datum-tutorial-pointer");
  liveRegion = overlay.querySelector(".datum-tutorial-live");

  /*
   * A LAYOUT CHANGE RE-PLACES THE HIGHLIGHT; IT DOES NOT MOVE THE STUDENT ON.
   *
   * IT ALSO DOES NOTHING WHEN NOTHING MOVED. The `ResizeObserver` on the body
   * fires once the moment the overlay is mounted, and an unconditional redraw
   * there would place the mark at its destination a frame after the journey
   * began - the mark would appear to teleport rather than travel. So the hole
   * is compared with the one last drawn and the redraw is skipped when it is
   * the same rectangle.
   */
  const onLayoutChange = () => {
    if (!currentStep || layoutPending) {
      return;
    }

    layoutPending = true;

    /*
     * DEFERRED BY A FRAME, AND COALESCED. A resize fires dozens of times a
     * second and a panel's own scroll fires once per wheel notch; re-measuring
     * for every one of them would fight the layout it is measuring. One redraw
     * per frame, after the layout has settled, is what keeps the highlight on
     * the control rather than a step behind it.
     */
    const settle = () => {
      layoutPending = false;

      if (!overlay || !currentStep) {
        return;
      }

      redrawForLayout();
    };

    if (typeof globalThis.requestAnimationFrame === "function") {
      globalThis.requestAnimationFrame(settle);
    } else {
      window.setTimeout(settle, 16);
    }
  };

  window.addEventListener("resize", onLayoutChange, { passive: true });
  window.addEventListener("scroll", onLayoutChange, {
    passive: true,
    capture: true,
  });

  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(onLayoutChange);
    resizeObserver.observe(document.body);

    /*
     * THE PANEL AND THE DRAWING ARE OBSERVED TOO. A Features panel that folds,
     * its section that expands, the drawing area resizing as the splitter is
     * dragged - none of these resize the body, so the target can move while the
     * body's box is unchanged.
     */
    [
      document.getElementById("drawingFeaturesPanel"),
      document.getElementById("drawingToolPanel"),
      document.querySelector(".drawing-canvas"),
    ].forEach((element) => {
      if (element) {
        resizeObserver.observe(element);
      }
    });

    /*
     * AND ANYTHING THAT SCROLLS UNDER A FIXED TARGET. A step whose control is
     * inside the Features pane must stay attached to it while that pane is
     * scrolled, even though the page itself never scrolls.
     */
    document
      .querySelectorAll(".drawing-panel-pane, .drawing-tool-list")
      .forEach((element) => {
        element.addEventListener("scroll", onLayoutChange, { passive: true });
      });
  }

  header.addEventListener("click", (event) => {
    if (event.target.closest("[data-tutorial-exit]")) {
      exitTutorial();
    }
  });

  panel.addEventListener("click", (event) => {
    if (event.target.closest("[data-tutorial-continue]")) {
      continueInformational();
    }

    if (event.target.closest("[data-tutorial-done]")) {
      finish();
    }

    if (event.target.closest("[data-tutorial-previous]")) {
      previousStep();
    }
  });

  document.addEventListener("keydown", onKeydown, true);

  handlers.onLayoutChange = onLayoutChange;

  unsubscribeMode = onModeChange(onModeChanged);
}

function onKeydown(event) {
  if (!overlay) {
    return;
  }

  if (event.key === "Escape") {
    /* Esc leaves the tutorial, not the guide: the section is shown again. */
    event.preventDefault();
    event.stopPropagation();

    exitTutorial();

    return;
  }

  /*
   * ENTER ADVANCES AN INFORMATIONAL STEP, which is the only step that has
   * nothing to perform. A step with an action is left by doing it.
   */
  if (
    event.key === "Enter" &&
    currentStep &&
    !currentStep.action &&
    document.activeElement?.closest?.(".datum-tutorial-overlay")
  ) {
    event.preventDefault();
    event.stopPropagation();

    continueInformational();
  }
}

function teardown() {
  stopActionWatch();

  /* Every demonstration frame and marker goes with the overlay. */
  clearDemo();

  /* The next tutorial starts its first journey fresh, not from this one. */
  pointerRun += 1;
  pointerAt = null;
  lastHole = null;

  if (advanceTimer !== null) {
    window.clearTimeout(advanceTimer);
    advanceTimer = null;
  }

  unsubscribeMode?.();
  unsubscribeMode = null;

  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }

  document.removeEventListener("keydown", onKeydown, true);

  if (handlers.onLayoutChange) {
    window.removeEventListener("resize", handlers.onLayoutChange);
    window.removeEventListener("scroll", handlers.onLayoutChange, {
      capture: true,
    });
  }

  if (overlay) {
    overlay.remove();
  }

  overlay = null;
  scrim = null;
  ring = null;
  header = null;
  panel = null;
  pointer = null;
  liveRegion = null;

  currentStep = null;
  tutorial = null;
  stepIndex = 0;

  stepState = { status: "pending", baseline: null, feedback: null };
  advancing = false;

  /* The guide comes back into view and back into reach. */
  document
    .querySelector(".datum-guide-dialog")
    ?.classList.remove("datum-guide-behind-tutorial");
}

/*
 * ============================================================
 * THE PUBLIC DOOR
 * ============================================================
 */
export function createTutorialOverlay(options = {}) {
  handlers = {
    onFinish: options.onFinish || (() => {}),
    onExit: options.onExit || (() => {}),
  };

  return {
    async start(nextTutorial, nextSection) {
      if (overlay) {
        teardown();
      }

      tutorial = nextTutorial;

      /*
       * THE SECTION IS NOT KEPT. The header names the TUTORIAL, which is what
       * the student chose and what the steps are about - the section is only
       * where they found it, and it is still visible in the guide underneath.
       */
      void nextSection;

      stepIndex = 0;

      /*
       * THE GUIDE GIVES THE WORKSPACE BACK WHILE THE TOUR RUNS. A tutorial asks
       * the student to press the real controls, and a modal guide in front of
       * them would make that impossible - so the dialog is held in place but
       * made untouchable, and `teardown` puts it back.
       */
      document
        .querySelector(".datum-guide-dialog")
        ?.classList.add("datum-guide-behind-tutorial");

      mount();

      /*
       * THE PRELUDE COMES FIRST, BEFORE THE FIRST STEP IS MEASURED. A tutorial
       * that starts on an object ("select the line") needs it on the sheet before
       * its first target can be resolved - otherwise the opening step's highlight
       * measures an empty panel and the student is told the control is missing.
       */
      if (nextTutorial.prelude?.recipe) {
        await prefill(nextTutorial.prelude);
      }

      await renderStep();

      announce(
        `${tutorial.title}. ${totalSteps()} steps. Follow the instruction for each one.`,
      );
    },

    stop() {
      teardown();
    },

    isRunning() {
      return Boolean(overlay);
    },

    /* Exposed so a test can drive the flow without guessing at the DOM. */
    state: () => ({
      step: stepIndex + 1,
      total: totalSteps(),
      title: currentStep?.title || "",
      status: stepState.status,
      advancing,
    }),

    /*
     * THE STEP AS IT IS BEING SHOWN, for diagnosis and for tests: which target
     * it resolved to (its help id and its key), whether that element is on
     * screen, and where the instruction panel and the restriction were put.
     */
    debugState: () => {
      const element = currentStep ? findTarget(currentStep.target) : null;

      return {
        step: stepIndex + 1,
        key: currentStep ? targetKey(currentStep.target) : "",
        helpTarget: currentStep?.target?.helpTarget || "",
        resolved: Boolean(element),
        resolvedId: element?.getAttribute?.("data-help-target") || element?.id || "",
        missing: currentStep ? missingFor(targetKey(currentStep.target)) : null,
        hole: lastHole ? { ...lastHole } : null,
        pointer: pointerAt ? { ...pointerAt } : null,
      };
    },
  };
}

/*
 * GIVE THE TUTORIAL SHEET SOMETHING TO WORK ON.
 *
 * A tutorial about SELECTING a line needs a line, and asking the student to
 * draw one first would double a lesson about selection. The shape is written
 * through the model's own factory, on the tutorial workspace's objects, so it
 * behaves exactly like anything the student draws - and it goes with the
 * scratch sheet when the tutorial ends.
 */
async function prefill(prelude) {
  try {
    const workspace = await import("./guide-workspace.js");

    if (!workspace.isTutorialWorkspaceActive() || workspace.tutorialObjects().length) {
      return;
    }

    const model = await import("../model/drawing-state.js");
    const editor = await import("../../features/workspace/editor-state.js");

    const engine = model.default || model.enggDrawingState;

    const drawing = editor.drawingState || editor.editorState.drawingState;

    const factory = engine.geometryFactories?.[prelude.recipe];

    if (typeof factory !== "function") {
      return;
    }

    const object = factory(
      { x: 80, y: 60 },
      { x: 220, y: 60 },
      { style: { ...drawing.styleDefaults } },
    );

    engine.addObject(drawing, object);

    /* The prefill is not the student's edit, so it joins no history entry. */
    drawing.history.past = [];
    drawing.history.future = [];

    engine.clearInteraction?.(drawing);

    /*
     * A PREFILLED OBJECT IS THE STEP'S SUBJECT, so it is SELECTED - a step about
     * its properties needs that selection for the Features tab to have anything
     * in it, and the object has to be the one the canvas's grips belong to.
     */
    drawing.selection = {
      ...drawing.selection,
      selectedObjectIds: [object.id],
    };

    const render = await import(
      "../../components/layout/workspace/canvas-render.js"
    );

    render.renderCurrentDrawing();
  } catch (error) {
    /*
     * A PREFILL THAT FAILS MUST NOT STOP THE TUTORIAL. The steps that need the
     * shape say what to do, and a student can draw it themselves - so the
     * failure is silent rather than a dead tutorial.
     */
  }
}

const enggGuideTutorial = {
  createTutorialOverlay,
};

export default enggGuideTutorial;
