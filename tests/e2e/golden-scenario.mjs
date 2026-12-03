/*
 * GOLDEN-MASTER SCENARIO
 *
 * Drives the real application through every tool on the toolbar and records
 * what it produced: the document model, the rendered SVG, the Features panel
 * for every object created, and any page errors. Randomness and the clock are
 * pinned before the page loads, so two runs of the same build produce
 * byte-identical output.
 *
 * Used as a refactoring oracle: record against the old build, record against
 * the new build, and the two must match. A difference is a behaviour change,
 * intended or not.
 *
 *   node tests/e2e/golden-scenario.mjs <baseUrl> <out.json>
 */
import fs from "fs";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const baseUrl = process.argv[2] || "http://localhost:8123/";
const outFile = process.argv[3] || "golden.json";
const only = process.argv[4] ? new RegExp(process.argv[4]) : null;
/*
 * THE PERSISTENCE CONTRACT: every creation tool stays armed after committing
 * one object - Escape, its own button, or a click on empty canvas ends it,
 * not the commit. The trailing-enter guard below relies on that.
 */

/* Every tool, by category, with the submenu item to pick (if any). */
const TOOLS = [
    ["GEOMETRY", "point"], ["GEOMETRY", "line", null, null, ["d:0.3,0.55,0.6,0.55"]], ["GEOMETRY", "triangle"],
    ["GEOMETRY", "rectangle", null, null, ["d:0.3,0.55,0.6,0.35"]], ["GEOMETRY", "circle", null, null, ["d:0.3,0.55,0.6,0.55"]],
    ["GEOMETRY", "arc", "3-Point Arc"], ["GEOMETRY", "arc", "Centrepoint Arc"],
    ["GEOMETRY", "polygon", "By Sides"], ["GEOMETRY", "polygon", "By Centre"],
    ["GEOMETRY", "coordinate-system", "2D Coordinate System"],
    ["ANNOTATE", "dimension", null, "line", ["c:0.25,0.6", "c:0.7,0.6", "c:0.475,0.45"]],
    ["ANNOTATE", "angle", null, "angle", ["edge:0", "edge:1", "c:0.35,0.45"]],
    ["ANNOTATE", "note", null, null, ["c:0.3,0.55"]],
    ["ANNOTATE", "label", null, "line", ["c:0.475,0.6"]],
    ["ANNOTATE", "callout", null, "line", ["c:0.475,0.6", "c:0.6,0.35"]],
    ["ANNOTATE", "symbol"], ["ANNOTATE", "table"],
    ["STATICS", "body", "particle"], ["STATICS", "body", "rigid-body", null, ["d:0.3,0.55,0.6,0.35"]],
    ["STATICS", "body", "beam", null, ["d:0.25,0.6,0.7,0.6"]], ["STATICS", "body", "truss"],
    ["STATICS", "body", "cable", null, ["d:0.25,0.6,0.7,0.6"]], ["STATICS", "body", "shaft", null, ["d:0.25,0.6,0.7,0.6"]],
    ["STATICS", "point-force", null, "beam"],
    /* body -> start -> end -> magnitude (typed into the panel) -> direction */
    ["STATICS", "load", "distributed-load", "beam", ["c:0.45,0.6", "c:0.3,0.6", "c:0.6,0.6", "type:25", "Enter", "c:0.45,0.4"]],
    /* body -> one magnitude-defining point per click, off the beam -> Enter */
    ["STATICS", "load", "varying-distributed-load", "beam", ["c:0.3,0.6", "c:0.3,0.45", "c:0.5,0.4", "c:0.65,0.5", "Enter"]],
    ["STATICS", "moment", null, "beam"],
    ["STATICS", "support", "pin-support", "beam", ["c:0.4,0.6", "c:0.25,0.6"]],
    ["STATICS", "support", "roller-support", "beam", ["c:0.4,0.6", "c:0.25,0.6"]],
    ["STATICS", "support", "fixed-support", "beam", ["c:0.4,0.6", "c:0.25,0.6"]],
    ["STATICS", "support", "smooth-support", "beam", ["c:0.4,0.6", "c:0.25,0.6"]],
    ["STATICS", "connection", "pin-connection", "beam", ["c:0.4,0.6", "c:0.25,0.6"]],
    ["STATICS", "connection", "fixed-connection", "beam", ["c:0.4,0.6", "c:0.25,0.6"]],
    ["STATICS", "connection", "slider-connection", "beam", ["c:0.4,0.6", "c:0.25,0.6"]],
    ["STATICS", "resultant", null, "forces"],
    ["STATICS", "force-components", null, "forces"],
    ["STATICS", "shear-force-diagram", "sketch", "beam", ["c:0.4,0.6", "c:0.5,0.3", "Enter"]],
    ["STATICS", "shear-force-diagram", "Sketch", "beam", ["c:0.6,0.35"]],
    ["STATICS", "shear-force-diagram", "plot", "beam", ["c:0.4,0.6", "c:0.5,0.3", "Enter"]],
    ["STATICS", "bending-moment-diagram", "sketch", "beam", ["c:0.4,0.6", "c:0.5,0.3", "Enter"]],
    ["STATICS", "axial-force-diagram", "plot", "beam", ["c:0.4,0.6", "c:0.5,0.3", "Enter"]],
    ["STATICS", "coordinate-system", "2D Coordinate System"], ["STATICS", "reference-point"],
    ["STATICS", "reference-line", null, null, ["d:0.3,0.55,0.6,0.55"]], ["STATICS", "reference-arc"],
    /*
     * DYNAMICS. Each entry is family button -> child item -> the gesture the
     * child's placement takes: a point click, a two-point drag, or a box drag.
     * The families are the toolbar's submenus; the child ids are the real
     * Dynamics tool ids, the same ones the unit suites exercise.
     */
    ["DYNAMICS", "dynamics-bodies", "dynamics-particle"],
    ["DYNAMICS", "dynamics-bodies", "dynamics-rigid-body", null, ["d:0.3,0.55,0.6,0.35"]],
    ["DYNAMICS", "dynamics-kinematics", "dynamics-polar-vector", null, ["d:0.3,0.55,0.6,0.55"]],
    ["DYNAMICS", "dynamics-kinematics", "dynamics-angular-vector", null, ["d:0.3,0.55,0.55,0.3"]],
    ["DYNAMICS", "dynamics-mechanical", "dynamics-spring", null, ["d:0.3,0.55,0.6,0.55"]],
    ["DYNAMICS", "dynamics-mechanical", "dynamics-damper", null, ["d:0.3,0.55,0.6,0.55"]],
    ["DYNAMICS", "dynamics-mechanical", "dynamics-spring-damper", null, ["d:0.3,0.55,0.6,0.55"]],
    ["DYNAMICS", "dynamics-mechanical", "dynamics-pulley", null, ["d:0.3,0.55,0.55,0.3"]],
    ["DYNAMICS", "dynamics-coordinate-system", null, null, ["d:0.3,0.6,0.6,0.3"]],
    ["DYNAMICS", "dynamics-reference-point"],
    ["DYNAMICS", "dynamics-reference-line", null, null, ["d:0.3,0.55,0.6,0.55"]],
    ["DYNAMICS", "dynamics-reference-arc", null, null, ["d:0.3,0.55,0.6,0.55"]],
    /*
     * FLUIDS. Pipe / Duct is a child of the Flow Paths INLINE GROUP, which the
     * Fluids sidebar opens in place exactly as Dynamics opens its families. The
     * family id is passed as `sub`'s parent, so the harness opens the group
     * before it looks for the tool - without it the button exists in the DOM but
     * sits inside a `hidden` subsection, and Playwright refused to click it.
     */
    ["FLUIDS", "fluids-flow-paths", "pipe-duct", null, ["d:0.35,0.5,0.6,0.5", "Enter"]],
    ["THERMODYNAMICS", "control-volume"],
    ["HEAT TRANSFER", "wall-slab", null, null, ["d:0.3,0.55,0.6,0.55"]], ["SOLID MECHANICS", "stress-element", null, null, ["d:0.3,0.55,0.6,0.55"]],
    ["CONTROLS", "block"],
    /* The Math / Analysis tools are its current ids - a graph tool with a
       sketch/expression mode pair, not the retired "function" entry. */
    ["MATH / ANALYSIS", "math-point"], ["MATH / ANALYSIS", "math-plot", "Sketch"],
];

/* Deterministic randomness and time, installed before any app script runs. */
const DETERMINISM = () => {
    let seed = 1;
    Math.random = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
    let uuid = 0;
    const hex = n => n.toString(16).padStart(12, "0");
    if (globalThis.crypto) {
        Object.defineProperty(globalThis.crypto, "randomUUID", {
            value: () => { const n = hex(++uuid); return `${n.slice(4)}-${n.slice(0, 4)}-4000-8000-${n}`; },
            configurable: true
        });
    }
    const fixed = 1767225600000;
    let tick = 0;
    Date.now = () => fixed + tick++;
    try { localStorage.clear(); } catch {}
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
    const browser = await chromium.launch({ channel: "chrome" });
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
    await context.addInitScript(DETERMINISM);
    const page = await context.newPage();
    /*
     * Above the longest explicit pause below (3000 ms): a default shorter than
     * a deliberate wait makes any step that follows one flaky, and a failed
     * action is then swallowed by the .catch(() => {}) calls around it.
     */
    page.setDefaultTimeout(10000);
    const debug = process.env.GOLDEN_DEBUG
        ? (...a) => fs.appendFileSync(process.env.GOLDEN_DEBUG, a.join(" ") + "\n")
        : () => {};
    debug("browser up");
    let errors = [];
    page.on("pageerror", e => errors.push(String(e.message).replace(/\s+/g, " ").slice(0, 200)));
    page.on("dialog", d => d.accept());

    debug("goto"); await page.goto(baseUrl, { waitUntil: "domcontentloaded" }); debug("loaded");
    await page.waitForSelector(".drawing-canvas", { state: "attached" });
    /*
     * NO WORKSPACE TAB TO CLICK. One workspace since the Written Solution tab
     * was removed, so there is no tab strip and the drawing section is the
     * page; the click used to wait on text that now exists only in a comment.
     */
    await sleep(300);

    debug("workspace ready");
    const box = await page.evaluate(() => {
        const r = document.querySelector(".drawing-canvas").getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const P = (fx, fy) => ({ x: Math.round(box.x + box.w * fx), y: Math.round(box.y + box.h * fy) });
    const SPOTS = [P(0.3, 0.55), P(0.6, 0.55), P(0.6, 0.35), P(0.35, 0.33)];
    const BEAM = [P(0.25, 0.6), P(0.7, 0.6)];

    const click = async (pt, settle = 120) => {
        await page.mouse.move(pt.x - 3, pt.y - 2);
        await sleep(40);
        await page.mouse.move(pt.x, pt.y);
        await sleep(40);
        await page.mouse.click(pt.x, pt.y);
        await sleep(settle);
    };
    /* Press-drag-release: how Line, Beam and the other path tools create. */
    const drag = async (a, b) => {
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 10 });
        await sleep(80);
        await page.mouse.up();
        await sleep(200);
    };
    /* Accept a creation popup (length/radius) or any modal by pressing Enter. */
    const VALUES = { width: "60", height: "40", length: "80", radius: "30", angle: "30", magnitude: "100", sides: "5" };
    const acceptPopups = async (toolId) => {
        for (let round = 0; round < 6; round++) {
            const popup = await page.evaluate(() => {
                const shown = el => el && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0;
                /* The Annotate pickers: answer them deterministically. */
                const symbol = [...document.querySelectorAll(".datum-symbol-picker")].find(shown);
                if (symbol) {
                    const psi = symbol.querySelector('[data-symbol-id="greek-upper-psi"]');
                    if (!psi) throw new Error("Symbol picker is missing uppercase Psi");
                    psi.click(); return { kind: "picked" };
                }
                const table = [...document.querySelectorAll(".datum-table-picker")].find(shown);
                if (table) {
                    const cell = table.querySelector('[data-row="1"][data-col="1"]') || table.querySelector("[data-row]");
                    cell?.click();
                    return { kind: "picked" };
                }
                const editor = [...document.querySelectorAll(".drawing-canvas-text-editor, .drawing-inline-entry, .drawing-note-entry")].find(shown);
                if (editor) {
                    const input = editor.querySelector("textarea, input");
                    return {kind:"text", empty:!input?.value, dimension: !!editor.querySelector(".drawing-dimension-text-field")};
                }
                const sizing = [...document.querySelectorAll(".drawing-creation-dimension")].find(shown);
                if (sizing) {
                    const input = sizing.querySelector("[data-creation-input], input[type=text]");
                    return { kind: "sizing", label: (input?.getAttribute("aria-label") || "").toLowerCase(), empty: !input?.value };
                }
                if ([...document.querySelectorAll(".sketch-ws-overlay")].some(shown)) return { kind: "sketch" };
                const dialog = [...document.querySelectorAll("dialog[open], .engg-dialog-backdrop, [role=dialog]")].find(shown);
                return dialog ? { kind: "dialog" } : null;
            });
            if (!popup) return;
            debug("popup", JSON.stringify(popup));
            if (popup.kind === "picked") { await sleep(150); continue; }
            if (popup.kind === "sketch") {
                await page.locator(".sketch-ws-overlay [data-sketch-draw-toggle]").click();
                await page.locator(".sketch-ws-overlay [data-sketch-tool-line]").click();
                const canvas = page.locator(".sketch-ws-overlay [data-sketch-svg]");
                await canvas.click({ position: { x: 150, y: 150 } });
                await canvas.click({ position: { x: 250, y: 200 } });
                await page.locator(".sketch-ws-overlay [data-sketch-place]").click();
                await page.locator(".sketch-ws-overlay").waitFor({ state: "detached" });
                await click(P(0.5, 0.4));
                continue;
            }
            /*
             * A dimension's in-page field is answered with the scenario's
             * magnitude; the field opens pre-filled with the measurement, so
             * the typed value replaces it on commit.
             */
            if (popup.kind === "text" && popup.dimension) {
                await page.locator(".drawing-dimension-text-field").fill(VALUES.magnitude);
            } else if (popup.kind === "text" && popup.empty) await page.keyboard.type("Example note");
            if (popup.kind === "sizing" && (popup.empty || /magnitude|content/.test(popup.label))) {
                const key = Object.keys(VALUES).find(k => popup.label.includes(k));
                await page.locator(".drawing-creation-dimension [data-creation-input], .drawing-creation-dimension input[type=text]").first().fill(VALUES[key] || "50");
            }
            /*
             * COMMIT KEYS. A callout is committed by plain Enter - a balloon
             * holds one short token, and Enter is the key a student reaches
             * for. A note is prose, so Enter keeps meaning "new line" and
             * Ctrl+Enter (Cmd on a Mac) is the commit: the same rule the
             * note editor itself documents. Sending plain Enter to a note
             * would only write a line break and leave the editor open, so the
             * object would be created with no text at all.
             */
            if (toolId === "note") {
                await page.keyboard.press("Control+Enter");
            } else {
                await page.keyboard.press("Enter");
            }
            await sleep(150);
        }
    };
    const chooseTool = async (category, toolId, sub) => {
        debug("tool", category, toolId, sub || "");
        await page.click(`.drawing-category[data-category="${category}"]`);
        await sleep(80);
        /*
         * Statics groups (Bodies, Loads, Supports…) toggle an inline section of
         * ordinary tool buttons; open it only if it is closed, then pick the child.
         */
        const section = page.locator(`#statics-${toolId}-tools`);
        if (sub && await section.count() && await section.locator(`[data-tool-id="${sub}"]`).count()) {
            if (await section.evaluate(el => el.hidden)) {
                await page.click(`.drawing-tool[data-tool-id="${toolId}"]`);
                await sleep(120);
            }
            await section.locator(`.drawing-tool[data-tool-id="${sub}"]`).first().click();
            await sleep(150);
            return;
        }
        /*
         * A tool WITHOUT a sub can still live inside a collapsed statics
         * section (e.g. point-force inside Loads): expand its parent section
         * before clicking, otherwise the button exists but is never visible.
         */
        for (const group of ["body", "load", "support", "connection"]) {
            const parent = page.locator(`#statics-${group}-tools`);
            if (await parent.locator(`.drawing-tool[data-tool-id="${toolId}"]`).count()
                && await parent.evaluate(el => el.hidden)) {
                await page.click(`.drawing-tool[data-tool-id="${group}"]`);
                await sleep(120);
            }
        }
        await page.click(`.drawing-tool[data-tool-id="${toolId}"]`);
        await sleep(120);
        if (sub) {
            /*
             * WAIT for the submenu rather than look once: it can open after a
             * fixed pause, and a missed item silently left the tool in its
             * default mode, so the step's result depended on timing.
             */
            const byId = `.drawing-coordinate-submenu-item[data-submenu-id="${sub}"]`;
            const byText = page.locator(".drawing-coordinate-submenu-item", { hasText: sub });
            const appeared = () => page.locator(byId).first().or(byText.first()).first()
                .waitFor({ state: "visible", timeout: 1500 }).then(() => true, () => false);
            if (!(await appeared())) {
                /* Retry once: a submenu left toggled by an earlier step can swallow the first click. */
                debug("submenu retry", sub);
                await page.keyboard.press("Escape"); await sleep(80);
                await page.click(`.drawing-tool[data-tool-id="${toolId}"]`); await sleep(120);
                await appeared();
            }
            let item = page.locator(byId).first();
            if (!(await item.count())) {
                item = page.locator(".drawing-coordinate-submenu-item", { hasText: sub }).first();
            }
            if (await item.count()) { await item.click(); await sleep(150); }
            else debug("submenu item missing", sub);
        }
    };
    const newSheet = async () => {
        await page.evaluate(() => {
            const sheets = window.enggDrawingSheets;
            const created = sheets.createSheet();
            const id = created?.id || sheets.all()[sheets.all().length - 1].id;
            sheets.activateSheet(id);
        });
        await sleep(120);
    };
    const escape = async () => {
        for (let i = 0; i < 3; i++) { await page.keyboard.press("Escape"); await sleep(50); }
    };
    const seedBeam = async () => {
        await chooseTool("STATICS", "body", "beam");
        await drag(BEAM[0], BEAM[1]); await acceptPopups();
        await escape();
    };
    const seedForces = async () => {
        await seedBeam();
        await chooseTool("STATICS", "point-force");
        await click(P(0.4, 0.6)); await click(P(0.42, 0.45)); await acceptPopups(); await escape();
        await chooseTool("STATICS", "point-force");
        await click(P(0.55, 0.6)); await click(P(0.6, 0.48)); await acceptPopups(); await escape();
    };
    const seedLine = async () => {
        await chooseTool("GEOMETRY", "line");
        await drag(BEAM[0], BEAM[1]); await acceptPopups();
        await escape();
    };

    const snapshot = () => page.evaluate(() => {
        const svg = document.querySelector(".drawing-canvas");
        const state = window.enggDrawing.state;
        return {
            objects: (() => {
                try { return JSON.parse(JSON.stringify(state.objects)); }
                catch (e) {
                    /* Record a circular model rather than abort the whole run. */
                    const seen = new WeakSet();
                    return JSON.parse(JSON.stringify(state.objects, (k, v) => {
                        if (v && typeof v === "object") { if (seen.has(v)) return "[circular]"; seen.add(v); }
                        return v;
                    }));
                }
            })(),
            selection: [...state.selection.selectedObjectIds],
            svg: svg ? svg.innerHTML : "",
            message: document.getElementById("drawingToolMessage")?.textContent.trim() || "",
            tree: document.getElementById("drawingProperties")?.textContent.replace(/\s+/g, " ").trim() || ""
        };
    });
    const panelFor = async id => {
        await page.evaluate(objectId => {
            const s = window.enggDrawing.state;
            window.enggDrawing.model.selectObjects(s, [objectId]);
        }, id);
        await page.keyboard.press("Shift"); // no-op key to flush any pending UI
        const row = page.locator(`[data-object-id="${id}"]`).first();
        if (await row.count()) { await row.click({ timeout: 1000 }).catch(() => {}); await sleep(100); }
        return page.evaluate(() =>
            (document.getElementById("drawingProperties")?.innerHTML || "").replace(/\s+/g, " "));
    };

    const results = {};
    for (const [category, toolId, sub, seed, actions] of TOOLS) {
        const key = [category, toolId, sub].filter(Boolean).join("/");
        if (only && !only.test(key)) continue;
        errors = [];
        debug("newSheet", key); await newSheet(); debug("sheet ok");
        if (seed === "beam") await seedBeam();
        if (seed === "line") await seedLine();
        if (seed === "angle") {
            await seedLine();
            await chooseTool("GEOMETRY", "line");
            await drag(P(0.25,0.6),P(0.25,0.2)); await escape();
        }
        if (seed === "forces") await seedForces();
        const before = await page.evaluate(() => window.enggDrawing.state.objects.map(o => o.id));
        await chooseTool(category, toolId, sub);
        const steps = [];
        for (const action of actions || SPOTS) {
            if (typeof action === "string" && action.startsWith("edge:")) {
                // Pick the actual drawn edge; grid snapping can move seeded
                // geometry several pixels away from the original pointer.
                const point = await page.evaluate(index => {
                    const state=window.enggDrawing.state;
                    const line=state.objects.filter(object=>object.type === "line")[index];
                    const canvas=document.querySelector(".drawing-canvas"),rect=canvas.getBoundingClientRect();
                    const world={x:(line.geometry.start.x+line.geometry.end.x)/2,y:(line.geometry.start.y+line.geometry.end.y)/2};
                    const screen=window.enggDrawing.model.engineeringToScreen(world,{width:canvas.clientWidth,height:canvas.clientHeight},state);
                    return {x:rect.left+screen.x,y:rect.top+screen.y};
                },Number(action.slice(5)));
                await click(point);
            } else if (typeof action === "string" && action.startsWith("type:")) {
                await page.keyboard.type(action.slice(5)); await sleep(100);
            } else if (typeof action === "string" && action.startsWith("d:")) {
                const [x1, y1, x2, y2] = action.slice(2).split(",").map(Number);
                await drag(P(x1, y1), P(x2, y2));
            } else if (typeof action === "string" && !action.startsWith("c:")) {
                await page.keyboard.press(action); await sleep(150);
            } else {
                const spot = typeof action === "string"
                    ? P(...action.slice(2).split(",").map(Number))
                    : action;
                debug("click", spot.x, spot.y); await click(spot);
            }
            await acceptPopups(toolId);
            steps.push(await page.evaluate(() => window.enggDrawing.state.objects.length));
        }
        /*
         * THE PERSISTENCE CONTRACT: committing a feature keeps its tool armed.
         * Every ANNOTATE tool now follows the global rule - Escape or a click
         * on empty canvas ends the tool, not the commit itself.
         */
        if (category === "ANNOTATE") {
            assert.equal(await page.evaluate(() => window.enggDrawing.state.activeTool), toolId,
                `${key} should stay armed after completing the tool`);
        }
        /*
         * The trailing Enter used to confirm the old creation popup. It must
         * only be sent when something is actually waiting for it - a field or a
         * dialog on the sheet - because a stray Enter on an idle canvas belongs
         * to whatever the application does with that key, not to this harness.
         */
        const waiting = await page.evaluate(() => {
            const shown = el => el && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0;
            return [
                ".drawing-canvas-text-editor", ".drawing-inline-entry",
                ".drawing-creation-dimension", ".datum-symbol-picker",
                ".datum-table-picker", "dialog[open]", ".engg-dialog-backdrop", "[role=dialog]",
            ].some(sel => [...document.querySelectorAll(sel)].some(shown));
        });
        if (waiting) { await page.keyboard.press("Enter"); await sleep(120); await acceptPopups(); }
        await escape();
        const snap = await snapshot();
        const created = snap.objects.map(o => o.id).filter(id => !before.includes(id));
        if (category === "ANNOTATE") {
            const added = snap.objects.filter(object => created.includes(object.id));
            /*
             * Symbol and Table STAY ARMED with the choice spent per placement,
             * so how many they place depends on which clicks the picker
             * consumed; assert at least one and that every one is the kind
             * under test. Everything else is completed once.
             */
            if (toolId === "symbol" || toolId === "table") {
                assert.ok(added.length >= 1, `${key} should place at least one annotation`);
            } else {
                assert.equal(added.length, 1, `${key} should create exactly one annotation`);
            }
            const object = added[0];
            if (toolId === "dimension" || toolId === "angle") {
                assert.equal(object.type, "dimension");
                assert.equal(object.content, VALUES.magnitude);
                assert.equal(object.sourceRefs.length, 2);
                if (toolId === "angle") {
                    assert.equal(object.dimensionType, "angular");
                    assert.ok(snap.svg.includes("drawing-right-angle-marker"), "Perpendicular lines should draw a square marker");
                } else assert.notEqual(object.dimensionType, "angular");
            } else {
                assert.equal(object.annotateKind, toolId);
                if (toolId === "note") assert.equal(object.text, "Example note");
                if (toolId === "symbol") assert.equal(object.geometry.symbolId, "greek-upper-psi");
                if (toolId === "callout") {
                    assert.equal(object.text, "1");
                    assert.equal(object.style.arrowhead, "closed");
                    assert.ok(before.includes(object.targetFeatureId), "Callout must reference the seeded geometry");
                    assert.equal(object.anchorRef.featureId, object.targetFeatureId);
                    assert.deepEqual(object.geometry.position, object.geometry.end);
                }
            }
        }
        const panels = {};
        debug("panels", created.length);
        for (const id of created) panels[id] = await panelFor(id);
        await escape();
        results[key] = { steps, ...snap, panels, errors: [...errors] };
        process.stdout.write(`${key}: ${created.length} new, ${errors.length} errors\n`);
        /*
         * Flush as we go: the recording is only written at the very end, so a
         * stall used to leave no file at all and say nothing about where it
         * stopped. A partial recording makes the last printed key the culprit.
         */
        fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
    }

    /*
     * WHOLE-WORKFLOW FLOWS on a beam with a support attached: the modify
     * tools, delete-with-dependents, clipboard, fit and zoom. Each flow
     * records the document after it ran.
     */
    /* The Modify tools and Fit live in the menu bar (Tools / View). */
    const MENU_OF = { move: "tools", rotate: "tools", mirror: "tools", fit: "view" };
    const globalTool = async id => {
        await page.click(`.datum-menu-label[data-menu-id="${MENU_OF[id]}"]`);
        await sleep(120);
        await page.click(`.datum-menu-item[data-menu-item="${id}"]`);
        await sleep(150);
    };
    const selectFirst = type => page.evaluate(t => {
        const s = window.enggDrawing.state;
        const target = s.objects.find(o => o.type === t);
        if (target) window.enggDrawing.model.selectObjects(s, [target.id]);
        return Boolean(target);
    }, type);
    const FLOWS = {
        move: async () => { await selectFirst("beam"); await globalTool("move"); await click(P(0.3, 0.6)); await click(P(0.35, 0.5)); },
        rotate: async () => { await selectFirst("beam"); await globalTool("rotate"); await click(P(0.3, 0.6)); await click(P(0.5, 0.6)); await click(P(0.5, 0.45)); },
        mirror: async () => { await selectFirst("beam"); await globalTool("mirror"); await click(P(0.2, 0.4)); await click(P(0.8, 0.4)); },
        delete: async () => { await selectFirst("beam"); await sleep(100); await page.keyboard.press("Delete"); },
        clipboard: async () => { await selectFirst("beam"); await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v"); },
        fit: async () => { await globalTool("fit"); },
        zoom: async () => { await page.mouse.move(P(0.5, 0.5).x, P(0.5, 0.5).y); await page.mouse.wheel(0, -240); await sleep(150); }
    };
    for (const [name, run] of Object.entries(FLOWS)) {
        const key = `flow/${name}`;
        if (only && !only.test(key)) continue;
        errors = [];
        await newSheet();
        await seedBeam();
        await chooseTool("STATICS", "support", "pin-support");
        await click(P(0.4, 0.6)); await click(BEAM[0]); await acceptPopups(); await escape();
        await run();
        await acceptPopups();
        await escape();
        const snap = await snapshot();
        results[key] = { ...snap, camera: await page.evaluate(() => ({ ...window.enggDrawing.state.camera })), errors: [...errors] };
        process.stdout.write(`${key}: ${snap.objects.length} objects, ${errors.length} errors\n`);
        fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
    }

    /* Export: the clean SVG render of the active sheet, and a file round-trip. */
    errors = [];
    results["export/svg-and-file"] = {
        ...(await page.evaluate(() => {
            const sheets = window.enggDrawingSheets;
            let svg = null;
            try {
                const out = sheets.renderReference(sheets.activeSheetId());
                svg = out && (out.outerHTML || JSON.stringify(out).slice(0, 4000));
            } catch (e) { svg = "THREW " + e.message; }
            const body = window.enggDrawingSheets.serializeDocumentBody();
            const doc = window.enggDocumentFile.createDocument(body);
            const text = JSON.stringify(doc);
            let reread;
            try { reread = window.enggDocumentFile.readDocument(text); } catch (e) { reread = "THREW " + e.message; }
            return { svg, fileKeys: Object.keys(doc), rereadKeys: reread && typeof reread === "object" ? Object.keys(reread) : reread };
        })),
        errors: [...errors]
    };

    /* Undo everything on the last sheet, then redo it: history must round-trip. */
    errors = [];
    const undoRedo = await page.evaluate(() => {
        const st = window.enggDrawing.state, m = window.enggDrawing.model;
        const n = st.objects.length; let undos = 0;
        while (m.canUndo(st) && undos < 50) { document.getElementById("drawingUndo").click(); undos++; }
        const afterUndo = st.objects.length; let redos = 0;
        while (m.canRedo(st) && redos < 50) { document.getElementById("drawingRedo").click(); redos++; }
        return { n, undos, afterUndo, redos, afterRedo: st.objects.length };
    });
    results["history/undo-redo"] = { ...undoRedo, errors: [...errors] };

    /* Sheet operations through the UI-facing API. */
    errors = [];
    results["sheets/ops"] = {
        ...(await page.evaluate(() => {
            const s = window.enggDrawingSheets;
            const first = s.all()[0].id;
            s.renameSheet(first, "Renamed");
            const dup = s.duplicateSheet(first);
            return { count: s.all().length, names: s.all().map(x => x.name), dup: Boolean(dup) };
        })),
        errors: [...errors]
    };

    /* The whole document as it would be saved, then re-loaded. */
    errors = [];
    const body = await page.evaluate(() => JSON.parse(JSON.stringify(window.enggDrawingSheets.serializeDocumentBody())));
    results["document/serialized"] = { body, errors: [...errors] };

    /* Written solution: a drawing reference renders from a sheet.
     *
     * The Written Solution TAB is gone - one workspace now - but the API and
     * the solution state module remain. There is no editor and no preview
     * element on the page any more, so what is asserted here is what an embed
     * actually gets: setSolution accepts the LaTeX and getSolution reads it
     * back, with the reference resolved to its sheet.
     */
    errors = [];
    await acceptPopups(); await escape();
    await sleep(200);
    results["solution/render"] = await page.evaluate(async () => {
        const sheets = window.enggDrawingSheets.all();
        const set = window.datum.setSolution(`Equilibrium of the beam\n\n[DRAWING_REFERENCE:${sheets[1].id}]\n\nThen $F = ma$.`);
        if (!set?.ok) { return { thrown: set?.detail || "setSolution failed" }; }
        const got = window.datum.getSolution();
        return {
            latex: got?.latex ?? null,
            references: got?.references ?? null
        };
    });
    results["solution/render"].errors = [...errors];

    fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
    console.log("wrote", outFile);
    await browser.close();
}

main().catch(async e => { console.error(e); process.exit(1); });
