const fs = require("fs");
const log = fs.readFileSync(process.argv[2] || "clo2.log", "utf8");
const utf = Buffer.from(log, "latin1").toString("utf8");
const lines = utf.split(/\r?\n/);
const interesting = lines.filter((l) =>
  /not ok|AssertionError|actual|expected|operator|# fail|# pass|failing tests|test at /.test(
    l,
  ),
);
console.log(interesting.slice(0, 40).join("\n"));
