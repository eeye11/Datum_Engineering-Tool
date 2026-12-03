/*
 * ============================================================
 * A THEMED DRAWING WRITTEN INTO A PICTURE
 * ============================================================
 *
 * The drawing workspace shows the COMPILED SOURCE, and a compiled picture is a
 * static SVG: it states literal colours and it cannot resolve one of the
 * application's CSS custom properties, because nothing in that element's
 * cascade defines them. So a graph drawn with `stroke="var(--datum-grid-major)"`
 * lands in the picture as an element with no paint at all.
 *
 * This module is the bridge. It resolves the THEME TOKENS a drawing may quote -
 * the grid, the axes, the tick numbers - against the active palette, writes the
 * concrete colour into the picture, and remembers the substitution so the same
 * picture can be rewritten when the theme changes.
 *
 * WHY THE ELEMENTS ARE REWRITTEN IN PLACE.
 *
 * A compiled picture is cached per source revision and cloned into the canvas.
 * Recolouring the clone the moment it is shown is therefore the one place that
 * can reach every graph regardless of when it was compiled - and the cache keeps
 * the token, so switching themes recolours without a recompile and without
 * touching a single coordinate.
 */

/*
 * THE TOKENS A PICTURE MAY CARRY, AND WHAT EACH ONE MEANS.
 *
 * These are the SAME names `tokens.css` declares, resolved from that same
 * stylesheet - so the picture's colour is the grid's colour is the overlay's
 * colour, in either theme. The fallbacks are only for a document with no
 * stylesheet at all (a headless render, a test harness).
 */
export const THEMED_PROPERTIES = Object.freeze([
  "--datum-axis",
  "--datum-grid-major",
  "--datum-grid-minor",
  "--datum-muted",
  "--datum-ink",
]);

const FALLBACK = Object.freeze({
  "--datum-axis": { light: "#5A7373", dark: "#7FA3A1" },
  "--datum-grid-major": { light: "#C2D8D6", dark: "#3E6365" },
  "--datum-grid-minor": { light: "#D5E5E3", dark: "#2C4A4C" },
  "--datum-muted": { light: "#5A7373", dark: "#A8C6C3" },
  "--datum-ink": { light: "#193335", dark: "#E8F5F3" },
});

/* Elements holding a token, and the attributes they hold it in. */
const TOKEN_ATTRIBUTES = Object.freeze(["stroke", "fill", "color"]);

/* The pictures on screen, so a theme change can repaint them. */
const livePictures = new Set();

/* The root a theme is resolved against - the document, when there is one. */
function rootElement() {
  return globalThis.document?.documentElement || null;
}

/* Whether the active palette is the dark one. */
function activeTheme() {
  const root = rootElement();
  const declared = root?.getAttribute?.("data-theme");

  if (declared === "dark" || declared === "light") {
    return declared;
  }

  return typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/*
 * RESOLVE A TOKEN FOR THE ACTIVE THEME.
 *
 * The stylesheet is the authority: `--datum-axis` is read from the document
 * element, so a palette change is picked up with no value written here. The
 * lookup is memoised per (token, theme, stylesheet generation), because it is
 * asked for every recoloured element.
 */
let resolvedCache = new Map();
let resolvedForTheme = null;

export function resolveThemeColour(token, theme = activeTheme()) {
  if (resolvedForTheme !== theme) {
    resolvedCache = new Map();
    resolvedForTheme = theme;
  }

  if (resolvedCache.has(token)) {
    return resolvedCache.get(token);
  }

  let value;

  try {
    const root = rootElement();

    const computed =
      root && typeof globalThis.getComputedStyle === "function"
        ? globalThis.getComputedStyle(root)
        : null;

    value = computed ? computed.getPropertyValue(token).trim() : "";
  } catch {
    value = "";
  }

  /*
   * A TOKEN WITH NO STYLESHEET IS THE PALETTE'S OWN VALUE. `getPropertyValue`
   * is "none of the above" when the document has no CSS - a test document, an
   * exported page - and the fallback keeps the drawing legible there rather
   * than painting it transparent.
   */
  const resolved =
    value || FALLBACK[token]?.[theme === "dark" ? "dark" : "light"] || value;

  resolvedCache.set(token, resolved);

  return resolved;
}

/* The token a paint value names, or null when it names a literal colour. */
export function tokenOf(value) {
  if (typeof value !== "string") {
    return null;
  }

  const match = /^\s*var\(\s*(--[a-z-]+)/i.exec(value);

  return match ? match[1] : null;
}

/*
 * REWRITE EVERY THEMED ELEMENT INSIDE `root`.
 *
 * Each element that carries a token is remembered by its ORIGINAL value, so the
 * rewrite is idempotent: applying it twice in the same theme yields the same
 * attributes, and applying it again in the other theme starts from the token
 * rather than from the colour it was last resolved to.
 */
export function paintThemedDrawing(root) {
  if (!root || typeof root.querySelectorAll !== "function") {
    return 0;
  }

  const themed = [];
  let count = 0;

  /* The children first, then the root itself - a picture's own node may carry one. */
  const elements = [
    ...(root.querySelectorAll("*") || []),
    ...(typeof root.getAttribute === "function" ? [root] : []),
  ];

  elements.forEach((element) => {
    TOKEN_ATTRIBUTES.forEach((attribute) => {
      const token = tokenOf(element.getAttribute?.(attribute));

      if (!token) {
        return;
      }

      if (!element.__datumTokens) {
        element.__datumTokens = {};
      }

      element.__datumTokens[attribute] = token;
      themed.push(element);

      element.setAttribute(attribute, resolveThemeColour(token));
      count += 1;
    });
  });

  /* The list is a convenience for a reader; the repaint walks the elements. */
  if (root.__datumThemed === undefined) {
    root.__datumThemed = themed;
  }

  return count;
}

/* Re-resolve a picture that was painted before the theme changed. */
export function repaintThemedDrawing(root) {
  if (!root || typeof root.querySelectorAll !== "function") {
    return 0;
  }

  let count = 0;

  const elements = [
    ...(root.querySelectorAll("*") || []),
    ...(root.__datumTokens && typeof root.getAttribute === "function" ? [root] : []),
  ];

  elements.forEach((element) => {
    Object.entries(element.__datumTokens || {}).forEach(
      ([attribute, token]) => {
        element.setAttribute(attribute, resolveThemeColour(token));
        count += 1;
      },
    );
  });

  return count;
}

/*
 * REGISTER A PICTURE ON SCREEN, AND KEEP IT IN STEP WITH THE THEME.
 *
 * The canvas calls this each time it shows a picture. Registering is cheap and
 * idempotent; a picture that has been replaced is released by the caller.
 */
export function registerThemedPicture(root) {
  if (!root) {
    return () => {};
  }

  livePictures.add(root);

  return () => {
    livePictures.delete(root);
  };
}

export function forgetThemedPicture(root) {
  livePictures.delete(root);
}

/* Repaint every picture on screen - called when the theme changes. */
export function repaintAllThemed() {
  livePictures.forEach((root) => {
    repaintThemedDrawing(root);
  });
}

export default {
  THEMED_PROPERTIES,
  forgetThemedPicture,
  paintThemedDrawing,
  registerThemedPicture,
  repaintAllThemed,
  repaintThemedDrawing,
  resolveThemeColour,
  tokenOf,
};
