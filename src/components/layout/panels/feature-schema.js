/*
 * ============================================================
 * THE FEATURE SCHEMA - WHAT CAN BE EDITED ON A SELECTION
 * ============================================================
 *
 * The Features tab is a UNIVERSAL editor: it describes whatever is selected,
 * whichever tool category made it. That description is data, not markup:
 *
 *   groupsFor(object)        the sections and fields one object offers
 *   readField(object, key)   the object's CURRENT value for a field
 *   writeField(object, key)  apply a new value to that field
 *   supportsTransform(obj)   whether Transform applies at all
 *
 * Adding a category is adding an entry to `GROUPS`; the pane that renders it
 * does not learn about Geometry, and Geometry does not leak into an
 * annotation, a force or a beam.
 *
 * A FIELD IS DECLARED ONCE, AND APPLIES WHERE IT IS DECLARED. Every field has
 * an `applies` predicate, so a selection of a Line and a Circle exposes the
 * shared Appearance and Transform, a mixed selection still exposes a Polygon's
 * Number of Sides for the polygons in it, and nothing invents a property for
 * an object that does not have one.
 *
 * MIXED VALUES ARE READ FROM THE SELECTION, NOT GUESSED HERE. `readField`
 * answers for ONE object; the pane compares those answers across compatible
 * objects and shows a mixed state when they disagree. That keeps "what is the
 * value" and "do they all agree" separate responsibilities.
 */

import { NOTE_FONTS, noteTextStyle } from "../../../shared/typography/note-text-style.js";
import {
    FONT_PX_MAX,
    FONT_PX_MIN,
    SECONDARY_FONT_PX,
    fontSizeOf
} from "../../../shared/typography/canvas-typography.js";
import enggFeatureGeometry from "../../../shared/geometry/feature-geometry.js";
import { STRESS_COLOURS } from "../../../shared/geometry/stress-element.js";
import { BOUNDARY_EDGES, boundaryEquation } from "../../../shared/geometry/boundary-stress.js";
import dimensions from "../../../features/workspace/model/dimensions/dimension-model.js";
import { drawingState } from "../../../features/workspace/editor-state.js";
import { isProcessDiagram } from "../../../features/workspace/model/thermodynamics/saturation-curve.js";
import enggPipeDuct from "../../../features/workspace/model/fluids/pipe-duct.js";
import enggFlowArrow from "../../../features/workspace/model/fluids/flow-arrow.js";
import { THICKNESS_PRESETS } from "../../../tool-library/shared/primitives/tikz-primitives.js";
import { toolIcons } from "../toolbar/tools.js";
import { isDynamicsObject, dynamicsTypeOf } from "../../../features/workspace/dynamics/dynamics-tools.js";
import { isBlock, isControlSymbol, isGain, isPlant, isSum, plantNodeLabel, plantValue, setPlantNodeLabel, setPlantValue, setSumInputSign, sumInputSign } from "../../../shared/model/plant.js";
import { isSignalLine } from "../../../shared/model/signal-line.js";
import { editorState } from "../../../features/workspace/editor-state.js";
import enggReducer from "../../../features/workspace/model/fluids/reducer-expander.js";
import enggEquipment from "../../../features/workspace/model/fluids/inline-equipment.js";
import enggVessel from "../../../features/workspace/model/fluids/reservoir-tank.js";
import enggFluidLevel from "../../../features/workspace/model/fluids/fluid-level.js";
import enggFlowArrows from "../../../features/workspace/model/fluids/flow-arrows.js";
import enggPressureProfile from "../../../features/workspace/model/fluids/pressure-profile.js";
import enggFlowProfile from "../../../features/workspace/model/fluids/flow-profile.js";
import enggSectionPlane from "../../../features/workspace/model/fluids/section-plane.js";
import enggHeatModel from "../../../features/workspace/model/heat-transfer/heat-model.js";
import enggQuantities from "../../../shared/units/quantities.js";
import enggMathModel from "../../../features/workspace/math/math-model.js";
import rotationalArrow from "../../../features/workspace/model/analysis/rotational-arrow.js";
import rotationalArrowSupport from "../../../shared/rendering/latex/symbol-sizes.js";
import { isSupportType } from "../../../shared/model/feature-types.js";
import { BEAM_HALF_DEPTH } from "../../../shared/rendering/latex/symbol-sizes.js";

/*
 * A BEAM'S THICKNESS RANGE, in drawing units.
 *
 * The floor is a bar still wider than its own outline at the default pen, and
 * the ceiling is far thicker than any beam a sheet carries - so a typed value
 * is bounded rather than refused, and an absurd one cannot make the drawing
 * unreadable. Neither bound is a default: a beam that was never edited keeps
 * the thickness it already had.
 */
const BEAM_THICKNESS_MIN = 1;
const BEAM_THICKNESS_MAX = 200;

const COORDINATE_SYSTEM = "coordinate-system-2d";

/*
 * THE RUN LOOKUP A PANEL EDIT USES TO RE-ANCHOR AN ELBOW.
 *
 * INITIALISED LAZILY, FROM INSIDE THE ACCESSOR ITSELF, because this module takes
 * part in an import cycle: the editor pane (which wires the lookup) is loaded
 * WHILE this module is still evaluating, so ANY module-scope binding - a `let` or
 * a `const` object alike - is still in its temporal dead zone when the setter
 * runs. A FUNCTION DECLARATION is hoisted with its body, so the accessors are
 * callable immediately and the storage they share is created on first use.
 *
 * See `keepConnectedEndOnPipe` for why a field module takes a lookup rather than
 * importing the live document.
 */
function elbowLookupStore() {
    if (!elbowLookupStore.store) {
        elbowLookupStore.store = { run: null };
    }

    return elbowLookupStore.store;
}

function elbowLookupOf() {
    const run = elbowLookupStore().run;

    return typeof run === "function" ? run : null;
}

/*
 * The nine Geometry types the Features tab specifies in detail. They are the
 * `appearance`, `object` and `transform` core of a Geometry selection; every
 * other type keeps its own values and gains the same core only where its
 * underlying object genuinely has those properties.
 */
export const GEOMETRY_TYPES = new Set([
    "point",
    "line",
    "triangle",
    "rectangle",
    "circle",
    "arc",
    "polygon",
    "freeform-polygon",
    COORDINATE_SYSTEM
]);

const CLOSED_SHAPES = new Set(["triangle", "rectangle", "circle", "polygon", "freeform-polygon"]);

/* The types a fill (and therefore a fill colour) means anything for. */
const FILLABLE = new Set([
    ...CLOSED_SHAPES,

    /*
     * A PIPE / DUCT IS A CLOSED REGION TOO. Its two walls enclose the bore, and
     * that area can be filled - the drawing convention for a solid or insulated
     * run. Fill is OFF by default (the fill mode starts at none), so a pipe is
     * drawn as two open lines unless the student asks for more.
     */
    "pipe-duct",
    "elbow",
    "particle",
    "rigid-body",

    /*
     * THE SCHEMATIC SHAPES THAT ENCLOSE A REGION: a taper, a valve's body, a
     * vessel, an inline symbol's circle, the graph's frame. A fluid level, a
     * free arrow and a section trace are open marks, so they are not here.
     */
    "reducer-expander",
    "pump",
    "valve",
    "flow-meter",
    "reservoir-tank",
    "pressure-profile",

    /*
     * THE MATH OBJECTS THAT ENCLOSE A REGION: a Plot's background and a Slope
     * Triangle's interior. A Point, a Vector, an Equation and a Tangent are
     * open marks, so they are not here - their fill is transparent by default
     * and has nothing to fill.
     */
    "math-plot",
    "math-slope-triangle"
]);

/*
 * THE TYPES WHOSE FILL IS A REGION BETWEEN TWO BOUNDARIES.
 *
 * A run's fill closes its two walls and its two end edges; an elbow's closes its
 * two arcs and the two end edges. They are filled shapes in the same sense as a
 * closed polygon - one region, filled behind its own outline.
 */
const FLOW_PATH_FILLABLE = new Set(["pipe-duct", "elbow", "junction", "reducer-expander"]);

/*
 * ============================================================
 * THE STATICS FEATURE TYPES
 * ============================================================
 *
 * Every object the Statics toolbar can create, declared ONCE, so the Features
 * tab, the reference set and the analysis set cannot disagree about which types
 * they are talking about. A type added here is an Appearance and a Transform
 * away from being edited like the rest of the sheet.
 */
const STATICS_BODY_TYPES = Object.freeze([
    "particle",
    "rigid-body",
    "beam",
    "truss",
    "cable",
    "shaft"
]);

const STATICS_LOAD_TYPES = Object.freeze(["force", "load", "varying-load", "moment"]);

const STATICS_SUPPORT_TYPES = Object.freeze([
    "pin-support",
    "roller-support",
    "fixed-support",
    "smooth-support"
]);

const STATICS_CONNECTION_TYPES = Object.freeze([
    "pin-connection",
    "fixed-connection",
    "slider-connection",
    "connection"
]);

const STATICS_ANALYSIS_TYPES = Object.freeze([
    "resultant",
    "force-components",
    "analysis-diagram",
    "shear-force-diagram",
    "bending-moment-diagram",
    "axial-force-diagram"
]);

/* The four reference tools. Their geometry types are shared with ordinary
 * drawing, so membership is decided by the Statics role recorded at creation
 * - see `isStaticsReference`. */
const STATICS_REFERENCE_GEOMETRY = Object.freeze(["point", "line", "arc"]);

/*
 * THE APPLIED MOMENT IS A STATICS OBJECT IN EVERY SENSE BUT ONE: ITS LABEL.
 *
 * A moment's words ARE its name - the panel offers exactly one naming control
 * for it, `name`, and nothing else writes text onto the sheet for it - so a
 * separate Label row beside that Name would be a second door to the same
 * nothing. The two Object field lists below are therefore stated ONCE, and the
 * moment's own heading (in `staticsSectionsFor`) is the only one that leaves
 * `label` out.
 */
/*
 * A LOAD STATES A MAGNITUDE, NOT A UNIT.
 *
 * The Unit choice was a second door to a value the drawing never printed and
 * the source never wrote, so a load's magnitude is a plain number here - for a
 * distributed load and a varying distributed load alike.
 */
const STATICS_LOAD_OBJECT_FIELDS = Object.freeze([
    "name",
    "label",
    "fixed",
    "staticsMagnitude",
    "loadDirection"
]);

/*
 * A MOMENT'S OBJECT SECTION: the same fields, plus its own action.
 *
 * A moment has no magnitude box (its magnitude IS the number beside it), so it
 * keeps the shared Change Direction action and drops `staticsMagnitude`, which
 * already excludes it.
 */
const MOMENT_OBJECT_FIELDS = Object.freeze(
    STATICS_LOAD_OBJECT_FIELDS.filter((key) => key !== "label")
);

/*
 * THE APPLIED MOMENT'S OWN SECTION ORDER.
 *
 * Object, Appearance, Transform - the same three sections every Statics object
 * shows - with TWO rows added to Transform: the symbol's SIZE and its
 * DIRECTION. Both are the symbol's presentation about its application point,
 * which is exactly what Transform is for, so neither gets a section of its
 * own.
 *
 * THE ORDER IS THE SPECIFIED ONE: X Shift, Y Shift, Rotate, then Size, then
 * Reverse Direction.
 */
const MOMENT_TRANSFORM_FIELDS = Object.freeze([
    "momentSize"
]);

const STATICS_PANEL_TYPES = Object.freeze([
    ...STATICS_BODY_TYPES,
    ...STATICS_LOAD_TYPES,
    ...STATICS_SUPPORT_TYPES,
    ...STATICS_CONNECTION_TYPES,
    ...STATICS_ANALYSIS_TYPES
]);

/*
 * The types that carry a MAGNITUDE of their own. A moment states it as
 * `magnitude` too, but edits it with its direction instead, so it is excluded
 * where this set is used rather than being given two doors to one value.
 */
const FINITE_MAGNITUDE_TYPES = new Set(["force", "resultant", "load", "varying-load", "moment"]);

/*
 * THE LOAD TYPES WHOSE DIRECTION CAN BE REVERSED, named once.
 *
 * Statics and Solid Mechanics share these stored types, so one list covers both
 * sections. `resultant` is not here: it is DERIVED from the forces it sums, so
 * reversing it would disagree with the forces it was computed from.
 */
const REVERSIBLE_LOAD_TYPES = new Set(["force", "load", "varying-load", "moment"]);

/*
 * ============================================================
 * READING AND REVERSING A LOAD'S DIRECTION
 * ============================================================
 *
 * TWO SMALL FUNCTIONS, used by the panel row AND by anything that wants to
 * reverse a load without a panel (a command, a test, the integration API). They
 * are the ONE statement of what reversing means for each load, so a second
 * implementation cannot describe a different half turn.
 *
 * Each works on the STORED geometry and nothing else: no property is invented,
 * no magnitude is negated, and no coordinate moves. That is what keeps the
 * canvas, the source writer and a saved file in agreement after a reversal.
 */

/* The load's current sense, as 0 (as drawn) or 1 (reversed). */
function readLoadDirection(object) {
    const geometry = object?.geometry || {};

    if (object?.type === "moment") {
        const direction =
            geometry.direction != null
                ? String(geometry.direction)
                : geometry.clockwise === true
                    ? "CW"
                    : "CCW";

        /*
         * THE MOMENT IS THE ONE LOAD WHOSE SENSE HAS A NAME, so it is the one
         * that reads its state from that name. `geometry.clockwise` is the old
         * spelling of the same fact, and a file that carried it must read the
         * same way as one written since.
         */
        return direction === "CW" ? 1 : 0;
    }

    if (object?.type === "force") {
        /*
         * A POINT LOAD IS REVERSED WHEN ITS STORED SPAN IS.
         *
         * The span is the truth for both the canvas and the writer, so the flag
         * is DERIVED from it rather than stored beside it: `headFlip` is set
         * when the arrow was turned, and a load with no flag is as drawn. This
         * is why reversing twice restores the first state exactly - the second
         * reversal removes the flag and swaps the span back.
         */
        return geometry.headFlip === 180 ? 1 : 0;
    }

    return geometry.reversed === true ? 1 : 0;
}

/*
 * Write the load's sense. `reversed === true` turns the load through a half
 * turn; `false` restores it AS DRAWN - not to some fixed orientation, so the
 * pair of calls always undoes the other.
 */
function writeLoadDirection(object, reversed) {
    const geometry = object?.geometry || {};

    if (object?.type === "moment") {
        /*
         * THE MOMENT'S SENSE IS A WORD, AND THE WORD IS THE STATE.
         *
         * A moment has no "as drawn" flag to consult, so the request IS the
         * state: `reversed` means clockwise, otherwise anticlockwise. That
         * makes the button flip the current word on every press - CCW, CW,
         * CCW, ... - and never a fixed one.
         */
        object.geometry = {
            ...geometry,
            direction: reversed ? "CW" : "CCW"
        };

        /* The old flag is kept in step, so an old file cannot disagree. */
        delete object.geometry.clockwise;

        return true;
    }

    if (object?.type === "force") {
        /*
         * A POINT LOAD IS ROTATED ABOUT ITS APPLICATION POINT.
         *
         * The stored span is the truth for both the canvas and the writer, so
         * the half turn is written into the span: the head goes to the tail's
         * place and the tail to the head's. THE LENGTH IS UNCHANGED (it is the
         * same two points), the magnitude is untouched, and the position is the
         * same point - so the arrow turns in place rather than sliding across
         * the sheet. `geometry.angle`, `magnitude` and the drawn vector are
         * rewritten together, so nothing is left describing the old sense.
         */
        const start = geometry.start;
        const end = geometry.end;

        if (!start || !end) {
            return false;
        }

        const delta = (reversed ? 1 : 0) - readLoadDirection(object);

        if (delta === 0) {
            return true;
        }

        const head = { x: end.x, y: end.y };

        object.geometry = {
            ...geometry,
            start: head,
            end: { x: start.x, y: start.y },

            /*
             * THE APPLICATION POINT DOES NOT MOVE.
             *
             * `position` is where the force ACTS - the canvas projects it as
             * the anchor and the writer places the symbol from it - so it is the
             * one thing a reversal must not touch. The stored `start` is where
             * the student began the arrow and does move, which is why the two
             * are different fields and why only `start` is rewritten here.
             */
            angle: (Math.atan2(start.y - end.y, start.x - end.x) * 180) / Math.PI,
            magnitude: Math.hypot(end.x - start.x, end.y - start.y)
        };

        /*
         * THE FLAG EXISTS ONLY WHILE THE LOAD IS REVERSED.
         *
         * `readLoadDirection` reads the flag, so reversing twice must leave NO
         * flag behind rather than the same flag set to 0 - otherwise the undo
         * of a reversal would differ from a load that was never reversed, in
         * the saved file and in a strict comparison alike.
         */
        if (reversed) {
            object.geometry.headFlip = 180;
        } else {
            delete object.geometry.headFlip;
        }

        return true;
    }

    /*
     * A DISTRIBUTED LOAD OR A VARYING LOAD: ONE FLAG, TOUCHING NOTHING ELSE.
     *
     * `reversed` is the flag the renderer and the writer both read, and the
     * comment above it in `load-profile.js` is the reason it is a flag rather
     * than a negated angle: the span, the intensity profile and the side the
     * field is drawn on stay exactly where the student put them, and only the
     * arrowheads turn.
     *
     * THE FLAG IS REMOVED, NOT SET TO FALSE, when the load is put back: a load
     * that was never reversed and one that was reversed twice are then the same
     * object, in memory and in the saved file.
     */
    object.geometry = { ...geometry };

    if (reversed) {
        object.geometry.reversed = true;
    } else {
        delete object.geometry.reversed;
    }

    return true;
}

/*
 * The types whose stroke can be dashed, dotted or otherwise styled.
 *
 * THE DYNAMICS SYMBOLS ARE HERE because every one of them is drawn with a pen:
 * a spring's zigzag, a damper's outline and a vector's shaft.
 * Without them the Appearance section would be missing from exactly the tools
 * that need a colour and a weight most.
 */
const STROKE_TYPES = new Set([
    "line",
    "particle",
    "triangle",
    "rectangle",
    "circle",
    "arc",
    "polygon",
    "freeform-polygon",
    "polyline",
    "rigid-body",
    COORDINATE_SYSTEM,
    "dynamics-polar-vector",
    "dynamics-angular-vector",
    	"dynamics-spring",
    	"dynamics-damper",
    	"dynamics-spring-damper",
    	"dynamics-pulley",

    	/*
    	 * A PIPE / DUCT AND AN ELBOW ARE DRAWN WITH A PEN TOO, so they get the same
    	 * Appearance section as a Line: one colour and one thickness for BOTH
    	 * boundary walls. The two edges are generated from one style, so there is
    	 * deliberately no way to give them different colours.
    	 */
    	"pipe-duct",
    	"elbow",

    	/*
    	 * A FLOW ARROW IS DRAWN WITH A PEN TOO: one outline colour and one
    	 * thickness for the arrowhead. Its Line Style applies to the head's
    	 * outline; its Colour and Thickness are the same controls a run gets.
    	 */
    	"flow-arrow",

    	/*
    	 * THE SCHEMATIC FLUIDS TOOLS: every one of them is drawn with a pen, so
    	 * every one gets the SAME Line Style, Outline Colour and Thickness the rest
    	 * of the drawing uses - rather than a second appearance implementation.
    	 */
    	"reducer-expander",
    	"pump",
    	"valve",
    	"flow-meter",
    	"reservoir-tank",
    	"fluid-level",
    	"flow-direction-diagram",
    	"pressure-profile",
    	"section-plane",

    	/*
    	 * THE MATH OBJECTS ARE DRAWN WITH A PEN TOO, so every one of them gets the
    	 * same Line Style, Outline Colour and Thickness the rest of the drawing
    	 * uses. An Equation is the exception: its ink is its text, so it takes the
    	 * colour and the fill but not a line style - see its own section.
    	 */
    	"math-point",
    	"math-vector",
    	"math-plot",
    	"math-equation",
    	"math-tangent",
    	"math-slope-triangle",

    	/*
    	 * THE HEAT TRANSFER OBJECTS ARE DRAWN WITH A PEN TOO.
    	 *
    	 * Every one of them gets the SAME Line Style, Outline Colour and
    	 * Thickness the rest of the drawing uses - the shared Appearance rows -
    	 * rather than a second appearance implementation. Without them the
    	 * Appearance section was EMPTY for every Heat Transfer object and the
    	 * panel dropped it entirely.
    	 */
    	"thermal-region",
    	"wall-slab",
    	"composite-wall",
    	"fin",
    	"heat-path",
    	"thermal-arrow",
    	"thermal-boundary",
    	"thermal-contact",
    	"heat-source-sink",
    	"thermal-circuit-node",
    	"thermal-circuit-element",
    	"temperature-marker",
    	"isotherm",
    	"control-volume",

    	/*
    	 * THE STATICS OBJECTS ARE ALL DRAWN WITH A PEN.
    	 *
    	 * A beam, a force, a load, a moment, a support and a connection are the
    	 * drawing's own ink, so every one of them gets the SAME Line Style, Outline
    	 * Colour and Thickness rows. Without them the Appearance section was empty
    	 * for a support, which then lost the section altogether - so a beam could be
    	 * re-coloured and the support standing on it could not.
    	 */
    	...STATICS_PANEL_TYPES
    ]);

/*
 * ============================================================
 * THICKNESS: THE NAMED PRESETS AND THEIR WIDTHS
 * ============================================================
 *
 * Six presets, no Hairline. The numbers come from the primitives' own table so
 * a named width chosen here and one read back from a saved file resolve to the
 * same stroke - there is one conversion, and it already exists.
 *
 * A stored width that is not a preset is "Custom", with its own numeric field.
 */
/*
 * ============================================================
 * THICKNESS: THE NAMED PRESETS AND THEIR WIDTHS
 * ============================================================
 *
 * Seven presets, from Ultra Thin to Ultra Thick. The numbers come from the
 * primitives' own table (`tikz-style.js`) so a named width chosen here and one
 * read back from a saved file resolve to the same stroke - there is one
 * conversion, and it already exists.
 *
 * THE VALUES ARE POINTS, and they are TikZ's own: `thin` is 0.4pt because that
 * is what `thin` means to TikZ. A nominal width is a PHYSICAL size, which is what
 * lets the export reduce it with the drawing and produce a stroke that reads
 * correctly at the figure's real size. The model keeps whichever preset the
 * student chose and is never rewritten by an export.
 *
 * A stored width that is not a preset is "Custom", with its own numeric field.
 */
export const THICKNESS_OPTIONS = [
    { value: "ultra-thin", label: "Ultra Thin", width: THICKNESS_PRESETS["ultra-thin"] },
    { value: "very-thin", label: "Very Thin", width: THICKNESS_PRESETS["very-thin"] },
    { value: "thin", label: "Thin", width: THICKNESS_PRESETS.thin },
    { value: "semi-thick", label: "Semi-Thick", width: THICKNESS_PRESETS["semi-thick"] },
    { value: "thick", label: "Thick", width: THICKNESS_PRESETS.thick },
    { value: "very-thick", label: "Very Thick", width: THICKNESS_PRESETS["very-thick"] },
    { value: "ultra-thick", label: "Ultra Thick", width: THICKNESS_PRESETS["ultra-thick"] }
];

/*
 * A PARTICLE: the three standard sections and nothing else.
 *
 * Object holds its name and Fix; Appearance holds the one
 * thing that is painted - the fill of its disc; Transform holds where the disc
 * sits and how big it is, plus its mass properties. There is no line style, no
 * outline weight and no rotation, because the symbol has none of them.
 */
const PARTICLE_GROUPS = [
    { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
    {
        id: "appearance",
        heading: "Appearance",
        fields: ["fill"]
    },
    {
        id: "transform",
        heading: "Transform",
        fields: [],
        transform: true
    }
];

/*
 * AN ANGULAR VECTOR: a directed arc, so it has a direction, a sweep and an
 * arrowhead. Its label is optional like every other Dynamics symbol's.
 */
const ANGULAR_VECTOR_GROUPS = [
    { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
    {
        id: "appearance",
        heading: "Appearance",
        fields: ["lineType", "stroke", "lineWidth", "customWidth", "dynamics.arrowheadSize", "dynamics.angularArrow"]
    },
    {
        id: "transform",
        heading: "Transform",
        fields: [],
        transform: true
    }
];

/*
 * A RIGID BODY: its label, how it is outlined and filled, where it sits and
 * how big it is, whether it shows its centre, and its mass properties.
 *
 * THE SIZE IS A TRANSFORM PROPERTY, not a geometry one: width, height, position
 * and rotation are the four numbers the corner and rotation handles write, so
 * the panel row and the handle are the same edit.
 */
const RIGID_BODY_GROUPS = [
    { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
    {
        id: "appearance",
        heading: "Appearance",
        fields: [
            "lineType",
            "stroke",
            "lineWidth",
            "customWidth",
            "fillMode",
            "fill"
        ]
    },
    {
        id: "transform",
        heading: "Transform",
        fields: [],
        transform: true
    }
];

/*
 * A POLAR VECTOR: a directed segment. Origin, magnitude and angle are the
 * Transform (exactly the values its two endpoint handles write), and the
 * Geometry section holds what is specific to the tool - its components, the
 * arrowhead and where its label sits.
 */
const POLAR_VECTOR_GROUPS = [
    { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
    {
        id: "appearance",
        heading: "Appearance",
        fields: ["lineType", "stroke", "lineWidth", "customWidth", "dynamics.arrowheadSize", "dynamics.polarArrow"]
    },
    {
        id: "transform",
        heading: "Transform",
        fields: [],
        transform: true
    }
];

export const CUSTOM_THICKNESS_MIN = 0.05;
export const CUSTOM_THICKNESS_MAX = 20;
export const CUSTOM_THICKNESS_STEP = 0.05;

/*
 * WHICH PRESET A STORED WIDTH IS.
 *
 * The model accepts BOTH forms - a number (0.4) and a preset's own name ("thin") -
 * because a saved document and a tool default may carry either, and the
 * primitives' resolver reads both. So both are recognised here: a numeric width
 * matches the preset with that width, and a named one IS that preset. Anything
 * else is Custom, which is the honest answer for a width the presets cannot
 * describe.
 */
/*
 * WHICH PRESET A STORED WIDTH IS.
 *
 * The model accepts BOTH forms - a number (0.4) and a preset's own name ("thin") -
 * because a saved document and a tool default may carry either, and the
 * primitives' resolver reads both. So both are recognised here: a numeric width
 * matches the preset with that width, and a named one IS that preset.
 *
 * THE OLD PRESET NAMES ARE STILL UNDERSTOOD. A drawing saved before the presets
 * became TikZ's physical points carries "normal" or "medium", and a sheet that
 * opens with its Thickness control blank would look as though the width had been
 * lost. They map to the nearest current preset - the width the student was used
 * to seeing - rather than to Custom, which would suggest a value they never
 * typed.
 */
const LEGACY_PRESETS = {
    normal: "thin",
    medium: "semi-thick",
    hairline: "ultra-thin"
};

/*
 * THE OLD NUMERIC PRESETS, for a file saved before the switch.
 *
 * The widths the panel used to store were model units on a different scale; a
 * drawing that carries one is given the CURRENT preset that was drawn closest to
 * it, so the control opens showing a width rather than Custom.
 */
const LEGACY_WIDTHS = [
    { width: 0.25, preset: "very-thin" },
    { width: 0.5, preset: "thin" },
    { width: 0.75, preset: "semi-thick" },
    { width: 1.25, preset: "thick" },
    { width: 2, preset: "very-thick" },
    { width: 3, preset: "ultra-thick" }
];

function presetOfWidth(width) {
    if (typeof width === "string") {
        const named = width.toLowerCase();

        if (THICKNESS_OPTIONS.some((option) => option.value === named)) {
            return named;
        }

        return LEGACY_PRESETS[named] || "custom";
    }

    const match = THICKNESS_OPTIONS.find((option) => Math.abs(option.width - width) < 1e-9);

    if (match) {
        return match.value;
    }

    const legacy = LEGACY_WIDTHS.find((entry) => Math.abs(entry.width - width) < 1e-9);

    return legacy ? legacy.preset : "custom";
}

/*
 * The Thickness control's value. An absent width is Normal, which is what the
 * rest of the application already treats it as; a width that is not one of the
 * presets is Custom.
 */
export function thicknessOf(object) {
    const stored = object?.style?.lineWidth;

    if (stored === undefined || stored === null || stored === "") {
        return "thin";
    }

    /*
     * THE CUSTOM MARKER WINS OVER THE NUMBER.
     *
     * A width of exactly 2 is also the "thick" preset, so a number alone cannot
     * say whether the student CHOSE thick or typed 2. `style.lineWidthCustom`
     * records that second case - it is the only way Custom survives a save, and
     * without it the control would silently switch the student back to a preset
     * after any edit. Choosing a preset clears it.
     */
    if (object?.style?.lineWidthCustom === true) {
        return "custom";
    }

    const width = typeof stored === "string" ? stored.trim().toLowerCase() : Number(stored);

    if (typeof width === "string" && (!/^[-\d.]+$/.test(width) || width === "")) {
        /* A NAME, not a number: it either is a preset or it is not one we know. */
        return presetOfWidth(width);
    }

    return Number.isFinite(Number(width)) && Number(width) > 0 ? presetOfWidth(Number(width)) : "normal";
}

/*
 * The numeric width the Custom box shows. A stored NAME is resolved through the
 * one preset table, so a "thin" line opens its Custom box at 0.4 rather than at
 * NaN.
 */
export function customThicknessOf(object) {
    const stored = object?.style?.lineWidth;

    if (typeof stored === "string") {
        const preset = THICKNESS_OPTIONS.find((option) => option.value === stored.toLowerCase());

        return preset ? preset.width : THICKNESS_PRESETS.thin;
    }

    return Number.isFinite(stored) && stored > 0 ? stored : THICKNESS_PRESETS.thin;
}

/* ============================================================
 * COLOUR
 * ============================================================ */

/*
 * The stroke a feature is actually painted with. An absent stroke follows the
 * application's default line colour, and the panel shows that same value - so
 * "no colour chosen" is displayed as the ink the student can see rather than as
 * an empty swatch that would imply "no line".
 */
const LIGHT_DEFAULT_STROKE = "#193335";

function defaultStroke() {
    /*
     * The canvas reads its own default from the theme, which is set on the root
     * element after a theme change. Asking the document keeps one answer: the
     * swatch shows the colour the line is really drawn in, in either theme.
     */
    const dom = globalThis.document;
    const resolved = dom?.documentElement
        ? dom.defaultView?.getComputedStyle?.(dom.documentElement)
              ?.getPropertyValue?.("--datum-canvas-ink")
              ?.trim()
        : "";

    return /^#[0-9a-fA-F]{6}$/.test(resolved || "") ? resolved : LIGHT_DEFAULT_STROKE;
}

export function strokeOf(object) {
    const stroke = String(object?.style?.stroke || "");

    return /^#[0-9a-fA-F]{6}$/.test(stroke) ? stroke : defaultStroke();
}

export function fillModeOf(object) {
    return String(object?.style?.fillMode || "none").toLowerCase() === "solid" ? "solid" : "none";
}

export function fillColourOf(object) {
    const fill = String(object?.style?.fill || "");

    if (/^#[0-9a-fA-F]{6}$/.test(fill) && fill.toLowerCase() !== "none") {
        return fill;
    }

    return strokeOf(object);
}

function setStroke(object, value) {
    if (!/^#[0-9a-fA-F]{6}$/.test(String(value || ""))) {
        return false;
    }

    object.style = { ...(object.style || {}), stroke: value };

    return true;
}

function setFillMode(object, value) {
    if (value !== "none" && value !== "solid") {
        return false;
    }

    const style = { ...(object.style || {}), fillMode: value };

    if (value === "solid" && !fillColourOf(object)) {
        style.fill = strokeOf(object);
    }

    if (value === "none") {
        style.fill = "none";
    }

    object.style = style;

    return true;
}

function setFillColour(object, value) {
    if (!/^#[0-9a-fA-F]{6}$/.test(String(value || ""))) {
        return false;
    }

    object.style = { ...(object.style || {}), fill: value, fillMode: "solid" };

    return true;
}

/* ============================================================
 * LABELS
 * ============================================================ */

/*
 * THE FEATURE'S `name` IS NOT ITS LABEL. `name` is what the object is called in
 * the inventory ("Line 3"); `label` is what is written beside it on the sheet.
 * The Label field writes the latter, so renaming an object and annotating it
 * stay two different things.
 *
 * A Line, a Point and an Annotation all have one, so it is declared once for
 * every object rather than per type.
 */
export function labelOf(object) {
    return typeof object?.label === "string" ? object.label : "";
}

/*
 * AN OBJECT'S NAME IS ITS LABEL.
 *
 * The object model has always carried both - `name` for the inventory and
 * `label` for text drawn beside the shape - and the panel now offers ONE field.
 * It reads whichever the object has, and writes BOTH, so a name typed in the
 * panel reaches the inventory, the source header and the drawing together, and
 * a Dynamics symbol's optional label is the same single control.
 */
export function nameOf(object) {
    return String(object?.name ?? "");
}

export function textOfAnnotation(object) {
    if (!object || object.type !== "annotate") {
        return "";
    }

    return typeof object.text === "string" ? object.text : "";
}

/* ============================================================
 * THE COORDINATE SYSTEM'S OWN TOGGLES AND TEXT
 * ============================================================ */

function showXAxisOf(object) {
    return object?.geometry?.showXAxis !== false;
}

function showYAxisOf(object) {
    return object?.geometry?.showYAxis !== false;
}

function showLabelsOf(object) {
    return object?.geometry?.showLabels !== false;
}

function axisLabelOf(object, key, fallback) {
    const stored = object?.geometry?.[key];

    return typeof stored === "string" ? stored : fallback;
}

/* ============================================================
 * THE FIELD TABLE
 * ============================================================
 *
 * Each field is:
 *
 *   key        the property name, also the `data-feature-field` hook
 *   label      the visible row label
 *   kind       "choice" | "segmented" | "colour" | "toggle" | "number" | "text"
 *   applies    whether this field belongs to this object at all
 *   read       the object's current value
 *   write      apply a value; return false when it was refused
 *   options    the choices for a choice/segmented field
 *   min/step/integer   the bounds of a numeric field
 *   visible    a follow-on rule - a field with no `visible` is always shown
 */
const ANNOTATE_ARROWHEAD_KINDS = new Set(["arrow", "leader", "callout"]);
const ANNOTATE_ARROWHEAD_VALUES = new Set(["closed", "open", "none"]);
const ARROW_VALUES = new Set(["none", "open", "filled", "bar"]);

const ARROW_OPTIONS = [
    { value: "none", label: "None" },
    { value: "open", label: "Open Arrow" },
    { value: "filled", label: "Filled Arrow" },
    { value: "bar", label: "Bar" }
];

function noteStyleField(key, kind, label, extra = {}) {
    return {
        kind, label, ...extra,
        applies: object => object.type === "annotate" && object.annotateKind === "note",
        read: object => noteTextStyle(object.style)[key],
        write: (object, value) => {
            if (kind === "number" && !Number.isFinite(Number(value))) return false;
            if (extra.options && !extra.options.some(option => option.value === value)) return false;
            object.style = {...object.style, [key]:noteTextStyle({...object.style, [key]:value})[key]};
            return true;
        }
    };
}

/*
 * THE UNIVERSAL NAME FIELD.
 *
 * NAME IS NOT LABEL. `name` identifies the object in the inventory, the tree and
 * the source header; `label` is the text drawn on the sheet. This field used to
 * write BOTH, which meant renaming "Line 3" to "Wall" printed "Wall" on the
 * drawing - a change to how the student files an object silently changing what
 * it says. The two are now separate rows, and this one touches only the name.
 *
 * A TOOL WHOSE NAME AND TEXT ARE DELIBERATELY THE SAME - an annotation, whose
 * name IS its words - keeps that link where it belongs: in the annotate model,
 * not in the shared field every object uses.
 */
const nameField = {
    kind: "text",
    label: "Name",
    applies: (object) => typeof object?.type === "string" && object.type !== "annotate",
    read: nameOf,
    write: (object, value) => {
        object.name = String(value ?? "").trim();

        return true;
    }
};

/*
 * THE UNIVERSAL LABEL FIELD.
 *
 * The text drawn beside an object, and the ONE place it is edited. It is empty
 * by default: an object with no label stays unlabelled on the sheet, which is
 * what `label` already means everywhere - `appendFeatureLabel` draws nothing for
 * an empty string.
 *
 * A Heat Transfer notation and a student's own note keep their own `label`
 * reading, so this row shows exactly what the canvas shows.
 */
const labelField = {
    kind: "text",
    label: "Label",
    applies: (object) =>
        typeof object?.type === "string" && object.type !== "dimension",

    /*
     * THE TEXT FORMATTING DISCLOSURE HANGS OFF THIS ROW - see
     * `features-editor.js`, which appends it after the Label row, collapsed, and
     * only when the object has displayed text.
     */

    /*
     * AN ANNOTATION'S TEXT IS ITS LABEL - ONE PROPERTY, TWO READINGS.
     *
     * A note, a label, a callout and a leader keep their words in `text`, which
     * is what the canvas draws and what the inline field edits. This row shows
     * and writes THAT, so the Features Label field, the canvas and the source
     * are one value rather than a label field beside a separate text field that
     * could disagree.
     */
    read: (object) => {
        if (object?.type === "annotate") {
            return typeof object.text === "string" ? object.text : "";
        }

        return typeof object?.label === "string" ? object.label : "";
    },

    write: (object, value) => {
        const text = String(value ?? "");

        if (object?.type === "annotate") {
            object.text = text;
            object.label = text;

            return true;
        }

        object.label = text;

        return true;
    }
};

/* ============================================================
 * THE MATH / ANALYSIS FIELDS
 * ============================================================
 *
 * Declared as a table of their own and spread into `FIELDS`, so the Math
 * section's properties are written in one place and the shared table stays
 * readable. Each field states its own `applies`, so a property is offered only
 * on the object that has it.
 *
 * THE OBJECT'S NAME IS NOT ITS DISPLAY LABEL. `name` is the Objects-list
 * identity; a Point's drawn text is `labelMode` + `labelText`, and a Vector's
 * is its `label`. The two are deliberately separate fields.
 */
const MATH_TYPES = Object.freeze({
    point: "math-point",
    vector: "math-vector",
    plot: "math-plot",
    equation: "math-equation",
    tangent: "math-tangent",
    slopeTriangle: "math-slope-triangle"
});

function mathEngineering(object) {
    if (!object.engineering || typeof object.engineering !== "object") {
        object.engineering = {};
    }

    return object.engineering;
}

function mathGeometry(object) {
    if (!object.geometry || typeof object.geometry !== "object") {
        object.geometry = {};
    }

    return object.geometry;
}

function mathNumberField(key, label, extra = {}) {
    return {
        kind: "number",
        label,
        ...extra,
        read: (object) => {
            const value = Number(object.geometry?.[key]);

            return Number.isFinite(value) ? value : 0;
        },
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            mathGeometry(object)[key] = number;

            return true;
        }
    };
}

function mathToggleField(key, label, extra = {}) {
    return {
        kind: "toggle",
        label,
        ...extra,
        read: (object) => object.engineering?.[key] === true,
        write: (object, value) => {
            mathEngineering(object)[key] = Boolean(value);

            return true;
        }
    };
}

const MATH_FIELDS = {
    /* ---------------------------------------------------------- Point */
    mathLabelMode: {
        kind: "choice",
        label: "Label Mode",
        applies: (object) => object.type === MATH_TYPES.point,
        read: (object) => object.engineering?.labelMode || "name",
        write: (object, value) => {
            if (!["name", "coordinates", "custom"].includes(value)) {
                return false;
            }

            mathEngineering(object).labelMode = value;

            return true;
        },
        options: [
            { value: "name", label: "Object Label" },
            { value: "coordinates", label: "Coordinates" },
            { value: "custom", label: "Custom Text" }
        ]
    },

    mathLabelText: {
        kind: "text",
        label: "Label Text",
        applies: (object) => object.type === MATH_TYPES.point && object.engineering?.labelMode === "custom",
        read: (object) => String(object.engineering?.labelText ?? ""),
        write: (object, value) => {
            mathEngineering(object).labelText = String(value ?? "");

            return true;
        }
    },

    mathShowCoordinates: mathToggleField("showCoordinates", "Show Coordinate Values", {
        applies: (object) => object.type === MATH_TYPES.point
    }),

    mathShowXProjection: mathToggleField("showXProjection", "Show X Projection", {
        applies: (object) => object.type === MATH_TYPES.point
    }),

    mathShowYProjection: mathToggleField("showYProjection", "Show Y Projection", {
        applies: (object) => object.type === MATH_TYPES.point
    }),

    mathSnapMode: {
        kind: "choice",
        label: "Snap Mode",
        applies: (object) => object.type === MATH_TYPES.point,
        read: (object) => object.engineering?.snapMode || "auto",
        write: (object, value) => {
            if (!["auto", "grid", "object", "none"].includes(value)) {
                return false;
            }

            mathEngineering(object).snapMode = value;

            return true;
        },
        options: [
            { value: "auto", label: "Automatic" },
            { value: "grid", label: "Grid" },
            { value: "object", label: "Object" },
            { value: "none", label: "None" }
        ]
    },

    /*
     * PARENT GRAPH, PARENT CURVE AND LABEL POSITION ARE NOT FEATURES ROWS.
     *
     * A parent is a RELATIONSHIP established by where the object was placed -
     * a point drawn on a curve belongs to that curve, a curve plotted on a
     * graph belongs to that graph - not a setting a student edits. Exposing a
     * reference id as a field would let them point an object at a parent it
     * was never drawn on, and the geometry would then describe something the
     * drawing does not show.
     *
     * A label's position is dragged by its own handle on the sheet, so a pair
     * of numeric rows for it would be a second control over the same fact.
     */

    /* --------------------------------------------------------- Vector */
    mathShowComponents: mathToggleField("showComponents", "Show Component Arrows", {
        applies: (object) => object.type === MATH_TYPES.vector
    }),

    mathShowProjectionGuides: mathToggleField("showProjectionGuides", "Show Projection Guides", {
        applies: (object) => object.type === MATH_TYPES.vector
    }),

    mathShowComponentLabels: mathToggleField("showComponentLabels", "Show Component Labels", {
        applies: (object) => object.type === MATH_TYPES.vector
    }),

    mathShowMagnitude: mathToggleField("showMagnitude", "Show Magnitude", {
        applies: (object) => object.type === MATH_TYPES.vector
    }),

    mathShowDirection: mathToggleField("showDirection", "Show Direction", {
        applies: (object) => object.type === MATH_TYPES.vector
    }),

    /*
     * A VECTOR'S LENGTH IS ITS HEAD HANDLE.
     *
     * Dragging the head sets the length and the direction together, which is
     * what a vector IS - so a numeric Length row would be a second control
     * over the same two facts, and the two would have to be kept in step.
     */

    /* ---------------------------------------------------------- Graph */
    mathGraphXMin: mathNumberField("xMin", "X Minimum", {
        applies: (object) => object.type === MATH_TYPES.plot
    }),
    mathGraphXMax: mathNumberField("xMax", "X Maximum", {
        applies: (object) => object.type === MATH_TYPES.plot
    }),
    /*
     * A TYPED Y LIMIT IS THE STUDENT'S OWN RANGE.
     *
     * Until one is typed, the Y range is FITTED to the graph's functions - which
     * is what makes `x^2` visible instead of drawn above the plot area. The
     * moment a limit is entered, `yRangeExplicit` records that the range is
     * theirs, and it is never re-fitted behind their back.
     */
    mathGraphYMin: {
        ...mathNumberField("yMin", "Y Minimum", {
            applies: (object) => object.type === MATH_TYPES.plot
        }),
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            const geometry = mathGeometry(object);

            geometry.yMin = number;
            geometry.yRangeExplicit = true;

            return true;
        }
    },
    mathGraphYMax: {
        ...mathNumberField("yMax", "Y Maximum", {
            applies: (object) => object.type === MATH_TYPES.plot
        }),
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            const geometry = mathGeometry(object);

            geometry.yMax = number;
            geometry.yRangeExplicit = true;

            return true;
        }
    },

    mathGraphXTick: {
        kind: "number",
        label: "X Tick Spacing",
        step: 0.5,
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => Number(object.geometry?.xTickSpacing) || 0,
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number) || number < 0) {
                return false;
            }

            mathGeometry(object).xTickSpacing = number > 0 ? number : null;

            return true;
        }
    },

    mathGraphYTick: {
        kind: "number",
        label: "Y Tick Spacing",
        step: 0.5,
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => Number(object.geometry?.yTickSpacing) || 0,
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number) || number < 0) {
                return false;
            }

            mathGeometry(object).yTickSpacing = number > 0 ? number : null;

            return true;
        }
    },

    mathGraphShowXAxis: {
        kind: "toggle",
        label: "Show X Axis",
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => object.geometry?.showXAxis !== false,
        write: (object, value) => setGeometryFlag(object, "showXAxis", value)
    },

    mathGraphShowYAxis: {
        kind: "toggle",
        label: "Show Y Axis",
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => object.geometry?.showYAxis !== false,
        write: (object, value) => setGeometryFlag(object, "showYAxis", value)
    },

    mathGraphShowGrid: {
        kind: "toggle",
        label: "Show Grid",
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => object.geometry?.showGrid !== false,
        write: (object, value) => setGeometryFlag(object, "showGrid", value)
    },

    mathGraphShowMinorGrid: {
        kind: "toggle",
        label: "Minor Grid",
        applies: (object) => object.type === MATH_TYPES.plot && object.geometry?.showGrid !== false,
        read: (object) => object.geometry?.showMinorGrid === true,
        write: (object, value) => setGeometryFlag(object, "showMinorGrid", value)
    },

    mathGraphShowTickLabels: {
        kind: "toggle",
        label: "Show Tick Labels",
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => object.geometry?.showTickLabels !== false,
        write: (object, value) => setGeometryFlag(object, "showTickLabels", value)
    },

    mathGraphXLabel: {
        kind: "text",
        label: "X-axis Label",
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => String(object.geometry?.xLabel ?? "x"),
        write: (object, value) => setGeometryText(object, "xLabel", value)
    },

    mathGraphYLabel: {
        kind: "text",
        label: "Y-axis Label",
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => String(object.geometry?.yLabel ?? "y"),
        write: (object, value) => setGeometryText(object, "yLabel", value)
    },

    mathGraphEqualUnits: {
        kind: "toggle",
        label: "Equal Unit Scaling",
        applies: (object) => object.type === MATH_TYPES.plot,
        read: (object) => object.geometry?.equalUnits !== false,
        write: (object, value) => setGeometryFlag(object, "equalUnits", value)
    },

    /*
     * A GRAPH'S WIDTH AND HEIGHT ARE ITS CORNER AND EDGE HANDLES.
     *
     * Resizing the box on the sheet is the direct control, and it is the one
     * that keeps the plot area's proportions visible while it is being changed.
     * Numeric rows for the same two numbers would be a second control over the
     * same fact.
     */

    /* ---------------------------------------------------------- Curve */

    /*
     * A CURVE'S CREATION MODE IS NOT A FEATURES ROW.
     *
     * Sketch and Plot are chosen in the toolbar's mode popup, which is where
     * the student picks how the curve is made. Repeating the answer here would
     * be a second place the same choice is stated, and the two could disagree.
     * What the panel DOES show is the settings that belong to the mode the
     * curve was made in - an expression for a Plot, a fit for a Sketch - and
     * each of those is gated on the mode itself.
     */

    /*
     * A PLOT'S FUNCTIONS ARE A LIST, NOT A FIELD.
     *
     * Each function has its own expression, variable, domain and visibility,
     * and a plot may hold several - so they are rendered by the panel itself
     * (`plotFunctionsMarkup`), exactly as a pressure profile's data table is.
     * A single "Expression" row could only ever describe one of them.
     */

    /* ------------------------------------------------------- Equation */
    mathEquationContent: {
        kind: "text",
        label: "Expression Content",
        applies: (object) => object.type === MATH_TYPES.equation,
        read: (object) => String(object.engineering?.content ?? ""),
        write: (object, value) => {
            mathEngineering(object).content = String(value ?? "");

            return true;
        }
    },

    mathEquationFontSize: {
        kind: "number",
        label: "Font Size",
        min: 6,
        max: 96,
        step: 1,
        applies: (object) => object.type === MATH_TYPES.equation,
        read: (object) => Number(object.engineering?.fontSize) || 16,
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number) || number < 6 || number > 96) {
                return false;
            }

            mathEngineering(object).fontSize = number;

            return true;
        }
    },

    mathEquationAlign: {
        kind: "segmented",
        label: "Horizontal Alignment",
        applies: (object) => object.type === MATH_TYPES.equation,
        read: (object) => object.engineering?.align || "center",
        write: (object, value) => {
            if (!["left", "center", "right"].includes(value)) {
                return false;
            }

            mathEngineering(object).align = value;

            return true;
        },
        options: [
            { value: "left", label: "Left" },
            { value: "center", label: "Centre" },
            { value: "right", label: "Right" }
        ]
    },

    mathEquationVerticalAlign: {
        kind: "segmented",
        label: "Vertical Alignment",
        applies: (object) => object.type === MATH_TYPES.equation,
        read: (object) => object.engineering?.verticalAlign || "middle",
        write: (object, value) => {
            if (!["top", "middle", "bottom"].includes(value)) {
                return false;
            }

            mathEngineering(object).verticalAlign = value;

            return true;
        },
        options: [
            { value: "top", label: "Top" },
            { value: "middle", label: "Middle" },
            { value: "bottom", label: "Bottom" }
        ]
    },

    mathEquationDisplayMode: {
        kind: "segmented",
        label: "Math Display Mode",
        applies: (object) => object.type === MATH_TYPES.equation,
        read: (object) => object.engineering?.displayMode || "display",
        write: (object, value) => {
            if (!["inline", "display"].includes(value)) {
                return false;
            }

            mathEngineering(object).displayMode = value;

            return true;
        },
        options: [
            { value: "inline", label: "Inline" },
            { value: "display", label: "Display" }
        ]
    },

    /* ------------------------------------------------ Tangent / Normal */
    mathConstructionType: {
        kind: "segmented",
        label: "Construction Type",
        applies: (object) => object.type === MATH_TYPES.tangent,
        read: (object) => object.engineering?.constructionType || "tangent",
        write: (object, value) => {
            if (!["tangent", "normal"].includes(value)) {
                return false;
            }

            const engineering = mathEngineering(object);

            if (engineering.constructionType === value) {
                return true;
            }

            engineering.constructionType = value;

            /*
             * CHANGING THE TYPE UPDATES THE OBJECT, it does not create a second
             * one. The direction is turned a quarter turn about the contact
             * point, and the two ends are rebuilt from it - so the construction
             * the student is looking at becomes the other construction.
             */
            const geometry = mathGeometry(object);
            const direction = geometry.direction;

            if (direction) {
                const turned =
                    value === "normal"
                        ? { x: -direction.y, y: direction.x }
                        : { x: direction.y, y: -direction.x };

                const ends = enggMathModel.constructionEnds(
                    geometry.contact,
                    turned,
                    geometry.length
                );

                if (ends) {
                    geometry.direction = turned;
                    geometry.start = ends.start;
                    geometry.end = ends.end;
                }
            }

            return true;
        },
        options: [
            { value: "tangent", label: "Tangent" },
            { value: "normal", label: "Normal" }
        ]
    },

    /*
     * A TANGENT / NORMAL HAS NO CREATION MODE.
     *
     * It is one construction, derived from its parent curve's local direction
     * at the contact point. There is no Sketch variant to report, so the row
     * that used to state one is gone rather than left showing a value that no
     * longer means anything.
     */

    /*
     * A CONSTRUCTION'S LINE LENGTH IS ITS ENDPOINT HANDLES.
     *
     * Dragging either end lengthens the line along its own direction, which is
     * the direct control and the one that shows the result while it is being
     * changed. A numeric Length row would be a second control over the same
     * fact.
     */

    /* ------------------------------------------------- Slope Triangle */

    /*
     * A SLOPE TRIANGLE HAS NO CREATION MODE AND NO PARENT ROW.
     *
     * It is derived from a parent line and two positions along it, and the
     * parent is a RELATIONSHIP established by where the triangle was drawn -
     * not a setting. Its two positions are its endpoint handles.
     */

    mathSlopeShowRise: {
        kind: "toggle",
        label: "Show Rise",
        applies: (object) => object.type === MATH_TYPES.slopeTriangle,
        read: (object) => object.engineering?.showRise !== false,
        write: (object, value) => {
            mathEngineering(object).showRise = Boolean(value);

            return true;
        }
    },

    mathSlopeShowRun: {
        kind: "toggle",
        label: "Show Run",
        applies: (object) => object.type === MATH_TYPES.slopeTriangle,
        read: (object) => object.engineering?.showRun !== false,
        write: (object, value) => {
            mathEngineering(object).showRun = Boolean(value);

            return true;
        }
    },

    mathSlopeShowValue: {
        kind: "toggle",
        label: "Show Slope Value",
        applies: (object) => object.type === MATH_TYPES.slopeTriangle,
        read: (object) => object.engineering?.showSlope === true,
        write: (object, value) => {
            mathEngineering(object).showSlope = Boolean(value);

            return true;
        }
    },

    mathSlopeRightAngle: {
        kind: "toggle",
        label: "Right-Angle Marker",
        applies: (object) => object.type === MATH_TYPES.slopeTriangle,
        read: (object) => object.engineering?.showRightAngle !== false,
        write: (object, value) => {
            mathEngineering(object).showRightAngle = Boolean(value);

            return true;
        }
    }
};

/*
 * ============================================================
 * THE HEAT TRANSFER FIELDS
 * ============================================================
 *
 * Every one is a property of the object's own model, read and written through
 * the shared `readField`/`writeField` seam - so a typed value and a dragged
 * handle are the same edit. None of them is a width, a height, a thickness or
 * a layer count: those are the handles' job, and the requirement forbids
 * putting them in the panel.
 *
 * A field that does not apply to the selected object is dropped by
 * `groupsFor`, so a Wall / Slab never shows a quantity type and a boundary
 * never shows a region type.
 */
const HEAT_FIELDS = {
    /* The region's material role. Insulation draws its hatch by default. */
    heatRegionType: {
        kind: "choice",
        applies: (object) => object?.type === "thermal-region",
        read: (object) => enggHeatModel.variantOf(object) || "solid",
        write: (object, value) => {
            if (!enggHeatModel.HEAT_VARIANTS.region.includes(value)) return false;
            object.variant = value;
            object.engineering = { ...(object.engineering || {}), variant: value };
            return true;
        },
        label: "Region Type",
        options: [
            { value: "solid", label: "Solid" },
            { value: "fluid", label: "Fluid" },
            { value: "surroundings", label: "Surroundings" },
            { value: "insulation", label: "Insulation" }
        ]
    },

    /*
     * SUPERSEDED BY THE EDITOR'S OWN ROTATE ROW.
     *
     * The Features editor draws ONE Rotate row for every transformable object,
     * and it is the control that actually turns the drawing. This field declared
     * a SECOND one, so a Heat Transfer object showed "Rotate" twice - two inputs
     * over one number. It is kept declared and permanently inapplicable rather
     * than deleted, because a schema key is referenced by name in several group
     * tables and a dangling name is worse than an unused one.
     */
    heatRotation: {
        kind: "number",
        /* NEVER SHOWN: the editor's own Rotate row is the control. */
        applies: () => false,
        read: (object) => {
            const radians = Number(object?.geometry?.rotation) || 0;

            /* The rectangle family stores radians; the symbols store degrees. */
            return ["thermal-region", "control-volume"].includes(object?.type)
                ? Math.round((radians * 180) / Math.PI * 10) / 10
                : Math.round(radians * 10) / 10;
        },
        write: (object, value) => {
            const degrees = Number(value);

            if (!Number.isFinite(degrees)) return false;

            object.geometry = {
                ...(object.geometry || {}),
                rotation: ["thermal-region", "control-volume"].includes(object?.type)
                    ? (degrees * Math.PI) / 180
                    : degrees
            };

            return true;
        },
        step: 1,
        label: "Rotate",
        unit: "°"
    },

    /*
     * THE DIRECTION A SURFACE FLUX POINTS THROUGH ITS BOUNDARY.
     *
     * A Heat Flux arrow on a surface is that surface's normal; this chooses
     * which way along the normal - OUT of the body or IN to it - without
     * redrawing anything. It applies only to an arrow that HAS a surface, so an
     * ordinary free flux arrow never shows a control that cannot act.
     */
    heatSurfaceInward: {
        kind: "segmented",
        applies: (object) =>
            enggHeatModel.isHeatType(object?.type) &&
            Boolean(object?.geometry?.surfaceId),
        read: (object) => (object?.geometry?.inward === true ? "in" : "out"),
        write: (object, value) => {
            const inward = value === "in";

            if (!enggHeatModel.setSurfaceArrowInward) {
                object.geometry = { ...(object.geometry || {}), inward };
                return true;
            }

            /*
             * THE PANEL CANNOT SEE THE SHEET, so the arrow's own two ends are
             * re-derived from the boundary the same function the renderer uses -
             * through the published reader - and the stored flag is flipped.
             */
            object.geometry = { ...(object.geometry || {}), inward };

            return true;
        },
        label: "Direction",
        options: [
            { value: "out", label: "Out of Surface" },
            { value: "in", label: "Into Surface" }
        ]
    },

    /* PATH / ARROW DIRECTION: whether the head points back along the route. */
    heatReversed: {
        kind: "toggle",
        /*
         * A FREE arrow reverses along its own route. A SURFACE flux does not -
         * its direction is which way through the boundary, offered as
         * `heatSurfaceInward` - so the two controls are never both shown.
         */
        applies: (object) =>
            (object?.type === "heat-path" || object?.type === "thermal-arrow") &&
            !object?.geometry?.surfaceId,
        read: (object) => Boolean(object?.geometry?.reversed),
        write: (object, value) => {
            object.geometry = { ...(object.geometry || {}), reversed: Boolean(value) };
            return true;
        },
        label: "Reverse Direction"
    },

    /*
     * THE QUANTITY TYPE. A Heat Transfer Rate and a Heat Flux are different
     * quantities; switching the type also switches the default notation, and
     * the two are never treated as interchangeable.
     */
    heatQuantityType: {
        kind: "segmented",
        applies: (object) => object?.type === "thermal-arrow",
        read: (object) => enggHeatModel.variantOf(object) || "heat-rate",
        write: (object, value) => {
            if (!enggHeatModel.HEAT_VARIANTS.thermalArrow.includes(value)) return false;
            object.variant = value;
            object.engineering = { ...(object.engineering || {}), variant: value };
            /* The default notation follows the quantity the student chose. */
            const label = enggHeatModel.HEAT_DEFAULT_LABELS.thermalArrow[value];
            if (label) { object.label = label; object.engineering.label = label; }
            return true;
        },
        label: "Quantity Type",
        options: [
            { value: "heat-rate", label: "Heat Transfer Rate (Q̇)" },
            { value: "heat-flux", label: "Heat Flux (q″)" }
        ]
    },

    /* SYMBOL SIDE: which face a boundary's decorations are drawn on. */
    heatSymbolSide: {
        kind: "segmented",
        applies: (object) => object?.type === "thermal-boundary",
        read: (object) => (Number(object?.geometry?.side) === -1 ? "-1" : "1"),
        write: (object, value) => {
            object.geometry = { ...(object.geometry || {}), side: String(value) === "-1" ? -1 : 1 };
            return true;
        },
        label: "Symbol Side",
        options: [
            { value: "1", label: "Left" },
            { value: "-1", label: "Right" }
        ]
    },

    /* SYMBOL SPACING: the drawing-coordinate distance between decorations. */
    heatSymbolSpacing: {
        kind: "number",
        applies: (object) => object?.type === "thermal-boundary",
        read: (object) => Number(object?.geometry?.spacing) || 12,
        write: (object, value) => {
            const spacing = Number(value);
            if (!Number.isFinite(spacing) || spacing <= 0) return false;
            object.geometry = { ...(object.geometry || {}), spacing };
            return true;
        },
        min: 1,
        step: 1,
        label: "Symbol Spacing"
    },

    /* INTERFACE PATTERN: how a contact's resistance is represented. */
    heatInterfacePattern: {
        kind: "choice",
        applies: (object) => object?.type === "thermal-contact",
        read: (object) => object?.pattern || object?.engineering?.pattern || "plain",
        write: (object, value) => {
            if (!["plain", "contact", "gap"].includes(value)) return false;
            object.pattern = value;
            object.engineering = { ...(object.engineering || {}), pattern: value };
            return true;
        },
        label: "Interface Pattern",
        options: [
            { value: "plain", label: "Plain" },
            { value: "contact", label: "Contact Resistance" },
            { value: "gap", label: "Air Gap" }
        ]
    },

    /*
     * LEGACY LABEL POSITION. Kept so a document written with the old
     * `geometry.labelOffset` still reads correctly; new documents carry their
     * offset on the LABEL object, which is where the Label section's offset
     * rows read and write it.
     */
    heatLabelPosition: {
        kind: "number",
        applies: (object) => enggHeatModel.isHeatType(object?.type),
        read: (object) => Number(object?.geometry?.labelOffset?.x) || 0,
        write: (object, value) => {
            const x = Number(value);
            if (!Number.isFinite(x)) return false;
            const current = object.geometry?.labelOffset || { x: 0, y: 0 };
            object.geometry = { ...(object.geometry || {}), labelOffset: { ...current, x } };
            return true;
        },
        step: 1,
        label: "Label X Offset"
    },

    /* ============================================================
     * THE LABEL SECTION'S FIELDS
     * ============================================================
     *
     * These apply to an ATTACHED LABEL object - the child annotation a Heat
     * Transfer object carries - so the section appears when the label is
     * selected, and every value written here reaches the canvas immediately
     * because the label IS the drawn text.
     *
     * `parentLabelOf` finds that label from the selection: either the label
     * itself, or the one belonging to a selected heat parent. The panel always
     * edits the label that is actually on the sheet.
     */
    heatLabelText: {
        kind: "text",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => attachedLabelOf(object)?.text ?? "",
        write: (object, value) => {
            const label = attachedLabelOf(object);
            if (!label) return false;
            const text = String(value ?? "");
            label.text = text;
            /* The student has taken it over, so it is no longer the notation. */
            label.metadata = { ...(label.metadata || {}), heatGenerated: false };
            return true;
        },
        label: "Text / Expression"
    },

    labelColour: {
        kind: "colour",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => {
            const label = attachedLabelOf(object);
            const stored = label?.style?.labelColour || label?.style?.stroke;
            return /^#[0-9a-f]{6}$/i.test(String(stored || "")) ? stored : "#193335";
        },
        write: (object, value) => {
            const label = attachedLabelOf(object);
            if (!label || !/^#[0-9a-f]{6}$/i.test(String(value || ""))) return false;
            label.style = { ...(label.style || {}), labelColour: value, stroke: value };
            return true;
        },
        label: "Text Colour"
    },

    labelSize: {
        kind: "number",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => {
            const style = attachedLabelOf(object)?.style || {};
            return Number(style.labelSize) > 0
                ? Number(style.labelSize)
                : Number(style.fontSize) > 0
                    ? Number(style.fontSize)
                    : SECONDARY_FONT_PX;
        },
        write: (object, value) => {
            const label = attachedLabelOf(object);
            const size = Number(value);
            if (!label || !Number.isFinite(size) || size <= 0) return false;

            /*
             * ONE SIZE, WRITTEN TO ONE PLACE. `labelSize` is this section's own
             * name for the property; `fontSize` is the name the quick-access
             * control uses, so both are written and the two views can never show
             * different numbers for the same label. The shared range applies.
             */
            const clamped = fontSizeOf(size, SECONDARY_FONT_PX);
            label.style = { ...(label.style || {}), labelSize: clamped, fontSize: clamped };
            return true;
        },
        min: FONT_PX_MIN,
        max: FONT_PX_MAX,
        step: 1,
        label: "Text Size (px)"
    },

    labelStyle: {
        kind: "segmented",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => {
            const style = attachedLabelOf(object)?.style || {};
            if (style.labelBold === true && style.labelItalic === true) return "bold-italic";
            if (style.labelBold === true) return "bold";
            if (style.labelItalic === true) return "italic";
            return "regular";
        },
        write: (object, value) => {
            const label = attachedLabelOf(object);
            if (!label) return false;
            const style = { ...(label.style || {}) };
            style.labelBold = value === "bold" || value === "bold-italic";
            style.labelItalic = value === "italic" || value === "bold-italic";
            label.style = style;
            return true;
        },
        label: "Text Style",
        options: [
            { value: "regular", label: "Regular" },
            { value: "bold", label: "Bold" },
            { value: "italic", label: "Italic" },
            { value: "bold-italic", label: "Bold Italic" }
        ]
    },

    heatLabelAnchor: {
        kind: "segmented",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => {
            const anchor = attachedLabelOf(object)?.style?.labelAnchor;
            return ["start", "middle", "end"].includes(anchor) ? anchor : "start";
        },
        write: (object, value) => {
            const label = attachedLabelOf(object);
            if (!label || !["start", "middle", "end"].includes(value)) return false;
            label.style = { ...(label.style || {}), labelAnchor: value };
            return true;
        },
        label: "Alignment",
        options: [
            { value: "start", label: "Left" },
            { value: "middle", label: "Centre" },
            { value: "end", label: "Right" }
        ]
    },

    /*
     * A HEAT LABEL'S NAME. Its name and its drawn text are the SAME thing, so
     * this reads and writes the label's text - renaming the object renames what
     * it says, which is what the student means by both.
     */
    heatLabelName: {
        kind: "text",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => attachedLabelOf(object)?.text ?? "",
        write: (object, value) => {
            const label = attachedLabelOf(object);
            if (!label) return false;
            const text = String(value ?? "").trim();
            if (!text) return false;
            label.text = text;
            label.name = text;
            return true;
        },
        label: "Name"
    },

    heatLabelOffsetX: {
        kind: "number",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => Number(attachedLabelOf(object)?.metadata?.heatLabelOffset?.x) || 0,
        write: (object, value) => writeLabelOffset(attachedLabelOf(object), "x", value),
        step: 1,
        label: "Label X Offset"
    },

    heatLabelOffsetY: {
        kind: "number",
        applies: (object) => Boolean(attachedLabelOf(object)),
        read: (object) => Number(attachedLabelOf(object)?.metadata?.heatLabelOffset?.y) || 0,
        write: (object, value) => writeLabelOffset(attachedLabelOf(object), "y", value),
        step: 1,
        label: "Label Y Offset"
    }
};

/*
 * THE SHEET, PUBLISHED BY THE EDITOR.
 *
 * This module takes part in an import cycle with the editor, so it cannot
 * import the live document. It asks through this lookup, set once by
 * editor-state.js, and read at CALL time - so it always sees the sheet as it is
 * now rather than as it was on import.
 */
let panelObjectReader = () => [];

export function setPanelObjectLookup(reader) {
    panelObjectReader = typeof reader === "function" ? reader : () => [];
}

/*
 * THE ATTACHED LABEL FOR A SELECTION.
 *
 * A selected label is its own object; a selected heat parent owns one. Both
 * resolve to the SAME label object, so the panel's Label section reads and
 * writes the label that is genuinely on the sheet either way.
 */
function attachedLabelOf(object) {
    if (!object) return null;

    /* The label itself. */
    if (object.type === "annotate" && object.metadata?.heatParentId) {
        return object;
    }

    /* A heat parent: find its child label. */
    if (enggHeatModel.isHeatType(object.type)) {
        return (
            panelObjectReader().find(
                (candidate) =>
                    candidate.type === "annotate" &&
                    candidate.metadata?.heatParentId === object.id
            ) || null
        );
    }

    return null;
}

/* Write one component of the label's offset and reseat it. */
function writeLabelOffset(label, axis, value) {
    if (!label) return false;
    const number = Number(value);
    if (!Number.isFinite(number)) return false;

    const offset = label.metadata?.heatLabelOffset || { x: 0, y: 0 };
    const next = { ...offset, [axis]: number };

    label.metadata = { ...(label.metadata || {}), heatLabelOffset: next };

    /* The stored position follows the offset, so the canvas moves at once. */
    const parent = panelObjectReader().find(
        (candidate) => candidate.id === label.metadata?.heatParentId
    );

    if (parent) {
        const anchor = enggHeatModel.heatParentAnchor(parent);

        if (anchor) {
            label.geometry = {
                ...(label.geometry || {}),
                position: { x: anchor.x + next.x, y: anchor.y + next.y }
            };
        }
    }

    return true;
}

const FIELDS = {
    ...Object.fromEntries([["dimensionWidth", "Width / x extent"], ["dimensionHeight", "Height / y extent"]].map(([key, label]) => [`boundary.${key}`, {
        kind: "text", label,
        applies: object => object.metadata?.boundaryStress === true,
        read: object => object.geometry[key] ?? "",
        write: (object, value) => {
            const text = String(value).trim();
            if (text && !(Number.isFinite(Number(text)) && Number(text) > 0) && !/^[a-wzA-Z][a-zA-Z_]*$/.test(text)) return false;
            object.geometry[key] = text;
            return true;
        }
    }])),
    ...Object.fromEntries(BOUNDARY_EDGES.flatMap(edge => {
        const applies = object => object.metadata?.boundaryStress === true;
        const field = (key, definition) => [`boundary.${edge}_${key}`, {
            applies, read: object => object.geometry[`${edge}_${key}`] ?? (definition.kind === "number" ? 0 : definition.kind === "choice" ? "linear" : ""),
            write: (object, value) => {
                if (key.endsWith("Equation") && String(value).trim()) {
                    const equation = boundaryEquation(value, edge, object.geometry);
                    if (!equation || Array.from({ length: 43 }, (_, i) => equation(i / 42)).some(sample => typeof sample !== "number" || !Number.isFinite(sample))) return false;
                }
                if (definition.kind === "number" && (String(value).trim() === "" || !Number.isFinite(Number(value)))) return false;
                if (definition.kind === "choice" && !["linear", "quadratic"].includes(value)) return false;
                object.geometry[`${edge}_${key}`] = definition.kind === "number" ? Number(value) : String(value);
                return true;
            }, ...definition
        }];
        return [field("profile", { kind: "choice", label: "Variation", options: [{ value: "linear", label: "Linear / Uniform" }, { value: "quadratic", label: "Quadratic" }] }),
            ...["normal", "shear"].flatMap(kind => [
                field(`${kind}Equation`, { kind: "text", label: `${kind === "normal" ? "Normal" : "Shear"} f(x,y)` }),
                field(`${kind}Start`, { kind: "number", step: 0.1, label: `${kind === "normal" ? "Normal" : "Shear"} (${edge === "top" || edge === "bottom" ? "left" : "bottom"})` }),
                field(`${kind}End`, { kind: "number", step: 0.1, label: `${kind === "normal" ? "Normal" : "Shear"} (${edge === "top" || edge === "bottom" ? "right" : "top"})` }),
                field(`${kind}Label`, { kind: "text", label: `${kind === "normal" ? "Normal" : "Shear"} Label` })
            ])];
    })),
    ...Object.fromEntries(["normal", "shear"].map(kind => [`boundary.${kind}Colour`, {
        kind: "colour", label: `${kind === "normal" ? "Normal" : "Shear"} Colour`,
        applies: object => object.metadata?.boundaryStress === true,
        read: object => object.geometry[`${kind}Colour`] || (kind === "normal" ? "#db2777" : "#2563eb"),
        write: (object, value) => {
            if (!/^#[0-9a-f]{6}$/i.test(String(value))) return false;
            object.geometry[`${kind}Colour`] = value;
            return true;
        }
    }])),
    "stressElement.showAngle": {
        kind: "toggle", label: "Show Angle",
        applies: object => object.type === "rectangle" && object.metadata?.stressElement === true,
        read: object => object.geometry.showAngle !== false,
        write: (object, value) => { object.geometry.showAngle = Boolean(value); return true; }
    },
    ...Object.fromEntries(Object.entries(STRESS_COLOURS).map(([key, colour]) => [`stressElement.${key}Colour`, {
        kind: "colour",
        label: `${{ normalStressX: "Normal X", normalStressY: "Normal Y", shearStress: "Shear" }[key]} Colour`,
        applies: object => object.type === "rectangle" && object.metadata?.stressElement === true,
        read: object => object.geometry[`${key}Colour`] || colour,
        write: (object, value) => {
            if (!/^#[0-9a-f]{6}$/i.test(String(value))) return false;
            object.geometry[`${key}Colour`] = value;
            return true;
        }
    }])),
    ...Object.fromEntries([
        ["normalStressX", "Normal Stress X", false],
        ["normalStressY", "Normal Stress Y", false],
        ["shearStress", "Shear Stress", true]
    ].map(([key, label, shear]) => [`stressElement.${key}`, {
        kind: "segmented", label,
        applies: object => object.type === "rectangle" && object.metadata?.stressElement === true,
        read: object => String(Number(object.geometry[key]) || 0),
        write: (object, value) => {
            if (!["0", "1", "-1"].includes(String(value))) return false;
            object.geometry[key] = Number(value);
            return true;
        },
        options: [
            { value: "0", label: "None" },
            { value: "1", label: shear ? "Positive" : "Tension" },
            { value: "-1", label: shear ? "Negative" : "Compression" }
        ]
    }])),
    "stressElement.angle": {
        kind: "number",
        label: "Angle (degrees)",
        step: 1,
        applies: object => object.type === "rectangle" && object.metadata?.stressElement === true,
        read: object => Number(object.geometry.rotation) || 0,
        write: (object, value) => {
            if (String(value).trim() === "" || !Number.isFinite(Number(value))) return false;
            object.geometry.rotation = Number(value);
            return true;
        }
    },
    /*
     * A DIMENSION'S LABEL TEXT - THE STUDENT'S OWN WORDS.
     *
     * EMPTY BY DEFAULT, and empty is a legal value: a dimension with no label
     * draws its lines and no text. It is never pre-filled with the measured
     * distance, and what is typed is shown exactly as typed - no unit, no
     * prefix, no rounding.
     *
     * A dimension is not a vector or a force, so there is no Magnitude here:
     * the measured length is a fact about the geometry, computed internally,
     * and it is not a property the student edits.
     */
    dimensionLabelText: {
        kind: "text", label: "Label text",
        applies: object => object.type === "dimension",
        read: object => (object.dimensionKind === "variable"
            ? String(object.content || "")
            : String(object.label || "")),
        write: (object, value) => {
            const text = String(value ?? "").trim();
            object.dimensionKind = text ? "variable" : "smart";
            object.content = text;
            object.label = text || null;
            object.mode = "driven";
            object.drivingValue = null;
            delete object.dimensionError;
            return true;
        }
    },
    /*
     * A DIMENSION'S TEXT SIZE, IN POINTS.
     *
     * The same `style.fontSize` the quick-access control in the menu bar writes,
     * and the same number the exported `\fontsize` states - so the panel, the
     * toolbar and the source all quote one value with no unit conversion between
     * them. The range is a printed one (4..200 pt); the old 6..64 clamped a
     * perfectly reasonable 72 pt title out of existence.
     */
    dimensionTextSize: {
        kind:"number",label:"Text size (px)",min:FONT_PX_MIN,max:FONT_PX_MAX,step:1,
        applies:object=>object.type === "dimension",
        read:object=>Number(object.style?.fontSize) > 0 ? Number(object.style.fontSize) : SECONDARY_FONT_PX,
        write:(object,value)=>{
            const size=Number(value);
            if(!Number.isFinite(size)||size<=0)return false;
            const clamped=fontSizeOf(size, SECONDARY_FONT_PX);
            object.style={...object.style,fontSize:clamped};
            /* The object's own statement of its size, kept equal to the style. */
            if(Number(object.fontSize) > 0) object.fontSize = clamped;
            return true;
        }
    },
    calloutShape: {
        kind:"choice",label:"Balloon shape",
        applies:object=>object.type === "annotate" && object.annotateKind === "callout",
        options:[{value:"rectangle",label:"Rectangle"},{value:"circle",label:"Circle"}],
        read:object=>object.style?.calloutShape || "rectangle",
        write:(object,value)=>{
            if(!["rectangle","circle"].includes(value))return false;
            object.style={...object.style,calloutShape:value};return true;
        }
    },
    calloutReference: {
        kind:"readonly", label:"Reference",
        applies:object => object.type === "annotate" && object.annotateKind === "callout",
        read:object => object.targetFeatureId
            ? drawingState.objects.find(item=>item.id===object.targetFeatureId)?.name || "Missing reference"
            : "Free marker (drag the arrow tip to attach)"
    },
    noteFont: noteStyleField("fontFamily", "choice", "Font", {options:NOTE_FONTS}),
    noteSize: noteStyleField("fontSize", "number", "Size (px)", {min:6,max:64,step:1}),
    noteBold: noteStyleField("bold", "toggle", "Bold"),
    noteItalic: noteStyleField("italic", "toggle", "Italic"),
    noteUnderline: noteStyleField("underline", "toggle", "Underline"),
    noteAlign: noteStyleField("align", "segmented", "Alignment", {options:[
        {value:"left",label:"Left"},{value:"center",label:"Centre"},{value:"right",label:"Right"}
    ]}),
    noteIndent: noteStyleField("indent", "number", "Indent (mm)", {min:0,max:1000,step:1}),
    noteSpacing: noteStyleField("lineSpacing", "number", "Line spacing", {min:1,max:3,step:0.1}),

    /*
     * ROTATION, BACKGROUND AND PADDING - the rest of the shared text style.
     *
     * They live in the SAME style object as a note's font and colour, so this
     * row, the inline toolbar and the canvas all read one value. A background is
     * OFF by default, so no note grows a white box unless the student asks for
     * one, and the padding row applies only once a background exists.
     */
    noteRotation: noteStyleField("rotation", "number", "Rotate (°)", {min:-360,max:360,step:1}),
    noteBackground: noteStyleField("background", "toggle", "Background fill"),
    noteBackgroundColour: noteStyleField("backgroundColour", "colour", "Background colour"),
    notePadding: noteStyleField("padding", "number", "Padding (px)", {min:0,max:100,step:1}),
    /*
     * A DIMENSION IS DRAWN WITH A PEN, so it gets its own colour and thickness.
     *
     * It is NOT added to STROKE_TYPES: that set also drives the Fill section
     * and the rotation handle, neither of which means anything for a
     * measurement. So the three pen fields are repeated here, against the
     * dimension alone - the same read and write helpers, so the panel row, the
     * canvas and the generated source stay one value.
     */
    dimensionStroke: {
        kind:"colour", label:"Dimension colour",
        applies: object => object.type === "dimension",
        read: strokeOf,
        write: setStroke
    },
    dimensionLineWidth: {
        kind:"choice", label:"Dimension thickness",
        applies: object => object.type === "dimension",
        read: thicknessOf,
        /* The same writer the shape thickness uses: one validation, one form. */
        write: (object, value) => FIELDS.lineWidth.write(object, value),
        options: THICKNESS_OPTIONS.map(({ value, label }) => ({ value, label }))
    },
    /*
     * THE DIMENSION LINE'S OFFSET FROM THE MEASURED EDGE, in drawing units.
     *
     * This is the one geometric parameter the student chooses about WHERE the
     * dimension is drawn. It moves the dimension line and its witness lines; it
     * never moves the two reference points, so the measured length is unchanged
     * by it.
     */
    dimensionOffset: {
        kind: "number", label: "Dimension offset", step: 0.5,
        applies: object => object.type === "dimension",
        read: object => {
            const offset = dimensions.offsetFor(object, drawingState);
            return Number.isFinite(offset) ? Number(offset.toFixed(3)) : 0;
        },
        write: (object, value) => {
            if (String(value).trim() === "" || !Number.isFinite(Number(value))) return false;
            return dimensions.setOffset(object, Number(value), drawingState);
        }
    },
    dimensionStatus: {
        kind:"readonly", label:"Status",
        applies: object => object.type === "dimension" && Boolean(object.dimensionError),
        read: object => object.dimensionError
    },
    /* ---------------------------------------------------------- Geometry */

    plantInputs: {
        kind: "number",
        min: 0,
        step: 1,
        applies: (object) => isPlant(object) || isBlock(object),
        read: (object) => plantValue(object, "inputs"),
        write: (object, value) => {
            const count = Number(value);
            return setPlantValue(object, "inputs", count);
        },
        label: "Input nodes"
    },

    plantOutputs: {
        kind: "number",
        min: 0,
        step: 1,
        applies: (object) => isPlant(object) || isBlock(object),
        read: (object) => plantValue(object, "outputs"),
        write: (object, value) => {
            const count = Number(value);
            return setPlantValue(object, "outputs", count);
        },
        label: "Output nodes"
    },

    plantShowNodeLabels: {
        kind: "toggle",
        applies: (object) => isPlant(object) || isBlock(object),
        read: (object) => plantValue(object, "showNodeLabels"),
        write: (object, value) => setPlantValue(object, "showNodeLabels", value),
        label: "Label nodes"
    },

    plantLabel: {
        kind: "text",
        applies: isPlant,
        read: (object) => plantValue(object, "plantLabel"),
        write: (object, value) => setPlantValue(object, "plantLabel", value),
        label: "Plant label"
    },

    blockLabel: {
        kind: "text",
        applies: isBlock,
        read: (object) => plantValue(object, "blockLabel"),
        write: (object, value) => setPlantValue(object, "blockLabel", value),
        label: "Block label (/ for fraction, ^ for exponent)"
    },

    blockLowerLabel: {
        kind: "text",
        applies: isBlock,
        read: (object) => plantValue(object, "blockLowerLabel"),
        write: (object, value) => setPlantValue(object, "blockLowerLabel", value),
        label: "Lower label"
    },

    gainValue: {
        kind: "text",
        applies: isGain,
        read: (object) => plantValue(object, "gainValue"),
        write: (object, value) => setPlantValue(object, "gainValue", value),
        label: "Gain"
    },

    sumInputs: {
        kind: "number",
        min: 2,
        step: 1,
        applies: isSum,
        read: (object) => plantValue(object, "inputs"),
        write: (object, value) => setPlantValue(object, "inputs", Number(value)),
        label: "Input nodes"
    },

    sumInputSign: {
        kind: "segmented",
        options: [
            { value: "+", label: "+" },
            { value: "-", label: "-" }
        ],
        applies: (object) =>
            isSum(object) &&
            editorState.selectedPlantNode?.objectId === object.id &&
            editorState.selectedPlantNode.side === "inputs" &&
            sumInputSign(object, editorState.selectedPlantNode.index) !== undefined,
        read: (object) => {
            const node = editorState.selectedPlantNode;
            return sumInputSign(object, node?.index);
        },
        write: (object, value) => {
            const node = editorState.selectedPlantNode;
            return setSumInputSign(object, node?.index, value);
        },
        label: "Input sign"
    },

    plantNodeLabel: {
        kind: "text",
        applies: (object) =>
            (isPlant(object) || isBlock(object)) &&
            editorState.selectedPlantNode?.objectId === object.id,
        read: (object) => {
            const node = editorState.selectedPlantNode;
            return plantNodeLabel(object, node?.side, node?.index);
        },
        write: (object, value) => {
            const node = editorState.selectedPlantNode;
            return setPlantNodeLabel(object, node?.side, node?.index, value);
        },
        label: "Node label"
    },

    markerStyle: {
        kind: "segmented",
        applies: (object) => object.type === "point",
        read: (object) => (object.style?.markerStyle === "cross" ? "cross" : "dot"),
        write: (object, value) => {
            if (value !== "dot" && value !== "cross") {
                return false;
            }

            object.style = { ...(object.style || {}), markerStyle: value };

            return true;
        },
        options: [
            { value: "dot", label: "Dot" },
            { value: "cross", label: "Cross" }
        ]
    },

    "dynamics.angularAttachment": {
        kind: "reference",
        label: "Attached To",
        applies: isAngularVector,
        read: (object) => String(object.geometry?.attachedTo ?? "origin"),
        write: (object, value) => {
            if (typeof value !== "string" || !value) {
                return false;
            }

            return writeDynamicsGeometry(object, "attachedTo", value);
        }
    },

    "dynamics.rotationalType": {
        kind: "choice",
        label: "Type",
        applies: isAngularVector,
        read: (object) => object.geometry?.rotationalType === "acceleration" ? "acceleration" : "velocity",
        write: (object, value) => {
            if (!["velocity", "acceleration"].includes(value)) {
                return false;
            }

            const geometry = object.geometry || {};
            let unit = geometry.unit;

            if (
                !["rad/s", "rad/s²", "rpm"].includes(unit) ||
                (value === "acceleration" && unit === "rad/s") ||
                (value === "velocity" && unit === "rad/s²")
            ) {
                unit = value === "acceleration" ? "rad/s²" : "rad/s";
            }

            object.geometry = { ...geometry, rotationalType: value, unit };

            return true;
        },
        options: [
            { value: "velocity", label: "Angular Velocity (ω)" },
            { value: "acceleration", label: "Angular Acceleration (α)" }
        ]
    },

    "dynamics.angularMagnitude": {
        kind: "quantity",

        /*
         * THE LABEL NAMES THE QUANTITY THE UNIT DESCRIBES. The unit selector is
         * the angular TYPE (rad/s is an angular velocity, rad/s² an angular
         * acceleration), so the row says which is being entered rather than a
         * bare "Magnitude" above a dropdown that changes meaning.
         */
        label: "Angular Velocity / Acceleration",
        min: 0,
        step: 0.1,
        unitField: "dynamics.angularUnit",
        unitOptions: [
            { value: "rad/s", label: "rad/s" },
            { value: "rad/s²", label: "rad/s²" },
            { value: "rpm", label: "rpm" }
        ],
        applies: isAngularVector,
        read: (object) => dynamicsGeometryOf(object, "magnitude", 0),
        write: (object, value) => {
            const magnitude = Number(value);

            if (!Number.isFinite(magnitude) || magnitude < 0) {
                return false;
            }

            return writeDynamicsGeometry(object, "magnitude", magnitude);
        }
    },

    "dynamics.angularUnit": {
        kind: "choice",
        label: "Magnitude unit",
        applies: isAngularVector,
        read: (object) => ["rad/s", "rad/s²", "rpm"].includes(object.geometry?.unit)
            ? object.geometry.unit
            : "rad/s",
        write: (object, value) => {
            if (!["rad/s", "rad/s²", "rpm"].includes(value)) {
                return false;
            }

            return writeDynamicsGeometry(object, "unit", value);
        }
    },

    "dynamics.angularCenterX": {
        kind: "number",
        label: "Center X",
        step: 0.1,
        unit: "mm",
        applies: isAngularVector,
        read: (object) => Number(object.geometry?.center?.x ?? 0),
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x)) {
                return false;
            }

            return writeDynamicsGeometry(object, "center", { ...object.geometry.center, x });
        }
    },

    "dynamics.angularCenterY": {
        kind: "number",
        label: "Center Y",
        step: 0.1,
        unit: "mm",
        applies: isAngularVector,
        read: (object) => Number(object.geometry?.center?.y ?? 0),
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y)) {
                return false;
            }

            return writeDynamicsGeometry(object, "center", { ...object.geometry.center, y });
        }
    },

    markerSize: {
        kind: "segmented",
        applies: (object) => object.type === "point",
        read: (object) => {
            const size = object.style?.markerSize;

            return ["small", "medium", "large"].includes(size) ? size : "medium";
        },
        write: (object, value) => {
            if (!["small", "medium", "large"].includes(value)) {
                return false;
            }

            object.style = { ...(object.style || {}), markerSize: value };

            return true;
        },
        options: [
            { value: "small", label: "S" },
            { value: "medium", label: "M" },
            { value: "large", label: "L" }
        ]
    },

    lineType: {
        kind: "choice",
        label: "Line Style",
        applies: (object) => STROKE_TYPES.has(object.type),
        read: (object) => {
            const type = object.style?.lineType;

            return ["solid", "dashed", "dotted"].includes(type) ? type : "solid";
        },
        write: (object, value) => {
            if (!["solid", "dashed", "dotted"].includes(value)) {
                return false;
            }

            object.style = { ...(object.style || {}), lineType: value };

            return true;
        },
        options: [
            { value: "solid", label: "Solid" },
            { value: "dashed", label: "Dashed" },
            { value: "dotted", label: "Dotted" }
        ]
    },

    arrowStart: {
        kind: "choice",
        applies: (object) => object.type === "line",
        read: (object) => normaliseArrow(object.style?.arrowStart),
        write: (object, value) => {
            if (!ARROW_VALUES.has(value)) {
                return false;
            }

            object.style = { ...(object.style || {}), arrowStart: value };

            return true;
        },
        options: ARROW_OPTIONS
    },

    arrowEnd: {
        kind: "choice",
        applies: (object) => object.type === "line",
        read: (object) => normaliseArrow(object.style?.arrowEnd),
        write: (object, value) => {
            if (!ARROW_VALUES.has(value)) {
                return false;
            }

            object.style = { ...(object.style || {}), arrowEnd: value };

            return true;
        },
        options: ARROW_OPTIONS
    },

    /*
     * An Arrow, Leader or Callout's head. The renderer and the source writer
     * both read `style.arrowhead`: "closed" (filled), "open" or "none".
     */
    arrowhead: {
        kind: "choice",
        applies: (object) => object.type === "annotate" && ANNOTATE_ARROWHEAD_KINDS.has(object.annotateKind),
        read: (object) => {
            const value = String(object.style?.arrowhead ?? "closed");

            return ANNOTATE_ARROWHEAD_VALUES.has(value) ? value : "closed";
        },
        write: (object, value) => {
            if (!ANNOTATE_ARROWHEAD_VALUES.has(value)) {
                return false;
            }

            object.style = { ...(object.style || {}), arrowhead: value };

            return true;
        },
        options: [
            { value: "closed", label: "Filled Arrow" },
            { value: "open", label: "Open Arrow" },
            { value: "none", label: "None" }
        ]
    },

    sides: {
        kind: "number",
        applies: (object) => object.type === "polygon",
        read: (object) => {
            const sides = Math.round(Number(object.geometry?.sides));

            return Number.isFinite(sides) && sides >= 3 ? sides : 6;
        },
        write: (object, value) => {
            const sides = Math.round(Number(value));

            if (!Number.isFinite(sides) || sides < 3) {
                return false;
            }

            object.geometry = { ...(object.geometry || {}), sides };

            return true;
        },
        min: 3,
        step: 1,
        integer: true
    },

    fillMode: {
        kind: "segmented",
        label: "Fill",
        applies: (object) => FILLABLE.has(object.type) || FLOW_PATH_FILLABLE.has(object.type),
        read: fillModeOf,
        write: setFillMode,
        options: [
            { value: "none", label: "None" },
            { value: "solid", label: "Solid" }
        ]
    },

    /*
     * THE FILL COLOUR EXISTS ONLY WHILE THERE IS A FILL.
     *
     * With the mode at None the object has nothing to colour, and a swatch there
     * would offer a choice that changes nothing on the sheet. Switching the mode
     * to Solid seeds the colour from the outline, so the row that appears is the
     * fill the student can already see, ready to be changed.
     */
    fill: {
        kind: "colour",
        label: "Fill Colour",
        applies: (object) =>
            (FILLABLE.has(object.type) || FLOW_PATH_FILLABLE.has(object.type)) &&
            fillModeOf(object) === "solid",
        read: fillColourOf,
        write: setFillColour
    },

    stroke: {
        kind: "colour",
        /*
         * A POINT HAS A COLOUR TOO.
         *
         * A point is drawn with the same pen as every other mark - its marker
         * is stroked in `style.stroke` - but it is not a STROKE TYPE: it has no
         * outline to dash or thicken, so it is kept out of that set. That left
         * the point with no Colour row at all, and a tutorial (and any student)
         * with no way to recolour it. The Colour row therefore applies to a
         * point as well, while the line STYLE and THICKNESS rows beside it stay
         * gated to the stroke types, because a dot has no line to style.
         */
        applies: (object) =>
            STROKE_TYPES.has(object.type) || object.type === "point",
        read: strokeOf,
        write: setStroke
    },

    lineWidth: {
        kind: "choice",
        applies: (object) => STROKE_TYPES.has(object.type),
        read: thicknessOf,
        write: (object, value) => {
            /*
             * THE NUMBER IS THE MODEL'S OWN FORM.
             *
             * A numeric width is what the object stores and what the renderer
             * and the source both read, so it is accepted directly - that is
             * what the Custom width box writes. The NAMED presets are the
             * interface's vocabulary, and each resolves through the one table
             * that also reads them back, so the two halves cannot disagree.
             */
            if (typeof value === "number") {
                if (
                    !Number.isFinite(value) ||
                    value < CUSTOM_THICKNESS_MIN ||
                    value > CUSTOM_THICKNESS_MAX
                ) {
                    return false;
                }

                /*
                 * A TYPED NUMBER IS A CUSTOM WIDTH, WHETHER OR NOT IT HAPPENS TO
                 * EQUAL A PRESET: 2 is a width the student entered, not a request
                 * for "thick". The marker carries that distinction into the
                 * document.
                 */
                object.style = { ...(object.style || {}), lineWidth: value, lineWidthCustom: true };

                return true;
            }

            const preset = THICKNESS_OPTIONS.find((option) => option.value === value);

            if (!preset) {
                /*
                 * "custom" IS A MODE, NOT A WIDTH. Choosing it stores no new
                 * width - the object keeps the one it has - it only records that
                 * the width is the student's own rather than a preset. That is a
                 * real, persistable property (`lineWidthCustom`), which is why it
                 * is written here rather than left for the pane to fake.
                 */
                if (value === "custom") {
                    object.style = { ...(object.style || {}), lineWidth: customThicknessOf(object), lineWidthCustom: true };

                    return true;
                }

                return false;
            }

            const { lineWidthCustom: discarded, ...style } = object.style || {};

            void discarded;

            object.style = { ...style, lineWidth: preset.width };

            return true;
        },
        options: [...THICKNESS_OPTIONS.map(({ value, label }) => ({ value, label })), { value: "custom", label: "Custom" }]
    },

    customWidth: {
        kind: "number",
        label: "Thickness",
        applies: (object) => STROKE_TYPES.has(object.type) && thicknessOf(object) === "custom",
        read: customThicknessOf,
        write: (object, value) => {
            const width = Number(value);

            if (
                !Number.isFinite(width) ||
                width < CUSTOM_THICKNESS_MIN ||
                width > CUSTOM_THICKNESS_MAX
            ) {
                return false;
            }

            object.style = { ...(object.style || {}), lineWidth: width };

            return true;
        },
        min: CUSTOM_THICKNESS_MIN,
        max: CUSTOM_THICKNESS_MAX,
        step: CUSTOM_THICKNESS_STEP,
        unit: "px"
    },

    /* ------------------------------------------- Statics
     *
     * THE ENGINEERING PROPERTIES, SEPARATE FROM THE DRAWING.
     *
     * A force's magnitude and direction describe the ENGINEERING quantity; the
     * arrow's length and heading describe the DRAWING of it, and are written by
     * its handles. Typing a new magnitude changes what the load IS, never how
     * long its arrow is drawn - which is the rule the retired Vector Scale
     * broke, by deriving one from the other.
     */
    staticsMagnitude: {
        kind: "number",
        label: "Magnitude",
        applies: (object) =>
            FINITE_MAGNITUDE_TYPES.has(object?.type) &&
            object?.type !== "moment" &&
            object?.type !== "force-components" &&

            /*
             * A POINT LOAD HAS NO MAGNITUDE FIELD.
             *
             * Its magnitude IS its drawn arrow length, which the student sets
             * by drawing or by dragging the arrow's handle - so a second numeric
             * box edited a value the drawing already states, and the two could
             * disagree. The stored `geometry.magnitude` is kept (the source and
             * the renderer read it); only the redundant BOX is gone.
             */
            object?.type !== "force",
        read: (object) => {
            const value = Number(object?.geometry?.magnitude);

            return Number.isFinite(value) ? value : 0;
        },
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            object.geometry = object.geometry || {};
            object.geometry.magnitude = number;

            return true;
        },
        min: 0,
        step: 0.1
    },

    staticsDirection: {
        kind: "number",
        label: "Direction",
        applies: (object) =>

            /*
             * EVERY LOAD'S SENSE IS CHANGED BY THE ONE BUTTON BELOW, not by a
             * typed angle. For a point load the drawn arrow STATES its
             * direction, so a number beside it was a second door to the same
             * fact; for a distributed load and a moment the same is true.
             */
            (object?.type === "load" || object?.type === "varying-load") &&
            false,
        read: (object) => {
            const angle = Number(object?.geometry?.angle ?? object?.geometry?.direction);

            return Number.isFinite(angle) ? angle : 0;
        },
        write: (object, value) => {
            const angle = Number(value);

            if (!Number.isFinite(angle)) {
                return false;
            }

            object.geometry = object.geometry || {};

            /*
             * A load states its direction as `direction`; a force keeps `angle`
             * as the direction its arrow was drawn in. Writing the field the
             * object ALREADY has is what keeps one property in one place.
             */
            if (object.geometry.direction !== undefined || object.type !== "force") {
                object.geometry.direction = angle;
            } else {
                object.geometry.angle = angle;
            }

            return true;
        },
        unit: "\u00B0",
        step: 1
    },

    /*
     * A BEAM'S PHYSICAL THICKNESS - its drawn "depth".
     *
     * THIS IS THE BAR, NOT ITS OUTLINE PEN.
     *
     * `geometry.depth` is how wide the beam is DRAWN - the distance between its
     * two visible faces - and it is the value the renderer, the TikZ writer and
     * the support placement (which measures a support out from the lower FACE)
     * all read. The outline's stroke is `style.lineWidth`, an Appearance row, and
     * the two are deliberately different things: a thick PEN on a thin bar is a
     * heavier outline, not a thicker beam.
     *
     * THE DEFAULT IS THE BEAM'S EXISTING THICKNESS. A beam made before this row
     * existed has no stored `depth` (or the factory's own 6), and `read`
     * answers exactly the value the canvas would draw - the stored depth when
     * there is one, `BEAM_HALF_DEPTH x 2` otherwise - so opening an old drawing
     * shows the thickness it already has and writes nothing back until the
     * student edits it.
     *
     * Editing it writes ONLY `geometry.depth`. Everything downstream already
     * derives from it: the outline, the source, the compiled figure, the
     * selection box, and every support's attachment to the lower face (which is
     * recomputed from the live half-depth on every frame, so the supports simply
     * move with the new face).
     */
    beamThickness: {
        kind: "number",
        label: "Thickness",
        applies: (object) => object?.type === "beam",
        read: (object) => {
            const stored = Number(object?.geometry?.depth);

            return Number.isFinite(stored) && stored > 0
                ? stored
                : BEAM_HALF_DEPTH * 2;
        },
        write: (object, value) => {
            const thickness = Number(value);

            if (!Number.isFinite(thickness) || thickness <= 0) {
                return false;
            }

            object.geometry = object.geometry || {};
            object.geometry.depth = Math.min(BEAM_THICKNESS_MAX, thickness);

            return true;
        },
        min: BEAM_THICKNESS_MIN,
        max: BEAM_THICKNESS_MAX,
        step: 1
    },

    /*
     * WHAT AN ANALYSIS OBJECT IS ABOUT.
     *
     * A RESULT, not an input: the student does not type the forces a resultant
     * was made from, because those are the forces they selected. It is shown so
     * the dependency is visible in the panel as well as in the Objects tree.
     */
    staticsAnalysisSource: {
        kind: "text",
        label: "From",
        applies: (object) =>
            object?.type === "resultant" || object?.type === "force-components",
        read: (object) => {
            const ids = object?.engineering?.sourceFeatureIds;

            if (!Array.isArray(ids) || !ids.length) {
                return "";
            }

            return ids
                .map((id) => {
                    const source = (drawingState.objects || []).find((item) => item.id === id);

                    return source ? source.name || id : "(deleted)";
                })
                .join(", ");
        },

        /* Read-only: the sources are the forces the student selected. */
        write: () => false
    },

    /*
     * ============================================================
     * THE APPLIED MOMENT'S SIZE AND DIRECTION
     * ============================================================
     *
     * TWO PROPERTIES OF THE SYMBOL, NOT OF THE MOMENT. A moment states a
     * magnitude in N·m; these two say how BIG its curved arrow is drawn and
     * which WAY it turns. None of the three is derived from another, and
     * writing either of these never touches `geometry.magnitude`.
     *
     * SIZE IS `geometry.arcRadius`, the SAME FIELD THE SOURCE WRITER EMITS and
     * the canvas, the hit test and the Fit bounds all already read. It is
     * stored in DRAWING units - the length the arc is stated in - so it travels
     * through the camera exactly as every other symbol's size does and a zoom
     * or a pan cannot change it. A moment that has never been resized stores
     * nothing and reads the shared `MOMENT_DEFAULT_RADIUS`, which is what the
     * renderer falls back to; the row SHOWS that number, so the student edits
     * the size they can see rather than an implicit one.
     */
    momentSize: {
        kind: "number",
        label: "Size",
        applies: (object) => object?.type === "moment",
        read: (object) =>
            rotationalArrow.drawnArcRadius(object?.geometry?.arcRadius),
        write: (object, value) => {
            const radius = Number(value);

            /*
             * A SIZE IS A POSITIVE LENGTH. Zero would draw nothing and a
             * negative one is not a symbol, so neither is stored - the same
             * rule `clampArcRadius` applies to a radius read back from a file.
             */
            if (!Number.isFinite(radius) || radius <= 0) {
                return false;
            }

            object.geometry = {
                ...(object.geometry || {}),
                arcRadius: rotationalArrow.clampArcRadius(radius)
            };

            return true;
        },
        min: rotationalArrow.MIN_ARC_RADIUS_PX,
        max: rotationalArrow.MAX_ARC_RADIUS_PX,
        step: 1
    },

    /*
     * CHANGE DIRECTION - ONE ACTION FOR EVERY LOAD.
     *
     * A load's SENSE is a fact about its engineering meaning, and the one thing
     * a student most often needs to change after placing one. It is therefore a
     * BUTTON rather than an editable number - a number invited editing a value
     * the drawing already states, and a half-typed angle is a different load.
     *
     * WHAT IT REVERSES, AND WHAT IT LEAVES ALONE:
     *
     *     Point Load         rotates the force through 180 degrees about its own
     *                        application point; the position, the drawn length
     *                        and the magnitude are untouched.
     *     Distributed Load   flips a per-load `reversed` flag, so every arrow of
     *                        the field turns together. The span does not move.
     *     Varying Load       the same flag - the intensity profile stays exactly
     *                        as drawn, so the reversal cannot be mistaken for a
     *                        change in how the load varies.
     *     Moment             swaps the stored sense word, CW <-> CCW. The
     *                        magnitude, the radius and the position stay put.
     *
     * IT WORKS REPEATEDLY because each branch negates the CURRENT state rather
     * than setting a fixed one, so pressing it a second time is the exact undo
     * of the first.
     *
     * THE REVERSAL IS IN THE MODEL, NOT THE DISPLAY. Every branch writes the
     * stored geometry through the function that already owns it - which is what
     * makes the canvas and the generated TikZ agree afterwards, and what makes
     * the change survive Save, Undo and a section switch.
     */
    loadDirection: {
        kind: "loadDirection",
        label: "Change Direction",

        /*
         * EVERY LOAD TYPE, INCLUDING THE TWO SOLID MECHANICS REUSES.
         *
         * Solid Mechanics' Point Load, Distributed Load and Varying Distributed
         * Load are the SAME stored types (`force`, `load`, `varying-load`), so
         * this one test covers both sections' loads.
         */
        applies: (object) => REVERSIBLE_LOAD_TYPES.has(object?.type),

        /*
         * What the current state is, for a mixed selection to agree on - the
         * same rule the moment reversal has always used.
         */
        read: (object) => readLoadDirection(object),
        write: (object, value) => {
            if (!REVERSIBLE_LOAD_TYPES.has(object?.type)) {
                return false;
            }

            /*
             * A NUMBER ANSWERS A REVERSAL. `kind: "loadDirection"` is rendered
             * as a button; pressing it hands this writer the opposite of what
             * it reads (0 becomes 1, 1 becomes 0), so the value is the new
             * state and the model is written to match it.
             */
            return writeLoadDirection(object, Number(value) === 1);
        }
    },

    fixed: {
        kind: "toggle",
        applies: isLockable,
        read: (object) => object.locked === true,
        write: (object, value) => {
            const locked = Boolean(value);

            if (locked) {
                object.locked = true;
            } else {
                delete object.locked;
            }

            return true;
        },
        label: "Fix"
    },

    /* ------------------------------------------- Coordinate System */

    showXAxis: {
        kind: "toggle",
        applies: (object) => object.type === COORDINATE_SYSTEM,
        read: showXAxisOf,
        write: (object, value) => setGeometryFlag(object, "showXAxis", value)
    },

    showYAxis: {
        kind: "toggle",
        applies: (object) => object.type === COORDINATE_SYSTEM,
        read: showYAxisOf,
        write: (object, value) => setGeometryFlag(object, "showYAxis", value)
    },

    showLabels: {
        kind: "toggle",
        applies: (object) => object.type === COORDINATE_SYSTEM,
        read: showLabelsOf,
        write: (object, value) => setGeometryFlag(object, "showLabels", value)
    },

    xLabel: {
        kind: "text",
        applies: (object) => (object.type === COORDINATE_SYSTEM && showLabelsOf(object)) || isProcessDiagram(object),
        read: (object) => axisLabelOf(object, "xLabel", isProcessDiagram(object) ? "" : "x"),
        write: (object, value) => setGeometryText(object, "xLabel", value)
    },

    yLabel: {
        kind: "text",
        applies: (object) => (object.type === COORDINATE_SYSTEM && showLabelsOf(object)) || isProcessDiagram(object),
        read: (object) => axisLabelOf(object, "yLabel", isProcessDiagram(object) ? "" : "y"),
        write: (object, value) => setGeometryText(object, "yLabel", value)
    },

    originLabel: {
        kind: "text",
        applies: (object) => object.type === COORDINATE_SYSTEM && showLabelsOf(object),
        read: (object) => axisLabelOf(object, "originLabel", "O"),
        write: (object, value) => setGeometryText(object, "originLabel", value)
    },

    /* ------------------------------------------------- Universal */

    /*
     * ============================================================
     * A SUPPORT'S SIZE
     * ============================================================
     *
     * The ONE property its handle edits. `geometry.supportSize` is the triangle's
     * half-extent in drawing units - the number the canvas and the source writer
     * both scale the symbol by - so the row, the handle and the compiled figure
     * are the same value. An unresized support has no stored size and reads the
     * conventional default, so the row opens showing the symbol the student can
     * see.
     */
    supportSize: {
        kind: "number",
        label: "Size",
        applies: (object) => isSupportType(object?.type),
        read: (object) => rotationalArrowSupport.drawnSupportSize(object?.geometry?.supportSize),
        write: (object, value) => {
            const size = Number(value);

            if (!Number.isFinite(size) || size <= 0) {
                return false;
            }

            object.geometry = {
                ...(object.geometry || {}),
                supportSize: rotationalArrowSupport.clampSupportSize(size)
            };

            return true;
        },
        min: rotationalArrowSupport.SUPPORT_MIN_SIZE,
        max: rotationalArrowSupport.SUPPORT_MAX_SIZE,
        step: 0.5
    },

    /*
     * THE UNIVERSAL NAME.
     *
     * ONE field, and it is the only naming control in the panel. An object's
     * `name` is what the Objects inventory calls it and - when the student has
     * given it one - what the drawing prints beside it. Clearing it removes the
     * text and nothing else; the object's `id` is its identity and is never
     * touched. There is no separate Show Name switch: a name is shown when it
     * has a value and hidden when it does not.
     */
    name: nameField,

    /*
     * WHERE A DYNAMICS SYMBOL'S LABEL SITS, relative to the symbol's own anchor.
     *
     * It is a drawing-unit offset, so it follows the symbol through a move, a
     * turn and a resize; clearing the name leaves it in place, and setting a
     * name on a symbol that has none starts it at the anchor with no offset.
     */
    "dynamics.labelOffsetX": dynamicsLabelOffsetField("x"),
    "dynamics.labelOffsetY": dynamicsLabelOffsetField("y"),

    workDirection: {
        kind: "choice", label: "Direction",
        applies: object => object.metadata?.thermodynamicsKind === "work-arrow",
        read: object => object.metadata.workDirection || "in",
        options: [{ value: "in", label: "Work In" }, { value: "out", label: "Work Out" }],
        write: (object, value) => {
            if (!["in", "out"].includes(value)) return false;
            if ((object.metadata.workDirection || "in") !== value) {
                [object.geometry.start, object.geometry.end] = [object.geometry.end, object.geometry.start];
                if (["W in", "W out"].includes(object.text)) object.text = `W ${value}`;
            }
            object.metadata = { ...object.metadata, workDirection: value, mathSubscript: value };
            return true;
        }
    },
    text: {
        kind: "text",
        applies: (object) => object.type === "annotate",
        read: textOfAnnotation,
        write: (object, value) => {
            object.text = String(value ?? "");

            return true;
        },
        label: "Text"
    },

    /* ============================================================
     * THE MATH / ANALYSIS FIELDS
     * ============================================================
     *
     * Every one of these is a property of the object's own model, read and
     * written through the same `readField`/`writeField` seam as every other
     * field - so a typed value and a dragged handle are the same edit.
     *
     * A field that does not apply to the selected object is dropped by
     * `groupsFor`, so a Point never shows a curve's domain and a graph never
     * shows a vector's components.
     */
    ...MATH_FIELDS,

    /* The Heat Transfer controls, declared once above. */
    ...HEAT_FIELDS
};

function setGeometryFlag(object, key, value) {
    object.geometry = { ...(object.geometry || {}), [key]: Boolean(value) };

    return true;
}

function setGeometryText(object, key, value) {
    object.geometry = { ...(object.geometry || {}), [key]: String(value ?? "") };

    return true;
}

/*
 * WHO CAN BE LOCKED.
 *
 * Fixed is a Geometry editing lock, and the Geometry types are exactly the ones
 * which have an appearance of their own and a transform the lock can hold. An
 * annotation, a force or an analysis diagram moves by its own rules - an
 * annotation by its placement, an analysis diagram by an offset from its
 * sources - so imposing a lock on it would fight the model that already owns its
 * position. Those categories keep whatever locking they already have.
 */
const LOCKABLE_TYPES = new Set([
    ...STROKE_TYPES,
    "point",

    /*
     * A PARTICLE IS A MARKER RATHER THAN A LINE, but it is still a Dynamics
     * symbol with an outline, a colour and a size - so Fix applies to it exactly
     * as it does to a spring.
     */
    "particle",
    "rigid-body",

    /*
     * AN ANNOTATION IS LOCKABLE TOO.
     *
     * Name, Label and Fix are the three rows every object's Object section has,
     * and a note is an object like any other - its words can be protected from
     * being nudged once the drawing is finished, exactly as a line's can.
     */
    "annotate"
]);

function isLockable(object) {
	/*
	 * A PIPE / DUCT AND THE ELBOW FITTED TO IT ARE LOCKABLE.
	 *
	 * They are stroke geometry with a transform the lock can hold: a fixed run
	 * keeps its selection highlight but loses its handles, and its endpoints,
	 * its Transform arrows and its Pipe Width Change all refuse to move it. An
	 * elbow is a fitting rather than a run, not a dynamics symbol, so it is
	 * named here rather than inferred.
	 */
	if (object && (object.type === "pipe-duct" || object.type === "elbow" || object.type === "junction" || object.type === "flow-arrow")) {
		return true;
	}

	/*
	 * EVERY DYNAMICS TOOL CAN BE FIXED.
     *
     * Fix is the editor's existing editing lock: a fixed object can still be
     * selected and inspected, but its handles are withdrawn and its geometry
     * cannot be dragged. The specification requires it on every Dynamics tool,
     * including the ones whose stored type (a spring's, a pulley's) is not in
     * the list below, so the Dynamics mark is enough on its own.
     */
    return Boolean(
        object &&
            (LOCKABLE_TYPES.has(object.type) || object.engineering?.dynamicsType)
    );
}

function normaliseArrow(value) {
    const text = String(value ?? "none").toLowerCase();

    return ARROW_VALUES.has(text) ? text : "none";
}

/*
 * ============================================================
 * THE SHARED APPEARANCE ROWS
 * ============================================================
 *
 * Line Style, Outline Colour, Thickness, and the custom width behind it, then
 * Fill and Fill Colour. THESE FOUR ARE THE SHARED PEN, and every object drawn
 * with a stroke gets them - see `STROKE_TYPES`. The two fill rows are declared
 * here as well because they belong to the same vocabulary; their own `applies`
 * predicates keep them off every object that cannot be filled, so declaring
 * them costs nothing and there is no second appearance table to drift.
 *
 * IT IS ONE LIST. A section table that names Appearance imports it rather than
 * typing the six keys out again, so a row added here reaches every tool that
 * uses the shared Appearance - which is the uniformity the specification
 * requires, enforced by the table rather than by remembering.
 */
const SHARED_APPEARANCE_FIELDS = Object.freeze([
    "lineType",
    "stroke",
    "lineWidth",
    "customWidth",
    "fillMode",
    "fill"
]);

/*
 * THE SHARED OBJECT ROWS, IN THE SPECIFIED ORDER.
 *
 * Name is the object's display name, Label is the text drawn beside it, and Fix
 * is the editing lock - it applies only where the object genuinely supports
 * being held (`isLockable`), so a tool without the capability simply shows no
 * row. VISIBILITY IS NOT IN THE LIST: it is the eye in the header.
 */
const CANONICAL_OBJECT_FIELDS = Object.freeze(["name", "label", "fixed"]);

/* ============================================================
 * THE GROUPS
 * ============================================================
 *
 * Order matters: it is the order a student reads the panel in - what the thing
 * IS, then how it looks, then whether it is held, then how it can be moved.
 * A group with no applicable field for the current selection is not rendered,
 * so no empty heading ever appears.
 */
export const GROUPS = [
    /*
     * A DIMENSION IS A DRAWING OBJECT, SO IT IS EDITED LIKE ONE.
     *
     * Object, Appearance and Transform - the same three sections every other
     * DAETUM drawing object has, in the same order. Its own controls are folded
     * into those sections rather than given a "Dimension" section of their own:
     * the pen and the label are how it LOOKS, and the offset is where it SITS.
     *
     * WHAT IS NOT HERE, AND WHY.
     *
     *   Magnitude            A dimension is not a vector or a force. The
     *                        measured length is computed from the references and
     *                        is not a property the student edits.
     *   Measurement          The same number, shown as a read-only row. It is
     *                        internal, and it is not the label.
     *   Geometry references  Raw anchors and canvas coordinates are the model's
     *                        own bookkeeping, not user-facing properties.
     *   Visible              Visibility is the eye in the selected-object header,
     *                        synchronised with the Objects panel.
     */
    { id: "dimension", heading: "Dimension", fields: ["dimensionStatus"] },

    /*
     * THE DIMENSION'S OWN THREE SECTIONS.
     *
     * Object holds the name and Fix - and NOT a Visible checkbox, because
     * visibility is the eye in the selected-object header, synchronised with the
     * Objects panel. Appearance holds the pen, the label and its type. Transform
     * holds the offset, which is the one geometric parameter the student chooses
     * about where the dimension line is drawn.
     */
    {
        id: "dimension-object",
        heading: "Object",
        fields: ["name", "fixed"],
        reserveTransform: true
    },
    {
        id: "dimension-appearance",
        heading: "Appearance",
        fields: [
            "lineType",
            "dimensionStroke",
            "dimensionLineWidth",
            "dimensionLabelText",
            "dimensionTextSize"
        ]
    },
    {
        id: "dimension-transform",
        heading: "Transform",
        fields: ["dimensionOffset"],
        transform: true
    },
    { id: "plant", heading: "Plant", fields: ["plantInputs", "plantOutputs", "plantShowNodeLabels", "plantLabel", "blockLabel", "blockLowerLabel", "plantNodeLabel"] },
    { id: "work-arrow", heading: "Work Arrow", fields: ["workDirection"] },
    { id: "gain", heading: "Gain", fields: ["gainValue"] },
    { id: "sum", heading: "Sum", fields: ["sumInputs", "sumInputSign"] },
    { id: "marker", heading: "Marker", fields: ["markerStyle", "markerSize"] },
    { id: "line", heading: "Line", fields: ["arrowStart", "arrowEnd", "arrowhead"] },
    { id: "shape", heading: "Shape", fields: ["sides"] },
    { id: "fill", heading: "Fill", fields: ["fillMode", "fill"] },
    { id: "axes", heading: "Axes", fields: ["showXAxis", "showYAxis"] },
    { id: "labels", heading: "Labels", fields: ["showLabels", "xLabel", "yLabel", "originLabel"] },
    { id: "text", heading: "Text", plainHeading: true, fields: ["text", "arrowStart", "arrowEnd", "arrowhead", "calloutShape", "calloutReference"] },
    { id: "note-format", heading: "Text formatting", fields: ["noteFont", "noteSize", "noteBold", "noteItalic", "noteUnderline", "noteAlign", "noteIndent", "noteSpacing", "noteRotation", "noteBackground", "noteBackgroundColour", "notePadding"] },

    /*
     * ========================================================
     * THE DYNAMICS GROUPS
     * ========================================================
     *
     * One group per symbol, holding only that symbol's own controls. A group
     * whose fields do not apply to the selection is dropped by `groupsFor`
     * below, so a spring never shows a pulley's rope settings and the panel
     * never carries a heading with nothing under it.
     *
     * THE SHARED GROUPS STILL APPLY. Appearance, Fix and Transform are
     * declared once above and are offered to these objects exactly as they are
     * to a line or a circle - the same controls, the same behaviour - so a
     * Dynamics symbol is edited with the vocabulary the student already knows.
     */
    {
        id: "dynamics-particle",
        heading: "Particle",
        fields: ["dynamics.markerStyle", "dynamics.markerRadius"]
    },
    {
        id: "dynamics-rigid-body",
        heading: "Body",
        fields: []
    },
    {
        id: "dynamics-polar-vector",
        heading: "Vector",
        fields: ["dynamics.polarArrow", "dynamics.showAngle", "dynamics.angleValue"]
    },
    {
        id: "dynamics-angular-vector",
        heading: "Rotation",
        fields: ["dynamics.direction", "dynamics.angularSweep", "dynamics.angularRadius", "dynamics.angularArrow"]
    },
    {
        id: "dynamics-spring",
        heading: "Spring",
        fields: ["dynamics.coils", "dynamics.springAmplitude", "dynamics.springLead"]
    },
    {
        id: "dynamics-damper",
        heading: "Damper",
        fields: ["dynamics.damperWidth", "dynamics.damperBodyFrom", "dynamics.damperBodyTo"]
    },
    {
        id: "dynamics-spring-damper",
        heading: "Spring–Damper",
        fields: [
            "dynamics.branchSpacing",
            "dynamics.pairCoils",
            "dynamics.pairAmplitude",
            "dynamics.pairDamperWidth",
            "dynamics.springLabel",
            "dynamics.damperLabel"
        ]
    },
    {
        id: "dynamics-pulley",
        heading: "Pulley",
        fields: ["dynamics.wheelRadius", "dynamics.ropeAngle", "dynamics.ropeDrop", "dynamics.ropeGap", "dynamics.showAxle"]
    },
    {
        id: "dynamics-coordinate-system",
        heading: "Origin",
        fields: ["dynamics.showOriginMarker"]
    },
    {
        id: "dynamics-reference-point",
        heading: "Reference Point",
        fields: ["dynamics.referenceMarker"]
    },

    /*
     * THE SHARED SECTIONS, DECLARED ONCE, HERE.
     *
     * Object is Name, Label, Fix - AND NEVER VISIBILITY. Visibility is the eye
     * in the selected object's header, synchronised with the Objects panel; a
     * checkbox for the same property in the features list is a second control
     * over it, which the specification forbids. The key is refused here (see
     * `orderSections`) and is absent from every table below.
     *
     * APPEARANCE NAMES THE SHARED ROW LIST, IT DOES NOT RESTATE IT. The pen is
     * one list (`SHARED_APPEARANCE_FIELDS`), so a row added there reaches every
     * tool, and a tool's own controls are added beside the pen by their own
     * group rather than by rewriting this one.
     *
     * TRANSFORM CARRIES NO SHARED ROW EITHER. X Shift, Y Shift and Rotate are
     * drawn by the pane, and a tool's own transform values are declared by the
     * groups below - `pipeWidth` and `bendRadius` belong to the pipe and the
     * fitting, and their rows refuse every other type.
     */
    { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
    { id: "object", heading: "Object", fields: [...CANONICAL_OBJECT_FIELDS], reserveTransform: true },
    { id: "transform", heading: "Transform", fields: [], transform: true },

    { id: "stress-element", heading: "Stress Element", fields: ["stressElement.angle", "stressElement.showAngle", "stressElement.normalStressX", "stressElement.normalStressXColour", "stressElement.normalStressY", "stressElement.normalStressYColour", "stressElement.shearStress", "stressElement.shearStressColour"] },
    { id: "boundary-dimensions", heading: "Element Dimensions", fields: ["boundary.dimensionWidth", "boundary.dimensionHeight"] },
    { id: "boundary-colours", heading: "Boundary Stress Colours", fields: ["boundary.normalColour", "boundary.shearColour"] },
    ...BOUNDARY_EDGES.map(edge => ({ id: `boundary-${edge}`, heading: `${edge[0].toUpperCase() + edge.slice(1)} Edge`, fields: ["normalEquation", "shearEquation", "profile", "normalStart", "normalEnd", "normalLabel", "shearStart", "shearEnd", "shearLabel"].map(key => `boundary.${edge}_${key}`) })),

    /*
     * THE PIPE / DUCT'S AND ELBOW'S OWN TRANSFORM VALUES. Each row refuses
     * every object it does not describe, so a Pipe Width appears on a run and
     * a Bend Radius on a fitting - in the one shared Transform card.
     */
    { id: "pipe-width", heading: "Transform", fields: ["pipeWidth"], transform: true },
    { id: "bend-radius", heading: "Transform", fields: ["bendRadius"], transform: true }
];

	/*
	 * ============================================================
	 * THE SCHEMATIC TOOLS' SECTIONS
	 * ============================================================
	 *
	 * Object, then Appearance, then Transform - the hierarchy every Fluids tool
	 * follows - with one tool-specific section where the tool genuinely needs one:
	 * a pressure profile's Data and Axes.
	 *
	 * EACH GROUP'S FIELDS ARE THE OBJECT's OWN FACTS, in reading order: what it is
	 * and what it is attached to, then the one or two parameters that decide its
	 * shape. A group with nothing applicable to the selection is dropped by
	 * `groupsFor`, so no empty heading is ever drawn.
	 */
	/*
 	 * ============================================================
 	 * THE STATICS FEATURE PANEL - ONE SHAPE FOR EVERY TOOL
 	 * ============================================================
 	 *
 	 * Object, Appearance, Transform - in that order, for every Statics tool, with
 	 * its own property folded into the section it belongs to rather than given a
 	 * section of its own:
 	 *
 	 *   Magnitude, direction, the load's unit  -> Object, beside the Name
 	 *   Line style, colour, thickness, fill    -> Appearance
 	 *   X Shift, Y Shift, Rotate               -> Transform
 	 *
 	 * THERE IS NO GEOMETRY SECTION. A body's length, a load's span and a support's
 	 * attachment are edited with the object's handles, which is the same edit
 	 * through one control instead of two - and two ways of typing the same number
 	 * is how a panel comes to disagree with the drawing.
 	 *
 	 * VISIBILITY IS NOT HERE EITHER. It is the eye in the selected object's header,
 	 * synchronised with the Objects panel, so it is one control in one place.
 	 */
 	const STATICS_SECTIONS = Object.freeze({
 	    bodies: [
 	        { id: "object", heading: "Object", fields: ["name", "label", "fixed"] },
 	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
 	        { id: "transform", heading: "Transform", fields: [], transform: true }
 	    ],
 	    /*
 		     * THE MOMENT DOES NOT USE THIS SECTION. Its Object heading is built in
 		     * `staticsSectionsFor` from `MOMENT_OBJECT_FIELDS`, which leaves `label`
 		     * out - a moment's name is its only naming control. Every other load
 		     * keeps this one.
 		     */
 	    loads: [
 	        { id: "object", heading: "Object", fields: [...STATICS_LOAD_OBJECT_FIELDS] },
 	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
 	        { id: "transform", heading: "Transform", fields: [], transform: true }
 	    ],
 	    supports: [
 	        { id: "object", heading: "Object", fields: ["name", "label", "fixed"] },
 	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
 	        /*
 	         * X, Y AND ROTATE, THEN THE SYMBOL'S OWN SIZE.
 	         *
 	         * The size row is the SAME property the support's one handle drags
 	         * (`geometry.supportSize`), so a typed size and a dragged one are
 	         * one edit rather than two numbers to keep in step.
 	         */
 	        { id: "transform", heading: "Transform", fields: ["supportSize"], transform: true }
 	    ],
 	    connections: [
 	        { id: "object", heading: "Object", fields: ["name", "label", "fixed"] },
 	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
 	        { id: "transform", heading: "Transform", fields: [], transform: true }
 	    ],
 	    analysis: [
 	        { id: "object", heading: "Object", fields: ["name", "label", "fixed", "staticsAnalysisSource"] },
 	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
 	        { id: "transform", heading: "Transform", fields: [], transform: true }
 	    ],
 	    references: [
 	        { id: "object", heading: "Object", fields: ["name", "label", "fixed"] },
 	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
 	        { id: "transform", heading: "Transform", fields: [], transform: true }
 	    ],

 	    /*
 	     * A COORDINATE SYSTEM IS A REFERENCE TOO, AND STILL HAS ITS OWN AXES.
 	     *
 	     * The three sections are the same; what changes is what is INSIDE them. Its
 	     * axes and their names are the symbol's own properties - which axis is
 	     * drawn, and what it is called - so they sit in Appearance, with the pen,
 	     * rather than in a section of their own. They are NOT Object rows: Object
 	     * is Name and Fix for every tool, and a pair of switches beside the name
 	     * would make a Coordinate System's Object card a different shape from an
 	     * Arc's. The requirement names exactly those sections, and a reference is
 	     * not an exception to it.
 	     */
 	    coordinateSystem: [
 	        { id: "object", heading: "Object", fields: ["name", "fixed"] },
 	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS, "showXAxis", "showYAxis", "showLabels", "xLabel", "yLabel", "originLabel"] },
 	        { id: "transform", heading: "Transform", fields: [], transform: true }
 	    ]
 	});

 	export const SCHEMATIC_GROUPS = Object.freeze({
            reducer: [
                { id: "object", heading: "Object", fields: ["name", "fixed", "reducerMode"] },
                { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
                { id: "transform", heading: "Transform", fields: [], transform: true }
            ],
    	    equipment: [
    	        { id: "object", heading: "Object", fields: [ "label", "fixed", "equipmentPlacement", "equipmentPipeA", "equipmentPipeB", "valveDepiction"] },
    	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
    	        /*
    	         * X, Y AND ROTATE, THEN THE SYMBOL'S OWN SIZE.
    	         *
    	         * A STANDALONE symbol moves and turns freely. An INLINE one is placed
    	         * by its host, so the same rows name its host's position and angle,
    	         * and "Position Along Pipe" is the one degree of freedom it has.
    	         * `equipmentPosition` applies to neither: it applies to inline ones
    	         * only, so a standalone pump never shows a control that cannot act.
    	         */
    	        { id: "transform", heading: "Transform", fields: ["equipmentX", "equipmentY", "equipmentRotation", "symbolSize", "equipmentPosition"] }
    	    ],
    	    vessel: [
    	        { id: "object", heading: "Object", fields: ["name", "label",  "fixed", "vesselStyle"] },
    	        { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
    	        /*
    	         * TRANSFORM: the box, its configuration and the fluid level.
    	         *
    	         * The level is a NUMERICAL ROW under Transform - not a section, not a
    	         * toggle and not a slider - because it is one number of the vessel's
    	         * geometry, and it is the same number the canvas handle writes.
    	         */
    	        { id: "transform", heading: "Transform", fields: ["vesselX", "vesselY", "vesselRotation", "vesselWidth", "vesselHeight", "vesselStyle", "vesselFluidPercent"] }
    	    ],
    	    fluidLevel: [
    	        /*
    	         * OBJECT: which vessel it marks. The level's position is NOT here -
    	         * it is the Transform's one degree of freedom, on the row below.
    	         */
    	        { id: "object", heading: "Object", fields: [ "label", "fixed", "levelVessel"] },
    	        /*
    	         * APPEARANCE: the SURFACE (line style, colour, thickness) and the
    	         * LIQUID (fill colour and opacity) - the same shared controls every
    	         * other drawn object uses, plus the two a filled region needs.
    	         */
    	        {
    	            id: "appearance",
    	            heading: "Appearance",
    	            fields: ["lineType", "stroke", "lineWidth", "customWidth", "levelFillColour", "levelFillOpacity"]
    	        },
    	        /*
    	         * TRANSFORM: THE LEVEL POSITION, as a percentage of the vessel's
    	         * usable interior - the one value that decides where the surface and
    	         * the fill are, and the one the canvas handle writes. X, Y and Rotate
    	         * are deliberately absent: the level's position is constrained by its
    	         * vessel, and a typed X or an angle would describe a surface the
    	         * vessel cannot hold.
    	         */
    	        { id: "transform", heading: "Transform", fields: ["levelPosition"] }
    	    ],
    	    flowDirection: [
    	        { id: "object", heading: "Object", fields: [ "label", "fixed", "directionPipe", "directionReversed"] },
    	        { id: "appearance", heading: "Appearance", fields: ["lineType", "stroke", "lineWidth", "customWidth", "arrowhead"] },
    	        /* Position and spacing, never an X/Y that would detach the arrows. */
    	        { id: "transform", heading: "Transform", fields: ["directionPosition", "directionSpacing", "directionSize"] }
    	    ],
    	    freeArrow: [
    	        { id: "object", heading: "Object", fields: [ "label", "fixed"] },
    	        { id: "appearance", heading: "Appearance", fields: ["lineType", "stroke", "lineWidth", "customWidth", "arrowhead"] },
    	        { id: "transform", heading: "Transform", fields: ["freeArrowLength"] }
    	    ],
    	    /*
    	     * A FLOW PROFILE FOLLOWS THE PRESSURE PROFILE'S HIERARCHY: Object, then
    	     * its data and its axes, then Appearance and Transform. The Data table is
    	     * a LIST and is rendered by the pane itself (see `features-editor.js`),
    	     * exactly as the pressure profile's is.
    	     */
    	    flowProfile: [
    	        { id: "object", heading: "Object", fields: [ "label", "fixed", "flowProfileName"] },
    	        {
    	            id: "profile-data",
    	            heading: "Data",
    	            fields: ["flowQuantity", "flowCustomLabel", "flowStationKind", "flowValueUnit", "flowStationUnit"]
    	        },
    	        {
    	            id: "profile-axes",
    	            heading: "Axes",
    	            fields: ["flowXTitle", "flowXMin", "flowXMax", "flowYTitle", "flowYMin", "flowYMax"]
    	        },
    	        {
    	            id: "appearance",
    	            heading: "Appearance",
    	            fields: ["lineType", "stroke", "lineWidth", "customWidth", "flowLineStyle", "flowShowPoints", "flowShowGrid"]
    	        },
    	        { id: "transform", heading: "Transform", fields: ["flowX", "flowY", "flowWidth", "flowHeight"] }
    	    ],
    	    profile: [
    	        { id: "object", heading: "Object", fields: [ "label", "fixed", "graphName"] },
    	        { id: "profile-axes", heading: "Axes", fields: ["profileXTitle", "profileXUnit", "profileXMin", "profileXMax", "profileYTitle", "profileYUnit", "profileYMin", "profileYMax"] },
    	        { id: "appearance", heading: "Appearance", fields: ["lineType", "stroke", "lineWidth", "customWidth", "profileShowPoints", "profileShowGrid"] },
    	        { id: "transform", heading: "Transform", fields: ["profileX", "profileY", "profileWidth", "profileHeight"] }
    	    ],
    	    section: [
    	        { id: "object", heading: "Object", fields: [ "label", "fixed", "sectionIdentifier", "sectionDirection"] },
    	        /* The viewing arrows are a Depiction fact, but stay beside the direction. */
    	        { id: "appearance", heading: "Appearance", fields: ["lineType", "stroke", "lineWidth", "customWidth", "arrowhead"] },
    	        { id: "transform", heading: "Transform", fields: ["sectionX", "sectionY", "sectionRotation", "sectionLength"] }
    	    ]
    	});

    	/* Which set of sections an object uses, from its own type. */
    	export function schematicGroupsFor(object) {
    	    if (!object) {
    	        return null;
    	    }

    	    if (enggReducer.isReducerType(object.type)) {
    	        return SCHEMATIC_GROUPS.reducer;
    	    }

    	    if (enggEquipment.isEquipmentType(object.type)) {
    	        return SCHEMATIC_GROUPS.equipment;
    	    }

    	    if (enggVessel.isVesselType(object.type)) {
    	        return SCHEMATIC_GROUPS.vessel;
    	    }

    	    if (enggFluidLevel.isFluidLevelType(object.type)) {
    	        return SCHEMATIC_GROUPS.fluidLevel;
    	    }

    	    if (enggFlowArrows.isFlowDirectionType(object.type)) {
    	        return SCHEMATIC_GROUPS.flowDirection;
    	    }

    	    if (enggFlowArrows.isFreeFlowArrowType(object.type) && !object.attachment) {
    	        return SCHEMATIC_GROUPS.freeArrow;
    	    }

    	    if (enggFlowProfile.isFlowProfileType(object.type)) {
    	        return SCHEMATIC_GROUPS.flowProfile;
    	    }

    	    if (enggPressureProfile.isPressureProfileType(object.type)) {
    	        return SCHEMATIC_GROUPS.profile;
    	    }

    	        	    	    if (enggSectionPlane.isSectionPlaneType(object.type)) {
    	        	    	        return SCHEMATIC_GROUPS.section;
    	        	    	    }

    	        	    	    return null;
    	        	    	}

     	/*
	     * ============================================================
	     * THE HEAT TRANSFER OBJECTS' SECTIONS
	     * ============================================================
	     *
	     * EXACTLY THREE SECTIONS, ALWAYS: Object, Appearance, Transform. The
	     * requirement states this and every Heat Transfer tool follows it. A tool
	     * whose geometry is controlled by handles - the Wall / Slab and the
	     * Composite Wall - offers NO numerical width, height or thickness field:
	     * those are the handles' job, and the transform row holds only the tool's
	     * own factors.
	     *
	     * A group whose fields do not apply to the selection is dropped by
	     * `groupsFor`, so no empty heading is ever drawn.
	     */
	    /*
	     * THE SHARED PEN, BY NAME. Heat Transfer's Appearance is the SAME list every
	     * other stroked object uses, so a change to the shared row list reaches it
	     * without a second table here.
	     */
	    const HEAT_APPEARANCE = SHARED_APPEARANCE_FIELDS;

	    /*
	     * THE LABEL SECTION.
	     *
	     * One section, between Appearance and Transform, for the objects that
	     * carry an editable text node - a Heat Transfer notation (Q̇₁, T₂,
	     * Rₜₕ₁) or a student's own annotation. Its fields are the STANDARD text
	     * controls every DAETUM label uses: the expression, its colour, size,
	     * style, alignment and position.
	     *
	     * It is DROPPED by `groupsFor` when the selected object has no label, so
	     * a Wall / Slab or a Path never shows an empty heading and never grows a
	     * permanent section it does not need.
	     *
	     * `heatLabelOffsetX/Y` move the TEXT within its parent; they are NOT the
	     * object's own X/Y shift, which stays in Transform.
	     */
	    const HEAT_LABEL_GROUP = {
	        id: "label",
	        heading: "Label",
	        fields: [
	            "heatLabelText",
	            "labelColour",
	            "labelSize",
	            "labelStyle",
	            "heatLabelAnchor",
	            "heatLabelOffsetX",
	            "heatLabelOffsetY"
	        ]
	    };

	    /*
	     * THE LABEL'S OWN CONTROLS, WITHOUT A CONTAINING OBJECT'S.
	     *
	     * When the student selects the label ITSELF, the panel offers exactly the
	     * text properties - the expression, its colour, size, style, alignment and
	     * position - and none of the parent's geometry rows, which do not describe
	     * a piece of text.
	     */
	    export const HEAT_GROUPS = Object.freeze({
	        /*
	         * A SELECTED LABEL: Object, Label, Transform - no Appearance, because
	         * a text node has no line, fill or thickness of its own.
	         */
	        labelTextOnly: HEAT_LABEL_GROUP,
	        region: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            { id: "transform", heading: "Transform", fields: ["heatRegionType", "heatRotation"], transform: true }
	        ],
	        wallSlab: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            /* Fill is not applicable: the object is two open parallel lines. */
	            { id: "appearance", heading: "Appearance", fields: ["lineType", "stroke", "lineWidth", "customWidth"] },
	            /* No width, height or thickness: the three handles control them. */
	            { id: "transform", heading: "Transform", fields: ["heatRotation"], transform: true }
	        ],
	        compositeWall: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            /* No Layer Count field: the count is generated by the drawing gesture. */
	            { id: "transform", heading: "Transform", fields: ["heatRotation"], transform: true }
	        ],
	        fin: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            { id: "transform", heading: "Transform", fields: ["heatRotation"], transform: true }
	        ],
	        /* A Path generates NO label, so it carries no Label section. */
	        heatPath: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            { id: "transform", heading: "Transform", fields: ["heatReversed"], transform: true }
	        ],
	        thermalArrow: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed", "heatQuantityType"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            /* Direction covers a free arrow's reverse AND a surface flux's way in/out. */
	            { id: "transform", heading: "Transform", fields: ["heatReversed", "heatSurfaceInward"], transform: true }
	        ],
	        thermalBoundary: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: ["heatSymbolSide", "heatSymbolSpacing"], transform: true }
	        ],
	        thermalContact: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: ["heatInterfacePattern"], transform: true }
	        ],
	        sourceSink: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: ["heatRotation", "heatReversed"], transform: true }
	        ],
	        circuitNode: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: [], transform: true }
	        ],
	        circuitElement: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: ["heatRotation"], transform: true }
	        ],
	        temperatureMarker: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: [], transform: true }
	        ],
	        isotherm: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: [], transform: true }
	        ],
	        controlVolume: [
	            { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
	            { id: "appearance", heading: "Appearance", fields: HEAT_APPEARANCE },
	            HEAT_LABEL_GROUP,
	            { id: "transform", heading: "Transform", fields: ["heatRotation"], transform: true }
	        ]
	    });

	    /* Which set of sections a Heat Transfer object uses, from its own type. */
	    export function heatGroupsFor(object) {
	        if (!object || !enggHeatModel.isHeatType(object.type)) {
	            return null;
	        }

	        const T = enggHeatModel.HEAT_TYPES;

	        switch (object.type) {
	            case T.region: return HEAT_GROUPS.region;
	            case T.wallSlab: return HEAT_GROUPS.wallSlab;
	            case T.compositeWall: return HEAT_GROUPS.compositeWall;
	            case T.fin: return HEAT_GROUPS.fin;
	            case T.heatPath: return HEAT_GROUPS.heatPath;
	            case T.thermalArrow: return HEAT_GROUPS.thermalArrow;
	            case T.thermalBoundary: return HEAT_GROUPS.thermalBoundary;
	            case T.thermalContact: return HEAT_GROUPS.thermalContact;
	            case T.sourceSink: return HEAT_GROUPS.sourceSink;
	            case T.circuitNode: return HEAT_GROUPS.circuitNode;
	            case T.circuitElement: return HEAT_GROUPS.circuitElement;
	            case T.temperatureMarker: return HEAT_GROUPS.temperatureMarker;
	            case T.isotherm: return HEAT_GROUPS.isotherm;
	            case T.controlVolume: return HEAT_GROUPS.controlVolume;
	            default: return null;
	        }
	    }

     	/*

/*
 * ============================================================
 * A PROCESS PATH'S BENDS: ONE FIELD PER SEGMENT
 * ============================================================
 *
 * A process path has as many segments as it has states, so its bend fields
 * cannot be listed in the static table. Each is generated from its key -
 * `processBend:<segment>` - and reads and writes `geometry.segmentBends`, the
 * value the canvas's middle-dot drag sets. -1..1, and 0 is straight.
 */
/*
 * ============================================================
 * THE PIPE / DUCT CONTROLS
 * ============================================================
 *
 * Pipe / Duct is a 2D DRAWING tool. It has no cross-section dimensions, no
 * material and no roughness, and its Features tab has exactly three sections:
 * Object, Appearance and Transform. Everything the run's drawing needs comes
 * from the four shared Appearance controls (Line Style, Outline Colour,
 * Thickness, Fill) and the four Transform rows (X Shift, Y Shift, Rotate and
 * Pipe Width).
 *
 * WHAT IS HERE, AND WHY IT IS ALL THAT IS.
 *
 *   name          the object's own name, editable in the Object section
 *   fixed         the shared Fix lock - already declared at the top of FIELDS
 *   appearance    the four STROKE_TYPES fields, which the pipe shares with a
 *                 Line so the two are styled with the same vocabulary
 *   pipeWidth     the relative spacing change, spoken by the Transform row
 *
 * SAVED OBJECTS STILL READ. An older file may carry `engineering.shape`,
 * `diameter`, `width`, `height`, `material` or `roughness`. Those values are
 * simply ignored now - they never decided the drawing, and the walls are still
 * derived from the centreline and the spacing - so an old pipe opens looking
 * exactly as it did, with no migration step and no data thrown away.
 */
function engineeringOf(object) {
    if (!object.engineering || typeof object.engineering !== "object") {
        object.engineering = {};
    }

    return object.engineering;
}

/*
 * VISIBILITY: ONE PROPERTY, ONE DEFINITION, ONE CONTROL.
 *
 * `object.visible` is toggled by the eye in the selected object's header, which
 * is synchronised with the Objects panel. The definition below is the schema's
 * statement of that property - it reads and writes exactly the stored field -
 * and it is PERMANENTLY INAPPLICABLE, so no Features card offers a second row
 * for it. It exists so a caller that names the property gets a real answer
 * rather than an invented one.
 */
const visibilityField = {
    kind: "toggle",
    label: "Visible",
    applies: () => false,
    read: (object) => object.visible !== false,
    write: (object, value) => {
        object.visible = Boolean(value);

        return true;
    }
};

Object.assign(FIELDS, {
    /*
     * NAME.
     *
     * The label the Objects list and the source comment show. It is the
     * object's DISPLAY name, never its identity: `object.id` is untouched, so
     * renaming cannot break a selection, a source block or a connection.
     *
     * IT IS TAG-ALIASED TO THE UNIVERSAL `name` FIELD below, so the panel has
     * one naming control.
     */
    name: nameField,

    /*
     * AN ANNOTATION'S NAME.
     *
     * The shared Name field is deliberately skipped for an annotate, because a
     * note's name and its text used to be one value. Now that they are two, the
     * note needs its own name row - reading and writing `object.name`, the same
     * property the Objects list and the source header show, and leaving `text`
     * alone.
     */
    noteName: {
        kind: "text",
        label: "Name",
        applies: (object) => object?.type === "annotate",
        read: (object) => (typeof object?.name === "string" ? object.name : ""),
        write: (object, value) => {
            object.name = String(value ?? "").trim();

            return true;
        }
    },

    /* The drawn label - a separate row, and a separate property. */
    label: labelField,

    /*
     * VISIBILITY IS NOT A FEATURES ROW.
     *
     * The eye in the selected object's header toggles `object.visible`, and it
     * is synchronised with the Objects panel's eye - one property, one visible
     * control. The Features tab deliberately offers NO row for it, because a
     * checkbox here would be a second control over the same fact, which the
     * specification forbids.
     *
     * THE DEFINITION IS KEPT AND PERMANENTLY INAPPLICABLE rather than deleted:
     * `visibility` and `visible` are referenced by name in the schema's section
     * tables, and a dangling name is worse than an unused one. Its `read` still
     * answers honestly, so a test or a command that asks for the value gets the
     * real one - it is only the PANEL row that no longer exists, and
     * `orderSections` refuses the key outright as well.
     */
    visibility: { ...visibilityField, applies: () => false },

    /*
     * `visible` IS THE SAME FIELD, under the property's own name - and it is
     * the STORED property, so this one keeps working for a caller that names it
     * directly. It is not a panel row either.
     */
    visible: { ...visibilityField, applies: () => false },

    /*
     * PIPE WIDTH.
     *
     * The separation between the two boundary walls, as a CHANGE from the
     * run's default spacing - which is why 0 means "unchanged". It is stored on
     * `engineering.separation` (the same field older files use, so the source
     * and saved-object formats are unchanged) and only when it is non-zero.
     *
     * It changes NOTHING ELSE. Both walls are derived from the stored
     * centreline plus this spacing, so a width change cannot move the
     * centreline, alter the run's length or turn it - those belong to the
     * endpoints and Rotate.
     */
    pipeWidth: {
        kind: "number",
        step: 1,
        applies: (object) => object?.type === "pipe-duct",
        read: (object) => Number(object.engineering?.separation) || 0,
        write: (object, value) => {
            const change = Number(value);

            return setPipeWidth(object, change);
        }
    },

    /*
     * ============================================================
     * THE ELBOW'S ONE TRANSFORM PARAMETER
     * ============================================================
     *
     * BEND RADIUS IS A RELATIVE ADJUSTMENT, like X Shift and Y Shift: a typed
     * value opens or closes the current radius by that much, clamped to what
     * the bend's arms can hold.
     *
     * THERE IS NO BEND ANGLE ROW. An elbow's angle is the direction change its
     * PIPES make - the fitting exists at a corner, so the corner decides it -
     * and a field that could set a different one would describe a bend the
     * pipework does not have. The angle is still DERIVED on every settle; it is
     * simply not a property the student edits.
     */
    bendRadius: {
        kind: "number",
        step: 1,
        applies: (object) => object?.type === "elbow",
        read: () => 0,
        write: (object, value) => {
            const change = Number(value);

            if (!Number.isFinite(change) || change === 0) {
                return false;
            }

            return adjustElbowRadius(object, change) !== false;
        }
    },

    /*
     * ============================================================
     * THE FLOW ARROW'S OWN CONTROLS
     * ============================================================
     *
     * A flow arrow is an INDICATOR: it has no position of its own, no size in
     * the drawing's units and no angle. It is a mark on a pipe - which pipe,
     * how far along it, which way, how big and how drawn. So its section holds
     * exactly those questions and nothing that could detach it:
     *
     *   attachedPipe   WHERE it lives     - read-only, the host's own name
     *   reverse        WHICH WAY         - flips the head, never the pipe
     *   fixed          WHETHER IT MOVES  - the shared Fix lock
     *   arrowSize      HOW BIG           - the head only, never the pipe
     *   arrowheadFill  WHETHER IT IS INKED
     *
     * There is deliberately NO X/Y position, NO rotation and NO "position
     * along the pipe" number. Those would be ways to detach the arrow from its
     * run, and each of them already has a canvas handle that is constrained by
     * the run - see `flow-arrow-position` and `flow-arrow-size` in handles.js.
     * Every control here writes the drawing through `setAttachment`, so the
     * geometry mirror and the attachment stay one statement.
     */
    /*
     * ATTACHED PIPE IS READ-ONLY, AND SO ARE THE CONNECTION REFERENCES OF THE
     * SCHEMATIC TOOLS - every one of them names an object another tool placed,
     * and a reference typed here would have to be resolved back to that object.
     * The value is stated, and it is the pipe's OWN name.
     */
    attachedPipe: {
        kind: "text",
        applies: (object) =>
            object?.type === "flow-arrow" &&
            Boolean(
                enggFlowArrow.attachmentOf(object).hostId ||
                    object?.engineering?.hostId ||
                    object?.parentId
            ),
        read: (object) => {
        		const attachment = enggFlowArrow.attachmentOf(object);
        		const stored = object?.engineering;

        		const hostId = attachment.hostId || stored?.hostId || null;

        		if (!hostId) {
        			return "";
        		}

        		return flowArrowHostName({ ...object, attachment: { ...attachment, hostId } });
        	},

        /*
         * READ-ONLY, AND THAT IS THE POINT. The host is chosen by pressing on a
         * pipe, not by typing an id; a name typed here would have to be resolved
         * back to some pipe, and the wrong guess would silently move the arrow to
         * another run. The write refuses, so the field is a statement of fact
         * rather than a control.
         */
        write: () => false,
        readOnly: true,
        label: "Attached Pipe / Duct"
    },

    reverseDirection: {
        kind: "toggle",
        applies: (object) => object?.type === "flow-arrow",
        read: (object) => enggFlowArrow.attachmentOf(object).reversed === true,
        write: (object, value) => {
            /*
             * THE HEAD TURNS, THE PIPE DOES NOT. Only `attachment.reversed` is
             * written; the host's geometry, its connections and its own
             * direction are untouched, so the physical pipework is exactly
             * what it was before the flip.
             */
            return enggFlowArrow.setAttachment(object, { reversed: Boolean(value) }) !== null;
        },
        label: "Reverse Direction"
    },

    arrowSize: {
        kind: "number",
        applies: (object) => object?.type === "flow-arrow",
        read: (object) => enggFlowArrow.arrowSize(object),
        write: (object, value) => {
            const size = Number(value);

            if (!Number.isFinite(size) || size < enggFlowArrow.MIN_ARROW_SIZE || size > enggFlowArrow.MAX_ARROW_SIZE) {
                return false;
            }

            /*
             * THE SIZE IS THE HEAD'S. The pipe's width, walls and length are
             * not read or written here, so a typed size cannot resize the run
             * the arrow is indicating.
             */
            return enggFlowArrow.setAttachment(object, { size }) !== null;
        },
        min: enggFlowArrow.MIN_ARROW_SIZE,
        max: enggFlowArrow.MAX_ARROW_SIZE,
        step: 1,
        label: "Arrow Size"
    },

    arrowheadFill: {
        kind: "toggle",
        applies: (object) => object?.type === "flow-arrow",
        read: (object) => object?.style?.headingFillMode === "solid",
        write: (object, value) => {
            const style = { ...(object.style || {}) };

            if (value) {
                /*
                 * A FILLED HEAD NEEDS A COLOUR. One the student has already
                 * chosen is kept; otherwise the head is inked in its own
                 * outline colour, which is the convention the rest of the
                 * drawing follows for "filled with the same pen".
                 */
                style.headingFillMode = "solid";
                style.headingFill = fillHexOf(style.headingFill) || fillHexOf(style.stroke) || undefined;
            } else {
                style.headingFillMode = "none";
            }

            object.style = style;

            return true;
        },
        label: "Arrowhead Fill"
    }
});

/* A stored colour, when it is one the drawing can paint - otherwise null. */
function fillHexOf(value) {
    return /^#[0-9a-fA-F]{6}$/.test(String(value || "")) ? String(value).toLowerCase() : null;
}

/*
 * THE NAME OF THE PIPE AN ARROW IS ATTACHED TO.
 *
 * Resolved from the live drawing, because a name is not an identity: the pipe
 * may have been renamed after the arrow was placed, and the panel must show
 * what the student now calls it. When the host is gone the arrow cannot be
 * drawn at all, and the field says so rather than showing a stale name.
 */
export function flowArrowHostName(object, lookup = null) {
    if (object?.type !== "flow-arrow") {
        return "";
    }

    const attachment = enggFlowArrow.attachmentOf(object);
    const hostId = attachment.hostId;

    if (!hostId) {
        return "";
    }

    const find = typeof lookup === "function" ? lookup : attachedPipeLookup();

    const host = find ? find(hostId) : null;

    if (!host) {
        return "";
    }

    return String(host.name || host.id || "");
}

/*
 * THE ARROW'S LINE STYLE, COLOUR AND THICKNESS ARE THE SHARED ONES.
 *
 * A flow arrow is in STROKE_TYPES, so the Appearance section already offers it
 * the same Line Style, Outline Colour and Thickness controls a Line or a Pipe
 * has. There is deliberately no second copy of them here: two controls for one
 * value is two ways to disagree about it.
 *
 * The HOST NAMES still need the document, and it arrives through a setter for
 * the reason stated at the top of this module - this file must not import the
 * live document.
 */
function attachedPipeLookup() {
    const find = elbowLookupStore().objects;

    return typeof find === "function" ? find : null;
}

/*
 * THE DOCUMENT, INJECTED. The panel hands in ONE reader that answers "the
 * object with this id" from the active drawing; the elbow's run lookup and this
 * arrow's host lookup are two questions about the same table, so they share the
 * store rather than opening a second one.
 */
export function setFeatureObjectLookup(lookup) {
    elbowLookupStore().objects = typeof lookup === "function" ? lookup : null;
}

/*
 * THE ARROW'S OWN FIELDS, IN THE ORDER THE PANEL READS THEM.
 *
 * What it is attached to, then whether it is held, then the arrow's controls.
 * NO NAME AND NO LABEL: those are the shared Object rows, which the panel
 * draws for every tool, and the arrow's Object card is built by the shared
 * Object section exactly as a pipe's is - so it is the same card, in the same
 * order, with only the rows this tool genuinely adds. The reference to its
 * host is `attachedPipe`, which is read-only and belongs here.
 *
 * The group is listed BEFORE the shared sections and is filtered by `groupsFor`
 * to an arrow's own selection, so a pipe never sees a Flow Arrow's controls.
 */
export const FLOW_ARROW_GROUP = {
    id: "flow-arrow",
    heading: "Object",
    fields: ["attachedPipe", "fixed", "name", "reverseDirection", "arrowheadFill", "arrowSize"]};

/*
 * HOW AN ELBOW'S ENDS ARE ATTACHED: "connected", "partial" or "standalone".
 *
 * A GENERATED elbow is always fully connected - it exists because two runs meet
 * - and a MANUAL one is classified from the pair of ids it records. This is the
 * ONE place the three states are decided, so the panel, the handles and the
 * source all agree about which controls may act.
 */
export function elbowConnectionState(object) {
    if (object?.type !== "elbow") {
        return null;
    }

    const ids = object.engineering?.connections;

    const attached = Array.isArray(ids) ? ids.filter(Boolean).length : 0;

    if (attached >= 2) {
        return "connected";
    }

    return attached === 1 ? "partial" : "standalone";
}

/* Whether an elbow's BOTH ends are held by pipes - its angle is then read-only. */
export function isFullyConnectedElbow(object) {
    return elbowConnectionState(object) === "connected";
}

/*
 * WRITE AN ELBOW'S BEND ANGLE, at whichever end is free.
 *
 * The two ENDS stay where they are, so an attached end remains on its pipe.
 * A GENERATED fully connected elbow refuses: its angle is its pipes' angle, and
 * typing a different one would describe a bend the pipework does not have.
 */
export function writeElbowAngle(object, degrees) {
    if (object?.type !== "elbow" || isFullyConnectedElbow(object)) {
        return false;
    }

    const previous = object.geometry ? JSON.parse(JSON.stringify(object.geometry)) : null;
    const previousEngineering = { ...(object.engineering || {}) };

    if (!enggPipeDuct.setElbowAngle(object, degrees)) {
        return false;
    }

    if (!keepConnectedEndOnPipe(object)) {
        object.geometry = previous || object.geometry;
        object.engineering = previousEngineering;
        return false;
    }

    return true;
}

/*
 * APPLY A BEND RADIUS CHANGE, clamped to what the bend can hold.
 *
 * The current radius is moved by the change and the result is bounded by the
 * bend's arms, so an overshoot stops at the largest valid radius rather than
 * placing a tangent point past the end of a leg. When not even the smallest
 * bend fits, nothing is written and false is returned, so the caller leaves
 * the last valid geometry in place.
 */
export function adjustElbowRadius(object, change) {
    if (object?.type !== "elbow") {
        return false;
    }

    /*
     * ZERO IS NOT A RADIUS, IT IS NO CHANGE. Bend Radius is a RELATIVE value, so
     * a zero entry is the same as an empty box and writes nothing.
     */
    if (!Number.isFinite(Number(change)) || Number(change) === 0) {
        return false;
    }

    /*
     * THE CHANGE IS TURNED INTO AN ABSOLUTE RADIUS HERE AND NOWHERE ELSE, and
     * the absolute value is handed to the ONE operation that applies a radius.
     * That operation clamps it against the bend's live arms, regenerates the
     * fitting's tangents and every joined pipe's seat, trim and seam, and
     * restores everything if the result cannot be drawn - so a typed value and
     * a dragged handle cannot produce two different bends.
     */
    const apply = elbowRadiusApplyOf();

    if (!apply) {
        return false;
    }

    const current = Number(object.engineering?.bendRadius);

    if (!Number.isFinite(current)) {
        return false;
    }

    return apply(object, current + Number(change));
}

/*
 * RE-ANCHOR A CONNECTED ELBOW ON THE PIPES IT RECORDS.
 *
 * Only the ends that carry a connection move: a free end stays where the
 * student put it. Returns false only when the re-anchoring produced no usable
 * geometry, so a caller can restore the previous state.
 *
 * The run lookup is injected by the panel layer rather than imported here: this
 * module declares FIELDS and must not depend on the live document. Without an
 * injected lookup the ends are left alone, which is the honest answer for a
 * caller that has no drawing to consult.
 *
 * The binding itself is declared at the top of the module - see `connectedRunsLookup`.
 */
export function setElbowRunLookup(lookup) {
    elbowLookupStore().run = typeof lookup === "function" ? lookup : null;
}

/*
 * THE OPERATION THAT APPLIES AN ABSOLUTE BEND RADIUS, injected the same way.
 *
 * Still the panel's handle on "cut the joined pipes back to this bend", which
 * an elbow's OTHER writes use (an angle change, a connection change). The
 * RADIUS no longer goes through it separately - `applyElbowRadius` does the
 * seating itself, so that the fitted arc and the pipes it meets are always
 * regenerated together.
 */
export function setElbowRadiusApply(apply) {
    elbowLookupStore().applyRadius = typeof apply === "function" ? apply : null;
}

function elbowRadiusApplyOf() {
    const apply = elbowLookupStore().applyRadius;

    return typeof apply === "function" ? apply : null;
}

/* The run lookup currently injected, or null. */
export function elbowRunLookup() {
    return elbowLookupOf();
}

function keepConnectedEndOnPipe(object) {
    const ids = object?.engineering?.connections;

    const lookup = elbowLookupOf();

    if (!Array.isArray(ids) || !ids.some(Boolean) || typeof lookup !== "function") {
        return true;
    }

    const runs = ids.map((id) => (id ? lookup(id) : null));

    /* A run recorded as connected has gone: leave the geometry as it is. */
    if (ids.some((id, index) => Boolean(id) && !runs[index])) {
        return true;
    }

    return anchorElbowEnds(object, runs);
}

/*
 * PUT AN ELBOW'S CONNECTED ENDS BACK ON THEIR PIPES.
 *
 * Each attached end becomes the nearest endpoint of its run, and the bend is
 * re-solved from the two ends at the angle the fitting has. That is what keeps
 * a connected fitting attached through a radius change, an angle change or a
 * pipe move: the ends are the pipe's, so nothing can drift off it.
 */
export function anchorElbowEnds(object, runs = []) {
    const geometry = object?.geometry || {};

    const ends = {
        a: geometry.ends?.a ? { ...geometry.ends.a } : null,
        b: geometry.ends?.b ? { ...geometry.ends.b } : null
    };

    if (!ends.a || !ends.b) {
        return true;
    }

    const nearestPort = (run, reference) => {
        const ports = enggPipeDuct.portsOf(run);

        if (!ports.length) {
            return null;
        }

        return ports.reduce((best, port) => {
            const distance = Math.hypot(port.point.x - reference.x, port.point.y - reference.y);

            return !best || distance < best.distance ? { ...port.point, distance } : best;
        }, null);
    };

    if (runs[0]) {
        const at = nearestPort(runs[0], ends.a);

        if (at) {
            ends.a = { x: at.x, y: at.y };
        }
    }

    if (runs[1]) {
        const at = nearestPort(runs[1], ends.b);

        if (at) {
            ends.b = { x: at.x, y: at.y };
        }
    }

    const angle = enggPipeDuct.elbowAngleDegrees(object);

    if (angle === null) {
        return false;
    }

    const solved = enggPipeDuct.solveElbowCorner(ends.a, ends.b, angle, geometry.position);

    if (!solved) {
        return false;
    }

    object.geometry = {
        ...geometry,
        position: solved.position,
        ends,
        previous: { ...ends.a },
        next: { ...ends.b }
    };

    return true;
}

/*
 * Set a run's Pipe Width, refusing a change that would collapse the walls.
 * Exported because the Transform row and the connection rules must use the
 * SAME arithmetic - one to type it, the other to keep a connected run equal.
 */
export function setPipeWidth(object, change) {
    if (!object || object.type !== "pipe-duct") {
        return false;
    }

    const width = Number(change);
    const engineering = engineeringOf(object);

    if (!Number.isFinite(width) || enggPipeDuct.DEFAULT_SCHEMATIC_SEPARATION + width <= 0) {
        return false;
    }

    if (width === 0) {
        delete engineering.separation;
        return true;
    }
    engineering.separation = width;
    return true;
}

const PROCESS_BEND_PREFIX = "processBend:";

/* ============================================================
 * THE SCHEMATIC FLUIDS TOOLS' OWN FIELDS
 * ============================================================
 *
 * Each is declared once, applies only to its own type, and WRITES THE MODEL
 * THE RENDERER, THE HANDLES AND THE SOURCE WRITER READ - so a typed value and a
 * dragged handle are the same edit. There is no decorative field here: every one
 * moves something on the sheet.
 *
 * ATTACHED OBJECTS DO NOT OFFER FREE TRANSFORMS. A reducer, an inline symbol and
 * a fluid level are placed by their host, so their Object section states that
 * host read-only and their own rows are the parameters that make sense (the
 * transition length, the symbol size, the level height) - never an X/Y that
 * would detach them from the pipe or vessel they belong to.
 */

/* A read-only statement of fact - the field shows, it never writes. */
function readonlyField({ applies, read, label, unit = null }) {
    return {
        kind: "text",
        applies,
        read,
        write: () => false,
        readOnly: true,
        ...(unit ? { unit } : {}),
        label
    };
}

/* The name of the object an object records, for a read-only reference row. */
function objectNameOf(id) {
    const find = elbowLookupStore().objects;

    if (!id || typeof find !== "function") {
        return "";
    }

    const found = find(id);

    return found ? String(found.name || found.id || "") : "";
}

Object.assign(FIELDS, {
    /* ---------------------------------------------- Reducer / Expander */

    reducerMode: {
        kind: "segmented",
        applies: object => enggReducer.isReducerType(object?.type),
        read: object => enggReducer.modeOf(object),
        write: (object, value) => enggReducer.setMode(object, value),
        label: "Type",
        options: [
            { value: "reduce", label: "Reducer" },
            { value: "expand", label: "Expander" }
        ]
    },

    equipmentPlacement: {
        kind: "text",
        applies: (object) => enggEquipment.isEquipmentType(object?.type),
        read: (object) => (enggEquipment.isInline(object) ? "Inline" : "Standalone"),
        write: () => false,
        readOnly: true,
        label: "Placement"
    },

    equipmentPipeA: readonlyField({
        applies: (object) => enggEquipment.isEquipmentType(object?.type),
        read: (object) => objectNameOf(object.engineering?.pipeIds?.[0]),
        label: "Attached Pipe / Duct"
    }),

    equipmentPipeB: readonlyField({
        applies: (object) => enggEquipment.isEquipmentType(object?.type),
        read: (object) => objectNameOf(object.engineering?.pipeIds?.[1]),
        label: "Second Pipe / Duct"
    }),

    symbolSize: {
        kind: "number",
        applies: (object) => enggEquipment.isEquipmentType(object?.type),
        read: (object) => enggEquipment.symbolRadiusOf(object),
        write: (object, value) => enggEquipment.setSymbolSize(object, value),
        min: enggEquipment.MIN_SYMBOL_RADIUS,
        max: enggEquipment.MAX_SYMBOL_RADIUS,
        step: 0.5,
        unit: "mm",
        label: "Symbol Size"
    },

    /*
     * AN EQUIPMENT SYMBOL'S TRANSFORM.
     *
     * STANDALONE: X, Y and Rotate move and turn the symbol itself.
     * INLINE: the same rows state where the symbol sits and which way it lies,
     * because that is decided by its host pipe - and they are READ-ONLY there, so
     * the panel never offers an X/Y that would pull the symbol off its run. The
     * one inline control is Position Along Pipe below.
     */
    equipmentX: {
        kind: "number",
        applies: (object) => enggEquipment.isEquipmentType(object?.type) && !enggEquipment.isInline(object),
        read: (object) => Number(object?.geometry?.position?.x) || 0,
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, x } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "X"
    },

    equipmentY: {
        kind: "number",
        applies: (object) => enggEquipment.isEquipmentType(object?.type) && !enggEquipment.isInline(object),
        read: (object) => Number(object?.geometry?.position?.y) || 0,
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, y } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "Y"
    },

    equipmentRotation: {
        kind: "number",
        applies: (object) => enggEquipment.isEquipmentType(object?.type) && !enggEquipment.isInline(object),
        read: (object) => Number(object?.geometry?.rotation) || 0,
        write: (object, value) => {
            const rotation = Number(value);

            if (!Number.isFinite(rotation)) {
                return false;
            }

            object.geometry = { ...object.geometry, rotation };

            return true;
        },
        step: 1,
        unit: "°",
        label: "Rotate"
    },

    /*
     * POSITION ALONG PIPE - an INLINE symbol's one placement degree of freedom.
     *
     * The value is the fraction (0-1) of the host run's centreline the symbol's
     * centre sits at, and setting it moves the symbol AND re-seats both connected
     * segments on its connection points in one edit - so it can never leave a gap.
     */
    equipmentPosition: {
        kind: "number",
        applies: (object) => enggEquipment.isEquipmentType(object?.type) && enggEquipment.isInline(object),
        read: (object) => {
            const described = enggEquipment.describeEquipment(object);

            return described.positionAlongPipe === null || described.positionAlongPipe === undefined
                ? 0
                : Number(described.positionAlongPipe.toFixed(3));
        },
        write: (object, value) => {
            const fraction = Number(value);

            if (!Number.isFinite(fraction) || fraction <= 0 || fraction >= 1) {
                return false;
            }

            const host = enggEquipment.hostRunOf(object);
            const centre = host ? enggEquipment.centreAtFraction(host, fraction) : null;

            if (!centre) {
                return false;
            }

            return enggEquipment.slideAlongHost(object, centre);
        },
        min: 0.02,
        max: 0.98,
        step: 0.01,
        label: "Position Along Pipe"
    },

    valveDepiction: {
        kind: "segmented",
        applies: (object) => object?.type === enggEquipment.VALVE_TYPE,
        read: (object) => enggEquipment.valveDepictionOf(object),
        write: (object, value) => {
            if (!enggEquipment.VALVE_DEPICTIONS.includes(value)) {
                return false;
            }

            /*
             * THE DRAWING CHANGES, THE CONNECTION DOES NOT. A depiction is a
             * schematic state - a bar across the waist, or a stem and wheel - and
             * the two pipes stay exactly where they were.
             */
            object.engineering = { ...(object.engineering || {}), depiction: value };

            return true;
        },
        label: "Depiction",
        options: [
            { value: "generic", label: "Generic" },
            { value: "open", label: "Open" },
            { value: "closed", label: "Closed" }
        ]
    },

    /* ---------------------------------------------------------- Vessel */

    /*
     * ============================================================
     * VESSEL TYPE AND FLUID LEVEL
     * ============================================================
     *
     * The configuration is one segmented control: Reservoir or Tank, on the same
     * object either way. The level is one NUMBER - the percentage of the internal
     * height the fluid fills - shown directly under Transform. There is no
     * Enable/Disable toggle: every vessel carries a level, exactly as the
     * specification requires.
     */
    vesselStyle: {
        kind: "segmented",
        applies: (object) => enggVessel.isVesselType(object?.type),
        read: (object) => enggVessel.vesselStyleOf(object),
        write: (object, value) => {
            if (!Object.values(enggVessel.VESSEL_STYLES).includes(value)) {
                return false;
            }

            return enggVessel.setVesselStyle(object, value);
        },
        label: "Vessel Type",
        options: [
            { value: "open", label: "Reservoir" },
            { value: "closed", label: "Tank" }
        ]
    },

    vesselFluidPercent: {
        kind: "number",
        applies: (object) => enggVessel.isVesselType(object?.type),
        read: (object) => enggVessel.fluidLevelPercentOf(object),
        write: (object, value) => enggVessel.setFluidLevelPercent(object, Number(value)),
        min: 0,
        max: 100,
        step: 1,
        unit: "%",
        label: "Fluid Level"
    },

    vesselX: {
        kind: "number",
        applies: (object) => enggVessel.isVesselType(object?.type),
        read: (object) => Number(object?.geometry?.position?.x) || 0,
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, x } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "X"
    },

    vesselY: {
        kind: "number",
        applies: (object) => enggVessel.isVesselType(object?.type),
        read: (object) => Number(object?.geometry?.position?.y) || 0,
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, y } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "Y"
    },

    vesselRotation: {
        kind: "number",
        applies: (object) => enggVessel.isVesselType(object?.type),
        read: (object) => Number((((Number(object?.geometry?.rotation) || 0) * 180) / Math.PI).toFixed(3)),
        write: (object, value) => {
            const degrees = Number(value);

            if (!Number.isFinite(degrees)) {
                return false;
            }

            object.geometry = { ...object.geometry, rotation: (degrees * Math.PI) / 180 };

            return true;
        },
        step: 1,
        unit: "°",
        label: "Rotate"
    },

    vesselWidth: {
        kind: "number",
        applies: (object) => enggVessel.isVesselType(object?.type),
        read: (object) => enggVessel.vesselRect(object)?.width || 0,
        write: (object, value) => {
            const rect = enggVessel.vesselRect(object);

            return rect ? enggVessel.resizeVessel(object, Number(value), rect.height) : false;
        },
        min: enggVessel.MIN_VESSEL_SIDE,
        max: 2000,
        step: 1,
        unit: "mm",
        label: "Width"
    },

    vesselHeight: {
        kind: "number",
        applies: (object) => enggVessel.isVesselType(object?.type),
        read: (object) => enggVessel.vesselRect(object)?.height || 0,
        write: (object, value) => {
            const rect = enggVessel.vesselRect(object);

            return rect ? enggVessel.resizeVessel(object, rect.width, Number(value)) : false;
        },
        min: enggVessel.MIN_VESSEL_SIDE,
        max: 2000,
        step: 1,
        unit: "mm",
        label: "Height"
    },

    /* ----------------------------------------------------- Fluid level */

    levelVessel: readonlyField({
        applies: (object) => enggFluidLevel.isFluidLevelType(object?.type),
        read: (object) => objectNameOf(object.engineering?.vesselId),
        label: "Attached Vessel"
    }),

    /*
     * LEVEL POSITION, AS A PERCENTAGE OF THE VESSEL'S USABLE INTERIOR.
     *
     * 0 is empty and 100 is full; the write goes to `engineering.levelPercent`
     * and re-derives the surface and the fill at once, which is the same write
     * the canvas handle makes. A percentage, not a height, because a height would
     * stop meaning the same thing the moment the tank was resized.
     */
    levelPosition: {
        kind: "number",
        applies: (object) => enggFluidLevel.isFluidLevelType(object?.type),
        read: (object) => enggFluidLevel.levelPercentOf(object),
        write: (object, value) => enggFluidLevel.setLevelPercent(object, Number(value)),
        min: 0,
        max: 100,
        step: 1,
        unit: "%",
        label: "Level Position"
    },

    /*
     * THE LIQUID'S OWN APPEARANCE - the fill BEHIND the surface line.
     *
     * It is stored on the feature's `engineering` (it is the liquid's colour, not
     * the drawing object's stroke), and both controls go through the level model,
     * so a typed value and a picker choice cannot disagree.
     */
    levelFillColour: {
        kind: "colour",
        applies: (object) => enggFluidLevel.isFluidLevelType(object?.type),
        read: (object) => enggFluidLevel.levelFillColourOf(object),
        write: (object, value) => enggFluidLevel.setLevelFillColour(object, value),
        label: "Liquid Fill Colour"
    },

    levelFillOpacity: {
        kind: "number",
        applies: (object) => enggFluidLevel.isFluidLevelType(object?.type),
        read: (object) => enggFluidLevel.levelFillOpacityOf(object),
        write: (object, value) => enggFluidLevel.setLevelFillOpacity(object, value),
        min: 0,
        max: 1,
        step: 0.05,
        label: "Fill Opacity"
    },

    /* ------------------------------------------- Flow direction diagram */

    directionPipe: readonlyField({
        applies: (object) => enggFlowArrows.isFlowDirectionType(object?.type),
        read: (object) => objectNameOf(object.engineering?.pipeId),
        label: "Attached Pipe / Duct"
    }),

    directionReversed: {
        kind: "toggle",
        applies: (object) => enggFlowArrows.isFlowDirectionType(object?.type),
        read: (object) => object.engineering?.reversed === true,
        write: (object, value) => enggFlowArrows.setDirectionReversed(object, value),
        label: "Reverse Direction"
    },

    /* WHERE THE ARROWS SIT ALONG THEIR HOST - a fraction of its centreline. */
    directionPosition: {
        kind: "number",
        applies: (object) => enggFlowArrows.isFlowDirectionType(object?.type),
        read: (object) => Number(enggFlowArrows.directionFractionOf(object).toFixed(3)),
        write: (object, value) => {
            const fraction = Number(value);

            if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) {
                return false;
            }

            object.engineering = {
                ...(object.engineering || {}),
                position: enggFlowArrows.clampDirectionFraction(fraction)
            };

            enggFlowArrows.refreshFlowDirection(object);

            return true;
        },
        min: 0,
        max: 1,
        step: 0.01,
        label: "Position Along Path"
    },

    directionSpacing: {
        kind: "segmented",
        applies: (object) => enggFlowArrows.isFlowDirectionType(object?.type),
        read: (object) => enggFlowArrows.directionSpacingOf(object),
        write: (object, value) => {
            if (!(value in enggFlowArrows.DIRECTION_SPACING_COUNTS)) {
                return false;
            }

            object.engineering = { ...(object.engineering || {}), spacing: value };
            enggFlowArrows.refreshFlowDirection(object);

            return true;
        },
        label: "Arrow Spacing",
        options: [...enggFlowArrows.DIRECTION_SPACING]
    },

    directionSize: {
        kind: "number",
        applies: (object) => enggFlowArrows.isFlowDirectionType(object?.type),
        read: (object) => enggFlowArrows.directionArrowSizeOf(object),
        write: (object, value) => {
            const size = Number(value);

            if (!Number.isFinite(size) || size <= 0) {
                return false;
            }

            object.engineering = { ...(object.engineering || {}), arrowSize: size };
            enggFlowArrows.refreshFlowDirection(object);

            return true;
        },
        min: 0.5,
        max: 60,
        step: 0.5,
        unit: "mm",
        label: "Arrow Size"
    },

    /* ------------------------------------------------ Pressure profile */

    graphName: {
        kind: "text",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.graphNameOf(object),
        write: (object, value) => enggPressureProfile.setGraphName(object, value),
        label: "Graph Name"
    },

    profileXTitle: {
        kind: "text",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).xTitle,
        write: (object, value) => enggPressureProfile.setAxes(object, { xTitle: String(value ?? "") }),
        label: "X-axis Title"
    },

    profileXUnit: {
        kind: "text",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).xUnit,
        write: (object, value) => enggPressureProfile.setAxes(object, { xUnit: String(value ?? "") }),
        label: "X-axis Unit"
    },

    profileYTitle: {
        kind: "text",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).yTitle,
        write: (object, value) => enggPressureProfile.setAxes(object, { yTitle: String(value ?? "") }),
        label: "Y-axis Title"
    },

    profileYUnit: {
        kind: "text",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).yUnit,
        write: (object, value) => enggPressureProfile.setAxes(object, { yUnit: String(value ?? "") }),
        label: "Pressure Unit"
    },

    profileXMin: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).xMin,
        write: (object, value) => enggPressureProfile.setAxes(object, { xMin: Number(value) }),
        step: 1,
        label: "X Minimum"
    },

    profileXMax: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).xMax,
        write: (object, value) => enggPressureProfile.setAxes(object, { xMax: Number(value) }),
        step: 1,
        label: "X Maximum"
    },

    profileYMin: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).yMin,
        write: (object, value) => enggPressureProfile.setAxes(object, { yMin: Number(value) }),
        step: 1,
        label: "Y Minimum"
    },

    profileYMax: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.axesOf(object).yMax,
        write: (object, value) => enggPressureProfile.setAxes(object, { yMax: Number(value) }),
        step: 1,
        label: "Y Maximum"
    },

    profileShowPoints: {
        kind: "toggle",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.showPointsOf(object),
        write: (object, value) => {
            object.engineering = { ...(object.engineering || {}), pointsShown: Boolean(value) };

            return true;
        },
        label: "Show Points"
    },

    profileShowGrid: {
        kind: "toggle",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.showGridOf(object),
        write: (object, value) => {
            object.engineering = { ...(object.engineering || {}), grid: Boolean(value) };

            return true;
        },
        label: "Show Grid"
    },

    profileWidth: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.profileFrame(object)?.width || 0,
        write: (object, value) => {
            const frame = enggPressureProfile.profileFrame(object);

            return frame ? enggPressureProfile.resizeProfile(object, Number(value), frame.height) : false;
        },
        min: enggPressureProfile.MIN_PROFILE_SIDE,
        max: 2000,
        step: 1,
        unit: "mm",
        label: "Width"
    },

    profileHeight: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => enggPressureProfile.profileFrame(object)?.height || 0,
        write: (object, value) => {
            const frame = enggPressureProfile.profileFrame(object);

            return frame ? enggPressureProfile.resizeProfile(object, frame.width, Number(value)) : false;
        },
        min: enggPressureProfile.MIN_PROFILE_SIDE,
        max: 2000,
        step: 1,
        unit: "mm",
        label: "Height"
    },

    /*
     * THE GRAPH'S POSITION, AS ITS ANCHOR CORNER.
     *
     * X and Y state the frame's own bottom-left corner, and typing one moves the
     * whole frame - its axes, its grid, its ticks and its plotted points all move
     * with it, because every one of them is derived from this one corner.
     */
    profileX: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => Number(object?.geometry?.position?.x) || 0,
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, x } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "X"
    },

    profileY: {
        kind: "number",
        applies: (object) => enggPressureProfile.isPressureProfileType(object?.type),
        read: (object) => Number(object?.geometry?.position?.y) || 0,
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, y } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "Y"
    },

    /* ------------------------------------------------ Flow profile */

    flowProfileName: {
        kind: "text",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.graphNameOf(object),
        write: (object, value) => enggFlowProfile.setGraphName(object, value),
        label: "Profile Title"
    },

    /*
     * THE QUANTITY BEING PLOTTED.
     *
     * It decides the units the profile's values may be stated in - so changing
     * it also re-states the Y axis through `setQuantity`.
     */
    flowQuantity: {
        kind: "choice",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.quantityIdOf(object),
        write: (object, value) => enggFlowProfile.setQuantity(object, String(value)),
        options: enggFlowProfile.FLOW_QUANTITIES.map((entry) => ({ value: entry.id, label: entry.label })),
        label: "Flow Quantity"
    },

    /* The student's own name for a CUSTOM quantity - shown only when it is one. */
    flowCustomLabel: {
        kind: "text",
        applies: (object) =>
            enggFlowProfile.isFlowProfileType(object?.type) && enggFlowProfile.quantityIdOf(object) === "custom",
        read: (object) => String(object.engineering?.customLabel ?? ""),
        write: (object, value) => enggFlowProfile.setCustomLabel(object, value),
        label: "Custom Quantity Label"
    },

    flowStationKind: {
        kind: "choice",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.stationKindOf(object),
        write: (object, value) => {
            const id = String(value);

            if (!enggFlowProfile.STATION_KINDS.some((entry) => entry.id === id)) {
                return false;
            }

            object.engineering = { ...(object.engineering || {}), stationKind: id };

            return true;
        },
        options: enggFlowProfile.STATION_KINDS.map((entry) => ({ value: entry.id, label: entry.label })),
        label: "Station Axis"
    },

    /*
     * THE TWO UNIT SELECTORS. Each is a CHOICE list drawn from the SHARED unit
     * table for the profile's own quantity, and each CONVERTS the stored rows
     * when it changes - so a unit change preserves the physical value instead of
     * making the graph mean something else.
     */
    flowValueUnit: {
        kind: "choice",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).yUnit,
        write: (object, value) => enggFlowProfile.setValueUnit(object, String(value)),
        options: (object) =>
            enggFlowProfile.unitsOf(object || { engineering: {} }).map((unit) => ({ value: unit, label: unit || "(none)" })),
        label: "Value Unit"
    },

    flowStationUnit: {
        kind: "choice",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).xUnit,
        write: (object, value) => enggFlowProfile.setStationUnit(object, String(value)),
        options: () =>
            enggQuantities.unitsFor("length").map((unit) => ({ value: unit, label: unit })),
        label: "Station Unit"
    },

    flowXTitle: {
        kind: "text",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).xTitle,
        write: (object, value) => enggFlowProfile.setAxes(object, { xTitle: String(value ?? "") }),
        label: "Station Axis Title"
    },

    flowYTitle: {
        kind: "text",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).yTitle,
        write: (object, value) => enggFlowProfile.setAxes(object, { yTitle: String(value ?? "") }),
        label: "Value Axis Title"
    },

    flowXMin: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).xMin,
        write: (object, value) => enggFlowProfile.setAxes(object, { xMin: Number(value) }),
        step: 1,
        label: "Station Minimum"
    },

    flowXMax: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).xMax,
        write: (object, value) => enggFlowProfile.setAxes(object, { xMax: Number(value) }),
        step: 1,
        label: "Station Maximum"
    },

    flowYMin: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).yMin,
        write: (object, value) => enggFlowProfile.setAxes(object, { yMin: Number(value) }),
        step: 1,
        label: "Value Minimum"
    },

    flowYMax: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.axesOf(object).yMax,
        write: (object, value) => enggFlowProfile.setAxes(object, { yMax: Number(value) }),
        step: 1,
        label: "Value Maximum"
    },

    flowLineStyle: {
        kind: "choice",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.lineStyleOf(object),
        write: (object, value) => enggFlowProfile.setLineStyle(object, String(value)),
        options: enggFlowProfile.LINE_STYLES.map((entry) => ({ value: entry.id, label: entry.label })),
        label: "Profile Line"
    },

    flowShowPoints: {
        kind: "toggle",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.showPointsOf(object),
        write: (object, value) => {
            object.engineering = { ...(object.engineering || {}), pointsShown: Boolean(value) };

            return true;
        },
        label: "Show Data Points"
    },

    flowShowGrid: {
        kind: "toggle",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.showGridOf(object),
        write: (object, value) => {
            object.engineering = { ...(object.engineering || {}), grid: Boolean(value) };

            return true;
        },
        label: "Show Grid"
    },

    flowWidth: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.profileFrame(object)?.width || 0,
        write: (object, value) => {
            const frame = enggFlowProfile.profileFrame(object);

            return frame ? enggFlowProfile.resizeProfile(object, Number(value), frame.height) : false;
        },
        min: enggFlowProfile.MIN_PROFILE_SIDE,
        max: 2000,
        step: 1,
        unit: "mm",
        label: "Width"
    },

    flowHeight: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => enggFlowProfile.profileFrame(object)?.height || 0,
        write: (object, value) => {
            const frame = enggFlowProfile.profileFrame(object);

            return frame ? enggFlowProfile.resizeProfile(object, frame.width, Number(value)) : false;
        },
        min: enggFlowProfile.MIN_PROFILE_SIDE,
        max: 2000,
        step: 1,
        unit: "mm",
        label: "Height"
    },

    flowX: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => Number(object?.geometry?.position?.x) || 0,
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, x } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "X"
    },

    flowY: {
        kind: "number",
        applies: (object) => enggFlowProfile.isFlowProfileType(object?.type),
        read: (object) => Number(object?.geometry?.position?.y) || 0,
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y) || !object.geometry?.position) {
                return false;
            }

            object.geometry = { ...object.geometry, position: { ...object.geometry.position, y } };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "Y"
    },

    /* -------------------------------------------------- Section plane */

    sectionIdentifier: {
        kind: "text",
        applies: (object) => enggSectionPlane.isSectionPlaneType(object?.type),
        read: (object) => enggSectionPlane.sectionIdentifierOf(object),
        write: (object, value) => enggSectionPlane.setSectionIdentifier(object, value),
        label: "Section Identifier"
    },

    sectionDirection: {
        kind: "segmented",
        applies: (object) => enggSectionPlane.isSectionPlaneType(object?.type),
        read: (object) => enggSectionPlane.sectionDirectionOf(object),
        write: (object, value) => enggSectionPlane.setSectionDirection(object, value),
        label: "Viewing Direction",
        options: [
            { value: "forward", label: "Forward" },
            { value: "reverse", label: "Reverse" }
        ]
    },

    sectionShowArrows: {
        kind: "toggle",
        applies: (object) => enggSectionPlane.isSectionPlaneType(object?.type),
        read: (object) => enggSectionPlane.showSectionArrowsOf(object),
        write: (object, value) => {
            object.engineering = { ...(object.engineering || {}), showArrows: Boolean(value) };

            return true;
        },
        label: "Viewing Arrows"
    },

    /* THE MARKER'S MIDDLE - the centre of its trace. */
    sectionX: {
        kind: "number",
        applies: (object) => enggSectionPlane.isSectionPlaneType(object?.type),
        read: (object) => {
            const span = enggSectionPlane.sectionSpan(object);

            return span ? Number(((span.start.x + span.end.x) / 2).toFixed(2)) : 0;
        },
        write: (object, value) => {
            const span = enggSectionPlane.sectionSpan(object);
            const x = Number(value);

            if (!span || !Number.isFinite(x)) {
                return false;
            }

            const dx = x - (span.start.x + span.end.x) / 2;

            object.geometry = {
                start: { x: span.start.x + dx, y: span.start.y },
                end: { x: span.end.x + dx, y: span.end.y }
            };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "X"
    },

    sectionY: {
        kind: "number",
        applies: (object) => enggSectionPlane.isSectionPlaneType(object?.type),
        read: (object) => {
            const span = enggSectionPlane.sectionSpan(object);

            return span ? Number(((span.start.y + span.end.y) / 2).toFixed(2)) : 0;
        },
        write: (object, value) => {
            const span = enggSectionPlane.sectionSpan(object);
            const y = Number(value);

            if (!span || !Number.isFinite(y)) {
                return false;
            }

            const dy = y - (span.start.y + span.end.y) / 2;

            object.geometry = {
                start: { x: span.start.x, y: span.start.y + dy },
                end: { x: span.end.x, y: span.end.y + dy }
            };

            return true;
        },
        step: 1,
        unit: "mm",
        label: "Y"
    },

    sectionRotation: {
        kind: "number",
        applies: (object) => enggSectionPlane.isSectionPlaneType(object?.type),
        read: (object) => Number(enggSectionPlane.sectionRotationOf(object).toFixed(3)),
        write: (object, value) => enggSectionPlane.setSectionRotation(object, value),
        step: 1,
        unit: "°",
        label: "Rotate"
    },

    sectionLength: {
        kind: "number",
        applies: (object) => enggSectionPlane.isSectionPlaneType(object?.type),
        read: (object) => enggSectionPlane.sectionLengthOf(object),
        write: (object, value) => enggSectionPlane.setSectionLength(object, value),
        min: enggSectionPlane.MIN_SECTION_LENGTH,
        max: 2000,
        step: 1,
        unit: "mm",
        label: "Section Length"
    },

    /* ----------------------------------------------- The free flow arrow */

    freeArrowLength: {
        kind: "number",
        applies: (object) => enggFlowArrows.isFreeFlowArrowType(object?.type) && !object?.attachment,
        read: (object) => enggFlowArrows.freeArrowLength(object),
        write: (object, value) => enggFlowArrows.setFreeArrowLength(object, value),
        min: enggFlowArrows.MIN_FREE_ARROW_LENGTH,
        max: enggFlowArrows.MAX_FREE_ARROW_LENGTH,
        step: 1,
        unit: "mm",
        label: "Length"
    }
});

/* ============================================================
 * THE DYNAMICS TOOLS' OWN CONTROLS
 * ============================================================
 *
 * Every Dynamics tool gets the SAME shared controls - Fix, Transform,
 * Appearance and a Label - because those already apply to any object with a
 * style and a geometry. What is added here is what is specific to the symbol
 * itself, and each field is declared once and gated by the `dynamicsType` the
 * object carries.
 *
 * ALL OF THESE ARE DRAWING PARAMETERS. A coil count decides how many zigzags
 * are drawn, a body width decides how wide the cylinder is, a sweep decides
 * how far the arc turns. None of them computes a stiffness, a damping
 * coefficient, a tension, a velocity or an acceleration - these are engineering
 * DRAWING tools, and nothing here derives a value from the geometry.
 *
 * EACH FIELD WRITES THE SAME GEOMETRY THE RENDERER, THE HANDLES AND THE SOURCE
 * WRITER READ, so typing a coil count and dragging the amplitude grip are the
 * same kind of edit, and the picture and the code always agree.
 */

function isDynamicsKind(object, kind) {
    return object?.engineering?.dynamicsType === kind;
}

/* The label-capable Dynamics symbols, by their stored type. */
const DYNAMICS_LABELLED_TYPES = new Set([
    "dynamics-polar-vector",
    "dynamics-angular-vector",
    "dynamics-spring",
    "dynamics-damper",
    "dynamics-spring-damper",
    "dynamics-pulley"
]);

const LABEL_OFFSET_TYPES = DYNAMICS_LABELLED_TYPES;

function dynamicsLabelOffsetField(axis) {
    return {
        kind: "number",
        label: axis === "x" ? "Label Offset X" : "Label Offset Y",
        step: 0.5,
        unit: "mm",
        applies: (object) => LABEL_OFFSET_TYPES.has(object?.engineering?.dynamicsType),
        read: (object) => {
            const stored = Number(object?.geometry?.labelOffset?.[axis]);
            const fallback = axis === "x" ? 2 : 2;

            return Number.isFinite(stored) ? stored : fallback;
        },
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            object.geometry = {
                ...(object.geometry || {}),
                labelOffset: { ...(object.geometry?.labelOffset || { x: 2, y: 2 }), [axis]: number }
            };

            return true;
        }
    };
}

function isDynamicsBody(object) {
    return (
        isDynamicsKind(object, "dynamics-particle") ||
        isDynamicsKind(object, "dynamics-rigid-body")
    );
}

function isPolarVector(object) {
    return isDynamicsKind(object, "dynamics-polar-vector");
}

function isAngularVector(object) {
    return isDynamicsKind(object, "dynamics-angular-vector");
}

function isKinematicVector(object) {
    return isPolarVector(object) || isAngularVector(object);
}

function polarVectorEndpoints(object, start, end) {
    const x = end.x - start.x;
    const y = end.y - start.y;
    const magnitude = Math.hypot(x, y);
    const angle = (Math.atan2(y, x) * 180) / Math.PI;

    object.geometry = {
        ...(object.geometry || {}),
        start,
        end,
        vectorMagnitude: magnitude,
        vectorAngle: magnitude > 0 ? (angle + 360) % 360 : Number(object.geometry?.vectorAngle) || 0
    };

    return true;
}

function polarVectorDelta(object) {
    const geometry = object?.geometry || {};
    const start = geometry.start || { x: 0, y: 0 };
    const end = geometry.end || start;
    const x = Number(end.x) - Number(start.x);
    const y = Number(end.y) - Number(start.y);

    return {
        start,
        end,
        x: Number.isFinite(x) ? x : 0,
        y: Number.isFinite(y) ? y : 0,
        magnitude: Math.hypot(x, y),
        angle: (Math.atan2(y, x) * 180) / Math.PI
    };
}

function dynamicsGeometryOf(object, key, fallback) {
    const value = Number(object?.geometry?.[key]);

    return Number.isFinite(value) ? value : fallback;
}

function writeDynamicsGeometry(object, key, value) {
    object.geometry = { ...(object.geometry || {}), [key]: value };

    return true;
}

/* A numeric drawing parameter of one Dynamics symbol. */
function dynamicsNumberField(kind, key, { min, max, step = 1, integer = false, label }) {
    return {
        kind: "number",
        label,
        min,
        max,
        step,
        integer,
        applies: (object) => isDynamicsKind(object, kind),
        read: (object) => dynamicsGeometryOf(object, key, min ?? 0),
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            if (Number.isFinite(min) && number < min) {
                return false;
            }

            if (Number.isFinite(max) && number > max) {
                return false;
            }

            return writeDynamicsGeometry(object, key, integer ? Math.round(number) : number);
        }
    };
}

/* A yes/no drawing toggle on one Dynamics symbol. */
function dynamicsToggleField(kind, key, label, fallback = true) {
    return {
        kind: "toggle",
        label,
        applies: (object) => isDynamicsKind(object, kind),
        read: (object) => object?.geometry?.[key] !== false && (object?.geometry?.[key] ?? fallback) !== false,
        write: (object, value) => writeDynamicsGeometry(object, key, Boolean(value))
    };
}

/*
 * THE SPRING-DAMPER'S TWO LABELS.
 *
 * One composite carries two annotations, one on each branch, because that is
 * what the symbol IS - a spring and a damper in parallel, each with its own
 * name. They live on `object.labels`, beside the composite's own `label`,
 * and the writer places each on its own branch from the same branch spacing
 * the renderer draws with.
 */
function branchLabelField(key) {
    return {
        kind: "text",
        applies: (object) => isDynamicsKind(object, "dynamics-spring-damper"),
        read: (object) => String(object?.labels?.[key] ?? ""),
        write: (object, value) => {
            object.labels = { ...(object.labels || {}), [key]: String(value ?? "") };

            return true;
        }
    };
}

Object.assign(FIELDS, {
    /* ----------------------------------------------------------- Bodies */

    "dynamics.name": {
        kind: "text",
        label: "Name",
        applies: (object) => isDynamicsBody(object) || isKinematicVector(object),
        read: (object) =>
            String(
                object.name ||
                    (isDynamicsKind(object, "dynamics-rigid-body")
                        ? "Rigid Body"
                        : isPolarVector(object)
                          ? "Polar Vector 1"
                          : isAngularVector(object)
                            ? "Angular Vector 1"
                          : "Particle A")
            ),
        write: (object, value) => {
            object.name = String(value ?? "");

            return true;
        }
    },

    "dynamics.vectorAttachment": {
        kind: "reference",
        label: "Attached To",
        applies: isPolarVector,
        read: (object) => String(object.geometry?.attachedTo ?? "origin"),
        write: (object, value) => {
            if (typeof value !== "string" || !value) {
                return false;
            }

            return writeDynamicsGeometry(object, "attachedTo", value);
        }
    },

    "dynamics.vectorRepresentation": {
        kind: "choice",
        label: "Representation",
        applies: isPolarVector,
        read: (object) => object.geometry?.vectorRepresentation === "cartesian" ? "cartesian" : "magnitude-angle",
        write: (object, value) => {
            if (!["magnitude-angle", "cartesian"].includes(value)) {
                return false;
            }

            return writeDynamicsGeometry(object, "vectorRepresentation", value);
        },
        options: [
            { value: "magnitude-angle", label: "Magnitude & Angle" },
            { value: "cartesian", label: "Cartesian Components (i, j)" }
        ]
    },

    "dynamics.vectorMagnitude": {
        kind: "quantity",
        label: "Magnitude (V)",
        min: 0,
        step: 0.1,
        unitField: "dynamics.vectorUnit",
        unitOptions: [
            { value: "m/s", label: "m/s" },
            { value: "m/s²", label: "m/s²" },
            { value: "N", label: "N" },
            { value: "m", label: "m" },
            { value: "mm", label: "mm" },
            { value: "km/h", label: "km/h" },
            { value: "rad/s", label: "rad/s" }
        ],
        applies: isPolarVector,
        read: (object) => polarVectorDelta(object).magnitude,
        write: (object, value) => {
            const magnitude = Number(value);

            if (!Number.isFinite(magnitude) || magnitude < 0) {
                return false;
            }

            const vector = polarVectorDelta(object);
            const radians = (vector.magnitude > 0
                ? vector.angle
                : Number(object.geometry?.vectorAngle) || 0) * Math.PI / 180;

            return polarVectorEndpoints(object, vector.start, {
                x: vector.start.x + magnitude * Math.cos(radians),
                y: vector.start.y + magnitude * Math.sin(radians)
            });
        }
    },

    "dynamics.vectorUnit": {
        kind: "choice",
        label: "Magnitude unit",
        applies: isPolarVector,
        read: (object) => object.geometry?.vectorUnit || "m/s",
        write: (object, value) => {
            if (!["m/s", "m/s²", "N", "m", "mm", "km/h", "rad/s"].includes(value)) {
                return false;
            }

            return writeDynamicsGeometry(object, "vectorUnit", value);
        }
    },

    "dynamics.vectorAngle": {
        kind: "number",
        label: "Angle (θ)",
        min: 0,
        max: 360,
        step: 1,
        unit: "°",
        applies: isPolarVector,
        read: (object) => {
            const vector = polarVectorDelta(object);

            if (vector.magnitude === 0) {
                const stored = Number(object.geometry?.vectorAngle);

                return Number.isFinite(stored) ? stored : 0;
            }

            return (vector.angle + 360) % 360;
        },
        write: (object, value) => {
            const angle = Number(value);

            if (!Number.isFinite(angle) || angle < 0 || angle > 360) {
                return false;
            }

            const vector = polarVectorDelta(object);
            const magnitude = vector.magnitude;
            const radians = angle * Math.PI / 180;

            object.geometry = {
                ...(object.geometry || {}),
                vectorAngle: angle
            };

            return polarVectorEndpoints(object, vector.start, {
                x: vector.start.x + magnitude * Math.cos(radians),
                y: vector.start.y + magnitude * Math.sin(radians)
            });
        }
    },

    "dynamics.vectorComponentX": {
        kind: "number",
        label: "X Component (V_x)",
        step: 0.1,
        applies: isPolarVector,
        read: (object) => polarVectorDelta(object).x,
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x)) {
                return false;
            }

            const vector = polarVectorDelta(object);

            return polarVectorEndpoints(object, vector.start, {
                x: vector.start.x + x,
                y: vector.start.y + vector.y
            });
        }
    },

    "dynamics.vectorComponentY": {
        kind: "number",
        label: "Y Component (V_y)",
        step: 0.1,
        applies: isPolarVector,
        read: (object) => polarVectorDelta(object).y,
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y)) {
                return false;
            }

            const vector = polarVectorDelta(object);

            return polarVectorEndpoints(object, vector.start, {
                x: vector.start.x + vector.x,
                y: vector.start.y + y
            });
        }
    },

    "dynamics.vectorColor": {
        kind: "colour",
        label: "Color",
        applies: isKinematicVector,
        read: strokeOf,
        write: setStroke
    },

    "dynamics.vectorThickness": {
        kind: "number",
        label: "Thickness",
        min: 0.05,
        max: 20,
        step: 0.05,
        unit: "px",
        applies: isKinematicVector,
        read: (object) => Number(object.style?.lineWidth) || 0.75,
        write: (object, value) => {
            const thickness = Number(value);

            if (!Number.isFinite(thickness) || thickness < 0.05 || thickness > 20) {
                return false;
            }

            object.style = { ...(object.style || {}), lineWidth: thickness, lineWidthCustom: true };

            return true;
        }
    },

    "dynamics.arrowheadSize": {
        kind: "number",
        label: "Arrowhead Size",
        min: 2,
        max: 40,
        step: 1,
        unit: "px",
        applies: isKinematicVector,
        read: (object) => Number(object.style?.arrowheadSize) || 9,
        write: (object, value) => {
            const size = Number(value);

            if (!Number.isFinite(size) || size < 2 || size > 40) {
                return false;
            }

            object.style = { ...(object.style || {}), arrowheadSize: size };

            return true;
        }
    },

    "dynamics.vectorOriginX": {
        kind: "number",
        label: "Origin X",
        step: 0.1,
        unit: "mm",
        applies: isPolarVector,
        read: (object) => Number(object.geometry?.start?.x) || 0,
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x)) {
                return false;
            }

            const vector = polarVectorDelta(object);

            return polarVectorEndpoints(object, { ...vector.start, x }, {
                x: x + vector.x,
                y: vector.start.y + vector.y
            });
        }
    },

    "dynamics.vectorOriginY": {
        kind: "number",
        label: "Origin Y",
        step: 0.1,
        unit: "mm",
        applies: isPolarVector,
        read: (object) => Number(object.geometry?.start?.y) || 0,
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y)) {
                return false;
            }

            const vector = polarVectorDelta(object);

            return polarVectorEndpoints(object, { ...vector.start, y }, {
                x: vector.start.x + vector.x,
                y: y + vector.y
            });
        }
    },

    "dynamics.positionX": {
        kind: "number",
        label: "X",
        step: 0.1,
        unit: "mm",
        applies: isDynamicsBody,
        read: (object) => Number(object.geometry?.position?.x ?? 0),
        write: (object, value) => {
            const x = Number(value);

            if (!Number.isFinite(x)) {
                return false;
            }

            object.geometry = {
                ...object.geometry,
                position: { ...object.geometry?.position, x }
            };

            return true;
        }
    },

    "dynamics.positionY": {
        kind: "number",
        label: "Y",
        step: 0.1,
        unit: "mm",
        applies: isDynamicsBody,
        read: (object) => Number(object.geometry?.position?.y ?? 0),
        write: (object, value) => {
            const y = Number(value);

            if (!Number.isFinite(y)) {
                return false;
            }

            object.geometry = {
                ...object.geometry,
                position: { ...object.geometry?.position, y }
            };

            return true;
        }
    },

    "dynamics.rotation": {
        kind: "number",
        label: "Rotate",
        step: 1,
        unit: "°",
        applies: (object) => isDynamicsKind(object, "dynamics-rigid-body"),
        read: (object) => Number(object.geometry?.rotation ?? 0),
        write: (object, value) => {
            const rotation = Number(value);

            if (!Number.isFinite(rotation)) {
                return false;
            }

            object.geometry = { ...object.geometry, rotation };

            return true;
        }
    },

    "dynamics.markerStyle": {
        kind: "segmented",
        label: "Marker",
        applies: (object) => isDynamicsKind(object, "dynamics-particle"),
        read: (object) => (["open", "cross"].includes(object?.geometry?.markerStyle) ? object.geometry.markerStyle : "filled"),
        write: (object, value) => {
            if (!["filled", "open", "cross"].includes(value)) {
                return false;
            }

            return writeDynamicsGeometry(object, "markerStyle", value);
        },
        options: [
            { value: "filled", label: "Filled" },
            { value: "open", label: "Open" },
            { value: "cross", label: "Cross" }
        ]
    },

    "dynamics.markerRadius": dynamicsNumberField("dynamics-particle", "markerRadius", {
        min: 0.6,
        max: 20,
        step: 0.2,
        label: "Marker Size"
    }),

    showCenterOfMass: dynamicsFlag("showCenterOfMass", "Show Centre Marker", ["dynamics-rigid-body"]),

    "dynamics.showCenterOfMass": {
        kind: "toggle",
        label: "Show Centre Marker",
        applies: (object) => isDynamicsKind(object, "dynamics-rigid-body"),
        read: (object) => object?.geometry?.showCenterOfMass === true,
        write: (object, value) => writeDynamicsGeometry(object, "showCenterOfMass", Boolean(value))
    },

    /* ------------------------------------------------------ Kinematics */

    "dynamics.polarArrow": {
        kind: "segmented",
        label: "Arrowhead",
        applies: (object) => isDynamicsKind(object, "dynamics-polar-vector"),
        read: (object) => (object?.style?.arrowEnd === "open" ? "open" : "filled"),
        write: (object, value) => {
            if (!["filled", "open"].includes(value)) {
                return false;
            }

            object.style = { ...(object.style || {}), arrowEnd: value };

            return true;
        },
        options: [
            { value: "filled", label: "Filled" },
            { value: "open", label: "Open" }
        ]
    },

    "dynamics.showAngle": dynamicsToggleField("dynamics-polar-vector", "showAngle", "Angle Note", false),

    "dynamics.angleValue": {
        kind: "number",
        label: "Angle Note (°)",
        min: -360,
        max: 360,
        step: 1,
        applies: (object) => isDynamicsKind(object, "dynamics-polar-vector") && object?.geometry?.showAngle === true,
        read: (object) => {
            const stored = Number(object?.geometry?.angleValue);

            if (Number.isFinite(stored)) {
                return stored;
            }

            const g = object.geometry || {};

            return g.start && g.end
                ? Math.round((Math.atan2(g.end.y - g.start.y, g.end.x - g.start.x) * 180) / Math.PI)
                : 0;
        },
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            return writeDynamicsGeometry(object, "angleValue", number);
        }
    },

    "dynamics.direction": {
        kind: "segmented",
        label: "Direction",
        applies: isAngularVector,
        read: (object) => (String(object?.geometry?.direction || "ccw").toLowerCase() === "cw" ? "cw" : "ccw"),
        write: (object, value) => {
            if (!["ccw", "cw"].includes(value)) {
                return false;
            }

            return writeDynamicsGeometry(object, "direction", value);
        },
        options: [
            { value: "ccw", label: "Counter-Clockwise (CCW)" },
            { value: "cw", label: "Clockwise" }
        ]
    },

    "dynamics.angularSweep": dynamicsNumberField("dynamics-angular-vector", "sweep", {
        min: 5,
        max: 360,
        step: 5,
        label: "Sweep (°)"
    }),

    "dynamics.angularRadius": dynamicsNumberField("dynamics-angular-vector", "radius", {
        min: 1,
        max: 400,
        step: 1,
        label: "Radius"
    }),

    "dynamics.angularArrow": {
        kind: "segmented",
        label: "Arrowhead",
        applies: (object) => isDynamicsKind(object, "dynamics-angular-vector"),
        read: (object) => (String(object?.geometry?.arrowHead || "filled") === "open" ? "open" : "filled"),
        write: (object, value) => {
            if (!["filled", "open"].includes(value)) {
                return false;
            }

            return writeDynamicsGeometry(object, "arrowHead", value);
        },
        options: [
            { value: "filled", label: "Filled" },
            { value: "open", label: "Open" }
        ]
    },

    /* ------------------------------------------------ Mechanical elements */

    "dynamics.coils": dynamicsNumberField("dynamics-spring", "coils", {
        min: 1,
        max: 20,
        step: 1,
        integer: true,
        label: "Coils"
    }),

    "dynamics.springAmplitude": dynamicsNumberField("dynamics-spring", "amplitude", {
        min: 0.5,
        max: 30,
        step: 0.5,
        label: "Coil Height"
    }),

    "dynamics.springLead": dynamicsNumberField("dynamics-spring", "lead", {
        min: 0,
        max: 0.4,
        step: 0.02,
        label: "End Lead"
    }),

    "dynamics.damperWidth": dynamicsNumberField("dynamics-damper", "bodyWidth", {
        min: 1,
        max: 40,
        step: 0.5,
        label: "Body Width"
    }),

    "dynamics.damperBodyFrom": dynamicsNumberField("dynamics-damper", "bodyFrom", {
        min: 0.05,
        max: 0.9,
        step: 0.02,
        label: "Body Start"
    }),

    "dynamics.damperBodyTo": dynamicsNumberField("dynamics-damper", "bodyTo", {
        min: 0.1,
        max: 0.95,
        step: 0.02,
        label: "Body End"
    }),

    "dynamics.branchSpacing": dynamicsNumberField("dynamics-spring-damper", "branchSpacing", {
        min: 1,
        max: 40,
        step: 1,
        label: "Branch Separation"
    }),

    "dynamics.pairCoils": dynamicsNumberField("dynamics-spring-damper", "coils", {
        min: 1,
        max: 20,
        step: 1,
        integer: true,
        label: "Spring Coils"
    }),

    "dynamics.pairAmplitude": dynamicsNumberField("dynamics-spring-damper", "amplitude", {
        min: 0.5,
        max: 30,
        step: 0.5,
        label: "Spring Coil Height"
    }),

    "dynamics.pairDamperWidth": dynamicsNumberField("dynamics-spring-damper", "bodyWidth", {
        min: 1,
        max: 40,
        step: 0.5,
        label: "Damper Body Width"
    }),

    "dynamics.springLabel": Object.assign(branchLabelField("spring"), { label: "Spring Label" }),
    "dynamics.damperLabel": Object.assign(branchLabelField("damper"), { label: "Damper Label" }),

    "dynamics.wheelRadius": dynamicsNumberField("dynamics-pulley", "radius", {
        min: 2,
        max: 200,
        step: 1,
        label: "Wheel Size"
    }),

    "dynamics.ropeAngle": dynamicsNumberField("dynamics-pulley", "ropeAngle", {
        min: -180,
        max: 180,
        step: 5,
        label: "Rope Direction (°)"
    }),

    "dynamics.ropeDrop": dynamicsNumberField("dynamics-pulley", "ropeDrop", {
        min: 2,
        max: 400,
        step: 1,
        label: "Rope Length"
    }),

    "dynamics.ropeGap": dynamicsNumberField("dynamics-pulley", "ropeGap", {
        min: 2,
        max: 200,
        step: 1,
        label: "Rope Spacing"
    }),

    "dynamics.showAxle": dynamicsToggleField("dynamics-pulley", "showAxle", "Axle Marker"),

    /* -------------------------------------------------------- Reference */

    "dynamics.showOriginMarker": dynamicsToggleField("dynamics-coordinate-system", "showOriginMarker", "Origin Marker"),

    "dynamics.referenceMarker": {
        kind: "segmented",
        label: "Marker",
        applies: (object) => isDynamicsKind(object, "dynamics-reference-point"),
        read: (object) => (object?.style?.markerStyle === "dot" ? "dot" : "cross"),
        write: (object, value) => {
            if (!["dot", "cross"].includes(value)) {
                return false;
            }

            object.style = { ...(object.style || {}), markerStyle: value };

            return true;
        },
        options: [
            { value: "dot", label: "Dot" },
            { value: "cross", label: "Cross" }
        ]
    }
});

/*
 * THE FIELD THAT IS GENERATED FROM A KEY, rather than listed above.
 *
 * Every Dynamics field shares one namespace prefix, so a key that starts with
 * it resolves to the field table without a second lookup list - and a key that
 * does not is handed on to the process-path bends exactly as before.
 */
function dynamicField(key) {
    return typeof key === "string" && FIELDS[key] ? FIELDS[key] : null;
}

/* ============================================================
 * DYNAMICS: THE TOOL-SPECIFIC CONTROLS
 * ============================================================
 *
 * ONE SECTION PER TOOL, and only the controls that tool actually has. They are
 * grouped in `DYNAMICS_GROUPS` below and named by the object's own
 * `engineering.dynamicsType`, so a Spring's panel offers coils and coil height
 * and a Pulley's offers a wheel size and an axle - never a shared form with
 * fields that mean nothing to the symbol in front of the student.
 *
 * EVERY ONE OF THESE IS A VISUAL PARAMETER. A coil count is how the zigzag is
 * drawn; an amplitude is how tall it is; a sweep is how far an arc goes. None
 * of them is a stiffness, a damping coefficient, a tension, a velocity or any
 * other physical quantity - this library draws symbols and does not solve.
 *
 * The shared controls around them come from the existing groups: Fix is the
 * object lock, Transform is the editor's own shift/rotate, and Appearance is
 * the same colour/weight/style the rest of the application uses.
 */

function dynamicsKindOf(object) {
    return object?.engineering?.dynamicsType || null;
}

function geometryNumberOf(object, key, fallback) {
    const value = Number(object?.geometry?.[key]);

    return Number.isFinite(value) ? value : fallback;
}

/* A numeric field on the geometry, bounded, with the panel's own steppers. */
function dynamicsNumber(key, bounds, extra = {}) {
    const { fallback, label, appliesTo, after } = extra;

    return {
        kind: "number",
        label,
        min: bounds.min,
        max: bounds.max,
        step: bounds.step ?? 1,
        integer: bounds.integer === true,
        applies: (object) => Boolean(appliesTo.includes(dynamicsKindOf(object))),
        read: (object) => geometryNumberOf(object, key, fallback),
        write: (object, value) => {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return false;
            }

            const bounded = Math.max(bounds.min, Math.min(bounds.max, number));

            object.geometry = {
                ...(object.geometry || {}),
                [key]: bounds.integer ? Math.round(bounded) : bounded
            };

            if (typeof after === "function") {
                after(object);
            }

            return true;
        }
    };
}

/* A named on/off flag on the geometry, read the way the renderer defaults it. */
function dynamicsFlag(key, label, kinds, defaultValue = true) {
    return {
        kind: "toggle",
        label,
        applies: (object) => kinds.includes(dynamicsKindOf(object)),
        read: (object) => object?.geometry?.[key] !== false ? object?.geometry?.[key] ?? defaultValue : false,
        write: (object, value) => {
            object.geometry = { ...(object.geometry || {}), [key]: Boolean(value) };

            return true;
        }
    };
}

/* A named option on the geometry. */
function dynamicsChoice(key, label, kinds, options, fallback) {
    return {
        kind: "choice",
        label,
        applies: (object) => kinds.includes(dynamicsKindOf(object)),
        read: (object) => {
            const stored = String(object?.geometry?.[key] ?? fallback).toLowerCase();

            return options.some((option) => option.value === stored) ? stored : fallback;
        },
        write: (object, value) => {
            if (!options.some((option) => option.value === value)) {
                return false;
            }

            object.geometry = { ...(object.geometry || {}), [key]: value };

            return true;
        },
        options
    };
}

Object.assign(FIELDS, {
    /* ---- Bodies ------------------------------------------------ */

    markerRadius: dynamicsNumber("markerRadius", { min: 0.4, max: 30, step: 0.2 }, {
        appliesTo: ["dynamics-particle"],
        fallback: 1.6,
        label: "Marker Size"
    }),

    /* ---- Kinematics -------------------------------------------- */

    vectorArrowHead: dynamicsChoice(
        "arrowHead",
        "Arrowhead",
        ["dynamics-polar-vector", "dynamics-angular-vector"],
        [
            { value: "filled", label: "Filled" },
            { value: "open", label: "Open" }
        ],
        "filled"
    ),

    /*
     * AN ANGLE ANNOTATION IS TEXT THE STUDENT ASKED FOR.
     *
     * It is their own note about the drawing, never a value the tool derived
     * from the geometry and printed as an answer - which is why it is switched
     * on and typed rather than computed.
     */
    showAngle: {
        kind: "toggle",
        label: "Angle Note",
        applies: (object) => dynamicsKindOf(object) === "dynamics-polar-vector",
        read: (object) => object?.geometry?.showAngle === true,
        write: (object, value) => {
            object.geometry = { ...(object.geometry || {}), showAngle: Boolean(value) };

            return true;
        }
    },

    sweep: dynamicsNumber("sweep", { min: 5, max: 360, step: 5 }, {
        appliesTo: ["dynamics-angular-vector"],
        fallback: 270,
        label: "Sweep (°)"
    }),

    angularDirection: dynamicsChoice(
        "direction",
        "Direction",
        ["dynamics-angular-vector"],
        [
            { value: "ccw", label: "Anti-clockwise" },
            { value: "cw", label: "Clockwise" }
        ],
        "ccw"
    ),

    /* ---- Mechanical elements ----------------------------------- */

    /*
     * THE SPRING'S COILS ARE A DRAWING PARAMETER, and they are the one thing its
     * two endpoint handles cannot express - the handles move the terminals, the
     * coil count decides how many zigzags sit between them. Everything else the
     * symbol draws (its span, its lead, its height) follows from the gesture and
     * its amplitude grip.
     */
    coils: dynamicsNumber("coils", { min: 1, max: 24, step: 1, integer: true }, {
        appliesTo: ["dynamics-spring", "dynamics-spring-damper"],
        fallback: 6,
        label: "Coils"
    }),

    amplitude: dynamicsNumber("amplitude", { min: 0.5, max: 20, step: 0.5 }, {
        appliesTo: ["dynamics-spring", "dynamics-spring-damper"],
        fallback: 4,
        label: "Coil Height"
    }),

    lead: dynamicsNumber("lead", { min: 0, max: 0.4, step: 0.02 }, {
        appliesTo: ["dynamics-spring", "dynamics-spring-damper"],
        fallback: 0.18,
        label: "End Lead"
    }),

    bodyWidth: dynamicsNumber("bodyWidth", { min: 1, max: 40, step: 0.5 }, {
        appliesTo: ["dynamics-damper", "dynamics-spring-damper"],
        fallback: 6,
        label: "Housing Height"
    }),

    bodyFrom: dynamicsNumber("bodyFrom", { min: 0.05, max: 0.9, step: 0.02 }, {
        appliesTo: ["dynamics-damper", "dynamics-spring-damper"],
        fallback: 0.42,
        label: "Housing Start"
    }),

    bodyTo: dynamicsNumber("bodyTo", { min: 0.3, max: 0.98, step: 0.02 }, {
        appliesTo: ["dynamics-damper", "dynamics-spring-damper"],
        fallback: 0.82,
        label: "Housing End"
    }),

    branchSpacing: dynamicsNumber("branchSpacing", { min: 0, max: 40, step: 1 }, {
        appliesTo: ["dynamics-spring-damper"],
        fallback: 7,
        label: "Branch Separation"
    }),

    pulleyRadius: dynamicsNumber("radius", { min: 1, max: 80, step: 1 }, {
        appliesTo: ["dynamics-pulley"],
        fallback: 8,
        label: "Wheel Size"
    }),

    ropeDrop: dynamicsNumber("ropeDrop", { min: 1, max: 200, step: 1 }, {
        appliesTo: ["dynamics-pulley"],
        fallback: 24,
        label: "Rope Length"
    }),

    ropeGap: dynamicsNumber("ropeGap", { min: 2, max: 200, step: 1 }, {
        appliesTo: ["dynamics-pulley"],
        fallback: 16,
        label: "Rope Spacing"
    }),

    ropeAngle: dynamicsNumber("ropeAngle", { min: -180, max: 180, step: 5 }, {
        appliesTo: ["dynamics-pulley"],
        fallback: 0,
        label: "Rope Direction (°)"
    }),

    /*
     * THE ARC'S START ANGLE. Its sweep and its direction are declared above;
     * this is the third number the arc's own grips write, so the row and the
     * grip are the same edit.
     */
    angularStart: dynamicsNumber("startAngle", { min: -360, max: 360, step: 1 }, {
        appliesTo: ["dynamics-angular-vector"],
        fallback: 0,
        label: "Start Angle (°)"
    }),

    showAxle: dynamicsFlag("showAxle", "Axle Marker", ["dynamics-pulley"]),

    /*
     * THE TWO LABELS A SPRING-DAMPER CARRIES, one per branch.
     *
     * They live in `object.labels` rather than in `object.label` because there
     * are two of them and each names a different branch - so a student can
     * write `k` on the spring and `c` on the damper, which is the whole reason
     * the combined element exists.
     */
    springLabel: {
        kind: "text",
        label: "Spring Label",
        applies: (object) => dynamicsKindOf(object) === "dynamics-spring-damper",
        read: (object) => String(object?.labels?.spring ?? ""),
        write: (object, value) => {
            object.labels = { ...(object.labels || {}), spring: String(value ?? "") };

            return true;
        }
    },

    damperLabel: {
        kind: "text",
        label: "Damper Label",
        applies: (object) => dynamicsKindOf(object) === "dynamics-spring-damper",
        read: (object) => String(object?.labels?.damper ?? ""),
        write: (object, value) => {
            object.labels = { ...(object.labels || {}), damper: String(value ?? "") };

            return true;
        }
    },

    /* ---- Reference --------------------------------------------- */

    showOriginMarker: dynamicsFlag("showOriginMarker", "Origin Marker", ["dynamics-coordinate-system"])
});

/*
 * THE DYNAMICS SECTIONS, in reading order: what the symbol is, how it is
 * drawn, then where its labels go. A section with no applicable field for the
 * selection is not rendered, so a Spring never shows a Pulley's wheel size.
 */
export const DYNAMICS_GROUPS = [
    {
        id: "dynamics-wheels",
        heading: "Wheel",
        dynamics: true,
        fields: ["pulleyRadius", "ropeDrop", "ropeGap", "ropeAngle", "showAxle"]
    },
    {
        id: "dynamics-spring-damper",
        heading: "Spring & Damper",
        dynamics: true,
        fields: [
            "branchSpacing",
            "coils",
            "amplitude",
            "lead",
            "bodyWidth",
            "bodyTo"
        ]
    },
    {
        id: "dynamics-spring",
        heading: "Spring",
        dynamics: true,
        fields: ["coils", "amplitude", "lead"]
    },
    {
        id: "dynamics-damper",
        heading: "Damper",
        dynamics: true,
        fields: ["bodyWidth", "bodyTo"]
    },
    {
        id: "dynamics-reference",
        heading: "Reference",
        dynamics: true,
        fields: ["showOriginMarker"]
    }
];

const PROCESS_BEND_PREFIX_UNUSED = PROCESS_BEND_PREFIX;
void PROCESS_BEND_PREFIX_UNUSED;

function isProcessPath(object) {
    return object?.metadata?.thermodynamicsKind === "process-path" && Array.isArray(object.geometry?.points);
}

function processBendField(key) {
    if (typeof key !== "string" || !key.startsWith(PROCESS_BEND_PREFIX)) {
        return null;
    }

    const index = Number(key.slice(PROCESS_BEND_PREFIX.length));

    if (!Number.isInteger(index) || index < 0) {
        return null;
    }

    return {
        kind: "number",
        label: `State ${index + 1} \u2192 ${index + 2}`,
        min: -1,
        max: 1,
        step: 0.05,
        applies: (object) => isProcessPath(object) && index < object.geometry.points.length - 1,
        read: (object) => Number(object.geometry.segmentBends?.[index]) || 0,
        write: (object, value) => {
            const bend = Number(value);

            if (!Number.isFinite(bend)) {
                return false;
            }

            object.geometry.segmentBends = Array.isArray(object.geometry.segmentBends)
                ? [...object.geometry.segmentBends]
                : [];
            object.geometry.segmentBends[index] = Math.max(-1, Math.min(1, bend));

            return true;
        }
    };
}

export function definitionOf(key) {
    return FIELDS[key] || rankineDataField(key) || dynamicField(key) || processBendField(key);
}

/*
 * THE FIELD TABLE ITSELF, READ-ONLY.
 *
 * `definitionOf` answers for a key that is KNOWN; this answers for the whole
 * table, so a test, a report or a tool can enumerate every property the schema
 * declares rather than having to guess the keys. It is the live table, not a
 * copy: a definition added after this call is visible here, because every
 * declaration path (`FIELDS[key] = ...` and the `Object.assign` blocks below)
 * writes into this one object.
 */
export function fieldTable() {
    return FIELDS;
}

const RANKINE_DATA_LABELS = {
    state1: "State 1", state2: "State 2", state3: "State 3", state4: "State 4",
    state5: "State 5", state6: "State 6", reheater: "Reheater", highTurbine: "HP Turbine", lowTurbine: "LP Turbine",
    compressor: "Compressor", expansionValve: "Expansion Valve", evaporator: "Evaporator",
    heatAddition: "Heat Addition", heatRejection: "Heat Rejection",
    massFlow: "Mass Flow Rate", boiler: "Boiler", turbine: "Turbine", condenser: "Condenser", pump: "Pump"
};

function rankineDataField(key) {
    if (typeof key !== "string" || !key.startsWith("rankineData.")) return null;
    const name = key.slice("rankineData.".length);
    if (!RANKINE_DATA_LABELS[name]) return null;
    return {
        kind: "text", label: RANKINE_DATA_LABELS[name],
        placeholder: name.startsWith("state") ? "P = 100 kPa; T = 20 C" : "Value and units",
        applies: object => object.metadata?.thermodynamicsKind === "rankine-cycle" &&
            (!["state5", "state6", "reheater", "highTurbine", "lowTurbine"].includes(name) || object.geometry?.reheat === true) &&
            (name !== "compressor" || object.geometry?.refrigeration === true || object.geometry?.brayton === true) &&
            (!["expansionValve", "evaporator"].includes(name) || object.geometry?.refrigeration === true) &&
            (!["heatAddition", "heatRejection"].includes(name) || object.geometry?.brayton === true) &&
            (!["boiler", "pump"].includes(name) || (!object.geometry?.refrigeration && !object.geometry?.brayton)) &&
            (name !== "condenser" || !object.geometry?.brayton) &&
            (name !== "turbine" || !object.geometry?.refrigeration),
        read: object => object.metadata?.problemData?.[name] || "",
        write: (object, value) => {
            object.metadata = { ...object.metadata, problemData: { ...object.metadata?.problemData, [name]: String(value ?? "").trim() } };
            return true;
        }
    };
}

export function fieldDefinition(key) {
    return definitionOf(key) || null;
}

export function fieldLabel(field, key) {
    return field.label || {
        markerStyle: "Style",
        markerSize: "Size",
        lineType: "Line Style",
        arrowStart: "Begin Arrow",
        arrowEnd: "End Arrow",
        arrowhead: "Arrowhead",
        sides: "Number of Sides",
        fillMode: "Fill",
        fill: "Fill Colour",
        stroke: "Outline Colour",
        lineWidth: "Thickness",
        customWidth: "Width",
        fixed: "Fix",
        name: "Name",
        showXAxis: "Show X-axis",
        showYAxis: "Show Y-axis",
        showLabels: "Show Labels",
        xLabel: "X-axis Label",
        yLabel: "Y-axis Label",
        originLabel: "Origin Label",
        label: "Label",
        text: "Text",

        /* The Dynamics fields carry their own labels; these are the fallbacks. */
        "dynamics.coils": "Coils",
        "dynamics.amplitude": "Coil Height",
        "dynamics.bodyWidth": "Body Width",
        "dynamics.branchSpacing": "Branch Separation",
        "dynamics.springLabel": "Spring Label",
        "dynamics.damperLabel": "Damper Label"
    }[key] || key;
}

/*
 * THE LABEL GROUP'S HEADING IS THE FEATURE'S, NOT A PROPERTY'S. A Coordinate
 * System's axis text belongs together under "Labels". A Line's own label and an
 * Annotation's own text belong at the top of the panel, under the feature's
 * title - so their group is marked `plainHeading` and the pane renders it
 * without a heading at all, rather than repeating the title.
 */
/*
 * ============================================================
 * THE THREE SECTIONS, IN ONE ORDER, FOR EVERY TOOL
 * ============================================================
 *
 * Object, then Appearance, then Transform - always. A group that is none of
 * those three is the TOOL'S OWN, and it belongs inside Transform: a Dynamics
 * symbol's coil count, a pulley's rope, an arc's sweep are geometric properties
 * of the object, exactly like its X and Y. Folding them in here means no tool
 * can grow a Geometry, Appearance 2 or "Vector" section of its own, and the
 * order a student reads is the same for every object on the sheet.
 *
 * The FOLDED groups keep their heading - folded into Transform, they get it
 * merged under the Transform heading, because the section a property sits in
 * is the default position / appearance / geometry of the object.
 *
 * A FLOW ARROW HAS NO SECTION OF ITS OWN.
 *
 * Its Object rows belong in the shared Object card, exactly like an Arc's, and
 * the panel draws them there: a tool that answered with a card of its own
 * produced an Object card and then no Appearance, and an object with a
 * card-shaped exception is precisely what the universal structure forbids.
 *
 * A CONTROL SYMBOL IS THE EXCEPTION. A Plant, a Block, a Gain and a Sum are
 * not shapes with a position and an appearance: their own section (Input
 * nodes, Output nodes, the Gain's value, the Sum's signs) is the whole point
 * of the object, and folding it into Transform would bury it under a heading
 * that says nothing about it. Those groups are named here so they survive as
 * sections of their own, in the order they are listed.
 */
const SECTION_ORDER = ["object", "appearance", "transform"];

/* A control symbol's own section, kept as a section rather than folded away. */
const CONTROL_SYMBOL_SECTIONS = ["plant", "gain", "sum"];

/*
 * A SCHEMATIC TOOL'S OWN NAMED SECTIONS, KEPT AS SECTIONS.
 *
 * A pressure profile's Axes are not an appearance and not a transform - they
 * are the graph's own data settings, and the test states the reading order as
 * Object, Axes, Appearance, Transform. Any schematic group id not named here
 * or in SECTION_ORDER is folded into Appearance, which is right for a marker
 * style or a polygon's sides and wrong for this.
 *
 * `label` IS NAMED HERE TOO. A Heat Transfer object's Label section is a
 * SECTION IN ITS OWN RIGHT - Object, Appearance, Label, Transform - not more
 * Appearance rows. Without this it was folded silently into Appearance and the
 * section never appeared at all.
 */
const SCHEMATIC_NAMED_SECTIONS = ["profile-axes", "label"];

export function __debugOrderSections(groups) {
    return orderSections(groups);
}

export function __debugMergeSections(groups) {
    const byId = new Map();

    for (const group of groups) {
        if (SECTION_ORDER.includes(group.id)) {
            byId.set(group.id, { id: group.id, fields: [...group.fields] });
        }
    }

    return [...byId.values()];
}

function orderSections(groups) {
    const byId = new Map();

    if (globalThis.__DBG) console.log("DBG in", groups.map((g) => [g.id, (g.fields || []).map((f) => (typeof f === "string" ? f : f.key)).join(",")]));

    if (globalThis.__DBG) console.log("DBG in", JSON.stringify(groups.map((g) => [g.id, Array.isArray(g.fields) ? g.fields.length : "none"])));

    /*
     * WHICH IDS THE TABLE REALLY STOOD FOR, and the tool groups that merely
     * used one of those names - a Line's arrow controls were declared under
     * `object`, and they belong in Appearance as ROWS, not in the Object card.
     */
    const toolGroups = [];

    /*
     * A SECTION'S IDENTITY IS ITS ID, AND THE FIRST DECLARATION OWNS IT.
     *
     * `GROUPS` declares `object` and `appearance` more than once - the shared
     * section, and a narrower copy beside a tool that needed a different field
     * list. Merging every copy UNIONED their rows, so a plain Line ended up with
     * Name and Fix twice (once in Object, once in the appearance copy) and a
     * tool's own section (a Line's arrow controls) was pushed into Appearance
     * ahead of the pen rows. What a student saw was an Appearance section that
     * contained the object's name, and a Line with no arrowhead row at all.
     *
     * The first declaration is the canonical one: it is the shared Object /
     * Appearance every object starts from. A later copy is a NARROWER variant
     * for one tool, so its rows are offered ONCE, at the canonical place, and
     * nothing it names is added a second time.
     *
     * IT IS FILTERED AGAINST THE CANONICAL LIST, NOT APPENDED TO IT.
     *
     * A later copy of `appearance` can only be narrower than the shared one, and
     * a later copy of `object` can only restate Name / Label / Fix / Visibility.
     * Appending what it names "that the canonical list does not already offer"
     * is what produced the defect this rule now prevents: a variant declared
     * for one tool carried `name`, `fixed` and `visibility`, the canonical
     * `appearance` did not, and EVERY object in the application ended up with
     * Object rows inside its Appearance card - a second Name, a second Fix and
     * a Visible checkbox whose own definition says it must never be in the
     * panel. Visibility is the eye in the header; it is refused here for every
     * tool, whatever a table says.
     */
    const CANONICAL_ONLY = new Set(["appearance", "object"]);

    /*
     * A LATER COPY OF THE SHARED SECTION MAY NOT REVIEW ITS FILL LIST.
     *
     * `SHARED_APPEARANCE_FIELDS` is the canonical Appearance row list, so a
     * variant that names only `stroke`, `lineWidth` and `customWidth` means
     * "the stroke rows, and the fill rows where the object can be filled" -
     * not "no fill for anyone". Without this, the LAST narrower copy decided
     * the fill for every tool.
     *
     * `variant` TELLS THE TWO KINDS OF MERGE APART. A DECLARED section table's
     * later copy is a variant and is held to the canonical list; a FOLDED tool
     * group (a note's own text, a coordinate system's axes) is the tool's own
     * content and is added in full, because there is no canonical list of it.
     */
    const merge = (id, group, variant = false) => {
        const existing = byId.get(id);

        if (!existing) {
            byId.set(id, { ...group, id, fields: [...group.fields] });

            return;
        }

        /*
         * ONE ROW PER PROPERTY. Two groups in the list can name the same field
         * (a Dynamics symbol's own Object section and the shared one both hold
         * Name and Fix); the field is offered ONCE, at the first place it
         * appeared.
         */
        const seen = new Set(
            existing.fields.map((field) => (typeof field === "string" ? field : field.key))
        );
        const canonical = variant && CANONICAL_ONLY.has(id);

        group.fields.forEach((field) => {
            const key = typeof field === "string" ? field : field.key;

            if (!key || seen.has(key)) {
                return;
            }

            if (!canonical) {
                existing.fields.push(field);
                seen.add(key);
                return;
            }

            /*
             * A CANONICAL SECTION'S FORMAT: a variant's order is not adopted,
             * but a row the canonical list keeps behind a capability flag - the
             * fill rows, which apply only where the object is fillable - is
             * re-admitted beside the canonical stroke rows.
             */
            if (SHARED_APPEARANCE_FIELDS.includes(key)) {
                const at = existing.fields.findIndex((entry) =>
                    (typeof entry === "string" ? entry : entry.key) === "customWidth"
                );

                existing.fields.splice(at >= 0 ? at + 1 : existing.fields.length, 0, field);
                seen.add(key);
            }
        });
    };

    groups.forEach((group) => {
        /*
         * VISIBILITY IS NOT A FEATURES ROW. The eye in the header is the one
         * control over it, and a table that names the key is read as it stands:
         * the key is dropped here, so no tool can put it back under another
         * heading either.
         */
        const id = group.transform === true ? "transform" : group.id;
        const fields = group.fields.filter((key) => key !== "visibility" && key !== "visible");

        /*
         * ONE SHARED CARD, WHATEVER THE TABLE SAYS.
         *
         * A later copy of `object` / `appearance` / `transform` is a VARIANT and
         * is merged into the canonical card; it is never a section of its own
         * and never a tool group. A group whose id is not one of the shared
         * three is the tool's own and is folded into Appearance below, as a set
         * of ROWS - not as a section, and not into the Object card, which is the
         * defect that put a second Name and a Visible checkbox inside every
         * Appearance card.
         */
        if (SECTION_ORDER.includes(id)) {
            merge(id, { ...group, fields }, true);

            return;
        }

        toolGroups.push({ ...group, fields });
    });

    /*
     * A SECOND PASS FOLDS THE TOOL-SPECIFIC GROUPS INTO THE SECTION THEY
     * BELONG TO. The pass works on `toolGroups` - the groups that are NOT one
     * of the shared three - so a tool group that happens to be keyed `object`
     * (a Line's arrow controls were) is folded as ROWS and can never turn the
     * Object or Appearance card into itself:
     *
     *   a group carrying a `transform` flag joins Transform (a body's corner
     *   radius, a spring's coil count);
     *   every other tool group is about HOW the object is drawn, so it joins
     *   Appearance.
     */
    toolGroups.forEach((group) => {
        /*
         * A NAMED SECTION STAYS A SECTION. A control symbol's own controls and
         * a profile's Axes are the whole point of those objects, not more
         * Appearance rows, so they are kept by their own id and ordered below.
         */
        if (CONTROL_SYMBOL_SECTIONS.includes(group.id) || SCHEMATIC_NAMED_SECTIONS.includes(group.id)) {
            if (!byId.has(group.id)) {
                byId.set(group.id, { ...group, fields: [] });
            }

            merge(group.id, group);

            return;
        }

        const target = group.transform === true ? "transform" : "appearance";

        if (!byId.has(target)) {
            byId.set(target, { id: target, heading: "Appearance", fields: [] });
        }

        /*
         * A TOOL GROUP MAY NOT CARRY THE OBJECT CARD'S ROWS.
         *
         * Several tool tables restate `name` and `fixed` in a section of their
         * own (a dimension's `dimension-object`, a load's Object list). Those
         * rows apply to EVERY object, so folding such a group would put a second
         * Name and a second Fix inside Appearance for every tool on the sheet -
         * the defect this card layout exists to prevent. The Object card owns
         * those keys, and they are dropped here whatever table named them.
         */
        const sharedObjectKeys = new Set(CANONICAL_OBJECT_FIELDS);

        merge(target, {
            ...group,
            fields: group.fields.filter((field) => {
                const key = typeof field === "string" ? field : field.key;

                return !sharedObjectKeys.has(key);
            })
        });
    });

    /*
     * EVERY TOOL HAS ONE. X Shift and Y Shift are drawn by the editor rather
     * than declared as schema fields, so a Transform group with no fields is
     * still a real section - and it is the same section a body's Rotate or a
     * symbol's coil count is folded into.
     *
     * EXCEPT THE FLOW ARROW. Its position is a FRACTION along its host pipe,
     * not a free point on the sheet, and its direction is the pipe's own - so
     * a free position or rotation control would describe an arrow that cannot
     * exist. `groupsFor` renames its own rows into the shared Object card and
     * then omits the shared Transform, so the arrow has no Transform at all
     * and no heading is left standing with nothing under it.
     *
     * THE SHARED TRANSFORM IS ALWAYS OFFERED otherwise. It is the section the
     * pane fills with X Shift, Y Shift and Rotate - rows the schema does not
     * declare - and an object whose geometry can move but whose only table
     * entries are its own (a conduit's position along its host, a symbol's
     * size) must still be able to be nudged from the panel.
     */
    if (!byId.has("transform")) {
        byId.set("transform", { id: "transform", heading: "Transform", fields: [], transform: true });
    }

    /*
     * THE OBJECT'S OWN SECTIONS COME FIRST, then the shared ones - but a
     * schematic tool's named sections (the profile's Axes) sit AFTER Object:
     * what the thing is, then its data, then how it is drawn and where it
     * sits, which is the order the test states.
     */
    const own = [...CONTROL_SYMBOL_SECTIONS]
        .map((id) => byId.get(id))
        .filter(Boolean);

    const shared = SECTION_ORDER.flatMap((id) => {
        const group = byId.get(id);

        /*
         * A NAMED SECTION NESTED INTO THE SHARED ORDER. Only Object names one
         * today - the profile's Axes follows it - but the mechanism is
         * general: an id here that is also a named section yields its group
         * in its named position.
         */
        if (id === "object") {
            /*
             * NAME, LABEL, FIX - IN THAT ORDER, EVERY TOOL.
             *
             * The Object group is re-ordered HERE rather than as it was
             * declared, so the order is decided in ONE place for every tool. A
             * group that listed `visibility` between Label and Fix produced
             * Name, Label, Visibility, Fix, which breaks the order the
             * specification requires. The three it names are put in sequence and
             * every other row follows them, keeping its own relative order.
             */
            const priority = ["name", "noteName", "label", "fixed"];

            const rank = (key) => {
                const at = priority.indexOf(key);

                return at < 0 ? priority.length : at;
            };

            const ordered = group
                ? group.fields
                      .map((field, index) => ({ field, index }))
                      .sort(
                          (a, b) =>
                              rank(a.field.key) - rank(b.field.key) || a.index - b.index
                      )
                      .map((entry) => entry.field)
                : [];

            return [
                group ? { ...group, fields: ordered } : group,
                /* The profile's Axes follows Object: what it is, then its data. */
                ...SCHEMATIC_NAMED_SECTIONS
                    .filter((named) => named !== "label")
                    .map((named) => byId.get(named))
                    .filter(Boolean)
            ].filter(Boolean);
        }

        /*
         * THE LABEL SECTION FOLLOWS APPEARANCE.
         *
         * Object, Appearance, Label, Transform - the standard order the
         * requirement states. How the object is DRAWN comes before what is
         * WRITTEN on it, and both come before where it sits.
         */
        if (id === "appearance") {
            return [group, byId.get("label")].filter(Boolean);
        }

        return group ? [group] : [];
    }).filter(Boolean);

    return [...own, ...shared];
}

/*
 * ============================================================
 * THE MATH / ANALYSIS SECTIONS
 * ============================================================
 *
 * Object and Appearance are the shared foundation, exactly as they are for
 * every other tool. A tool's OWN settings are a separate, collapsible dropdown
 * at the SAME level - Graph Settings, Point Settings, Curve Settings - rather
 * than being folded into Object or Appearance, so the panel reads as one list
 * of sections and the tool's own controls are one press away.
 *
 * TRANSFORM IS DELIBERATELY ABSENT FROM EVERY MATH TOOL.
 *
 * A Math object's position, size, endpoints, control points and rotation are
 * all manipulated DIRECTLY on the drawing - by dragging the object, by its
 * corner and edge handles, by its endpoint and control-point handles, by its
 * rotation handle. A Features row for any of them would be a second control
 * over the same fact, and the two would have to be kept in step for no gain.
 * The shared Transform section is therefore not offered at all: an empty
 * heading, or one holding only rows that duplicate the canvas, is worse than
 * no heading.
 *
 * WHAT IS NOT HERE, AND WHY.
 *
 *   Parent Graph / Parent Curve   These are RELATIONSHIPS, established by
 *                                 where the object was placed, not settings a
 *                                 student edits. Exposing a reference id as a
 *                                 text field would let them point an object at
 *                                 a graph it was never drawn on.
 *   Width / Height / Length       Resizing handles.
 *   X Shift / Y Shift             Dragging the object.
 *   Rotate                        The rotation handle.
 *   Label position                The label handle.
 *   Domain ends                   The domain handles on a plotted curve.
 */
const MATH_GROUPS = Object.freeze({
    point: [
        { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
        {
            id: "appearance",
            heading: "Appearance",
            fields: ["stroke", "lineWidth", "customWidth"]
        },
        {
            id: "math-point-settings",
            heading: "Point Settings",
            collapsible: true,
            fields: [
                "mathLabelMode",
                "mathLabelText",
                "mathShowCoordinates",
                "mathShowXProjection",
                "mathShowYProjection",
                "mathSnapMode"
            ]
        }
    ],

    vector: [
        { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
        {
            id: "appearance",
            heading: "Appearance",
            fields: ["lineType", "stroke", "lineWidth", "customWidth"]
        },
        {
            id: "math-vector-settings",
            heading: "Vector Settings",
            collapsible: true,
            fields: [
                "mathShowComponents",
                "mathShowProjectionGuides",
                "mathShowComponentLabels",
                "mathShowMagnitude",
                "mathShowDirection"
            ]
        }
    ],

    /*
     * THE PLOT: THE BOX, THE COORDINATE SETTINGS AND THE FUNCTIONS INSIDE IT.
     *
     * One dropdown holds everything that is about the PLOT rather than about
     * its appearance: the four limits, the tick spacing, the equal-unit switch,
     * the axis and grid switches, the labels - and the list of functions drawn
     * on it. The functions are a LIST, so they are rendered by the panel itself
     * (see `plotFunctionsMarkup`), exactly as a pressure profile's data table
     * is; everything else is an ordinary row.
     */
    plot: [
        { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
        {
            id: "appearance",
            heading: "Appearance",
            fields: ["lineType", "stroke", "lineWidth", "customWidth", "fillMode", "fill"]
        },
        {
            id: "math-plot-settings",
            heading: "Graph Settings",
            collapsible: true,
            fields: [
                "mathGraphXMin",
                "mathGraphXMax",
                "mathGraphYMin",
                "mathGraphYMax",
                "mathGraphXTick",
                "mathGraphYTick",
                "mathGraphEqualUnits",
                "mathGraphShowXAxis",
                "mathGraphShowYAxis",
                "mathGraphShowGrid",
                "mathGraphShowMinorGrid",
                "mathGraphShowTickLabels",
                "mathGraphXLabel",
                "mathGraphYLabel"
            ]
        }
    ],

    equation: [
        { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
        {
            id: "appearance",
            heading: "Appearance",
            fields: ["stroke", "lineWidth", "customWidth", "fillMode", "fill"]
        },
        {
            id: "math-equation-settings",
            heading: "Equation Settings",
            collapsible: true,
            fields: [
                "mathEquationContent",
                "mathEquationFontSize",
                "mathEquationAlign",
                "mathEquationVerticalAlign",
                "mathEquationDisplayMode"
            ]
        }
    ],

    tangent: [
        { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
        {
            id: "appearance",
            heading: "Appearance",
            fields: ["lineType", "stroke", "lineWidth", "customWidth"]
        },
        {
            id: "math-construction-settings",
            heading: "Construction Settings",
            collapsible: true,
            fields: ["mathConstructionType"]
        }
    ],

    slopeTriangle: [
        { id: "object", heading: "Object", fields: ["name", "label",  "fixed"] },
        {
            id: "appearance",
            heading: "Appearance",
            fields: ["lineType", "stroke", "lineWidth", "customWidth", "fillMode", "fill"]
        },
        {
            id: "math-triangle-settings",
            heading: "Triangle Settings",
            collapsible: true,
            fields: [
                "mathSlopeShowRise",
                "mathSlopeShowRun",
                "mathSlopeShowValue",
                "mathSlopeRightAngle"
            ]
        }
    ]
});

/* Which set of sections a Math object uses, from its own type. */
/*
 * WHICH OF THE STATICS SECTIONS AN OBJECT USES, or null if it is not Statics.
 *
 * A Reference Point, Line or Arc is a PLAIN geometry type, so it is identified by
 * the Statics role recorded when it was created - not by its type alone, which
 * would claim every Line on the sheet.
 */
export function isStaticsReference(object) {
    if (object?.engineering?.dynamicsType) {
        return false;
    }

    return (
        STATICS_REFERENCE_GEOMETRY.includes(object?.type) &&
        String(object?.engineering?.staticsType || "").startsWith("reference-")
    );
}

export function staticsSectionsFor(object) {
    const type = object?.type;

    /*
     * A TYPE IS NOT ENOUGH TO MAKE AN OBJECT A STATICS OBJECT.
     *
     * A Dynamics vector reuses the same geometry type as a Statics one, and
     * several tools share a plain `point` or `line`. So an object made by
     * ANOTHER discipline is never claimed here, whatever its geometry is - it
     * keeps its own panel, which is what its own tool defines.
     */
    const discipline = String(object?.engineering?.discipline || "");

    if (discipline && discipline !== "statics") {
        return null;
    }

    if (object?.engineering?.dynamicsType) {
        return null;
    }

    if (STATICS_BODY_TYPES.includes(type)) {
        /*
         * A BEAM'S THICKNESS IS A TRANSFORM ROW, because it is a dimension of
         * the body rather than a fact about its appearance.
         *
         * It is the SAME `geometry.depth` the canvas draws the bar with,
         * the source writer states and the support placement measures its
         * half-depth from - so editing it here moves the drawn outline, the
         * TikZ and every support propped under it, and it cannot disagree with
         * any of them. A Cable, Shaft, Truss or Rigid Body has no depth row: the
         * first two take a diameter or radius through their own tools, and the
         * other two are not drawn as a bar with a settable thickness.
         */
        if (type === "beam") {
            return STATICS_SECTIONS.bodies.map((section) =>
                section.id === "transform"
                    ? { ...section, fields: ["beamThickness"] }
                    : section
            );
        }

        return STATICS_SECTIONS.bodies;
    }

    if (STATICS_LOAD_TYPES.includes(type)) {
        /*
         * A MOMENT GETS THE SAME THREE SECTIONS, WITH ITS OWN TWO TRANSFORM
         * ROWS AND NO LABEL ROW - see `MOMENT_OBJECT_FIELDS` and
         * `MOMENT_TRANSFORM_FIELDS`. It is still a load, so Appearance and the
         * shared X/Y/Rotate rows are exactly the loads' own.
         */
        if (type === "moment") {
            return [
                {
                    id: "object",
                    heading: "Object",
                    fields: [...MOMENT_OBJECT_FIELDS]
                },
                { id: "appearance", heading: "Appearance", fields: [...SHARED_APPEARANCE_FIELDS] },
                {
                    id: "transform",
                    heading: "Transform",
                    fields: [...MOMENT_TRANSFORM_FIELDS],
                    transform: true
                }
            ];
        }

        return STATICS_SECTIONS.loads;
    }

    if (STATICS_SUPPORT_TYPES.includes(type)) {
        return STATICS_SECTIONS.supports;
    }

    if (STATICS_CONNECTION_TYPES.includes(type)) {
        return STATICS_SECTIONS.connections;
    }

    if (STATICS_ANALYSIS_TYPES.includes(type)) {
        return STATICS_SECTIONS.analysis;
    }

    if (type === COORDINATE_SYSTEM) {
        return STATICS_SECTIONS.coordinateSystem;
    }

    if (isStaticsReference(object)) {
        return STATICS_SECTIONS.references;
    }

    return null;
}

export function mathGroupsFor(object) {
    switch (object?.type) {
        case MATH_TYPES.point:
            return MATH_GROUPS.point;
        case MATH_TYPES.vector:
            return MATH_GROUPS.vector;
        case MATH_TYPES.plot:
            return MATH_GROUPS.plot;
        case MATH_TYPES.equation:
            return MATH_GROUPS.equation;
        case MATH_TYPES.tangent:
            return MATH_GROUPS.tangent;
        case MATH_TYPES.slopeTriangle:
            return MATH_GROUPS.slopeTriangle;
        default:
            return null;
    }
}

export function groupsFor(object) {
    if (!object) {
        return [];
    }

    if (isSignalLine(object)) {
        return [];
    }

    /*
     * ============================================================
     * THE UNIVERSAL SKELETON
     * ============================================================
     *
     * Every object's card list starts from the SAME three sections: Object with
     * Name, Label and Fix; Appearance with the shared pen; Transform, which the
     * pane fills with the shared shift and rotate rows. A tool's table adds its
     * own rows and its own tool section - it does not restate the skeleton, and
     * it cannot remove a row from it.
     *
     * THE ADAPTATION IS PER ROW, NOT PER CARD. A row is dropped when its own
     * `applies` predicate says it does not suit the object (a circle has no
     * arrowhead; a note has no fill; a smooth support has no size), so what
     * the student sees is the skeleton with the genuinely unsupported rows
     * removed - not a different skeleton. That is why a point, a force and a
     * note all read the same way in the same order.
     *
     * It is applied to EVERY table built below, whichever tool family produced
     * it, so the classes of table (Statics, Fluids, Heat, Math, Dynamics, the
     * generic drawing kinds) cannot drift apart one at a time. A family that
     * wants a different ORDER supplies its own section list and the skeleton
     * is merged around it.
     */
    /*
     * ============================================================
     * THE UNIVERSAL SKELETON
     * ============================================================
     *
     * Every object's card list starts from the SAME three sections: Object with
     * Name, Label and Fix; Appearance with the shared pen; Transform, which the
     * pane fills with the shared shift and rotate rows. A tool's table adds its
     * own rows and its own tool section - it does not restate the skeleton, and
     * it cannot remove a row from it.
     *
     * THE ADAPTATION IS PER ROW, NOT PER CARD. A row is dropped when its own
     * `applies` predicate says it does not suit the object (a circle has no
     * arrowhead; a note has no fill; a smooth support has no size), so what
     * the student sees is the skeleton with the genuinely unsupported rows
     * removed - not a different skeleton. That is why a point, a force and a
     * note all read the same way in the same order.
     *
     * It is applied to EVERY table built below, whichever tool family produced
     * it, so the classes of table (Statics, Fluids, Heat, Math, Dynamics, the
     * generic drawing kinds) cannot drift apart one at a time.
     *
     * A FIELD IS RESOLVED FROM THE LIVE TABLE, at call time. A few shared rows
     * are aliases (`name: nameField`, `label: labelField`) declared after the
     * tables above, so a group built with raw keys would name fields that did
     * not exist yet - and the Object card would come out empty. `definitionOf`
     * is the one authority, and it is correct by the time a selection is drawn.
     */
    /*
     * A SECTION'S ROWS ARRIVE AS EITHER KEYS OR `{ key, definition }` ENTRIES.
     * The skeleton declares KEYS (`CANONICAL_OBJECT_FIELDS`), while a family
     * table has usually resolved its own rows to ENTRIES already. `rowsOf`
     * accepts both, so neither kind of caller has to know which it is holding -
     * and the resolution always happens against the LIVE field table, so an
     * alias declared later in the module still answers correctly.
     */
    const rowsOf = (fields) =>
        fields
            .map((field) =>
                typeof field === "string"
                    ? { key: field, definition: definitionOf(field) }
                    : field
            )
            .filter((entry) => entry.definition && entry.definition.applies(object));

    /*
     * A TOOL'S OWN ROWS, RESOLVED ONCE. Every family hands `universal` sections
     * whose `fields` are already `{ key, definition }` entries, so a section that
     * has been filtered by its own `applies` predicates is not filtered a second
     * time against a key string.
     */
    const keysOf = (section) => section.fields.map((field) => (typeof field === "string" ? field : field.key));

    /*
     * THE SHARED CARDS ARE BUILT FROM THE CANONICAL LISTS, NOT FROM AN
     * ALREADY-FILTERED RESULT.
     *
     * A Point has no stroke, so every shared pen row is inapplicable to it and
     * an "is this card empty" filter applied FIRST would delete the Appearance
     * card before the point's own Marker rows were added to it. The card's ROW
     * LIST is therefore the raw canonical list, and the applicability filter is
     * applied once, at the end, to the merged rows.
     */
    const universal = (sections, { withTransform = true } = {}) => {
        /*
         * TOOL ROWS JOIN THE SHARED CARD OF THE SAME KIND, AND A TOOL'S OWN
         * SECTION STAYS A SECTION.
         *
         * A section whose id is one of the shared three contributes its rows to
         * that card (a Line's arrow controls are Appearance rows). A section
         * with its own id - Graph Settings, a Heat label, an annotation's Text -
         * is the tool's own and keeps its heading, so it is drawn as its own
         * card at the position the family asked for.
         */
        const additionsFor = (id) =>
            sections
                .filter((section) => section.id === id || (id === "transform" && section.transform === true))
                .flatMap(keysOf)
                .filter((key) => !(id === "object" ? CANONICAL_OBJECT_FIELDS : SHARED_APPEARANCE_FIELDS).includes(key));

        /*
         * THE ROW LIST A FAMILY DECLARED FOR ITS SHARED CARD, OR EMPTY.
         *
         * A card is the shared one when the family table named its id; when it
         * did, that list is the card's ROW SOURCE and the canonical list is not
         * imposed on it. A family that named a row which is a shared one is a
         * SOUND declaration - it states the order and the subset - so it is
         * obeyed rather than overridden.
         *
         * THIS IS WHAT KEEPS A PARTICLE A PARTICLE. A Dynamics particle is a
         * filled disc: its Appearance is the FILL and nothing else, and its
         * Object section carries no Label row. Forcing the canonical pen onto it
         * gave a particle a Line Style, a Thickness and a Fill Colour it does not
         * have - the panel promising controls that write into a style the symbol
         * never paints with.
         */
        const declaredList = (id) =>
            sections
                .filter((section) => section.id === id && section.transform !== true)
                .map(keysOf)
                .filter((keys) => keys.length > 0);

        const declaredObject = declaredList("object")[0] || null;
        const declaredAppearance = declaredList("appearance")[0] || null;

        /*
         * A TOOL GROUP IS A SET OF ROWS. Only a COLLAPSIBLE tool section or a
         * NAMED one (a Heat label, an annotation's Text, a profile's Axes) is a
         * card in its own right; everything else - a marker's style, a
         * polygon's sides, a Line's arrows - is about how the object is drawn
         * and joins Appearance.
         */
        const ownCard = (section) =>
            section.collapsible === true ||
            SCHEMATIC_NAMED_SECTIONS.includes(section.id) ||
            section.id === "annotation-text" ||
            /*
             * A CONTROL SYMBOL'S OWN CARD. A Plant, a Block, a Gain and a Sum
             * are not shapes with an appearance: their inputs, outputs, value
             * and signs are the whole of what they are, so that section is a
             * card of its own rather than rows folded into Appearance - which
             * is what made a Gain's card vanish when the skeleton stopped
             * folding it.
             */
            CONTROL_SYMBOL_SECTIONS.includes(section.id);

        const foldedAppearance = sections
            .filter((section) => !SECTION_ORDER.includes(section.id) && section.transform !== true && !ownCard(section))
            .filter((section) => section.id !== "object")
            .flatMap(keysOf)
            .filter((key) => {
                /*
                 * Object-card rows never travel into Appearance. Everything else
                 * a tool group names is a row of its own; `dedupe` removes a copy
                 * of a pen row the canonical list already has.
                 */
                return !CANONICAL_OBJECT_FIELDS.includes(key);
            });

        /*
         * ONE ROW PER PROPERTY, in the order it was first named. `dedupe` is
         * what keeps a tool group that restates a shared row (a Line's own
         * `lineType`) from drawing the row a second time.
         */
        const dedupe = (keys) => keys.filter((key, index) => keys.indexOf(key) === index);

        /*
         * THE ROWS A FAMILY DECLARED FOR ITS OBJECT CARD, TOOL ROWS INCLUDED.
         *
         * A Flow Arrow declares its own Object list (`attachedPipe`, `fixed`, ...)
         * and those rows ARE Object rows: a host it lives on and the lock it obeys.
         * They were being folded into Appearance because the Object card drew its
         * rows only from the SHARED id - which made `fixed` disappear from the
         * arrow's panel even though the arrow's own Object list named it.
         */
        const everyObjectKey = dedupe([
            ...(declaredObject || []),
            ...sections
                .filter((section) => section.id === "object" && section.transform !== true)
                .flatMap(keysOf)
        ]);

        const cardFor = (id) => {
            if (id === "object") {
                /*
                 * OBJECT: NAME, LABEL, FIX, THEN THE TOOL'S OWN ROWS - the order
                 * the specification states, for every tool. An annotation's Name
                 * is `noteName` (its shared `name` row is skipped), so it takes
                 * the Name position rather than trailing the Fix.
                 */
                const own = dedupe(additionsFor("object"));

                /*
                 * A DECLARED OBJECT LIST IS THE CARD, in the family's order.
                 * The shared rows an Object card may hold - Name, Label, Fix - are
                 * kept wherever the family put them, and any row that is not one
                 * of them is still refused here, so a wrong alias cannot smuggle
                 * an Appearance row into Object.
                 */
                const keys = declaredObject
                    ? dedupe(everyObjectKey.filter((key) => !SHARED_APPEARANCE_FIELDS.includes(key)))
                    : [
                          ...(own.includes("noteName") ? ["noteName"] : ["name"]),
                          "label",
                          "fixed",
                          ...own.filter((key) => !["name", "noteName", "label", "fixed"].includes(key))
                      ];
                const fields = rowsOf(dedupe(keys));

                return { id: "object", heading: "Object", reserveTransform: true, fields };
            }

            if (id === "appearance") {
                /*
                 * THE PEN, THEN THE ROWS THE FAMILY TABLE NAMED FOR APPEARANCE
                 * (a Coordinate System's axes, a Heat region's fill), THEN THE
                 * ROWS OF ANY TOOL GROUP THAT IS NOT A CARD OF ITS OWN.
                 * `dedupe` keeps one row per property.
                 */
                const fields = rowsOf(
                    dedupe(
                        declaredAppearance
                            ? [
                                  ...declaredAppearance,
                                  ...foldedAppearance
                              ]
                            : [
                                  ...SHARED_APPEARANCE_FIELDS,
                                  ...additionsFor("appearance"),
                                  ...foldedAppearance
                              ]
                    )
                );

                /*
                 * APPEARANCE IS DROPPED WHEN IT HAS NO ROW. An object drawn with
                 * no pen and filled with nothing has no appearance to describe,
                 * and an empty heading would name nothing.
                 */
                return fields.length ? { id: "appearance", heading: "Appearance", fields } : null;
            }

            /* TRANSFORM: the pane draws X Shift and Y Shift; the rows here are
             * the tool's own transform values. */
            return {
                id: "transform",
                heading: "Transform",
                transform: true,
                fields: rowsOf(dedupe(additionsFor("transform")))
            };
        };

        /*
         * THE CALLER'S ORDER IS THE PANEL'S ORDER, AND THE SHARED THREE ARE
         * ENSURED AROUND IT.
         *
         * Object, then Appearance, then the tool's own cards (a Heat Label, an
         * annotation's Text, Graph Settings), then Transform. Object and
         * Appearance say WHAT the object is and how it is drawn; the tool's own
         * card says what that tool measures or shows; and Transform comes last
         * because the pane fills it with the positional and rotational rows -
         * the ones a student reaches for once they have the object right.
         */
        const own = sections
            .filter((section) => !SECTION_ORDER.includes(section.id) && section.transform !== true && ownCard(section))
            .map((section) => ({ ...section, fields: rowsOf(section.fields) }))
            .filter((section) => section.fields.length);

        /*
         * A DATA SECTION SITS BETWEEN OBJECT AND APPEARANCE.
         *
         * A profile's Axes are the graph's own data settings: WHAT the thing
         * is (Object), then its DATA (Axes), then how it is drawn (Appearance)
         * and where it sits (Transform). That is the reading order the
         * requirement states, so a named DATA section is placed straight after
         * Object rather than with the other tool cards under Appearance.
         *
         * ONLY `profile-axes` MOVES. A LABEL is not data: its order is Object,
         * Appearance, Label, Transform (how it is drawn, then what is written
         * on it), so it stays among the other own cards after Appearance - which
         * is why this is a named subset and not every schematic section.
         */
        const DATA_SECTIONS_BEFORE_APPEARANCE = ["profile-axes"];

        const dataSections = own.filter((section) => DATA_SECTIONS_BEFORE_APPEARANCE.includes(section.id));
        const otherOwn = own.filter((section) => !DATA_SECTIONS_BEFORE_APPEARANCE.includes(section.id));

        return [
            cardFor("object"),
            ...dataSections,
            cardFor("appearance"),
            ...otherOwn,
            withTransform ? cardFor("transform") : null
        ].filter(Boolean);
    };

    /*
     * A MATH OBJECT HAS ITS OWN SECTIONS: the shared Object and Appearance,
     * then ONE collapsible dropdown holding the tool's own settings.
     *
     * A GROUP WITH NO APPLICABLE ROWS IS DROPPED, so a Sketch curve never shows
     * an Expression row and a Plot curve never shows a Fit row - the panel
     * states only what the selected object actually has. That is also why an
     * empty tool-specific dropdown can never appear: it is filtered out by the
     * same rule that filters an empty Appearance.
     */
    /*
     * EVERY DECLARATION OF ONE SHARED SECTION ID, MERGED IN ORDER.
     *
     * `GROUPS` declares `transform` more than once - the shared one, then a
     * tool's own with `bendRadius` and `pipeWidth`. `find` returned only the
     * first, so the pipe family's Transform card came out EMPTY even though its
     * rows were declared. This merge takes every copy in declaration order, so
     * nothing a table states is lost.
     */
    const declaredGroup = (id) => {
        const copies = GROUPS.filter((group) => group.id === id);

        if (!copies.length) {
            return null;
        }

        return {
            ...copies[0],
            fields: [...new Set(copies.flatMap((group) => group.fields))]
        };
    };

    const math = mathGroupsFor(object);

    if (math) {
        /*
         * A MATH OBJECT HAS NO TRANSFORM CARD.
         *
         * Its position, size, endpoints, control points and rotation are all
         * manipulated DIRECTLY on the drawing - by dragging it, by its corner and
         * edge handles, by its endpoint and control-point handles, by its
         * rotation handle. A Transform card holding X Shift, Y Shift and Rotate
         * would be a second control over facts the canvas already owns, and the
         * two would have to be kept in step for no gain. Its tool's own settings
         * dropdown is the only card beyond Object and Appearance, and that is the
         * deliberate reading of the four-section rule for a construction.
         */
        return universal(
            math
                .map((group) => ({
                    ...group,
                    fields: group.fields
                        .map((key) => ({ key, definition: definitionOf(key) }))
                        .filter((entry) => entry.definition && entry.definition.applies(object))
                }))
                .filter((group) => group.transform || group.fields.length),
            { withTransform: false }
        );
    }

    /*
     * THE SCHEMATIC FLUIDS TOOLS HAVE THEIR OWN SECTIONS.
     *
     * A reducer, a symbol, a vessel, a level, a direction arrow, a free arrow, a
     * profile or a section mark is not any of the shared shape kinds, so the
     * shared table would give it an Appearance row and nothing else. Its own
     * table says Object, Appearance, Transform - and, for a profile, Data and
     * Axes - in that order.
     */
    const schematic = schematicGroupsFor(object);

    if (schematic) {
        return universal(
            schematic
                .map((group) => ({
                    ...group,
                    fields: group.fields
                        .map((key) => ({ key, definition: definitionOf(key) }))
                        .filter((entry) => entry.definition && entry.definition.applies(object))
                }))
                .filter((group) => group.fields.length || group.transform)
        );
    }

    /*
     * THE HEAT TRANSFER OBJECTS: OBJECT, APPEARANCE, TRANSFORM - ALWAYS.
     *
     * The three sections the requirement mandates, and no others. The
     * tool-specific factors - a region's type, a boundary's symbol side, a
     * symbol's rotation - live INSIDE Transform, so there is never a Geometry
     * or Visibility section. A group with nothing applicable to the selection
     * is dropped by the same rule that filters the schematic groups above.
     */
    /*
     * A SELECTED HEAT LABEL IS EDITED AS TEXT, NOT AS GEOMETRY.
     *
     * It is an `annotate` at heart, but its Features tab must offer the LABEL
     * controls - its expression, colour, size, style and alignment - and no
     * geometry rows it does not have (no line thickness, no fill, no arrow
     * direction). The section order is still Object, Appearance, Label,
     * Transform; only what is INSIDE them changes for a text object.
     */
    if (object?.type === "annotate" && object.metadata?.heatParentId) {
        return universal(
            [
                /*
                 * THE LABEL'S OWN NAME AND LOCK. `fixed` applies to every
                 * object; `name` needs the label's own reading, because the
                 * shared Name field is deliberately skipped for `annotate` (its
                 * text IS its name) and a Heat label is the one annotation whose
                 * name and text are the same thing.
                 */
                { id: "object", heading: "Object", fields: [ "label", "heatLabelName", "fixed"] },
                HEAT_GROUPS.labelTextOnly,
                { id: "transform", heading: "Transform", fields: [], transform: true }
            ]
                .map((group) => ({
                    ...group,
                    fields: group.fields
                        .map((key) => ({ key, definition: definitionOf(key) }))
                        .filter((entry) => entry.definition && entry.definition.applies(object))
                }))
                .filter((group) => group.fields.length || group.transform)
        );
    }

    const heat = heatGroupsFor(object);

    if (heat) {
        return universal(
            heat
                .map((group) => ({
                    ...group,
                    fields: group.fields
                        .map((key) => ({ key, definition: definitionOf(key) }))
                        .filter((entry) => entry.definition && entry.definition.applies(object))
                }))
                .filter((group) => group.fields.length || group.transform)
        );
    }

    /*
     * A CONTROL SYMBOL'S OWN CONTROLS COME FIRST - ahead of the shared three.
     *
     * The order is the order a student reads the panel in: what the symbol is,
     * then what it looks like, then whether it is held, then how it moves. A
     * group with nothing applicable to THIS object is dropped below, so the
     * panel shows one symbol's real controls rather than a list of sections
     * that might apply to something else.
     */
    const controlSymbol = isControlSymbol(object)
        ? [{
            ...GROUPS.find((group) => group.id === (isGain(object) ? "gain" : isSum(object) ? "sum" : "plant")),
            heading: isGain(object) ? "Gain" : isSum(object) ? "Sum" : isBlock(object) ? "Block" : "Plant"
        }]
        : [];
    const isParticle = object?.engineering?.dynamicsType === "dynamics-particle";
    const isRigidBody = object?.engineering?.dynamicsType === "dynamics-rigid-body";
    const isPolarVector = object?.engineering?.dynamicsType === "dynamics-polar-vector";
    const isAngularVector = object?.engineering?.dynamicsType === "dynamics-angular-vector";
    const dynamics = isDynamicsObject(object) && !isParticle && !isRigidBody && !isPolarVector && !isAngularVector
        ? DYNAMICS_GROUPS
        : [];

    /*
     * A DIMENSION HAS EXACTLY THREE SECTIONS: Object, Appearance, Transform.
     *
     * Its own controls are folded into those three rather than given a section
     * of their own, so the panel reads the same as it does for a line or a
     * circle. The `dimension` group survives only for a status message - an
     * unresolved reference - and is dropped when there is nothing to say.
     */
    if (object.type === "dimension") {
        return universal(
            ["dimension-object", "dimension-appearance", "dimension-transform", "dimension"]
                .map((id) => declaredGroup(id))
                .filter(Boolean)
                .map((group) => ({
                    ...group,
                    fields: group.fields
                        .map((key) => ({ key, definition: definitionOf(key) }))
                        .filter((entry) => entry.definition && entry.definition.applies(object))
                }))
                .filter((group) => group.transform || group.fields.length)
        );
    }

    const isPipe = object.type === "pipe-duct";
    const isElbow = object.type === "elbow";
    const isJunction = object.type === "junction";
    const flowPath = isPipe || isElbow || isJunction;

    /*
     * THE PIPE / DUCT FAMILY HAS EXACTLY OBJECT, APPEARANCE AND TRANSFORM.
     *
     * ITS TRANSFORM ROWS ARE IN `GROUPS` - `bendRadius` and `pipeWidth` - and
     * they are the tool's ONLY transforms. Reading the declared sections
     * directly is what makes them arrive: an earlier version filtered `GROUPS`
     * to the SHARED ids before handing them to the skeleton, so the pipe's own
     * `transform` group was thrown away and a pipe's Transform card came out
     * EMPTY - Pipe Width and Bend Radius gone from the panel and from the search
     * index with it.
     */
    if (flowPath) {
        return universal(
            ["object", "appearance", "transform"]
                .map((id) => declaredGroup(id))
                .filter(Boolean)
                .concat(
                    /*
                     * THE TOOL'S OWN TRANSFORM VALUES, as their own groups. Pipe
                     * Width and Bend Radius are Transform rows that belong to a
                     * run and to a fitting, so their groups carry
                     * `transform: true` and the skeleton folds each into the one
                     * Transform card - in the order the fitting's radius follows
                     * the run's width.
                     */
                    GROUPS.filter((group) => group.transform === true && group.fields.length)
                )
                .map((group) => ({
                    ...group,
                    fields: group.fields
                        .map((key) => ({ key, definition: definitionOf(key) }))
                        .filter((entry) => entry.definition && entry.definition.applies(object))
                }))
                .filter((group) => group.transform || group.fields.length)
        );
    }

    /*
     * EVERY STATICS TOOL USES THE SAME THREE SECTIONS.
     *
     * Which section a type belongs to is decided from the type's own identity,
     * and the rows inside it are filtered by their own `applies` predicates - so
     * a beam never shows a magnitude and a resultant never shows a direction to
     * type. A group with nothing applicable is dropped by the filter below, the
     * same rule that drops an empty Appearance everywhere else.
     */
    const staticsSections = staticsSectionsFor(object);

    if (staticsSections) {
        return universal(
            staticsSections
                .map((group) => ({
                    ...group,
                    fields: group.fields
                        .map((key) => ({ key, definition: definitionOf(key) }))
                        .filter((entry) => entry.definition && entry.definition.applies(object))
                }))
                .filter((group) => group.transform || group.fields.length)
        );
    }

    /*
     * AN ANNOTATION HAS THE STANDARD OBJECT SECTION TOO.
     *
     * Name, Label and Fix are the same three rows every other object offers,
     * and a note is an object like any other. Without this the panel began at
     * Appearance, so a note's words could only be changed in the Text
     * formatting group - a second, differently-shaped door to the same value.
     */
    if (object.type === "annotate" || object.type === "annotation") {
        /*
         * THE FORMATTING ROWS LIVE IN THE DROPDOWN, AND NOWHERE ELSE.
         *
         * The typography keys are REMOVED from the Appearance list outright -
         * the Text Formatting disclosure beside the Label row is where Font,
         * Size, Bold and the rest are written - so Appearance holds the pen and
         * nothing else, exactly as it does for a Line.
         */
        const noteFormat = GROUPS.find((group) => group.id === "note-format");
        const formattingKeys = new Set(noteFormat ? noteFormat.fields : []);

        const penOnly = {
            id: "appearance",
            heading: "Appearance",
            fields: SHARED_APPEARANCE_FIELDS.filter((key) => !formattingKeys.has(key))
        };

        /*
         * THE TEXT CARD: A NOTE'S WORDS, AND A CALLOUT'S SHAPE AND REFERENCE.
         *
         * These are the annotation's own properties - what it SAYS and how its
         * balloon points at what it describes - so they are read as the tool's
         * own section after Appearance, not as more appearance rows.
         */
        const textCard = {
            id: "annotation-text",
            heading: "Text",
            fields: ["text", "arrowStart", "arrowEnd", "arrowhead", "calloutShape", "calloutReference"]
        };

        /*
         * A NOTE'S NAME IS ITS OWN ROW.
         *
         * The shared `name` row is skipped for an annotation (its text used to
         * be its name), and `noteName` reads and writes `object.name` - the
         * value the Objects list shows - while the Label row writes the words
         * on the drawing.
         */
        /*
         * NAME, LABEL, FIX - in that order. `noteName` is the Note's Name row
         * because the shared `name` field is skipped for annotations; Label and
         * Fix are the same two rows every other object offers, so the Object
         * card is the standard three rather than one row and a blank one.
         */
        return universal([
            { id: "object", heading: "Object", fields: ["noteName", "label", "fixed"] },
            penOnly,
            textCard
        ]);
    }

    const base = (
        isParticle
            ? PARTICLE_GROUPS
            : isRigidBody
              ? RIGID_BODY_GROUPS
              : isPolarVector
                ? POLAR_VECTOR_GROUPS
                : isAngularVector
                  ? ANGULAR_VECTOR_GROUPS
        /*
         * THE TOOL'S OWN SECTIONS ARE THE `GROUPS` THAT ARE NOT THE SHARED
         * THREE. Object, Appearance and Transform are constructed below from
         * the canonical declarations (`CANONICAL_OBJECT_FIELDS` and
         * `SHARED_APPEARANCE_FIELDS`), never from a tool table - which is what
         * stops a table that restates an Object row from adding it to
         * Appearance, the defect this card layout was built to end.
         */
                  : [
                        ...controlSymbol,
                        ...dynamics,
                        ...GROUPS.filter(
                            (group) =>
                                group.id !== "plant" &&
                                group.id !== "gain" &&
                                group.id !== "sum" &&
                                group.id !== "object" &&
                                group.id !== "appearance" &&
                                group.id !== "transform"
                        )
                    ]
    );
    const isFlowArrow = object.type === "flow-arrow";

    /*
     * THE ARROW'S OWN ROWS JOIN THE SHARED OBJECT CARD, and only the shared
     * NAME is left to the skeleton. Its `attachedPipe` states its host, and
     * `reverseDirection`, `arrowheadFill` and `arrowSize` are the arrow's own
     * engineering controls; `fixed` is the lock every object has. All of them
     * are rows of an OBJECT, so they are read in the one Object card every tool
     * has, after Name, Label and Fix. Nothing is renamed, nothing is folded into
     * Appearance, and the arrow gains the shared Appearance it is drawn with.
     *
     * `fixed` USED TO BE DROPPED HERE TOO, and it was not a duplicate of the
     * skeleton's own Fix row: the arrow's Object list is the declared card (its
     * host must come first), and the skeleton does not inject `fixed` into a
     * DECLARED list. Dropping it here therefore removed the lock from the Flow
     * Arrow's panel entirely.
     */
    const ownObjectFields = isFlowArrow
        ? FLOW_ARROW_GROUP.fields.filter((key) => key !== "name")
        : [];

    /*
     * THE TOOL'S OWN SECTIONS, WITH THE SHARED THREE LEFT TO THE SKELETON.
     * A tool table may restate Object or Appearance; those copies are the
     * skeleton's job, and `orderSections` keeps one card for each anyway.
     */
    const toolSections = base
        .map((group) => ({ ...group, fields: rowsOf(group.fields) }))
        .filter((group) => group.transform || group.fields.length);

    /* A process path's bends, one per segment, INSIDE its Transform. */
    if (isProcessPath(object) && object.geometry.points.length > 1) {
        const bends = object.geometry.points.slice(1).map((_, index) => {
            const key = `${PROCESS_BEND_PREFIX}${index}`;

            return { key, definition: definitionOf(key) };
        });

        const transform = toolSections.find((group) => group.id === "transform");

        if (transform) {
            transform.fields = [...transform.fields, ...bends];
        } else {
            toolSections.push({
                id: "transform-bends",
                heading: "Transform",
                transform: true,
                fields: bends
            });
        }
    }

    /*
     * OBJECT: THE ROWS A TOOL DECLARED FOR ITS OBJECT CARD.
     *
     * A Dynamics particle declares `name`, `label`, `fixed`; a Point declares its
     * Name, Label, Fix AND its Marker rows; a Flow Arrow declares its host first.
     * The shared three are the ORDER the skeleton uses when a tool names none of
     * them, and they are refused from travelling into Appearance either way - so
     * every key here is an Object row, and the family's order is obeyed.
     */
    const toolObjectFields = base
        .filter((group) => group.id === "object")
        .flatMap((group) =>
            group.fields.map((field) => (typeof field === "string" ? field : field.key))
        )
        .filter((key) => !SHARED_APPEARANCE_FIELDS.includes(key));

    return universal(
        [
            {
                id: "object",
                heading: "Object",
                fields: [...ownObjectFields, ...toolObjectFields]
            },
            ...toolSections
        ],
        /*
         * A FLOW ARROW HAS NO TRANSFORM.
         *
         * It is a fraction along a pipe with that pipe's own direction, so there
         * is no free position to nudge and no rotation to turn - its leaves are
         * `reverseDirection` on the head and a READ-ONLY host. A Transform card
         * would promise two controls the object cannot honour.
         */
        { withTransform: !isFlowArrow }
    );
}

/* ============================================================
 * READING AND WRITING ONE OBJECT
 * ============================================================ */

export function readField(object, key) {
    const definition = definitionOf(key);

    if (!definition || !object || !definition.applies(object)) {
        return undefined;
    }

    return definition.read(object);
}

/*
 * Apply a value to one object. Returns false when the field does not apply or
 * the value was refused, so the caller can count how many objects were really
 * changed rather than assuming the click did something.
 *
 * IT TOUCHES ONE KEY. Writing a colour must not reset a fill mode, and writing
 * a label must not touch the style - each branch above builds the style it
 * changes from the object's own, once.
 */
export function writeField(object, key, value) {
    const definition = definitionOf(key);

    if (!definition || !object || !definition.applies(object)) {
        return false;
    }

    return definition.write(object, value) !== false;
}

/*
 * ============================================================
 * THE JOINTS OF EVERY FLUID OBJECT THAT WAS JUST EDITED
 * ============================================================
 *
 * Injected, exactly like the elbow's run lookup: this module declares FIELDS and
 * must not depend on the live document or on the interaction layer. The panel
 * layer supplies the reconciler and calls this after an edit, so a typed value
 * and a dragged handle settle their connections through ONE implementation.
 */
export function setFluidReconciler(reconcile) {
    elbowLookupStore().reconcile = typeof reconcile === "function" ? reconcile : null;
}

export function reconcileFluidGeometry(objects) {
    const { reconcile, run } = elbowLookupStore();

    if (typeof reconcile !== "function" || !Array.isArray(objects)) {
        return;
    }

    objects.forEach((object) => {
        if (object?.type === "pipe-duct") {
            reconcile(object);
            return;
        }

        /*
         * AN ELBOW THAT IS JOINED AT BOTH ENDS IS PART OF THE PIPES' CORNER, so
         * the pipes around it are what has to settle - not the fitting on its
         * own.
         */
        if (object?.type !== "elbow" || typeof run !== "function") {
            return;
        }

        const pipes = (Array.isArray(object.engineering?.connections)
            ? object.engineering.connections
            : []
        )
            .filter(Boolean)
            .map(run)
            .filter(Boolean);

        if (pipes.length === 2) {
            reconcile(pipes[0], pipes[1]);
        }
    });
}

/* ============================================================
 * TRANSFORM
 * ============================================================
 */

/*
 * A type's movement is decided where the type is defined. The shared
 * feature-geometry registry is the ONE place that knows how a beam, a symbol, a
 * polygon or a diagram is moved, so the Features tab asks it rather than keeping
 * a second list of "movable types" free to disagree with the first.
 *
 * WHAT IS ASKED IS WHETHER THE MOVE WOULD DO ANYTHING, not whether a type is in a
 * list: a probe copy is translated by a small delta and compared with the
 * original. An object the registry cannot move answers "nothing changed", and
 * Transform is simply not offered for it - rather than offered and inert.
 *
 * The probe is thrown away. Nothing here touches the object the student can see;
 * the real move goes through `transform-session.js`.
 */
export function supportsTransform(object) {
    if (!object || typeof object !== "object" || !object.geometry || isSignalLine(object)) {
        return false;
    }

    /*
     * A DYNAMICS SYMBOL MOVES, SO IT HAS A TRANSFORM.
     *
     * The probe below asks the geometry registry whether a small move changes
     * anything, which is the honest test for every stored type. The Dynamics
     * symbols that are drawn from their own geometry answer a slightly
     * different question - their anchors are `start`/`end`/`center`, which the
     * registry now reads for them - but a single-point symbol (a particle, a
     * turn of a wheel about its own hub) would still probe as "nothing
     * changed" for a rotation. Transform is a SHARED control the specification
     * requires on every one of these tools, so it is offered for them directly
     * rather than inferred from a probe that cannot see a rotation.
     */
    if (object.engineering?.dynamicsType) {
        return true;
    }

    /*
     * A SCHEMATIC OBJECT HAS A TRANSFORM WHEN IT CAN MOVE AT ALL.
     *
     * A vessel, a graph frame, a section trace and a free arrow translate by
     * their stored geometry, so the probe below answers for them. THE HOSTED
     * ONES - a reducer, an inline symbol, a fluid level, a direction arrow - are
     * moved along what they belong to, and the probe rightly says a bare
     * translation changes nothing; but they DO have a transform (their position
     * along the host, their size), and the panel offers it rather than hiding
     * it. An object that is FIXED still gets the rows, so the student can see
     * why nothing moves.
     */
    if (
        enggReducer.isReducerType(object.type) ||
        enggEquipment.isEquipmentType(object.type) ||
        enggVessel.isVesselType(object.type) ||
        enggFluidLevel.isFluidLevelType(object.type) ||
        enggFlowArrows.isFlowDirectionType(object.type) ||
        enggPressureProfile.isPressureProfileType(object.type) ||
        enggSectionPlane.isSectionPlaneType(object.type)
    ) {
        return true;
    }

    const probe = {
        ...object,
        geometry: JSON.parse(JSON.stringify(object.geometry)),
        style: { ...(object.style || {}) }
    };

    try {
        enggFeatureGeometry.translateObject(probe, 0.5, 0.5, () => null);
    } catch {
        return false;
    }

    return JSON.stringify(probe.geometry) !== JSON.stringify(object.geometry);
}

/* ============================================================
 * NAME AND TYPE, FOR THE PANEL HEADER AND THE INVENTORY
 * ============================================================ */

const TYPE_LABELS = {
    "pipe-duct": "Pipe / Duct",
    elbow: "Elbow",
    junction: "Junction",
    "reducer-expander": "Reducer / Expander",
    "reservoir-tank": "Reservoir / Tank",
    pump: "Pump",
    valve: "Valve",
    "flow-meter": "Flow Meter",
    "flow-arrow": "Flow Arrow",
    "fluid-level": "Fluid Level",
    "pressure-tap": "Pressure Tap",
    "flow-direction-diagram": "Flow Direction Diagram",
    "pressure-profile": "Pressure Profile",
    "section-plane": "Section Plane",
    point: "Point",
    line: "Line",
    polyline: "Polyline",
    triangle: "Triangle",
    rectangle: "Rectangle",
    circle: "Circle",
    arc: "Arc",
    polygon: "Regular Polygon",
    "freeform-polygon": "Freeform Polygon",
    [COORDINATE_SYSTEM]: "Coordinate System",
    particle: "Particle",
    "rigid-body": "Rigid Body",
    beam: "Beam",
    truss: "Truss",
    cable: "Cable",
    shaft: "Shaft",
    force: "Point Load",
    resultant: "Resultant",
    "force-components": "Force Components",
    "shear-force-diagram": "SFD",
    "bending-moment-diagram": "BMD",
    "axial-force-diagram": "AFD",
    moment: "Applied Moment",
    load: "Distributed Load",
    "varying-load": "Varying Distributed Load",
    "pin-support": "Pin Support",
    "roller-support": "Roller Support",
    "fixed-support": "Fixed Support",
    "smooth-support": "Smooth Support",
    "pin-connection": "Pin Connection",
    "fixed-connection": "Fixed Connection",
    "slider-connection": "Slider Connection",
    dimension: "Dimension",
    annotation: "Annotation",
    annotate: "Annotation",

    /* The Math / Analysis objects, named for what they are. */
    "math-point": "Point",
    "math-vector": "Vector",
    "math-plot": "Graph",
    "math-equation": "Equation",
    "math-tangent": "Tangent",
    "math-slope-triangle": "Slope Triangle"
};

export function typeLabelOf(object) {
    if (isSignalLine(object)) {
        return "Signal Line";
    }

    if (isPlant(object)) {
        return "Plant";
    }

    if (isBlock(object)) {
        return "Block";
    }

    if (isGain(object)) {
        return "Gain";
    }

    if (isSum(object)) {
        return "Sum";
    }

    if (object?.type === "annotate") {
        return ANNOTATE_TYPE_LABELS[object.annotateKind] || TYPE_LABELS.annotate;
    }

    /*
     * A DYNAMICS SYMBOL IS NAMED FOR ITS TOOL, not for the primitive it stores.
     * A Reference Line is a line underneath and a Spring is its own type - but
     * in the panel both should say what the student drew, so the tool's own
     * label wins over the storage type.
     */
    const dynamicsLabel = dynamicsTypeLabel(object);

    if (dynamicsLabel) {
        return dynamicsLabel;
    }

    if (isProcessDiagram(object)) {
        return object.metadata.thermodynamicsKind === "process-plot" ? "Process Plot" : "Saturation Curve";
    }

    if (isProcessPath(object)) {
        return "Process Path";
    }

    return TYPE_LABELS[object?.type] || "Object";
}

/*
 * THE READABLE NAME OF A DYNAMICS SYMBOL, from the tool that made it.
 *
 * `dynamicsTypeOf` is null for everything that is not a Dynamics object, so
 * this is safe to ask of any object, and a Dynamics object gets its tool's
 * name rather than the generic one its storage type would have given it.
 */
function dynamicsTypeLabel(object) {
    const kind = dynamicsTypeOf(object);

    return kind ? DYNAMICS_TYPE_LABELS[kind] || "Dynamics Object" : null;
}

/* The name each Dynamics tool's object carries in the Objects panel. */
const DYNAMICS_TYPE_LABELS = {
    "dynamics-particle": "Particle",
    "dynamics-rigid-body": "Rigid Body",
    "dynamics-polar-vector": "Polar Vector",
    "dynamics-angular-vector": "Angular Vector",
    "dynamics-spring": "Spring",
    "dynamics-damper": "Viscous Damper",
    "dynamics-spring-damper": "Spring–Damper Element",
    "dynamics-pulley": "Pulley",
    "dynamics-coordinate-system": "Coordinate System",
    "dynamics-reference-point": "Reference Point",
    "dynamics-reference-line": "Reference Line",
    "dynamics-reference-arc": "Reference Arc"
};

const ANNOTATE_TYPE_LABELS = {
    note: "Note",
    label: "Label",
    leader: "Leader",
    callout: "Callout",
    arrow: "Arrow",
    symbol: "Symbol",
    tolerance: "Tolerance",
    table: "Table"
};

/*
 * THE INVENTORY'S ICON FOR ONE OBJECT TYPE.
 *
 * The artwork is the toolbar's own - the icon of the tool that makes the thing -
 * so an Arc in the Objects list looks like the Arc tool, and a Beam looks like
 * the Beam tool. Types the toolbar does not name directly are mapped onto the
 * nearest drawing that says what they are, so no row falls back to a generic
 * shape: a Point Force is an arrow, a Resultant is a pair of summed arrows, a
 * Dimension is a dimension line, an SFD is a plotted curve.
 *
 * An unrecognised type gets the neutral "object" mark rather than a wrong one.
 */
const TYPE_ICON_KEYS = {
    point: "Point",
    line: "Line",
    polyline: "Polyline",
    triangle: "Triangle",
    rectangle: "Rectangle",
    circle: "Circle",
    arc: "Arc",
    polygon: "Polygon",
    "freeform-polygon": "Freeform Polygon",
    [COORDINATE_SYSTEM]: "Coordinate System",
    particle: "Particle",
    "rigid-body": "Rigid Body",
    beam: "Beam",
    truss: "Truss",
    cable: "Cable",
    shaft: "Shaft",
    force: "Point Load",
    resultant: "Resultant",
    "force-components": "Force Components",
    moment: "Moment",
    load: "Distributed Load",
    "varying-load": "Varying Distributed Load",
    "pin-support": "Pin Support",
    "roller-support": "Roller Support",
    "fixed-support": "Fixed Support",
    "smooth-support": "Smooth Support",
    "pin-connection": "Pin Connection",
    "fixed-connection": "Fixed Connection",
    "slider-connection": "Slider Connection",
    dimension: "Dimension",
    "shear-force-diagram": "Process Diagrams",
    "bending-moment-diagram": "Process Diagrams",
    "axial-force-diagram": "Process Diagrams",
    annotation: "Annotation",
    annotate: "Annotation",

    /*
     * ========================================================
     * THE FLUIDS OBJECTS
     * ========================================================
     *
     * Every Fluids type maps to the icon of the TOOL that makes it, so a Pipe /
     * Duct in the Objects list wears the Pipe / Duct artwork, an Elbow the Elbow
     * artwork, and so on. Without these entries every Fluids object fell through
     * to the neutral "object" mark - which is why a pipe, a pump and a section
     * plane all looked alike in the list.
     *
     * A TYPE, NOT A TOOL. This table is keyed by the STORED type, so an Elbow the
     * student draws and an Elbow generated automatically at a corner are the same
     * row with the same icon - there is no separate "auto" identity to map.
     *
     * The shared reference types reuse the same artwork their Statics counterparts
     * do, because they are the same objects: a Reference Line in Fluids IS a
     * reference line, and the icon table already has one.
     */
    "pipe-duct": "Pipe / Duct",
    elbow: "Elbow",
    junction: "Junction",
    "reducer-expander": "Reducer / Expander",
    "reservoir-tank": "Reservoir / Tank",
    pump: "Pump",
    valve: "Valve",
    "flow-meter": "Flow Meter",
    "flow-arrow": "Flow Arrow",
    "fluid-level": "Fluid Level",
    "pressure-tap": "Pressure Tap",
    "flow-direction-diagram": "Flow Direction Diagram",
    "pressure-profile": "Pressure Profile",
    "section-plane": "Section Plane",

    /* The Math / Analysis objects wear the artwork of the tool that made them. */
    "math-point": "Math Point",
    "math-vector": "Math Vector",
    "math-plot": "Coordinate Graph",
    "math-equation": "Equation",
    "math-tangent": "Tangent Normal",
    "math-slope-triangle": "Slope Triangle"
};

const ANNOTATE_ICON_KEYS = {
    note: "Note / Text",
    label: "Label",
    leader: "Leader",
    callout: "Callout",
    arrow: "Arrow",
    symbol: "Symbol",
    tolerance: "Tolerance",
    table: "Table"
};

const OBJECT_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 3l7 4v6l-7 4-7-4V7z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';

export function iconForObject(object) {
    if (!object) {
        return OBJECT_ICON;
    }

    /*
     * A DYNAMICS SYMBOL WEARS THE ICON OF THE TOOL THAT DREW IT, so a Spring in
     * the Objects list looks like the Spring button and a Pulley like the Pulley
     * button - the same artwork, read from the same table the sidebar uses.
     */
    const dynamicsType = dynamicsTypeOf(object);

    if (dynamicsType) {
        const toolIcon = toolIcons[DYNAMICS_TYPE_LABELS[dynamicsType]];

        return toolIcon || OBJECT_ICON;
    }

    const key =
        isSignalLine(object)
            ? "Signal Line"
            : object.type === "annotate"
                ? ANNOTATE_ICON_KEYS[object.annotateKind]
                : TYPE_ICON_KEYS[object.type];

    return (key && toolIcons[key]) || OBJECT_ICON;
}

/*
 * The name a student reads. An explicit name is used as it is - the document
 * already numbers and names its objects - and only an object with neither a
 * name nor a label falls back to its type.
 */
export function displayNameOf(object) {
    const name = typeof object?.name === "string" ? object.name.trim() : "";
    const label = typeof object?.label === "string" ? object.label.trim() : "";

    return name || label || typeLabelOf(object);
}

export default {
    GEOMETRY_TYPES,
    THICKNESS_OPTIONS,
    CUSTOM_THICKNESS_MIN,
    CUSTOM_THICKNESS_MAX,
    CUSTOM_THICKNESS_STEP,
    GROUPS,
    groupsFor,
    fieldDefinition,
    fieldTable,
    fieldLabel,
    readField,
    writeField,
    supportsTransform,
    typeLabelOf,
    displayNameOf,
    iconForObject,
    thicknessOf,
    customThicknessOf
};
