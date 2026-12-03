/*
 * ============================================================
 * WHICH TOOLS MAKE AN INDEPENDENT TEXT OBJECT
 * ============================================================
 *
 * DAETUM draws engineering features - bodies, loads, pipes, plates, blocks -
 * and most of them carry text: a dimension reads a value and a unit, a force
 * shows its magnitude, a beam carries its name, a result is printed beside what
 * it measured. NONE OF THAT IS THIS LIST. That text belongs to the feature
 * that owns it and is written, moved, saved and rendered by the feature.
 *
 * This list is the other thing: tools that place a TEXT OBJECT OF THEIR OWN -
 * a note in the middle of the sheet, a label with no geometry behind it. Writing
 * is the Annotate category's purpose, and Math / Analysis keeps every text
 * -bearing tool it has (equations, expression fields, plot labels, symbolic
 * notation). Everywhere else an independent text object is a second way to do
 * what Annotate already does, from a toolset whose job is something else.
 *
 * SO THE RULE IS: independent text belongs to Annotate and Math / Analysis.
 * This module is the one place that rule is stated, so the toolbar, the
 * activation layer, the Insert menu and the tests cannot each invent a
 * different version of it.
 */

/*
 * THE PROTECTED CATEGORIES. Text is theirs.
 *
 * MATH / ANALYSIS IS HERE IN FULL, and deliberately: its tools take
 * expressions, equations, variables and symbolic input, and its plots carry
 * labels and legends. Nothing in this task narrows that.
 */
export const TEXT_ALLOWED_CATEGORIES = Object.freeze([
  "ANNOTATE",
  "MATH / ANALYSIS",
]);

/*
 * THE TOOLS THAT CREATE AN INDEPENDENT TEXT OBJECT.
 *
 * The ids are the tool ids (not the registry's library keys), because they are
 * what the toolbar buttons, the creation layer and the Features panel all key
 * on. `annotation` is the legacy paragraph tool a saved drawing may still
 * contain - it is listed here so it cannot be ARMED outside Annotate either.
 */
export const INDEPENDENT_TEXT_TOOLS = Object.freeze([
  "note",
  "label",
  "leader",
  "callout",
  "symbol",
  "tolerance",
  "arrow",
  "annotation",
]);

/* Whether a tool id makes an independent text object. */
export function isIndependentTextTool(toolId) {
  return INDEPENDENT_TEXT_TOOLS.includes(String(toolId || ""));
}

/* Whether a category is allowed to arm such a tool. */
export function categoryAllowsText(category) {
  return TEXT_ALLOWED_CATEGORIES.includes(String(category || ""));
}

/*
 * WHETHER THE TOOL MAY BE ARMED IN THIS TESTSET, and - when it may not - the
 * sentence the status line shows. Returned together so a caller cannot refuse
 * the tool and forget to say why, which reads to a student as a dead button.
 */
export function textToolRefusal(toolId, category) {
  if (!isIndependentTextTool(toolId) || categoryAllowsText(category)) {
    return null;
  }

  return "That tool is in the Annotate category";
}

export default {
  TEXT_ALLOWED_CATEGORIES,
  INDEPENDENT_TEXT_TOOLS,
  isIndependentTextTool,
  categoryAllowsText,
  textToolRefusal,
};
