/*
 * ============================================================
 * THE ABOUT DAETUM PAGE
 * ============================================================
 *
 * What the product is, who built it, and which build this is. It opens from
 * Help → About DAETUM and is a single scrollable page in a dialog, following the
 * same conventions as the settings and help dialogs (`settings-and-pickers.css`)
 * - a dimmed backdrop, a titled panel with a scrolling body, an accessible close
 * control, Escape and a backdrop click to close.
 *
 * WHY IT IS ITS OWN MODULE RATHER THAN A PAGE IN `help-dialog.js`
 * ---------------------------------------------------------------
 * About is a document, not a paragraph of help: a product statement, an
 * acknowledgements section with a named team, and a release record. It has its
 * own type scale and its own layout, and the help dialog's `h4`-and-`p`
 * vocabulary does not express a heading hierarchy. `showHelp("about")` in
 * `menu-commands-actions.js` still owns the decision, so the menu has ONE door
 * onto it and not a second route beside it.
 *
 * THREE HONESTY RULES, which are the reason so much of this file is comments:
 *
 * 1. THE TEXT IS THE APPROVED TEXT. The description, the acknowledgements and
 *    the closing paragraph are written here exactly as supplied. They are not
 *    "polished" - a product statement that drifts from the approved wording is
 *    not a copy-edit, it is a different claim.
 *
 * 2. NOTHING IS INVENTED ABOUT PEOPLE. The six contributors are listed in the
 *    order they were given, at ONE size and weight, with no roles, no titles, no
 *    photographs and no biographies. The order is a list, not a hierarchy. The
 *    supervisor is named exactly as given ("Dr." and the full name) in its own
 *    block beneath, because that block is what makes the role clear.
 *
 * 3. THE RELEASE RECORD IS NOT GUESSED. The version is read from the document
 *    (`meta[name="version"]`), which is what the build actually wrote - an
 *    invented version number is the first thing somebody quotes in a bug report
 *    and is worse than none. The release date and the copyright line are in
 *    `RELEASE` below and say "not recorded" until somebody confirms them; the
 *    dialog says which of the two it is showing, so a reader can tell a fact from
 *    a placeholder.
 *
 * THE STYLES ARE `about-dialog.css`. Every colour, size and gap there is a
 * DAETUM token, so the page follows the light and dark palettes without a
 * theme-specific rule of its own.
 */

import { APP_NAME } from "../../app/app-identity.js";

/*
 * ============================================================
 * THE RELEASE RECORD — THE ONE PLACE TO EDIT
 * ============================================================
 *
 * `releaseDate` and `copyright` are EMPTY until they are confirmed. An empty
 * value is shown as "Not recorded" rather than filled with a plausible date or
 * an assumed rights holder: the About page is exactly where an invented fact
 * would be believed, so it states only what is known.
 *
 * The version is deliberately NOT here. It is read from the document's own
 * `meta[name="version"]` (see `readVersion`), the same place the feedback
 * summary and every bug report takes it, so the page cannot disagree with the
 * build it is running in. Editing the two together - `index.html` and
 * `package.json` - is what changes the version, and this page follows.
 */
export const RELEASE = {
  releaseDate: "",
  copyright: "",
};

/*
 * ============================================================
 * THE PEOPLE
 * ============================================================
 *
 * DATA, NOT MARKUP, so the layout - a two-column grid on a wide screen and one
 * column on a narrow one - is written once in CSS and cannot be half-applied to
 * a hand-written list. Editing the team is editing this array.
 *
 * ORDER IS THE GIVEN ORDER. It is not a ranking; the list is rendered as a plain
 * ordered set with identical styling for every entry, which is why there is no
 * index, no title and no description beside a name.
 */
export const DEVELOPMENT_TEAM = [
  "Thevindu Nagasinghe",
  "Anuj Chaturvedi",
  "Aniketh Srinivasa Kini",
  "Sonia Patel",
  "Eeye Igoche",
  "Bryce Meurling",
];

export const PROJECT_SUPERVISOR = "Dr. David Nobes";

export const INSTITUTION =
  "University of Alberta, Department of Mechanical Engineering";

/* The expanded product name, which belongs beside the product name. */
export const PRODUCT_EXPANDED_NAME =
  "Digitalised Assignment & Engineering Technical Understanding Model";

/*
 * THE ABOUT PAGE'S OWN COPY.
 *
 * The description is a LIST of paragraphs rather than one string, because it is
 * five separate statements and the page gives each its own paragraph. The
 * LaTeX/TikZ sentence is the one that carries the product's central claim, so it
 * is the one paragraph allowed emphasis - see `INTRODUCTION_HTML`.
 *
 * Every sentence here is the approved wording. It is not "polished": a product
 * statement that drifts from what was approved is a different claim.
 */
const INTRODUCTION = [
  "DAETUM is an engineering drawing and documentation platform designed to help students create, represent, and communicate engineering concepts through clear and structured technical drawings.",

  /*
   * THE CENTRAL CLAIM, AND THE ONE PLACE EMPHASIS IS ALLOWED.
   *
   * The sentence is split around "LaTeX/TikZ source code" so that phrase can be
   * emphasised without letting any other copy inject markup: the surrounding
   * text is still escaped, and the emphasis is a literal element written here.
   */
  [
    "At its core, DAETUM bridges the gap between visual engineering drawings and accessible, text-based documentation by converting engineering drawings into ",
    "<strong>LaTeX/TikZ source code</strong>",
    ". This allows engineering drawings to be represented in a widely accessible, portable, editable, and reproducible format, rather than being confined to a single proprietary application or file type.",
  ],

  "By making the underlying source code available to users, DAETUM promotes transparency, adaptability, and accessibility in engineering documentation. Students can create drawings visually while retaining the ability to inspect, edit, reproduce, share, and incorporate their work into LaTeX documents and other compatible workflows.",

  "DAETUM brings together drawing tools, annotations, and discipline-specific engineering functionality within an integrated workspace. Its purpose is to make the creation of engineering drawings more accessible while ensuring that the resulting technical work remains available in an open, text-based format.",

  "This version builds on that purpose through an integrated drawing workspace, expanded engineering tools, and improved user guidance, helping students translate engineering concepts into meaningful visual representations and accessible source code.",
];

const ACKNOWLEDGEMENT_OPENING =
  "This version of DAETUM was developed as part of an ongoing effort to make engineering drawing and documentation more accessible, reproducible, and adaptable through the integration of visual engineering tools and LaTeX/TikZ source generation.";

const ACKNOWLEDGEMENT_CLOSING =
  "We gratefully acknowledge the guidance and support of Dr. David Nobes, as well as the contributions of everyone involved in developing and refining this version of DAETUM. Their collective efforts support the continued development of accessible and practical tools for engineering education.";

let openDialog = null;
let previouslyFocused = null;

/*
 * Escape the text before it goes into the markup.
 *
 * Every string above is author-written, so there is nothing to sanitise today -
 * but this is the one function the content passes through, and a contributor's
 * name containing an ampersand is a legitimate future edit. Escaping here means
 * that edit cannot break the page.
 */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/*
 * The version, read from the document rather than invented.
 *
 * `meta[name="version"]` is what the build declares; if it is absent the page
 * says so instead of showing a number nobody can trace.
 */
function readVersion() {
  const meta = document.querySelector('meta[name="version"]');
  const fromMeta = meta?.getAttribute("content")?.trim();

  return fromMeta || "Not recorded in this build";
}

/* A confirmed value, or the honest placeholder for one that is not confirmed. */
function confirmed(value, placeholder) {
  const trimmed = String(value ?? "").trim();

  return trimmed
    ? escapeHtml(trimmed)
    : `<span class="datum-about-unrecorded">${placeholder}</span>`;
}

/*
 * ONE PARAGRAPH OF THE INTRODUCTION.
 *
 * A plain string is escaped whole. The emphasised paragraph is an ARRAY of
 * parts, and only the parts marked "markup" are written as-is - every other part
 * still goes through `escapeHtml`, so the emphasis cannot become an injection
 * point.
 */
function introductionParagraph(paragraph) {
  if (typeof paragraph === "string") {
    return `<p class="datum-about-prose">${escapeHtml(paragraph)}</p>`;
  }

  const parts = paragraph
    .map((part, index) =>
      index % 2 === 1 ? part : escapeHtml(part),
    )
    .join("");

  return `<p class="datum-about-prose">${parts}</p>`;
}

/*
 * THE PAGE.
 *
 * The order is the order the content was specified in: product, the description,
 * acknowledgements (team, supervisor, institution, closing), then the release
 * record. Sections are separated by headings rather than cards, which is what
 * keeps the page one column of text with a clear hierarchy.
 */
function pageMarkup() {
  const team = DEVELOPMENT_TEAM.map(
    (name) => `<li>${escapeHtml(name)}</li>`,
  ).join("\n                        ");

  const introduction = INTRODUCTION.map(introductionParagraph).join("\n            ");

  return `
        <header class="datum-about-header">
            <!--
                THE TITLE BAR ALREADY NAMES THE PAGE ("About DAETUM"), so the
                body opens with the product identity rather than a second,
                identical heading above it.
            -->
            <p class="datum-about-product">
                <span class="datum-about-product-name">${APP_NAME}</span>
                <span class="datum-about-expanded-name">&mdash; ${escapeHtml(PRODUCT_EXPANDED_NAME)}</span>
            </p>
            ${introduction}
        </header>

        <section class="datum-about-section" aria-labelledby="datumAboutAcknowledgements">
            <h3 class="datum-about-heading" id="datumAboutAcknowledgements">Acknowledgements</h3>
            <p class="datum-about-prose">${escapeHtml(ACKNOWLEDGEMENT_OPENING)}</p>

            <div class="datum-about-acknowledgements">
                <!--
                    THE THREE SUBSECTIONS ARE ONE SHAPE.

                    Development Team, Project Supervisor and Institution are three
                    blocks of the same kind - a heading and what it names - so they
                    are THREE IDENTICAL blocks (class "datum-about-block") rather than a
                    list followed by two differently dressed paragraphs. The layout is
                    aligned, the headings are the same size, and every piece of
                    content is the same 14px regular weight, so none of the three
                    reads as a different kind of fact from the other two.
                -->
                <div class="datum-about-block">
                    <h4 class="datum-about-subheading">Development Team</h4>
                    <ul class="datum-about-team">
                        ${team}
                    </ul>
                </div>

                <div class="datum-about-block">
                    <h4 class="datum-about-subheading">Project Supervisor</h4>
                    <p class="datum-about-value">${escapeHtml(PROJECT_SUPERVISOR)}</p>
                </div>

                <div class="datum-about-block">
                    <h4 class="datum-about-subheading">Institution</h4>
                    <p class="datum-about-value">${escapeHtml(INSTITUTION)}</p>
                </div>
            </div>

            <p class="datum-about-prose datum-about-closing">${escapeHtml(ACKNOWLEDGEMENT_CLOSING)}</p>
        </section>

        <section class="datum-about-section" aria-labelledby="datumAboutVersionInfo">
            <h3 class="datum-about-heading" id="datumAboutVersionInfo">Version Information</h3>
            <dl class="datum-about-meta">
                <div class="datum-about-meta-row">
                    <dt>Version</dt>
                    <dd id="datumAboutVersion">&mdash;</dd>
                </div>
                <div class="datum-about-meta-row">
                    <dt>Release date</dt>
                    <dd>${confirmed(RELEASE.releaseDate, "Not recorded")}</dd>
                </div>
            </dl>
            <p class="datum-about-copyright">&copy; ${confirmed(
              RELEASE.copyright,
              "Not recorded",
            )}. All rights reserved.</p>
        </section>
    `;
}

function close() {
  if (openDialog) {
    openDialog.remove();
    openDialog = null;
  }

  document.removeEventListener("keydown", handleKeydown, true);

  /*
   * FOCUS GOES BACK WHERE IT CAME FROM - the Help menu item that opened the
   * page - so a keyboard user is not left on a control that no longer exists.
   */
  if (previouslyFocused?.isConnected) {
    previouslyFocused.focus();
  }

  previouslyFocused = null;
}

function isOpen() {
  return openDialog !== null;
}

/*
 * OPEN THE PAGE.
 *
 * The whole dialog - backdrop and panel - is built here and removed by `close`,
 * exactly like the help and settings dialogs, so there is no second overlay left
 * behind and no state to clean up twice.
 */
function open() {
  close();

  previouslyFocused =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  const dialog = document.createElement("div");

  dialog.className = "datum-help-dialog datum-about-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", `About ${APP_NAME}`);

  dialog.innerHTML = `
      <div class="datum-help-panel datum-about-panel">
        <div class="datum-help-dialog-title">
            <span>About ${APP_NAME}</span>
            <button type="button" class="datum-help-close" data-about-close aria-label="Close About ${APP_NAME}">&times;</button>
        </div>
        <div class="datum-help-dialog-body datum-about-body">${pageMarkup()}</div>
      </div>
    `;

  document.body.appendChild(dialog);

  openDialog = dialog;

  /* The version is filled from the document the application is running in. */
  const versionSlot = dialog.querySelector("#datumAboutVersion");

  if (versionSlot) {
    versionSlot.textContent = readVersion();
  }

  dialog.querySelector("[data-about-close]").addEventListener("click", close);

  /* Clicking the backdrop closes, like every other dialog here. */
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      close();
    }
  });

  document.addEventListener("keydown", handleKeydown, true);

  dialog.querySelector("[data-about-close]")?.focus();

  return dialog;
}

function handleKeydown(event) {
  if (event.key === "Escape" && isOpen()) {
    event.preventDefault();
    event.stopPropagation();

    close();
  }
}

const enggAboutDialog = {
  DEVELOPMENT_TEAM,
  PROJECT_SUPERVISOR,
  RELEASE,
  close,
  isOpen,
  open,
};

export default enggAboutDialog;
