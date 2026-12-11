/*
 * The drawing primitives every part of the renderer shares: SVG element
 * creation, zoom-aware text and stroke sizes, line styles, and the zoom and
 * theme of the draw in progress.
 *
 * Part of the renderer (see renderer.js), split out by concern.
 */
import enggTheme from "../../components/layout/workspace/theme.js";
import enggCanvasPalette from "./canvas-palette.js";
import enggMathExpression from "../typography/math-expression.js";
import {
    DEFAULT_CANVAS_FONT_PX,
    SCRIPT_SCALE,
    normaliseFontSize,
    setTextTransform
} from "../typography/canvas-typography.js";
import { BASE_PIXELS_PER_UNIT } from "../typography/canvas-typography.js";
import canvasStroke from "./canvas-stroke-constants.js";


    const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

    /*
     * HOW FAR A FEATURE'S LABEL SITS FROM ITS ANCHOR, in screen pixels.
     *
     * A few pixels up and to the right, so the text clears the marker it
     * belongs to without drifting far enough to look like it labels something
     * else. It is a SCREEN offset - not a world one - so a label stays the same
     * readable distance from its feature at every zoom, and zooming in does not
     * walk the text away from the point.
     */
    const LABEL_OFFSET_PX = 7;

    /*
     * ========================================================
     * TEXT SCALES WITH THE ZOOM; NOTHING ELSE DOES
     * ========================================================
     *
     * Zooming in makes TEXT bigger so it stays readable as the drawing grows,
     * and zooming out makes it smaller so it stops crowding the geometry. It
     * changes NOTHING else: lines, arrows, symbols, dimension extension lines,
     * supports, moments and every geometric position are drawn in world units
     * through the camera, exactly as they were - they already scale with zoom
     * because they ARE the drawing, and a second scaling on top of that would
     * make an arrow twice the size the student drew.
     *
     * WHY A MODULE-LEVEL VALUE RATHER THAN A PARAMETER.
     *
     * Twelve places emit a `font-size`: the annotation model, the annotate
     * features, dimension text, the diagram axis labels
     * and tick numbers, and a handful inside the drawing helpers. Threading
     * `state` through every one of them - and through the helpers that do not
     * currently receive it - would be a dozen signature changes to carry one
     * number, and each would be a chance to forget one. It is set ONCE at the
     * top of every render, from the state that render was given, so it cannot
     * describe a zoom other than the one being drawn.
     *
     * IT IS READ-ONLY TO EVERYTHING BELOW. Nothing writes `state.camera.zoom`
     * from here, and nothing writes a feature's stored `style.fontSize` - the
     * student's own setting is theirs, and this only changes how large it is
     * PAINTED.
     */
    let activeZoom = 1;

    /*
     * ========================================================
     * THE THEME THE CURRENT FRAME IS BEING PAINTED IN
     * ========================================================
     *
     * A feature's stored colour is the AUTHORED one and must never change. What
     * the canvas paints is that colour RESOLVED for the active theme - ink on a
     * light sheet, ice on a dark one - so the same drawing is legible either way
     * without the document being rewritten.
     *
     * It is set ONCE at the top of every render, from the same place the zoom is,
     * and for the same reason: hundreds of call sites set a stroke, and threading
     * the theme through every one of them would be hundreds of chances to forget.
     * `paintColour` reads it, and it describes the frame being drawn because the
     * frame being drawn is what set it.
     *
     * IT IS READ-ONLY TO EVERYTHING BELOW. Nothing writes a feature's stored
     * `style.stroke` from here - `canvas-palette.js` is a pure function, so the
     * same authored colour always resolves to the same display colour and a theme
     * toggle can never accumulate.
     */
    let activeTheme = "light";

    /*
     * THE ONE PLACE A COLOUR BECOMES A PAINTED COLOUR.
     *
     * Every stroke and fill the renderer emits goes through here, so the rule is
     * stated once instead of being re-implemented - and re-implemented
     * differently - in each drawing function. That is what keeps geometry,
     * dimensions, annotations, forces, loads, supports and analysis graphics
     * consistent with one another, which the requirement asks for explicitly.
     *
     * `currentColor`, `none`, a URL and a named CSS colour are all returned
     * UNCHANGED by the palette: it only rewrites colours it can parse, so an
     * unfilled shape does not become a filled one.
     */
    function paintColour(colour) {
        return enggCanvasPalette.displayColourFor(colour, activeTheme);
    }

    /*
     * A CANVAS FONT SIZE IS A SCREEN SIZE, AND IT IS VALIDATED HERE.
     *
     * The size a label states is what it measures on the monitor - see
     * `shared/typography/canvas-typography.js`. It is never multiplied by the
     * zoom, because `textNode` cancels the camera on the glyphs instead. This
     * function is the one place a size is made safe: an object written before
     * the typography system may carry no size at all, a zero, a string, or a
     * negative, and every one of those resolves to the shared 16 px default
     * rather than to an attribute the browser refuses.
     *
     * (It used to multiply by `sqrt(zoom)` so text "responded" to the viewport.
     * That made a label grow by `zoom * sqrt(zoom)` while the drawing grew by
     * `zoom`, so the annotation drifted out of proportion as the student
     * zoomed - and the exported figure, which states a fixed physical size,
     * disagreed with the screen. The camera - or, now, its compensation - is
     * the only thing a zoom changes.)
     */
    function zoomedFont(base) {
        return normaliseFontSize(base, DEFAULT_CANVAS_FONT_PX).size;
    }

    /*
     * The paint size for a font when the STATE is not in scope.
     *
     * A few helpers - the created-plate text, the annotate kinds - are deep
     * enough that threading `state` would reach several call sites for one
     * number. They read the zoom this render was started with instead, which is
     * the same value, set once per frame.
     */
    function zoomedFontHere(base) {
        return zoomedFont(base);
    }

    /*
     * ========================================================
     * THE ONE WAY CANVAS TEXT IS DRAWN
     * ========================================================
     *
     * TEXT SCALES WITH THE DRAWING, LIKE EVERY OTHER MARK.
     *
     * A `<text>` inside the overlay inherits the camera, so a `font-size` of 16
     * is sixteen DRAWING units and grows and shrinks with the zoom: zoom out and
     * the words get smaller, exactly as the lines, arrowheads and supports
     * around them do. That is the whole rule, and this function is where it is
     * kept - every painter that puts words on the sheet goes through here, so
     * notes, dimensions, tick numbers, equations, symbols and feature labels
     * all follow it without a per-painter case.
     *
     * IT USED TO FIGHT THE CAMERA. The node was drawn at `font-size = size x
     * zoom` with a `scale(1 / zoom)` on top, which pinned every label to a
     * fixed SCREEN size while the geometry magnified. The words then refused to
     * shrink on zoom-out (the "text flies off its box" report) and could not
     * grow with their frame on zoom-in. Both halves of that compensation are
     * gone: the size is stated once, in drawing units, and the camera carries it.
     *
     * The caller still owns the CONTENT, the colour, the alignment and any
     * rotation (a rotation is still applied about the anchor by
     * `setTextTransform`); this only decides the TYPE.
     */
    function textNode(svg, at, content, options = {}) {
        const zoom =
            options.zoom !== undefined && options.zoom !== null
                ? Number(options.zoom) || 1
                : Number(activeZoom) || 1;

        const size = zoomedFont(
            options.size ?? DEFAULT_CANVAS_FONT_PX
        );

        const node = createSvgElement("text", {
            x: at?.x,
            y: at?.y
        });

        if (options.fill !== undefined && options.fill !== null) {
            node.setAttribute("fill", options.fill);
        }

        if (options.className) {
            node.setAttribute("class", options.className);
        }

        /*
         * THE SIZE SCALES WITH THE ZOOM - see `textScale`.
         *
         * A canvas font size is a pixel size at 100% (the unit every role in the
         * typography system is stated in). Painting it at `size * zoom` makes it
         * grow and shrink with the sheet: zoom out and the words get smaller,
         * like every other mark.
         */
        const attributes = {
            "font-size": Math.round(size * textScale(zoom) * 1000) / 1000,
            "font-family": options.fontFamily || undefined,
            "font-weight": options.fontWeight || undefined,
            "font-style": options.fontStyle || undefined,
            "text-anchor": options.anchor || undefined,
            "dominant-baseline": options.baseline || undefined,
            "text-decoration": options.textDecoration || undefined
        };

        Object.entries(attributes).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                node.setAttribute(key, String(value));
            }
        });

        /*
         * THE TRANSFORM IS SET OR CLEARED, NEVER WRITTEN AS "null".
         *
         * The only transform a text node carries now is the caller's own (a
         * rotation); there is no camera compensation. A node built by an earlier
         * frame may still be carrying one, so the helper is asked to set or
         * CLEAR it rather than store the word "null", which the browser refuses
         * as a transform and logs as an error on the sheet.
         */
        setTextTransform(node, at, 1, options.transform || "");

        Object.entries(options.extra || {}).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                node.setAttribute(key, String(value));
            }
        });

        node.textContent = String(content ?? "");

        if (svg) {
            svg.appendChild(node);
        }

        return node;
    }

    /*
     * A MULTI-LINE BLOCK, as `<tspan>` lines off the first.
     *
     * The advance is the line height in DRAWING units, so the leading scales
     * with the type (and the type with the camera). It used to be multiplied
     * by the zoom to survive a compensation that is gone; left in, leading
     * would grow by the zoom on top of the type already scaling with it.
     * `parseMath` sends each line through the shared expression typesetter, so
     * `T_1` renders as a real subscript wherever it appears.
     */
    function appendTextLines(node, lines, at, options = {}) {
        const list = Array.isArray(lines)
            ? lines
            : String(lines ?? "").split("\n");

        if (!list.length || !node) {
            return node;
        }

        const zoom =
            options.zoom !== undefined && options.zoom !== null
                ? Number(options.zoom) || 1
                : Number(activeZoom) || 1;

        const size = zoomedFont(options.size ?? DEFAULT_CANVAS_FONT_PX);
        const spacing = Number(options.lineSpacing) > 0 ? Number(options.lineSpacing) : 1.2;

        /* The line advance scales by the same bare zoom the type does. */
        const advance = Math.round(size * spacing * textScale(zoom) * 1000) / 1000;

        list.forEach((line, index) => {
            if (index === 0) {
                if (options.parseMath === true) {
                    appendMathRuns(node, line, size);
                } else {
                    node.textContent = String(line ?? "");
                }

                return;
            }

            const span = createSvgElement("tspan", {
                x: at?.x,
                dy: advance
            });

            if (options.parseMath === true) {
                appendMathRuns(span, line, size);
            } else {
                span.textContent = String(line ?? "");
            }

            node.appendChild(span);
        });

        return node;
    }

    /*
     * AN EXPRESSION AS RUNS - the one typesetter the canvas has.
     *
     * `T_1`, `q''_{in}` and `\dot{Q}` are mathematics wherever they appear, so
     * a note, a label and a Heat notation all come through here. A script keeps
     * `SCRIPT_SCALE` of its base as a PERCENTAGE, which is a fraction of a
     * camera-scaled size and therefore stays camera-scaled itself - the
     * compensation reaches the small glyphs too.
     */
    function appendMathRuns(node, expression, size) {
        void size;

        const runs = enggMathExpression.parseMathExpression(expression);

        if (!runs.length || !node) {
            return node;
        }

        const scriptSize = `${Math.round(SCRIPT_SCALE * 100)}%`;

        /*
         * A NESTED RUN (inside a fraction or a root) WRITES ITSELF INTO A NODE.
         *
         * `appendMathRuns` normally appends straight onto the `<text>`; a
         * fraction's halves and a root's radicand belong inside their own
         * `<tspan>`, so the same parser is called again on a child node. This is
         * the ONE recursion point - every renderer that uses runs gets fractions
         * and roots, and so does every renderer that later uses THIS helper.
         */
        runs.forEach((run) => {
            if (run.type === "text") {
                node.appendChild(globalThis.document.createTextNode(run.value));
                return;
            }

            if (run.type === "accent") {
                node.appendChild(globalThis.document.createTextNode(run.value + run.accent));
                return;
            }

            if (run.type === "frac") {
                /*
                 * A FRACTION, SET INLINE: `( numerator )/( denominator )`.
                 *
                 * A stacked fraction needs its own block, which a single `<text>`
                 * line cannot give without breaking the baseline of the words
                 * around it. The parenthesised inline form is the standard linear
                 * notation, it keeps the expression on one line beside ordinary
                 * text, and it is what the source states (`(a)/(b)`), so the
                 * picture and the compiled figure agree.
                 */
                appendMathRuns(node, "(");
                appendRunChildren(node, run.numerator, size);
                appendMathRuns(node, ")/(");
                appendRunChildren(node, run.denominator, size);
                appendMathRuns(node, ")");
                return;
            }

            if (run.type === "root") {
                /*
                 * A ROOT: `√( radicand )`, with `[n]` before the sign when an
                 * index is given (`\sqrt[3]{x}` -> `∛(x)`).
                 */
                const sign = run.kind === "cbrt" ? "∛" : "√";

                if (run.index && run.kind !== "cbrt") {
                    appendMathRuns(node, "[");
                    appendRunChildren(node, run.index, size);
                    appendMathRuns(node, "]");
                }

                appendMathRuns(node, `${sign}(`);
                appendRunChildren(node, run.value, size);
                appendMathRuns(node, ")");
                return;
            }

            const script = createSvgElement("tspan", {
                "baseline-shift": run.type === "sub" ? "sub" : "super",
                "font-size": scriptSize,
                dy: run.type === "sub" ? "0.15em" : "-0.35em"
            });

            script.textContent = run.value;
            node.appendChild(script);
        });

        return node;
    }

    /*
     * WRITE A LIST OF PARSED RUNS INTO A NODE, one level down.
     *
     * Used by fractions and roots for their inner content. The runs are already
     * parsed (the parser returned a tree), so their values are written directly -
     * a `sub`/`sup` becomes a shifted `<tspan>`, ordinary text is text, an accent
     * is its combined character. This is the same shape `appendMathRuns` writes,
     * so an inner script looks exactly like an outer one.
     */
    function appendRunChildren(node, runs, size) {
        void size;

        if (!Array.isArray(runs) || !runs.length) {
            return node;
        }

        const scriptSize = `${Math.round(SCRIPT_SCALE * 100)}%`;

        runs.forEach((run) => {
            if (!run) {
                return;
            }

            if (run.type === "text") {
                node.appendChild(globalThis.document.createTextNode(run.value ?? ""));
                return;
            }

            if (run.type === "accent") {
                node.appendChild(
                    globalThis.document.createTextNode((run.value ?? "") + (run.accent ?? ""))
                );
                return;
            }

            if (run.type === "frac" || run.type === "root") {
                /* A nested fraction or root is flattened to its value text. */
                node.appendChild(
                    globalThis.document.createTextNode(plainValueOfRun(run))
                );
                return;
            }

            const script = createSvgElement("tspan", {
                "baseline-shift": run.type === "sub" ? "sub" : "super",
                "font-size": scriptSize,
                dy: run.type === "sub" ? "0.15em" : "-0.35em"
            });

            script.textContent = run.value ?? "";
            node.appendChild(script);
        });

        return node;
    }

    /* A run's value as plain text - the linear form used for nested content. */
    function plainValueOfRun(run) {
        const text = (list) =>
            (Array.isArray(list) ? list : []).map((entry) => entry?.value ?? "").join("");

        if (run.type === "frac") {
            return `(${text(run.numerator)})/(${text(run.denominator)})`;
        }

        if (run.type === "root") {
            const sign = run.kind === "cbrt" ? "∛" : "√";
            const index = Array.isArray(run.index) && run.index.length
                ? `[${text(run.index)}]`
                : "";

            return `${index}${sign}(${text(run.value)})`;
        }

        return String(run.value ?? "");
    }

    function createSvgElement(type, attributes = {}) {
        const element =
            globalThis.document.createElementNS(
                SVG_NAMESPACE,
                type
            );

        Object.entries(attributes).forEach(
            ([key, value]) => {
                /*
                 * AN UNRESOLVED COORDINATE IS OMITTED, NOT WRITTEN.
                 *
                 * `setAttribute(key, undefined)` stores the STRING 'undefined',
                 * which a shape's cy then reads back as - a visible, wrong
                 * coordinate drawn at the sheet's origin. A value that could
                 * not be resolved leaves the attribute absent, which is both
                 * honest (no attribute = no value) and what the test for this
                 * regression asks for.
                 */
                if (value === undefined || value === null) {
                    return;
                }

                element.setAttribute(
                    key,
                    value
                );
            }
        );

        return element;
    }

    function arcPathData(center, radius, startAngle, endAngle) {
        const sweep = endAngle - startAngle;

        if (
            !Number.isFinite(sweep) ||
            Math.abs(sweep) <= 1e-10 ||
            !Number.isFinite(radius) ||
            radius <= 0
        ) {
            return "";
        }

        const start = {
            x: center.x + radius * Math.cos(startAngle),
            y: center.y - radius * Math.sin(startAngle)
        };
        const segmentCount = Math.max(
            1,
            Math.ceil(Math.abs(sweep) / Math.PI)
        );
        const segmentSweep = sweep / segmentCount;
        let path = `M ${start.x} ${start.y}`;

        for (let index = 1; index <= segmentCount; index += 1) {
            const angle = startAngle + segmentSweep * index;
            const end = {
                x: center.x + radius * Math.cos(angle),
                y: center.y - radius * Math.sin(angle)
            };

            path += ` A ${radius} ${radius} 0 0 ${segmentSweep < 0 ? 1 : 0} ${end.x} ${end.y}`;
        }

        return path;
    }

    function ensureSvg(canvas) {
        let svg =
            canvas.querySelector(
                ".drawing-renderer"
            );

        if (!svg) {
            svg =
                globalThis.document.createElementNS(
                    SVG_NAMESPACE,
                    "svg"
                );

            svg.classList.add(
                "drawing-renderer"
            );

            svg.setAttribute(
                "aria-hidden",
                "true"
            );

            canvas.appendChild(svg);
        }

        const bounds =
            canvas.getBoundingClientRect();

        svg.setAttribute(
            "viewBox",
            `0 0 ${bounds.width} ${bounds.height}`
        );

        svg.setAttribute(
            "width",
            bounds.width
        );

        svg.setAttribute(
            "height",
            bounds.height
        );

        return svg;
    }

    /*
     * The dash pattern a line type draws with, or null for a solid
     * one.
     *
     * Factored out of applyStyle so the force and load shafts, which
     * build their lines element by element rather than through
     * applyStyle, can honour the line type the Features panel
     * actually selected. Without this, a load drawn as a dashed or
     * centre line stored the choice and silently ignored it, while
     * every other feature in the drawing honoured it.
     */
    function dashPatternFor(
        lineType
    ) {
        if (lineType === "dotted") return "1 4";
        if (lineType === "dashed") {
            return "8 5";
        }

        if (lineType === "center") {
            return "12 4 2 4";
        }

        if (lineType === "construction") {
            return "4 4";
        }

        return null;
    }

    function styledLine(
        from,
        to,
        style,
        widthOverride
    ) {
        /*
         * The same shared scale every other stroke uses.
         *
         * This took `style.lineWidth` as if the millimetre value were
         * already a pixel width, so a Line drawn through here came out
         * thinner than the same Line drawn through applyStyle. One
         * number, one meaning: a configured weight in millimetres in,
         * a consistent weight on screen out.
         *
         * An explicit `widthOverride` is still honoured, because that
         * is a caller asking for a specific width - snap markers and
         * the like, which are UI furniture rather than drawing.
         */
        const width = Number.isFinite(widthOverride)
            ? widthOverride
            : scaledStrokeWidth(style?.lineWidth);

        const attributes = {
            x1: from.x,
            y1: from.y,
            x2: to.x,
            y2: to.y,
            stroke: style?.stroke || "#000000",
            "stroke-width": width,
            "stroke-linecap": "round"
        };

        const dash =
            dashPatternFor(style?.lineType);

        if (dash) {
            attributes["stroke-dasharray"] = dash;
        }

        return createSvgElement(
            "line",
            attributes
        );
    }

    /*
     * THE SHARED STROKE-WIDTH SCALE.
     *
     * A configured line width is a real-world weight in millimetres.
     * The drawing is rendered in pixels, so every stroke has to be
     * scaled from that weight into the same on-screen thickness an
     * ordinary line of the same weight gets. This is that scale, and
     * it is the ONLY place the conversion happens.
     *
     * It matters that there is one place. The force arrow used to
     * apply its own width, taken straight from the style, while every
     * other feature went through here. So a Point Force at the sheet's
     * default 0.5 drew at 0.5 pixels while a Line at the identical
     * 0.5 drew at 1.2 - the force looked THINNER than ordinary
     * geometry, which is precisely what a force must never do, and
     * the two could not be compared because neither was wrong.
     *
     * The floor keeps a hairline visible at extreme zoom-out, and is
     * the same for every feature so it cannot reintroduce a
     * difference between them.
     *
     * ========================================================
     * A PEN IS A DRAWING LENGTH, SO IT USES THE DRAWING'S UNIT
     * ========================================================
     *
     * It used to be a flat 2.4 PIXELS per unit of `lineWidth`. That is a
     * pixel figure, not a paper one, so a 1-unit pen was 2.4 px on the canvas
     * while the source stated 1 mm - 2.845 pt - for the same line: the sheet
     * and its own generated code drew different weights. It now converts
     * through the SAME scale as every coordinate (`BASE_PIXELS_PER_UNIT`), so
     * `lineWidth` means one thing everywhere - millimetres of paper - and a
     * stroke keeps its proportion to the geometry at every zoom.
     *
     * `STROKE_SCALE` is kept as the export factor the generator uses, so a
     * stroke round-trips: the writer emits `lineWidth x STROKE_SCALE` points and
     * this paints exactly that.
     */
    /*
     * A PEN'S WEIGHT IS THE CANVAS'S OWN.
     *
     * `lineWidth` is a length of ink the overlay paints directly - one unit is
     * one drawing unit, which the camera then paints at the zoom, exactly as it
     * paints the geometry around it. The value here must therefore be the same
     * number the source writer states in `line width=`, so the sheet and its
     * compiled picture cannot weigh differently. It used to multiply by
     * `BASE_PIXELS_PER_UNIT` (2.4), which the source never applies - the source
     * came out 2.4 times thinner than the sheet.
     */
    /*
     * THE SAME CHAIN AS THE SOURCE, FROM THE ONE LEAF MODULE.
     *
     * `lineWidth` is a drawing millimetre; a millimetre is 2.845 paper points;
     * a point is 1.328 page pixels. The writer multiplies by the first two, and
     * this multiplies by all three, so a 0.5 mm pen is 1.886 px of ink here and
     * `line width=1.4225pt` there - one pen, stated in the unit each side reads.
     *
     * A STROKE_WIDTH IS A CSS PIXEL and the camera paints it `zoom` times, so
     * the width below is a DRAWING length in CSS px; `1.886` px of ink on a
     * drawing whose geometry is 3.78 px per unit is 0.5 mm of line, which is
     * what the model said it was.
     */
    const STROKE_SCALE = canvasStroke.SCREEN_PIXELS_PER_LINE_WIDTH;
    const STROKE_MIN = canvasStroke.MIN_SCREEN_STROKE_PX;

    /*
     * ========================================================
     * THE PEN FOR INK THAT IS PART OF THE DRAWING, NOT OF THE STYLE
     * ========================================================
     *
     * A few marks are drawn as PART OF a feature rather than as the feature
     * itself: a load's loaded span, its profile envelope, a support's wall and
     * hatching, a beam's outline. Their colour is the feature's, and their
     * weight is the feature's too - a load drawn with a thicker pen must write
     * its baseline with that same pen and compile to it.
     *
     * They used to be drawn at literal overlay-pixel widths while the source
     * writer stated the object's own width, so the canvas and the compiled
     * picture disagreed by whatever the two numbers happened to be. The drawing
     * treats such ink as ONE NOMINAL LENGTH - in drawing units, the same units
     * the source writer states - and this is the one place it becomes overlay
     * pixels at the current zoom.
     */
    const STRUCTURAL_LINE_WIDTH = 0.5;

    /*
     * ========================================================
     * ONE CONVERSION FROM THE DRAWING TO THE SHEET
     * ========================================================
     *
     * Every painter draws into the overlay in SCREEN pixels: its geometry has
     * already been projected by `engineeringToScreen`, so a point ten drawing
     * units away from another is ten times the camera scale away on the sheet.
     * A size that is a property of the OBJECT - a radius, a symbol's reach, an
     * arrow's head, a dash length, a pen - is therefore wrong if it is written
     * in the same units, because it would stay the same size while the geometry
     * around it grew.
     *
     * THE OBJECT'S OWN SIZE MUST BE MULTIPLIED BY THE SAME SCALE THE GEOMETRY
     * WENT THROUGH. That is what `worldLength` is: the ONE place a length that
     * belongs to the drawing becomes the pixels the overlay needs. It is the
     * same number for every painter, at every zoom, so a support, an arrowhead
     * and a circle drawn to the same millimetres are the same size on the sheet.
     *
     * THE MISTAKE THIS REPLACES was to write such a size as a bare number and
     * then correct it, in some painters and not others, by a private `* zoom`
     * (or by dividing a stroke back through the zoom, which is the opposite
     * direction). Six renderers each carried their own version of that
     * correction, so a symbol could be right in one tool and half-size in the
     * next - and the ones that had no correction at all were right at 100% and
     * wrong everywhere else, which is exactly the inconsistency this replaces.
     */ 

    /*
     * A STROKE WIDTH IS THE DRAWING'S, NOT THE VIEWPORT'S.
     *
     * Read by the styled line, by applyStyle, and by the force arrow,
     * so a force shaft and a Line of the same weight are the same
     * width - which is what "the force is as thick as the line" has to
     * mean if it is to be true on screen and not only in the settings.
     *
     * THE STATEMENT IS THE PAINTED WIDTH. A stroke is read in this
     * overlay's own pixels, and the sheet paints those pixels at the
     * camera's scale, so a width stated here reaches the screen that
     * many drawing pixels across at every magnification. A Line does not
     * become four times heavier because the student zoomed in, and it
     * does not thin to a hairline when they zoom out: the pens are part
     * of the drawing, so they scale with it - the same rule a symbol's
     * reach and a dash gap follow (`worldLength`).
     */
    /*
     * A STROKE KEEPS ITS DRAWN WEIGHT AT EVERY MAGNIFICATION.
     *
     * `STROKE_SCALE` converts the model's line weight into the drawing's own
     * pixels - 0.5 becomes 1.2 of them - and that number is the weight the
     * source states and the compiled picture draws. The emitted width is the
     * width the line is PAINTED at, so a line is as thick as its own weight at
     * 25%, at 100% and at 400%: zooming changes how far apart the drawing's
     * points are, never how heavy its pens are.
     *
     * THE ZOOM IS DELIBERATELY NOT DIVIDED OUT ANY MORE.
     *
     * `stroke-width` is read in the overlay's own pixels, and the camera then
     * paints those pixels `zoom` times over - so a stroke emitted here is
     * already scaled by the view. Dividing by the zoom cancelled that, which
     * held the stroke's SCREEN width constant by making its width in the
     * DRAWING shrink as the student zoomed: four times thinner at 400%, so a
     * beam's rules thinned away against the geometry they outlined. The pens are
     * part of the drawing, so they scale with it - the same reason a symbol's
     * reach and a dash gap do (see `worldLength`).
     *
     * THE FLOOR IS A WORLD FLOOR. `STROKE_MIN` is the smallest width the
     * DRAWING uses, so a hairline stays visible at a moderate zoom without the
     * floor itself becoming a frame around a zoomed-out drawing.
     *
     * ========================================================
     * THE ZOOM IS DIVIDED OUT, BECAUSE THE GEOMETRY ALREADY HAS IT
     * ========================================================
     *
     * `stroke-width` is an SVG attribute of an element that has ALREADY been
     * projected by `engineeringToScreen`, so the camera paints it `zoom` times
     * over - exactly as it paints the coordinates. Emitting the un-divided
     * weight therefore multiplied a pen by the zoom a SECOND time: a line was
     * correct at 100% and four times heavier at 400%, which is the "sizing in
     * the source is different from the sizing in the drawing space" report.
     *
     * Dividing by the zoom here puts the pen back into the OVERLAY's own pixel
     * ========================================================
     * THE PEN IS A DRAWING LENGTH, CARRIED BY THE CAMERA ONCE
     * ========================================================
     *
     * `stroke-width` is an attribute of an element the camera has ALREADY
     * projected, so the browser paints it `zoom` times over - exactly as it
     * paints the coordinates. The weight emitted here must therefore be the
     * pen's size IN THE DRAWING, not its size on the screen:
     *
     *     drawn weight (drawing px) = lineWidth x STROKE_SCALE
     *     painted weight (screen px) = that x zoom
     *
     * The pen keeps its proportion to the geometry at every magnification,
     * which is what "consistent with the source" means for a stroke: the shape
     * grows and the ink grows with it, as it would on paper.
     *
     * IT WAS DIVIDED BY THE ZOOM HERE, twice over in the history of this
     * function, and both times it inverted the pen: a line got thinner as the
     * student zoomed IN. There is no division - `worldLength` and the strokes
     * both state drawing lengths, and the camera applies the zoom once.
     */
    function scaledStrokeWidth(lineWidth) {
        const width = Number.isFinite(lineWidth)
            ? lineWidth
            : 0.5;

        return Math.max(STROKE_MIN, width * STROKE_SCALE);
    }

    /*
     * The pen for a feature's own structural ink - a load's baseline and
     * envelope, a support's wall and hatching - set in DRAWING units at the
     * object's `STRUCTURAL_LINE_WIDTH` (or its own line weight when that is
     * heavier), carried through the camera exactly like any other object size.
     *
     * `scaledStrokeWidth` is reused rather than reimplemented, so this ink is
     * converted by the same rule as every styled line on the sheet: the same
     * number becomes the same weight, and the source writer can state that
     * same number in points.
     */
    function structuralStrokeWidth(lineWidth = STRUCTURAL_LINE_WIDTH) {
        const nominal =
            Number.isFinite(Number(lineWidth)) && Number(lineWidth) > 0
                ? Number(lineWidth)
                : STRUCTURAL_LINE_WIDTH;

        return scaledStrokeWidth(nominal);
    }

    /*
     * A length that belongs to the drawing, in the pixels the overlay
     * needs for it at the zoom being drawn.
     *
     * `activeZoom` is set once per pass from the camera that pass was given, so
     * this cannot describe a zoom other than the one on screen - and because
     * every painter asks HERE, no painter can apply the conversion twice or
     * forget it.
     *
     * WHAT IT IS FOR, EXACTLY: a WORLD length - a symbol's reach, a radius, a
     * dash - becoming overlay pixels. NOT for a stroke, which
     * `scaledStrokeWidth` already states in the drawing's own pixels.
     */
    /*
     * THE CAMERA'S SCALE, IN OVERLAY PIXELS PER DRAWING UNIT.
     *
     * One drawing unit is ONE OF THESE at the current zoom, which is what
     * `engineeringToScreen` multiplies by - so a world size converts with THIS
     * number, not with the bare zoom. Using the zoom alone made every converted
     * length 2.4 times out at 100% and, worse, made a symbol's size disagree with
     * the scale its own geometry had been projected through.
     *
     * `activeZoom` is the camera the pass was drawn with, so this cannot describe
     * a view other than the one on screen.
     */
    function cameraScale() {
        const zoom = Number(activeZoom) > 0 ? Number(activeZoom) : 1;

        return BASE_PIXELS_PER_UNIT * zoom;
    }

    /*
     * ========================================================
     * HOW MUCH A FONT SIZE GROWS WITH THE ZOOM
     * ========================================================
     *
     * A canvas font size is a PIXEL size at 100% - that is the unit every role in
     * the typography system is stated in (primary 16, secondary 14, auxiliary
     * 12). So a text node's size is scaled by the BARE zoom, not by
     * `cameraScale`: multiplying by `BASE_PIXELS_PER_UNIT` as well would state a
     * 16 px label as 58 px, because one "canvas pixel" of type is not one
     * drawing unit of geometry.
     *
     * This is the ONE number text scales by. There is no matching `1 / zoom`
     * anywhere: the type grows and shrinks with the sheet, exactly as the
     * geometry does. (The old compensation divided it back out, pinning every
     * label to a fixed screen size - the "text flies off its box" report.)
     */
    function textScale(zoom = activeZoom) {
        return Number(zoom) > 0 ? Number(zoom) : 1;
    }

    /*
     * A LENGTH THAT BELONGS TO THE DRAWING, IN THE OVERLAY PIXELS IT IS PAINTED AT.
     *
     * This is the SAME conversion `engineeringToScreen` applies to a coordinate:
     * one drawing unit is `BASE_PIXELS_PER_UNIT * zoom` overlay pixels. Stated as
     * `cameraScale()` so there is ONE pixels-per-unit number in the pass - a
     * symbol's reach, a beam's depth, a joint radius and a dash gap all convert
     * through the scale their own geometry was projected through.
     *
     * IT READ A BARE `zoom` BEFORE, and that was the beam-thickness fault: the
     * geometry was projected at `BASE * zoom` pixels per unit while its depth was
     * added at only `zoom`, so a 20-unit beam drew 20 px tall on a sheet where its
     * own outline spans 76 px - every symbol was `BASE_PIXELS_PER_UNIT` times too
     * small against the drawing, and the generated source disagreed with the
     * sheet about how thick the member is.
     */
    function worldLength(units) {
        const length = Number(units);

        if (!Number.isFinite(length)) {
            return 0;
        }

        return length * cameraScale();
    }

    /*
     * A LENGTH THAT IS PART OF A PATH rather than of the camera: the dash
     * pattern a styled line is painted with.
     *
     * A dash is a mark in the drawing - the same number of millimetres between
     * strokes on a beam however far the student has zoomed - so it goes through
     * the same conversion as every other world length. It used to be emitted as
     * a bare `"8 5"`, which is eight OVERLAY pixels: on a drawing zoomed to 25%
     * the dashes closed up into a solid line, and at 400% a dashed line became
     * a handful of long strokes, while the compiled picture kept the authored
     * gap because TikZ states it in the drawing's own unit.
     */
    function dashArrayFor(pattern) {
        if (!pattern) {
            return null;
        }

        const lengths = String(pattern)
            .trim()
            .split(/[\s,]+/)
            .filter(Boolean)
            .map((value) => Number(value))
            .filter((value) => Number.isFinite(value) && value >= 0);

        if (!lengths.length) {
            return null;
        }

        return lengths.map((value) => round3(worldLength(value))).join(" ");
    }

    function round3(value) {
        return Math.round(Number(value) * 1000) / 1000;
    }

    function applyStyle(
        element,
        style = {}
    ) {
        const lineWidth =
            Number.isFinite(
                style.lineWidth
            )
                ? style.lineWidth
                : 0.5;

        /*
         * THE AUTHORED COLOUR IS RESOLVED FOR THE ACTIVE THEME, not rewritten.
         *
         * `style.stroke` is the student's own colour and stays exactly as it is
         * in the document; `paintColour` maps it to what that colour means on the
         * sheet being painted. The fallback is the theme's DEFAULT LINE COLOUR
         * rather than a literal `#000000`, so a feature with no stroke of its own
         * follows the theme the way every other default does - the literal here
         * was a second source of truth for "default ink", and it was the light
         * theme's.
         */
        element.setAttribute(
            "stroke",
            paintColour(
                style.stroke ||
                    enggTheme.defaultLineColour()
            )
        );

        element.setAttribute(
            "fill",
            paintColour(
                style.fill ||
                    "none"
            )
        );

        if (style.fillMode === "solid" && style.fillOpacityEnabled === true) {
            element.setAttribute("fill-opacity", "0.35");
        }

        element.setAttribute(
            "stroke-width",
            scaledStrokeWidth(lineWidth)
        );

        if (Number.isFinite(style.fillOpacity)) {
            element.setAttribute("fill-opacity", Math.max(0, Math.min(1, style.fillOpacity)));
        }

        if (
            style.opacity != null
        ) {
            element.setAttribute(
                "opacity",
                style.opacity
            );
        }

        /*
         * A DASH PATTERN IS THE DRAWING'S TOO, so it is converted by the same
         * one function as every other world length. Written as bare numbers it
         * was a handful of OVERLAY pixels: eight at 100%, eight at 400%, and at
         * 25% so short that a dashed line read as solid.
         */
        const dash = dashArrayFor(dashPatternFor(style.lineType));

        if (dash) {
            element.setAttribute("stroke-dasharray", dash);
        }

        if (style.lineType === "dotted") {
            element.setAttribute("stroke-linecap", "round");
        }

        if (
            style.lineType ===
            "construction"
        ) {

            element.setAttribute(
                "opacity",
                "0.65"
            );
        }
    }

    /*
     * The zoom and theme of the draw in progress are set by renderDrawing
     * (renderer.js). An imported binding is read-only, so it writes them here.
     */
    function setActiveZoom(zoom) {
        activeZoom = zoom;
    }

    function setActiveTheme(theme) {
        activeTheme = theme;
    }

    /*
     * ========================================================
     * THE SIZE AND TRANSFORM FOR A PIECE OF CANVAS TEXT
     * ========================================================
     *
     * A painter that builds its own `<text>` node (rather than going through
     * `textNode`) states the size and the transform itself. It must do it the
     * SAME way: the size is a DRAWING length converted through the camera the
     * way every coordinate beside it was, and the transform is only the caller's
     * rotation about the node's own point.
     *
     * There is NO `x zoom` and NO `scale(1 / zoom)`. Those two used to cancel
     * each other and pin every label to a fixed SCREEN size - so the words did
     * not shrink when the student zoomed out, and slid out of the frame drawn
     * around them. The camera now carries the type exactly as it carries the
     * geometry: zoom out and text gets smaller, like every other mark.
     *
     * `sizePx` is a CANVAS font size - a pixel size at 100% (the unit the
     * typography roles use). It is scaled by the BARE zoom (`textScale`), so the
     * type grows and shrinks with the sheet exactly as the geometry does.
     *
     * `applyCanvasText(node, at, sizePx, rotation)` writes both attributes and
     * returns the node, so a call site reads as one statement.
     */
    function applyCanvasText(node, at, sizePx, rotation = "") {
        if (!node) {
            return node;
        }

        const size = Math.round(Number(sizePx) * textScale() * 1000) / 1000;

        node.setAttribute("font-size", String(size));

        setTextTransform(node, at, 1, rotation);

        return node;
    }

/*
 * ONLY NAMES THIS MODULE DECLARES. A name in an `export { }` clause that the
 * module does not declare is a MODULE LOAD ERROR in ES modules, so the whole
 * renderer would fail to load. `textScale` IS declared (it is the zoom a font
 * size scales by - see `textScale`); the old `TEXT_SCALE_MIN`, `TEXT_SCALE_MAX`,
 * `FONT_PX_MIN` and `FONT_PX_MAX` are gone and must not be listed.
 *
 * THE LIST IS KEPT FLAT - one name per line, no comments between the names -
 * because the module-export check reads it as text.
 */
export {
    SVG_NAMESPACE,
    LABEL_OFFSET_PX,
    activeZoom,
    activeTheme,
    paintColour,
    zoomedFont,
    zoomedFontHere,
    applyCanvasText,
    textScale,
    textNode,
    appendTextLines,
    appendMathRuns,
    createSvgElement,
    arcPathData,
    ensureSvg,
    dashPatternFor,
    styledLine,
    STROKE_SCALE,
    STROKE_MIN,
    STRUCTURAL_LINE_WIDTH,
    structuralStrokeWidth,
    scaledStrokeWidth,
    worldLength,
    cameraScale,
    dashArrayFor,
    applyStyle,
    setActiveZoom,
    setActiveTheme
};
