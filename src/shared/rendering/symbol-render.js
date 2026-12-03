/*
 * Engineering symbols: supports, connections, coordinate systems and the
 * rigid body.
 *
 * Part of the renderer (see renderer.js), split out by concern.
 */
import enggFeatureGeometry from "../geometry/feature-geometry.js";
import enggDrawingState from "../model/drawing-state.js";
import { applyStyle, createSvgElement, scaledStrokeWidth, worldLength, zoomedFontHere } from "./svg-primitives.js";
import { SUPPORT_DEFAULT_SIZE, SUPPORT_FACE_CLEARANCE, SUPPORT_PROPORTIONS } from "./latex/symbol-sizes.js";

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
    function appendSupportSymbol(
        svg,
        anchor,
        type,
        orientation,
        stroke,
        supportSize = SUPPORT_DEFAULT_SIZE,
        halfDepth = 0
    ) {
        /*
         * A SUPPORT'S SYMBOL IS THE DRAWING'S, SO IT SCALES WITH THE CAMERA.
         *
         * `size` and `ground` are the triangle's half-extent and the length of
         * its ground line in WORLD units - the same sizes the source writer
         * draws the symbol with (`latex/symbol-sizes.js`).
         *
         * THEY WERE SCREEN PIXELS. The symbol is laid out around a point that
         * has already been projected, so a bare `9` was nine pixels at every
         * magnification: a support stayed the same size while the beam it
         * carries grew, and at 400% it was a speck on a member four times its
         * length. Multiplying by the zoom converts the world size into the
         * pixels the overlay needs, so the support keeps its proportion to its
         * member at every zoom - and matches the compiled picture beside it.
         */
        const stored = Number(supportSize);

        /*
         * `size` IS THE SYMBOL'S SIZE, in world units: the distance from its
         * apex (the point on the member) to its base. Every other length below
         * is a fraction of it (`SUPPORT_PROPORTIONS`), so the shape is the
         * conventional support and only its size changes - and the source
         * writer reads the SAME table, so sheet and code are one symbol.
         */
        const size = worldLength(
            Number.isFinite(stored) && stored > 0 ? stored : SUPPORT_DEFAULT_SIZE
        );

        /*
         * The symbol's own axes, from the angle the caller derived
         * from the body.
         *
         * Screen y grows downward, which is why the perpendicular is
         * negated: an angle of -90 degrees means "straight up the
         * screen", and without the negation every symbol would be
         * drawn upside down and the two would be the same way up.
         */
        const out = {
            x: Math.cos(orientation),
            y: Math.sin(orientation)
        };

        const across = {
            x: -out.y,
            y: out.x
        };

        /*
         * A point `outward` units away from the anchor, `sideways`
         * units along the body.
         *
         * A signed pair rather than a distance and a side, so a
         * negative simply goes the other way - which is exactly what
         * Flip needs and is why a flipped support is the same drawing
         * turned round rather than a second drawing.
         */
        const at = (outward, sideways = 0) => ({
            x: anchor.x + out.x * outward + across.x * sideways,
            y: anchor.y + out.y * outward + across.y * sideways
        });

        const line = (from, to, width, opacity) => {
            const element =
                createSvgElement("line", {
                    x1: from.x,
                    y1: from.y,
                    x2: to.x,
                    y2: to.y,
                    stroke,
                    "stroke-width": penWidth(width),
                    ...(opacity
                        ? { "stroke-opacity": opacity }
                        : {})
                });

            element.setAttribute(
                "pointer-events",
                "none"
            );

            svg.appendChild(element);

            return element;
        };

        if (type === "fixed-support") {
            const wall = size * SUPPORT_PROPORTIONS.wallHalfWidth;
            const hatch = size * SUPPORT_PROPORTIONS.wallHatchDrop;
            const step = size * SUPPORT_PROPORTIONS.hatchStep;

            /* The wall line, ACROSS the member, at the attachment point. */
            line(
                at(0, -wall),
                at(0, wall),
                1
            );

            for (
                let offset = -wall;
                offset <= wall + 1e-9;
                offset += step
            ) {
                /*
                 * FROM THE WALL BACKWARD, never across it: every stroke
                 * starts ON the wall (0) and runs away from the body, so the
                 * hatch reads as the solid the member is fixed into.
                 */
                line(
                    at(0, offset),
                    at(hatch, offset + step),
                    0.4
                );
            }

            return;
        }

        if (type === "smooth-support") {
            /*
             * A rounded contact with its normal reaction, which
             * is what distinguishes a smooth support.
             */
            const radius = size * SUPPORT_PROPORTIONS.smoothRadius;
            const centre = at(radius);
            const stem = size * SUPPORT_PROPORTIONS.smoothStem;
            const halfGround = (size * SUPPORT_PROPORTIONS.ground) / 2;

            const contact =
                createSvgElement("circle", {
                    cx: centre.x,
                    cy: centre.y,
                    r: radius,
                    fill: "none",
                    stroke,
                    "stroke-width": penWidth(0.6)
                });

            contact.setAttribute(
                "pointer-events",
                "none"
            );

            svg.appendChild(contact);

            line(at(0), at(stem), 0.6);
            line(at(-radius, -halfGround), at(-radius, halfGround), 0.6);

            return;
        }

        /*
         * PIN AND ROLLER SHARE THE TRIANGLE; THE ROLLER ADDS ITS WHEELS.
         *
         * THE APEX SITS ON THE MEMBER'S FACE. The anchor the caller projects is
         * the FACE point - the member's centreline plus its half depth and a
         * clearance - so the symbol stands out from there, clear of the drawn
         * bar. A support's tip must still visibly TOUCH the member, so the apex
         * is pulled `face` back along `out` to land on the face itself.
         *
         * The triangle used to be centred on the anchor (`-size` to `+size`),
         * with BOTH ends wrong: the apex was buried `size` inside the member, so
         * the bar appeared to grow out of the middle of its own support.
         */
        const rollers = type === "roller-support";

        const halfWidth = size * SUPPORT_PROPORTIONS.halfWidth;
        const halfGround = (size * SUPPORT_PROPORTIONS.ground) / 2;
        const drop = size * SUPPORT_PROPORTIONS.rollerDrop;
        const wheelRadius = size * SUPPORT_PROPORTIONS.rollerRadius;

        /*
         * HOW FAR TO PULL THE APEX BACK, in the same world units.
         *
         * `anchor` is already the placement's render point - the member's half
         * depth PLUS a clearance out from the centreline - so the tip steps back
         * exactly that clearance to land on the FACE.
         *
         * IT USED TO STEP BACK CLEARANCE + HALF DEPTH, which cancelled the half
         * depth and put the tip on the member's CENTRELINE: the whole support was
         * drawn inside the beam rather than under it. A fixed support took no
         * step at all, which put its wall a clearance beyond the end.
         */
        const face = SUPPORT_FACE_CLEARANCE + halfDepth;

        const apex = at(-face);
        const left = at(-face + size, halfWidth);
        const right = at(-face + size, -halfWidth);

        const triangle =
            createSvgElement("polygon", {
                points: [
                    `${apex.x},${apex.y}`,
                    `${left.x},${left.y}`,
                    `${right.x},${right.y}`
                ].join(" "),
                fill: "none",
                stroke,
                "stroke-width": penWidth(0.7)
            });

        triangle.setAttribute(
            "pointer-events",
            "none"
        );

        svg.appendChild(triangle);

        if (rollers) {
            [-halfWidth / 2, halfWidth / 2].forEach(offset => {
                const centre = at(-face + size + drop / 2, offset);

                const roller =
                    createSvgElement("circle", {
                        cx: centre.x,
                        cy: centre.y,
                        r: wheelRadius,
                        fill: "none",
                        stroke,
                        "stroke-width": penWidth(0.5)
                    });

                roller.setAttribute(
                    "pointer-events",
                    "none"
                );

                svg.appendChild(roller);
            });

            line(
                at(-face + size + drop, -halfGround),
                at(-face + size + drop, halfGround),
                0.6
            );
        } else {
            line(
                at(-face + size, -halfGround),
                at(-face + size, halfGround),
                0.6
            );
        }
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
