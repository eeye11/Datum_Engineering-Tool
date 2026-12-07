/* Where does each object's frame land on screen, and what does it cover? */
const fs = require("fs");
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  bootApp();
  await whenReady();

  const state = require(locate("editor-state.js")).drawingState;
  const inset = require(locate("xml").get?.("x"));
  console.log("loaded");
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
