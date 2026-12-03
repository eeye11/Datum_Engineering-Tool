/*
 * ============================================================
 * WHICH TOOLS DRAWN ON THE SHEET ARE SCHEMATICS
 * ============================================================
 *
 * A Reservoir / Tank, a Profile frame, a Section Plane, a pump, a valve and a
 * Fluid Level are drawn by pressing and dragging - or by a click - against the
 * sheet, but they are NOT construction tools: a construction tool's clicks are
 * routed into the generic two-point geometry pipeline, and a schematic has its
 * own gesture and its own objects.
 *
 * The distinction matters for SNAPPING. The pointer resolver treats a tool it
 * does not recognise as "place whatever the pointer says", and that is what the
 * schematic tools used to be: a tank dragged against an existing feature could
 * not be landed on it, put level with it, or even placed on the grid.
 *
 * So the schematic tools are NAMED in one place, and the resolver asks this to
 * decide whether to run its shared snap pipeline. Adding a schematic tool means
 * adding it here, and it then snaps like everything else - there is no second
 * list of tools for snapping to drift from.
 *
 * This module holds NAMES ONLY, so it can be imported by the pointer resolver,
 * the drag session and the tools themselves without a cycle: it reads no other
 * module and depends on no state.
 */

/* The schematic tools that take a PRESS AND A RELEASE. */
export const SCHEMATIC_DRAG_TOOL_IDS = Object.freeze([
  "reservoir-tank",
  "pressure-profile",
  "flow-profile",
  "section-plane",
]);

/* The schematic tools that are placed by ONE CLICK. */
export const SCHEMATIC_CLICK_TOOL_IDS = Object.freeze([
  "reducer-expander",
  "pump",
  "valve",
  "flow-meter",
  "fluid-level",
  "flow-direction-diagram",
]);

/* Every tool in either list. */
export const SCHEMATIC_TOOL_IDS = Object.freeze([
  ...SCHEMATIC_DRAG_TOOL_IDS,
  ...SCHEMATIC_CLICK_TOOL_IDS,
]);

/* Whether a tool draws a schematic object on the sheet. */
export function isSchematicTool(toolId) {
  return SCHEMATIC_TOOL_IDS.includes(toolId);
}

export default {
  SCHEMATIC_DRAG_TOOL_IDS,
  SCHEMATIC_CLICK_TOOL_IDS,
  SCHEMATIC_TOOL_IDS,
  isSchematicTool,
};
