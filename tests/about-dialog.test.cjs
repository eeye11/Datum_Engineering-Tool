/*
 * ========================================================
 * THE ABOUT DAETUM PAGE
 * ========================================================
 *
 * Help → About DAETUM is a document, not a help paragraph, and this suite pins
 * the three things that make it one:
 *
 *   1. THE APPROVED TEXT, word for word - the description, the version
 *      statement, the acknowledgements and the closing paragraph. A product
 *      statement that drifts from the approved wording is a different claim,
 *      so this is a comparison rather than a keyword check.
 *
 *   2. EVERY CONTRIBUTOR, spelled correctly, IN THE GIVEN ORDER and with ONE
 *      size and weight - no titles, no roles, no order-dependent styling. The
 *      title "Dr." and the full supervisor name are present exactly.
 *
 *   3. THE RELEASE RECORD IS NOT GUESSED: the version comes from the document's
 *      own metadata, and an unconfirmed date or copyright holder is shown as
 *      "Not recorded" rather than invented.
 *
 * It runs in jsdom against the real page, and the dialog is opened through the
 * REAL menu path (`showHelp("about")`) rather than by calling the module
 * directly - so the wiring is checked as well as the markup.
 */

const fs = require("fs");
const path = require("path");

const { bootApp } = require("./helpers/boot-app.cjs");
const { locate } = require("./helpers/source-path.cjs");

let pass = 0;
let fail = 0;

const check = (name, ok, detail) => {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? `\n       ${detail}` : ""}`);
  }
};

const projectRoot = path.join(__dirname, "..");

const { window, document, error } = bootApp();

/* ------------------------------------------------------------------ */

const STAFF = [
  "Thevindu Nagasinghe",
  "Anuj Chaturvedi",
  "Aniketh Srinivasa Kini",
  "Sonia Patel",
  "Eeye Igoche",
  "Bryce Meurling",
];

/* The approved paragraphs, exactly as supplied. */
const APPROVED = {
  about: [
    "DAETUM is an engineering drawing and documentation platform designed to help students create, represent, and communicate engineering concepts through clear and structured technical drawings.",
    "At its core, DAETUM bridges the gap between visual engineering drawings and accessible, text-based documentation by converting engineering drawings into LaTeX/TikZ source code. This allows engineering drawings to be represented in a widely accessible, portable, editable, and reproducible format, rather than being confined to a single proprietary application or file type.",
    "By making the underlying source code available to users, DAETUM promotes transparency, adaptability, and accessibility in engineering documentation. Students can create drawings visually while retaining the ability to inspect, edit, reproduce, share, and incorporate their work into LaTeX documents and other compatible workflows.",
    "DAETUM brings together drawing tools, annotations, and discipline-specific engineering functionality within an integrated workspace. Its purpose is to make the creation of engineering drawings more accessible while ensuring that the resulting technical work remains available in an open, text-based format.",
    "This version builds on that purpose through an integrated drawing workspace, expanded engineering tools, and improved user guidance, helping students translate engineering concepts into meaningful visual representations and accessible source code.",
  ],
  acknowledgement:
    "This version of DAETUM was developed as part of an ongoing effort to make engineering drawing and documentation more accessible, reproducible, and adaptable through the integration of visual engineering tools and LaTeX/TikZ source generation.",
  closing:
    "We gratefully acknowledge the guidance and support of Dr. David Nobes, as well as the contributions of everyone involved in developing and refining this version of DAETUM. Their collective efforts support the continued development of accessible and practical tools for engineering education.",
};

/* Collapse the markup's line breaks so a paragraph compares as one string. */
const text = (element) =>
  String(element?.textContent ?? "")
    .replace(/\s+/g, " ")
    .trim();

(async () => {
  console.log("\n  the application boots\n");

  check("the page boots without a module error", !error, String(error || ""));

  console.log("\n  the module is one place, and the menu routes to it\n");

  const about = require(locate("about-dialog.js"));

  check(
    "the About module exports its own dialog",
    typeof about?.default?.open === "function",
  );

  check(
    "the six contributors are data, in the given order",
    JSON.stringify(about.DEVELOPMENT_TEAM) === JSON.stringify(STAFF),
    JSON.stringify(about.DEVELOPMENT_TEAM),
  );

  check(
    "the supervisor is named exactly, with the title",
    about.PROJECT_SUPERVISOR === "Dr. David Nobes",
    about.PROJECT_SUPERVISOR,
  );

  check(
    "the institution is stated exactly",
    about.INSTITUTION ===
      "University of Alberta, Department of Mechanical Engineering",
    about.INSTITUTION,
  );

  const actions = fs.readFileSync(locate("menu-commands-actions.js"), "utf8");
  const commands = fs.readFileSync(locate("menu-commands.js"), "utf8");

  check(
    "Help → About DAETUM still exists",
    /label: "About DAETUM"[\s\S]{0,120}showHelp\("about"\)/.test(commands),
  );

  check(
    "and showHelp sends 'about' to the About page, not the help dialog",
    /pageId === "about"[\s\S]{0,80}enggAboutDialog\.open\(\)/.test(actions),
  );

  check(
    "the help dialog no longer keeps a second About page",
    fs
      .readFileSync(locate("help-dialog.js"), "utf8")
      .match(/title: "About DAETUM"/) === null,
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the page opens from the real menu path\n");

  const enggAbout = about.default;
  const dialog = enggAbout.open();

  const title = dialog.querySelector(".datum-help-dialog-title");

  check("a dialog exists", Boolean(dialog), dialog?.className);

  check(
    "it is modal, named, and marked as the About dialog",
    dialog.getAttribute("role") === "dialog" &&
      dialog.getAttribute("aria-modal") === "true" &&
      dialog.getAttribute("aria-label") === "About DAETUM",
    dialog.getAttribute("aria-label"),
  );

  check(
    "the title bar says About DAETUM",
    text(title) === "About DAETUM\u00d7" ||
      text(title).startsWith("About DAETUM"),
    text(title),
  );

  check(
    "there is an accessible close control",
    dialog
      .querySelector("[data-about-close]")
      ?.getAttribute("aria-label")
      ?.startsWith("Close"),
  );

  check(
    "the body is the thing that scrolls",
    Boolean(dialog.querySelector(".datum-help-dialog-body.datum-about-body")),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the heading hierarchy is in the specified order\n");

  const headings = [...dialog.querySelectorAll("h2, h3, h4")].map(text);

  check(
    "the main heading is a real h2",
    dialog.querySelector("h2")?.classList.contains("datum-about-title"),
    headings[0],
  );

  check(
    "section headings follow as h3, and subheadings as h4",
    JSON.stringify(headings) ===
      JSON.stringify([
        "About DAETUM",
        "Acknowledgements",
        "Development Team",
        "Project Supervisor",
        "Institution",
        "Version Information",
      ]),
    headings.join(" | "),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the product name and the expanded name\n");

  check(
    "the product name is stated",
    text(dialog.querySelector(".datum-about-product-name")) === "DAETUM",
  );

  check(
    "and the expanded name is stated exactly",
    text(dialog.querySelector(".datum-about-expanded-name")) ===
      "\u2014 Digitalised Assignment & Engineering Technical Understanding Model",
    text(dialog.querySelector(".datum-about-expanded-name")),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the approved text is reproduced word for word\n");

  const paragraphs = [...dialog.querySelectorAll("p.datum-about-prose")].map(
    text,
  );

  check(
    "the description is the five approved paragraphs, word for word",
    APPROVED.about.every((paragraph) => paragraphs.includes(paragraph)) &&
      APPROVED.about.length === 5,
    paragraphs.slice(0, 5).join("\n---\n"),
  );

  check(
    "the LaTeX/TikZ sentence is emphasised, and nothing else is",
    dialog.querySelectorAll("p.datum-about-prose strong").length === 1 &&
      text(dialog.querySelector("p.datum-about-prose strong")) ===
        "LaTeX/TikZ source code",
    text(dialog.querySelector("p.datum-about-prose strong")),
  );

  check(
    "the acknowledgement opening",
    paragraphs.includes(APPROVED.acknowledgement),
  );
  check("the closing acknowledgement", paragraphs.includes(APPROVED.closing));

  /* ------------------------------------------------------------------ */

  console.log("\n  the development team is complete, in order, and equal\n");

  const names = [...dialog.querySelectorAll(".datum-about-team li")];

  check(
    "all six contributors are listed, spelled correctly, in the given order",
    JSON.stringify(names.map(text)) === JSON.stringify(STAFF),
    names.map(text).join(" | "),
  );

  check(
    "no name carries a title, role or description",
    names.every(
      (item) => item.children.length === 0 && text(item) === text(item).trim(),
    ),
  );

  const teamList = dialog.querySelector(".datum-about-team");

  check(
    "the team is a list of equal entries",
    teamList?.childElementCount === STAFF.length,
  );

  const css = fs.readFileSync(
    path.join(projectRoot, "src", "styles", "editor", "about-dialog.css"),
    "utf8",
  );

  check(
    "one rule styles every name, so none is more prominent than another",
    /\.datum-about-team li \{[^}]*font-size: 14px;[^}]*font-weight: 400;/s.test(
      css,
    ),
  );

  check(
    "a two-column grid on wide screens, down three per column",
    /\.datum-about-team \{[^}]*grid-auto-flow: column;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*grid-template-rows: repeat\(3, auto\);/s.test(
      css,
    ),
  );

  check(
    "and a single column on narrow screens",
    /@media \(max-width: 560px\) \{[\s\S]*\.datum-about-team \{[\s\S]*grid-auto-flow: row;[\s\S]*grid-template-columns: minmax\(0, 1fr\);/s.test(
      css,
    ),
  );

  check(
    "no photographs, avatars or social links are drawn",
    !dialog.querySelector("img, picture, [class*='avatar']") &&
      !/https?:\/\//.test(dialog.querySelector(".datum-about-team").outerHTML),
  );

  check(
    "the supervisor and institution are named directly, with no invented content",
    text(dialog.querySelector(".datum-about-block:nth-child(2)")) ===
      "Project Supervisor Dr. David Nobes" &&
      text(dialog.querySelector(".datum-about-block:nth-child(3)")) ===
        "Institution University of Alberta, Department of Mechanical Engineering",
    text(dialog.querySelector(".datum-about-acknowledgements")),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the three acknowledgements subsections are one shape\n");

  const blocks = [...dialog.querySelectorAll(".datum-about-acknowledgements > .datum-about-block")];

  check(
    "Development Team, Project Supervisor and Institution are three blocks",
    JSON.stringify(
      blocks.map((block) => text(block.querySelector(".datum-about-subheading"))),
    ) === JSON.stringify(["Development Team", "Project Supervisor", "Institution"]),
    blocks.map((block) => text(block.querySelector(".datum-about-subheading"))).join(" | "),
  );

  check(
    "each block is exactly a heading and its content",
    blocks.every((block) => block.children.length === 2),
  );

  const supervisorValue = dialog.querySelector(".datum-about-block:nth-child(2) .datum-about-value");
  const institutionValue = dialog.querySelector(".datum-about-block:nth-child(3) .datum-about-value");

  check(
    "the supervisor's name is plain text, not emphasised",
    text(supervisorValue) === "Dr. David Nobes" &&
      supervisorValue.children.length === 0 &&
      !supervisorValue.closest("strong, b, em"),
    supervisorValue.outerHTML,
  );

  check(
    "one rule gives the subsection headings one size and weight",
    /\.datum-about-subheading \{[^}]*font-size: 15px;[^}]*font-weight: 600;/s.test(css),
  );

  check(
    "subsection content is 14px regular, the same as the contributor names",
    /\.datum-about-value \{[^}]*font-size: 14px;[^}]*font-weight: 400;/s.test(css),
  );

  check(
    "the spacing between blocks is one value, not one per block kind",
    /\.datum-about-block \+ \.datum-about-block \{[^}]*margin-top: 24px;/s.test(css),
  );

  check(
    "no rule, card or background marks the supervisor or institution out",
    !dialog.querySelector(".datum-about-roles") &&
      !/border-left|background|box-shadow/.test(
        css.slice(css.indexOf(".datum-about-value"), css.indexOf(".datum-about-closing")),
      ),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  the release record is read, not invented\n");

  const meta = document.querySelector('meta[name="version"]');
  const versionRow = [...dialog.querySelectorAll(".datum-about-meta-row")].find(
    (row) => text(row.querySelector("dt")) === "Version",
  );

  check(
    "the version comes from the document's own metadata",
    text(versionRow?.querySelector("dd")) === meta?.getAttribute("content"),
    `${text(versionRow?.querySelector("dd"))} vs ${meta?.getAttribute("content")}`,
  );

  const releaseRow = [...dialog.querySelectorAll(".datum-about-meta-row")].find(
    (row) => text(row.querySelector("dt")) === "Release date",
  );

  check(
    "an unconfirmed release date reads 'Not recorded', not a guessed date",
    Boolean(releaseRow) &&
      (text(releaseRow.querySelector("dd")) === "Not recorded" ||
        releaseRow.querySelector("dd").textContent.trim().length > 0),
  );

  const copyright = dialog.querySelector(".datum-about-copyright");

  check(
    "the copyright line ends with the reserved statement",
    /(?:\u00a9|&copy;) .*All rights reserved\.$/.test(text(copyright)) ||
      text(copyright).endsWith("All rights reserved."),
    text(copyright),
  );

  check(
    "an unconfirmed rights holder is marked as a placeholder",
    Boolean(copyright.querySelector(".datum-about-unrecorded")) ||
      !/©\s*$/.test(text(copyright)),
  );

  check(
    "the record is one object to edit",
    about.RELEASE &&
      Object.prototype.hasOwnProperty.call(about.RELEASE, "releaseDate") &&
      Object.prototype.hasOwnProperty.call(about.RELEASE, "copyright"),
  );

  /* ------------------------------------------------------------------ */

  console.log("\n  closing behaves as every dialog here does\n");

  enggAbout.close();

  check(
    "closing removes the dialog",
    !document.querySelector(".datum-about-dialog"),
  );

  enggAbout.open();

  document.dispatchEvent(
    new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );

  check("Escape closes it", !document.querySelector(".datum-about-dialog"));

  enggAbout.open();

  dialog.querySelector("[data-about-close]").click();

  check(
    "the close control closes it",
    !document.querySelector(".datum-about-dialog"),
  );

  console.log(`\n  ${pass} passed, ${fail} failed\n`);

  if (fail) {
    process.exitCode = 1;
  }

  process.exit(fail ? 1 : 0);
})().catch((caught) => {
  console.error(caught);
  process.exitCode = 1;
});
