/*
 * The live preview of a tool in use, before anything is committed.
 *
 * Part of the renderer (see renderer.js), split out by concern.
 */
import enggFeatureGeometry from "../geometry/feature-geometry.js";
import { trussJoints } from "../geometry/feature-handles.js";
import enggMeasurement from "../geometry/measurement-core.js";
import enggDrawingState from "../model/drawing-state.js";
import enggAnnotationModel from "../../features/workspace/model/annotations/annotation-model.js";
import { arcPathData, createSvgElement, paintColour } from "./svg-primitives.js";
import { appendDimensionEntity } from "./dimension-render.js";
import { appendAnnotateEntity, appendAnnotationEntity } from "./annotation-render.js";
import { appendCoordinateSystem } from "./symbol-render.js";
import { appendEntity } from "./entity-render.js";
import { isProcessDiagram } from "../../features/workspace/model/thermodynamics/saturation-curve.js";
import { heatTransferTool } from "../../features/workspace/model/thermodynamics/heat-transfer.js";
import { resistorGeometryFromDrag } from "../../features/workspace/model/thermodynamics/resistor.js";
import enggPipeDuct from "../../features/workspace/model/fluids/pipe-duct.js";
import enggFlowArrow from "../../features/workspace/model/fluids/flow-arrow.js";
import enggHeatModel from "../../features/workspace/model/heat-transfer/heat-model.js";
import enggVessel from "../../features/workspace/model/fluids/reservoir-tank.js";
import enggEquipment from "../../features/workspace/model/fluids/inline-equipment.js";
import enggFluidLevel from "../../features/workspace/model/fluids/fluid-level.js";
import enggFlowArrows from "../../features/workspace/model/fluids/flow-arrows.js";
import enggReducer from "../../features/workspace/model/fluids/reducer-expander.js";


    /*
     * ========================================================
     * LIVE PREVIEW HELPERS
     * ========================================================
     */

    function previewStyle(preview) {
        return {
            stroke:
                preview?.style?.stroke || "#1f5c38",
            fill:
                "none",
            lineWidth:
                0.7,
            opacity:
                preview?.style?.opacity ?? 0.72,
            lineType:
                preview?.style?.lineType || "solid"
        };
    }

    function renderPreview(
        svg,
        state,
        bounds
    ) {
        if (state.interaction.preview?.type === "reducer-expander") {
            const preview = state.interaction.preview;
            appendEntity(svg, { ...preview, isPreview: true, style: previewStyle(preview) }, state, bounds);
            return;
        }
        if (state.interaction.phase === "point-force-value" && state.interaction.preview) {
            appendEntity(svg, { ...state.interaction.preview, isPreview: true }, state, bounds);
            return;
        }
        if (["diesel-cycle", "otto-cycle", "carnot-cycle", "rankine-cycle", "nozzle-diffuser", "process-path", "constant-temp-pressure-lines"].includes(state.interaction.preview?.metadata?.thermodynamicsKind)) {
            appendEntity(svg, state.interaction.preview, state, bounds);
            return;
        }
        if (isProcessDiagram(state.interaction.preview)) {
            appendEntity(svg, state.interaction.preview, state, bounds);
            return;
        }
        /*
         * A DYNAMICS PREVIEW IS DRAWN AS THE SYMBOL IT WILL BECOME.
         *
         * A spring, a damper or a vector forced through the generic preview
         * wash below is drawn as a translucent green line between its two
         * terminals - nothing like the coil the student is about to commit.
         * Drawing it through the entity renderer keeps the preview and the
         * committed feature the same drawing, and keeps the symbol's own
         * colour; the 0.72 opacity of the wash stays, so it is still visibly
         * a preview. The preview id keeps it out of selection and hit testing,
         * exactly as for the Statics spans.
         */
        if (state.interaction.preview?.engineering?.dynamicsType) {
            appendEntity(
                svg,
                {
                    ...state.interaction.preview,
                    isPreview: true
                },
                state,
                bounds
            );

            return;
        }
        const toScreenAll =
            point =>
                enggDrawingState.engineeringToScreen(point, bounds, state);

        /*
         * THE PIECE OF LINE TRIM WILL REMOVE.
         *
         * Drawn as a thick highlight over the segment itself, because that is
         * the question the student is asking - "is this the part I mean?" - and
         * the answer has to be the same segment the click removes. It comes from
         * the session's own `trimPreview`, which was computed by the same
         * function the commit uses, so the two cannot disagree.
         *
         * Editor-only by construction: a preview is drawn fresh from the session
         * on every frame, and a clean render - print, export, thumbnail - has no
         * session at all, so it can never reach paper or a file.
         */
        const trimPreview = state.interaction.trimPreview;

        if (trimPreview?.from && trimPreview?.to) {
            const a = toScreenAll(trimPreview.from);
            const b = toScreenAll(trimPreview.to);

            svg.appendChild(
                createSvgElement("line", {
                    x1: a.x,
                    y1: a.y,
                    x2: b.x,
                    y2: b.y,
                    class: "drawing-trim-preview",
                    stroke: paintColour("#b00020"),
                    "stroke-width": 3,
                    "stroke-linecap": "round",

                    /*
                     * Semi-transparent, so the geometry being cut is still
                     * visible under the highlight rather than hidden by it.
                     */
                    opacity: 0.55
                })
            );
        }
        /*
         * THE ANALYSIS AXIS BEING POSITIONED.
         *
         * Drawn through exactly the same routine that draws a committed
         * diagram, for the same reason the dimension preview is: a
         * preview that looked even slightly different from the real
         * thing would leave the student placing something other than
         * what they were shown.
         *
         * What marks it as a preview is the language, not a different
         * drawing - dashed and translucent, as every other preview in
         * this file is. The shape on screen is the shape the click will
         * produce.
         */
        const axisPlacement =
            state.interaction.analysisPlacement;

        if (axisPlacement) {
            const group =
                createSvgElement("g");

            group.classList.add(
                "drawing-analysis-axis-preview"
            );

            group.setAttribute(
                "opacity",
                "0.72"
            );

            /*
             * Drawn as a real analysis object so it is the same
             * routine, with the preview's own styling.
             */
            appendEntity(
                group,
                {
                    id: "analysis-axis-preview",
                    type: "analysis-diagram",
                    geometry: {
                        start: axisPlacement.start,
                        end: axisPlacement.end,
                        diagramType: axisPlacement.diagramType,
                        drawingHeight: 90,
                        backgroundVisible: true,
                        referencePositions: []
                    },
                    style: {
                        stroke: "#1f5c38",
                        lineWidth: 0.7
                    }
                },
                state,
                bounds
            );

            svg.appendChild(group);
        }

        /*
         * THE DIMENSION PREVIEW
         *
         * Drawn BEFORE the ordinary preview check below, because a
         * dimension being placed is not a `preview` object: it has no
         * geometry of its own yet - it refers to geometry that already
         * exists, and only its POSITION is still undecided.
         *
         * So the preview is built here as a throwaway dimension at the
         * cursor, and drawn through exactly the same routine that
         * draws a committed one. That is deliberate: a preview that
         * looked even slightly different from the real thing would
         * leave the student placing something other than what they
         * were shown, and the value they confirm is the value they
         * saw only because both come from the same measurement.
         */
        /*
         * THE FIRST REFERENCE, WHILE THE TOOL WAITS.
         *
         * A chosen point must be visibly held, so the student can see
         * which reference is already in and that the tool is waiting
         * rather than idle. It is a small marker at the resolved model
         * point, drawn in the tool's own colour, and it disappears the
         * moment the reference is committed or cancelled.
         */
        const heldFirst =
            state.interaction
                .dimensionStage === "first" ||
            state.interaction.dimensionStage === "selecting" ||
            state.interaction
                .dimensionStage === "armed"
                ? state.interaction
                      .dimensionFirstRef
                : null;

        if (heldFirst) {
            const heldObject = (
                state.objects || []
            ).find(
                object =>
                    object.id === heldFirst.featureId
            );

            const heldPoint = heldFirst.kind === "canvas-point" ? heldFirst.point :
                enggMeasurement?.resolveAnchor?.(
                    heldObject,
                    heldFirst.anchor
                );

            if (heldPoint) {
                const screenPoint =
                    enggDrawingState
                        .engineeringToScreen(
                            heldPoint,
                            bounds,
                            state
                        );

                const marker =
                    createSvgElement("circle");

                marker.setAttribute(
                    "cx",
                    screenPoint.x
                );
                marker.setAttribute(
                    "cy",
                    screenPoint.y
                );
                marker.setAttribute("r", "4");
                marker.setAttribute(
                    "fill",
                    "#1f5c38"
                );
                marker.setAttribute(
                    "stroke",
                    "#ffffff"
                );
                marker.setAttribute(
                    "stroke-width",
                    "1.5"
                );

                marker.classList.add(
                    "drawing-dimension-reference"
                );

                svg.appendChild(marker);
            }
        }

        const armed =
            state.interaction
                .dimensionRefs;

        if (armed && armed.length) {
            const toScreen =
                point =>
                    enggDrawingState
                        .engineeringToScreen(
                            point,
                            bounds,
                            state
                        );

            /*
             * THE PREVIEW IS THE DIMENSION THE PLACEMENT WILL COMMIT.
             *
             * It is built as a `dimension` probe and drawn by the dimension
             * renderer, so the extension lines, the arrows, the value and the
             * placement the student sees are exactly what the finished feature
             * will show.
             */
            const previewDimension = {
                id: "dimension-preview",
                type: "dimension",

                dimensionType:
                    state.interaction
                        .dimensionChoice,
                sourceRefs: armed,
                placement:
                    state.interaction
                        .dimensionPlacement,
                style: {
                    stroke: "#1f5c38",
                    lineWidth: 0.7
                }
            };

            const previewGroup =
                createSvgElement("g");

            previewGroup.classList.add(
                "drawing-dimension-preview"
            );

            /*
             * Dashed and translucent, the convention every other
             * preview in this file uses for "not placed yet".
             */
            previewGroup.setAttribute(
                "opacity",
                "0.72"
            );

            appendDimensionEntity(
                previewGroup,
                previewDimension,
                state,
                toScreen,
                previewDimension.style
            );

            svg.appendChild(previewGroup);
        }

/*
 * The annotation preview, appended to the Dimension preview branch in
 * renderPreview.
 */
        /*
         * THE ANNOTATION PREVIEW
         *
         * Drawn in the same place as the dimension preview and by the
         * same routine that draws a committed annotation, so what the
         * student is shown is exactly what will appear.
         *
         * A generated label previews the TEXT ITS FEATURE WOULD SHOW,
         * read from the source by the annotation model - not a
         * placeholder like "250 N". That matters when the point of the
         * label is the value: a student deciding where to put it should
         * be able to read it before committing.
         *
         * A note previews the words "Double-click to write", because
         * there is nothing to show until they have written something.
         */
        const armedAnnotation =
            state.interaction.annotationKind;

        if (armedAnnotation) {
            const toScreenAnnotation =
                (point) =>
                    enggDrawingState.engineeringToScreen(
                        point,
                        bounds,
                        state
                    );

            const placement =
                state.interaction
                    .annotationPlacement;

            /*
             * ONE PLACEMENT INDICATOR, NOT TWO.
             *
             * While the tool is only ARMED this preview is the insertion point:
             * it follows the cursor and says where a click will put the words.
             *
             * THE MOMENT THE CLICK LANDS, THE EDITOR IS THE INSERTION POINT.
             * The object exists at exactly this placement and its field is open
             * on it - so drawing the preview as well put a second, translucent
             * mark beside the caret the student was typing into. That is the
             * double indicator, and the cure is for the preview to stand down
             * rather than for the editor to move.
             *
             * `textEntryObjectId` is set by the same click that opened the
             * field, and cleared the moment it closes - so the two states
             * cannot overlap.
             */
            const editing = Boolean(state.textEntryObjectId);

            if (placement && !editing) {
                const sourceFeatureId =
                    state.interaction
                        .annotationTarget;

                const sourceObject =
                    sourceFeatureId
                        ? state.objects.find(
                            (object) =>
                                object.id === sourceFeatureId
                        )
                        : null;

                const probe = {
                    id: "annotation-preview",
                    type: "annotation",
                    annotationKind: armedAnnotation,
                    textMode: "auto",
                    text: "",
                    sourceFeatureId,
                    placement
                };

                const shown =
                    sourceObject &&
                    enggAnnotationModel.textFor(
                        probe,
                        state
                    );

                const previewGroup =
                    createSvgElement("g");

                previewGroup.classList.add(
                    "drawing-annotation-preview"
                );
                previewGroup.setAttribute(
                    "opacity",
                    "0.72"
                );

                appendAnnotationEntity(
                    previewGroup,
                    {
                        ...probe,
                        text: shown || "Double-click to write"
                    },
                    state,
                    toScreenAnnotation,
                    { stroke: "#1f5c38", fontSize: 12 }
                );

                svg.appendChild(previewGroup);
            }
        }

        /*
         * THE ANNOTATE PREVIEW.
         *
         * An armed leader, callout or arrow is drawn from its held anchor to
         * the cursor, through the very routine that draws the committed
         * feature - so the pen, the head and the box the student sees are
         * exactly what they will get. The preview lives on the INTERACTION,
         * never the document, so it cannot be selected, saved or undone, and
         * Escape removes it by clearing the interaction.
         */
        if (
            state.interaction.annotateStage === "anchor" &&
            state.interaction.annotateStart
        ) {
            const toScreenAnnotate =
                (point) =>
                    enggDrawingState.engineeringToScreen(
                        point,
                        bounds,
                        state
                    );

            const previewMark = {
                id: "annotate-preview",
                type: "annotate",
                metadata: ["work-arrow", "electric-work", "mechanical-work"].includes(state.activeTool) ? { thermodynamicsKind: state.activeTool } : {},
                annotateKind:
                    state.interaction.annotateKind,
                text: "",
                geometry: state.activeTool === "electric-work" && state.interaction.annotateEnd
                    ? resistorGeometryFromDrag(state.interaction.annotateStart, state.interaction.annotateEnd)
                    : {
                    start: state.interaction.annotateStart,
                    end: state.interaction.annotateEnd
                },
                style: {
                    stroke: heatTransferTool(state.activeTool)?.colour || "#1f5c38",
                    fontSize: 12,
                    arrowhead: "closed"
                }
            };

            const previewGroup =
                createSvgElement("g");

            previewGroup.classList.add(
                "drawing-annotate-preview"
            );
            previewGroup.setAttribute(
                "opacity",
                "0.72"
            );

            appendAnnotateEntity(
                previewGroup,
                previewMark,
                state,
                toScreenAnnotate,
                previewMark.style
            );

            svg.appendChild(previewGroup);
        }

        const preview =
            state.interaction
                .preview;

        /*
         * A FLOW ARROW PREVIEW CARRIES AN ANCHOR, NOT A SHAPE. It is drawn from
         * the anchor and direction the gesture resolved for this frame, so it
         * needs none of the geometry dispatch below and must not be filtered out
         * for lacking a `geometry` object it was never meant to have.
         *
         * A FLOW-DIRECTION ANNOTATION PREVIEW is the same: it is a set of arrows
         * derived from its host pipe and a fraction, so it has no geometry of its
         * own either.
         */
        const isFlowArrowPreview = preview?.type === "flow-arrow";

        const isDirectionPreview =
            preview && enggFlowArrows.isFlowDirectionType(preview.type);

        if (
            !preview ||
            (!preview.geometry && !isFlowArrowPreview && !isDirectionPreview)
        ) {
            return;
        }

        const geometry =
            preview.geometry || {};

        const scale =
            enggDrawingState
                .BASE_PIXELS_PER_UNIT *
            state.camera.zoom;

        const toScreen =
            point =>
                enggDrawingState
                    .engineeringToScreen(
                        point,
                        bounds,
                        state
                    );

        const style =
            previewStyle(preview);

        /*
         * VALID PLACEMENT LOCATIONS
         *
         * The points along the selected body where this
         * feature may be placed. They are drawn as small
         * markers so the valid positions are obvious, and
         * they are pure preview: they are never features,
         * never enter the collection and cannot be picked.
         */
        if (
            Array.isArray(preview.locations)
        ) {
            preview.locations.forEach(location => {
                if (
                    !location ||
                    !Number.isFinite(location.x) ||
                    !Number.isFinite(location.y)
                ) {
                    return;
                }

                const screen =
                    toScreen(location);

                svg.appendChild(
                    createSvgElement("circle", {
                        cx: screen.x,
                        cy: screen.y,
                        r: 2.5,
                        fill: style.stroke,
                        stroke: "none",
                        opacity: 0.55
                    })
                );
            });
        }

        /*
         * THE CURRENT TARGET BODY
         *
         * The body being attached to is outlined while the
         * feature is being placed, so it is clear which body
         * the result will belong to.
         */
        if (
            preview.targetBody
        ) {
            enggFeatureGeometry
                .definingPoints(
                    preview.targetBody.geometry,
                    preview.targetBody.type
                )
                .forEach(point => {
                    const screen =
                        toScreen(point);

                    svg.appendChild(
                        createSvgElement("circle", {
                            cx: screen.x,
                            cy: screen.y,
                            r: 3,
                            fill: "none",
                            stroke: style.stroke,
                            "stroke-width": 1.2,
                            "stroke-dasharray": "3 2",
                            opacity: 0.75
                        })
                    );
                });
        }

        /*
         * A FREE FLOW ARROW BEING DRAWN.
         *
         * It has no attachment - just two points - so it is painted by the same
         * free-arrow painter the committed object uses, which is what keeps the
         * preview and the release the same arrow. The preview id keeps it out of
         * selection and hit testing, and the 0.72 opacity makes it read as "not
         * placed yet".
         */
        if (
            preview.type === "flow-arrow" &&
            !preview.anchor &&
            preview.geometry?.start &&
            preview.geometry?.end
        ) {
            const group = createSvgElement("g");

            group.classList.add("drawing-flow-arrow-preview");
            group.setAttribute("opacity", "0.72");

            appendEntity(
                group,
                { ...preview, isPreview: true, style: { ...(preview.style || {}), stroke: style.stroke } },
                state,
                bounds
            );

            svg.appendChild(group);

            return;
        }

        /*
         * A RESERVOIR / TANK BEING DRAWN.
         *
         * The preview is built by the SAME factory the commit uses (see
         * `vesselPreview`), so the box under the pointer is the vessel the
         * release produces - its walls, its lid or open mouth, and the fluid
         * level it will carry. It is painted through the ordinary vessel
         * painter, so it is the committed drawing rather than a second shape
         * that resembles it.
         *
         * THE PREVIEW READS THE SAME SNAPPED CORNERS THE COMMIT DOES. Both the
         * press and the release are resolved through the shared snap pipeline -
         * object snap, grid snap and the horizontal/vertical alignment guides -
         * so a tank dragged against an existing feature lands exactly on it.
         *
         * LOOKING LIKE A PREVIEW IS THE WASH'S JOB, not the geometry's: the
         * 0.72 opacity and the dashed, translucent style are what say "not
         * placed yet", while the shape stays the real one.
         */
        if (preview.type === enggVessel.RESERVOIR_TYPE) {
            const group = createSvgElement("g");

            group.classList.add("drawing-vessel-preview");
            group.setAttribute("opacity", "0.72");

            appendEntity(
                group,
                { ...preview, isPreview: true },
                state,
                bounds
            );

            svg.appendChild(group);

            return;
        }

        /*
         * THE OTHER FLUIDS SCHEMATIC OBJECTS, PREVIEWED AS THEMSELVES.
         *
         * An inline symbol, a fluid level and a direction arrow are drawn from
         * their own models, so they go through the entity renderer exactly as a
         * vessel and a pipe do. Without this a pump being placed had a preview
         * object that nothing knew how to draw, and the sheet showed nothing
         * until the click - which is the tool looking inert rather than armed.
         */
        if (
            (preview.preview === true || preview.isPreview === true) &&
            (enggEquipment.isEquipmentType(preview.type) ||
                enggFluidLevel.isFluidLevelType(preview.type) ||
                enggFlowArrows.isFlowDirectionType(preview.type) ||
                enggReducer.isReducerType(preview.type))
        ) {
            const group = createSvgElement("g");

            group.classList.add("drawing-schematic-preview");
            group.setAttribute("opacity", "0.72");

            appendEntity(
                group,
                { ...preview, isPreview: true },
                state,
                bounds
            );

            svg.appendChild(group);

            return;
        }

        /*
         * A HEAT TRANSFER OBJECT BEING DRAWN.
         *
         * A region, a wall, a composite wall, a fin, an arrow, a boundary, a
         * contact, a path, an isotherm or a control volume is previewed as the
         * OBJECT IT WILL BECOME, drawn through the same entity renderer the
         * committed feature uses. The preview factory is the commit factory, so
         * the shape under the cursor is the shape the release produces - the
         * two parallel faces of a wall, the live layer divisions of a composite
         * wall, the generated wave of a radiation path. The preview id on the
         * object keeps it out of selection and hit testing, and the 0.72 opacity
         * makes it read as "not placed yet".
         */
        if (enggHeatModel.isHeatType(preview.type)) {
            const group = createSvgElement("g");

            group.classList.add("drawing-heat-preview");
            group.setAttribute("opacity", "0.72");

            appendEntity(
                group,
                { ...preview, isPreview: true },
                state,
                bounds
            );

            svg.appendChild(group);

            return;
        }

        /*
         * A FLOW ARROW BEING PLACED: ITS HEAD, ON THE PIPE'S CENTRELINE.
         *
         * Drawn through the model's own `arrowHeadPoints`, which is the shape
         * the committed arrow and the TikZ both use - so the head under the
         * pointer is the head the release will produce. The wash below makes it
         * read as a preview; the shape is the real one.
         *
         * The preview carries the RESOLVED anchor and direction for the frame,
         * so a drag along the pipe moves it and a drag across the pipe does
         * not: `moveFlowArrowSession` projects the pointer onto the run and
         * publishes the result here.
         */
        if (preview.type === "flow-arrow" && preview.anchor && preview.direction) {            /*
             * THE SAME SHAFT-AND-HEAD THE COMMITTED ARROW DRAWS, from the same
             * model function - so what the student sees under the pointer is
             * what the release produces. A preview drawn as a bare triangle
             * would be showing a different symbol from the one being placed.
             */
            const shape = enggFlowArrow.arrowShape(preview.anchor, preview.direction, preview.size);

            if (shape) {
                const group = createSvgElement("g");

                group.classList.add("drawing-flow-arrow-preview");
                group.setAttribute("opacity", String(style.opacity));

                const tail = toScreen(shape.shaft.start);
                const base = toScreen(shape.shaft.end);

                group.appendChild(
                    createSvgElement("line", {
                        x1: tail.x,
                        y1: tail.y,
                        x2: base.x,
                        y2: base.y,
                        stroke: style.stroke,
                        "stroke-width": 1.5,
                        "stroke-linecap": "round"
                    })
                );

                const tip = toScreen(shape.tip);
                const first = toScreen(shape.barbFirst);
                const second = toScreen(shape.barbSecond);

                group.appendChild(
                    createSvgElement("path", {
                        d: `M ${tip.x} ${tip.y} L ${first.x} ${first.y} L ${second.x} ${second.y} Z`,
                        fill: "none",
                        stroke: style.stroke,
                        "stroke-width": 1.5,
                        "stroke-linejoin": "round"
                    })
                );

                svg.appendChild(group);
            }

            return;
        }

        /*
         * A PIPE / DUCT SEGMENT BEING ROUTED: its two walls, dashed, from the
         * same `boundaryLines` the committed run is drawn with.
         */
        if (preview.type === "pipe-duct" && geometry.start && geometry.end) {
            enggPipeDuct.boundaryLines(
                geometry.start,
                geometry.end,
                geometry.engineering || preview.engineering || {}
            ).forEach((boundary) => {
                const from = toScreen(boundary.start);
                const to = toScreen(boundary.end);

                svg.appendChild(createSvgElement("line", {
                    x1: from.x,
                    y1: from.y,
                    x2: to.x,
                    y2: to.y,
                    stroke: style.stroke,
                    "stroke-width": 1.5,
                    "stroke-dasharray": "6 4",
                    opacity: style.opacity
                }));
            });

            return;
        }

        /*
         * AN ELBOW BEING DRAWN: its TWO CURVED BOUNDARIES, dashed, from the same
         * `elbowGeometry` the committed fitting draws with. It is not a plain
         * line preview - what the student sees has to be the bend they get.
         */
        if (preview.type === "elbow") {
            const legs = geometry.ends && geometry.position
                ? {
                      incoming: Math.hypot(
                          geometry.ends.a.x - geometry.position.x,
                          geometry.ends.a.y - geometry.position.y
                      ),
                      outgoing: Math.hypot(
                          geometry.ends.b.x - geometry.position.x,
                          geometry.ends.b.y - geometry.position.y
                      )
                  }
                : null;

            const curves = enggPipeDuct.elbowGeometry(
                geometry.previous,
                geometry.position,
                geometry.next,
                geometry.engineering?.bendRadius,
                legs
            );

            if (curves) {
                const separation = enggPipeDuct.boundarySeparation(geometry.engineering || {});
                const sweep = ((curves.endAngle - curves.startAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
                const steps = 24;

                [1, -1].forEach((side) => {
                    const points = Array.from({ length: steps + 1 }, (_, index) => {
                        const t = index / steps;
                        const angle = curves.startAngle + sweep * t;
                        const radius = curves.radius + side * (separation / 2);

                        return toScreen({
                            x: curves.centre.x + radius * Math.cos(angle),
                            y: curves.centre.y + radius * Math.sin(angle)
                        });
                    });

                    svg.appendChild(createSvgElement("path", {
                        d: points.map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`).join(" "),
                        fill: "none",
                        stroke: style.stroke,
                        "stroke-width": 1.5,
                        "stroke-dasharray": "6 4",
                        opacity: style.opacity
                    }));
                });

                return;
            }
        }

        /*
         * A FINISHED SKETCH WAITING TO BE PLACED.
         *
         * The student has drawn in the editor and pressed Apply. The sketch is
         * not committed yet: it follows the cursor until they click, and this
         * is the drawing of it. It is drawn from the SAME points the commit
         * will use, through the same transform, so what is under the pointer is
         * what the click produces.
         *
         * The anchor is marked, because the anchor is the point that lands on
         * the grid - and a student aligning a graph's origin needs to see which
         * point that is.
         */
        if (preview.placement) {
            const placement = preview.placement;

            /*
             * THE FINISHED OBJECT, WHERE THE EDITOR CAN DESCRIBE ONE.
             *
             * A graph being placed is drawn as the graph it will become - its
             * box, axes, grid and curves - through the same renderer the sheet
             * uses. The ink alone was the old preview, and it was a different
             * picture from the committed object: a handful of strokes placed,
             * a boxed graph with axes produced.
             */
            if (preview.object) {
                const group = createSvgElement("g");

                group.classList.add("drawing-placement-object");
                group.setAttribute("opacity", "0.72");

                appendEntity(
                    group,
                    { ...preview.object, isPreview: true },
                    state,
                    bounds
                );

                /* The anchor: the point that lands on the page grid. */
                const anchorAt = toScreen({
                    x: placement.anchor.x * placement.scale + placement.dx,
                    y: placement.anchor.y * placement.scale + placement.dy
                });

                group.appendChild(
                    createSvgElement("circle", {
                        cx: anchorAt.x,
                        cy: anchorAt.y,
                        r: 4,
                        fill: "none",
                        stroke: style.stroke,
                        "stroke-width": 1.5,
                        "stroke-dasharray": "3 2"
                    })
                );

                svg.appendChild(group);

                return;
            }

            const placed = (point) =>
                toScreen({
                    x: point.x * placement.scale + placement.dx,
                    y: point.y * placement.scale + placement.dy
                });

            const group = createSvgElement("g");

            group.classList.add("drawing-placement-preview");
            group.setAttribute("opacity", "0.72");

            (preview.strokes || []).forEach((stroke) => {
                const points = (stroke.points || []).map(placed);

                if (points.length < 2) {
                    return;
                }

                group.appendChild(
                    createSvgElement("path", {
                        d: points
                            .map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`)
                            .join(" "),
                        fill: "none",
                        stroke: style.stroke,
                        "stroke-width": 1.8,
                        "stroke-linecap": "round",
                        "stroke-linejoin": "round"
                    })
                );
            });

            /* The anchor: the point that lands on the grid. */
            const anchor = placed(placement.anchor);

            group.appendChild(
                createSvgElement("circle", {
                    cx: anchor.x,
                    cy: anchor.y,
                    r: 4,
                    fill: "none",
                    stroke: style.stroke,
                    "stroke-width": 1.5,
                    "stroke-dasharray": "3 2"
                })
            );

            svg.appendChild(group);

            return;
        }

        /*
         * A MATH OBJECT BEING DRAWN.
         *
         * A vector or a graph is previewed as the object it will become, drawn
         * through the same painter the committed object uses - so the arrow or
         * the box under the pointer is the one the release produces. A stroke
         * is previewed as the student's own ink, which is what they are drawing.
         */
        if (preview.toolId && preview.stroke) {
            const points = preview.stroke.map(toScreen);

            if (points.length > 1) {
                svg.appendChild(
                    createSvgElement("path", {
                        d: points.map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`).join(" "),
                        fill: "none",
                        stroke: style.stroke,
                        "stroke-width": 1.8,
                        "stroke-linecap": "round",
                        "stroke-linejoin": "round",
                        opacity: style.opacity
                    })
                );
            }

            return;
        }

        if (preview.toolId && preview.start && preview.end) {
            const from = toScreen(preview.start);
            const to = toScreen(preview.end);

            if (preview.toolId === "math-plot") {
                svg.appendChild(
                    createSvgElement("rect", {
                        x: Math.min(from.x, to.x),
                        y: Math.min(from.y, to.y),
                        width: Math.abs(to.x - from.x),
                        height: Math.abs(to.y - from.y),
                        fill: "none",
                        stroke: style.stroke,
                        "stroke-width": 1.5,
                        "stroke-dasharray": "6 4",
                        opacity: style.opacity
                    })
                );

                return;
            }

            svg.appendChild(
                createSvgElement("line", {
                    x1: from.x,
                    y1: from.y,
                    x2: to.x,
                    y2: to.y,
                    stroke: style.stroke,
                    "stroke-width": 1.5,
                    "stroke-dasharray": "6 4",
                    opacity: style.opacity
                })
            );

            return;
        }

        if (preview.type === "point") {
            const position = geometry.position || geometry.point || geometry;
            const screen = toScreen(position);
            svg.appendChild(createSvgElement("circle", {
                cx: screen.x,
                cy: screen.y,
                r: 4,
                fill: "none",
                stroke: style.stroke,
                "stroke-width": 1.5,
                opacity: style.opacity
            }));
            return;
        }

        /*
         * TRUSS CONSTRUCTION
         *
         * The members drawn so far and the member in progress are
         * preview geometry. They belong to the construction, not to
         * the feature collection, so they are never selectable and
         * never appear in the tree; they are replaced by the one
         * Truss feature when the student double-clicks.
         *
         * Every member already placed stays drawn, so the whole
         * structure being built is always visible, and all of it is
         * highlighted together with the member in progress. The
         * highlight is what distinguishes an unfinished truss from a
         * finished one, and it is dropped the moment the
         * construction is committed.
         *
         * This is drawn here, before the plain LINE branch, because
         * a truss member in progress previews as a line and would
         * otherwise be caught by that branch and return before the
         * rest of the structure was drawn.
         */
        if (state.interaction.phase === 'truss-construct') {
            const truss = state.interaction.trussMembers || [];
            const inProgress = state.interaction.trussInProgress;
            const constructionStroke =
                state.interaction.trussStyle?.stroke || style.stroke;

            if (truss.length) {
                /*
                 * A wide, translucent pass under the members. One
                 * path for the whole structure is what makes the
                 * construction read as a single highlighted object
                 * rather than as a set of loose lines.
                 */
                svg.appendChild(
                    createSvgElement("path", {
                        d: truss
                            .map(member => {
                                const a = toScreen(member.start);
                                const b = toScreen(member.end);

                                return `M${a.x},${a.y}L${b.x},${b.y}`;
                            })
                            .join(" "),
                        fill: "none",
                        stroke: constructionStroke,
                        "stroke-width": 7,
                        "stroke-opacity": 0.22,
                        "stroke-linecap": "round",
                        "stroke-linejoin": "round"
                    })
                );

                truss.forEach(member => {
                    const a = toScreen(member.start);
                    const b = toScreen(member.end);

                    svg.appendChild(
                        createSvgElement("line", {
                            x1: a.x,
                            y1: a.y,
                            x2: b.x,
                            y2: b.y,
                            stroke: constructionStroke,
                            "stroke-width": 1.8
                        })
                    );
                });

                /*
                 * The joints, so it is visible which points are
                 * already part of the structure and where a new member
                 * can meet it.
                 */
                trussJoints(truss).forEach(joint => {
                    const p = toScreen(joint);

                    svg.appendChild(
                        createSvgElement("circle", {
                            cx: p.x,
                            cy: p.y,
                            r: 3,
                            fill: "#ffffff",
                            stroke: constructionStroke,
                            "stroke-width": 1.4
                        })
                    );
                });
            }

            if (inProgress) {
                const a = toScreen(inProgress);
                const b = toScreen(geometry.end);

                /*
                 * The member in progress is drawn on the same
                 * highlight as the members already placed, with a
                 * dashed line only to mark it as not yet committed.
                 */
                svg.appendChild(
                    createSvgElement("line", {
                        x1: a.x,
                        y1: a.y,
                        x2: b.x,
                        y2: b.y,
                        stroke: constructionStroke,
                        "stroke-width": 6,
                        "stroke-opacity": 0.22,
                        "stroke-linecap": "round"
                    })
                );

                svg.appendChild(
                    createSvgElement("line", {
                        x1: a.x,
                        y1: a.y,
                        x2: b.x,
                        y2: b.y,
                        stroke: constructionStroke,
                        "stroke-width": 1.8,
                        "stroke-dasharray": "6 4"
                    })
                );
            }
        }

        /*
         * LINE
         */
        if (
            preview.type ===
            "line"
        ) {
            if (
                !geometry.start ||
                !geometry.end
            ) {
                return;
            }

            const start =
                toScreen(
                    geometry.start
                );

            const end =
                toScreen(
                    geometry.end
                );

            const line =
                createSvgElement(
                    "line",
                    {
                        x1: start.x,
                        y1: start.y,
                        x2: end.x,
                        y2: end.y,
                        stroke:
                            style.stroke,
                        "stroke-width":
                            1.5,
                        "stroke-dasharray":
                            "6 4",
                        opacity:
                            style.opacity
                    }
                );

            svg.appendChild(
                line
            );

            return;
        }

        /*
         * CIRCLE
         */
        if (
            preview.type ===
            "circle"
        ) {
            if (
                !geometry.center ||
                !Number.isFinite(
                    geometry.radius
                )
            ) {
                return;
            }

            const center =
                toScreen(
                    geometry.center
                );

            const circle =
                createSvgElement(
                    "circle",
                    {
                        cx:
                            center.x,
                        cy:
                            center.y,
                        r:
                            Math.max(
                                0,
                                geometry.radius *
                                    scale
                            ),
                        fill:
                            "none",
                        stroke:
                            style.stroke,
                        "stroke-width":
                            1.5,
                        "stroke-dasharray":
                            "6 4",
                        opacity:
                            style.opacity
                    }
                );

            svg.appendChild(
                circle
            );

            return;
        }

        /*
         * RECTANGLE
         */
        if (
            preview.type ===
            "rectangle"
        ) {
            if (
                !geometry.position
            ) {
                return;
            }

            const x =
                geometry.position.x;

            const y =
                geometry.position.y;

            const width =
                geometry.width ??
                0;

            const height =
                geometry.height ??
                0;

            const topLeft =
                toScreen({
                    x,
                    y
                });

            /*
             * Same convention as the committed rectangle:
             * position is the top-left corner and toScreen
             * already flips Y, so no extra height offset is
             * applied. This keeps the preview identical to
             * the committed geometry.
             */
            const rect =
                createSvgElement(
                    "rect",
                    {
                        x:
                            topLeft.x,
                        y:
                            topLeft.y,
                        width:
                            width *
                            scale,
                        height:
                            height *
                            scale,
                        fill:
                            "none",
                        stroke:
                            style.stroke,
                        "stroke-width":
                            1.5,
                        "stroke-dasharray":
                            "6 4",
                        opacity:
                            style.opacity
                    }
                );

            const rotation =
                geometry.rotation ??
                0;

            if (rotation) {
                /*
                 * Same convention as the committed rectangle:
                 * position is the top-left corner, so the pivot
                 * is half a height below it.
                 */
                const center =
                    toScreen({
                        x:
                            x +
                            width / 2,
                        y:
                            y -
                            height / 2
                    });

                rect.setAttribute(
                    "transform",
                    `rotate(${-rotation} ${center.x} ${center.y})`
                );
            }

            svg.appendChild(
                rect
            );

            return;
        }

        /*
         * POLYLINE
         */
        if (
            preview.type ===
            "polyline"
        ) {
            const points =
                (
                    geometry.points ||
                    []
                )
                    .filter(Boolean)
                    .map(toScreen)
                    .map(
                        point =>
                            `${point.x},${point.y}`
                    )
                    .join(" ");

            if (!points) {
                return;
            }

            const polyline =
                createSvgElement(
                    "polyline",
                    {
                        points,
                        fill:
                            "none",
                        stroke:
                            style.stroke,
                        "stroke-width":
                            1.5,
                        "stroke-dasharray":
                            "6 4",
                        opacity:
                            style.opacity
                    }
                );

            svg.appendChild(
                polyline
            );

            return;
        }

        /*
         * POLYGON
         *
         * Live preview derived from the same defining
         * parameters the committed feature will store.
         */
        if (
            preview.type ===
            "polygon"
        ) {
            /*
             * A Freeform Polygon previews its OWN vertices. `polygonVertices`
             * builds a regular polygon from centre, radius and sides, which a
             * freeform preview does not have - so it drew a zero-size shape
             * and the outline never appeared while the student drew.
             */
            const polygonPoints =
                (
                    Array.isArray(geometry.points)
                        ? geometry.points.filter(Boolean)
                        : enggDrawingState.polygonVertices(geometry)
                )
                    .map(toScreen)
                    .map(
                        point =>
                            `${point.x},${point.y}`
                    )
                    .join(" ");

            if (polygonPoints) {
                const polygon =
                    createSvgElement(
                        "polygon",
                        {
                            points:
                                polygonPoints,
                            fill:
                                "none",
                            stroke:
                                style.stroke,
                            "stroke-width":
                                1.5,
                            "stroke-dasharray":
                                "6 4",
                            opacity:
                                style.opacity
                        }
                    );

                svg.appendChild(
                    polygon
                );
            }

            /*
             * THE CLOSING EDGE - pointer back to the first vertex.
             *
             * Drawn after the outline so it sits on top of it, in the same
             * preview stroke but thinner and more faint: it is the edge the
             * NEXT click would add, not one already placed. A longer dash
             * distinguishes it from the outline without introducing a second
             * colour that would read as a different kind of thing.
             */
            const closingEdge =
                preview.metadata?.closingEdge;

            if (closingEdge?.from && closingEdge?.to) {
                const from = toScreen(closingEdge.from);
                const to = toScreen(closingEdge.to);

                svg.appendChild(
                    createSvgElement("line", {
                        x1: from.x,
                        y1: from.y,
                        x2: to.x,
                        y2: to.y,
                        stroke: style.stroke,
                        "stroke-width": 1,
                        "stroke-dasharray": "3 3",
                        "stroke-opacity": 0.6,
                        "data-freeform-closing-edge": "true"
                    })
                );
            }

            /*
             * A Freeform Polygon's placed vertices: a dot on each, and a
             * ring on the first (the close target), filled when the pointer
             * would close the shape.
             */
            const markers =
                preview.metadata?.vertexMarkers || [];

            markers.forEach((vertex, index) => {
                const screen =
                    toScreen(vertex);

                if (index === 0) {
                    svg.appendChild(
                        createSvgElement("circle", {
                            cx: screen.x,
                            cy: screen.y,
                            r: preview.metadata.closingVertex ? 7 : 6,
                            fill: preview.metadata.closingVertex
                                ? style.stroke
                                : "none",
                            "fill-opacity": 0.25,
                            stroke: style.stroke,
                            "stroke-width": 1.5,
                            "data-freeform-vertex": "first"
                        })
                    );
                }

                svg.appendChild(
                    createSvgElement("circle", {
                        cx: screen.x,
                        cy: screen.y,
                        r: 3,
                        fill: style.stroke,
                        stroke: "none",
                        "data-freeform-vertex": String(index)
                    })
                );
            });

            return;
        }

        /*
         * TRIANGLE
         *
         * Live preview of all three sides, closed
         * back to the first point.
         */
        if (
            preview.type ===
            "triangle"
        ) {
            const trianglePoints =
                (
                    geometry.points ||
                    []
                )
                    .filter(Boolean)
                    .map(toScreen)
                    .map(
                        point =>
                            `${point.x},${point.y}`
                    )
                    .join(" ");

            if (trianglePoints) {
                const triangle =
                    createSvgElement(
                        "polygon",
                        {
                            points:
                                trianglePoints,
                            fill:
                                "none",
                            stroke:
                                style.stroke,
                            "stroke-width":
                                1.5,
                            "stroke-dasharray":
                                "6 4",
                            opacity:
                                style.opacity
                        }
                    );

                svg.appendChild(
                    triangle
                );
            }

            return;
        }

        /*
         * ARC
         */
        if (
            preview.type ===
            "arc"
        ) {
            if (
                !geometry.center ||
                !Number.isFinite(
                    geometry.radius
                )
            ) {
                return;
            }

            const center =
                toScreen(
                    geometry.center
                );

            const radius =
                geometry.radius *
                scale;

            const startAngle =
                geometry.startAngle ??
                0;

            const endAngle =
                geometry.endAngle ??
                0;

            const path =
                createSvgElement(
                    "path",
                    {
                        d:
                            arcPathData(
                                center,
                                radius,
                                startAngle,
                                endAngle
                            ),
                        fill:
                            "none",
                        stroke:
                            style.stroke,
                        "stroke-width":
                            1.5,
                        "stroke-dasharray":
                            "6 4",
                        opacity:
                            style.opacity
                    }
                );

            svg.appendChild(
                path
            );

            return;
        }

        /*
         * 2D COORDINATE SYSTEM
         */

        if (
            preview.type ===
            "coordinate-system-2d"
        ) {
            appendCoordinateSystem(
                svg,
                geometry,
                style,
                state,
                bounds,
                true,
                -(Number(geometry.rotation) || 0)
            );
            return;
        }

        /*
         * STATICS SPAN PREVIEW
         *
         * A force, a load or a connection previews as the
         * very symbol it will become, so it runs through the
         * ordinary entity renderer rather than gaining a
         * second drawing system just for the preview. The
         * preview id keeps it out of selection and hit
         * testing, and its dashed style keeps it visually
         * distinct from the committed feature.
         */
        if (
            STATICS_PREVIEW_TYPES.includes(
                preview.type
            )
        ) {
            appendEntity(
                svg,
                {
                    ...preview,
                    isPreview: true
                },
                state,
                bounds
            );
        }
    }

    /*
     * Statics features that can be previewed as a two-point
     * span. They are drawn by appendEntity, so the preview
     * and the committed feature always match.
     */
    const STATICS_PREVIEW_TYPES = [
        "force",
        "load",
        "varying-load",
        "pin-connection",
        "fixed-connection",
        "slider-connection",
        "moment",
        "pin-support",
        "roller-support",
        "fixed-support",
        "smooth-support",
        "beam",
        "truss",
        "cable",
        "shaft",

        /*
         * An analysis diagram is here for the same reason as the rest.
         *
         * Without it, moving a graph drew NOTHING at the drag-to position
         * - no frame, no axis, no curve - so the student saw the graph
         * refuse to move until they released, then jump. It was listed as
         * absent because a diagram is not a two-point span like a beam, and
         * this list started out as spans only; the ones added since (loads,
         * moments, supports) are all things with their own drawing routine
         * that appendEntity handles just as well.
         */
        "analysis-diagram"
    ];

export {
    previewStyle,
    renderPreview,
    STATICS_PREVIEW_TYPES
};
