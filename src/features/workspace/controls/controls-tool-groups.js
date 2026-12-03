/*
 * ========================================================
 * THE CONTROLS TOOLSET, AS GROUPS
 * ========================================================
 *
 * A Controls drawing is two things: a SIGNAL PATH built from blocks, and the
 * nodes on it that DO something to the signal. The toolbar shows that split
 * under the same three headings every other discipline uses:
 *
 *   Select     the one shared Select tool, so the toolset can be left from the
 *              same place whichever category is open
 *   Create     the blocks, nodes and signal line a diagram is drawn from
 *   Reference  the Coordinate System, as every discipline's Reference section
 *              offers it
 *
 * THE LAYOUT IS THE APPLICATION'S, NOT A CONTROLS ONE. It is declared here for
 * the same reason `MATH_TOOL_GROUPS` is: this toolset's content is the Controls
 * discipline's business, so its order lives beside the discipline rather than in
 * the shared toolbar table. The toolbar, the command search and the User Guide
 * all read this ONE table, so a tool cannot be in the panel and missing from the
 * search.
 *
 * NOTHING NEW IS ADDED. Every entry is a tool the Controls registry already
 * registers, under the label it already uses.
 */

export const CONTROL_TOOL_GROUPS = Object.freeze([
  {
    id: "controls-select",
    label: "Select",
    tools: [{ id: "select", label: "Select", shortcut: "Esc" }],
  },
  {
    id: "controls-create",
    label: "Create",
    tools: [
      { id: "plant", label: "Plant" },
      { id: "block", label: "Block" },
      { id: "gain", label: "Gain" },
      { id: "sum", label: "Sum" },
      { id: "signal-line", label: "Signal Line" },
    ],
  },
  {
    id: "controls-reference",
    label: "Reference",
    tools: [{ id: "coordinate-system", label: "Coordinate System" }],
  },
]);

export default {
  CONTROL_TOOL_GROUPS,
};
