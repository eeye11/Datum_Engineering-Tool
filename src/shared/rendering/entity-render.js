/*
 * Drawing one feature: the per-type dispatch that turns a stored feature
 * into SVG.
 *
 * Part of the renderer (see renderer.js), split out by concern.
 */
import enggDrawingState from "../model/drawing-state.js";
import { isConnectionType, isSupportType } from "../model/feature-types.js";
import { createSvgElement } from "./svg-primitives.js";
import { drawVectorOrSymbol, drawGenericConnection } from "./entities/draw-forces-and-supports.js";
import { drawMoment, drawUniformLoad, drawVaryingLoad } from "./entities/draw-loads.js";
import { drawDimension, drawAnnotate, drawAnnotation } from "./entities/draw-annotations.js";
import { drawMemberOrDiagram } from "./entities/draw-members.js";
import { drawPoint, drawLine, drawCircle, drawSum, drawRectangleOutline, drawPlant, drawGain, drawPolyline, drawPolygon, drawTriangle, drawArc, drawCoordinateSystem2d } from "./entities/draw-geometry.js";
import { drawParticle, drawRigidBody } from "./entities/draw-bodies.js";
import drawDynamicsSymbol from "./entities/draw-dynamics.js";
import { drawRankineCycle, drawNozzleDiffuser, drawTurbineCompressor, drawTank, drawPistonCylinder, drawProcessOverlay, drawSaturationCurve } from "./entities/draw-thermodynamics.js";
import { drawElbow, drawJunction, drawPipeDuct, drawFlowArrow, drawReducer, drawEquipment, drawVessel, drawFluidLevel, drawFreeFlowArrow, drawFlowDirection, drawPressureProfile, drawFlowProfile, drawSectionPlane } from "./entities/draw-fluids.js";
import { MATH_RENDERERS } from "./entities/draw-math.js";
import { HEAT_RENDERERS } from "./entities/draw-heat-transfer.js";
import { isProcessDiagram } from "../../features/workspace/model/thermodynamics/saturation-curve.js";
import { isPistonCylinder } from "../../features/workspace/model/thermodynamics/piston-cylinder.js";
import { isControlBlock, isGain, isSum } from "../model/plant.js";
import { dieselCycleFeatures } from "../../features/workspace/model/thermodynamics/diesel-cycle.js";
import { ottoCycleFeatures } from "../../features/workspace/model/thermodynamics/otto-cycle.js";
import { carnotCycleFeatures } from "../../features/workspace/model/thermodynamics/carnot-cycle.js";


    /*
     * ========================================================
     * WHICH FUNCTION DRAWS WHICH FEATURE
     * ========================================================
     *
     * Tried IN ORDER for every feature. A renderer runs when its test matches,
     * and returning true ends the feature; otherwise the next one is tried -
     * which is how a rigid body is outlined as a rectangle and then drawn as a
     * body. A new feature type adds its renderer to this table.
     */
    const ENTITY_RENDERERS = [
        /*
         * THE DYNAMICS SYMBOLS DRAW THEMSELVES.
         *
         * A spring, a damper, a vector, a trajectory or a pulley stores its own
         * geometry and is not any of the generic feature kinds below - without
         * this entry they matched nothing, so the tools created objects that
         * were listed in Objects and drew no ink anywhere. A symbol whose
         * renderer declines (the reference line, point and arc, which are
         * ordinary construction features wearing a Dynamics label) falls
         * through to the shared renderers below, which draw it as ever.
         */
        { matches: entity => Boolean(entity?.engineering?.dynamicsType), draw: drawDynamicsSymbol },
        /*
         * A resultant and a component analysis are vectors too, so they share
         * this pass rather than getting a symbol of their own. What says which
         * is which is the annotation beside them.
         */
        { matches: entity => entity.type === "force" || entity.type === "resultant" || entity.type === "force-components" || isSupportType(entity.type) || isConnectionType(entity.type), draw: drawVectorOrSymbol },
        { matches: entity => entity.type === "moment", draw: drawMoment },
        { matches: entity => entity.type === "dimension", draw: drawDimension },
        { matches: entity => entity.type === "annotate", draw: drawAnnotate },
        { matches: entity => entity.type === "annotation", draw: drawAnnotation },
        { matches: entity => entity.type === "beam" || entity.type === "truss" || entity.type === "cable" || entity.type === "shaft" || entity.type === "analysis-diagram", draw: drawMemberOrDiagram },
        /*
         * A LOAD DRAWN BY THE VARYING TOOL IS A VARYING LOAD.
         *
         * Both load tools build one `load` feature - a body, a direction and
         * a profile of points - and both are drawn by the same painter. What
         * the painter keys on is the SHAPE of that profile, and it has always
         * read a profile whose points differ in magnitude as the varying one.
         * The `staticsType` recorded at creation is the other, older
         * statement of the same fact, so a varying load saved before this is
         * still drawn (and listed, and annotated) as the varying load it is.
         */
        { matches: entity =>
            entity.type === "load" &&
            entity.engineering?.staticsType === "varying-distributed-load",
          draw: drawUniformLoad },
        { matches: entity => entity.type === "load", draw: drawUniformLoad },
        { matches: entity => entity.type === "varying-load", draw: drawVaryingLoad },
        { matches: entity => entity.type === "connection", draw: drawGenericConnection },
        { matches: entity => entity.type === "point", draw: drawPoint },
        { matches: entity => entity.type === "line", draw: drawLine },
        { matches: isSum, draw: drawSum },
        { matches: entity => entity.type === "circle", draw: drawCircle },
        { matches: entity => entity.type === "particle", draw: drawParticle },
        /*
         * THERMODYNAMICS. A process path's states are an overlay, appended last;
         * a saturation curve and a piston-cylinder are rectangles in storage, so
         * they are drawn here and the plain rectangle outline below skips them.
         */
        { matches: entity => entity.metadata?.thermodynamicsKind === "process-path", draw: drawProcessOverlay },
        { matches: entity => isProcessDiagram(entity), draw: drawSaturationCurve },
        { matches: entity => isPistonCylinder(entity), draw: drawPistonCylinder },
        { matches: isGain, draw: drawGain },
        { matches: isControlBlock, draw: drawPlant },
        { matches: entity => entity.metadata?.thermodynamicsKind === "tank", draw: drawTank },
        { matches: entity => entity.metadata?.thermodynamicsKind === "rankine-cycle", draw: drawRankineCycle },
        { matches: entity => entity.metadata?.thermodynamicsKind === "nozzle-diffuser", draw: drawNozzleDiffuser },
        { matches: entity => entity.metadata?.thermodynamicsKind === "turbine-compressor", draw: drawTurbineCompressor },
        { matches: entity => (entity.type === "rectangle" && !["tank", "rankine-cycle", "nozzle-diffuser", "turbine-compressor"].includes(entity.metadata?.thermodynamicsKind) && !isPistonCylinder(entity) && !isProcessDiagram(entity)) || entity.type === "rigid-body", draw: drawRectangleOutline },
        { matches: entity => entity.type === "rigid-body", draw: drawRigidBody },
        { matches: entity => entity.type === "polyline", draw: drawPolyline },
        { matches: entity => entity.type === "polygon", draw: drawPolygon },
        { matches: entity => entity.type === "freeform-polygon", draw: drawTriangle },
        { matches: entity => entity.type === "triangle", draw: drawTriangle },
        { matches: entity => entity.type === "arc", draw: drawArc },
        { matches: entity => entity.type === "coordinate-system-2d", draw: drawCoordinateSystem2d },
        { matches: entity => entity.type === "pipe-duct", draw: drawPipeDuct },
        { matches: entity => entity.type === "elbow", draw: drawElbow },

        /* A junction is one fitting: its contour, and any free branch ticks. */
        { matches: entity => entity.type === "junction", draw: drawJunction },

        /* A flow arrow rides its pipe: one arrowhead on the run's centreline. */
        { matches: entity => entity.type === "flow-arrow", draw: drawFlowArrow },

        /*
         * THE REST OF THE FLUIDS SCHEMATIC TOOLS.
         *
         * Each is one object with its own model, so each gets one painter. They
         * are listed AFTER the flow arrow because they are all distinct types -
         * no two of these tests can match the same feature.
         */
        { matches: entity => entity.type === "reducer-expander", draw: drawReducer },
        { matches: entity => ["pump", "valve", "flow-meter"].includes(entity.type), draw: drawEquipment },
        { matches: entity => entity.type === "reservoir-tank", draw: drawVessel },
        { matches: entity => entity.type === "fluid-level", draw: drawFluidLevel },
        { matches: entity => entity.type === "flow-direction-diagram", draw: drawFlowDirection },
        { matches: entity => entity.type === "pressure-profile", draw: drawPressureProfile },
        { matches: entity => entity.type === "flow-profile", draw: drawFlowProfile },
        { matches: entity => entity.type === "section-plane", draw: drawSectionPlane },

        /*
         * THE MATH / ANALYSIS OBJECTS.
         *
         * Each is its own type with its own painter, and the table is built
         * from the Math module's own list so a type added there is drawn here
         * without a second edit. They are LAST because their types are unique -
         * no earlier test can match one - and being last keeps the existing
         * dispatch order untouched.
         */
        ...MATH_RENDERERS,

        /*
         * THE HEAT TRANSFER OBJECTS.
         *
         * Each is its own type with its own painter, and the table is built
         * from the Heat Transfer module's own list so a type added there is
         * drawn here without a second edit. They are LAST because their types
         * are unique - no earlier test can match one - and being last keeps the
         * existing dispatch order untouched.
         */
        ...HEAT_RENDERERS
    ];

    /*
     * THE FREE FLOW ARROW IS THE ONE SPLIT.
     *
     * `flow-arrow` is used by TWO tools - the free directional arrow and the
     * pipe-attached indicator - and they are told apart by what they store: an
     * attachment (a host pipe and a fraction along it) or a free span (two
     * points). Both are arrows, so both draw; the painter differs.
     */
    const FLOW_ARROW_RENDERER = ENTITY_RENDERERS.find((renderer) => renderer.draw === drawFlowArrow);

    if (FLOW_ARROW_RENDERER) {
        FLOW_ARROW_RENDERER.draw = (context) =>
            context.entity?.attachment ? drawFlowArrow(context) : drawFreeFlowArrow(context);
    }


    function appendEntity(
        svg,
        entity,
        state,
        bounds
    ) {
        if (["diesel-cycle", "otto-cycle", "carnot-cycle"].includes(entity.metadata?.thermodynamicsKind)) {
            const features = entity.metadata.thermodynamicsKind === "carnot-cycle" ? carnotCycleFeatures(entity.geometry) : entity.metadata.thermodynamicsKind === "otto-cycle" ? ottoCycleFeatures(entity.geometry) : dieselCycleFeatures(entity.geometry);
            features.forEach(feature => appendEntity(svg, feature, state, bounds));
            return;
        }
        const parentSvg = svg;
        svg = createSvgElement("g");
        svg.classList.add("drawing-feature");

        /*
         * THE OBJECT BEING TYPED INTO IS NOT DRAWN AS "SELECTED".
         *
         * Opening a text field selects its object, and the selection style
         * recolours the feature and adds a glow - a second, bright box around
         * the words the student is already inside. While the field is open the
         * editor IS the visible object, so the highlight stands down and comes
         * back when the field closes.
         */
        const beingEdited = state.textEntryObjectId === entity.id;

        if (!beingEdited && state.selection?.selectedObjectIds?.includes(entity.id)) {
            svg.classList.add("drawing-entity-selected");
        }
        if (!beingEdited && state.selection?.hoveredObjectId === entity.id) {
            svg.classList.add("drawing-entity-hovered");
        }
        svg.dataset.featureId = entity.id;

        const scale =
            enggDrawingState
                .BASE_PIXELS_PER_UNIT *
            state.camera.zoom;

        const geometry =
            entity.geometry || {};

        const style =
            entity.style || {};

        const toScreen =
            point =>
                enggDrawingState
                    .engineeringToScreen(
                        point,
                        bounds,
                        state
                    );

        const context = {
            svg,
            parentSvg,
            entity,
            state,
            bounds,
            scale,
            geometry,
            style,
            toScreen
        };

        /*
         * THE FIRST MATCHING RENDERER IS THE ONE THAT DRAWS.
         *
         * The table is a DISPATCH - one painter per feature - so the first test
         * that matches decides, and what that painter does with the feature is
         * its own decision. A painter that DECLINES (returns true without
         * appending) hands the feature to the renderers BESIDE it, which is how a
         * Dynamics reference point - an ordinary `point` with a Dynamics mark -
         * is drawn by the point painter after the Dynamics painter said it had
         * nothing of its own to add. The group that was already filled stays in
         * the context, so the next painter draws into the same feature.
         */
        for (const renderer of ENTITY_RENDERERS) {
            if (renderer.matches(entity) && renderer.draw(context) === true) {
                return;
            }
        }


        /*
         * SHOW MAGNITUDES, DRAWN FROM THE FEATURE.
         *
         * Everything above draws what the document happens to contain. A
         * force's magnitude is not a separate thing on the sheet - it is a
         * property OF the force - so there was nothing for the setting to
         * switch on. It is drawn here instead, from the feature itself, so
         * it cannot disagree with the force it belongs to.
         *
         * NOT STORED, and NOT SELECTABLE: this is the feature's own value
         * rendered, not a second object. It has no id in the document, so
         * clicking it selects the force, which is what clicking a force
         * should do.
         */
        if (context.overlay) svg.appendChild(context.overlay);
        if (svg.childNodes.length) {
            parentSvg.appendChild(svg);
        }
    }

export {
    appendEntity
};
