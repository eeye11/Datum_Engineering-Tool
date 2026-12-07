/* Boot the page and confirm the modules touched are importable together. */
const { bootApp, whenReady } = require("../tests/helpers/boot-app.cjs");
const { locate } = require("../tests/helpers/source-path.cjs");

(async () => {
  const page = bootApp();
  await whenReady();

  const report = {
    bootError: page.error
      ? String((page.error && page.error.stack) || page.error)
      : null,
  };

  for (const name of [
    "selection-transform.js",
    "box-selection.js",
    "drag.js",
    "selection.js",
  ]) {
    try {
      require(locate(name));
      report[name] = "ok";
    } catch (error) {
      report[name] = String((error && error.stack) || error);
    }
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.bootError ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
