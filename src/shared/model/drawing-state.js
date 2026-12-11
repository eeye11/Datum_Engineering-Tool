import { refreshCalloutReferences } from "../../features/workspace/model/annotations/callout-reference.js";
/* Central source of truth for structured engineering drawings. */
import enggAnnotationModel from "../../features/workspace/model/annotations/annotation-model.js";
import enggAnnotate from "../../features/workspace/model/annotations/annotate-model.js";
import enggDimensionModel from "../../features/workspace/model/dimensions/dimension-model.js";
import { maintainDrivingDimensions } from "../../features/workspace/model/dimensions/dimension-driving.js";
import enggMeasurement from "../geometry/measurement-core.js";
import enggDrawingSnap from "../snapping/object-snap.js";
import { deepClone } from "../util/clone.js";

/*
 * THE CAMERA'S SCALE: SCREEN PIXELS FOR ONE DRAWING UNIT AT 100% ZOOM.
 *
 *
 * ONE PLACE, TWO MIRRORS.
 * `src/shared/geometry/drawing-units.js` imports this value, and the camera
 * transforms below use it directly - so the ruler, the status line, hit
 * testing and the drawing itself all measure a millimetre the same way. It is
 * duplicated in exactly one other spot (`canvas-typography.js`), which is a
 * static re-export for the canvas font sizing; the two are asserted equal in
 * `tests/` so they cannot drift.
 *
 * WHY IT WENT FROM 2.4 TO 3.6.
 *
 * The scale decides how much sheet a given number of pixels holds. At 2.4, the
 * position that the ruler marks 150 was 150 * 2.4 = 360px from the centre. The
 * drawing space was asked to show MORE sheet at the same screen size, so that
 * the SAME physical distance now reads 100: 360px / 100 units = 3.6 px per
 * unit. 2.4 x (150 / 100) = 3.6 exactly - a uniform increase, not a new unit
 * and not a zoom.
 *
 * WHAT IS *NOT* TOUCHED. Every stored coordinate, dimension value, grid spacing
 * in model units, snap tolerance and object property is a number in DRAWING
 * units, and stays byte-identical. Only the ratio that maps those numbers onto
 * screen pixels changes, so an existing drawing is neither rewritten nor
 * stretched - it is shown at the new, larger scale, exactly like its
 * neighbours.
 *
 * ============================================================
 * WHY IT IS NOW ONE MILLIMETRE, IN POINTS
 * ============================================================
 *
 * IT USED TO BE 3.6, AND 3.6 IS NOT A UNIT. One drawing unit is one paper
 * MILLIMETRE - the source writers state `[x=1mm, y=1mm]`, so a 9-unit support
 * compiles to 9 mm = 25.61 pt. The canvas drew that same 9 units as 3.6 x 9 =
 * 32.4 px, which is 26% larger, and every position drifted by the same ratio:
 * the drawing space and its own source could never line up, and a support was
 * visibly a different size from the one the generated code draws.
 *
 * 3.6 was chosen to make 150 units measure 360 px - a PIXEL arithmetic, not a
 * physical one. A drawing unit is a length on paper, so the ratio has to be a
 * length on paper, and the only one that makes "what the source says" and "what
 * the sheet shows" the same drawing is the millimetre in CSS pixels:
 *
 *     POINTS_PER_MM = 72.27 / 25.4 = 2.845275...
 *     CSS_PX_PER_POINT = 96 / 72 = 4 / 3
 *     ONE UNIT = ONE MM = 2.845275 x 4/3 = 3.779... px
 *
 * At 100% zoom, 10 units is then 37.79 px on screen and 28.45 pt in the
 * compiled picture - the same length of paper, measured twice. This is the ONE
 * place the ratio is stated; `canvas-typography.js` re-exports it and a test
 * asserts the two are equal.
 */
const POINTS_PER_MM = 72.27 / 25.4;
const CSS_PX_PER_POINT = 96 / 72;

const BASE_PIXELS_PER_UNIT = POINTS_PER_MM * CSS_PX_PER_POINT;

/*
 * Vertices of a regular polygon, derived from its
 * stored parameters.
 *
 * This lives with the geometry model so the
 * renderer, the drawing controller, hit-testing and
 * the snapping candidates all derive the shape from
 * the same definition and can never disagree.
 */
function polygonVertices(
    geometry
) {
    const sides =
        Math.max(
            3,
            Math.round(
                Number(geometry.sides) || 3
            )
        );

    const radius =
        Number(geometry.radius) || 0;

    const center =
        geometry.center || {
            x: 0,
            y: 0
        };

    const rotation =
        Number(geometry.rotation) || 0;

    const points = [];

    for (
        let index = 0;
        index < sides;
        index += 1
    ) {
        const angle =
            rotation +
            (
                index *
                2 *
                Math.PI
            ) /
                sides;

        points.push({
            x:
                center.x +
                radius *
                    Math.cos(angle),

            y:
                center.y +
                radius *
                    Math.sin(angle)
        });
    }

    return points;
}

function createDrawingState() {
    return {
        version: 1,
        units: "mm",

        objects: [],
        camera: {
            zoom: 1,
            panX: 0,
            panY: 0
        },
        /*
         * THE GRID IS A DRAWING AID, NOT AN ENGINEERING SCALE.
         *
         * `spacing` is measured in the SAME internal coordinates the geometry
         * is stored in. Zooming and panning change neither the interval nor the
         * snapping: both the drawn lines and the snap arithmetic are derived
         * from this one number.
         *
         * `snapToGrid` is separate from `snap.spacing` on purpose. The two were
         * one setting, which is why a hidden grid could not be snapped to and a
         * visible one could not be switched off - and why the settings page read
         * a field nothing wrote. Object snapping is unaffected by either.
         */
        grid: {
            visible: true,
            spacing: 7.5,
            snapToGrid: true
        },
        snap: {
            enabled: true,
            spacing: 1
        },

        /*
         * ========================================================
         * THE THREE DISPLAY SETTINGS
         * ========================================================
         *
         * Workspace settings, not sheet settings and not feature
         * settings: they are how the drawing is READ rather than what
         * is on it, which is why they sit beside Grid and Snap rather
         * than in any feature's panel.
         *
         * Each is DEFAULTED ON here, and an absent field is read the
         * same way by the annotation model. That matters for saved
         * drawings: a file written before these existed has no field at
         * all, and the conservative reading of "nobody said otherwise"
         * has to be the behaviour it always had, or opening an old
         * sheet would silently strip every unit off it.
         */
        display: {
            showUnits: true,
            showMagnitudes: true,
            showDimensions: true
        },
        objectSnap: {
            enabled: true,

            /*
             * NO STORED TOLERANCE.
             *
             * This used to carry `tolerancePx: 10`, which quietly
             * overrode the snap engine's own constant - `getTolerancePx`
             * prefers a configured value over its floor, so the number
             * that was actually in force was neither the one in the
             * engine nor the one a reader of the engine would expect,
             * and changing the engine's constant changed nothing at all.
             * That is how a snap tolerance can be narrowed in a comment
             * and stay exactly as sticky in the product.
             *
             * So the tolerance lives in ONE place - the snap engine -
             * and the state says only whether snapping is on. A
             * tolerance a user can set is a separate feature; until there
             * is one, a second copy of the number here is a second
             * source of truth about how far the cursor has to be.
             */

            /*
             * The catch band for horizontal and vertical
             * alignment is deliberately WIDER than the band
             * for snapping onto a point.
             *
             * Landing on a point is an aiming task: the user
             * is looking at a specific spot and can correct
             * towards it. Lining up with an alignment is not:
             * the user is judging a direction against a long
             * chord, and the error is spread along that chord
             * rather than visible as a single miss. Judging it
             * in degrees from a long member is much harder
             * than aiming at its end, so a band narrower than
             * the point tolerance makes alignment feel broken
             * precisely where it is most useful - joining a
             * truss member or a loaded span to a joint it is
             * meant to line up with.
             *
             * Left unset for the same reason as the point
             * tolerance above: the engine states both figures
             * itself, so that narrowing one cannot silently
             * drag the other with it.
             */
        },
        styleDefaults: {
            stroke: themeLineColour,

            /*
             * HAS THE STUDENT CHOSEN A COLOUR OF THEIR OWN?
             *
             * `false` means the stroke above is only the THEME's default, so a
             * later theme change may re-point it (affecting new features only).
             * The colour picker sets this `true` the moment a colour is chosen
             * with nothing selected, from which point the choice is preserved
             * across theme changes - the precedence in §4.6.
             */
            strokeExplicit: false,
            fill: "none",
            /*
             * THIN, BY NAME - and Thin is TikZ's 0.4pt.
             *
             * The width a NEW object starts at, expressed as the preset the
             * Features panel shows so the panel opens on "Thin" rather than on a
             * Custom box. It is a NOMINAL width: an export reduces it with the
             * drawing and never writes back over it.
             */
            lineWidth: "thin",
            lineType: "solid",
            opacity: 1,
            /*
             * THE TYPE A NEW PIECE OF TEXT IS DRAWN AT - the primary role of
             * the shared typography system (\u00a7`canvas-typography.js`), so a
             * note starts at the size the control shows with nothing selected.
             * It is the DEFAULT only: an object that already stores a size keeps
             * it, and a student's choice overwrites this, never the reverse.
             */
            fontSize: 16
        },
        /*
         * SELECT IS THE DEFAULT, and was `null`.
         *
         * With nothing active, every click fell through the tool
         * handlers to the selection code - so clicking DID select, but
         * by absence rather than by choice. That is not the same thing,
         * and the difference shows in three places: nothing in the
         * toolbar showed which tool was live, so a student who had never
         * touched the toolbar had no way to tell they were in a tool;
         * `activateTool` would not see "select" already active and so
         * could not take the "re-clicking cancels it" path; and any
         * status text that read the active tool had nothing to report.
         *
         * Naming it makes the default state an ordinary one - the same
         * state reached by clicking the Select button - rather than a
         * special case that behaves like it.
         */
        activeTool: "select",
        interaction: {
            preview: null,
            phase: "idle",
            startPoint: null,
            currentPoint: null,
            rawPointerPoint: null,
            snappedPoint: null,
            inferredPoint: null,
            effectiveConstructionPoint: null,
            snapCandidate: null,
            hoveredEntity: null,
            inference: null,
            selectionStart: null,
            selectionCurrent: null,
            selectionBox: null,
            selectionDragging: false,

            /*
             * The construction's own contribution to the
             * shared snap context.
             *
             * `snapGeometry` is the geometry that exists
             * only in the interaction - a truss's members so
             * far, a load's points so far - published to the
             * snap system so a construction can snap to what
             * it has already built.
             *
             * `snapQuarterSnap` says that geometry offers
             * quarter regions, which is a Truss capability
             * and is declared rather than inferred.
             *
             * `snapToolId` is the tool the construction is
             * really being, kept separately from the armed
             * tool so a construction does not lose its own
             * snapping behaviour once the student changes
             * tool mid-way.
             */
            snapGeometry: [],
            snapQuarterSnap: false,
            snapToolId: null,
            guideline: null,
            points: [],
            signalLineStart: null,
            previewObjects: [],
            modifyAxisObjectIds: [],
            arcLastAngle: null,
            arcAccumulatedSweep: 0,
            arcMode: "centrepoint",
            arcCursorAngle: null,
            polygonSides: null,
            polygonMode: null,
            polygonAdditionalSides: null,
            polygonFeatureType: null
        },
        selection: {
            selectedObjectIds: [],
            boxSelectionIds: [],
            hoveredObjectId: null
        },
        history: {
            past: [],
            future: []
        },

        /*
         * HOW A HISTORY ENTRY REACHES THE SHEET COLLECTION.
         *
         * The collection is not on the state, and cannot be: the editor
         * is the LIVE COPY of the active sheet and the collection sits
         * beside it in the controller. So the controller hands in three
         * functions and the history uses them.
         *
         *   capture  a copy of the whole collection, for the snapshot
         *   restore  put a captured collection back
         *   adopt    re-read the restored active sheet's viewport and
         *            settings into the editor
         *
         * Absent means the document has no collection, which is the
         * case for everything that is not the full editor - the
         * module-load check, the pure geometry tests - and undo then
         * behaves exactly as it always did.
         */
        historySinks: null
    };
}

/*
 * ========================================================
 * THE DEFAULT DRAWING LINE COLOUR, AND WHERE IT COMES FROM
 * ========================================================
 *
 * A NEWLY drawn feature gets a stroke when the student has not chosen one. That
 * value follows the INTERFACE THEME, because it is chosen for LEGIBILITY AGAINST
 * THE SHEET: black ink on the dark sheet is no line at all.
 *
 * The two values are the drawing's own conventions:
 *
 *   LIGHT (white paper)   BLACK. This is what a drawing is made of, and what
 *                         the source printer and every external TeX renderer
 *                         produce - so a line drawn and never recoloured is the
 *                         same colour in DAETUM and in the document.
 *   DARK  (charcoal UI)   an ICE-WHITE paper ink, so a default line stays visible
 *                         on the dark sheet.
 *
 * It used to be `#193335` - a dark TEAL-CHARCOAL - on the light sheet. That is a
 * theme accommodation, not the drawing's ink, and every object left at the
 * default then arrived in TikZ as `\definecolor{daetumC193335}{RGB}{25,51,53}`:
 * visibly teal, and different from the black the student asked for.
 *
 * WHY A SETTABLE VALUE RATHER THAN AN IMPORT.
 *
 * `core` is the model: it has no DOM and no theme. Reading `theme.js` from here
 * would make the model depend on the interface, so instead the EDITOR hands the
 * current theme's default in (`setThemeLineColour`, called when the theme is
 * applied). Core stays pure, and the value it stores is just a colour.
 *
 * THE PRECEDENCE, stated once so there is no second opinion:
 *
 *   1. an EXPLICIT stroke on the style       - the student's own choice, kept
 *   2. `styleDefaults.stroke`, when the user has marked it explicit
 *      (`styleDefaults.strokeExplicit !== false`)               - a saved choice
 *   3. the theme default                      - `themeLineColour`
 *
 * The fallback literal is the LIGHT default, so a module-load check or a pure
 * geometry test - which never sets a theme - still draws a real, dark line.
 */
const LIGHT_LINE_COLOUR = "#000000";

let themeLineColour = LIGHT_LINE_COLOUR;

/*
 * The stroke a NEW feature gets. `overrides.stroke` wins when present, so an
 * explicit colour - the eyedropper, the colour picker, a saved file - is never
 * replaced by the theme default.
 */
function resolveDefaultStroke(overrides = {}) {
    if (overrides && overrides.stroke) {
        return overrides.stroke;
    }

    return themeLineColour;
}

/*
 * Called by the editor when the theme changes, with the theme's own default line
 * colour. It affects only features created AFTERWARDS: nothing re-stamps the
 * existing objects, because the theme must never recolour the drawing.
 */
function setThemeLineColour(colour) {
    if (typeof colour === "string" && /^#[0-9a-fA-F]{6}$/.test(colour)) {
        themeLineColour = colour;
    }

    return themeLineColour;
}

function createStyle(overrides = {}) {
    return {
        stroke: resolveDefaultStroke(overrides),
        fill: "none",
        lineWidth: "thin",
        lineType: "solid",
        opacity: 1,
        ...overrides
    };
}

/*
 * ========================================================
 * A SUPPORT'S ATTACHMENT IS WHERE IT WAS PUT
 * ========================================================
 *
 * The four support factories all seeded
 *
 *     attachment: seedSupportAttachment(position)
 *
 * which reads as "at the very start of the member". That is not a
 * default the student can see or correct - it is a second position,
 * and the renderer PREFERS it over the `position` they clicked at:
 *
 *     const attachmentPoint = frame
 *         ? attachmentPoint(frame, geometry.attachment)
 *         : null;
 *
 * so every support was drawn at the body's start whatever the cursor
 * was over. That is the "supports jump to the end" report. It was not
 * the placement code and not the snap - both used the cursor's point
 * correctly. The click was recorded, then discarded in favour of a
 * constant written at construction time.
 *
 * THE ATTACHMENT IS SEEDED FROM THE POSITION PASSED IN, and from
 * nothing else. `position` is where the tool put it, so an attachment
 * that says otherwise is the tool disagreeing with itself.
 *
 * `attachmentFor` is not callable from here - it needs the body frame,
 * which only the renderer has at this point - so the attachment is
 * written as a distance along the member, which `attachmentFraction`
 * converts. A support created from a click therefore resolves to the
 * point that was clicked, and one created by the panel at a named
 * position resolves to that position.
 *
 * A SUPPORT WITH NO POSITION AT ALL still starts at zero, because
 * there is nothing else it could mean.
 */
function seedSupportAttachment(
    position,
    attachment = {}
) {
    if (!position) {
        return attachment;
    }

    /*
     * A caller that has already worked out the attachment - the
     * placement path does, from the body frame - is left alone. This is
     * a default for the ones that have not, not an overwrite.
     */
    if (
        attachment.unit === "fraction" &&
        Number.isFinite(Number(attachment.fraction))
    ) {
        return attachment;
    }

    const along = Number(position.distance);

    if (Number.isFinite(along)) {
        return { distance: along };
    }

    const x = Number(position.x);

    if (Number.isFinite(x)) {
        return { distance: x };
    }

    return attachment;
}

/*
 * ========================================================
 * A FACTORY THAT ALSO TAKES THE DOCUMENT'S IDENTITY
 * ========================================================
 *
 * The factories above MINT an id, because a tool drawing something new needs
 * one. The source reader does not: a block says which object it belongs to, and
 * an object created from that block must carry THAT id or the block would stop
 * describing the object on the very next parse.
 *
 * Rather than a second table of factories, this builds through the same
 * `createGeometryObject`, then puts the block's id and name on the object and
 * gives it the block's style. The object shape, its defaults, its label and its
 * derived fields therefore stay the model's decision, in one place.
 */
function geometryObjectFromSource(type, geometry, { id, name, style, content, engineering, parentId } = {}) {
    if (!type) {
        return null;
    }

    const object = createGeometryObject(
        type,
        geometry,
        {
            name: name || undefined,
            engineering: engineering ? deepClone(engineering) : undefined,
            parentId,
            style: style ? { ...style } : undefined,

            /*
             * A FEATURE'S OWN NON-GEOMETRIC DATA, WHEN THE READER HAS IT. A
             * Flow Arrow's attachment is its model - which pipe, how far along
             * it, which way - and none of it is geometry or style. Without it a
             * block typed into Source would create an arrow with nowhere to be.
             */
            ...(content ? { content: { ...content } } : {})
        }
    );

    if (id) {
        object.id = String(id);
    }

    return object;
}

/*
 * THE TYPE NAME OF A PIPE ASSEMBLY, STATED HERE RATHER THAN IMPORTED.
 *
 * This module sits UNDER the fluids model - `pipe-assembly.js` imports it - so
 * importing the constant back would close a cycle. It is one string, and naming
 * it here keeps the label table self-contained.
 */
const PIPE_ASSEMBLY_TYPE_NAME = "pipe-assembly";

/*
 * The Flow Arrow's stored type, named here for the same reason the assembly's is:
 * the fluids model sits UNDER this module, so importing the constant back would
 * close a cycle.
 */
const FLOW_ARROW_TYPE_NAME = "flow-arrow";

function createGeometryObject(type, geometry, options = {}) {
  const generatedId = globalThis.crypto && typeof globalThis.crypto.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      /*
       * NO CRYPTO IN THIS RUNTIME, SO A STABLE-LOOKING ID IS MINTED HERE. It
       * must look like the uuid form the ids above use, so a consumer that
       * parses an id (a test, a URL, a log) sees the same shape either way.
       */
      : (() => {
            const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0");

            return `${hex()}${hex()}-${hex()}-${hex()}-${hex()}-${hex()}${hex()}${hex()}`;
        })();

    const typeLabel = {
        line: "Line",
        point: "Point",
        polyline: "Polyline",
        triangle: "Triangle",
        polygon: "Polygon",
        "freeform-polygon": "Freeform Polygon",
        circle: "Circle",
        arc: "Arc",
        rectangle: "Rectangle",

        /*
         * Statics features. Every one of these is a real,
         * separately selectable feature with its own
         * authoritative type, so it never collapses into a
         * generic Line, Point or generic Force.
         */
        particle: "Particle",
        "rigid-body": "Rigid Body",
        beam: "Beam",
        truss: "Truss",
        cable: "Cable",
        shaft: "Shaft",
        force: "Point Load",
        resultant: "Resultant",
        "force-components": "Force Components",

        /*
         * The three diagram types are separate FEATURES, not
         * one "Diagram" with a setting, so the Features panel
         * reads "SFD 1" rather than "Diagram 1" and the type
         * is visible without opening anything.
         */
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
        "coordinate-system-2d": "2D Coordinate System",
        /*
         * Named as FEATURES, not as measurements.
         *
         * A dimension is "Dimension 1" in the Features list
         * however it happens to be measured, because that list is
         * how a student finds a dimension to select, edit or
         * delete. Named after the measurement instead, a list of
         * them read as a column of "Horizontal"s with no way to
         * tell them apart.
         *
         * The measurement's own label is not lost: it is on the
         * dimension as it is drawn. A feature's NAME identifies
         * the feature; the measurement describes it.
         */
        dimension: "Dimension",
        annotation: "Annotation",

        /*
         * THE ANNOTATE FEATURES.
         *
         * One type, `annotate`, with a kind deciding the specifics - see
         * features/annotations/annotate-model.js for why one type rather
         * than eight. The NAME is per-kind so a Features list reads
         * "Note 1" and "Leader 2" rather than "Annotate 1" eight times;
         * `addObject` numbers duplicates within a kind through the same
         * naming pass every other feature uses.
         */
        annotate: "Annotation",

        /*
         * THE FLUIDS FLOW-PATH FEATURES.
         *
         * These are named by TYPE, and the type is now ONE thing: there is no
         * Pipe Route parent and no Pipe Segment child. A student scanning the
         * Features list reads the actual flat list -
         * "Pipe / Duct 1", "Elbow 1", "Pipe / Duct 2" -
         * rather than a hierarchy where three rows share one route name.
         *
         * The run name does not say pipe or duct, because the feature does not
         * have that distinction: Pipe / Duct is one feature type whose
         * cross-section SHAPE (circular or rectangular) is a property. The name
         * cannot disagree with what was drawn, because there is nothing to
         * disagree about.
         */
        "pipe-duct": "Pipe / Duct",
        elbow: "Elbow",

        /*
         * A JUNCTION IS NAMED FOR WHAT IT IS - a fitting joining three or more
         * branches. It sits in the same flat list as the runs and bends it joins,
         * so the Features list reads "Pipe / Duct 1", "Elbow 1", "Junction 1".
         */
        junction: "Junction",

        /*
         * AN ASSEMBLY IS A CONTAINER, NOT A DRAWN OBJECT. It is named here so
         * the Objects tab can label its parent row; it has no geometry, so
         * nothing draws or hit-tests it.
         */
        [PIPE_ASSEMBLY_TYPE_NAME]: "Pipe Assembly",

        /*
         * A FLOW ARROW IS NAMED FOR WHAT IT IS — a single directional mark on a
         * run. Multiple arrows share the "Flow Arrow" name and are numbered by
         * the same pass every other feature uses.
         *
         * The FREE flow arrow and the flow-direction annotation share this type
         * name: both are a directional arrow on the sheet. What distinguishes
         * them is their attachment model (a free span against a host pipe's
         * fraction), which is read where it matters.
         */
        [FLOW_ARROW_TYPE_NAME]: "Flow Arrow",

        /*
         * THE INLINE FITTINGS AND THE SCHEMATIC SYMBOLS.
         *
         * Each is its own feature type and its own row in the Objects and
         * Features lists, so a Pump is never filed under a generic shape. They
         * are named here for the same reason every other type is: the name is
         * the object's DEFAULT, and the same numbering pass gives "Pump 1",
         * "Pump 2".
         */
        "reducer-expander": "Reducer / Expander",
        "reservoir-tank": "Reservoir / Tank",
        pump: "Pump",
        valve: "Valve",
        "flow-meter": "Flow Meter",
        "fluid-level": "Fluid Level",
        "flow-direction-diagram": "Flow Direction",
        "flow-profile": "Flow Profile",
        "pressure-profile": "Pressure Profile",
        "section-plane": "Section Plane",

        /*
         * THE MATH / ANALYSIS OBJECTS.
         *
         * Each is its own feature type, so a Point, a Vector, a Function
         * Curve, a Coordinate Graph, an Equation, a Tangent / Normal and a
         * Slope Triangle are told apart in the Objects list, the Feature Tree
         * and the source - and each is numbered within its own kind.
         */
        "math-point": "Point",
        "math-vector": "Vector",
        "math-plot": "Graph",
        "math-equation": "Equation",
        "math-tangent": "Tangent",
        "math-slope-triangle": "Slope Triangle",

        /*
         * THE HEAT TRANSFER OBJECTS.
         *
         * Each is its own feature type, so a Thermal Region, a Wall / Slab and
         * a Heat Transfer Path are told apart in the Objects list, the Feature
         * Tree and the source - and each is numbered within its own kind by the
         * same naming pass every other feature uses.
         */
        "thermal-region": "Thermal Region",
        "wall-slab": "Wall / Slab",
        "composite-wall": "Composite Wall",
        fin: "Fin",
        "heat-path": "Heat Transfer Path",
        "thermal-arrow": "Thermal Transfer Arrow",
        "thermal-boundary": "Thermal Boundary",
        "thermal-contact": "Thermal Contact",
        "heat-source-sink": "Heat Source / Sink",
        "thermal-circuit-node": "Thermal Circuit Node",
        "thermal-circuit-element": "Thermal Circuit Element",
        "temperature-marker": "Temperature Marker",
        isotherm: "Isotherm",
        "control-volume": "Control Volume Boundary"
    }[type] || type;

    /*
     * AN ABSENT NAME FALLS BACK TO THE TYPE'S, AN EXPLICITLY EMPTY ONE STAYS
     * EMPTY. `""` is how a tool says "the student has not named this yet", and
     * the Features Name field must open blank rather than showing a type name
     * the student never typed.
     */
    const name = typeof options.name === "string" ? options.name : typeLabel;

    return {
        id: options.id || `${type}-${generatedId}`,
        name,
        type,
        geometry,
        style: createStyle(options.style),
        metadata: options.metadata || {},

        /*
         * A feature's own non-geometric data, kept whole.
         *
         * A dimension's references and placement, and an
         * annotation's text and source, are not geometry and are
         * not style - but they are the feature. This object
         * returns a fixed set of fields on purpose, so that a
         * caller cannot smuggle an unexpected one in; a feature
         * that needs more than the set has to be added here
         * rather than worked around.
         *
         * Copied rather than referenced, so that the feature
         * cannot be changed by writing to the model it came from,
         * and so that it survives a round trip through
         * serialisation with its own contents rather than a live
         * reference to something that will not be there.
         *
         * SPREAD ONTO THE FEATURE, not nested under `content`.
         *
         * The dimension and annotation models both read their own
         * fields straight off the feature - `dimension.sourceRefs`,
         * `annotation.placement`, `annotation.textMode` - because
         * a model is handed a feature and is entitled to ask it
         * what it is. Nesting those fields under `content` meant
         * every such lookup landed on undefined: a dimension could
         * not be measured or formatted and drew nothing, and an
         * annotation could not find its source feature or its own
         * position. Both stayed well-formed enough to select,
         * save and undo, which is what made the failure quiet.
         *
         * They are spread AFTER the fixed fields so that a
         * dimension or annotation really is the model, and the
         * fixed fields below cannot be overwritten by them.
         */
        ...(options.content
            ? deepClone(options.content)
            : {}),

        /*
         * A child records the feature it belongs to, so
         * a force snapped onto a Beam nests under it in
         * the Feature Tree. Undefined means unattached,
         * which is the normal case for a standalone
         * feature or a piece of plain geometry.
         */
        parentId:
            options.parentId ||
            undefined,

        engineering: options.engineering || undefined
    };
}

/*
 * A LOAD'S DRAWN HEIGHT, when the gesture that made it supplied one.
 *
 * `arrowLength` is how far the load's longest arrow reaches, in drawing units;
 * the intensities are its label values and only shape a varying load's taper
 * (see `loadArrowHeight` in load-profile.js). A load made without one is drawn
 * at its peak intensity, which is how every load looked before heights were
 * stored - so a factory call that does not know the height changes nothing.
 */
function drawnArrowLength(options) {
    const value = Math.abs(Number(options?.arrowLength));

    return Number.isFinite(value) && value > 1e-9 ? { arrowLength: value } : {};
}

/*
 * ============================================================
 * THE DEFAULT'S SIZE REACHES A NEW PIECE OF TEXT
 * ============================================================
 *
 * `styleDefaults.fontSize` is what the quick-access control sets when nothing
 * is selected - "the default for the next text". It has to be what the next text
 * is actually drawn at, or the control silently does nothing.
 *
 * The TOOL decides whether the object is text-bearing (it is asking for an
 * Annotate feature or a dimension), and the MODEL decides whether this object
 * carries the default: only one that would otherwise carry NO size takes it, so
 * a tool's own stated size - a table's auxiliary role, an explicit call-site
 * choice - is never overwritten.
 */


/**
 * THE SIZE A NEW PIECE OF TEXT IS DRAWN AT.
 *
 * ONE reading of the document's quick-access default, so every text-bearing
 * factory (an annotate of any kind, a dimension, a math equation) starts at the
 * SAME size the control shows with nothing selected - and a restored object
 * with no size takes the same one. `fallback` is the factory's own role default
 * for the types whose size is not the student's to set.
 */
function styleDefaultFontSize(document, fallback = null) {
    const wanted = Number(document?.styleDefaults?.fontSize);

    if (document && Array.isArray(document.objects) && Number.isFinite(wanted) && wanted > 0) {
        return Math.min(96, Math.max(8, wanted));
    }

    return fallback;
}

/* The feature types that carry canvas text, and so take the default size. */
const TEXT_DEFAULT_TYPES = Object.freeze(["annotate", "dimension", "math-equation"]);

const geometryFactories = {
    line: (start, end, options) =>
        createGeometryObject(
            "line",
            { start, end },
            options
        ),

    point: (position, options) =>
        createGeometryObject(
            "point",
            { position },
            options
        ),

    polyline: (points, options) =>
        createGeometryObject(
            "polyline",
            { points },
            options
        ),

    /*
     * A triangle is one feature. Its geometry keeps
     * the three corner points, closed back to the
     * first point, so it stays a single selectable
     * and editable object.
     */
    triangle: (points, options) =>
        createGeometryObject(
            "triangle",
            {
                points,

                closed: true
            },
            options
        ),

    circle: (center, radius, options) =>
        createGeometryObject(
            "circle",
            { center, radius },
            options
        ),

    arc: (center, radius, startAngle, endAngle, options) =>
        createGeometryObject(
            "arc",
            {
                center,
                radius,
                startAngle,
                endAngle
            },
            options
        ),

    rectangle: (position, width, height, rotation = 0, options) =>
        createGeometryObject(
            "rectangle",
            {
                position,
                width,
                height,
                rotation
            },
            options
        ),

    /*
     * A regular polygon is stored as its defining
     * parameters: centre, radius, rotation and side
     * count. The vertices are always derived from
     * these, so the canvas preview, the committed
     * geometry and the Features panel all read and
     * write one authoritative model.
     */
    polygon: (center, radius, sides, rotation = 0, options) =>
        createGeometryObject(
            "polygon",
            {
                center,
                radius,
                sides,
                rotation
            },
            options
        ),

    /*
     * A Freeform Polygon is an irregular closed polygon, so its geometry is the
     * ordered vertex list itself - there is no centre or radius to derive it
     * from. It is a separate type from `polygon` rather than the same type with
     * a flag, because the two are different objects to the student: a regular
     * polygon has a side count and stays regular when it is reshaped, whereas a
     * freeform polygon's vertices move independently. Keeping them apart is
     * what stops a vertex edit from being applied to a regular polygon.
     */
    "freeform-polygon": (points, options) =>
        createGeometryObject(
            "freeform-polygon",
            {
                points,
                closed: true
            },
            options
        ),

    /*
     * Statics features.
     *
     * A point force is a force applied at one location on
     * a body: an arrow from its point of application, with
     * a magnitude in newtons and a direction in degrees. It
     * is one coherent feature with its own type.
     */
    force: (start, end, options) =>
        createGeometryObject(
            "force",
            {
                start,
                end,
                position: start,
                magnitude: Math.hypot(
                    end.x - start.x,
                    end.y - start.y
                ),
                angle:
                    Math.atan2(
                        end.y - start.y,
                        end.x - start.x
                    ) * 180 / Math.PI
            },

            /*
             * NO LINE WEIGHT IS SET HERE.
             *
             * This factory used to force a force to 2, arguing
             * that a symbol needs more presence than an outline.
             * That put the default thickness of a Point Force at a
             * different number from the default thickness of every
             * other feature, so a force could never be compared
             * with a line and neither was wrong - and because it
             * was applied as a default it was ALSO applied over
             * the top of a width the student or the tool had
             * already chosen, silently discarding it.
             *
             * A force that needs more presence is expressed by
             * setting a line weight, which every feature has and
             * which the Features panel exposes for all of them.
             * A default that quietly disagrees with the rest of
             * the sheet is not a kindness, and one that overrides
             * an explicit choice is a fault.
             *
             * So the options are passed through untouched and the
             * force is drawn at whatever weight was asked for -
             * the same weight a Line would get.
             */
            options
        ),

    forceFromMagnitude: (position, magnitude, angleDegrees, options) => {
        const radians =
            angleDegrees * Math.PI / 180;
        const end = {
            x: position.x + magnitude * Math.cos(radians),
            y: position.y + magnitude * Math.sin(radians)
        };

        return geometryFactories.force(
            position,
            end,
            options
        );
    },

    /*
     * A particle is an idealised body: a point with no
     * size and no rotation. It reuses point geometry
     * internally but keeps its own feature type so the
     * Features panel identifies it correctly.
     */
    particle: (position, options) =>
        createGeometryObject(
            "particle",
            { position },
            options
        ),

    /*
     * A rigid body is a rectangle with size, position and
     * rotation. It reuses the rectangle geometry shape
     * but keeps its own feature type, so it stays one
     * coherent body rather than four separate lines.
     */
    "rigid-body": (position, width, height, options) =>
        createGeometryObject(
            "rigid-body",
            {
                position,
                width,
                height,
                rotation: 0
            },
            options
        ),

    /*
     * Slender structural members: beam, truss, cable and
     * shaft.
     *
     * Each is one coherent feature defined by its two end
     * points, so they share the same shape while keeping
     * their own feature type and their own engineering
     * properties. They are not generic lines with a label
     * attached.
     */
    beam: (start, end, options) =>
        createGeometryObject(
            "beam",
            {
                start,
                end,
                depth: 6
            },
            options
        ),

    /*
     * A truss is one coherent feature: a pin-jointed
     * member span. The panels its renderer draws are
     * visual output, not separate selectable members.
     */
    truss: (start, end, options) =>
        createGeometryObject(
            "truss",
            {
                start,
                end,
                panels: 4
            },
            options
        ),

    cable: (start, end, options) =>
        createGeometryObject(
            "cable",
            {
                start,
                end,
                tension: 0
            },
            options
        ),

    shaft: (start, end, options) =>
        createGeometryObject(
            "shaft",
            {
                start,
                end,
                diameter: 20,
                torque: 0
            },
            options
        ),

    /*
     * Support symbols. Each variant keeps its own feature
     * type so the renderer can draw the right engineering
     * symbol and the panel can name it correctly.
     */
    /*
     * THE SUPPORTS.
     *
     * `position` is where the SYMBOL is drawn, which is outside
     * the body; where it is ATTACHED is carried separately on the
     * geometry, in the body's own frame, by whoever creates it.
     *
     * That separation is the whole of how a support works, and
     * putting it in the factory rather than in the renderer is
     * deliberate: the attachment is part of what the feature IS,
     * so it has to be saved, undone and redone with it. Deriving
     * it at draw time would make a reloaded support depend on the
     * renderer still being asked the same question, and a support
     * moved along its beam would be unable to remember where on
     * the beam it had been.
     *
     * `flipped` is which side of the body the symbol is on. It is
     * false for a new support because the default is the
     * conventional one - underneath a level beam - and it is the
     * only thing the Flip control changes.
     */
    "pin-support": (position, options) =>
        createGeometryObject(
            "pin-support",
            {
                position,
                orientation: 0,
                flipped: false,
                attachment: seedSupportAttachment(position)
            },
            options
        ),

    "roller-support": (position, options) =>
        createGeometryObject(
            "roller-support",
            {
                position,
                orientation: 0,
                flipped: false,
                attachment: seedSupportAttachment(position)
            },
            options
        ),

    "fixed-support": (position, options) =>
        createGeometryObject(
            "fixed-support",
            {
                position,
                orientation: 0,
                flipped: false,
                attachment: seedSupportAttachment(position)
            },
            options
        ),

    "smooth-support": (position, options) =>
        createGeometryObject(
            "smooth-support",
            {
                position,
                orientation: 0,
                flipped: false,
                attachment: seedSupportAttachment(position)
            },
            options
        ),

    /*
     * Connection symbols. Each keeps its own type so the
     * pin, fixed and slider joints render distinctly.
     */
    "pin-connection": (start, end, options) =>
        createGeometryObject(
            "pin-connection",
            { start, end },
            options
        ),

    "fixed-connection": (start, end, options) =>
        createGeometryObject(
            "fixed-connection",
            { start, end },
            options
        ),

    "slider-connection": (start, end, options) =>
        createGeometryObject(
            "slider-connection",
            { start, end },
            options
        ),

    /*
     * A varying distributed load carries an intensity at
     * each end, so it can describe a triangular or
     * trapezoidal distribution without extra geometry.
     * The arrows its renderer draws are visual output of
     * this one feature, not separate selectable features.
     */
    "varying-load": (start, end, startIntensity, endIntensity, options) =>
        createGeometryObject(
            "varying-load",
            {
                start,
                end,
                startIntensity,
                endIntensity,

                /*
                 * ONE UNIT FOR THE WHOLE PROFILE. Every point of a varying
                 * load is stated in the same unit, so it lives on the
                 * geometry rather than on each point - a profile whose points
                 * disagreed about their units could not be drawn on one axis.
                 */
                loadUnit:
                    options?.loadUnit ??
                    "kN/m",

                ...drawnArrowLength(options)
            },
            options
        ),

    /*
     * A distributed load is ONE continuous feature: a body, a
     * single force direction for the whole of it, and a small
     * set of magnitude-defining points along that body. The row
     * of arrows is the renderer sampling the profile between
     * those points, so editing one of them reshapes the field
     * instead of editing one force out of many.
     *
     * `direction` is stored in degrees and shared by every
     * arrow, which is what makes them parallel by construction
     * rather than by the renderer remembering to keep them so.
     */
    load: (start, end, intensity, options) =>
        createGeometryObject(
            "load",
            {
                start,
                end,
                intensity,

                direction:
                    options?.direction ??
                    -90,

                interval: 20,

                /*
                 * THE UNIT THE MAGNITUDE IS STATED IN. kN/m is the drawing's
                 * long-standing unit and the default; the student may switch
                 * the load to N/mm, which is the same physical quantity.
                 */
                loadUnit:
                    options?.loadUnit ??
                    "kN/m",

                points: [
                    {
                        t: 0,
                        magnitude: intensity
                    },
                    {
                        t: 1,
                        magnitude: intensity
                    }
                ],

                ...drawnArrowLength(options)
            },
            options
        ),

    /*
     * AN APPLIED MOMENT IS A ROTATIONAL ACTION AT A POINT.
     *
     * Every part of it is a separate, named fact, and the names
     * matter as much as the values:
     *
     *   position       WHERE it acts. The clicked or snapped point,
     *                 and never anything else - not the body's
     *                 centre, not its nearest end, not a tidier
     *                 spot. Where the student pointed is the
     *                 answer.
     *   magnitude      HOW MUCH. Engineering data, in N-m, and
     *                 wholly independent of how big the symbol is
     *                 drawn.
     *   direction      WHICH WAY it turns, as "CCW" or "CW".
     *   unit           the engineering unit, kept on the feature
     *                 rather than assumed from the document.
     *   arrowType      the head's SHAPE, which is a presentation
     *                 choice like a line width.
     *   arrowSize      the head's size, scaled from the line width
     *                 unless the student overrides it.
     *   arcRadius      how large the curved arrow is DRAWN.
     *
     * DIRECTION IS A WORD, NOT A BOOLEAN.
     *
     * It used to be a `clockwise` flag, and a flag cannot be read:
     * `clockwise: false` leaves the reader working out that the
     * moment is anticlockwise. Worse, it is easy to invert - every
     * place that read it had to remember which way round it was,
     * and one that did not drew the arrow the wrong way round
     * while still being called "correct". A value that names its
     * own meaning removes both problems, and it is the value a
     * saved file and a Features panel can both show.
     *
     * The flag is still accepted below for files saved before
     * this, so an older drawing keeps the direction it was drawn
     * with.
     */
    moment: (
        position,
        magnitude,
        direction,
        options
    ) => {
        const geometry = {
            position,

            /*
             * The direction, normalised. A Moment is
             * anticlockwise unless something says otherwise, and
             * anything that is not recognisably "CW" is treated as
             * anticlockwise rather than being stored verbatim -
             * a direction nobody can read is worse than one that is
             * merely a default.
             */
            direction:
                String(direction) === "CW"
                    ? "CW"
                    : "CCW",

            magnitude: Number(magnitude) || 0,

            /*
             * The engineering unit, stored rather than assumed.
             * A drawing can mix N-m and kN-m, and a moment whose
             * unit is only in the document settings cannot be
             * re-labelled when the document's units change.
             *
             * THE MIDDLE DOT IS A REAL CHARACTER, not the two-character
             * escape `\\u00B7`. It was written as a doubled escape, which
             * stored a literal backslash-u-B-7 in the unit; every reader
             * that puts a unit into LaTeX then emitted `\u00B7`, which TeX
             * rejects - and because a compile is all-or-nothing, ONE moment
             * on the sheet made the whole picture fail to render.
             */
            unit: "N\u00B7m"
        };

        /*
         * THE RADIUS IS NEVER DERIVED FROM THE MAGNITUDE.
         *
         * It is left unset here, which is the point: a moment that
         * was never resized stores nothing, and the renderer falls
         * back to the shared default. A magnitude of 500 and one
         * of 5 are the same size on the drawing, because a drawing
         * shows which way something turns rather than how hard -
         * and a symbol that grew with its value would be claiming
         * an engineering meaning it does not have.
         */
        return createGeometryObject(
            "moment",
            geometry,
            options
        );
    },

    /*
     * A generic connection link, kept so older saved
     * drawings still load. New connections are created as
     * the specific pin, fixed or slider type.
     */
    connection: (start, end, options) =>
        createGeometryObject(
            "connection",
            {
                start,
                end,
                reaction: 0
            },
            options
        ),

    /*
     * A 2D COORDINATE SYSTEM.
     *
     * One object carrying an origin and four axis arms. The arms are stored
     * as positive/negative lengths on each axis rather than as a single
     * radius, so a side can be extended on its own - which is what the
     * Features tab and the handle layer both rely on.
     *
     * A `rotation` turns the whole cross about its origin. A system drawn
     * with a drag stores the angle its X arm points in, so the axes can be
     * placed at any attitude; a system placed without one carries a rotation
     * of 0 and is drawn exactly as before.
     */
    coordinateSystem2D: (origin, options = {}) => {
        const xAxisLength = Number.isFinite(options.xAxisLength)
            ? options.xAxisLength
            : 25;

        const yAxisLength = Number.isFinite(options.yAxisLength)
            ? options.yAxisLength
            : xAxisLength;

        return createGeometryObject(
            "coordinate-system-2d",
            {
                origin,
                xAxisLength,
                yAxisLength,

                xPositiveLength: Number.isFinite(
                    options.xPositiveLength
                )
                    ? options.xPositiveLength
                    : xAxisLength,

                xNegativeLength: Number.isFinite(
                    options.xNegativeLength
                )
                    ? options.xNegativeLength
                    : 0,

                yPositiveLength: Number.isFinite(
                    options.yPositiveLength
                )
                    ? options.yPositiveLength
                    : yAxisLength,

                yNegativeLength: Number.isFinite(
                    options.yNegativeLength
                )
                    ? options.yNegativeLength
                    : 0,

                rotation: Number.isFinite(options.rotation)
                    ? options.rotation
                    : 0
            },
            options
        );
    },

    /*
     * A dimension and an annotation, as ordinary features.
     *
     * Both go through the feature factories rather than being
     * built inline, so they are named, numbered, selected,
     * deleted and undone by exactly the same code as every other
     * feature. A dimension is a feature on a drawing, not a
     * decoration painted over one.
     *
     * The models are reached by name rather than captured,
     * because drawing-state loads before them. A direct reference
     * would make the load order something that could be got
     * wrong, and getting it wrong would throw at creation time
     * and take the drawing down with it.
     */
    /*
     * A RESULTANT and a FORCE COMPONENTS ANALYSIS.
     *
     * Both are real features rather than answers printed in the status
     * line, because each one carries engineering information that has to be
     * LABELLED: a resultant states its magnitude and direction, and the
     * component analysis states Fx and Fy. Before these existed the
     * annotation kinds for them were correct but had nothing to attach to,

     * so a student could not put "R = 250 N" on the drawing at all.

     *
     * The geometry is deliberately the same shape a Point Force uses -

     * a start, an end, and the magnitude and angle they imply - so the

     * annotation layer, the measurement layer and the renderer can all

     * read them without a special case per kind.

     *
     * What they are NOT is a calculation about the drawing. The resultant

     * tool decides where to place the arrow from the forces the student

     * selected; it does not work out reactions or equilibrium, because the

     * student does that. The values stored are what the student states.

     */
    resultant: (start, end, options) =>
        createGeometryObject(
            "resultant",
            {
                start,
                end,
                position: start,
                magnitude: Math.hypot(
                    end.x - start.x,
                    end.y - start.y
                ),
                angle:
                    Math.atan2(
                        end.y - start.y,
                        end.x - start.x
                    ) * 180 / Math.PI
            },
            options
        ),

    "force-components": (start, end, options) =>
        createGeometryObject(
            "force-components",
            {
                start,
                end,
                position: start,
                magnitude: Math.hypot(
                    end.x - start.x,
                    end.y - start.y
                ),
                angle:
                    Math.atan2(
                        end.y - start.y,
                        end.x - start.x
                    ) * 180 / Math.PI
            },
            options
        ),

            /*
             * ========================================================
             * ANALYSIS DIAGRAM TEMPLATES
             * ========================================================
             *
             * A SHEAR FORCE DIAGRAM, a BENDING MOMENT DIAGRAM and an
             * AXIAL FORCE DIAGRAM are each created here as ONE
             * semantic feature, not as a pile of lines and points.
             *
             * They are TEMPLATES, and that is the whole point. DAETUM
             * draws the frame - a zero axis to measure against, a
             * region to draw in, and the source beam's span where there
             * is one - and the student draws the diagram itself with the
             * ordinary Line and Arc tools. Nothing here computes a shear
             * value, a bending moment, an axial force, a sign or a
             * curve. These tools organise and document the student's own
             * reasoning; solving it for them would remove the only thing
             * the exercise is for.
             *
             * One object each, because that is what one is on the
             * drawing: a student has an SFD, not four hundred lines.
             * Being a single feature is what lets it be selected, moved,
             * named, saved and undone as the single thing it appears to
             * be, and it is why the Features panel reads "SFD 1"
             * instead of a list of anonymous segments.
             *
             * Three named factories rather than one parameterised by a
             * flag, because they are genuinely different documents: they
             * are told apart by name, icon, heading and tint, and folding
             * them together would push that difference into every branch
             * that reads them.
             */

            /*
             * The shape all three share.
             *
             * `diagramType` is the identity. It drives the label, the
             * icon, the tint and the Features-panel entry, so the three
             * are distinguishable at a glance without a heading drawn
             * on the sheet.
             */
            "analysis-diagram": (
                diagramType,
                start,
                end,
                options
            ) =>
                createGeometryObject(
                    "analysis-diagram",
                    {
                        start,
                        end,
                        diagramType,

                        /*
                         * The zero axis is the line the student
                         * measures against, and it is part of the
                         * TEMPLATE rather than a Line feature of its
                         * own.
                         *
                         * A zero axis is a reference, not a piece of
                         * the drawing. It must not be selectable, must
                         * not be dragged away, and must not appear in
                         * the Features list as geometry the student
                         * created. Anything that could accidentally
                         * disturb it would be a fault, so the renderer
                         * draws it from this span and it cannot be
                         * picked up at all.
                         */
                        zeroAxis: {
                            from: { ...start },
                            to: { ...end }
                        },

                        /*
                         * The region the solution is drawn in. A
                         * height, given to the renderer to suggest the
                         * frame without imposing a shape on it: the
                         * student may draw far above or below this and
                         * nothing constrains them to it.
                         */
                        drawingHeight:
                            options?.drawingHeight ??
                            90,

                        /*
                         * Reference positions carried from the source
                         * beam, where the diagram was made from one.
                         *
                         * These are the only things transferred, and
                         * they are positions the student can already
                         * see: the ends of the span, where a support
                         * sits, where a load is applied. Transferring
                         * them saves redrawing the stations.
                         *
                         * Shear jumps, magnitudes, slopes, curve shape
                         * and sign are deliberately excluded. Those are
                         * the solution, and nothing here may produce
                         * one.
                         */
                        referencePositions:
                            options
                                ?.referencePositions ??
                            [],

                        /*
                         * The feature is NAMED as the diagram it is,
                         * so the Features panel and the Feature Tree
                         * read "SFD 1" rather than exposing the shared
                         * "analysis-diagram" type to the student.
                         *
                         * The type stays shared - one renderer, one
                         * hit test, one persistence path for all three -
                         * but the shared type is an implementation
                         * detail and should never be the thing the
                         * student sees. A separate name per feature
                         * keeps the three distinguishable in every list
                         * without branching each of them on a flag.
                         *
                         * The number is supplied by the CALLER, which
                         * counts features of this diagram's own kind.
                         * Counting here would be wrong: it would count
                         * every object on the sheet, so a second SFD
                         * made after a Beam and a truss would arrive as
                         * "SFD 4" and the student would be left
                         * wondering where three diagrams had gone.
                         */

                        /*
                         * Subordinate on purpose: a template that
                         * competes with the geometry drawn on it
                         * defeats its own purpose, so the background is
                         * a faint tint and is never selectable.
                         */
                        backgroundVisible: true
                    },
                    {
                        ...options,

                        /*
                         * The feature's NAME goes here, not in
                         * the geometry, because that is where
                         * createGeometryObject reads it from.
                         * A name placed in the geometry object is
                         * silently ignored and the feature falls
                         * back to its raw type - so the panel
                         * would read "analysis-diagram" and the
                         * student would see the implementation's
                         * type instead of the diagram they made.
                         *
                         * The number is supplied by the CALLER,
                         * which counts features of this kind.
                         * Counting every object instead would make
                         * the second SFD on a sheet that already
                         * has a Beam and a truss arrive as
                         * "SFD 4", and the student would be left
                         * wondering where three diagrams went.
                         */
                        name:
                            options?.name ??
                            diagramType
                    }
                ),

            "shear-force-diagram": (start, end, options) =>
                geometryFactories["analysis-diagram"](
                    "sfd",
                    start,
                    end,
                    options
                ),

            "bending-moment-diagram": (start, end, options) =>
                geometryFactories["analysis-diagram"](
                    "bmd",
                    start,
                    end,
                    options
                ),

            "axial-force-diagram": (start, end, options) =>
                geometryFactories["analysis-diagram"](
                    "afd",
                    start,
                    end,
                    options
                ),

               dimension: (options = {}) => {
        const created =
            enggDimensionModel
                .createDimension(options);

        return createGeometryObject(
            "dimension",
            {},

            /*
             * The measurement is carried through `content`, which
             * createGeometryObject spreads onto the feature itself.
             * It has to arrive that way: the dimension model reads
             * `dimension.sourceRefs` and `dimension.placement`
             * directly, so a feature that hid them one level down
             * could not be measured, formatted or drawn.
             *
             * Only the identity is passed alongside it. The NAME is
             * left to addObject, which derives it from the
             * feature's type and numbers it - so dimensions read as
             * "Dimension 1", "Dimension 2" in the Features list
             * however they are measured.
             *
             * Passing the model's own name bypassed that, and the
             * model's name is the measurement's label, which is
             * right for a panel heading and wrong for a feature
             * identity: a student looking for their dimension in
             * the list would have found a column of
             * "Horizontal"s and "Vertical"s.
             */
            {
                id: created.id,
                ...(options.name ? {name:options.name} : {}),

                /*
                 * THE DIMENSION'S OWN TEXT STYLE TRAVELS WITH IT.
                 *
                 * The model decides what a NEW dimension's type is (the
                 * secondary canvas role, 14 px, with the student's own overrides
                 * applied), and `createGeometryObject` would otherwise give the
                 * feature the generic `createStyle` - so the model's decision
                 * never reached the sheet and every dimension silently took the
                 * brush defaults instead.
                 */
                style: created.style,
                content: {
                    dimensionType:
                        created.dimensionType,
                    sourceRefs:
                        created.sourceRefs,
                    placement:
                        created.placement,
                    label: created.label,
                    dimensionKind: created.dimensionKind,
                    mode: created.mode,
                    content: created.content,
                    drivingValue: created.drivingValue,
                    orientation:
                        created.orientation,
                    resolved:
                        created.resolved
                }
            }
        );
    },

    annotation: (options = {}) => {
        const created =
            enggAnnotationModel
                .createAnnotation(options);

        return createGeometryObject(
            "annotation",
            {},

            /*
             * Carried through `content` and spread onto the
             * feature, for the same reason as a dimension's
             * measurement: the annotation model reads
             * `annotation.textMode`, `annotation.sourceFeatureId`
             * and `annotation.placement` off the feature itself.
             *
             * These four are deliberately not folded together.
             * The link to the source feature, the text the label
             * currently shows, where the student has put the box,
             * and whether that position was their choice are four
             * separate facts. Keeping them apart is what lets the
             * student move the text box anywhere on the sheet
             * while it goes on updating from its feature.
             */
            {
                id: created.id,
                content: {
                    annotationKind:
                        created.annotationKind,
                    textMode: created.textMode,
                    text: created.text,
                    sourceFeatureId:
                        created.sourceFeatureId,
                    anchorRef:
                        created.anchorRef,
                    placement:
                        created.placement,
                    placementMode:
                        created.placementMode,
                    leader: created.leader,
                    visible: created.visible,
                    unresolved:
                        created.unresolved ??
                        false
                }
            }
        );
    },

    /*
     * THE ANNOTATE FEATURES: notes, labels, leaders, callouts, arrows,
     * symbols, tolerances and tables.
     *
     * ONE factory for all eight, because they are one type. The kind lives
     * in `content.annotateKind` and the specifics - a tolerance's mode and
     * values, a table's grid, a symbol's id - live in `content.geometry`,
     * which `createGeometryObject` copies verbatim on the way onto the
     * feature and `cloneFeatureForSave` copies on the way into a file.
     *
     * The geometric data is therefore REAL geometry on the feature, not a
     * borrowed field: it moves with the drawing, survives zoom and Fit, and
     * serialises without any special case in the save or load path.
     */
    annotate: (options = {}) => {
        /*
         * THE QUICK-ACCESS DEFAULT IS APPLIED TO THE CREATED OBJECT, before it
         * becomes a feature - so a note drawn after the student set a 20 px
         * default is a 20 px note. A tool that stated a size of its own (a
         * table's auxiliary role, an explicit call-site choice) keeps it.
         */
        const requested = applyStyleDefaultFontSize(options.document, options);

        const created =
            enggAnnotate.createAnnotate(requested);

        const feature = createGeometryObject(
            "annotate",
            created.geometry,
            {
                id: created.id,

                /*
                 * NAMED BY ITS KIND, so a Features list reads "Note 1",
                 * "Leader 2", "Table 1" rather than "Annotation 1" eight
                 * times. `addObject` numbers duplicates within a name through
                 * the same pass every other feature uses, so two notes become
                 * Note 1 and Note 2 without any numbering logic here.
                 */
                name: created.name,
                style: created.style,
                content: {
                    annotateKind: created.annotateKind,
                    text: created.text,
                    targetFeatureId: created.targetFeatureId,
                    ...(created.anchorRef ? {anchorRef:created.anchorRef} : {}),
                    visible: created.visible
                }
            }
        );

        return feature;
    }
};

/*
 * ============================================================
 * A NEW TEXT OBJECT TAKES THE QUICK-ACCESS DEFAULT
 * ============================================================
 *
 * `styleDefaults.fontSize` is what the quick-access control sets when nothing
 * is selected - "the default for the next text". This is where it reaches the
 * object being created.
 *
 * `document` IS RECOGNISED BY WHAT IT HOLDS. `geometryFactories.annotate` is
 * called in two shapes: the editor passes the drawing state itself, and a
 * lower-level caller passes only the annotate options. A document has an
 * `objects` list and an annotate options object does not, so the factory keeps
 * its public signature and neither caller has to change.
 *
 * ONLY AN OBJECT WITH NO SIZE OF ITS OWN TAKES IT, so a tool's intentional
 * secondary role (a table's cells, a dimension's starting size) is never
 * overwritten by a note's default - and a size the tool states explicitly wins.
 *
 * The object is returned UNCHANGED when it is not a text object or when no
 * default has been set, so a caller can apply this unconditionally.
 */
function applyStyleDefaultFontSize(document, object) {
    if (!document || !object) {
        return object;
    }

    /*
     * THE DOCUMENT IS RECOGNISED BY WHAT IT HOLDS - an `objects` list - so a
     * lower-level caller with no document simply gets its options back.
     */
    if (!Array.isArray(document.objects)) {
        return object;
    }

    /* An annotate FACTORY is creating one - every kind of it carries text. */
    const textBearing =
        object.kind !== undefined ||
        TEXT_DEFAULT_TYPES.includes(object.type);

    if (!textBearing) {
        return object;
    }

    /*
     * THE FACTORY'S OWN STYLE IS PASSED THROUGH `style`. A tool that stated a
     * size of its own in `style` keeps it; an annotate factory passes no style
     * (`options.style` is undefined here), so it takes the default.
     */
    const style = object.style || {};

    if (Number(style.fontSize) > 0 || Number(style.labelSize) > 0) {
        return object;
    }

    /*
     * A TABLE'S CELLS ARE THE ONE INTENTIONAL SECONDARY ROLE. Its own size is
     * the system's auxiliary value, so the DEFAULT - which is what a note is
     * drawn at - must not turn a grid of numbers into 20 px headings.
     */
    if (object.kind === "table") {
        return object;
    }

    const wanted = styleDefaultFontSize(document);

    if (!Number.isFinite(wanted) || wanted <= 0) {
        return object;
    }

    return {
        ...object,
        style: {
            ...style,
            fontSize: wanted,
        },
    };
}

/*
 * A fresh identity for a pasted copy.
 *
 * addObject only renames a feature; the identity is minted
 * when a feature is first created. A copy is created by
 * cloning rather than by running the factory, so it needs an
 * identity of its own here, or it would arrive with none and
 * could not be selected, found in the tree or referenced.
 *
 * The original's id is deliberately not reused: two features
 * sharing one would make the copy impossible to tell from the
 * thing it was copied from.
 */
function newFeatureId(
    type
) {
    const generated =
        globalThis.crypto &&
        typeof globalThis.crypto.randomUUID ===
            "function"
            ? globalThis.crypto.randomUUID()
            : `${Date.now()}-${Math.random()
                    .toString(16)
                    .slice(2)}`;

    return `${type}-${generated}`;
}

/*
 * Add a feature to the document, and return THE OBJECT THAT WAS STORED.
 *
 * RETURNING THE STORED OBJECT IS THE POINT OF THIS CHANGE, and it fixes a
 * trap that had already caught two features.
 *
 * The naming branch below builds `{ ...object, name }` - a SHALLOW COPY - and
 * pushes THAT. So a caller who kept the object it passed in was holding a
 * reference to something NOT in the document: every later write to it, however
 * correct, changed nothing on the sheet. A Moment's magnitude popup wrote
 * `unknownValues` onto the copy, and the panel went on showing the placeholder.
 *
 * The two branches also used to return DIFFERENT KINDS of thing - the copy in
 * one, and an id string in the other - so a caller could not rely on either.
 * They now both return the stored object, which carries its `id`, so an
 * existing `const id = addObject(...)` still works.
 */
function addObject(state, object) {
    /*
     * AN UNNAMED OBJECT IS STILL AN OBJECT, AND ITS ID IS WHAT MATTERS.
     *
     * The Name field starts EMPTY for every object whose name the student has
     * not supplied, and an empty name is stored as the empty string - the
     * numbering below is for features that carry a type name and are told apart
     * by it. An object with no name is told apart by its `id`, which is minted
     * here exactly as it is for every other insertion.
     */
    if (typeof object.name === "string" && object.name.trim() === "") {
        if (!object.id) object.id = newFeatureId(object.type);

        state.objects.push(object);

        return object;
    }

    // Every insertion needs an identity, including a clipboard copy whose
    // requested name is still available and takes the early return below.
    if (!object.id) object.id = newFeatureId(object.type);

    const baseName =
        object.name.match(/\d+$/)
            ? object.name.replace(
                  /\d+$/,
                  ""
              ).trim()
            : object.name;

    const nameIndex =
        state.objects.filter(
            candidate =>
                candidate.type === object.type
        ).length + 1;

    /*
     * A NAME THE CALLER ASKED FOR SPECIFICALLY IS USED AS GIVEN.
     *
     * Everything below numbers features by their TYPE, because
     * that is right for almost every feature: two rectangles
     * are "Rectangle 1" and "Rectangle 2" whichever way round
     * they were added, and a pasted copy never arrives as a
     * second "Rectangle 1".
     *
     * It is not right when one type covers several genuinely
     * different features. The three analysis diagrams share
     * the "analysis-diagram" type - deliberately, so they get
     * one renderer, one hit test and one persistence path - so
     * numbering by type made an SFD, a BMD and an AFD read
     * "SFD 1", "SFD 2", "SFD 3". The student sees three
     * different diagrams carrying three different names, and
     * the type-based numbering has quietly thrown that away.
     *
     * A caller that has already worked out the name it wants -
     * because it counts a real category, not a storage type -
     * therefore gets exactly that name.
     *
     * The name must still not CLASH. A repeated name is left to
     * the numbering below, so two features of the same kind are
     * never both called "SFD 1"; only a name that is free is
     * honoured. The check is on the name and not the type, so
     * a genuine collision anywhere on the sheet is caught.
     */
    const requestedName =
        typeof object.name === "string" &&
        object.name.trim() !== "" &&
        !state.objects.some(
            candidate =>
                candidate.name === object.name
        );

    if (requestedName) {
        /*
         * A SHALLOW COPY, but it is the copy that is STORED and RETURNED - so
         * a caller's reference is the document's object rather than a stray
         * one the naming step left behind.
         */
        const named = {
            ...object,
            name: object.name
        };

        state.objects.push(named);

        return named;
    }

    /*
     * Every feature of a type is numbered in order, so a
     * pasted copy is "Rectangle 2" rather than a second
     * "Rectangle 1". The name of the feature being added is
     * never trusted to already carry the right number,
     * because a copy necessarily carries the number it was
     * copied from.
     */
    object.name = `${baseName} ${nameIndex}`;

    /*
     * A feature cloned by the clipboard arrives without an
     * identity, because it was copied rather than created.
     * One is minted here so the copy is a first-class feature:
     * selectable, listed in the tree, and independent of the
     * feature it was copied from.
     */
    if (!object.id) {
        object.id = newFeatureId(
            object.type
        );
    }

    state.objects.push(object);

    return object;
}
function removeObject(state, objectId) {
    state.objects = state.objects.filter(
        object => object.id !== objectId
    );

    state.selection.selectedObjectIds =
        state.selection.selectedObjectIds.filter(
            id => id !== objectId
        );
}

/*
 * ========================================================
 * DELETING SOMETHING DELETES WHAT DEPENDS ON IT
 * ========================================================
 *
 * The parent relationship is not a tree the Feature Tree draws and
 * nothing more - it is a statement that the child has no meaning
 * without the parent. A support with no member is not a support, it is
 * an arrowhead in empty space; a diagram with no span has no x-axis to
 * put an x (m) label on.
 *
 * So deleting a Beam removes its supports, loads, moments, connections
 * and diagrams, and deleting a support removes whatever it in turn
 * carried. What was left standing before was the reason a deleted
 * diagram kept drawing its axes: not a node the renderer failed to
 * clear, but a FEATURE that was still in the document with nothing
 * behind it.
 *
 * ONE PASS, BOTTOM-UP, AND NOT A LOOP.
 *
 * The descendants are collected first and the list is filtered once.
 * Iterating until nothing changed would be simpler to write and would
 * hang on a file whose parentId fields had somehow formed a cycle -
 * which is the sort of corruption a partially-written save produces,
 * and the one moment where hanging is least acceptable. Collecting
 * cannot loop at all.
 *
 * THE SELECTION AND THE HOVER CLEAR TOO.
 *
 * Leaving a deleted child's id in `selectedObjectIds` produces a
 * selection pointing at nothing, which the panel then renders as an
 * empty property page and the next click has to dig out of.
 */
function removeObjectsAndDescendants(
    state,
    ids
) {
    const roots = ids instanceof Set
        ? [...ids]
        : Array.isArray(ids)
            ? [...ids]
            : ids
                ? [ids]
                : [];

    if (!roots.length) {
        return [];
    }

    /*
     * A parent index, so "who depends on this" is one lookup rather
     * than a scan per level. Rebuilt from the CURRENT list only, so a
     * parentId naming a feature that is not there simply matches
     * nothing and the child is treated as a root - which is what keeps
     * an older file with a dangling reference readable instead of
     * silently deleting half the sheet.
     */
    const childrenOf = new Map();

    const addChild = (parentId, childId) => {
        const siblings =
            childrenOf.get(parentId) || [];

        siblings.push(childId);

        childrenOf.set(
            parentId,
            siblings
        );
    };

    state.objects.forEach(object => {
        if (object.parentId) {
            addChild(object.parentId, object.id);
        }

        /*
         * AN ELBOW BELONGS TO THE RUNS IT JOINS.
         *
         * A fitting has no `parentId`, because it is not a child of either run
         * - the two runs are peers and the elbow sits between them. But it has
         * no meaning without them, so it is removed with the FIRST of the pair
         * to go. Without this a deleted pipe left its bend drawn in mid-air,
         * joining one run to nothing.
         *
         * A shared connection is not a hierarchy: the elbow lists the pair it
         * joins, and either one's deletion takes it.
         */
        if (["elbow", "reducer-expander"].includes(object.type) && Array.isArray(object.engineering?.connections)) {
            object.engineering.connections.forEach(runId => {
                if (runId) {
                    addChild(runId, object.id);
                }
            });
        }

        /*
         * A JUNCTION BELONGS TO ITS PIPES FOR THE SAME REASON. Its branches are
         * the runs it joins, and with one gone it no longer describes the
         * pipework. The RUNS are not removed with it - deleting a junction
         * leaves its pipes exactly where they are.
         */
        if (object.type === "junction") {
            (object.geometry?.branches || []).forEach(branch => {
                if (branch?.connected) {
                    addChild(branch.connected, object.id);
                }
            });
        }
    });

    const doomed = new Set(roots);
    const queue = [...roots];

    while (queue.length) {
        const id = queue.pop();

        (childrenOf.get(id) || []).forEach(childId => {
            /*
             * Only ever enqueued ONCE. `doomed` is the visited set as
             * well as the removal set, so a cycle terminates here
             * rather than running forever.
             */
            if (doomed.has(childId)) {
                return;
            }

            doomed.add(childId);
            queue.push(childId);
        });
    }

    state.objects = state.objects.filter(
        object => !doomed.has(object.id)
    );

    state.selection.selectedObjectIds =
        state.selection.selectedObjectIds.filter(
            id => !doomed.has(id)
        );

    if (Array.isArray(state.selection.boxSelectionIds)) {
        state.selection.boxSelectionIds =
            state.selection.boxSelectionIds.filter(
                id => !doomed.has(id)
            );
    }

    if (
        doomed.has(state.selection.hoveredObjectId)
    ) {
        state.selection.hoveredObjectId = null;
    }

    return [...doomed];
}

/*
 * ========================================================
 * THE SHARED SELECTION AND TOOL EVENTS
 * ========================================================
 *
 * The panel's three tabs - Properties, Features, Source - all read this one
 * state, and each of them needs to know WHEN it changed without importing the
 * module that caused the change. A canvas click and a source-editor click both
 * select; a toolbar button and a re-click both set the tool; neither path
 * should have to know the other exists.
 *
 * So the change is ANNOUNCED here, in the model, as document events. The event
 * names are the panel's contract (`datum:selection-changed`,
 * `datum:tool-changed`), they fire only on an actual change, and they fire
 * AFTER the state is written so a listener reading the state reads the new
 * value. The detail carries the ids because the common listener needs exactly
 * that and nothing else.
 *
 * This is deliberately the model's own act and not a panel-module's: the model
 * is imported by every path that selects or arms a tool, so announcing here is
 * complete by construction, and no selection site has to remember to notify
 * anyone.
 */
/*
 * The event constructor, taken from the document's own window rather than
 * assumed to be global. In a browser they are the same thing; in a test DOM
 * (jsdom) the constructors live on the window and are NOT on Node's
 * globalThis, so a bare `new CustomEvent` would throw there even though the
 * document is real. Reading it from the document keeps the announcement
 * working in both.
 */
function makeAnnouncement(name, detail) {
    const owner = typeof document !== "undefined" ? document : null;
    const EventCtor = owner?.defaultView?.CustomEvent;

    if (!owner || typeof EventCtor !== "function") {
        return null;
    }

    return new EventCtor(name, { detail });
}

function announceSelection(state) {
    const event = makeAnnouncement("datum:selection-changed", {
        objectIds: [...state.selection.selectedObjectIds]
    });

    if (event && typeof document !== "undefined") {
        document.dispatchEvent(event);
    }
}

function selectObjects(state, objectIds) {
    const next = [...new Set(objectIds)];

    const previous = state.selection.selectedObjectIds;

    const changed =
        previous.length !== next.length ||
        previous.some((id, index) => id !== next[index]);

    state.selection.selectedObjectIds = next;

    if (changed) {
        announceSelection(state);
    }
}

function selectObject(state, objectId) {
    selectObjects(state, [objectId]);
}

function clearSelection(state) {
    selectObjects(state, []);
}

/*
 * ========================================================
 * SHOWING AND HIDING ONE OBJECT
 * ========================================================
 *
 * `visible: false` is already the model's convention for a hidden object - the
 * renderer's bounds and the canvas hit test both skip such an object - and
 * every other type already writes it. This is the ONE setter, so a row's eye
 * button, a script and a future caller all mean the same thing by "hidden".
 *
 * WHAT IT DOES NOT DO is as important as what it does:
 *
 *   - it does not touch any OTHER object, so hiding an Elbow leaves the runs
 *     it joins on the sheet and keeps the connection;
 *   - it does not touch the object's own geometry, name, id, style or
 *     engineering, so a hidden object is exactly the object it was;
 *   - it does not clear the selection, so a hidden object can still be
 *     inspected in the Features tab after it vanishes from the canvas - which
 *     is the only way back for a student who has hidden the thing they are
 *     looking at;
 *   - it does not fight Fix. `locked` governs EDITING, this governs DRAWING.
 *
 * It answers whether the object's visibility actually changed, so the caller
 * can decide whether the change is worth an undo entry.
 */
function setObjectVisible(state, objectId, visible) {
    const object = (state.objects || []).find(
        (candidate) => candidate.id === objectId
    );

    if (!object) {
        return false;
    }

    const next = visible !== false;

    /* The default is visible, so absence of the flag and `true` are one state. */
    if ((object.visible !== false) === next) {
        return false;
    }

    /*
     * ONE UNDO ENTRY, ONE SOURCE REWRITE.
     *
     * Hiding is an edit like any other, so it takes the same snapshot every
     * other committed edit takes and goes through the same commit - which is
     * what makes Ctrl+Z restore the object to the sheet, keeps the source in
     * step, marks the document dirty and announces `datum:drawing-changed` (the
     * event the canvas and the Objects rows both listen to).
     */
    const previous = snapshotDrawing(state);

    object.visible = next;

    commitDrawingChange(state, previous);

    return true;
}

function toggleObjectVisible(state, objectId) {
    const object = (state.objects || []).find(
        (candidate) => candidate.id === objectId
    );

    if (!object) {
        return false;
    }

    return setObjectVisible(state, objectId, object.visible === false);
}

/* Whether an object is drawn. Absence of the flag means visible. */
function isObjectVisible(object) {
    return Boolean(object) && object.visible !== false;
}

/*
 * A DEEP COPY OF WHATEVER THE HISTORY STORES, through the shared helper.
 *
 * WHAT THIS IS HANDED IS NOT ALWAYS AN ARRAY. It began as the feature list,
 * and it is now the DOCUMENT snapshot - an object carrying the objects, the
 * sheets and the camera - so a helper that assumed a list returned
 * an empty array and Undo restored an empty drawing.
 *
 * `deepClone` copies either shape, which is why it is the one used here. The
 * array-shaped `deepCloneAll` exists for the callers that genuinely have only
 * a list and want the empty case answered without a JSON round trip; it is
 * deliberately not used on a value that might not be one.
 */
function cloneObjects(objects) {
    return deepClone(objects);
}

/*
 * ========================================================
 * THE SNAPSHOT EVERY EDIT TAKES
 * ========================================================
 *
 * A DOCUMENT snapshot - the objects AND the sheet collection - rather
 * than a list of objects.
 *
 * It used to be a plain list. That made undo work perfectly for
 * drawing edits and silently do nothing for everything else about the
 * document, which is most of it: the editor is the LIVE COPY of the
 * active sheet, and a snapshot of one sheet's objects cannot express a
 * sheet being added, renamed, reordered or deleted, nor a change to
 * another sheet's features, nor the document's units.
 *
 * CHANGED HERE RATHER THAN AT FORTY-EIGHT CALL SITES.
 *
 * Every mutation in the application takes its "before" snapshot with
 * this one call, and every one of them commits through the same
 * commit. Making the snapshot a document snapshot therefore fixes all
 * of them at once - including the sheet operations that were never
 * going to be covered by a per-call-site change - and leaves one place
 * where "what an undo step restores" is decided.
 *
 * THE SHAPE IS ACCEPTED BOTH WAYS on restore, so an entry from before
 * this change - a bare list - still restores rather than throwing.
 */
/*
 * ========================================================
 * THE DEPENDENCIES MUST UPDATE WHILE THE STUDENT TYPES
 * ========================================================
 *
 * `commitDrawingChange` is where every analysis object is refreshed -
 * a Components pair and a Resultant included - because it is the one
 * place every committed edit passes through.
 *
 * The panel's typing handler used to call it on `change`, which is
 * when a field loses focus. So a student typing a new magnitude into a
 * force's panel watched the arrow move and the decomposition beside it
 * stay at the old value until they clicked somewhere else. The
 * feature bar and the drawing disagreed for as long as they kept
 * typing, which is exactly as long as it takes to think something is
 * broken.
 *
 * So the refresh is asked for DIRECTLY here, on every keystroke. The
 * commit still happens on blur, which is where the history entry
 * belongs - one entry for the whole edit rather than one per
 * character - and because `commitDrawingChange` refreshes again before
 * it snapshots, the undo entry is still consistent.
 *
 * NOTHING IS RECORDED FOR THE TYPING. A refresh is a derived value
 * catching up with the authoritative one, which is a consequence of an
 * edit and not an edit of its own; recording it would fill the undo
 * stack with one entry per keystroke.
 */
function refreshDerivedFeatures(state) {
    refreshCalloutReferences(state);
    maintainDrivingDimensions(state);
    refreshAnalysisObjects(state);

    return state;
}

    function snapshotDrawing(state) {
    return snapshotDocument(state);
}

/*
 * The dependency registry is set by its own module at load time,
 * and held here rather than reached for directly, so this module
 * keeps no knowledge of it and the analysis update can be absent -
 * as it is in the module-load check - without this one failing.
 */
let analysisDependencyRegistry = null;

function setAnalysisDependencyRegistry(registry) {
    analysisDependencyRegistry = registry;
}

function refreshAnalysisObjects(state) {
    if (!analysisDependencyRegistry) {
        return 0;
    }

    return analysisDependencyRegistry.refreshAll(state);
}

function resolveAnalysisAfterDeletion(
    state,
    deletedIds
) {
    if (!analysisDependencyRegistry) {
        return [];
    }

    return analysisDependencyRegistry.resolveDeletedSources(
        state,
        deletedIds
    );
}

/*
 * Notified whenever the document is committed to, so the
 * controller can mark it as having unsaved changes.
 *
 * Set by the controller at startup. It is a hook rather than a
 * direct call so that this module stays free of any knowledge of
 * files, and so the notification is impossible to invoke by
 * accident from elsewhere.
 */
let onDocumentChanged = null;

/*
 * The source sink, in the same pattern as the document-changed handler above:
 * a function the model calls when a committed edit has passed through, so the
 * drawing source can be kept in step without the model knowing about TikZ.
 * Registered by the panel installer; unregistered (null) when there is no
 * panel, which is how a test or an embed runs without one.
 *
 * The sink is given NOTHING, deliberately. A committed edit's object is the
 * selection - a created feature selects itself as it is committed, and a
 * property edit edits the selection - so the panel reads the shared selection
 * rather than the model threading an id through forty call sites. A commit
 * with nothing selected - a sheet switch, an analysis refresh - is simply a
 * no-op in the panel.
 */
let onObjectCommitted = null;

function commitDrawingChange(state, previousObjects) {
    refreshCalloutReferences(state);
    /*
     * A COMMITTED OBJECT DOES NOT DISARM ITS TOOL.
     *
     * This used to schedule a return to Select after every commit made with a
     * non-Select tool armed - a created feature, a move, a rotate, a mirror, a
     * trim, an extend. That made every tool in every category ONE-SHOT: draw a
     * beam, and the Beam tool was gone; place a particle, and the Particle tool
     * was gone. The student had to re-arm the tool for each object, which is
     * the opposite of what a drawing tool is for.
     *
     * The rule is now the one the whole application shares: a tool stays armed
     * until the student ends it - Escape, a click on empty canvas with nothing
     * pending, its own button, or another tool. Creating an object selects it
     * (the commit does that) and leaves the tool ready for the next one.
     *
     * A MODIFY SESSION STILL ENDS WITH ITS OPERATION, and it does so through
     * its own state machine (`modifySession`), not through this generic reset:
     * a move, a rotate or a mirror is a one-off act on a selection, not a tool
     * that makes more of the same thing. Ending it here as well would be a
     * second, conflicting answer to the same question.
     */
    maintainDrivingDimensions(state, previousObjects);
    /*
     * Keep every Analysis object true of its sources, HERE, before
     * the snapshot is taken.
     *
     * This is the one place every committed edit passes through -
     * a created feature, a dragged handle, a typed magnitude, a
     * reversed load - so putting the refresh here means no tool
     * needs to know that a Resultant exists, and a tool written
     * tomorrow is covered without being thought about. Putting it
     * anywhere else would mean every path that can change a force
     * had to remember to update the analysis that depends on it.
     *
     * IT IS HERE, NOT IN EACH TOOL, BECAUSE OF HISTORY.
     *
     * The refresh runs BEFORE the previous state is captured for
     * the Undo stack, so the snapshot it stores is the one in which
     * the analysis objects were ALREADY consistent with their
     * sources. Undoing therefore returns the force to where it was
     * with its components correct for that moment, rather than
     * restoring a components object that was still describing the
     * old position - which is the state a student would see if
     * Undo ran before the refresh, and the one they would report
     * as Undo being broken.
     *
     * And it records nothing itself: one edit by the student is
     * one entry in the History list, however many analysis objects
     * it happened to update.
     */
    refreshAnalysisObjects(state);

    pushHistory(
        state.history.past,
        cloneObjects(previousObjects)
    );

    state.history.future = [];

    /*
     * Every committed edit passes through here, so this is the
     * one place that knows the document no longer matches what
     * is on disk.
     *
     * Marking it here rather than in each of the many code paths
     * that edit the drawing - a created feature, a dragged
     * handle, a typed value, a reversed load, an edited
     * distribution point - is what means none of them can be
     * forgotten. A missed call would mean the unsaved indicator
     * lies and the user loses work on close.
     *
     * The controller owns the document's file and dirty state,
     * so it is told rather than asked; this module has no opinion
     * about files.
     */
    if (
        typeof onDocumentChanged === "function"
    ) {
        onDocumentChanged();
    }

    const drawingChanged = makeAnnouncement("datum:drawing-changed", {});
    if (drawingChanged && typeof document !== "undefined") {
        document.dispatchEvent(drawingChanged);
    }
    /*
     * THE SOURCE IS TOLD, with the object the edit changed. Called after the
     * document-changed handler so the dirty flag and the recovery copy are
     * settled first; a listener that throws must not reach the caller, since
     * the edit itself has already succeeded.
     */
    if (typeof onObjectCommitted === "function") {
        try {
            onObjectCommitted();
        } catch {
            /* A source failure must not fail the edit that caused it. */
        }
    }
}

/*
 * ============================================================
 * A SAVED TEXT OBJECT'S SIZE IS NORMALISED ON THE WAY IN
 * ============================================================
 *
 * A file written before the shared typography system may carry a size that is
 * missing, empty, zero, negative or a string - a field three different tools
 * answered differently. Those are made VALID, not made UNIFORM: a real number
 * is left exactly alone, because it is the student's own choice and the brief
 * says to preserve it, while anything unusable becomes the system's default for
 * that kind of object.
 *
 * IT DOES NOT TOUCH GEOMETRY, a measurement or a placement; it writes one field
 * on one style and only when that field cannot mean anything.
 */
function normaliseRestoredFontSizes(state) {
    const fallback = styleDefaultFontSize(state, 16);

    state.objects.forEach((object) => {
        if (!object || !TEXT_DEFAULT_TYPES.includes(object.type)) {
            return;
        }

        const style = object.style || {};

        const fields = ["fontSize"];

        if (style.labelSize !== undefined) {
            fields.push("labelSize");
        }

        let changed = false;
        const next = { ...style };

        fields.forEach((field) => {
            const value = style[field];

            if (value === undefined || value === null) {
                return;
            }

            const number = Number(value);

            if (Number.isFinite(number) && number > 0) {
                return;
            }

            /*
             * AN UNUSABLE VALUE IS REPLACED, AND A MISSING ONE IS FILLED - but
             * only on an object that IS type. A table's own size is the
             * auxiliary role, not the default.
             */
            next[field] = object.annotateKind === "table" ? Math.min(number > 0 ? number : 12, 96) : fallback;
            changed = true;
        });

        /*
         * A TEXT OBJECT WITH NO SIZE AT ALL takes the default. `created.size`
         * beside the style is kept in step where it exists, because the
         * dimension model states its size in both places.
         */
        if (next.fontSize === undefined && !(Number(style.labelSize) > 0)) {
            next.fontSize = object.annotateKind === "table" ? 12 : fallback;
            changed = true;
        }

        if (changed) {
            object.style = next;
        }
    });

    return state;
}

function restoreObjects(state, objects) {
    state.objects = cloneObjects(objects);

    normaliseRestoredFontSizes(state);

    const existingIds = new Set(
        state.objects.map(object => object.id)
    );

    state.selection.selectedObjectIds =
        state.selection.selectedObjectIds.filter(
            id => existingIds.has(id)
        );

    clearInteraction(state);
}

/*
 * Replace the document's objects with a set read from a file.
 *
 * The objects arrive with the ids they were saved under, and
 * those ids are the whole of the file's relationship model: a
 * load's parent, a support's body, a dimension's measured
 * geometry. They are therefore kept exactly as they are, rather
 * than being regenerated, so a child that was saved under a
 * particular parent comes back under that same parent. A fresh
 * id would silently break every relationship in the file.
 */
function restoreDocument(state, document) {
    if (document && Array.isArray(document.objects)) {
        /*
         * A SAVED DRAWING IS MIGRATED ON THE WAY IN.
         *
         * A file written before the Plot existed carries a `math-graph` and
         * one or more `math-curve` objects. They are folded into a single Plot
         * here - once, at load - so the student's graph and its curves come
         * back as the one object they now are, and no code path has to read
         * the old shape afterwards.
         *
         * The migration is reached through the Math model by name rather than
         * imported, because this module is the bottom of the model and the
         * Math layer sits above it. A drawing with no Math objects is
         * untouched, and a failure to migrate leaves the objects as they were
         * rather than losing them.
         */
        let objects = document.objects;

        try {
            const math = globalThis.enggMathModel;

            if (math && typeof math.migrateLegacyMath === "function") {
                objects = math.migrateLegacyMath(objects).objects;
            }
        } catch {
            /* A migration failure must not stop the drawing from opening. */
        }

        restoreObjects(state, objects);
    }

    if (document?.units) {
        state.units = document.units;
    }


    return state;
}

/*
 * ========================================================
 * WHAT A HISTORY ENTRY ACTUALLY IS
 * ========================================================
 *
 * A DOCUMENT SNAPSHOT, not a list of objects.
 *
 * It used to be `state.objects` and nothing else, which made undo
 * work perfectly for drawing edits and silently do nothing for
 * everything else about the document - and most of everything else is
 * not on the current sheet.
 *
 * The application holds a COLLECTION of sheets, each with its own
 * features, its own viewport and its own history; the editor shows one
 * of them. A snapshot of the active sheet's objects therefore cannot
 * express:
 *
 *   - a sheet being added, removed, renamed or reordered,
 *   - a change to ANOTHER sheet's features,
 *   - a change to the document's units.
 *
 * So the collection goes into the snapshot too. `sheets` is whatever
 * the caller supplies through `state.historySinks` - the editor is the
 * live copy of the active sheet, and the sheet collection lives
 * alongside it, so it cannot be reached from here without being handed
 * in. A document with no collection simply has none in its snapshots,
 * which is exactly what it was doing before and still works.
 *
 * THIS IS ONE ENTRY PER USER ACTION, still. Adding the collection does
 * not add entries: it makes the ONE entry each action already makes
 * complete, so Undo puts the whole document back rather than only the
 * part of it that happened to be on screen.
 */
function setHistorySinks(state, sinks) {
    state.historySinks = sinks || null;

    return state;
}

/*
 * THE ENTRY IS AN ARRAY WITH THE COLLECTION ON IT.
 *
 * An array, carrying `sheets` as a property, rather than an object
 * with `objects` on it. That looks odd and is deliberate: every one of
 * the forty-odd call sites passes the result straight back to
 * `commitDrawingChange`, and a change in shape would break all of them
 * at once for no gain. An array also compares and serialises the way
 * the code has always expected, so nothing downstream can tell the
 * difference.
 */
function snapshotDocument(state) {
    const entry = cloneObjects(state.objects);

    const sinks = state.historySinks;

    if (sinks && typeof sinks.capture === "function") {
        /*
         * THE COLLECTION IS A BONUS, NOT A REQUIREMENT.
         *
         * The objects are what Undo is fundamentally about, and they
         * are captured before the sink is even asked. So a sink that
         * throws - a renamed function, a missing sheet module - must
         * cost the sheet history and nothing else.
         *
         * This is not a hypothetical guard. The first version of this
         * called three functions that did not exist, and because a
         * snapshot is taken on the click that PLACES every feature,
         * the throw happened on every tool in the application: nothing
         * could be drawn at all. A history improvement took out the
         * whole editor.
         */
        try {
            entry.sheets = sinks.capture();
        } catch (error) {
            entry.sheets = null;
        }
    }

    /*
     * ========================================================
     * THE ENTRY HAS TO BE AN OBJECT, NOT AN ARRAY WITH A PROPERTY
     * ========================================================
     *
     * The entry used to be the cloned array itself, carrying the
     * collection as a property hung off it - which looks like a way of
     * changing nothing about a shape forty-eight call sites depend on,
     * and is exactly that until anything SERIALISES it.
     *
     * `commitDrawingChange` stores the snapshot with
     * `cloneObjects`, which is `JSON.parse(JSON.stringify(...))`, and
     * JSON serialises an array's ELEMENTS and nothing else. Every other
     * property on that array is silently dropped. So `sheets` was
     * attached, passed through the commit, and deleted - and Undo
     * restored the objects perfectly while the collection was quietly
     * never there.
     *
     * The shape is changed HERE rather than at the call sites, and the
     * restore accepts both: an entry written now is an object with
     * `objects` on it, and one from before this change is a bare array.
     * That means an existing history stack - a drawing reopened from a
     * file, a session still open - keeps undoing.
     */
    return {
        version: 1,
        objects: entry,
        sheets: entry.sheets ?? null,

    };
}

function restoreDocumentSnapshot(state, entry) {
    /*
     * THE COLLECTION FIRST.
     *
     * Sheets are restored before objects because restoring a sheet can
     * make one active, and making one active writes the editor's
     * current objects into it - which would stamp the outgoing sheet
     * with the incoming sheet's features.
     */
    const sinks = state.historySinks;

    if (
        entry &&
        entry.sheets &&
        sinks &&
        typeof sinks.restore === "function"
    ) {
        try {
            sinks.restore(entry.sheets);
        } catch (error) {
            /* See snapshotDocument: a sink cannot break Undo. */
        }
    }

    restoreObjects(state, entry.objects || entry);

    /*
     * A WHOLESALE REPLACEMENT IS ANNOUNCED AS ONE.
     *
     * Undo, Redo and a sheet load all arrive here, and all three replace the
     * object set rather than editing it. The source has to be told which kind of
     * change it is looking at: an edit is reconciled one region at a time, but a
     * replacement has to be able to bring regions BACK - undoing a deletion is
     * exactly that - and no per-object edit can express it.
     *
     * The announcement carries no object, because it is not about one.
     */
    const replaced = makeAnnouncement("datum:drawing-replaced", {});

    if (replaced && typeof document !== "undefined") {
        document.dispatchEvent(replaced);
    }

    /*
     * A RESTORED SHEET'S VIEWPORT AND SETTINGS.
     *
     * The objects are the sheet's content, but the editor's zoom, pan,
     * grid and snapping came from it too, and restoring only the objects
     * leaves the sheet looking at the drawing through the previous
     * sheet's camera.
     */
    if (sinks && typeof sinks.adopt === "function") {
        try {
            sinks.adopt(state);
        } catch (error) {
            /* See snapshotDocument: a sink cannot break Undo. */
        }
    }
}

/*
 * HOW FAR BACK UNDO GOES.
 *
 * Every history entry is a full copy of the document, so an unbounded
 * history grows with every edit for as long as the page is open - a long
 * session on a large drawing would hold hundreds of copies of it. A
 * hundred steps is far more than anyone undoes; the oldest is dropped
 * once there are more.
 */
const HISTORY_LIMIT = 100;

function pushHistory(list, entry) {
    list.push(entry);

    if (list.length > HISTORY_LIMIT) {
        list.splice(0, list.length - HISTORY_LIMIT);
    }
}

function canUndo(state) {
    return state.history.past.length > 0;
}

function canRedo(state) {
    return state.history.future.length > 0;
}

/*
 * PUT THE SHEET BACK TO A SNAPSHOT WITHOUT RECORDING A HISTORY STEP.
 *
 * A multi-part operation - an inline insertion that splits a run, adds a
 * segment and places a symbol - must leave ONE entry in History. It therefore
 * commits once, at the end, against the snapshot taken when the student
 * clicked; this restores that same snapshot when the operation is abandoned or
 * refused, so a cancelled insertion leaves neither geometry nor a history entry
 * behind.
 */
function restoreDrawingSnapshot(state, snapshot) {
    if (!snapshot) {
        return false;
    }

    restoreDocumentSnapshot(state, snapshot);

    return true;
}

function undo(state) {
    if (!canUndo(state)) {
        return false;
    }

    pushHistory(
        state.history.future,
        snapshotDocument(state)
    );

    restoreDocumentSnapshot(
        state,
        state.history.past.pop()
    );

    return true;
}

function redo(state) {
    if (!canRedo(state)) {
        return false;
    }

    pushHistory(
        state.history.past,
        snapshotDocument(state)
    );

    restoreDocumentSnapshot(
        state,
        state.history.future.pop()
    );

    return true;
}

function setActiveTool(state, toolId) {
    const changed = state.activeTool !== toolId;

    state.activeTool = toolId;

    clearInteraction(state);

    if (changed) {
        /*
         * The same seam as selection: the Features tab and any other listener
         * follows the active tool from this event rather than from a poll.
         */
        const event = makeAnnouncement("datum:tool-changed", { toolId });

        if (event && typeof document !== "undefined") {
            document.dispatchEvent(event);
        }
    }
}

function clearInteraction(state) {
    state.interaction.preview = null;
    state.interaction.phase = "idle";
    state.interaction.startPoint = null;
    state.interaction.currentPoint = null;
    state.interaction.rawPointerPoint = null;
    state.interaction.snappedPoint = null;
    state.interaction.inferredPoint = null;
    state.interaction.signalLineStart = null;

    /*
     * The snap context is part of the interaction, so it is
     * cleared with it.
     *
     * Leaving it behind would be actively wrong rather than
     * merely untidy: a finished truss's members would keep
     * being published as live construction geometry, so a
     * later construction would snap to a structure that is
     * no longer being drawn, and a leftover quarter flag
     * would offer quarter regions to a tool that must not
     * have them.
     */
    state.interaction.snapGeometry = [];
    state.interaction.snapQuarterSnap = false;
    state.interaction.snapToolId = null;

    /*
     * A construction that is over has no guide to hold, and
     * a leftover one would be drawn over the next drawing
     * until the pointer happened to move.
     */
    state.interaction.guideline = null;

    /*
     * The parent is decided by the first click of a
     * span tool, so it is cleared with the rest of the
     * interaction. Leaving it behind would let a later
     * force attach itself to a body the student has
     * stopped working on.
     */
    state.interaction.parentId = null;

    /*
     * A body-attached feature holds its target body and
     * the points placed on it only for the life of the
     * operation. Dropping them here is what makes a
     * cancelled load or support leave the body untouched
     * and create no partial feature.
     */
    state.interaction.staticsTarget = null;
    state.interaction.attachmentPoints = [];

    /*
     * A truss under construction is temporary state too, so
     * it is dropped with the rest of the interaction. Nothing
     * it has drawn can survive a cancel, which is what keeps
     * a half-built structure out of the feature collection.
     */
    state.interaction.trussStage = 0;
    state.interaction.trussMembers = [];
    state.interaction.trussOutline = [];
    state.interaction.trussInProgress = null;
    /*
     * A dimension being created.
     *
     * Held on the interaction rather than on the feature because a
     * dimension does not exist until it is placed: Escape has to be
     * able to leave nothing behind, and clearInteraction is what
     * runs on Escape and on switching tools. Everything here is
     * therefore temporary, and clearing it removes no committed
     * dimension from the drawing.
     */
    state.interaction.dimensionTarget = null;
    state.interaction.dimensionTargets = null;
    state.interaction.dimensionRefs = null;
    state.interaction.dimensionPlacement = null;

    /*
     * THE DIMENSION STATE MACHINE.
     *
     * `dimensionStage` records where in the workflow the tool is -
     * collecting references, or placing the annotation - and the
     * reference fields hold everything chosen so far.
     *
     * `dimensionPickedRefs` is the ACCUMULATED selection. It is
     * cleared here for the same reason as everything beside it and
     * with the same consequence if it were not: the tool now
     * collects references until Enter, so this array is the whole
     * of what the student has chosen, and a stale entry would
     * silently measure the next dimension against geometry from
     * the last one.
     */
    state.interaction.dimensionStage = null;
    state.interaction.dimensionFirstRef = null;
    state.interaction.dimensionFirstPoint = null;
    state.interaction.dimensionSecondRef = null;
    state.interaction.dimensionPickedRefs = null;
    state.interaction.dimensionChoice = null;
    state.interaction.dimensionCandidates = null;
    /*
     * THE ANALYSIS AXIS BEING POSITIONED.
     *
     * The same reasoning as the dimension above, and the same omission
     * once caused it. `renderPreview` draws this as a complete
     * analysis-diagram in the diagram's own colour - the SFD's is
     * #1f5c38 - so a placement left behind is a green graph that stays
     * on the sheet after the real one has been created, moved or
     * deleted. Nothing else removed it: the field was set on every
     * pointermove during placement and belonged to no clear path, so
     * it survived the phase change that ended the placement.
     *
     * It is temporary in exactly the sense the rest of this function
     * means - it exists only while the axis is being dragged - so it
     * goes here with everything else.
     */
    state.interaction.analysisPlacement = null;

    /*
     * THE MOMENT'S TWO TEMPORARY FIGURES.
     *
     * `placementY` is where the student's pointer put the moment
     * during the radius phase, and `radiusPx` is the arc radius they
     * chose in the following phase. Both are read to build the moment
     * and then mean nothing to anyone - but neither was ever reset,
     * so they survived into the next tool.
     *
     * `placementY` is the sharper of the two: it is written on every
     * pointermove in the placement phase and read back by the preview,
     * so a stale value silently repositions the NEXT preview that
     * consults it. It is the same shape of fault as the analysis
     * placement preview that left a green graph on the sheet, and it
     * was found by scanning for the class rather than the instance.
     */
    state.interaction.placementY = null;
    state.interaction.radiusPx = null;
    state.interaction.annotationKind = null;
    state.interaction.annotationKinds = null;
    state.interaction.annotationTarget = null;
    state.interaction.annotationTargetName = null;
    state.interaction.annotationPlacement = null;

    /*
     * AN ANNOTATE FEATURE BEING MADE.
     *
     * A geometric annotate mark - a leader, a callout, an arrow - holds its
     * first end on the interaction while the student chooses the second, and
     * its kind and target alongside it. All of it is temporary: nothing is in
     * the document until the commit, so this is what Escape clears and what
     * switching tools must clear too.
     *
     * LEAVING `annotateStage` BEHIND WAS A REAL DEFECT. The next tool's first
     * press would find the stale anchor still held and complete a SECOND
     * feature of the PREVIOUS kind - so clicking Arrow after Leader produced
     * two leaders. Everything the operation owns is therefore dropped here,
     * with the rest of the interaction.
     */
    state.interaction.annotateStage = null;
    state.interaction.annotateKind = null;
    state.interaction.annotateStart = null;
    state.interaction.annotateEnd = null;
    state.interaction.annotateTarget = null;

    state.interaction.effectiveConstructionPoint = null;

    /*
     * The live geometry a construction publishes to the snap
     * system. It belongs to the unfinished operation, so it
     * goes with it: leaving it behind would let a later tool
     * snap to members that no longer exist.
     */
    state.interaction.snapGeometry = [];

    /*
     * ========================================================
     * THE FLUIDS / PIPE ROUTE STATE GOES WITH THE INTERACTION
     * ========================================================
     *
     * `fluidsTool` records WHICH Fluids button armed the running
     * tool, and the toolbar highlight is decided from it (see
     * `isFluidsToolActive`). It is therefore interaction state, not
     * a preference: leaving it behind meant that choosing Select
     * after Pipe / Duct left the Fluids id on the interaction, so
     * the Pipe / Duct button STAYED LIT while Select ran - the
     * highlight was a leftover rather than a statement of what is
     * active.
     *
     * The route continuation fields are the operation's own state
     * for the same reason: the previous run a new leg would join,
     * the cross-section being drawn with, the count of legs placed
     * and the resolved start of the leg being dragged all die with
     * the operation. A tool activated later must not inherit them.
     *
     * Callers that re-arm a Fluids tool write `fluidsTool` again
     * AFTER clearing (see tool-activation.js), so this cannot drop
     * a legitimately-armed tool's own id.
     */
    state.interaction.fluidsTool = null;
    state.interaction.previousRun = null;
    state.interaction.routeEngineering = null;
    state.interaction.routeCommittedCount = 0;
    state.interaction.routeSegmentStart = null;
    state.interaction.routeResolvedStart = null;

    /*
     * The distributed load's construction state: the body it
     * loads, the direction its first force set, and the
     * magnitude points placed so far. All of it is temporary,
     * so cancelling leaves no partial load behind.
     */
    state.interaction.distributedLoadStart = null;
    state.interaction.distributedLoadEnd = null;
    state.interaction.distributedLoadDirection = null;
    state.interaction.distributedLoadPoints = [];
    state.interaction.distributedLoadHasProfile = false;

    /*
     * The constant load's own construction state, for the
     * same reason: the body it loads, the direction and the
     * single magnitude. It is kept apart from the varying
     * load's profile state because the two are different
     * constructions, and clearing one must never leave the
     * other half-built.
     */
    state.interaction.loadStart = null;
    state.interaction.loadEnd = null;
    state.interaction.loadDirection = null;
    state.interaction.loadMagnitude = 0;

    /*
     * ========================================================
     * THE DISTRIBUTED LOAD'S FIVE STEPS
     * ========================================================
     *
     * One field per thing the student has to decide, so each can be
     * cleared, inspected and tested on its own.
     *
     * `loadSourceId` is the BODY, and it is the only thing the first
     * click establishes. It used to be handed the body's own endpoints
     * at the same time, which is why a load appeared across the whole
     * member the instant it was clicked - the span had already been
     * decided by someone else.
     *
     * `loadStart` and `loadEnd` are null until the student puts them
     * there, and they are BODY-LOCAL engineering positions rather than
     * world points, so the loaded interval survives the body moving and
     * being resized.
     *
     * `loadDirection` is null until the last step, and it is a real
     * vector rather than an angle or a flag - the renderer, the analysis
     * and Switch Direction all read this one field, so they cannot
     * disagree about which way the load points.
     */
    state.interaction.loadSourceId = null;
    state.interaction.loadStart = null;
    state.interaction.loadEnd = null;
    state.interaction.loadDirection = null;
    state.interaction.loadMagnitude = 0;

    /*
     * THE FIXED ORIGIN FOR THE MAGNITUDE/DIRECTION VECTOR.
     *
     * It is captured when the loaded region is completed and read back
     * unchanged while the student aims, so it is temporary construction state
     * exactly like the span beside it. Clearing it here is what makes the
     * NEXT load establish a fresh reference point: a stale one would measure
     * the new load's direction from the previous load's midpoint, and the
     * student would see their arrows turn for no reason they could point to.
     */
    state.interaction.loadReferencePoint = null;

    state.interaction.snapCandidate = null;
    state.interaction.hoveredEntity = null;
    state.interaction.inference = null;
    state.interaction.selectionStart = null;
    state.interaction.selectionCurrent = null;
    state.interaction.selectionBox = null;
    state.interaction.selectionDragging = false;
    state.interaction.points = [];
    state.interaction.previewObjects = [];
    state.interaction.modifyAxisObjectIds = [];
    state.interaction.arcLastAngle = null;
    state.interaction.arcAccumulatedSweep = 0;
    state.interaction.arcMode = "centrepoint";
    state.interaction.arcCursorAngle = null;
    state.interaction.polygonSides = null;
    state.interaction.polygonMode = null;
    state.interaction.polygonAdditionalSides = null;
    state.interaction.polygonFeatureType = null;
}

function setInteraction(state, interaction) {
    state.interaction = {
        ...state.interaction,
        ...interaction
    };

    /*
     * Record WHEN a guideline was last established, so the
     * snap system can hold it briefly once the cursor drifts
     * out of its region.
     *
     * Stored as part of the interaction rather than kept in
     * the snap module, because a guideline belongs to the
     * construction being drawn: it is cleared with the
     * construction, it is not written into the document, and
     * undo does not need to know it ever existed.
     *
     * The clock is the snap system's own, not a second one
     * written here. Two clocks for one timestamp would differ
     * by however far the page has been open - and
     * performance.now() and Date.now() are not the same
     * origin - so a guideline would look either centuries
     * old or impossibly fresh depending on which one read
     * it. Asking the module that owns the hold keeps the
     * two ends of the comparison in the same time base.
     */
    if (
        interaction?.guideline
    ) {
        state.interaction.guideline = {
            inference:
                interaction.guideline,

            at: enggDrawingSnap
                ?.nowMs?.() ??
                Date.now()
        };
    }
}

function normalizeZoom(zoom) {
    let value =
        Number(zoom);

    if (
        !Number.isFinite(
            value
        )
    ) {
        return 1;
    }

    /*
     * The zoom percentage is always an
     * integer so that repeated
     * multiplication, restoration and
     * fit operations can never
     * accumulate floating point
     * artefacts.
     */
    /*
     * Rounded as a PERCENTAGE, not as the factor.
     *
     * The zoom is held as a factor - 1 is 100% - but the thing
     * that must be a whole number is the percentage the user sees.
     * Rounding the factor instead would round every zoom level to
     * the nearest whole number of TIMES: 150% would become 2
     * (200%), and 50% would become 1 (100%), because there is no
     * whole number of times between them. Every intermediate zoom
     * - the ones people actually work at - would be unreachable,
     * and the two controls meant to step through them would jump
     * straight past.
     *
     * Rounding the percentage and converting back keeps the
     * original guarantee - the stored value is a whole number of
     * percent, so 100.0000001%, 149.999999% and 199.9999998% can
     * never be stored or displayed - while making every step
     * between 25% and 500% reachable and exact.
     */
    value = Math.round(value * 100) / 100;

    if (
        !Number.isFinite(
            value
        )
    ) {
        return 1;
    }

    return Math.min(
        5,
        Math.max(
            0.25,
            value
        )
    );
}

function setCameraZoom(state, zoom) {
    state.camera.zoom =
        normalizeZoom(zoom);
}

function panCamera(state, panX, panY) {
    state.camera.panX = panX;
    state.camera.panY = panY;
}

function snapCoordinate(value, state) {
    if (
        !state.snap.enabled ||
        state.snap.spacing <= 0
    ) {
        return value;
    }

    return (
        Math.round(
            value / state.snap.spacing
        ) * state.snap.spacing
    );
}

/*
 * ============================================================
 * GRID SNAPPING IS ONE FUNCTION, USED BY EVERY CALLER
 * ============================================================
 *
 * A single coordinate is moved to the nearest multiple of the GRID's own
 * spacing. Three things are deliberately NOT here:
 *
 *  - the object-snap search. Grid snapping is the fallback BESIDE object
 *    snapping, never a replacement, so the caller asks the object snaps first
 *    and only then falls through to this. `resolveConstructionPoint` owns that
 *    order.
 *
 *  - the camera. `spacing` is in internal coordinates, so zoom and pan cannot
 *    move the lattice. The same pointer position converts to the same
 *    coordinate at every zoom, and lands on the same line.
 *
 *  - the document's units. The interval is a drawing aid: five units apart is
 *    five drawing units apart.
 *
 * `gridSnapPoint` is the two-dimensional form, so a caller cannot snap one axis
 * and forget the other. An intersection is the normal result for a free point;
 * a tool that constrains one axis (an axis direction, a circle's radius) snaps
 * the axis it is free on and leaves the constrained one to its own geometry.
 */
function gridSnapValue(value, state) {
    const spacing =
        Number(state.grid?.spacing);

    if (
        !Number.isFinite(spacing) ||
        spacing <= 0
    ) {
        return value;
    }

    if (state.grid?.snapToGrid === false) {
        return value;
    }

    return (
        Math.round(
            value / spacing
        ) * spacing
    );
}

function gridSnapPoint(point, state) {
    return {
        x: gridSnapValue(point.x, state),
        y: gridSnapValue(point.y, state)
    };
}

function engineeringToScreen(point, bounds, state) {
    const scale =
        BASE_PIXELS_PER_UNIT *
        state.camera.zoom;

    return {
        x:
            bounds.width / 2 +
            (point.x - state.camera.panX) *
                scale,

        y:
            bounds.height / 2 -
            (point.y - state.camera.panY) *
                scale
    };
}

function screenToEngineering(
    point,
    bounds,
    state,
    shouldSnap = false
) {
    const scale =
        BASE_PIXELS_PER_UNIT *
        state.camera.zoom;

    const engineeringPoint = {
        x:
            (point.x - bounds.width / 2) /
                scale +
            state.camera.panX,

        y:
            (bounds.height / 2 - point.y) /
                scale +
            state.camera.panY
    };

    if (!shouldSnap) {
        return engineeringPoint;
    }

    return {
        x: snapCoordinate(
            engineeringPoint.x,
            state
        ),
        y: snapCoordinate(
            engineeringPoint.y,
            state
        )
    };
}

/*
 * A feature as it is written to a file.
 *
 * EVERY FIELD IS DEEP-COPIED, DERIVED FROM THE OBJECT'S OWN KEYS.
 *
 * This is where the file format decides what a feature IS, and it used to be a
 * shallow spread plus a HAND-WRITTEN LIST of sub-objects - `placement`,
 * `sourceRefs`, `leader` and seven more. The list worked, and it was a trap: a
 * field added to a feature tomorrow would be spread as a LIVE REFERENCE, save
 * and load would both appear to work, and the defect would only show as two
 * features quietly sharing one sub-object.
 *
 * Derived from the keys, a new field is serialised BY CONSTRUCTION - there is no
 * list to remember to extend, so the file cannot fall behind the model.
 *
 * `deepClone` ANSWERS `undefined` WITH `undefined`, which is what lets this be
 * unconditional: the `if (x !== undefined)` guards this used to carry existed
 * because `JSON.parse(JSON.stringify(undefined))` THROWS, and one site that
 * forgot made SAVING A DRAWING THAT CONTAINED ANY ANNOTATION fail outright. A
 * field that was absent stays absent, so a reopened feature has the shape it
 * was saved with.
 */
function cloneFeatureForSave(object) {
    const copy = {};

    Object.keys(object).forEach((key) => {
        copy[key] = deepClone(object[key]);
    });

    return copy;
}

function serializeDrawing(state) {
    return JSON.stringify(
        {
            version: state.version,
            units: state.units,


            camera: {
                ...state.camera
            },
            grid: {
                ...state.grid
            },
            snap: {
                ...state.snap
            },
            objectSnap: {
                ...state.objectSnap
            },
            styleDefaults: {
                ...state.styleDefaults
            },
            objects: state.objects.map(
                object => cloneFeatureForSave(object)
            )
        },
        null,
        2
    );
}

const enggDrawingState = {
    BASE_PIXELS_PER_UNIT,
    createDrawingState,
    restoreDocument,
    restoreObjects,
    setDocumentChangedHandler(handler) {
        onDocumentChanged = handler;
    },
    setSourceSink(sink) {
        onObjectCommitted = typeof sink === "function" ? sink : null;
    },
    createStyle,
    resolveDefaultStroke,
    setThemeLineColour,
    createGeometryObject,
    geometryObjectFromSource,
    migrateLegacyMath(objects) {
        const math = globalThis.enggMathModel;

        return math && typeof math.migrateLegacyMath === "function"
            ? math.migrateLegacyMath(objects)
            : { objects, migrated: [] };
    },
    geometryFactories,
    addObject,
    removeObject,
    removeObjectsAndDescendants,
    selectObjects,
    selectObject,
    clearSelection,
    setObjectVisible,
    toggleObjectVisible,
    isObjectVisible,
    setHistorySinks,
    HISTORY_LIMIT,
    snapshotDocument,
    snapshotDrawing,
    restoreDrawingSnapshot,
    commitDrawingChange,
    setAnalysisDependencyRegistry,
    refreshAnalysisObjects,
    refreshDerivedFeatures,
    resolveAnalysisAfterDeletion,
    canUndo,
    canRedo,
    undo,
    redo,
    setActiveTool,
    clearInteraction,
    setInteraction,
    setCameraZoom,
    panCamera,
    snapCoordinate,
    gridSnapValue,
    gridSnapPoint,
    engineeringToScreen,
    screenToEngineering,
    polygonVertices,
    serializeDrawing,

    /*
     * The measurement, dimension and annotation models, reached
     * through the one namespace the application already uses.
     *
     * Getters rather than the modules themselves, so a consumer
     * that read one at load time does not end up holding
     * undefined because it had not been defined yet.
     */
    get measurement() {
        return enggMeasurement;
    },
    get dimensionModel() {
        return enggDimensionModel;
    },
    get annotationModel() {
        return enggAnnotationModel;
    }
};

export default enggDrawingState;
