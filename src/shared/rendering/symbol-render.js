/*
 * Engineering symbols: supports, connections, coordinate systems and the
 * rigid body.
 *
 * Part of the renderer (see renderer.js), split out by concern.
 */
import enggFeatureGeometry from "../geometry/feature-geometry.js";
import enggDrawingState from "../model/drawing-state.js";
import { applyStyle, cameraScale, createSvgElement, scaledStrokeWidth, worldLength, zoomedFontHere } from "./svg-primitives.js";
import { SUPPORT_DEFAULT_SIZE, supportSymbol } from "./latex/support-symbol.js";

/*
 * A SYMBOL'S PEN.
 *
 * A symbol's pens are written here as drawn weights - fractions of the
 * feature's own `lineWidth` (0.5, 0.6, 0.75...) - and every one of them used to
 * be written `N / zoom`, which held the pen at a constant number of screen
 * pixels while the symbol it outlines grew with the camera. At 400% a support's
 * outline was a quarter of the weight it should have been against a member four
 * times as heavy; at 25% it was four times too heavy.
 *
 * A PEN IS THE DRAWING'S, so it is converted EXACTLY as the symbol's geometry
 * is: `scaledStrokeWidth` states the weight and `worldLength` carries it through
 * the camera the overlay is drawn with. Reading them as one expression here is
 * what makes the symbol's outline and its shape agree at every zoom.
 */
function penWidth(lineWidth) {
    return scaledStrokeWidth(lineWidth);
}

/*
 * THE SUPPORT SYMBOL IS THE ONE DEFINITION IN `latex/support-symbol.js`.
 *
 * The canvas no longer keeps its own proportions table: it asks the shared
 * module for the symbol's shapes in the local (u, v) frame, then turns each
 * one into world coordinates with the member's own outward normal. One
 * geometry, two ways of drawing it - the sheet and its generated source
 * cannot disagree again.
 */
function drawSharedSupportSymbol(svg, symbol, anchor, out, across, stroke) {
    /*
     * The symbol's frame is in MODEL units; `anchor` is in SCREEN pixels.
     * `cameraScale()` is the same pixels-per-model-unit the anchor itself was
     * projected through (`engineeringToScreen` multiplies by it), so every u
     * and v scales with the zoom exactly as the geometry does. The bare zoom
     * that used to sit here left the symbol BASE_PIXELS_PER_UNIT times smaller
     * than its own anchor - the "supports scaled wrongly" fault.
     */
    const scale = cameraScale();
    const at = (u, v) => ({
        x: anchor.x + out.x * u * scale + across.x * v * scale,
        y: anchor.y + out.y * u * scale + across.y * v * scale
    });

    symbol.lines.forEach(shape => {
        const element = createSvgElement("line", {
            x1: at(shape.from.u, shape.from.v).x,
            y1: at(shape.from.u, shape.from.v).y,
            x2: at(shape.to.u, shape.to.v).x,
            y2: at(shape.to.u, shape.to.v).y,
            stroke,
            "stroke-width": penWidth(shape.weight ?? 1)
        });

        element.setAttribute("pointer-events", "none");
        svg.appendChild(element);
    });

    symbol.polygons.forEach(shape => {
        const element = createSvgElement("polygon", {
            points: shape.points
                .map(point => {
                    const world = at(point.u, point.v);

                    return `${world.x},${world.y}`;
                })
                .join(" "),
            fill: "none",
            stroke,
            "stroke-width": penWidth(0.7)
        });

        element.setAttribute("pointer-events", "none");
        svg.appendChild(element);
    });

    symbol.circles.forEach(shape => {
        const centre = at(shape.centre.u, shape.centre.v);
        /* The radius is in the symbol's own model units, like every other
         * offset here - so it converts with the anchor's scale, not the bare
         * zoom. */
        const element = createSvgElement("circle", {
            cx: centre.x,
            cy: centre.y,
            r: shape.radius * scale,
            fill: "none",
            stroke,
            "stroke-width": penWidth(0.6)
        });

        element.setAttribute("pointer-events", "none");
        svg.appendChild(element);
    });
}


    /*
     * Standard engineering support symbols.
     *
     * Pin is a triangle on a hatched ground line, roller adds the
     * rollers, fixed is a hatched wall, and smooth shows a rounded
     * contact with its normal reaction.
     *
     * DRAWN IN THE BODY'S OWN FRAME, WHICH IS WHY THE ORIENTATION
     * MATTERS.
     *
     * Every offset below is measured along one axis - `out` away from
     * the body, `across` along it - and the two are turned into screen
     * coordinates by `at`. Nothing is written as a fixed screen x or y.
     *
     * That is the difference between a support that belongs to its
     * beam and one that merely sits near it. Written as screen
     * coordinates, every one of these symbols hangs straight down
     * regardless of the member it supports, so a beam drawn at an
     * angle carries four supports pointing off at four different wrong
     * angles - and a support placed on the far side of the body
     * renders in the same place as one on the near side, because the
     * drawing has no way to know which side it is on.
     *
     * The convention is kept exactly as it was: a symbol is drawn with
     * its apex against the body and its ground further out, so "out"
     * is the direction the ground faces.
     * AND THE SIZE IS THE STUDENT'S.
     *
     * Every offset below is in the triangle's own proportions, so they are
     * scaled by the size the support stores (`geometry.supportSize`, the same
     * value the source writer reads). An unresized support has no stored size
     * and is drawn exactly as it always was - 9 units, the conventional
     * triangle - so this changes nothing about a drawing that never touched the
     * size handle.
     */
    /*
     * `axes` IS THE SYMBOL'S OWN SCREEN FRAME - `{ out, across }` - when the
     * caller has one (a support whose frame is derived from its member). It is
     * the SAME pair the selection box and the hit test use, turned into the
     * painter's SCREEN space (see `appendSupportSymbol`). Without it the single
     * `orientation` angle is used, which is what a free support has.
     */
    function appendSupportSymbol(
    svg,
    anchor,
    type,
    orientation,
    stroke,
    supportSize = SUPPORT_DEFAULT_SIZE,
    clear = 0,
    axes = null
    ) {
        /*
         * A SUPPORT'S SYMBOL IS THE DRAWING'S, SO IT SCALES WITH THE CAMERA.
         *
         * The geometry is the shared one - `supportSymbol` in
         * `latex/support-symbol.js` - written once, in the symbol's own local
         * frame, and read by BOTH the canvas painter and the TikZ writer. The
         * canvas used to keep its own proportions table here, and the two
         * drifted apart.
         */
        const stored = Number(supportSize);
        const size =
            Number.isFinite(stored) && stored > 0
                ? stored
                : SUPPORT_DEFAULT_SIZE;

        /*
         * The symbol's own axes, from the frame the caller derived from the
         * body.
         *
         * THE FRAME THE CALLER HANDS OVER IS IN WORLD TERMS (`+y` up) - the
         * same pair the TikZ writer, the selection box and the hit test read -
         * and this function paints into SCREEN pixels (`+y` down). So `out`
         * has its vertical component negated on the way in. Without that, an
         * attached support was drawn MIRRORED about its own axis: a pin under a
         * level beam sat with its apex pointing back up INTO the beam, its
         * ground line above it, and the selection box - drawn from the world
         * frame - landed beside the symbol instead of over it.
         *
         * A free support has no frame, only the screen `orientation` angle,
         * and is drawn exactly as stated.
         */
        const hasAxes =
            axes?.out &&
            Number.isFinite(axes.out.x) &&
            Number.isFinite(axes.out.y) &&
            axes?.across &&
            Number.isFinite(axes.across.x) &&
            Number.isFinite(axes.across.y);

        const out = hasAxes
            ? { x: axes.out.x, y: -axes.out.y }
            : {
                  x: Math.cos(orientation),
                  y: Math.sin(orientation)
              };

        const across = hasAxes
            ? { x: axes.across.x, y: -axes.across.y }
            : {
                  x: -out.y,
                  y: out.x
              };

        /*
         * STEP BACK TO THE FACE. The projected anchor is the placement's
         * render point - half the member's depth PLUS a clearance out from the
         * centreline - but the shared symbol's contact point (its local u = 0)
         * is the member's FACE itself, so the anchor steps back exactly that
         * clearance along `out`. A free support has no member and no clearance.
         */
        /*
         * THE STEP-BACK USES THE ANCHOR'S OWN SCALE. The anchor sits
         * `(halfDepth + clear) * cameraScale()` pixels out from the
         * centreline, so the apex has to step back `clear * cameraScale()`
         * pixels to land ON the face. Converted with the bare zoom instead, it
         * stepped back too little and left the symbol standing one drawing
         * unit clear of the beam.
         */
        const clearance = cameraScale() * (Number(clear) || 0);
        const contact = {
            x: anchor.x - out.x * clearance,
            y: anchor.y - out.y * clearance
        };

        drawSharedSupportSymbol(
            svg,
            supportSymbol(type, size),
            contact,
            out,
            across,
            stroke
        );
    }

    /*
     * Connection symbols: pin shows a joint circle, fixed
     * shows a rigid block, slider shows a guided slider.
     *
     * THE MARKS ARE THE DRAWING'S SIZE, NOT THE WINDOW'S. Every offset below
     * was a fixed number of PIXELS around an already-projected anchor, so a
     * joint stayed four pixels across while its members grew - and the compiled
     * picture beside it drew the same symbol at a world size. Scaling each
     * WORLD size by the zoom is what makes the two agree at every magnification.
     */
    function appendConnectionSymbol(
        svg,
        anchor,
        type,
        stroke
    ) {
        if (type === "fixed-connection") {
            const block = worldLength(8);

            svg.appendChild(
                createSvgElement("rect", {
                    x: anchor.x - block,
                    y: anchor.y - block,
                    width: block * 2,
                    height: block * 2,
                    fill: "none",
                    stroke,
                    "stroke-width": penWidth(0.75)
                })
            );

            return;
        }

        if (type === "slider-connection") {
            svg.appendChild(
                createSvgElement("line", {
                    x1: anchor.x - worldLength(14),
                    y1: anchor.y - worldLength(7),
                    x2: anchor.x + worldLength(14),
                    y2: anchor.y - worldLength(7),
                    stroke,
                    "stroke-width": penWidth(0.6)
                })
            );

            svg.appendChild(
                createSvgElement("rect", {
                    x: anchor.x - worldLength(7),
                    y: anchor.y - worldLength(5),
                    width: worldLength(14),
                    height: worldLength(10),
                    fill: "none",
                    stroke,
                    "stroke-width": penWidth(0.7)
                })
            );

            return;
        }

        svg.appendChild(
            createSvgElement("circle", {
                cx: anchor.x,
                cy: anchor.y,
                r: worldLength(4),
                fill: "none",
                stroke,
                "stroke-width": penWidth(0.7)
            })
        );
    }

    function appendCoordinateSystem(
        svg,
        geometry,
        style,
        state,
        bounds,
        isPreview = false,
        rotation = 0
    ) {
        const scale =
            enggDrawingState
                .BASE_PIXELS_PER_UNIT *
            state.camera.zoom;

        const origin =
            enggDrawingState
                .engineeringToScreen(
                    geometry.origin ||
                        {
                            x: 0,
                            y: 0
                        },
                    bounds,
                    state
                );

        /*
         * A rotated axis is drawn as a rotated group rather than as four
         * separately-computed endpoints. The origin is the pivot, so the arms
         * turn about the point the student placed and the labels turn with
         * them. A committed axis carries a rotation of 0 and lands exactly
         * where it always did.
         */
        const group =
            rotation
                ? createSvgElement("g", {
                      transform:
                          `rotate(${(rotation * 180) / Math.PI} ${origin.x} ${origin.y})`
                  })
                : svg;

        /*
         * Four independent extensions one feature.
         *
         * xPositiveLength / xNegativeLength /
         * yPositiveLength / yNegativeLength are stored
         * separately, so extending one side never resizes
         * the others. Older files that only carry
         * axisLength still work through the fallback.
         */
        const legacyLength =
            Number(geometry.axisLength);

        const fallbackLength =
            Number.isFinite(legacyLength) && legacyLength > 0
                ? legacyLength
                : 25;

        const readLength = value =>
            Math.max(
                1,
                Number.isFinite(Number(value)) && Number(value) > 0
                    ? Number(value)
                    : fallbackLength
            ) * scale;

        const xAxisLength =
            readLength(geometry.xPositiveLength);


        const yAxisLength =
            readLength(geometry.yPositiveLength);


        const axisColor =
            style.stroke ||
            "#000000";

        /*
         * THE AXIS IS DRAWN AT THE FEATURE'S OWN PEN WEIGHT.
         *
         * It used to be a constant 1 to 1.5 overlay pixels, which is a SCREEN
         * width: the axes stayed the same thickness while the drawing they
         * measure grew, so at 400% they were hairlines against members four
         * times as heavy, and the compiled picture - which states the same pen
         * in the drawing's unit - disagreed with them at every zoom but 100%.
         * `scaledStrokeWidth` is the one conversion a feature's `lineWidth`
         * goes through, so an axis is as heavy as the geometry beside it.
         */
        const axisWidth = scaledStrokeWidth(
            Number(style.lineWidth) || 0.5
        );

        const opacity =
            isPreview
                ? "0.45"
                : null;

        /*
         * Positive X axis
         */
        const xAxis =
            createSvgElement(
                "line",
                {
                    x1: origin.x,
                    y1: origin.y,
                    x2:
                        origin.x +
                        xAxisLength,
                    y2: origin.y,
                    stroke:
                        axisColor,
                    "stroke-width":
                        axisWidth,
                    "stroke-linecap":
                        "butt"
                }
            );


        /*
         * Positive Y axis
         */
        const yAxis =
            createSvgElement(
                "line",
                {
                    x1: origin.x,
                    y1: origin.y,
                    x2: origin.x,
                    y2:
                        origin.y -
                        yAxisLength,
                    stroke:
                        axisColor,
                    "stroke-width":
                        axisWidth,
                    "stroke-linecap":
                        "butt"
                }
            );


        /*
         * X arrowhead
         *
         * THE HEAD IS THE DRAWING'S SIZE. It was a fixed seven by three
         * overlay pixels, so it kept its size while the arm it caps grew with
         * the camera - a head that was right on a short axis and a speck on a
         * long one. `worldLength` converts it exactly as the arm was converted.
         */
        const headLength = worldLength(7);
        const headHalfWidth = worldLength(3);

        const xArrow =
            createSvgElement(
                "path",
                {
                    d:
                        `M ${origin.x + xAxisLength} ${origin.y}
                         L ${origin.x + xAxisLength - headLength} ${origin.y - headHalfWidth}
                         L ${origin.x + xAxisLength - headLength} ${origin.y + headHalfWidth}
                         Z`,
                    fill:
                        axisColor
                }
            );

        /*
         * Y arrowhead
         */
        const yArrow =
            createSvgElement(
                "path",
                {
                    d:
                        `M ${origin.x} ${origin.y - yAxisLength}
                         L ${origin.x - headHalfWidth} ${origin.y - yAxisLength + headLength}
                         L ${origin.x + headHalfWidth} ${origin.y - yAxisLength + headLength}
                         Z`,
                    fill:
                        axisColor
                }
            );

        const originMarker =
            createSvgElement(
                "circle",
                {
                    cx: origin.x,
                    cy: origin.y,
                    r: worldLength(1.5),
                    fill:
                        "#ffffff",
                    stroke:
                        axisColor,
                    "stroke-width":
                        axisWidth
                }
            );

        /*
         * X label
         *
         * There is intentionally only one coordinate-system
         * renderer now. drawing.js no longer overlays another
         * copy of these labels.
         */
        const xLabel =
            createSvgElement(
                "text",
                {
                    x:
                        origin.x +
                        xAxisLength,
                    y:
                        origin.y + worldLength(7),
                    "text-anchor": "middle",
                    "dominant-baseline": "middle",
                    fill:
                        axisColor,
                    "font-size":
                        zoomedFontHere(11),
                    "font-family":
                        "Arial, sans-serif",
                    "font-weight":
                        600
                }
            );

        xLabel.textContent =
            "X";

        /*
         * Y label
         */
        const yLabel =
            createSvgElement(
                "text",
                {
                    x:
                        origin.x - worldLength(7),
                    y:
                        origin.y -
                        yAxisLength,
                    "text-anchor": "middle",
                    "dominant-baseline": "middle",
                    fill:
                        axisColor,
                    "font-size":
                        zoomedFontHere(11),
                    "font-family":
                        "Arial, sans-serif",
                    "font-weight":
                        600
                }
            );

        yLabel.textContent =
            "Y";

        const elements = [
            xAxis,
            yAxis,
            xArrow,
            yArrow,
            originMarker,
            xLabel,
            yLabel
        ];

        if (opacity) {
            elements.forEach(
                element =>
                    element.setAttribute(
                        "opacity",
                        opacity
                    )
            );
        }

        /*
         * THE ELEMENTS GO INTO THE GROUP, NOT STRAIGHT INTO THE SVG. When the
         * axis is rotated the group carries the rotation, so appending to the
         * svg would draw a rotated axis in the unrotated place.
         */
        group.append(
            ...elements
        );

        if (group !== svg) {
            svg.appendChild(group);
        }
    }

    /*
     * Draw a rigid body in whichever shape it currently has.
     *
     * Each shape is a real closed outline, so a body reads as
     * the body the student chose rather than as a stand-in
     * drawn with whatever primitive was to hand. The shape is
     * taken from the shared geometry module, which is also
     * what the handles and the transforms read, so a change of
     * shape moves through all three together.
     */
    function appendRigidBody(svg, entity, geometry, style, toScreen, scale) {
        const shape =
            enggFeatureGeometry.rigidBodyShape(geometry);

        if (shape === "circle") {
            const center = toScreen(geometry.center || { x: 0, y: 0 });
            const radius =
                (Number(geometry.radius) || 0) * scale;

            const circle = createSvgElement("circle", {
                cx: center.x,
                cy: center.y,
                r: radius
            });

            applyStyle(circle, style);
            svg.appendChild(circle);
            return;
        }

        if (shape === "polygon") {
            const vertices = enggDrawingState
                .polygonVertices(geometry)
                .map(toScreen);

            if (vertices.length < 3) return;

            const polygon = createSvgElement("polygon", {
                points: vertices
                    .map(v => `${v.x},${v.y}`)
                    .join(" ")
            });

            applyStyle(polygon, style);
            svg.appendChild(polygon);
            return;
        }

        if (shape === "triangle") {
            const points = (geometry.points || []).filter(Boolean).map(toScreen);

            if (points.length < 3) return;

            const polygon = createSvgElement("polygon", {
                points: points
                    .map(v => `${v.x},${v.y}`)
                    .join(" ")
            });

            applyStyle(polygon, style);
            svg.appendChild(polygon);
            return;
        }

        /*
         * A rectangle. Its corners come from the shared module
         * so the drawn outline is the same outline the
         * transforms act on.
         */
        const corners = enggFeatureGeometry
            .rectangleCorners(geometry)
            .map(toScreen);

        if (corners.length < 3) return;

        const polygon = createSvgElement("polygon", {
            points: corners
                .map(v => `${v.x},${v.y}`)
                .join(" ")
        });

        applyStyle(polygon, style);
        svg.appendChild(polygon);
    }

export {
    appendSupportSymbol,
    appendConnectionSymbol,
    appendCoordinateSystem,
    appendRigidBody
};
